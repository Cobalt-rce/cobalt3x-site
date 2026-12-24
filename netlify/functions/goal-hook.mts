import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Tip4Serv webhook receiver. URL must carry the secret key: /api/goal-hook?key=...
const month = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit" })
    .format(d).slice(0, 7);

// Payments already counted in the first manual total (so they are not added twice).
const SEED_MONTH = "2026-12";
const SEED_RAISED = 71.6;
const SEED_IDS = ["1199932", "1196784", "1195585", "1212022", "1212024"];

export default async (req: Request) => {
  const secret = Netlify.env.get("GOAL_HOOK_KEY");
  const key = new URL(req.url).searchParams.get("key");
  if (!secret || key !== secret) return new Response("forbidden", { status: 403 });

  let p: any;
  try { p = await req.json(); } catch { return new Response("ok", { status: 200 }); }

  // Only count real, live, successful payments in GBP.
  const ev = String(p?.event || "");
  if (ev !== "payment.success" || p?.mode !== "live" || p?.data?.type !== 1) {
    return new Response("ignored", { status: 200 });
  }
  const amt = Number(p?.data?.amount?.total_paid);
  if (!isFinite(amt) || amt <= 0 || String(p?.data?.amount?.currency).toUpperCase() !== "GBP") {
    return new Response("ignored", { status: 200 });
  }
  const id = String(p.data.id);
  const m = month(p.created_at ? new Date(p.created_at) : new Date());

  const store = getStore({ name: "goal", consistency: "strong" });
  let rec: any = await store.get(m, { type: "json" });
  if (!rec) rec = m === SEED_MONTH ? { raised: SEED_RAISED, ids: [...SEED_IDS] } : { raised: 0, ids: [] };
  if (!rec.ids.includes(id)) {
    rec.ids.push(id);
    rec.raised = Math.round((rec.raised + amt) * 100) / 100;
    await store.setJSON(m, rec);

    // Top spender leaderboard (Christmas sale). Counts only payments made from the start time below.
    try {
      const START = Date.parse("2026-12-24T00:00:00Z");
      const when = p.created_at ? new Date(p.created_at).getTime() : Date.now();
      const d = p.data || {};
      const c = d.customer || d.user || {};
      const name = String(c.discord_username || c.username || c.name || d.username || d.customer_name ||
        c.discord_id || c.identifier || d.identifier || "Unknown").slice(0, 40);
      const key = String(c.discord_id || c.identifier || d.identifier || name).toLowerCase();
      // Keep the shape (field names only) of the last payload so the name fields can be checked.
      await store.setJSON("lb-shape", { top: Object.keys(p), data: Object.keys(d), customer: Object.keys(c) });
      if (when >= START) {
        const lb: any = (await store.get("lb-2026-christmas", { type: "json" })) || { players: {} };
        const e = lb.players[key] || { name, total: 0 };
        e.name = name;
        e.total = Math.round((e.total + amt) * 100) / 100;
        lb.players[key] = e;
        await store.setJSON("lb-2026-christmas", lb);
      }
    } catch (_) { /* never break the goal bar */ }
  }
  return new Response("ok", { status: 200 });
};

export const config: Config = { path: "/api/goal-hook", method: "POST" };
