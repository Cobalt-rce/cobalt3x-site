import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Public, read-only: returns this month's raised total for the goal bar.
const month = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit" })
    .format(new Date()).slice(0, 7);

export default async () => {
  const store = getStore({ name: "goal", consistency: "strong" });
  const rec: any = await store.get(month(), { type: "json" });
  // Goal reset (24 Dec): the first call after this deploy saves the current total as a baseline,
  // and the bar then shows only what has been raised since.
  let raised: number | null = rec ? Math.round(rec.raised * 100) / 100 : null;
  if (raised !== null) {
    let base: any = await store.get("baseline-" + month(), { type: "json" });
    if (!base) { base = { value: raised }; await store.setJSON("baseline-" + month(), base); }
    raised = Math.max(0, Math.round((raised - base.value) * 100) / 100);
  }
  const body = { month: month(), raised };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=20" },
  });
};

export const config: Config = { path: "/api/goal", method: "GET" };
