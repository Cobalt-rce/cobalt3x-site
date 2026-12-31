// Copies only the pages and pictures into dist
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of readdirSync(".")) if ((/\.(html|js|css|png|jpe?g|gif|webp|svg|ico)$/.test(f) || /^map-\d+-\d+\.json$/.test(f))) cpSync(f, `dist/${f}`);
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
const PLAY = RULES.replace("  X-Robots-Tag: noindex, nofollow\n", "").replace("no-store", "no-cache").replace(" https://files.facepunch.com", "").replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");
// The player portal's address is /portal. Old /play links still get there
rmSync("dist/play.html");
writeFileSync("dist/portal.html", readFileSync("play.html", "utf8").replace(/"\/(play\.css|play\.js|island\.js)"/g, (_, f) => `"/${f}?v=${stamp(f)}"`));
// The home page has the same 3D map
writeFileSync("dist/index.html", readFileSync("index.html", "utf8").replace("js.src='/island.js'", `js.src='/island.js?v=${stamp("island.js")}'`));
// The portal's shop uses the same kits, prices and pictures as the home page, so they only need changing in one place
{
  const home = readFileSync("index.html", "utf8"), part = (a, b) => home.slice(home.indexOf(a), home.indexOf(b, home.indexOf(a)));
  const pics = Object.fromEntries([...part("var IMG=", "var DEF=").matchAll(/[{,](\w+):'data:image\/(\w+);base64,([^']+)'/g)].map((m) => [m[1], m]));
  const kits = [...part("var DEF=", "];").concat(part("\n items:[", "\n ]")).matchAll(/\{n:'([^']+)',c:'(Vip kits|Kits)',p:([\d.]+),[^\n]*?cd:'([^']*)',g:'[^']*',d:'([^']*)'[^\n]*?l:'(https:[^']+)'[^\n]*?(?:img:'(\w+)')?\}/g)].map(([, name, , price, every, text, link, img]) => {
    if (pics[img]) writeFileSync(`dist/kit-${img}.${pics[img][2]}`, Buffer.from(pics[img][3], "base64"));
    return { name, price: Number(price), every, text, link, img: pics[img] ? `/kit-${img}.${pics[img][2]}` : "" };
  });
  if (kits.length < 5) throw new Error("Couldn't read the kits from index.html");
  writeFileSync("dist/play-kits.json", JSON.stringify([...new Map(kits.map((k) => [k.link, k])).values()]));
}
writeFileSync("dist/_headers", `/portal
${PLAY}/portal.html
${PLAY}/owner*
${RULES}/builder.js
${RULES}`);
writeFileSync("dist/_redirects", "/spins /#spin 301\n/me /portal 301\n/play /portal 301\n/play.html /portal 301\n");
