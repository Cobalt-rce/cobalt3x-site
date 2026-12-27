import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Serves RustyWorks data to the pages: pushed data first, then the RustyWorks API if keys are set. The key never reaches the browser.
// Env: RUSTY_API_KEY (secret), RUSTY_API_BASE (e.g. the API base URL RustyWorks gives you).
// GET /api/rusty?r=status|events|kills  ->  { ready:false } until both env vars exist.
const ALLOWED = new Set(["status", "events", "kills"]);
export default async (req: Request) => {
  const h = { "content-type": "application/json", "cache-control": "public, max-age=20", "access-control-allow-origin": "*" };
  const r = new URL(req.url).searchParams.get("r") || "";
  if (!ALLOWED.has(r)) return new Response(JSON.stringify({ ready: false }), { status: 400, headers: h });
  // 1) data that RustyWorks (or the bot) has pushed to /api/rusty-in
  try {
    const rec: any = await getStore({ name: "rusty-data", consistency: "strong" }).get(r, { type: "json" });
    if (rec && Date.now() - rec.ts < (r === "status" ? 30 * 60 * 1000 : 7 * 86400000))
      return new Response(JSON.stringify({ ready: true, ...rec }), { headers: h });
  } catch {}
  // 2) otherwise ask the RustyWorks API directly, if keys are set
  const key = Netlify.env.get("RUSTY_API_KEY");
  const base = (Netlify.env.get("RUSTY_API_BASE") || "").replace(/\/+$/, "");
  if (!key || !base) return new Response(JSON.stringify({ ready: false }), { headers: h });
  try {
    const res = await fetch(`${base}/${r}`, { headers: { authorization: `Bearer ${key}`, accept: "application/json" } });
    if (!res.ok) return new Response(JSON.stringify({ ready: false }), { headers: h });
    const data: any = await res.json();
    return new Response(JSON.stringify({ ready: true, ...(typeof data === "object" && data ? data : {}) }), { headers: h });
  } catch {
    return new Response(JSON.stringify({ ready: false }), { headers: h });
  }
};
export const config: Config = { path: "/api/rusty", method: "GET" };
