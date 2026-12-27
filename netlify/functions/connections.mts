import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Owner only (header x-staff-key = WHEEL_ADMIN_KEY).
// GET  /api/connections  -> status of each connected service
// POST /api/connections {action:"create-key"|"revoke"} -> manage the RustyWorks inbound key
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function authed(req: Request) {
  const secret = Netlify.env.get("WHEEL_ADMIN_KEY") || "";
  const got = req.headers.get("x-staff-key") || "";
  if (!secret || secret.length < 16) return false;
  return timingSafeEqual(createHash("sha256").update(secret).digest(), createHash("sha256").update(got).digest());
}

export default async (req: Request) => {
  if (!authed(req)) return json({ error: "Wrong key." }, 403);
  const conn = getStore({ name: "rusty-conn", consistency: "strong" });

  if (req.method === "POST") {
    let b: any = {};
    try { b = await req.json(); } catch {}
    if (b.action === "create-key") {
      const key = randomBytes(24).toString("hex");
      await conn.setJSON("inkey", { hash: sha(key), at: Date.now() });
      return json({ key });
    }
    if (b.action === "revoke") { await conn.delete("inkey"); return json({ ok: true }); }
    return json({ error: "Unknown action." }, 400);
  }

  const data = getStore({ name: "rusty-data", consistency: "strong" });
  const [st, ev, ki, inkey, pop, log]: any[] = await Promise.all([
    data.get("status", { type: "json" }), data.get("events", { type: "json" }), data.get("kills", { type: "json" }),
    conn.get("inkey", { type: "json" }),
    getStore({ name: "pop", consistency: "strong" }).get("now", { type: "json" }),
    getStore({ name: "purchases", consistency: "strong" }).get("log", { type: "json" }),
  ]);
  const lastBuy = Array.isArray(log) && log.length ? log[log.length - 1].ts : 0;
  const outbound = !!(Netlify.env.get("RUSTY_API_KEY") && Netlify.env.get("RUSTY_API_BASE"));
  const got = !!(st || ev || ki);
  const rusty = outbound || got ? "ok" : inkey ? "wait" : "off";

  return json({
    services: [
      { id: "discord", name: "Discord bot", desc: "Purchases and player count", state: lastBuy || pop?.ts ? "ok" : "wait",
        detail: [lastBuy ? "Last purchase " + new Date(lastBuy).toISOString() : "", pop?.ts ? "Players " + pop.online + " at " + new Date(pop.ts).toISOString() : ""].filter(Boolean) },
      { id: "tip4serv", name: "Tip4Serv store", desc: "Checkout on the site", state: "ok", detail: ["Store 24463"] },
      { id: "rustyworks", name: "RustyWorks", desc: "Server status, events and kills", state: rusty,
        detail: [outbound ? "Outbound API configured" : "", inkey ? "Inbound key created" : "No inbound key yet"].filter(Boolean) },
      { id: "gportal", name: "G-Portal", desc: "Hosting status", state: "na", detail: ["Needs your G-Portal login, so it is never connected"] },
    ],
    rusty: { keySet: !!inkey, keyAt: inkey?.at || 0, last: { status: st?.ts || 0, events: ev?.ts || 0, kills: ki?.ts || 0 } },
  });
};
export const config: Config = { path: "/api/connections", method: ["GET", "POST"] };
