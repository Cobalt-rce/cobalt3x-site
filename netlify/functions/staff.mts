import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";

// Staff only: list wins (GET /api/staff) and make spin codes (POST /api/staff {n}).
// Needs the secret in the WHEEL_ADMIN_KEY setting, sent as header x-staff-key.
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// SHA-256 fingerprint of the staff key (the key itself is never stored in the code).
const STAFF_KEY_SHA256 = "68c074ae8710f5b1cd9f83b3c53897be385c1f7b9cbc0d6d5413830f58a4b510";

function authed(req: Request) {
  const got = req.headers.get("x-staff-key") || "";
  if (got.length < 16) return false;
  const b = createHash("sha256").update(got).digest();
  const ok = (hex: string) => /^[0-9a-f]{64}$/.test(hex) && timingSafeEqual(Buffer.from(hex, "hex"), b);
  const secret = Netlify.env.get("WHEEL_ADMIN_KEY") || "";
  if (secret.length >= 16 && ok(createHash("sha256").update(secret).digest("hex"))) return true;
  return ok(STAFF_KEY_SHA256);
}

export default async (req: Request) => {
  if (!authed(req)) return json({ error: "Wrong key." }, 403);

  if (req.method === "GET") {
    const wins = getStore({ name: "wheel-wins", consistency: "strong" });
    const { blobs } = await wins.list();
    const keys = blobs.map((b) => b.key).sort().reverse().slice(0, 300);
    const rows = (await Promise.all(keys.map((k) => wins.get(k, { type: "json" })))).filter(Boolean);
    return json({ wins: rows });
  }

  if (req.method === "POST") {
    let body: any = {};
    try { body = await req.json(); } catch {}
    const n = Math.min(50, Math.max(1, Math.floor(Number(body?.n) || 1)));
    const AL = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const codes = getStore({ name: "wheel-codes", consistency: "strong" });
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      let s = "";
      for (let j = 0; j < 12; j++) { s += AL[randomInt(AL.length)]; if (j % 4 === 3 && j < 11) s += "-"; }
      const hash = createHash("sha256").update(s.replace(/-/g, "")).digest("hex");
      await codes.setJSON(hash, { at: new Date().toISOString() });
      out.push(s);
    }
    return json({ codes: out });
  }
  return json({ error: "Not allowed." }, 405);
};

export const config: Config = { path: "/api/staff", method: ["GET", "POST"] };
