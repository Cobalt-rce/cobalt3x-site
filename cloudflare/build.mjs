// Copies only the pages and pictures into dist
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of readdirSync(".")) if ((/\.(html|js|css|png|jpe?g|gif|webp|mp4|svg|ico|webmanifest)$/.test(f) || /^map-\d+-\d+\.json$/.test(f))) cpSync(f, `dist/${f}`);
cpSync("fonts", "dist/fonts", { recursive: true });
// Each panel file's link changes when the file does, so nobody gets an old copy
const stamp = (f) => createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 10);
writeFileSync("dist/owner.html", readFileSync("owner.html", "utf8").replace(/"\/(owner\.css|owner\.js|builder\.js)"/g, (_, f) => `"/${f}?v=${stamp(f)}"`));
writeFileSync("dist/show.html", readFileSync("show.html", "utf8").replace('"/show.js"', `"/show.js?v=${stamp("show.js")}"`));
// The control panel only runs our own code, can't be put inside another site, and is never kept or searched
const RULES = `  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://files.facepunch.com https://cdn.discordapp.com; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
  Strict-Transport-Security: max-age=31536000
`;
const PLAY = RULES.replace("  X-Robots-Tag: noindex, nofollow\n", "").replace("no-store", "no-cache").replace("font-src 'self';", "font-src 'self'; manifest-src 'self';").replace(" https://files.facepunch.com", "").replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");
// The player portal's address is /portal. Old /play links still get there
rmSync("dist/play.html");
writeFileSync("dist/portal.html", readFileSync("play.html", "utf8").replace(/"\/(play\.css|play\.js|island\.js)"/g, (_, f) => `"/${f}?v=${stamp(f)}"`));
// Kit pictures: kit-<name>.webp. Their links change when any of them does, so nobody gets an old copy
const pics = readdirSync(".").filter((f) => /^kit-[\w-]+\.webp$/.test(f)).sort();
const v = pics.reduce((h, f) => h.update(readFileSync(f)), createHash("sha256")).digest("hex").slice(0, 10);
// The portal's shop uses the same kits, prices and pictures as the home page, so they only need changing in one place
{
  const home = readFileSync("index.html", "utf8"), link = "IMG[k]='/kit-'+k+'.webp'";
  if (home.split(link).length !== 2) throw new Error("Couldn't find where index.html lists the kit pictures");
  writeFileSync("dist/index.html", home.replace(link, link.replace(".webp'", `.webp?v=${v}'`)).replace("js.src='/island.js'", `js.src='/island.js?v=${stamp("island.js")}'`));
  const start = home.indexOf("\n items:[");
  const kits = [...home.slice(start, home.indexOf("}],\n", start) + 2).matchAll(/\{n:'([^']+)',c:'(?:Vip kits|Kits|Subscriptions)',(?:per:'([^']*)',)?(o:1,)?p:([\d.]+),[^\n]*?cd:'([^']*)',g:'[^']*',d:'([^']*)'[^\n]*?l:'(https:[^']+)'[^\n]*?img:'([\w-]+)'\}/g)].map(([, name, per, once, price, every, text, link, img]) => {
    if (!pics.includes(`kit-${img}.webp`)) throw new Error(`No picture for ${name}: kit-${img}.webp`);
    return { name, price: Number(price), every, text, link, ...(once && { once: true }), ...(per && { per }), img: `/kit-${img}.webp?v=${v}` };
  });
  if (kits.length !== pics.length) throw new Error(`${kits.length} kits in index.html but ${pics.length} pictures`);
  // Ones that aren't on sale yet stay out of the portal's shop
  const soon = new Set(home.match(/var SOON='([^']*)'/)[1].split(" "));
  writeFileSync("dist/play-kits.json", JSON.stringify(kits.filter((k) => !soon.has(k.img.match(/kit-([\w-]+)\.webp/)[1]))));
}
cpSync("shop-items.json", "dist/shop-items.json"); // what the new shop sells
writeFileSync("dist/_headers", `/portal
${PLAY}/portal.html
${PLAY}/owner*
${RULES.replace("connect-src", "frame-src 'self'; connect-src")}/builder.js
${RULES}/kit-*.webp
  Cache-Control: public, max-age=31536000, immutable
`);
writeFileSync("dist/_redirects", "/spins /#spin 301\n/me /portal 301\n/play /portal 301\n/play.html /portal 301\n");
