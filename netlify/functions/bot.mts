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
  if (text.length > 80_000) return no("too big", 413);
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
  if (typeof b.link === "string" && /^[0-9a-f]{64}$/.test(b.link)) await store.setJSON("link", { ts, id: b.link }); // where /link sends its questions
  if (b.status) await store.setJSON("status", { ts, online: true, players: num(b.status.players, 1000), max: num(b.status.max, 1000), queue: num(b.status.queue, 1000) });
  if (Array.isArray(b.events)) await store.setJSON("events", { ts, events: b.events.slice(0, 6).map((e: any) => ({ name: txt(e.name), status: txt(e.status), at: num(e.at, 1e14) })) });
  if (Array.isArray(b.kills)) await store.setJSON("kills", { ts, top: b.kills.slice(0, 10).map((p: any) => ({ name: txt(p.name), kills: num(p.kills, 1e6), deaths: num(p.deaths, 1e6) })) });
  // Store orders, read by the purchases, top buyers and goal pages. Each order is kept once, by its id.
  if (Array.isArray(b.orders)) {
    const buys = getStore({ name: "purchases", consistency: "strong" });
    const old: any[] = ((await buys.get("log", { type: "json" })) as any[]) || [];
    const byId = new Map(old.filter((o) => o.id).map((o) => [o.id, o]));
    for (const o of b.orders.slice(-200)) {
      const amount = Number(o?.amount);
      if (!/^\d{5,25}$/.test(String(o?.id)) || !(amount > 0 && amount <= 1000)) continue;
      byId.set(String(o.id), { id: String(o.id), uid: txt(o.uid), name: txt(o.name).slice(0, 40), item: txt(o.item), amount: Math.round(amount * 100) / 100, ts: num(o.at, 1e14) });
    }
    await buys.setJSON("log", [...byId.values()].sort((x, y) => x.ts - y.ts).slice(-3000));
    await buys.set("seeded", "1");
  }
  return new Response("ok");
};
export const config: Config = { path: "/api/bot", method: "POST" };
