// Passes sealed messages between the owner's browser and the Cobalt bot for the control panel (/owner).
// It can't read them: only the browser and the bot have the key. Each /cblt link gets its own relay.
import { DurableObject, env } from "cloudflare:workers";
import { createPublicKey, verify } from "node:crypto";
import { BOT_PUBLIC_KEY } from "../netlify/bot-key.ts";

type Box = { box: string; until: number };
type Ask = { n: number; m: string };
const hash = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export class OwnerRelay extends DurableObject {
  asks: Ask[] = [];
  waiting = new Map<number, (m: string | null) => void>(); // browser requests waiting for the bot's answer
  wake: (() => void) | null = null; // the bot, waiting for something to do
  n = Date.now();
  heard = Date.now(); // when the bot last asked for something to do. Kept, because Cloudflare forgets quiet relays
  constructor(ctx: DurableObjectState, e: unknown) {
    super(ctx, e as any);
    ctx.blockConcurrencyWhile(async () => { this.heard = (await ctx.storage.get<number>("heard")) ?? this.heard; });
  }
  async mine(box?: string): Promise<boolean> {
    const b = await this.ctx.storage.get<Box>("box");
    return !!b && b.until > Date.now() && (box === undefined || b.box === (await hash(box)));
  }
  async open(box: string, until: number) {
    if (await this.ctx.storage.get("box")) return false; // a link's relay is only ever opened once
    await this.ctx.storage.put("box", { box, until });
    await this.ctx.storage.setAlarm(until);
    return true;
  }
  quiet() { return Date.now() - this.heard > 35_000; } // it normally asks at least every 25 seconds
  async ask(m: string): Promise<{ status: number; m?: string }> {
    if (!(await this.mine())) return { status: 410 };
    if (this.quiet()) return { status: 503 }; // the bot forgets its links when it restarts, so don't keep anyone waiting
    if (this.waiting.size >= 24) return { status: 429 };
    const n = ++this.n;
    this.asks.push({ n, m });
    this.wake?.();
    const answer = await new Promise<string | null>((done) => {
      const end = (x: string | null) => { clearTimeout(timer); clearInterval(check); done(x); };
      const timer = setTimeout(() => end(null), 55_000);
      const check = setInterval(() => { if (this.quiet()) end(null); }, 2_000);
      this.waiting.set(n, end);
    });
    this.waiting.delete(n);
    this.asks = this.asks.filter((a) => a.n !== n);
    return answer === null ? { status: this.quiet() ? 503 : 504 } : { status: 200, m: answer };
  }
  async pull(box: string): Promise<{ status: number; asks?: Ask[] }> {
    if (!(await this.mine(box))) return { status: 410 };
    this.heard = Date.now();
    this.ctx.storage.put("heard", this.heard);
    this.wake?.();
    if (!this.asks.length) await new Promise<void>((done) => {
      const end = () => { clearTimeout(timer); if (this.wake === end) this.wake = null; done(); };
      const timer = setTimeout(end, 25_000);
      this.wake = end;
    });
    return { status: 200, asks: this.asks.splice(0) };
  }
  async reply(box: string, n: number, m: string) {
    if (!(await this.mine(box))) return { status: 410 };
    this.waiting.get(n)?.(m);
    return { status: 200 };
  }
  async close(box: string) {
    if (await this.mine(box)) await this.alarm();
    return { status: 200 };
  }
  async alarm() {
    for (const done of this.waiting.values()) done(null);
    this.wake?.();
    await this.ctx.storage.deleteAll();
  }
}

const say = (status: number, body: unknown = {}) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
export async function relay(req: Request, what: string): Promise<Response> {
  if (req.method !== "POST") return say(405);
  const limit = what === "reply" ? 4_000_000 : 100_000;
  if (Number(req.headers.get("content-length") || 0) > limit) return say(413);
  const text = await req.text();
  if (text.length > limit) return say(413);
  let b: any;
  try { b = JSON.parse(text); } catch { return say(400); }
  const id = what === "open" ? b?.id : req.headers.get("x-relay");
  if (!/^[0-9a-f]{64}$/.test(id || "")) return say(400);
  const ns = (env as any).RELAY;
  const box = ns.get(ns.idFromName(id));
  if (what === "open") {
    // Only the bot can open one: it signs the request with a key that stays on its computer
    try { if (!verify(null, Buffer.from(text), createPublicKey(BOT_PUBLIC_KEY), Buffer.from(req.headers.get("x-signature") || "", "base64"))) return say(401); } catch { return say(401); }
    if (!(Math.abs(Date.now() - b.at) < 5 * 60_000) || !/^[0-9a-f]{64}$/.test(b.box) || !(b.until > Date.now() && b.until < Date.now() + 86_400_000)) return say(400);
    return say((await box.open(b.box, b.until)) ? 200 : 409);
  }
  if (what === "ask") {
    if (typeof b?.m !== "string") return say(400);
    const r = await box.ask(b.m);
    return say(r.status, { m: r.m });
  }
  const key = req.headers.get("x-box") || "";
  if (what === "pull") { const r = await box.pull(key); return say(r.status, { asks: r.asks }); }
  if (what === "reply" && Number.isInteger(b?.n) && typeof b?.m === "string") return say((await box.reply(key, b.n, b.m)).status);
  if (what === "close") return say((await box.close(key)).status);
  return say(404);
}
