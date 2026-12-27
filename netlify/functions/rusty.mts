import type { Config } from "@netlify/functions";

// Read-only proxy to the RustyWorks website API. The key never reaches the browser.
// Env: RUSTY_API_KEY (secret), RUSTY_API_BASE (e.g. the API base URL RustyWorks gives you).
// GET /api/rusty?r=status|events|kills  ->  { ready:false } until both env vars exist.
const ALLOWED = new Set(["status", "events", "kills"]);
export default async (req: Request) => {
  const h = { "content-type": "application/json", "cache-control": "public, max-age=20", "access-control-allow-origin": "*" };
  const r = new URL(req.url).searchParams.get("r") || "";
  if (!ALLOWED.has(r)) return new Response(JSON.stringify({ ready: false }), { status: 400, headers: h });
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
