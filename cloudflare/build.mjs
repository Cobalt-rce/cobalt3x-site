// Copies only the pages and pictures into dist
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of readdirSync(".")) if (/\.(html|js|css|png|jpe?g|gif|webp|svg|ico)$/.test(f)) cpSync(f, `dist/${f}`);
cpSync("fonts", "dist/fonts", { recursive: true });
// The control panel only runs our own code, can't be put inside another site, and is never kept or searched
const RULES = `  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://files.facepunch.com; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
  Strict-Transport-Security: max-age=31536000
`;
writeFileSync("dist/_headers", `/owner*
${RULES}/builder.js
${RULES}`);
writeFileSync("dist/_redirects", "/spins /#spin 301\n");
