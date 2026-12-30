import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Public, read-only: top spenders for the Christmas sale (resets 24 Dec 2026).
export default async () => {
  const log = ((await getStore({ name: "purchases", consistency: "strong" }).get("log", { type: "json" })) as any[]) || [];
  const players: Record<string, any> = {};
  for (const o of log.filter((x) => x.ts >= Date.parse("2026-12-24T00:00:00Z"))) {
    const e = (players[o.uid] ||= { name: o.name, total: 0 });
    e.name = o.name; e.total = Math.round((e.total + o.amount) * 100) / 100;
  }
  const top = Object.values(players)
    .sort((a: any, b: any) => b.total - a.total)
    .slice(0, 10);
  const medals = ["\u{1F947}", "\u{1F948}", "\u{1F949}"];
  const text = top.length
    ? top.map((e: any, i: number) => `${medals[i] || "**" + (i + 1) + ".**"} ${e.name} \u2022 \u00a3${e.total.toFixed(2)}`).join("\n")
    : "No purchases yet, be the first on the board!";
  return new Response(JSON.stringify({ top, text }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=10" },
  });
};

export const config: Config = { path: "/api/leaderboard", method: "GET" };
