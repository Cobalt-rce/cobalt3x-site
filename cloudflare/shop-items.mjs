// Makes shop-items.json from the kits in index.html, so names and prices only change in one place
import { readFileSync, writeFileSync } from "node:fs";
export function makeItems(out) {
  const home = readFileSync("index.html", "utf8"), soon = new Set(home.match(/var SOON='([^']*)'/)[1].split(" "));
  const start = home.indexOf("\n items:["), rows = home.slice(start, home.indexOf("}],\n", start) + 2).split("\n").filter((l) => /^ \{n:'/.test(l));
  const get = (l, k) => l.match(new RegExp(`[,{]${k}:'([^']*)'`))?.[1] ?? "";
  const items = rows.map((l) => ({ id: get(l, "l").split("/").pop(), name: get(l, "n"), group: get(l, "c"), price: Math.round(Number(l.match(/,p:([\d.]+)/)[1]) * 100), per: get(l, "per"), every: get(l, "cd"), gesture: get(l, "g"), text: get(l, "d"), inside: get(l, "inc").split(";").filter(Boolean), img: get(l, "img"), ...(/,o:1,/.test(l) && { once: true }), ...(soon.has(get(l, "img")) && { soon: true }) }))
    .filter((i) => i.group !== "Donations");
  for (const p of [2, 5, 10, 25]) items.push({ id: `donate-${p}`, name: `£${p} donation`, group: "Donations", price: p * 100, per: "", every: "", gesture: "", text: "Helps pay for the server, new features and events.", inside: [], img: "" });
  for (const i of items) if (!i.id || !i.name || !(i.price >= 100)) throw new Error(`Shop item is missing something: ${JSON.stringify(i)}`);
  writeFileSync(out, JSON.stringify(items, null, 1));
  return items;
}
if (process.argv[1]?.endsWith("shop-items.mjs")) console.log(makeItems(process.argv[2] || "shop-items.json").map((i) => `${i.name} £${i.price / 100} ${i.per}`).join("\n"));
