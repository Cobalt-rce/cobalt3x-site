// This wipe's map pictures for the 3D island on /portal. They come from rcemaps.com and are kept for a week, so it's only asked once per map.
import { getStore } from "./blobs.ts";

type Map = { seed: number; size: number; more?: Record<string, string> };
const FALLBACK: Map = { seed: 90210, size: 3500, more: { arid: "0.485", temperate: "0.17", tundra: "0.06", arctic: "0.285",
  noise_south_hill: "oct=8,freq=1,amp=0.018,offset=-0.02", noise_north_hill: "oct=8,freq=1,amp=0.018,offset=0", noise_mid_hill: "oct=8,freq=1,amp=0.022,offset=-0.01", noise_mountain: "oct=8,freq=1,amp=0.02,offset=0" } };
export async function wipeMap(): Promise<Map> {
  const portal = (await getStore("rusty-data").get("portal", { type: "json" })) as any;
  const m = portal?.v?.map;
  return Number.isInteger(m?.seed) && Number.isInteger(m?.size) ? m : FALLBACK;
}
const query = (m: Map) => new URLSearchParams({ seed: String(m.seed), size: String(m.size), ...m.more });
export const mapLink = (m: Map) => `https://rcemaps.com/?${query(m)}`;

export async function map(req: Request): Promise<Response> {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const q = query(await wipeMap());
  q.set("clean", "1");
  if (new URL(req.url).searchParams.get("p") === "height") q.set("style", "height"); else q.set("quality", "quality1024");
  const got = await fetch(`https://rcemaps.com/api/v1/map.png?${q}`, { cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 604800, "300-599": 0 } } } as any).catch(() => null);
  if (!got?.ok || !got.headers.get("content-type")?.startsWith("image/")) return new Response("No map right now", { status: 502, headers: { "cache-control": "no-store" } });
  return new Response(got.body, { headers: { "content-type": got.headers.get("content-type")!, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
}
