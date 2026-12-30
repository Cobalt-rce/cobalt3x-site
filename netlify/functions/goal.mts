import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Public, read-only: what the store has raised this month, for the goal bar. The bot sends the orders (bot.mts).
const month = (t: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit" }).format(new Date(t)).slice(0, 7);
const RESET = Date.parse("2026-12-24T00:00:00Z"); // the bar was reset here

export default async () => {
  const log = ((await getStore({ name: "purchases", consistency: "strong" }).get("log", { type: "json" })) as any[]) || [];
  const now = month(Date.now());
  const raised = log.filter((o) => o.ts >= RESET && month(o.ts) === now).reduce((sum, o) => sum + o.amount, 0);
  return new Response(JSON.stringify({ month: now, raised: Math.round(raised * 100) / 100 }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=20" },
  });
};

export const config: Config = { path: "/api/goal", method: "GET" };
