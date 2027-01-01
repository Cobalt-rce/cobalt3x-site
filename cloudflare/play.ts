// What the player portal shows to everyone: boards, bounties, gestures and the scrap shop. The bot sends it to /api/bot every minute.
import { getStore } from "./blobs.ts";
import { mapLink, wipeMap } from "./map.ts";

// What's going on in the server right now: events, the last kills and where people fight. The bot sends it as soon as it changes.
async function going() {
  const v = (await getStore("rusty-data").get("live", { type: "json" })) as any;
  return v && Date.now() - v.ts < 5 * 60_000 ? v.v : null;
}
// The games on a TikTok live. Only the streamer has the link
export async function show(req: Request): Promise<Response> {
  const key = new URL(req.url).searchParams.get("k") || "", s = (await getStore("rusty-data").get("show", { type: "json" })) as any;
  if (!s || key.length !== 24 || s.key !== key) return Response.json({ wrong: true, at: Date.now() }, { headers: { "cache-control": "no-store" } });
  return Response.json({ at: Date.now(), ts: s.ts, show: s.v }, { headers: { "cache-control": "no-store" } });
}
export async function live(req: Request): Promise<Response> {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  return Response.json({ at: Date.now(), live: await going() }, { headers: { "cache-control": "no-store" } });
}
export async function play(req: Request): Promise<Response> {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const store = getStore("rusty-data");
  const [portal, status] = await Promise.all([store.get("portal", { type: "json" }), store.get("status", { type: "json" })]) as any[];
  const fresh = portal && Date.now() - portal.ts < 7 * 86_400_000;
  const [m, now] = await Promise.all([wipeMap(), going()]);
  return Response.json({ at: Date.now(), map: { id: `${m.seed}-${m.size}-${Object.values(m.more ?? {}).join("")}`, seed: m.seed, size: m.size, link: mapLink(m) }, portal: fresh ? portal.v : null, live: now, status: status ? { ts: status.ts, players: status.players, max: status.max, queue: status.queue } : null }, { headers: { "cache-control": "no-store" } });
}
