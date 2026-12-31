// What the player portal shows to everyone: boards, bounties, gestures and the scrap shop. The bot sends it to /api/bot every minute.
import { getStore } from "./blobs.ts";
import { mapLink, wipeMap } from "./map.ts";

export async function play(req: Request): Promise<Response> {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const store = getStore("rusty-data");
  const [portal, status] = await Promise.all([store.get("portal", { type: "json" }), store.get("status", { type: "json" })]) as any[];
  const fresh = portal && Date.now() - portal.ts < 7 * 86_400_000;
  const m = await wipeMap();
  return Response.json({ at: Date.now(), map: { id: `${m.seed}-${m.size}-${Object.values(m.more ?? {}).join("")}`, seed: m.seed, size: m.size, link: mapLink(m) }, portal: fresh ? portal.v : null, status: status ? { ts: status.ts, players: status.players, max: status.max, queue: status.queue } : null }, { headers: { "cache-control": "no-store" } });
}
