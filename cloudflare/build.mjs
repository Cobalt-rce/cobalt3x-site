// Copies only the pages and pictures into dist
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of readdirSync(".")) if (/\.(html|js|css|png|jpe?g|gif|webp|svg|ico)$/.test(f)) cpSync(f, `dist/${f}`);
cpSync("fonts", "dist/fonts", { recursive: true });
// Each panel file's link changes when the file does, so nobody gets an old copy
const stamp = (f) => createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 10);
writeFileSync("dist/owner.html", readFileSync("owner.html", "utf8").replace(/"\/(owner\.css|owner\.js|builder\.js)"/g, (_, f) => `"/${f}?v=${stamp(f)}"`));
// The control panel only runs our own code, can't be put inside another site, and is never kept or searched
const RULES = `  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://files.facepunch.com https://cdn.discordapp.com; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
  Strict-Transport-Security: max-age=31536000
`;
writeFileSync("dist/link.html", readFileSync("link.html", "utf8").replace(/"\/(link\.css|link\.js)"/g, (_, f) => `"/${f}?v=${stamp(f)}"`));
writeFileSync("dist/_headers", `/link
${RULES}/link.html
${RULES}/owner*
${RULES}/builder.js
${RULES}`);
writeFileSync("dist/_redirects", "/spins /#spin 301\n");
