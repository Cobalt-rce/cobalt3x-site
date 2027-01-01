import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// POST (bot, needs x-key): { online: number }   GET (public): { online, ts }
export default async (req: Request) => {
  const store = getStore({ name: "pop", consistency: "strong" });
  if (req.method === "POST") {
    const key = Netlify.env.get("PURCHASE_KEY");
    if (!key || req.headers.get("x-key") !== key) return new Response("no", { status: 401 });
    let b: any; try { b = await req.json(); } catch { return new Response("bad", { status: 400 }); }
    const n = Math.round(Number(b.online));
    if (!isFinite(n) || n < 0 || n > 500) return new Response("bad", { status: 400 });
    await store.setJSON("now", { online: n, ts: Date.now() });
    return new Response("ok");
  }
  // The bot sends the count with everything else. Older than 5 minutes means it can't reach the server
  const s: any = await getStore({ name: "rusty-data", consistency: "strong" }).get("status", { type: "json" });
  const rec: any = s && Date.now() - s.ts < 5 * 60_000 ? { online: s.players, max: s.max, ts: s.ts } : { online: null, ts: s?.ts ?? 0 };
  return new Response(JSON.stringify(rec), { headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });
};
export const config: Config = { path: "/api/pop", method: ["GET", "POST"] };
