// Sends /api/... to the same functions Netlify uses. Every other page is served straight from ./dist.
import { DurableObject, env } from "cloudflare:workers";
import * as bot from "../netlify/functions/bot.mts";
import * as connections from "../netlify/functions/connections.mts";
import * as goal from "../netlify/functions/goal.mts";
import * as goalHook from "../netlify/functions/goal-hook.mts";
import * as leaderboard from "../netlify/functions/leaderboard.mts";
import * as pop from "../netlify/functions/pop.mts";
import * as purchaseLog from "../netlify/functions/purchase-log.mts";
import * as purchases from "../netlify/functions/purchases.mts";
import * as rusty from "../netlify/functions/rusty.mts";
import * as rustyIn from "../netlify/functions/rusty-in.mts";
import * as spin from "../netlify/functions/spin.mts";
import * as staff from "../netlify/functions/staff.mts";
import { relay } from "./relay.ts";
import { me } from "./me.ts";
import { live, play, show } from "./play.ts";
import { map } from "./map.ts";
import { shop } from "./shop.ts";
export { OwnerRelay } from "./relay.ts";

const routes = new Map([bot, connections, goal, goalHook, leaderboard, pop, purchaseLog, purchases, rusty, rustyIn, spin, staff]
  .map((f: any) => [f.config.path as string, { run: f.default, methods: ([] as string[]).concat(f.config.method ?? []) }]));
(globalThis as any).Netlify = { env: { get: (name: string) => (env as any)[name] } };

// Everything the site remembers. One at a time, so a spin code can only ever be used once.
export class SiteStore extends DurableObject {
  sql = this.ctx.storage.sql;
  constructor(ctx: DurableObjectState, e: unknown) {
    super(ctx, e as any);
    this.sql.exec("CREATE TABLE IF NOT EXISTS items (store TEXT, key TEXT, value TEXT, PRIMARY KEY (store, key))");
  }
  read(store: string, key: string) { return (this.sql.exec("SELECT value FROM items WHERE store = ? AND key = ?", store, key).toArray()[0]?.value as string) ?? null; }
  write(store: string, key: string, value: string, onlyIfNew: boolean) {
    return this.sql.exec(`INSERT INTO items VALUES (?, ?, ?) ON CONFLICT DO ${onlyIfNew ? "NOTHING" : "UPDATE SET value = excluded.value"}`, store, key, value).rowsWritten > 0;
  }
  remove(store: string, key: string) { this.sql.exec("DELETE FROM items WHERE store = ? AND key = ?", store, key); }
  keys(store: string) { return this.sql.exec("SELECT key FROM items WHERE store = ?", store).toArray().map((r) => r.key as string); }
}

export default {
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/relay/")) return relay(req, url.pathname.slice(11));
    if (url.pathname === "/api/me") return me(req);
    if (url.pathname === "/api/play") return play(req);
    if (url.pathname === "/api/live") return live(req);
    if (url.pathname === "/api/show") return show(req);
    if (url.pathname === "/api/map") return map(req);
    const sold = await shop(req, url.pathname);
    if (sold) return sold;
    const route = routes.get(url.pathname);
    if (!route) return url.pathname.startsWith("/api/") ? new Response("Not found", { status: 404 }) : (env as any).ASSETS.fetch(req);
    if (route.methods.length && !route.methods.includes(req.method)) return new Response("Method not allowed", { status: 405 });
    return route.run(req);
  },
};
