import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

// Inbound API for RustyWorks (or any bot): it POSTs live data to the site.
// POST /api/rusty-in   header x-key: <key made on the Connections page>
//  {type:"status", players:12, queue:0}
//  {type:"events", events:[{name:"Cargo Ship", status:"Running now", at:"2026-12-27T15:00:00Z"}]}
//  {type:"kills",  top:[{name:"Player", kills:42}]}
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const clean = (v: unknown, n = 60) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").slice(0, n);

export default async (req: Request) => {
  const conn = getStore({ name: "rusty-conn", consistency: "strong" });
  const rec: any = await conn.get("inkey", { type: "json" });
  if (!rec?.hash) return json({ error: "No key has been created yet." }, 403);
  const a = Buffer.from(sha(req.headers.get("x-key") || ""));
  const b = Buffer.from(rec.hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return json({ error: "Wrong key." }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Body must be JSON." }, 400); }
  const data = getStore({ name: "rusty-data", consistency: "strong" });
  const ts = Date.now();
  const type = String(body?.type || "");

  if (type === "status") {
    const players = Math.round(Number(body.players));
    if (!isFinite(players) || players < 0 || players > 500) return json({ error: "players must be 0-500." }, 400);
    const queue = Math.max(0, Math.min(500, Math.round(Number(body.queue) || 0)));
    await data.setJSON("status", { players, queue, ts });
  } else if (type === "events") {
    if (!Array.isArray(body.events)) return json({ error: "events must be a list." }, 400);
    const events = body.events.slice(0, 30).map((e: any) => ({
      name: clean(e?.name), status: clean(e?.status, 80),
      at: isFinite(Date.parse(e?.at)) ? new Date(e.at).toISOString() : "",
    })).filter((e: any) => e.name);
    await data.setJSON("events", { events, ts });
  } else if (type === "kills") {
    if (!Array.isArray(body.top)) return json({ error: "top must be a list." }, 400);
    const top = body.top.slice(0, 50).map((p: any) => ({ name: clean(p?.name, 40), kills: Math.max(0, Math.min(1e7, Math.round(Number(p?.kills) || 0))) }))
      .filter((p: any) => p.name).sort((x: any, y: any) => y.kills - x.kills);
    await data.setJSON("kills", { top, ts });
  } else {
    return json({ error: "type must be status, events or kills." }, 400);
  }
  return json({ ok: true });
};
export const config: Config = { path: "/api/rusty-in", method: "POST" };
