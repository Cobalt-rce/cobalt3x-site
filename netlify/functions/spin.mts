import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash, randomInt, randomBytes } from "node:crypto";

// The wheel. The SERVER picks the prize and records it, so wins cannot be faked.
// Keep this list in the same order as the wheel on the site.
const PRIZES = [
  { t: "3x Thompson Kit", w: 40 },
  { t: "20K Cobalt Scrap", w: 28 },
  { t: "Custom Recycler", w: 18 },
  { t: "Full AK Kit", w: 10, o: 1 },
  { t: "Resource Kit V1", w: 4, o: 1 },
];

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req: Request) => {
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

  const name = String(body?.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 32 || !/^[\p{L}\p{N} _.\-#@]+$/u.test(name))
    return json({ error: "Enter your Discord name (2 to 32 letters or numbers)." }, 400);

  const code = String(body?.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 8 || code.length > 24) return json({ error: "Code not recognised." }, 404);
  const hash = createHash("sha256").update(code).digest("hex");

  const codes = getStore({ name: "wheel-codes", consistency: "strong" });
  const used = getStore({ name: "wheel-used", consistency: "strong" });
  const wins = getStore({ name: "wheel-wins", consistency: "strong" });

  if (!(await codes.get(hash))) return json({ error: "Code not recognised." }, 404);

  // Atomic "use once": only the first request to write this key succeeds.
  const claim = await used.setJSON(hash, { at: new Date().toISOString(), name }, { onlyIfNew: true });
  if (!claim.modified) return json({ error: "That code was already used." }, 409);

  const total = PRIZES.reduce((s, p) => s + p.w, 0);
  let r = randomInt(total), ix = 0;
  for (let i = 0; i < PRIZES.length; i++) { if (r < PRIZES[i].w) { ix = i; break; } r -= PRIZES[i].w; }
  const prize = PRIZES[ix];

  const at = new Date().toISOString();
  try {
    await wins.setJSON(`${at}_${randomBytes(3).toString("hex")}`, {
      at, name, prize: prize.t, oneTime: !!prize.o, code: code.slice(-4),
    });
  } catch (e) { console.error("win log failed", e); }

  return json({ ix, prize: prize.t, oneTime: !!prize.o });
};

export const config: Config = { path: "/api/spin", method: "POST" };
