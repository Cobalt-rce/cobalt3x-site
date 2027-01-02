// Cobalt's own shop. Stripe takes the payment on its page, so no card details ever reach this site.
//   POST /api/checkout     basket -> Stripe's payment page
//   POST /api/stripe       Stripe tells us someone paid, cancelled or got refunded (signed by Stripe)
//   GET  /api/order?id=    the thank you page asks if it's been paid and given
//   POST /api/shop-orders  the Cobalt bot collects what to hand out (signed by the bot)
// Secrets, set in Cloudflare: STRIPE_KEY and STRIPE_WEBHOOK_KEY. Without them the shop stays shut.
import { env } from "cloudflare:workers";
import { getStore } from "@netlify/blobs";
import { createHash, createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import { BOT_PUBLIC_KEY } from "../netlify/bot-key.ts";
import items from "../shop-items.json";

// While Stripe is in test mode only the owner can use the shop. This is a fingerprint of their code, not the code
const TEST_CODE = "ca29c73dacc3aa36b140ec1a6c19f92e77d015b280ad64fe7917b1c24a823b1e";
const SITE = "https://cobaltrce.com";
const byId = new Map((items as any[]).filter((i) => !i.soon).map((i) => [i.id, i]));
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { "cache-control": "no-store" } });
const todo = () => getStore("shop-todo"), orders = () => getStore("shop-orders");

export async function shop(req: Request, path: string): Promise<Response | null> {
  const at = `${req.method} ${path}`;
  if (at === "POST /api/checkout") return checkout(req);
  if (at === "POST /api/stripe") return hook(req);
  if (at === "GET /api/order") return order(req);
  if (at === "POST /api/shop-orders") return forBot(req);
  return null;
}

async function checkout(req: Request) {
  const key = (env as any).STRIPE_KEY;
  if (!key) return json({ error: "The shop isn't open yet." }, 503);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Something went wrong. Refresh and try again." }, 400); }
  if (!/^(sk|rk)_live_/.test(key) && createHash("sha256").update(String(b?.code ?? "")).digest("hex") !== TEST_CODE) return json({ error: "The shop isn't open yet." }, 403);
  const name = String(b?.name ?? "").trim();
  if (!/^[\w \-#.]{3,32}$/.test(name)) return json({ error: "Type your in-game name exactly as it shows in Rust." }, 400);
  if (b.agree !== true) return json({ error: "Tick the box about instant delivery first." }, 400);
  const ids = [...new Set((Array.isArray(b.items) ? b.items : []).map(String))] as string[];
  const list = ids.map((id) => byId.get(id));
  if (!list.length || list.length > 20 || list.some((i) => !i)) return json({ error: "Something in your basket isn't for sale any more. Take it out and try again." }, 400);
  const member = list.filter((i) => i.per);
  if (member.length > 1) return json({ error: "You can only start one membership at a time." }, 400);

  // Names and prices come from our list, never from the browser
  const f = new URLSearchParams({ mode: member.length ? "subscription" : "payment", success_url: `${SITE}/shop?order={CHECKOUT_SESSION_ID}#thanks`, cancel_url: `${SITE}/shop#basket` });
  list.forEach((i, n) => {
    const p = `line_items[${n}]`;
    f.set(`${p}[quantity]`, "1"); f.set(`${p}[price_data][currency]`, "gbp"); f.set(`${p}[price_data][unit_amount]`, String(i.price));
    f.set(`${p}[price_data][product_data][name]`, i.name);
    if (i.per) { f.set(`${p}[price_data][recurring][interval]`, i.per === "month" ? "month" : "week"); f.set(`${p}[price_data][recurring][interval_count]`, i.per === "2 weeks" ? "2" : "1"); }
  });
  const note: Record<string, string> = { player: name, items: ids.join(","), agreed_at: new Date().toISOString() };
  for (const [k, v] of Object.entries(note)) { f.set(`metadata[${k}]`, v); f.set(`${member.length ? "subscription_data" : "payment_intent_data"}[metadata][${k}]`, v); }
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" }, body: f });
  const s: any = await r.json().catch(() => ({}));
  if (!r.ok || !s.url) { console.error("Stripe said no:", r.status, s?.error?.code, s?.error?.message); return json({ error: "Payments are down right now. You haven't been charged." }, 502); }
  return json({ url: s.url });
}

// Only Stripe knows the secret, so nobody can fake a payment
function fromStripe(text: string, header: string, secret: string) {
  const parts = header.split(",").map((p) => p.split("=")), t = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const want = createHmac("sha256", secret).update(`${t}.${text}`).digest();
  return parts.some(([k, v]) => { if (k !== "v1") return false; const got = Buffer.from(v ?? "", "hex"); return got.length === want.length && timingSafeEqual(got, want); });
}

async function hook(req: Request) {
  const secret = (env as any).STRIPE_WEBHOOK_KEY, text = await req.text();
  if (!secret || !fromStripe(text, req.headers.get("stripe-signature") ?? "", secret)) return new Response("bad signature", { status: 400 });
  const e: any = JSON.parse(text), o = e.data.object;
  if (/^checkout\.session\.(completed|async_payment_succeeded)$/.test(e.type) && o.payment_status === "paid" && o.metadata?.player)
    await keep({ id: o.id, do: "give", player: o.metadata.player, items: o.metadata.items.split(","), paid: o.amount_total, payment: o.payment_intent, membership: o.subscription, live: o.livemode, at: Date.now() });
  // Tell the bot to take it back when a membership ends, or the money goes back
  if (e.type === "customer.subscription.deleted" && o.metadata?.player)
    await keep({ id: `end-${o.id}`, do: "take", why: "membership ended", player: o.metadata.player, items: o.metadata.items.split(",").filter((i: string) => byId.get(i)?.per), live: e.livemode, at: Date.now() });
  if ((e.type === "charge.refunded" && o.refunded) || e.type === "charge.dispute.created")
    if (o.payment_intent) await keep({ id: `back-${o.payment_intent}`, do: "take", why: e.type === "charge.refunded" ? "refunded" : "chargeback", payment: o.payment_intent, live: e.livemode, at: Date.now() });
  return new Response("ok");
}

// Stripe can send the same thing twice, so each one is only kept once
async function keep(o: any) {
  if (await orders().get(o.id)) return;
  await todo().setJSON(o.id, o);
  await orders().setJSON(o.id, o);
}

async function order(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^cs_[\w]{10,200}$/.test(id)) return json({ paid: false, given: false });
  return json({ paid: !!(await orders().get(id)), given: !!(await orders().get(`done-${id}`)) });
}

async function forBot(req: Request) {
  const text = await req.text(); let b: any;
  try {
    if (!verify(null, Buffer.from(text), createPublicKey(BOT_PUBLIC_KEY), Buffer.from(req.headers.get("x-signature") ?? "", "base64"))) throw 0;
    b = JSON.parse(text);
  } catch { return new Response("bad signature", { status: 401 }); }
  if (!Number.isFinite(b?.at) || Math.abs(Date.now() - b.at) > 300_000) return new Response("too old", { status: 401 });
  for (const id of (Array.isArray(b.done) ? b.done : []).slice(0, 100).map(String)) { await orders().set(`done-${id}`, String(Date.now())); await todo().delete(id); }
  const { blobs } = await todo().list();
  return json({ orders: await Promise.all(blobs.slice(0, 50).map((x: any) => todo().get(x.key, { type: "json" }))) });
}
