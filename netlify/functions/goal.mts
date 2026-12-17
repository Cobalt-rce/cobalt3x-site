import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Public, read-only: returns this month's raised total for the goal bar.
const month = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit" })
    .format(new Date()).slice(0, 7);

export default async () => {
  const store = getStore({ name: "goal", consistency: "strong" });
  const rec: any = await store.get(month(), { type: "json" });
  const body = { month: month(), raised: rec ? Math.round(rec.raised * 100) / 100 : null };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=20" },
  });
};

export const config: Config = { path: "/api/goal", method: "GET" };
