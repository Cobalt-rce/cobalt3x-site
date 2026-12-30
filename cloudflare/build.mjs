// Copies only the pages and pictures into dist
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of readdirSync(".")) if (/\.(html|js|png|jpe?g|gif|webp|svg|ico)$/.test(f)) cpSync(f, `dist/${f}`);
writeFileSync("dist/_redirects", "/spins /#spin 301\n");
writeFileSync("dist/_headers", "/*\n  X-Robots-Tag: noindex\n"); // test copy: keep it out of Google
