import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createPublicKey, verify } from "node:crypto";
import { BOT_PUBLIC_KEY } from "../bot-key.ts";

// Live info from the Cobalt bot. Only the bot can send it: every message is signed with a key that stays on its computer.
const no = (why: string, status = 400) => new Response(why, { status });
const num = (v: any, max: number) => (Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : 0);
const txt = (v: any) => String(v ?? "").slice(0, 60);

export default async (req: Request) => {
  const text = await req.text();
  if (text.length > 20_000) return no("too big", 413);
  try {
    const signature = Buffer.from(req.headers.get("x-signature") || "", "base64");
    if (!verify(null, Buffer.from(text), createPublicKey(BOT_PUBLIC_KEY), signature)) return no("bad signature", 401);
  } catch { return no("bad signature", 401); }

  let b: any;
  try { b = JSON.parse(text); } catch { return no("bad json"); }
  if (!Number.isFinite(b?.at) || Math.abs(Date.now() - b.at) > 5 * 60_000) return no("too old", 401);

  // Saved where /api/rusty already reads from, so every page picks it up
  const store = getStore({ name: "rusty-data", consistency: "strong" });
  const ts = Date.now();
  if (b.status) await store.setJSON("status", { ts, online: true, players: num(b.status.players, 1000), max: num(b.status.max, 1000), queue: num(b.status.queue, 1000) });
  if (Array.isArray(b.events)) await store.setJSON("events", { ts, events: b.events.slice(0, 6).map((e: any) => ({ name: txt(e.name), status: txt(e.status), at: num(e.at, 1e14) })) });
  if (Array.isArray(b.kills)) await store.setJSON("kills", { ts, top: b.kills.slice(0, 10).map((p: any) => ({ name: txt(p.name), kills: num(p.kills, 1e6), deaths: num(p.deaths, 1e6) })) });
  return new Response("ok");
};
export const config: Config = { path: "/api/bot", method: "POST" };
