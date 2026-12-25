import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Called by the Kite bot for every store purchase. Needs the x-key header (env PURCHASE_KEY).
export default async (req: Request) => {
  const key = Netlify.env.get("PURCHASE_KEY");
  if (!key || req.headers.get("x-key") !== key) return new Response("no", { status: 401 });
  let b: any;
  try { b = await req.json(); } catch { return new Response("bad", { status: 400 }); }
  const amount = Number(b.amount);
  if (!b.uid || !isFinite(amount) || amount <= 0 || amount > 1000) return new Response("bad", { status: 400 });
  const store = getStore({ name: "purchases", consistency: "strong" });
  const log: any[] = ((await store.get("log", { type: "json" })) as any[]) || [];
  log.push({
    uid: String(b.uid).slice(0, 30),
    name: String(b.name || "Player").slice(0, 40),
    item: String(b.item || "Store order").slice(0, 60),
    amount: Math.round(amount * 100) / 100,
    ts: Number(b.ts) || Date.now(),
  });
  await store.setJSON("log", log.slice(-3000));
  return new Response("ok");
};

export const config: Config = { path: "/api/purchase-log", method: "POST" };
