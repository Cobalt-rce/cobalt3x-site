// The owner control panel. The bot sends everything here sealed, with a key made from the /cblt link.
"use strict";
const $ = (id) => document.getElementById(id);
const page = $("page");
const enc = new TextEncoder(), dec = new TextDecoder();

// ---------- Drawing. Text is always added as text, never as code ----------
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "cls") e.className = v;
    else if (k in e && k !== "list") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x))));
  return e;
}
const draw = (...kids) => page.replaceChildren(...kids.flat().filter(Boolean));
let toastTimer;
function toast(text, bad = false) {
  const t = $("toast");
  t.textContent = String(text).replace(/\*\*/g, "").slice(0, 300);
  t.className = `show${bad ? " bad" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = bad ? "bad" : ""; }, bad ? 6000 : 3000);
}
const num = (n) => Number(n).toLocaleString("en-GB");
const date = (ms, o = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/London", ...o });
function long(ms) {
  const m = Math.max(0, Math.round(ms / 60_000)), d = Math.floor(m / 1440), hrs = Math.floor((m % 1440) / 60);
  return d ? `${d}d${hrs ? ` ${hrs}h` : ""}` : hrs ? `${hrs}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`;
}
const ago = (ms) => (!ms ? "never" : Math.abs(Date.now() - ms) < 60_000 ? "just now" : ms > Date.now() ? `in ${long(ms - Date.now())}` : `${long(Date.now() - ms)} ago`);
// Discord's **bold**, `code` and <t:123:R> times
function rich(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*|__(.+?)__|```(?:\w*\n)?([\s\S]+?)```|`([^`]+)`|<t:(\d+)(?::(\w))?>|<a?(:\w+:)\d+>|\\([*_~`|>\\])/g;
  let at = 0;
  for (const m of String(text ?? "").matchAll(re)) {
    out.push(text.slice(at, m.index));
    if (m[1] ?? m[2]) out.push(h("b", null, rich(m[1] ?? m[2])));
    else if (m[3] ?? m[4]) out.push(h("code", null, m[3] ?? m[4]));
    else if (m[5]) out.push(m[6] === "R" ? ago(m[5] * 1000) : date(m[5] * 1000));
    else out.push(m[7] ?? m[8]);
    at = m.index + m[0].length;
  }
  out.push(String(text ?? "").slice(at));
  return out;
}
const answer = (r) => h("div", { cls: "fields" }, r.text ? h("p", { cls: "out" }, rich(r.text)) : null,
  (r.boxes ?? []).map((b) => [b.title && h("h2", null, b.title), b.text && h("p", { cls: "out" }, rich(b.text)), ...(b.fields ?? []).map(([t, v]) => h("div", null, h("b", null, t), h("p", { cls: "out sub" }, rich(v))))]));
function confirmBox({ title, text, yes = "Yes", bad = false, type }) {
  return new Promise((done) => {
    const box = $("ask");
    const input = type && h("input", { placeholder: `Type ${type}`, autocomplete: "off", "aria-label": `Type ${type} to confirm` });
    box.replaceChildren(h("form", { method: "dialog", onsubmit: (e) => { if (e.submitter?.value === "yes" && type && input.value.trim().toLowerCase() !== type) { e.preventDefault(); input.focus(); } } },
      h("h2", null, title), h("p", { cls: "out" }, text), input,
      h("div", { cls: "bar" }, h("button", { value: "yes", cls: bad ? "bad" : "main" }, yes), h("button", { value: "no", cls: "plain", formNoValidate: true }, "Cancel"))));
    box.returnValue = "no";
    box.onclose = () => { if (!box.open) done(box.returnValue === "yes"); }; // a late "closed" from the box before this one doesn't count
    if (!box.open) box.showModal();
  });
}

// ---------- Talking to the bot ----------
const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...parts) => { const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all; };
const sha = async (...parts) => new Uint8Array(await crypto.subtle.digest("SHA-256", join(...parts)));
let me = null; // { id, raw, key }
async function use(id, raw) { me = { id, raw, key: await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]) }; }
class Gone extends Error {}
// Pages are fetched ahead of time and kept, so they open straight away. Then they're checked for anything new.
let rustFresh = false;
// Where things spawn. Kept while you move between Entities and Signs
const spot = { player: "", x: "", y: "", z: "" }, quick = { entity: "codelockedhackablecrate" };
const sign = { lines: [{ text: "COBALT 3X", entity: "stone-ore" }], scale: 1, align: "centre", side: "south", distance: 10, raise: 0, gap: 1.25, flat: false };
const THING_COLOURS = { "stone-ore": "#c9ced6", "stone-collectable": "#c9ced6", "metal-ore": "#d98a4e", "metal-collectable": "#d98a4e", "sulfur-ore": "#f0d23c", "sulfur-collectable": "#f0d23c" };
const PAGES = ["kits", "builder", "vehicles", "purge", "broadcasts", "players", "data", "settings", "commands", "shop", "channels", "logs", "access", "home"];
const LOOKS = new Set([...PAGES, "ingame", "tps", "tips", "says", "rust", "entities", "events", "arena", "prison", "tasks", "insights", "live", "viewers", "show", "popcard", "hosttest", "hello", "player", "kitItems", "kitOpen", "suggest", "members", "roles"]);
const kept = new Map(); // page -> { text, at }
let changes = 0, used = null, touched = false, refill = null;
async function call(op, a = {}) {
  if (!LOOKS.has(op)) { changes += 1; kept.clear(); }
  const before = changes;
  const v = await ask(op, a);
  if (!LOOKS.has(op)) { changes += 1; kept.clear(); clearTimeout(refill); refill = setTimeout(getAhead, 400); }
  else if (PAGES.includes(op) && before === changes) kept.set(op, { text: JSON.stringify(v), at: Date.now() });
  return v;
}
async function look(op) {
  const k = kept.get(op);
  if (!k) return call(op);
  used = { op, ...k };
  return JSON.parse(k.text);
}
// In the background, only a dead link matters
function gone(err) { if (err instanceof Gone && me) over(err.message || undefined); return null; }
async function getAhead() {
  for (const op of PAGES) if (me && !kept.has(op)) await call(op).catch(gone);
}
async function freshen(mine) {
  const old = used;
  if (!old || Date.now() - old.at < 3000) return;
  const v = await call(old.op).catch(gone);
  if (v && mine === turn && !touched && !document.querySelector("dialog[open]") && JSON.stringify(v) !== old.text) go(go.now);
}
for (const type of ["input", "click", "focusin"]) page.addEventListener(type, () => { touched = true; });
async function ask(op, a) {
  const { id, key } = me;
  const r = b64(crypto.getRandomValues(new Uint8Array(16)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`ask|${id}`) }, key, enc.encode(JSON.stringify({ op, a, r }))));
  let reply;
  try {
    reply = await fetch("/api/relay/ask", { method: "POST", headers: { "content-type": "application/json", "x-relay": id }, body: JSON.stringify({ m: b64(join(iv, sealed)) }), cache: "no-store" });
  } catch { state("No internet", true); throw new Error("Couldn't reach the website. Check your internet."); }
  if (reply.status === 410) throw new Gone();
  if (reply.status === 504) throw new Error("That's taking a long time. Give it a minute, then check if it worked.");
  if (reply.status === 503) throw new Gone("The bot restarted, or your PC is off. If it's just restarted, give it 20 seconds.");
  if (!reply.ok) throw new Error("The website had a problem. Try again.");
  const { m } = await reply.json();
  if (!m) throw new Gone();
  let v;
  try {
    const raw = unb64(m);
    v = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.subarray(0, 12), additionalData: enc.encode(`reply|${id}|${r}`) }, key, raw.subarray(12))));
  } catch { throw new Gone(); }
  state("Connected");
  if (!v.ok) throw new Error(v.text || "That didn't work.");
  return v.v ?? {};
}
function state(text, bad = false) { $("state").textContent = text; $("state").className = bad ? "bad" : ""; }
function failed(err) {
  if (err instanceof Gone) return over(err.message || undefined);
  toast(err.message, true);
}
// Runs something from a button, and stops double presses
async function act(button, job, said) {
  if (button) button.disabled = true;
  try {
    const r = await job();
    if (said) toast(said === true ? r?.text || "Done" : said);
    return r ?? {};
  } catch (err) { failed(err); return null; } finally { if (button) button.disabled = false; }
}
const btn = (text, job, cls = "", said) => h("button", { type: "button", cls, onclick: (e) => act(e.currentTarget, () => job(e.currentTarget), said) }, text);
function over(text = "This link has been used, or it ran out.") {
  me = null;
  kept.clear();
  try { sessionStorage.removeItem("cobalt-panel"); } catch { /* private mode */ }
  $("tabs").hidden = $("menu").hidden = $("leave").hidden = $("shade").hidden = true;
  document.body.classList.remove("in");
  state("");
  document.querySelector(".float")?.remove();
  draw(h("div", { cls: "card" }, h("h1", null, "Get a new link"), h("p", { cls: "out" }, text), h("p", { cls: "out" }, rich("Type **/cblt** in Discord and open the link it gives you. Only owners can do it."))));
}

// ---------- Small parts ----------
// The live pop picture people put on their stream, shown the way it looks there
const popCard = () => h("div", { cls: "card popcard" }, h("h2", null, "Your pop on stream"), h("p", { cls: "sub out" }, "This is the real one, and it changes by itself. Add it as a link or browser source in TikTok Live Studio or OBS, about 800 x 450."), h("iframe", { src: "/pop", title: "Live pop" }), h("div", { cls: "bar" }, btn("📋 Copy the link", async () => { await navigator.clipboard.writeText(`${location.origin}/pop`); toast("Copied"); }, "main")));
const field = (label, input, help) => h("label", { cls: "field" }, label, input, help ? h("span", null, help) : null);
const pick = (options, value, props) => { const s = h("select", props, options.map(([v, t]) => h("option", { value: v }, t))); s.value = value ?? ""; return s; };
const toggle = (value, change, label) => {
  const box = h("input", { type: "checkbox", cls: "switch", checked: value, role: "switch", "aria-label": label });
  box.onchange = async () => { const want = box.checked; const r = await act(box, () => change(want)); if (r === null || r.value === !want) box.checked = !want; };
  return box;
};
const HOURS = [[0, "Not locked"], [1, "1 hour"], [2, "2 hours"], [3, "3 hours"], [4, "4 hours"], [6, "6 hours"], [8, "8 hours"], [12, "12 hours"], [24, "1 day"], [48, "2 days"], [72, "3 days"], [168, "7 days"]];
const hours = (n) => HOURS.find(([v]) => v === n)?.[1] ?? `${n} hours`;

// ---------- Pages ----------
const pages = {
  builder: () => builderPage(), // in builder.js
  async home() {
    const v = await look("home");
    draw(
      h("h1", null, "Cobalt 3x"),
      h("div", { cls: "grid" },
        h("div", { cls: "stat" }, h("b", null, v.server ? `${v.server.players}/${v.server.max}` : "Offline"), h("span", null, v.server ? `players${v.server.queue ? `, ${v.server.queue} in queue` : ""}` : "server isn't connected")),
        h("div", { cls: "stat" }, h("b", null, `${v.locked}/${v.kits}`), h("span", null, "kits locked")),
        h("div", { cls: "stat" }, h("b", null, v.nextWipe ? long(v.nextWipe - Date.now()) : "Not set"), h("span", null, v.nextWipe ? `to wipe, ${date(v.nextWipe)}` : "next wipe")),
        h("div", { cls: "stat" }, h("b", null, num(v.linked)), h("span", null, "linked accounts"))),
      h("div", { cls: `card${v.purge.on ? " hot" : ""}` }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("h2", null, v.purge.on ? "The purge is on" : "Purge event"), h("div", { cls: "sub" }, v.purge.on ? `${long(v.purge.until - Date.now())} left, ${num(v.purge.claimed)} kits claimed` : "All zones off, free boom kit for everyone")), h("button", { type: "button", cls: "purge", onclick: () => go("purge") }, v.purge.on ? "Open" : "Purge event"))),
      v.test && h("div", { cls: "card" }, h("p", { cls: "out" }, rich("**Test mode is on.** Only you can use the bot. You can turn it off in Bot settings when you're ready."))),
      h("div", { cls: "card" }, h("h2", null, "On or off"), h("div", { cls: "rows" }, v.quick.map(([key, label, on]) => h("div", { cls: "row" }, h("span", { cls: "grow" }, label), toggle(on, (value) => call("setting", { key, value }), label))))),
      h("div", { cls: "card" }, h("h2", null, "Say something in game"), sayBox()),
      h("div", { cls: "card" }, h("h2", null, `Online now (${v.online.length})`), v.online.length ? h("div", { cls: "bar" }, v.online.map((n) => h("button", { type: "button", onclick: () => openPlayer(n) }, n))) : h("p", { cls: "sub out" }, "Nobody's on.")),
      h("div", { cls: "bar" }, btn("Restart the bot", async () => {
        if (await confirmBox({ title: "Restart the bot?", text: "It takes about 20 seconds. You'll need a new /cblt link after. The Rust server isn't touched.", yes: "Restart" })) { await call("run", { name: "restart-bot" }); over("The bot is restarting. Wait about 20 seconds."); }
      })));
  },

  async kits() {
    const v = await look("kits");
    const ticked = new Set();
    const bar = h("div", { cls: "float", hidden: true });
    const again = () => { bar.remove(); return go("kits"); };
    const on = (job, said) => btn(said, async () => { await job([...ticked]); toast("Saved"); await again(); });
    const open = pick(HOURS, 2, { "aria-label": "Hours after wipe" });
    const now = pick([[0, "until I unlock it"], ...HOURS.slice(1).map(([a, b]) => [a, `for ${b}`])], 0, { "aria-label": "How long to lock for" });
    const count = h("b");
    bar.append(count, h("div", { cls: "bar" }, h("span", { cls: "sub" }, "Every wipe, lock for"), open, on((list) => call("wipeSet", { list, hours: Number(open.value) }), "Save")),
      h("div", { cls: "bar" }, h("span", { cls: "sub" }, "Right now"), now, on((list) => call("lock", { list, on: true, hours: Number(now.value) }), "Lock"), on((list) => call("lock", { list, on: false }), "Unlock")));
    for (const s of [open, now]) s.classList.add("short");
    const count2 = () => { bar.hidden = !ticked.size; count.textContent = `${ticked.size} kit${ticked.size === 1 ? "" : "s"} picked`; };
    const boxes = [];
    // The switch turns a kit on or off. "Wipe timers" swaps the switches for tick boxes, for the wipe timers
    let several = false;
    const flip = async (list, want) => { let last; for (const k of list) last = await call("kitOn", { kit: k.kit, on: want }); return last; };
    const row = (k) => {
      const box = !several ? toggle(!k.locked, async (want) => {
        const r = await flip([k], want);
        toast(!want ? `${k.name} is off. Nobody can claim it` : r.role ? `${k.name} is on for anyone with the ${r.role} role` : r.free ? `${k.name} is on, free for everyone` : `${k.name} is on`);
        setTimeout(again, 0);
        return r;
      }, k.name) : h("input", { type: "checkbox", "aria-label": k.name, onchange: () => { if (box.checked) ticked.add(k.kit); else ticked.delete(k.kit); count2(); } });
      boxes.push([box, k]);
      return h("div", { cls: "row" }, box, h("div", { cls: "grow" }, h("b", null, k.name), h("div", { cls: "sub" }, [k.name === k.kit ? "" : k.kit, k.emote && (k.free ? "free for everyone" : `needs ${k.roleName || "a role"}`), k.minutes !== null && `every ${long(k.minutes * 60_000)}`].filter(Boolean).join(" · ")),
        h("div", { cls: "bar" }, h("span", { cls: `tag ${k.locked ? "off" : "on"}` }, k.locked ? (k.until ? `Off, turns on in ${long(k.until - Date.now())}` : "Off") : "On"), h("span", { cls: "tag" }, k.hours ? `Opens ${hours(k.hours)} after wipe` : "Not locked at wipe"))),
        btn("More", () => kitMore(k)));
    };
    const top = h("div", { cls: "bar" }), tip = h("p", { cls: "sub out" }), rows = h("div", { cls: "rows" });
    const next = h("input", { type: "datetime-local", value: v.wipe.next });
    const every = pick([[0, "Just once"], [7, "Every week"], [14, "Every 2 weeks"], [28, "Every 4 weeks"]], v.wipe.every);
    const reset = h("input", { type: "checkbox", checked: v.wipe.resetCooldowns });
    draw(
      h("h1", null, "Kits and wipe"),
      h("div", { cls: "card" }, h("h2", null, "Wipe day"),
        h("p", { cls: "sub out" }, v.wipe.at ? `Next wipe: ${date(v.wipe.at)} UK time. Kits lock by themselves then.` : "Set when wipe is and the kits lock by themselves. Or press Start wipe when it happens."),
        h("div", { cls: "two" }, field("Next wipe (UK time)", next), field("Repeat", every)),
        h("label", { cls: "bar" }, reset, "Reset everyone's kit cooldowns at wipe"),
        h("div", { cls: "bar" }, btn("Save", async () => { await call("wipeSet", { next: next.value, every: Number(every.value), resetCooldowns: reset.checked }); toast("Saved"); await again(); }, "main"),
          btn("Start wipe now", async () => {
            const n = v.kits.filter((k) => k.hours).length;
            if (!await confirmBox({ title: "Start wipe now?", text: n ? `${n} kits will lock now and open by themselves after their own time.` : "No kit has a wipe timer yet, so nothing would lock. Pick some kits below first.", yes: "Start wipe" })) return;
            const r = await call("wipeStart"); toast(r.text); await again();
          }))),
      h("div", { cls: "card" }, h("div", { cls: "bar" }, h("h2", null, "Kits"), top),
        tip, rows));
    const paint = () => {
      ticked.clear(); boxes.length = 0; count2();
      rows.replaceChildren(...v.kits.map(row));
      tip.textContent = several ? "Tick the kits you want to change." : "Turn a kit on and anyone with its Discord role can claim it in game. Turn it off and nobody can.";
      const all = (want) => btn(want ? "All on" : "All off", async () => {
        if (!await confirmBox({ title: want ? "Turn every kit on?" : "Turn every kit off?", text: want ? "Paid kits still need their Discord role. Free kits open for everyone." : "Nobody can claim any kit until you turn it back on.", yes: want ? "Turn them on" : "Turn them off" })) return;
        await flip(v.kits, want); toast("Saved"); await again();
      });
      top.replaceChildren(...(several ? [btn("Tick all", () => { const t = ticked.size < boxes.length; for (const [box, k] of boxes) { box.checked = t; if (t) ticked.add(k.kit); else ticked.delete(k.kit); } count2(); }), btn("Done", () => { several = false; paint(); })]
        : [all(true), all(false), btn("Wipe timers", () => { several = true; paint(); })]));
    };
    paint();
    document.body.append(bar);
  },

  async vehicles() {
    const v = await look("vehicles");
    const fuel = h("input", { type: "number", min: 0, max: 1000, value: v.fuel, inputMode: "numeric", "aria-label": "Low grade given with each vehicle" });
    draw(h("h1", null, "Vehicles"),
      h("div", { cls: "card" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("b", null, "Vehicles in game"), h("div", { cls: "sub" }, "Players do Let's Go, then the gesture for the one they want.")), toggle(v.on, (value) => call("setting", { key: "vehicle_emotes", value }), "Vehicles in game")),
        h("div", { cls: "row wrap" }, h("div", { cls: "grow" }, h("b", null, "Low grade they get"), h("div", { cls: "sub" }, "Given with every vehicle that has fuel turned on.")), h("div", { cls: "bar slim" }, fuel, btn("Save", async () => { const r = await call("setting", { key: "vehicle_fuel", value: fuel.value }); toast(String(r.value) === fuel.value ? "Saved" : r.text, String(r.value) !== fuel.value); }, "main")))),
      h("div", null, btn("Add a vehicle", () => vehicleEdit(null, v), "main")),
      h("div", { cls: "card" }, h("div", { cls: "rows" }, v.list.map((x) => h("div", { cls: "row" }, h("span", { cls: "big" }, x.icon), h("div", { cls: "grow" }, h("b", null, x.label), h("div", { cls: "sub" }, `${x.emote ? emoteName(x.emote).split(": ").slice(1).join(": ") : "Only through /actions"} · ${x.minutes ? `every ${long(x.minutes * 60_000)}` : "no wait"} · ${x.fuel ? "with fuel" : "no fuel"}${x.parts ? " and engine parts" : ""}`)),
        toggle(!x.off, (on) => call("vehicleSave", { ...x, off: !on }).then(() => { x.off = !on; return {}; }), x.label), btn("Edit", () => vehicleEdit(x, v)))))));
  },

  async purge() {
    const v = await look("purge");
    let emote = v.emote;
    const face = h("b");
    const show = () => { face.textContent = emote ? emoteName(emote) : "Not picked yet"; };
    show();
    const again = () => go("purge");
    const kit = pick([["", "Pick your boom kit"], ...(v.kit && !v.kits.some(([k]) => k === v.kit) ? [[v.kit, v.kitName]] : []), ...v.kits.map(([k, n]) => [k, n === k ? n : `${n} (${k})`])], v.kit);
    const times = [30, 60, 90, 120, 180, 240, 360, 720, 1440];
    const length = pick([...new Set([...times, v.minutes])].sort((a, b) => a - b).map((m) => [m, long(m * 60_000)]), v.minutes);
    const waits = [[0, "One each"], [15, "Every 15m"], [30, "Every 30m"], [60, "Every 1h"], [120, "Every 2h"]];
    const wait = pick([...waits, ...(waits.some(([m]) => m === v.wait) ? [] : [[v.wait, `Every ${long(v.wait * 60_000)}`]])], v.wait);
    const save = () => call("purgeSet", { kit: kit.value, emote, minutes: Number(length.value), wait: Number(wait.value) });
    draw(h("h1", null, "Purge event"),
      h("div", { cls: `card${v.on ? " hot" : ""}` }, v.on
        ? [h("h2", null, "The purge is on"), h("div", { cls: "grid" }, h("div", { cls: "stat" }, h("b", null, long(v.until - Date.now())), h("span", null, `left, ends ${date(v.until, { hour: "2-digit", minute: "2-digit" })}`)), h("div", { cls: "stat" }, h("b", null, num(v.claimed)), h("span", null, `${v.kitName} claimed`))),
          h("p", { cls: "out" }, rich(`Every zone is open. Players do **${emoteName(v.emote)}** for a free **${v.kitName}**.`)),
          h("div", null, btn("End the purge", async () => { if (!await confirmBox({ title: "End the purge?", text: "Offline protection comes back on, and the free kit stops.", yes: "End it" })) return; const r = await call("purgeStop"); toast(r.text); await again(); }, "bad"))]
        : [h("p", { cls: "out" }, "Turns off every offline protection zone, tells the whole server, and lets everyone claim a free boom kit with a gesture. It all goes back to normal by itself when the time's up."),
          h("p", { cls: "sub out" }, `${v.zones} ${v.zones === 1 ? "zone" : "zones"} up, ${v.closed} protected right now.${v.test ? " Test mode is on, so only you can claim the kit, and the messages only go to you." : ""}`),
          h("div", null, btn("Start the purge", async () => {
            await save();
            if (!kit.value) return toast("Pick your boom kit first", true);
            if (!emote) return toast("Pick a gesture first", true);
            if (!await confirmBox({ title: "Start the purge?", text: `Every base can be raided for ${long(Number(length.value) * 60_000)}, even if the owner's offline. ${v.test ? "" : "Everyone on the server gets told."}`, yes: "Start the purge", bad: true })) return;
            const r = await call("purgeStart"); toast(r.text); await again();
          }, "purge"))]),
      !v.on && h("div", { cls: "card" }, h("h2", null, "Set it up"), h("div", { cls: "two" }, field("Boom kit", kit), field("How long", length), field("How often can they claim it", wait)),
        h("div", { cls: "row" }, h("div", { cls: "grow" }, h("div", { cls: "sub" }, "Gesture in game"), face), h("button", { type: "button", onclick: async () => { const e = await emotePick({ emotes: v.emotes, taken: (x) => v.taken[x] ?? null, none: "No gesture", text: "Players do this during the purge to get the boom kit." }, emote); if (e !== null) { emote = e; show(); } } }, "Change")),
        h("div", { cls: "bar" }, btn("Save", async () => { await save(); toast("Saved"); }, "main"), kit.value ? btn("Look at the kit", async () => { const r = await call("kitOpen", { kit: kit.value }); await confirmBox({ title: kit.selectedOptions[0].textContent, text: r.items.map((x) => `${num(x.a)} x ${kitInfo(x.c).n}`).join("\n"), yes: "OK" }); }) : null)),
      h("p", { cls: "sub out" }, "This opens the zones made with this bot. Zones from another bot aren't touched."));
    if (v.on) every(20_000, async () => { kept.delete("purge"); if (go.now === "purge") await again(); });
  },

  async broadcast() {
    const v = await look("broadcasts");
    const text = h("textarea", { cls: "bc-text", maxLength: 3000, placeholder: "WIPE IS LIVE!", "aria-label": "Message" });
    text.value = bcDraft.text;
    const secs = h("input", { type: "number", min: 1, value: bcDraft.n, inputMode: "numeric", "aria-label": "How long" });
    const unit = pick([[1, "seconds"], [60, "minutes"], [3600, "hours"]], bcDraft.unit, { "aria-label": "Seconds or minutes" });
    const total = () => Math.round(Number(secs.value) * Number(unit.value));
    const screen = h("div"), clock = h("span");
    const show = () => {
      Object.assign(bcDraft, { text: text.value, n: secs.value, unit: unit.value });
      const s = total();
      clock.textContent = s >= 3600 ? `${Math.floor(s / 3600)}H ${Math.floor((s % 3600) / 60)}M` : s >= 60 ? `${Math.floor(s / 60)}M ${s % 60}S` : `${s || 0}S`;
      screen.replaceChildren(...bcDraw(text.value || "Your message", v.colours));
    };
    text.oninput = secs.oninput = unit.onchange = show;
    // Puts a tag around what's picked, or where the cursor is
    const wrap = (a, b) => { const { selectionStart: x, selectionEnd: y, value } = text; const mid = value.slice(x, y); text.value = value.slice(0, x) + a + mid + b + value.slice(y); text.focus(); text.setSelectionRange(x + a.length, x + a.length + mid.length); show(); };
    const mini = (label, job, title) => h("button", { type: "button", cls: "mini", title, "aria-label": title, onclick: job }, label);
    const colours = Object.entries(v.colours).map(([name, c]) => { const b = mini("", () => wrap(`[${name}]`, `[/${name}]`), name); b.classList.add("bc-dot"); b.style.background = c; return b; });
    const from = h("input", { type: "color", value: "#2f7bff", "aria-label": "Fade from" }), to = h("input", { type: "color", value: "#7fd4ff", "aria-label": "Fade to" });
    const need = () => { if (!text.value.trim()) { text.focus(); throw new Error("Type a message first."); } return { text: text.value, seconds: total() }; };
    const leftTag = h("span", { cls: "tag" });
    const live = v.live && h("div", { cls: "card" }, h("h2", null, "On screen now"), h("p", { cls: "bc-saved" }, v.live.text), h("div", { cls: "bar" }, leftTag, btn("Stop it", async () => { await call("broadcastStop"); toast("Stopped"); await go("broadcast"); }, "bad")));
    draw(h("h1", null, "Broadcast"),
      h("p", { cls: "sub out" }, "A pop-up in the corner of everyone's screen. Only one shows at a time, and the newest one wins."),
      h("div", { cls: "bc" },
        h("div", { cls: "card" }, h("div", { cls: "bar" }, colours), h("div", { cls: "bar" }, mini("B", () => wrap("[b]", "[/b]"), "Bold"), mini("I", () => wrap("[i]", "[/i]"), "Italic"), mini("Bigger", () => wrap("[size=150]", "[/size]"), "Bigger"), h("span", { cls: "bc-fade" }, from, to, mini("Fade", () => wrap(`{gradient:${from.value.slice(1)}>${to.value.slice(1)}}`, "{/gradient}"), "Fade between the two colours"))),
          text, h("p", { cls: "sub out" }, "Pick some words, then press a colour."),
          h("div", { cls: "two" }, field("How long on screen", secs), field("Time", unit)),
          h("div", { cls: "bar" }, btn("Send to everyone", async () => { await call("broadcastSend", need()); toast("Sent"); await go("broadcast"); }, "main"), btn("Save for later", async () => { await call("broadcastSave", need()); toast("Saved"); await go("broadcast"); }))),
        h("div", { cls: "bc-side" }, h("div", { cls: "bc-screen" }, h("div", { cls: "bc-pop" }, h("div", { cls: "bc-timer" }, h("i"), clock), h("b", null, "SERVER BROADCAST"), h("div", { cls: "bc-body" }, screen)), h("small", null, "How it'll look in game")),
          live,
          h("div", { cls: "card" }, h("h2", null, "No red timer in game?"), h("p", { cls: "sub out" }, `Be in the server, then press this. ${v.ways} numbered pop-ups come up, one every ${v.gap} seconds. Everyone online sees them. Then tap the number that had the red timer.`),
            h("div", { cls: "bar" }, btn("Find the timer", async () => { await call("broadcastFind"); toast("Watch the top right of your screen in game"); }, "main"), btn("Stop them", async () => { await call("broadcastStop"); toast("Stopped"); }, "bad")),
            h("div", { cls: "sub" }, "Which one had the timer?"),
            h("div", { cls: "bar" }, Array.from({ length: v.ways }, (_, n) => btn(String(n + 1), async () => { await call("broadcastPick", { n: n + 1 }); toast(`Using number ${n + 1} from now on`); await go("broadcast"); }, v.way === n + 1 ? "main" : "")))))),
      v.saved.length ? h("div", { cls: "card" }, h("h2", null, "Saved"), h("div", { cls: "rows" }, v.saved.map((b) => h("div", { cls: "row wrap" }, h("div", { cls: "grow bc-saved" }, bcDraw(b.text, v.colours)), h("div", { cls: "bar" }, h("span", { cls: "tag" }, b.seconds >= 60 ? long(b.seconds * 1000) : `${b.seconds}s`),
        btn("Send", async () => { if (await confirmBox({ title: "Send this to everyone?", text: b.text.replace(/\[[^\]]*\]|\{[^}]*\}/g, ""), yes: "Send" })) { await call("broadcastSend", { text: b.text, seconds: b.seconds }); toast("Sent"); } }),
        btn("Edit", () => { text.value = b.text; secs.value = b.seconds; unit.value = "1"; show(); scrollTo(0, 0); text.focus(); }), btn("Remove", async () => { await call("broadcastRemove", { id: b.id }); await go("broadcast"); }, "bad")))))) : null);
    if (live) { // counts down by itself and goes when it's over
      const until = Date.now() + v.live.left * 1000;
      const count = () => { const left = Math.round((until - Date.now()) / 1000); if (left < 1) live.remove(); if (left < 1 || !live.isConnected) return clearInterval(every); leftTag.textContent = left < 60 ? `${left}s left` : left < 3600 ? `${Math.floor(left / 60)}m ${left % 60}s left` : `${long(left * 1000)} left`; };
      const every = setInterval(count, 1000);
      count();
    }
    show();
    used = null;
  },

  async ingame() {
    const top = h("div", { cls: "row wrap" }), here = h("div", { cls: "ig" }), rest = h("div", { cls: "ig" }), extra = h("div", { cls: "card" });
    let v = null, seen = "";
    // Ping and time change every few seconds, so they're swapped in place. The rest is only drawn again if it's different
    const show = (n) => {
      v = n;
      const same = JSON.stringify([n.me, n.others, n.muted, n.online.map(({ ping, seconds, health, ...p }) => p)]);
      if (same === seen) { for (const p of n.online) { const e = here.querySelector(`[data-who="${CSS.escape(p.name)}"] .ig-now`); if (e) e.textContent = igNow(p); } return; }
      seen = same;
      const on = [...n.online].sort((a, b) => IG_ORDER.indexOf(a.rank) - IG_ORDER.indexOf(b.rank) || a.name.localeCompare(b.name));
      top.replaceChildren(h("div", { cls: "grow" }, h("h1", null, `In game (${num(on.length)})`), h("div", { cls: "sub" }, on.length ? "Everyone on the server right now. This updates by itself." : "Nobody's on the server right now.")),
        on.length ? h("button", { type: "button", cls: "main", onclick: () => giveBox("*", on.length) }, "Give everyone something") : "");
      here.replaceChildren(...on.map((p) => igRow(p, n.me, refresh, true)));
      here.hidden = !on.length;
      const off = [...n.others, ...n.muted].sort((a, b) => IG_ORDER.indexOf(a.rank) - IG_ORDER.indexOf(b.rank) || a.name.localeCompare(b.name));
      rest.replaceChildren(...(off.length ? off.map((p) => igRow(p, n.me, refresh, false)) : [h("p", { cls: "sub out" }, "Nobody else has a rank.")]));
    };
    const refresh = async () => show(await call("ingame"));
    show(await call("ingame"));
    const who = h("input", { placeholder: "Their gamertag", autocapitalize: "off", autocomplete: "off", spellcheck: false, "aria-label": "Gamertag" }), as = pick(IG_RANKS.slice(1), "VIP", { "aria-label": "Rank" });
    extra.append(h("h2", null, "Ranks of people who aren't on"), h("p", { cls: "sub out" }, "Each person has one rank. Giving them a new one takes the old one off."), rest,
      h("div", { cls: "two ig-add" }, who, as, btn("Give rank", async () => { if (!who.value.trim()) return void toast("Type a gamertag first", true); if (await igRank(who.value.trim(), as.value, "")) { who.value = ""; await refresh(); } }, "main")));
    draw(top, here, extra);
    every(8000, async () => { if (!document.querySelector("dialog[open]") && !page.querySelector("select:focus")) await refresh(); });
  },

  // ---------- Teleports: this map's monuments, the owner's own places, and whether players can use them ----------
  async teleports() {
    let v = await call("tps");
    const again = async () => { v = await call("tps"); show(); };
    const flip = (label, on, job) => { const s = h("input", { type: "checkbox", cls: "switch", checked: on, "aria-label": label }); s.onchange = async () => { s.disabled = true; let done = false; try { done = await job(s.checked); } catch (err) { failed(err); } s.disabled = false; if (done === false) s.checked = !s.checked; }; return s; };
    const setting = (key, label, help, ask) => h("label", { cls: "tp-set" }, h("span", { cls: "grow" }, h("b", null, label), h("small", null, help)), flip(label, v[key === "teleports_on" ? "on" : "homes"], async (on) => {
      if (on && !await confirmBox({ title: ask, text: key === "teleports_on" ? `Players will be able to use /tp to ${v.places.filter((p) => p.on && !p.old && p.name !== "prison").length} places, every ${v.wait} minutes.` : `Players will be able to save a home with /home and go back to it every ${v.homeWait} minutes.`, yes: "Turn it on" })) return false;
      await call("setting", { key, value: on }); toast(on ? "Turned on" : "Turned off"); await again(); return true;
    }));
    const goThere = (p) => btn("Go there", async () => { const r = await call("tpMove", { who: v.me, to: { place: p.name } }); toast(`You're at ${r.where}`); });
    const place = (p) => h("div", { cls: `tp-row${p.old ? " gone" : ""}` },
      h("div", { cls: "tp-name" }, h("b", null, p.name), p.moved && h("span", { cls: "tag" }, "Your spot"), p.old && h("span", { cls: "tag bad" }, "From the last map"), h("small", null, p.at.map((n) => num(Math.round(n))).join(", "))),
      p.name === "prison" ? h("small", { cls: "tp-show" }, "Staff only") : h("label", { cls: "tp-show" }, flip(`Players can pick ${p.name}`, p.on && !p.old, async (on) => { if (p.old) { toast("Save it again on this map first", true); return false; } await call("tpAllow", { name: p.name, on }); p.on = on; toast(on ? `Players can pick ${p.name}` : `${p.name} is hidden from players`); return true; }), "Players"),
      h("div", { cls: "tp-do" }, !p.old && goThere(p),
        btn(p.monument ? "Use my spot" : "Move it to me", async () => { if (!await confirmBox({ title: `Move ${p.name}?`, text: "It'll take people to where you're standing in game right now.", yes: "Use my spot" })) return; await call("tpPut", { name: p.name }); toast(`${p.name} is where you're standing now`); await again(); }),
        p.moved && btn("Put it back", async () => { await call("tpRemove", { name: p.name }); toast("Back to the bot's spot"); await again(); }),
        !p.monument && btn("Remove", async () => { if (!await confirmBox({ title: `Remove ${p.name}?`, text: "Nobody can teleport there any more.", yes: "Remove", bad: true })) return; await call("tpRemove", { name: p.name }); await again(); }, "bad")));
    const name = h("input", { placeholder: "Name, like Arena", maxLength: 40, "aria-label": "Name of the place" });
    const xyz = ["X", "Y", "Z"].map((l) => h("input", { type: "number", step: "any", inputMode: "decimal", placeholder: l, "aria-label": l }));
    const save = async (at) => {
      if (!name.value.trim()) return void toast("Give it a name first", true);
      if (at && xyz.some((x) => x.value.trim() === "")) return void toast("Type all three numbers", true);
      const r = await call("tpPut", { name: name.value.trim(), ...(at && { at: xyz.map((x) => Number(x.value)) }) });
      toast(`Saved ${r.name}`); name.value = ""; for (const x of xyz) x.value = ""; await again();
    };
    const top = h("div"), players = h("div", { cls: "card" }), monuments = h("div", { cls: "card" }), mine = h("div", { cls: "card" }), saved = h("div", { cls: "tp-list" });
    const count = h("h2", null, "Monuments"), found = h("p", { cls: "sub out" }), list = h("div", { cls: "tp-list" }), map = h("div", { cls: "tp-map" });
    const isMe = (n) => v.me && n.toLowerCase() === v.me.toLowerCase();
    // Tapping a pin: go there, or send someone
    const pinBox = (p) => {
      const others = v.online.filter((n) => !isMe(n)), who = pick([["", "Pick a player"], ...others.map((n) => [n, n])], "", { "aria-label": "Player" });
      const move = async (name) => { const r = await call("tpMove", { who: name, to: { place: p.name } }); $("ask").close(); toast(isMe(r.name) ? `You're at ${r.where}` : `${r.name} is at ${r.where}`); };
      askBox(h("div", { cls: "ig-give" }, h("h2", null, p.name), h("p", { cls: "sub out" }, p.at.map((n) => num(Math.round(n))).join(", ")), btn("Go there", () => move(v.me), "main"),
        others.length ? h("div", { cls: "ig-kit" }, who, btn("Send them", () => (who.value ? move(who.value) : void toast("Pick a player first", true)))) : null, h("div", { cls: "bar" }, shut("Close"))));
    };
    const picture = h("img", { src: "/api/map", alt: "This wipe's map", width: 1024, height: 1024, onerror: () => { map.hidden = true; } });
    const drawMap = () => {
      const size = Number(v.map.split(":")[1]);
      map.hidden = !v.picture || !size;
      if (map.hidden) return;
      map.replaceChildren(picture, ...v.places.filter((p) => !p.old).map((p) => {
        const pin = h("button", { type: "button", cls: `tp-pin${p.monument ? "" : " mine"}`, title: p.name, "aria-label": p.name, onclick: () => pinBox(p) }, h("span", null, p.name.replace(/ \(.*/, "")));
        pin.style.left = `${Math.min(98, Math.max(2, (p.at[0] / size + 0.5) * 100))}%`;
        pin.style.top = `${Math.min(98, Math.max(2, (0.5 - p.at[2] / size) * 100))}%`;
        return pin;
      }));
    };
    monuments.append(h("div", { cls: "row wrap" }, h("div", { cls: "grow" }, count, found), btn("Find them again", async () => { v = await call("tpFind"); show(); toast(`Found ${v.places.filter((p) => p.monument).length} monuments`); })), map, h("p", { cls: "sub out tp-hint" }, "The switches pick which ones players can use, once teleports are on."), list);
    mine.append(h("h2", null, "Your own places"), h("p", { cls: "sub out" }, "Stand where you want it in game, type a name, then save."), h("div", { cls: "tp-add" }, name, btn("Save where I'm standing", () => save(false), "main")),
      h("details", { cls: "tp-type" }, h("summary", null, "Or type the exact coordinates"), h("div", { cls: "tp-xyz" }, ...xyz, btn("Save these", () => save(true)))), saved);
    const show = () => {
      const m = v.places.filter((p) => p.monument), own = v.places.filter((p) => !p.monument);
      top.replaceChildren(h("h1", null, "Teleports"), h("p", { cls: "sub" }, v.on ? "Players can use them." : "Off for players. Only you can move people, from here or the In game page."));
      players.replaceChildren(h("h2", null, "Players"), setting("teleports_on", "Players can teleport", "With /tp, or the claim button in Discord", "Turn teleports on for everyone?"), setting("homes_on", "Players can use /home", "Save a spot and go back to it", "Turn homes on for everyone?"),
        h("div", { cls: "tp-set" }, h("span", { cls: "grow" }, h("b", null, "Wait between teleports"), h("small", null, "In minutes")), wait()));
      count.textContent = m.length ? `Monuments (${m.length})` : "Monuments";
      found.textContent = m.length ? `Found by the bot on this map, ${ago(v.at)}. A new map gets looked at by itself.` : v.connected ? "Not looked for yet. Press the button." : "The Rust server isn't connected right now.";
      drawMap();
      list.replaceChildren(...m.map(place));
      list.classList.toggle("asleep", !v.on);
      saved.classList.toggle("asleep", !v.on);
      saved.replaceChildren(...own.map(place));
    };
    const wait = () => { const n = h("input", { type: "number", min: 0, max: 1440, value: v.wait, inputMode: "numeric", "aria-label": "Minutes between teleports" }); n.onchange = async () => { const m = Number(n.value); if (!Number.isInteger(m) || m < 0 || m > 1440) { toast("Pick 0 to 1440 minutes", true); n.value = v.wait; return; } try { await call("setting", { key: "teleport_cooldown_minutes", value: m }); v.wait = m; toast("Saved"); } catch (err) { failed(err); } }; return n; };
    show();
    draw(top, players, monuments, mine);
  },

  // ---------- Events: the owner's own, docked cargo, and the game's ----------
  async events() {
    let v = await call("events");
    const top = h("div"), mine = h("div", { cls: "tips" }), ideas = h("div", { cls: "bar ev-ideas" }), ship = h("div", { cls: "card" }), games = h("div", { cls: "card" });
    const flip = (label, on, job) => { const s = h("input", { type: "checkbox", cls: "switch", checked: on, "aria-label": label }); s.onchange = async () => { s.disabled = true; try { await job(s.checked); } catch (err) { s.checked = !s.checked; failed(err); } s.disabled = false; }; return s; };
    const again = async () => { v = await call("events"); show(); };
    const sees = () => (v.online ? `${v.online} on right now.` : "Nobody's on right now.");

    const every = (e) => e.every ?? (e.hours ?? 0) * 60, spotsOf = (e) => e.spots ?? [{ place: e.place, at: e.at ?? null, n: null }];
    const row = (e) => h("div", { cls: "tip" },
      h("div", { cls: "tip-head" }, h("b", null, `${e.emoji} ${e.name}`), e.until ? h("span", { cls: "tag on" }, `On now, ends ${ago(e.until).replace("just now", "any second")}`) : every(e) ? h("label", null, flip(`${e.name} timer`, e.on, async (on) => { v = await call("eventFlip", { id: e.id, on }); show(); toast(on ? `Starts by itself every ${long(every(e) * 60_000)}` : "Timer off"); })) : null),
      h("p", { cls: "sub out" }, `${e.place || "Your own spot"}: ${e.what}${spotsOf(e).length > 1 ? (e.one ? ", at one of them each time" : ", at each one") : ""}`, h("br"), every(e) ? `Every ${long(every(e) * 60_000)}${e.players ? `, with ${e.players} or more on` : ""}${e.on ? "" : " (timer off)"}` : "Only when you press Start"),
      e.lost && h("span", { cls: "tag bad" }, spotsOf(e).length > 1 ? "One of its spots is gone. Press Edit and pick a new one" : "That spot's gone. Press Edit and pick a new one"),
      h("div", { cls: "tip-text" }, ...inGame(e.out)),
      h("div", { cls: "bar" },
        e.until ? btn("End it", async () => { v = await call("eventEnd", { id: e.id }); show(); toast("Told everyone it's over"); })
          : btn("Start it now", async () => { if (!await confirmBox({ title: `Start ${e.name}?`, text: `It spawns ${e.what} at ${e.place || "your spot"} and tells everyone in game and in Discord. ${sees()}`, yes: "Start it" })) return; const r = await call("eventRun", { id: e.id }); toast(r.text); await again(); }, "main"),
        btn("Edit", () => edit(e)),
        btn("Remove", async () => { if (!await confirmBox({ title: `Remove ${e.name}?`, text: "Anything it already spawned stays in game.", yes: "Remove", bad: true })) return; v = await call("eventRemove", { id: e.id }); show(); }, "bad")));

    const edit = (e) => {
      const things = e.things.map((t) => ({ ...t })), kinds = h("div", { cls: "ev-things" });
      const n = (value, min, max, label) => h("input", { type: "number", value, min, max, inputMode: "numeric", "aria-label": label });
      const name = h("input", { value: e.name, maxLength: 30, placeholder: "Crate Rush" }), emoji = h("input", { value: e.emoji, maxLength: 8, "aria-label": "Emoji" });
      // Up to 5 spots. Each can have its own amounts
      const spots = spotsOf(e).map((s) => ({ place: s.place || "", at: s.at ? [...s.at] : null, n: s.n ? [...s.n] : null })), where = h("div", { cls: "ev-spots" }), one = h("input", { type: "checkbox", cls: "switch", checked: Boolean(e.one), "aria-label": "Only one of them each time" });
      const oneRow = h("label", { cls: "say-first" }, h("span", null, "Only one of them each time, picked at random"), one);
      const thingName = (code) => v.groups.flatMap((g) => g.items).find((i) => i.code === code)?.name ?? code;
      const drawSpots = () => {
        where.replaceChildren(...spots.map((s, i) => {
          const place = pick([...v.places.map((p) => [p, p]), ["", "My own spot"]], s.at ? "" : v.places.includes(s.place) ? s.place : v.places[0] ?? "", { "aria-label": `Spot ${i + 1}` });
          if (!s.at) s.place = place.value;
          const xyz = ["X", "Y (height)", "Z"].map((l, a) => { const x = h("input", { type: "number", step: "any", inputMode: "decimal", value: Number.isFinite(s.at?.[a]) ? s.at[a] : "" }); x.oninput = () => { s.at ??= [NaN, NaN, NaN]; s.at[a] = x.value.trim() === "" ? NaN : Number(x.value); }; return [l, x]; });
          const own = h("div", { cls: "fields", hidden: !s.at && Boolean(s.place) }, h("div", { cls: "sg-three" }, xyz.map(([l, x]) => field(l, x))), btn("📍 Use where I'm standing", async () => { const r = await call("whereIs", { player: v.me }); s.at = r.at.map((x) => Math.round(x * 10) / 10); drawSpots(); toast("Got your spot"); }));
          place.onchange = () => { if (place.value) { s.place = place.value; s.at = null; } else { s.place = ""; s.at = [NaN, NaN, NaN]; } own.hidden = Boolean(place.value); };
          if (!s.at && !s.place) s.at = [NaN, NaN, NaN];
          const amounts = spots.length > 1 && h("div", { cls: "ev-amounts" }, things.map((t, a) => { const x = h("input", { type: "number", min: 0, max: 20, inputMode: "numeric", placeholder: String(t.n), value: s.n?.[a] ?? "", "aria-label": `How many ${thingName(t.entity)} here` }); x.oninput = () => { s.n = things.map((_, b) => s.n?.[b] ?? null); s.n[a] = x.value.trim() === "" ? null : Number(x.value); }; return h("label", null, thingName(t.entity), x); }));
          return h("div", { cls: "ev-spot" }, h("div", { cls: "ev-thing ev-where" }, place, spots.length > 1 ? h("button", { type: "button", cls: "mini", "aria-label": `Take spot ${i + 1} off`, onclick: () => { spots.splice(i, 1); drawSpots(); } }, "×") : null), own, amounts);
        }), ...(spots.length < 5 ? [h("button", { type: "button", cls: "mini", onclick: () => { spots.push({ place: v.places[0] ?? "", at: null, n: null }); drawSpots(); } }, "Add another spot")] : []), ...(spots.length > 1 ? [h("p", { cls: "sub out" }, "Leave an amount empty for the normal one. 0 skips it at that spot.")] : []));
        oneRow.hidden = spots.length < 2;
      };
      const drawThings = () => kinds.replaceChildren(...things.map((t, i) => { const many = n(t.n, 1, 20, "How many"); many.oninput = () => { t.n = Number(many.value); };
        return h("div", { cls: "ev-thing" }, many, thingSelect(v, t.entity, (x) => { t.entity = x; drawSpots(); }, "What to spawn"), things.length > 1 ? h("button", { type: "button", cls: "mini", "aria-label": "Take this off", onclick: () => { things.splice(i, 1); for (const s of spots) s.n?.splice(i, 1); drawThings(); drawSpots(); } }, "×") : null); }),
      things.length < 5 ? h("button", { type: "button", cls: "mini", onclick: () => { things.push({ entity: "crate_elite", n: 1 }); drawThings(); drawSpots(); } }, "Add something else") : "");
      drawThings(); drawSpots();
      const spread = n(e.spread, 0, 60), mins = n(every(e), 0, 10_080), players = n(e.players, 0, 100), minutes = n(e.minutes, 0, 240), say = sayEditor(e.say, "CRATE RUSH AT LAUNCH SITE!");
      const box = askBox(h("div", { cls: "say-box" }, h("h2", null, e.id ? `Edit ${e.name}` : "New event"),
        h("div", { cls: "ev-name" }, field("Emoji", emoji), field("Name", name)),
        h("b", null, "What spawns"), kinds, h("b", null, "Where"), where, oneRow, field("How spread out, in metres", spread),
        h("div", { cls: "sg-three" }, field("Every how many minutes", mins, "60 = every hour. 0 = only when you press it"), field("Players needed", players, "For the timer"), field("Ends after, minutes", minutes, "0 = never says it's over")),
        h("b", null, "Message in game"), say.box,
        h("div", { cls: "bar" }, btn("Save", async () => {
          if (spots.some((s) => s.at && s.at.some((x) => !Number.isFinite(x)))) return void toast("Press Use where I'm standing, or type all three numbers", true);
          v = await call("eventPut", { id: e.id, name: name.value, emoji: emoji.value, spots, one: spots.length > 1 && one.checked, things, spread: Number(spread.value), every: Number(mins.value), players: Number(players.value), minutes: Number(minutes.value), say: say.get() });
          box.close(); show(); toast(e.id ? "Saved" : "Saved. Nothing's started yet");
        }, "main"), shut())));
      box.classList.add("ig-wide");
      box.onclose = () => box.classList.remove("ig-wide");
    };
    const NEW = (name, emoji, place, things, text, colours, o = {}) => ({ name, emoji, place, at: null, things: things.map(([entity, n]) => ({ entity, n })), spread: 10, every: 0, players: 0, minutes: 30, say: { text, colours, first: true }, ...o });
    const IDEAS = [
      NEW("Crate Rush", "📦", "Launch Site", [["codelockedhackablecrate", 1], ["crate_elite", 4]], "CRATE RUSH AT LAUNCH SITE!\nA locked crate and 4 elites. Go fight for it!", ["#2f7bff", "#7fd4ff"]),
      NEW("Drop Party", "🪂", "Airfield", [["supply_drop", 5]], "DROP PARTY AT AIRFIELD!\n5 supply drops, first come first served.", ["#ffd23c", "#ff9a00"], { spread: 40 }),
      NEW("Bear Attack", "🐻", "Outpost", [["bear", 8]], "BEAR ATTACK!\n8 bears are loose. Good luck.", ["#ff9a00", "#ff2d2d"], { spread: 40, minutes: 0, place: v.places.find((p) => /dome|airfield/i.test(p)) ?? v.places[0] ?? "" }),
      NEW("Barrel Madness", "🛢️", "Airfield", [["loot_barrel_1", 10], ["loot_barrel_2", 10]], "BARREL MADNESS AT AIRFIELD!\nSmash 20 barrels before everyone else.", ["#c6ff3a", "#2be4ff"], { spread: 30 }),
      NEW("Mini Race", "🚁", "Airfield", [["minicopter.entity", 4]], "MINI RACE AT AIRFIELD!\n4 minis are waiting. Get there fast.", ["#b061ff", "#ff4db8"], { spread: 20 }),
    ];
    ideas.append(btn("New event", () => edit(NEW("", "🎉", v.places[0] ?? "", [["crate_elite", 3]], "", ["#2f7bff", "#7fd4ff"])), "main"), ...IDEAS.map((e) => btn(`${e.emoji} ${e.name}`, () => edit(e))));

    // Docked cargo
    const keep = { spot: "", minutes: v.cargo.auto.minutes ?? 10, total: v.cargo.auto.total ?? 40, ship: v.cargo.auto.ship ?? "containers", facing: v.cargo.auto.facing ?? "north", hours: v.cargo.auto.hours ?? 0 };
    const showShip = () => {
      const c = v.cargo, said = h("div"), name = h("input", { placeholder: "Name, like Large Harbor", maxLength: 30, "aria-label": "Name of the spot" });
      const tell = async (op, a) => { const r = await call(op, a); v = await call("events"); showShip(); ship.querySelector(".ev-said").replaceChildren(h("p", { cls: "out" }, rich(r.text))); };
      if (!c.spots.some((s) => s.name === keep.spot)) keep.spot = c.auto.spot || c.spots[0]?.name || "";
      const num2 = (k, min, max) => { const x = h("input", { type: "number", min, max, value: keep[k], inputMode: "numeric" }); x.oninput = () => { keep[k] = Number(x.value); }; return x; };
      const sel = (k, options) => { const x = pick(options, keep[k]); x.onchange = () => { keep[k] = x.value; }; return x; };
      const how = () => ({ spot: keep.spot, minutes: keep.minutes, total: keep.total, ship: keep.ship, facing: keep.facing });
      const xyz = ["X", "Z"].map((l) => h("input", { type: "number", step: "any", inputMode: "decimal", placeholder: l, "aria-label": l }));
      const save = async (at) => { if (!name.value.trim()) return void toast("Give the spot a name first", true); if (at && xyz.some((x) => x.value.trim() === "")) return void toast("Type both numbers", true); await tell("cargoSpot", { name: name.value.trim(), ...(at && { at: [Number(xyz[0].value), 0, Number(xyz[1].value)] }) }); };
      ship.replaceChildren(...[h("h2", null, "🚢 Docked cargo"), h("p", { cls: "sub out" }, "A cargo ship waits at a harbor with 3 crates, then sails off by itself. Everyone gets told in game and in Discord."),
        c.live && h("div", { cls: "row" }, h("span", { cls: "grow" }, h("b", null, `At ${c.live.spot}${c.live.left ? ", sailing" : ""}`), h("p", { cls: "sub out" }, `Leaves the map ${ago(c.live.until)}`)), btn("Send it away", async () => { if (await confirmBox({ title: "Send cargo away?", text: "Everyone gets told it's leaving.", yes: "Send it away", bad: true })) await tell("cargoLeave"); }, "bad")),
        c.spots.length ? h("div", { cls: "ev-ship" }, h("div", { cls: "two" }, field("Where", sel("spot", c.spots.map((s) => [s.name, s.name]))), field("Ship", sel("ship", [["containers", "Containers"], ["military", "Military"]])), field("Facing", sel("facing", [["north", "North"], ["east", "East"], ["south", "South"], ["west", "West"]]))),
          h("div", { cls: "two" }, field("Minutes at the harbor", num2("minutes", 1, 60)), field("Minutes altogether", num2("total", 7, 180)), field("Every how many hours", num2("hours", 0, 168), "0 = only when you press it")),
          h("div", { cls: "bar" }, !c.live && btn("Dock one now", async () => { if (await confirmBox({ title: `Dock cargo at ${keep.spot}?`, text: `Everyone gets told in game and in Discord. ${sees()}`, yes: "Dock it" })) { toast("Bringing it in, about 15 seconds"); await tell("cargoStart", how()); } }, "main"), btn("Save the timer", () => tell("cargoAuto", { hours: keep.hours, ...how() })))) : h("p", { cls: "out" }, "Save a spot first. Stand in the water next to the dock in game, type a name, then press the button."),
        h("div", { cls: "ev-said" }, said),
        c.auto.hours ? h("p", { cls: "sub out" }, `Timer on: ${c.auto.spot}, every ${c.auto.hours}h.`) : null,
        h("details", { cls: "tp-type", open: !c.spots.length }, h("summary", null, "Docking spots"), h("div", { cls: "tp-add" }, name, btn("Save where I'm standing", () => save(false), "main")), h("div", { cls: "tp-xyz ev-xz" }, ...xyz, btn("Save these numbers", () => save(true))),
          h("div", { cls: "rows" }, c.spots.map((s) => h("div", { cls: "row" }, h("span", { cls: "grow" }, h("b", null, s.name), h("p", { cls: "sub out" }, s.at.map((x) => num(x)).join(", "))), btn("Remove", async () => { if (await confirmBox({ title: `Remove ${s.name}?`, text: "Cargo can't dock there any more.", yes: "Remove", bad: true })) await tell("cargoSpotGone", { name: s.name }); }, "bad")))))].flat().filter(Boolean));
    };
    const show = () => {
      top.replaceChildren(h("h1", null, "Events"), h("p", { cls: "sub" }, v.connected ? `Your own events, docked cargo and the game's. ${sees()}` : "The Rust server isn't connected right now."));
      mine.replaceChildren(...v.list.map(row));
      games.replaceChildren(h("h2", null, "The game's own"), h("p", { cls: "sub out" }, "Sends one in now. Change what it says in game on the Messages in game page."), h("div", { cls: "bar" }, v.game.map(([id, name]) => btn(name, async () => { if (!await confirmBox({ title: `Send in ${name}?`, text: sees(), yes: "Send it" })) return; toast((await call("eventGame", { what: id })).text); }))));
      showShip();
    };
    show();
    draw(top, h("div", { cls: "card" }, h("h2", null, "Your events"), h("p", { cls: "sub out" }, "Press one of these to start from it. Nothing happens until you save it and press Start."), ideas), mine, ship, games);
  },

  // ---------- Arena games ----------
  async arena() {
    let v = await call("arena");
    const top = h("div"), now = h("div"), list = h("div", { cls: "tips" }), quick = h("div", { cls: "tips" }), extra = h("div", { cls: "card" });
    const sees = () => (v.online ? `${v.online} on right now.` : "Nobody's on right now.");
    const num2 = (value, min, max, label) => h("input", { type: "number", value, min, max, inputMode: "numeric", "aria-label": label });
    const said = (k) => { const s = k.set; return [s.score && `First to ${s.score}${k.open ? " seconds" : " kills"}`, s.guns && `${s.guns} guns`, s.best && `Best of ${s.best}`, s.laps > 1 && `${s.laps} laps`, s.ride && v.rides.find(([id]) => id === s.ride)?.[1], s.place, s.count && `${s.count} ${{ brawl: "locked crates", planes: "airdrops", nodes: "nodes", oil: "extra crates each" }[k.kind] ?? ""}`, !k.quick && s.prize > 0 && `${num(s.prize)} scrap prize`, s.hours ? `every ${s.hours}h with ${s.players} or more on${s.on ? "" : " (timer off)"}` : ""].filter(Boolean).join(", "); };
    const row = (k) => h("div", { cls: "tip" },
      h("div", { cls: "tip-head" }, h("b", null, `${k.emoji} ${k.name}`), v.live?.kind === k.kind ? h("span", { cls: "tag on" }, "On now") : k.needs ? h("span", { cls: "tag off" }, "Needs setting up") : k.set.hours ? h("label", null, toggle(k.set.on, async (on) => { v = await call("arenaFlip", { kind: k.kind, on }); show(); toast(on ? `Starts by itself every ${k.set.hours}h` : "Timer off"); return {}; }, `${k.name} timer`)) : h("span", { cls: "tag on" }, "Ready")),
      h("p", { cls: "sub out" }, k.about), h("p", { cls: "sub out" }, k.needs || said(k)),
      h("div", { cls: "bar" }, !k.needs && btn("Start it", async () => {
        if (!await confirmBox({ title: `Start ${k.name}?`, text: `${k.quick || k.open ? "It starts straight away and everyone's told in game and in Discord." : `Sign up opens for ${k.set.join} minutes, and everyone's told in game and in Discord.`}${k.fights ? " People go in with nothing, and what they're carrying stays where they're standing. They're warned first." : ""} ${sees()}`, yes: "Start it" })) return;
        v = await call("arenaStart", { kind: k.kind }); show(); toast(v.text);
      }, "main"), btn(k.needs ? "Set it up" : "Set up", () => edit(k), k.needs ? "main" : ""))); 

    const edit = (k) => {
      const s = k.set, get = {}, spots = Object.fromEntries(k.spots.map(([key]) => [key, (s.spots[key] ?? []).map((at) => [...at])]));
      const inputs = k.fields.map(([f, label, min, max, help]) => {
        let x;
        if (f === "load") { x = pick([...v.loads, ...v.kits.map(([id, name]) => [`kit:${id}`, `Your kit: ${name}`])], s.load); get.load = () => x.value; return field("What they fight with", x, "The bot makes the first ones itself. Or use one of your own kits"); }
        if (f === "ride") { x = pick(v.rides, s.ride); get.ride = () => x.value; return field("What they race", x); }
        if (f === "place") { x = pick(v.places.map((p) => [p, p]), v.places.includes(s.place) ? s.place : v.places[0] ?? ""); get.place = () => x.value; return field("Where", x); }
        x = num2(s[f], min, max, label);
        get[f] = () => Number(x.value);
        return field(f === "score" ? (k.open ? "Seconds to win" : "Kills to win") : f === "size" && k.kind === "race" ? "How close to a checkpoint counts, in metres" : f === "minutes" && k.kind === "ring" ? "Minutes before it shrinks" : label, x, help || undefined);
      });
      const spotBox = ([key, what, least, most]) => {
        const box = h("div", { cls: "ar-spots" }), typed = h("input", { placeholder: "Or type X, Y, Z", "aria-label": `Coordinates for ${what}`, autocomplete: "off" });
        const add = (at) => { if (most === 1) spots[key] = [at]; else if (spots[key].length >= most) return void toast(`${most} is the most`, true); else spots[key].push(at); typed.value = ""; fill(); };
        const fill = () => box.replaceChildren(h("div", { cls: "row" }, h("b", { cls: "grow" }, what), h("span", { cls: `tag${spots[key].length >= least ? " on" : " off"}` }, most === 1 ? (spots[key].length ? "Saved" : "Not set") : `${spots[key].length} saved${spots[key].length < least ? `, needs ${least}` : ""}`)),
          ...spots[key].map((at, i) => h("div", { cls: "ar-spot" }, h("span", { cls: "grow" }, `${most > 1 ? `${i + 1}.  ` : ""}${at.map((n) => Math.round(n)).join(", ")}`), h("button", { type: "button", cls: "mini", "aria-label": `Take spot ${i + 1} off`, onclick: () => { spots[key].splice(i, 1); fill(); } }, "×"))),
          h("div", { cls: "ar-add" }, btn(`📍 ${most === 1 && spots[key].length ? "Move it to" : "Add"} where I'm standing`, async () => { const r = await call("whereIs", { player: v.me }); add(r.at.map((n) => Math.round(n * 100) / 100)); toast("Got your spot"); }, "main"), typed, h("button", { type: "button", onclick: () => { const at = typed.value.split(/[\s,]+/).filter(Boolean).map(Number); if (at.length !== 3 || at.some((n) => !Number.isFinite(n))) return void toast("Type three numbers, like 120, 15, -340", true); add(at); } }, "Add")));
        fill();
        return box;
      };
      const box = askBox(h("div", { cls: "say-box" }, h("h2", null, `${k.emoji} ${k.name}`), h("p", { cls: "sub out" }, k.about),
        k.spots.length > 0 && h("p", { cls: "out" }, v.me ? `Get on the server as ${v.me}, stand where you want each one, then press the button.` : "Link your gamertag with /link first, so the bot knows where you're standing."),
        k.spots.map(spotBox), inputs.length > 0 && h("div", { cls: "ar-fields" }, inputs),
        h("div", { cls: "bar" }, btn("Save", async () => { v = await call("arenaPut", { kind: k.kind, ...Object.fromEntries(Object.entries(get).map(([f, g]) => [f, g()])), ...(k.spots.length && { spots }) }); box.close(); show(); const left = v.list.find((x) => x.kind === k.kind).needs; toast(left ? `Saved. ${left}` : "Saved, and it's ready to go"); }, "main"), shut())));
      box.classList.add("ig-wide");
      box.onclose = () => box.classList.remove("ig-wide");
    };
    const live = () => {
      const l = v.live;
      if (!l) return now.replaceChildren();
      now.replaceChildren(h("div", { cls: "card hot" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("h2", null, `${l.emoji} ${l.name}${l.phase === "join" ? ": signing up" : " is on"}`), h("p", { cls: "sub out" }, [l.where && `It's ${l.where}.`, l.teams && `Hazmats ${l.teams.haz} v ${l.teams.wood} Woodies.`, l.kind === "duel" && l.phase !== "join" ? "Goes on until there's a winner." : `${l.phase === "join" ? "Starts" : "Ends"} ${ago(l.ends).replace("just now", "any second")}.`].filter(Boolean).join(" "))),
        l.phase === "join" && btn("Start now", async () => { v = await call("arenaHurry"); show(); }), btn("Stop it", async () => { if (!await confirmBox({ title: `Stop ${l.name}?`, text: "Everyone's told it's over, people in it are sent home, and nobody gets a prize.", yes: "Stop it", bad: true })) return; v = await call("arenaStop"); show(); }, "bad")),
        l.people.length ? h("div", { cls: "rows" }, l.people.map((p, i) => h("div", { cls: "row" }, h("span", { cls: "grow" }, `${l.phase === "join" ? "" : `${i + 1}. `}${p.name}${p.team ? ` (${p.team})` : ""}`), l.phase !== "join" && h("span", { cls: `tag${p.out ? " bad" : ""}` }, p.out ? "Out" : p.done || (l.kind === "ring" ? "Still in" : num(p.score)))))) : h("p", { cls: "sub out" }, l.phase === "join" ? "Nobody's signed up yet." : "Nobody's scored yet.")));
    };
    const show = () => {
      top.replaceChildren(h("h1", null, "Arena games"), h("p", { cls: "sub" }, v.connected ? `The bot does the sign up, kits, scores and prizes. One at a time. ${sees()}` : "The Rust server isn't connected right now."));
      live();
      list.replaceChildren(...v.list.filter((k) => !k.quick).map(row));
      quick.replaceChildren(...v.list.filter((k) => k.quick).map(row));
      const g = pick([["", `Let the bot pick (${v.gestureName})`], ...v.gestures], "");
      extra.replaceChildren(h("h2", null, "How people join"), h("p", { cls: "sub out" }, `They do ${v.gestureName} in game while sign up's open, or press Join in the events channel. It only does something while sign up's open.`), h("div", { cls: "bar" }, g, btn("Save", async () => { v = await call("arenaGesture", { emote: g.value }); show(); toast(`It's ${v.gestureName} now`); })),
        h("h2", { cls: "say-h" }, "Event kits"), h("p", { cls: "sub out" }, "Makes every event kit on the server and checks nothing's missing. Nobody can claim them outside an event. Takes about a minute."), h("div", { cls: "bar" }, btn("Check them", async () => { toast("Checking. Give it a minute"); const r = await call("arenaCheck"); toast(r.bad.length ? `The server won't take: ${r.bad.join(", ")}` : `All ${r.kits} kits are fine`, r.bad.length > 0); })));
    };
    show();
    every(4000, async () => { if (!v.live && !document.hidden && Math.random() > 0.3) return; v = await call("arena"); if (!$("ask").open) show(); });
    draw(top, now, h("h2", { cls: "say-h" }, "Games"), list, h("h2", { cls: "say-h" }, "Quick ones"), h("p", { cls: "sub out" }, "Nothing to set up. They start straight away."), quick, extra);
  },

  // ---------- Prison ----------
  async prison() {
    let v = await call("prison");
    const top = h("div"), inside = h("div", { cls: "card" }), cells = h("div", { cls: "card" });
    const TIMES = [[0, "Until I let them out"], [10, "10 minutes"], [30, "30 minutes"], [60, "1 hour"], [180, "3 hours"], [720, "12 hours"], [1440, "1 day"], [4320, "3 days"], [10_080, "1 week"]];
    const who = h("input", { placeholder: "Gamertag", maxLength: 40, autocomplete: "off", "aria-label": "Gamertag" }), names = h("datalist", { id: "jail-names" }), time = pick(TIMES, 60), why = h("input", { placeholder: "Everyone in game sees it", maxLength: 100, "aria-label": "Why" });
    who.setAttribute("list", "jail-names");
    const jail = h("div", { cls: "card" }, h("h2", null, "Send someone to prison"), h("p", { cls: "sub out" }, "Dying, logging out or getting teleported doesn't get them out. They can't claim kits or vehicles in there either."), h("div", { cls: "ar-fields" }, field("Who", who), field("How long", time), field("Why", why)), names,
      h("div", { cls: "bar" }, btn("⛓️ Send them", async () => { v = await call("prisonJail", { name: who.value, minutes: Number(time.value), reason: why.value }); who.value = why.value = ""; show(); toast(v.text); }, "main")));
    const typed = h("input", { placeholder: "Or type X, Y, Z", "aria-label": "Cell coordinates", autocomplete: "off" });
    const show = () => {
      top.replaceChildren(h("h1", null, "Prison"), h("p", { cls: "sub" }, "Somewhere to put people who break the rules, without banning them."), h("div", { cls: "card" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("h2", null, "On or off"), h("p", { cls: "sub out" }, v.on ? "On. Anyone in prison is kept in their cell." : "Off. People on the list can walk around.")), toggle(v.on, async (value) => { await call("setting", { key: "prison_on", value }); v = await call("prison"); show(); return {}; }, "Prison"))));
      names.replaceChildren(...v.online.map((n) => h("option", { value: n })));
      inside.replaceChildren(h("h2", null, `In prison (${v.people.length})`), v.people.length ? h("div", { cls: "rows" }, v.people.map((p) => h("div", { cls: "row" }, h("span", { cls: "grow" }, h("b", null, p.name), h("p", { cls: "sub out" }, [p.on ? "On now" : "Not on", p.cell >= 0 && `cell ${p.cell + 1}`, p.until ? `out ${ago(p.until).replace("just now", "any second")}` : "until you let them out", p.reason].filter(Boolean).join(", "))), btn("Let them out", async () => { v = await call("prisonFree", { name: p.name }); show(); toast(`${p.name} is out`); })))) : h("p", { cls: "sub out" }, "Nobody's in prison."));
      cells.replaceChildren(h("h2", null, `Cells (${v.cells.length})`), ...(v.old ? [h("p", { cls: "tag bad" }, "These are from the last map. Save a new one and the old ones go.")] : []), h("p", { cls: "sub out" }, "Stand where you want a cell in game, then press the button. Build it with no way out, or they'll keep being put back."),
        h("div", { cls: "rows" }, v.cells.map((c, n) => h("div", { cls: "row" }, h("span", { cls: "grow" }, h("b", null, `Cell ${n + 1}`), h("p", { cls: "sub out" }, `${c.at.map((x) => Math.round(x)).join(", ")}${c.who.length ? `. ${c.who.join(", ")}` : ""}`)), btn("Remove", async () => { if (!await confirmBox({ title: `Remove cell ${n + 1}?`, text: c.who.length ? "Whoever's in it gets moved to another one." : "Nobody can be put in it any more.", yes: "Remove", bad: true })) return; v = await call("prisonCellGone", { n }); show(); }, "bad")))),
        h("div", { cls: "ar-add" }, btn("📍 Add where I'm standing", async () => { v = await call("prisonCell", {}); show(); toast("Cell saved"); }, "main"), typed, btn("Add", async () => { const at = typed.value.split(/[\s,]+/).filter(Boolean).map(Number); if (at.length !== 3 || at.some((n) => !Number.isFinite(n))) return void toast("Type three numbers, like 120, 15, -340", true); v = await call("prisonCell", { at }); typed.value = ""; show(); toast("Cell saved"); })));
    };
    show();
    draw(top, jail, inside, cells);
  },

  // ---------- Messages in game: ones that repeat, news when something big is taken, and the kill feed ----------
  // ---------- Jobs: commands and restarts at set times ----------
  async tasks() {
    let v = await call("tasks"), editing = "";
    const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], list = h("div", { cls: "tips" });
    const num2 = (value, min, max, label) => h("input", { type: "number", value, min, max, inputMode: "numeric", "aria-label": label });
    const name = h("input", { maxLength: 40, placeholder: "Daily restart" }), kind = pick([["restart", "Restart the server"], ["command", "Run console commands"]], "restart");
    const when = pick([["day", "At a set time"], ["every", "Again and again"]], "day"), time = h("input", { type: "time", value: "05:00" }), every = num2(60, 5, 10080, "Minutes between each one"), players = num2(0, 0, 100, "Players needed");
    const command = h("textarea", { rows: 3, maxLength: 1500, placeholder: "server.save", "aria-label": "Commands" }), days = DAY.map((d) => { const b = h("button", { type: "button", cls: "mini job-day", "aria-pressed": "true", onclick: () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")) }, d); return b; });
    const cmdRow = field("Commands", command, "One on each line, 5 at most"), dayRow = h("div", { cls: "bar" }, days), timeRow = field("Time (UK)", time, "Restarts happen at this time. Warnings start 15 minutes before."), everyRow = field("Every how many minutes", every);
    const fit = () => { cmdRow.hidden = kind.value !== "command"; const d = when.value === "day"; dayRow.hidden = timeRow.hidden = !d; everyRow.hidden = d; };
    kind.onchange = when.onchange = fit;
    const title = h("h2", null, "New job"), set = (t) => { editing = t?.id ?? ""; name.value = t?.name ?? ""; kind.value = t?.kind ?? "restart"; when.value = t?.every ? "every" : "day"; time.value = t?.time || "05:00"; every.value = t?.every || 60; players.value = t?.players ?? 0; command.value = t?.command ?? ""; days.forEach((b, n) => b.setAttribute("aria-pressed", String(!t?.days?.length || t.days.includes(n)))); title.textContent = t ? "Change this job" : "New job"; add.textContent = t ? "Save" : "Add it"; cancel.hidden = !t; fit(); };
    const add = btn("Add it", async () => { const was = editing; v = await call("taskPut", { id: editing || undefined, name: name.value, kind: kind.value, command: command.value, every: when.value === "every" ? Number(every.value) : 0, time: time.value, days: days.flatMap((b, n) => (b.getAttribute("aria-pressed") === "true" ? [n] : [])), players: Number(players.value) }); set(null); show(); toast(was ? "Saved" : "Added. It's on"); }, "main");
    const cancel = btn("Cancel", () => set(null));
    const often = (t) => (t.every ? `Every ${long(t.every * 60_000)}` : `${t.days.length === 7 ? "Every day" : t.days.map((d) => DAY[d]).join(", ")} at ${t.time}`);
    const row = (t) => {
      const s = h("input", { type: "checkbox", cls: "switch", checked: t.on, "aria-label": t.name });
      s.onchange = async () => { try { v = await call("taskFlip", { id: t.id, on: s.checked }); show(); } catch (err) { s.checked = !s.checked; failed(err); } };
      return h("div", { cls: `tip${t.on ? "" : " off"}` }, h("div", { cls: "tip-head" }, h("b", null, `${t.kind === "restart" ? "🔄" : "💻"} ${t.name}`), h("label", null, s)),
        h("p", { cls: "sub out" }, `${often(t)}${t.players ? `, with ${t.players} or more on` : ""}`, h("br"), t.next ? `Next: ${ago(t.next).replace("just now", "any second")}` : "Off", t.ran ? `. Last ran ${ago(t.ran)}` : ""),
        t.command && h("div", { cls: "tip-text" }, t.command), t.said && h("p", { cls: "sub out" }, `The server said: ${t.said}`),
        h("div", { cls: "bar" }, btn("Run it now", async () => { if (!await confirmBox({ title: `Run ${t.name}?`, text: t.kind === "restart" ? `Players get 15 minutes of warnings, then the real server restarts. ${v.online} on right now.` : `This goes straight to the real server:\n\n${t.command}`, yes: "Run it", bad: t.kind === "restart" })) return; v = await call("taskRun", { id: t.id }); show(); toast(v.text); }), btn("Edit", () => { set(t); title.scrollIntoView({ block: "center" }); }),
          btn("Remove", async () => { if (!await confirmBox({ title: `Remove ${t.name}?`, text: "It won't run any more.", yes: "Remove", bad: true })) return; if (editing === t.id) set(null); v = await call("taskRemove", { id: t.id }); show(); }, "bad")));
    };
    const show = () => list.replaceChildren(...(v.list.length ? v.list.map(row) : [h("p", { cls: "sub out" }, "No jobs yet. Nothing runs by itself until you add one.")]));
    set(null); show();
    draw(h("h1", null, "Scheduled jobs"), h("p", { cls: "sub" }, "The bot does these on the Rust server by itself."), v.test && h("p", { cls: "sub" }, "⚠️ Test mode is on, so none of these run yet."),
      h("div", { cls: "card" }, title, h("div", { cls: "fields" }, field("Name", name), field("What it does", kind), field("When", when), timeRow, everyRow, field("Players needed", players, "0 = runs even when it's empty")), dayRow, cmdRow, h("div", { cls: "bar" }, add, cancel)), list);
  },

  // ---------- Insights: when it's busy, who's new and what gets used ----------
  async insights() {
    let days = 7;
    const body = h("div"), tabs = h("div", { cls: "bar" });
    const oclock = (n) => `${n % 12 || 12}${n < 12 ? "am" : "pm"}`;
    const chart = (rows, label) => { const most = Math.max(1, ...rows.map((r) => r[1] ?? 0)); return h("div", { cls: "ins-chart", role: "img", "aria-label": label }, rows.map(([name, n, show]) => { const b = h("i"); b.style.height = `${Math.round(((n ?? 0) / most) * 100)}%`; return h("div", { cls: `ins-col${n === most && n ? " top" : ""}`, title: n === null ? `${name}: nothing yet` : `${name}: ${n}` }, h("span", null, n ? String(Math.round(n * 10) / 10) : ""), h("div", null, b), h("small", null, show === false ? "" : name)); })); };
    const bars = (title, list, none) => { const most = Math.max(1, ...list.map((x) => x[1])); return h("div", { cls: "card" }, h("h2", null, title), list.length ? list.map(([name, n]) => { const b = h("i"); b.style.width = `${(n / most) * 100}%`; return h("div", { cls: "ins-row" }, h("span", null, name), h("div", null, b), h("b", null, num(n))); }) : h("p", { cls: "sub out" }, none)); };
    const show = async () => {
      const v = await call("insights", { days });
      tabs.replaceChildren(...[[1, "Today"], [7, "7 days"], [28, "28 days"]].map(([n, t]) => { const b = btn(t, async () => { days = n; await show(); }, days === n ? "main" : ""); b.setAttribute("aria-pressed", String(days === n)); return b; }));
      const facts = [[num(v.seen), "played"], [num(v.fresh), "new players"], [v.fresh ? `${Math.round((v.back / v.fresh) * 100)}%` : "-", "of them came back"], [num(v.kills), "kills"]];
      const advice = [v.busiest && v.busiest[1] > 0 && `Busiest around ${oclock(v.busiest[0])}. That's the best time for events and going live.`, v.quietest && `Quietest around ${oclock(v.quietest[0])}. That's the best time for a restart.`].filter(Boolean);
      body.className = "ins"; body.replaceChildren(h("div", { cls: "ins-facts" }, facts.map(([n, t]) => h("div", { cls: "card" }, h("b", null, n), h("span", null, t)))),
        h("div", { cls: "card" }, h("h2", null, "Players through the day"), h("p", { cls: "sub out" }, "How many are usually on at each hour (UK time)."), chart(v.hours.map((n, i) => [oclock(i), n, i % 3 === 0]), "Average players at each hour"), advice.map((t) => h("p", { cls: "sub out" }, t))),
        days > 1 && h("div", { cls: "card" }, h("h2", null, "Most on at once"), h("p", { cls: "sub out" }, "Each day's highest."), chart(v.peaks.map(([d, n], i) => [`${Number(d.slice(8))}/${Number(d.slice(5, 7))}`, n, days === 7 || i % 7 === 0]), "Highest player count each day")),
        h("div", { cls: "ins-three" }, bars("Kits claimed", v.kits, "No kits claimed yet."), bars("Vehicles", v.rides, "No vehicles spawned yet."), bars("Shop", v.shop, "Nothing bought with scrap yet.")),
        h("p", { cls: "sub" }, `Player counts started being kept ${ago(v.since)}, so this fills in over the next few days.`));
      if (Date.now() - v.since > 7 * 86_400_000) body.lastChild.remove();
    };
    await show();
    draw(h("h1", null, "Insights"), h("p", { cls: "sub" }, "How the server's doing. Only owners can see this."), tabs, body);
  },

  async says() {
    let v = await call("says"), editing = "";
    const top = h("div"), list = h("div", { cls: "tips" }), news = h("div", { cls: "tips" }), kills = h("div", { cls: "card" });
    const flip = (label, on, job) => { const s = h("input", { type: "checkbox", cls: "switch", checked: on, "aria-label": label }); s.onchange = async () => { s.disabled = true; try { await job(s.checked); } catch (err) { s.checked = !s.checked; failed(err); } s.disabled = false; }; return s; };
    const seen = (text) => ({ title: "Say it now?", text: `Everyone in the server sees it${v.online ? `. ${v.online} on right now.` : ". Nobody's on right now."}\n\n${text}`, yes: "Say it" });
    const now = async (m) => { if (!await confirmBox(seen(m.text))) return; await call("sayNow", { text: m.text, colours: m.colours, first: m.first, bars: m.bars }); toast("Sent"); };

    // Your own
    const edit = sayEditor({ text: "", colours: ["#2f7bff", "#ff2d2d"], first: false }, "Join the discord discord.gg/cobalt3x");
    const mins = h("input", { type: "number", min: 1, max: 10080, value: 5, inputMode: "numeric", "aria-label": "Minutes between each one" });
    const title = h("h2", null, "New message"), cancel = btn("Cancel", () => clear());
    const clear = () => { editing = ""; edit.set({ text: "", colours: ["#2f7bff", "#ff2d2d"], first: false }); mins.value = 5; title.textContent = "New message"; add.textContent = "Add it"; cancel.hidden = true; };
    const add = btn("Add it", async () => { const was = editing; v = await call("sayPut", { id: editing || undefined, ...edit.get(), minutes: Number(mins.value) }); clear(); show(); toast(was ? "Saved" : "Added. It's on"); }, "main");
    cancel.hidden = true;
    const row = (m) => h("div", { cls: `tip${m.on ? "" : " off"}` },
      h("div", { cls: "tip-head" }, h("b", null, m.on ? `Every ${long(m.minutes * 60_000)}` : "Off"), h("label", null, flip("This message", m.on, async (on) => { v = await call("sayFlip", { id: m.id, on }); show(); }))),
      h("div", { cls: "tip-text" }, ...inGame(m.out)),
      h("div", { cls: "bar" }, btn("Say it now", () => now(m)), btn("Edit", () => { editing = m.id; edit.set(m); mins.value = m.minutes; title.textContent = "Change this message"; add.textContent = "Save"; cancel.hidden = false; title.scrollIntoView({ block: "center" }); }),
        btn("Remove", async () => { if (!await confirmBox({ title: "Remove this message?", text: m.text.split("\n")[0], yes: "Remove", bad: true })) return; if (editing === m.id) clear(); v = await call("sayRemove", { id: m.id }); show(); }, "bad")));

    const newsRow = (n) => h("div", { cls: `tip${n.on && v.newsOn ? "" : " off"}` },
      h("div", { cls: "tip-head" }, h("b", null, n.name), h("label", null, flip(n.name, n.on, async (on) => { v = await call("sayNews", { what: n.id, on }); show(); }))),
      h("div", { cls: "tip-text" }, ...inGame(n.out)),
      h("div", { cls: "bar" }, btn("Edit", () => newsEdit(n)), btn("Say it now", () => now(n))));
    const newsEdit = (n) => {
      const e = sayEditor(n);
      const box = askBox(h("div", { cls: "say-box" }, h("h2", null, n.name), e.box, h("div", { cls: "bar" }, btn("Save", async () => { v = await call("sayNews", { what: n.id, ...e.get() }); box.close(); show(); toast("Saved"); }, "main"), btn("Cancel", () => box.close()))));
      box.classList.add("ig-wide");
    };

    const show = () => {
      top.replaceChildren(h("h1", null, "Messages in game"), h("p", { cls: "sub" }, "On the left of everyone's screen. These work now, even while the rest of the bot is in test mode."));
      list.replaceChildren(...v.list.map(row));
      news.replaceChildren(...v.news.map(newsRow));
      const k = v.kills, words = h("input", { value: k.words.join(", "), maxLength: 900, "aria-label": "Words for a kill" });
      const set = async (a) => { v = await call("sayKills", a); show(); };
      words.onchange = () => set({ words: words.value }).then(() => toast("Saved")).catch((err) => { failed(err); words.value = k.words.join(", "); });
      const shade = (label, key) => { const c = h("input", { type: "color", value: k[key], "aria-label": label }); c.onchange = () => set({ [key]: c.value }).catch(failed); return h("label", { cls: "say-shade" }, c, label); };
      const line = (name, help, on, job) => h("label", { cls: "tp-set" }, h("span", { cls: "grow" }, h("b", null, name), h("small", null, help)), flip(name, on, job));
      kills.replaceChildren(line("Kill feed", "Who killed who", k.on, async (on) => { await call("setting", { key: "killfeed_game", value: on }); v = await call("says"); show(); toast(on ? "Kill feed is on" : "Kill feed is off"); }),
        h("div", { cls: "tip-text" }, ...inGame(k.out)),
        field("Words it picks from", words, "With a comma between them"),
        h("div", { cls: "bar" }, shade("Killer", "killer"), shade("Who died", "victim")),
        line("Distance", "How far away the kill was", k.far, (on) => set({ far: on })), line("Clan tags", "Like [CBLT] before the name", k.tags, (on) => set({ tags: on })), line("K/D", "Of whoever died", k.kd, (on) => set({ kd: on })), line("How many times", "\"3rd time killing them\"", k.times, (on) => set({ times: on })), line("Kill streak", "From 3 kills in a row", k.streak, (on) => set({ streak: on })));
    };
    show();
    draw(top, h("div", { cls: "card" }, title, edit.box, h("div", { cls: "say-every" }, "Every", mins, "minutes"), h("div", { cls: "bar" }, add, btn("Say it now", () => { const m = edit.get(); if (!m.text.trim()) throw new Error("Type the message first."); return now(m); }), cancel)), list,
      h("div", { cls: "say-news" }, h("h2", null, "When something happens"), h("p", { cls: "sub out" }, "Heli, cargo, Bradley and the oil rigs. Goes out by itself as soon as it happens.")), news, h("h2", { cls: "say-h" }, "Kill feed"), kills);
  },

  // ---------- Tips on the side: short how-to messages in game, one at a time ----------
  async tips() {
    let v = await call("tips"), editing = "";
    const list = h("div", { cls: "tips" }), top = h("div"), set = h("div", { cls: "card" }), own = h("textarea", { maxLength: 300, rows: 3, placeholder: "Event tonight at 8\nMeet at Outpost", "aria-label": "Your tip" }), look2 = h("div", { cls: "tip-text" });
    const preview = () => look2.replaceChildren(...inGame(own.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l, n) => (n ? l : `<color=#7fd4ff>${l}</color>`)).join("<br>") || "Your tip shows here"));
    own.oninput = preview;
    const flip = (label, on, job) => { const s = h("input", { type: "checkbox", cls: "switch", checked: on, "aria-label": label }); s.onchange = async () => { s.disabled = true; try { await job(s.checked); } catch (err) { s.checked = !s.checked; failed(err); } s.disabled = false; }; return s; };
    const row = (x) => h("div", { cls: `tip${x.on && x.ready ? "" : " off"}` },
      h("div", { cls: "tip-head" }, h("b", null, x.name), h("label", null, flip(`${x.name} tip`, x.on, async (on) => { v = await call("tipAllow", { id: x.id, on }); show(); }))),
      x.ready ? h("div", { cls: "tip-text" }, ...inGame(x.text)) : h("p", { cls: "sub out" }, "Not used, because that's turned off."),
      h("div", { cls: "bar" }, x.ready && btn("Show it now", async () => { if (!await confirmBox({ title: "Show this tip now?", text: `Everyone in the server sees it${v.online ? `. ${v.online} on right now.` : "."}`, yes: "Show it" })) return; await call("tipNow", { id: x.id }); toast("Sent"); }),
        x.mine && btn("Edit", () => { editing = x.id; own.value = x.words; preview(); add.textContent = "Save tip"; own.scrollIntoView({ block: "center" }); own.focus(); }),
        x.mine && btn("Remove", async () => { if (!await confirmBox({ title: "Remove this tip?", text: x.words.split("\n")[0], yes: "Remove", bad: true })) return; v = await call("tipRemove", { id: x.id }); show(); }, "bad")));
    const add = btn("Add tip", async () => { v = await call("tipPut", { id: editing, text: own.value }); editing = ""; own.value = ""; add.textContent = "Add tip"; preview(); show(); toast("Saved"); }, "main");
    const mins = h("input", { type: "number", min: 5, max: 1440, value: v.minutes, inputMode: "numeric", "aria-label": "Minutes between tips" });
    mins.onchange = async () => { const m = Number(mins.value); if (!Number.isInteger(m) || m < 5 || m > 1440) { toast("Pick 5 to 1440 minutes", true); mins.value = v.minutes; return; } try { await call("setting", { key: "tips_minutes", value: m }); v.minutes = m; toast("Saved"); show(); } catch (err) { failed(err); } };
    const show = () => {
      top.replaceChildren(h("h1", null, "Tips on the side"), h("p", { cls: "sub" }, "Short messages on the left of everyone's screen. They don't make a noise."));
      set.replaceChildren(h("label", { cls: "tp-set" }, h("span", { cls: "grow" }, h("b", null, "Send tips"), h("small", null, v.test ? "They start once the bot is open to everyone" : `One every ${v.minutes} minutes, in turn`)), flip("Send tips", v.on, async (on) => { await call("setting", { key: "tips_on", value: on }); v.on = on; toast(on ? "Tips are on" : "Tips are off"); show(); })),
        h("div", { cls: "tp-set" }, h("span", { cls: "grow" }, h("b", null, "Minutes between tips"), h("small", null, "5 or more")), mins));
      list.replaceChildren(...v.list.map(row));
    };
    preview(); show();
    draw(top, set, h("div", { cls: "card" }, h("h2", null, "Write your own"), h("p", { cls: "sub out" }, "The first line is blue. Up to 5 lines."), own, look2, h("div", { cls: "bar" }, add)), list);
  },

  async players() {
    const v = await look("players");
    const find = h("input", { type: "search", placeholder: "Search a gamertag", "aria-label": "Search a gamertag" });
    const sort = pick([["on", "Online first"], ["money", `Most ${v.currency}`], ["kills", "Most kills"], ["time", "Most hours"], ["last", "Last seen"]], "on", { "aria-label": "Sort by" });
    const list = h("div", { cls: "rows" });
    const show = () => {
      const by = { on: (p) => p[1] * 1e15 + p[6], money: (p) => p[2], kills: (p) => p[3], time: (p) => p[5], last: (p) => p[6] }[sort.value];
      const found = v.players.filter((p) => p[0].toLowerCase().includes(find.value.trim().toLowerCase())).sort((a, b) => by(b) - by(a));
      list.replaceChildren(...found.slice(0, 80).map((p) => h("button", { type: "button", cls: "pick row", onclick: () => openPlayer(p[0]) }, h("span", { cls: "grow" }, h("b", null, p[0]), h("div", { cls: "sub" }, `${num(p[2])} ${v.currency} · ${num(p[3])} kills · ${Math.round(p[5] / 60)}h${p[7] ? " · linked" : ""}`)), h("span", { cls: `tag ${p[1] ? "on" : ""}` }, p[1] ? "Online" : ago(p[6])))), found.length > 80 ? h("p", { cls: "sub out" }, `${num(found.length - 80)} more. Search to find them.`) : "", found.length ? "" : h("p", { cls: "sub out" }, "Nobody found."));
    };
    find.oninput = sort.onchange = show;
    show();
    draw(h("h1", null, `Players (${num(v.players.length)})`), h("div", { cls: "card" }, h("div", { cls: "two" }, find, sort), list));
  },

  async shop() {
    const v = await look("shop");
    const cats = [...new Set(v.items.map((x) => x.category))];
    draw(h("h1", null, "In-game shop"), h("p", { cls: "sub out" }, `What people buy with ${v.currency} in Discord. This isn't your Tip4Serv store.`),
      v.state ? h("div", { cls: "card" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("b", null, v.state.open ? "The shop is open" : "The shop is closed"), h("div", { cls: "sub" }, v.state.open ? "Switch it off to stop people buying. They can still look around."
        : v.state.off ? "Nobody can buy until you switch it on." : `Shut after wipe. It opens by itself in ${long(Math.max(60_000, v.state.until - Date.now()))}. Switch it on to open it now.`)),
        toggle(v.state.open, async (want) => { const r = await call("shopOn", { on: want }); toast(want ? "The shop is open" : "The shop is closed"); setTimeout(() => go("shop"), 0); return r; }, "Shop open"))) : null, h("div", { cls: "bar" }, v.items.length ? h("button", { type: "button", cls: "main", onclick: () => shopPrices(v, cats) }, "Change prices") : null, btn("Add an item", () => shopEdit(null, cats), v.items.length ? "" : "main")),
      cats.map((c) => h("div", { cls: "card" }, h("h2", null, c), h("div", { cls: "rows" }, v.items.filter((x) => x.category === c).map((x) => h("div", { cls: "row" }, h("div", { cls: "grow" }, h("b", null, x.name), h("div", { cls: "sub" }, `${num(x.price)} ${v.currency} · ${num(x.amount)} x ${x.code}${x.minutes ? ` · every ${long(x.minutes * 60_000)}` : ""}${x.vip ? " · VIP only" : ""}`)), btn("Edit", () => shopEdit(x, cats))))))),
      v.items.length ? null : h("p", { cls: "mid" }, "The shop is empty."));
  },

  async entities() {
    const v = await call("entities");
    const min = h("input", { type: "number", min: 1, max: 20, value: 1, inputMode: "numeric" }), max = h("input", { type: "number", min: 1, max: 20, value: 1, inputMode: "numeric" }), spread = h("input", { type: "number", min: 0, max: 100, step: "any", value: 2, inputMode: "decimal" });
    const what = thingPick(v, quick.entity);
    what.box.addEventListener("input", () => { quick.entity = what.get(); });
    const point = (p) => h("div", { cls: "row wrap" }, h("div", { cls: "grow" }, h("b", null, p.name), h("div", { cls: "sub" }, `${p.min === p.max ? p.min : `${p.min} to ${p.max}`} x ${thingName(v, p.entity)} at ${p.at.map((n) => Math.round(n)).join(", ")}. ${p.on ? `Every ${p.waitMin === p.waitMax ? long(p.waitMin * 60_000) : `${long(p.waitMin * 60_000)} to ${long(p.waitMax * 60_000)}`}${p.next > Date.now() ? `, next in ${long(p.next - Date.now())}` : ", due now"}` : "By hand only"}`)),
      h("div", { cls: "bar" }, btn("Spawn now", async () => { const r = await call("pointNow", { id: p.id }); toast(r.text); }), btn("Edit", () => pointEdit(p, v)), btn("Remove", async () => { if (!await confirmBox({ title: `Remove ${p.name}?`, text: "Anything it's already spawned stays in game.", yes: "Remove", bad: true })) return; await call("pointRemove", { id: p.id }); await go("entities"); }, "bad")));
    draw(h("h1", null, "Entities"), standing(v),
      h("div", { cls: "card" }, h("h2", null, "⚡ Quick spawn"), h("p", { cls: "sub out" }, "Spawns it once at the position above."), what.box,
        h("div", { cls: "two" }, field("How many, from", min), field("How many, to", max), field("Spread in metres", spread)),
        h("div", { cls: "bar" }, btn("Spawn now", async () => {
          const at = spotAt(); if (!at) return;
          const many = Number(max.value);
          if (many > 5 && !await confirmBox({ title: `Spawn up to ${many} x ${thingName(v, what.get())}?`, text: "They all land around the position you picked.", yes: "Spawn them" })) return;
          const r = await call("spawn", { entity: what.get(), at, min: Number(min.value), max: many, spread: Number(spread.value) });
          toast(r.text);
        }, "main"))),
      h("div", { cls: "card" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("h2", null, `📍 Spawn points (${v.points.length}/25)`)), btn("Add spawn point", () => pointEdit(null, v), "main")),
        h("p", { cls: "sub out" }, "One thing at one place. Spawn it by hand, or let it spawn by itself on a timer. Timers wait while nobody's on, so stuff doesn't pile up."),
        v.points.length ? h("div", { cls: "rows" }, v.points.map(point)) : h("p", { cls: "mid nd-none" }, "No spawn points yet.")),
      h("p", { cls: "sub out" }, "Vehicles, animals and things like recyclers stay until someone gets rid of them, so don't go mad with the amounts."));
  },

  async signs() {
    const v = await call("entities");
    const d = sign;
    const lines = h("div", { cls: "sg-lines" }), canvas = h("canvas", { cls: "sg-view", role: "img" }), stats = h("div", { cls: "grid" });
    const add = btn("+ Add a line", () => { d.lines.push({ text: "", entity: d.lines.at(-1)?.entity ?? "stone-ore" }); drawLines(); show(); lines.lastElementChild?.querySelector("input")?.focus(); });
    const drawLines = () => {
      lines.replaceChildren(...d.lines.map((l, n) => h("div", { cls: "sg-line" }, h("input", { value: l.text, maxLength: 30, placeholder: "COBALT 3X", "aria-label": `Line ${n + 1}`, autocomplete: "off", spellcheck: false, oninput: (e) => { l.text = e.target.value; show(); } }),
        thingSelect(v, l.entity, (code) => { l.entity = code; show(); }, `Line ${n + 1} is made of`),
        d.lines.length > 1 ? h("button", { type: "button", "aria-label": `Remove line ${n + 1}`, onclick: () => { d.lines.splice(n, 1); drawLines(); show(); } }, "✕") : null)));
      add.hidden = d.lines.length >= 5;
    };
    const number = (key, min, max) => h("input", { type: "number", min, max, step: "any", value: d[key], inputMode: "decimal", oninput: (e) => { d[key] = Number(e.target.value); show(); } });
    let total = 0;
    const show = () => {
      const rows = d.lines.filter((l) => l.text.trim()).map((l) => {
        const out = []; let col = 0;
        for (const ch of l.text.toUpperCase().trim()) { if (ch === " ") { col += 4; continue; } v.font[ch]?.forEach((bits, row) => { for (let i = 0; i < 5; i++) if (bits & (16 >> i)) out.push([col + i, row]); }); if (v.font[ch]) col += 6; }
        return { out, wide: Math.max(0, col - 1), color: THING_COLOURS[l.entity] ?? "#7fd4ff" };
      });
      const wide = Math.max(1, ...rows.map((r) => r.wide)), tall = Math.max(1, rows.length * 8 - 1);
      total = rows.reduce((n, r) => n + r.out.length, 0) * d.scale ** 2;
      const px = Math.max(4, Math.min(16, Math.floor(1400 / (wide + 6))));
      canvas.width = (wide + 6) * px; canvas.height = (tall + 6) * px;
      const c = canvas.getContext("2d");
      rows.forEach((r, n) => {
        const start = d.align === "left" ? 0 : d.align === "right" ? wide - r.wide : (wide - r.wide) / 2;
        c.fillStyle = r.color;
        for (const [col, row] of r.out) { c.beginPath(); c.arc((start + col + 3.5) * px, (n * 8 + row + 3.5) * px, px * 0.46, 0, 7); c.fill(); }
      });
      canvas.setAttribute("aria-label", `${d.lines.map((l) => l.text).join(", ")} drawn in dots`);
      const m = (x) => Math.round((x * d.scale - 1) * d.gap * 10) / 10, secs = Math.ceil(total * 0.13);
      const stat = (big, small, bad) => h("div", { cls: `stat${bad ? " hot" : ""}` }, h("b", null, big), h("span", null, small));
      stats.replaceChildren(stat(total ? `${m(wide)} x ${m(tall)}m` : "0m", "sign size"), stat(num(total), total > 1200 ? "too many, 1,200 is the most" : "parts", total > 1200), stat(secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`, "to build, roughly"));
    };
    const job = v.job?.on ? h("div", { cls: "card" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, h("b", null, "Building your sign"), h("div", { cls: "sub" }, `${v.job.done} of ${v.job.total} parts`)), btn("Stop", async () => { await call("signStop"); toast("Stopped"); await go("signs"); }, "bad"))) : null;
    const wipe = thingSelect(v, "stone-ore", () => {}, "What to clear");
    draw(h("h1", null, "Signs"), job, standing(v),
      h("div", { cls: "sg" },
        h("div", { cls: "card" }, h("h2", null, "Your sign"), h("p", { cls: "sub out" }, "Each line can be made of something different."), lines, h("div", null, add),
          h("div", null, h("div", { cls: "sub" }, "Letter size"), seg([[1, "1x"], [2, "2x"], [3, "3x"], [4, "4x"], [5, "5x"]], d.scale, (x) => { d.scale = x; show(); }, "Letter size")),
          h("div", null, h("div", { cls: "sub" }, "Line up"), seg([["left", "Left"], ["centre", "Centre"], ["right", "Right"]], d.align, (x) => { d.align = x; show(); }, "Line up")),
          h("div", null, h("div", { cls: "sub" }, "How it goes"), seg([[false, "Standing up"], [true, "Flat on the ground"]], d.flat, (x) => { d.flat = x; show(); }, "How it goes")),
          h("div", null, h("div", { cls: "sub" }, "Read it from the"), seg([["north", "North"], ["east", "East"], ["south", "South"], ["west", "West"]], d.side, (x) => { d.side = x; }, "Read it from the"), h("p", { cls: "sub out" }, "Stand on that side to read it. It goes straight ahead of your position.")),
          h("div", { cls: "two" }, field("Metres in front", number("distance", 0, 200)), field("Metres up", number("raise", -20, 500)), field("Gap between parts", number("gap", 0.5, 10)))),
        h("div", { cls: "bc-side" }, h("div", { cls: "card" }, h("h2", null, "Preview"), canvas, stats,
          h("div", { cls: "bar" }, btn("🔨 Build sign", async () => {
            const at = spotAt(); if (!at) return;
            if (!total) return toast("Type what it should say first", true);
            if (total > 300 && !await confirmBox({ title: `Build with ${num(total)} parts?`, text: "That's a lot of things on your server at once. Loads of parts close together can make it lag.", yes: "Build it" })) return;
            const r = await call("signBuild", { ...d, at }); toast(r.text); await go("signs");
          }, "main")), h("p", { cls: "sub out" }, "Players can mine nodes and loot crates, so it goes once they do, or at wipe. Try something short first.")),
        h("details", { cls: "card" }, h("summary", null, "🗑️ Clear"), h("div", { cls: "rows gap" }, h("div", { cls: "cat" }, "Reset nodes"), h("p", { cls: "out" }, "Takes away every stone, metal and sulfur node on the map, signs made of them too, then tells the game to put its normal ones back. Animals and other natural things fill back up at the same time."),
          h("div", null, btn("Reset nodes", async () => { if (!await confirmBox({ title: "Reset every node on the map?", text: "Every ore node goes, and any sign you built out of them. Then the game puts its normal ones back. You can't get the signs back.", yes: "Reset them", bad: true })) return; const r = await call("nodesFresh"); toast(r.text); }, "main")), h("div", { cls: "cat" }, "Remove one thing"), h("p", { cls: "out" }, rich("This removes **every one** of that thing on the **whole map**, not just your sign. Clear stone nodes and players have no stone nodes until they grow back.")), wipe,
          h("div", null, btn("Clear them all", async () => { const n = thingName(v, wipe.value); if (!await confirmBox({ title: `Remove every ${n} on the map?`, text: "All of them, everywhere, not just your sign. This can't be undone.", yes: "Remove them all", bad: true, type: "clear" })) return; const r = await call("signClear", { entity: wipe.value }); toast(r.text); }, "bad")))))));
    drawLines(); show();
    if (v.job?.on) every(4000, () => { if (go.now === "signs" && !document.querySelector("dialog[open]") && !page.contains(document.activeElement?.closest?.("input,select"))) return go("signs"); });
  },

  async rust() {
    const v = await call("rust", { fresh: rustFresh });
    rustFresh = false;
    if (!v.connected) return draw(h("h1", null, "Server settings"), h("div", { cls: "card" }, h("p", { cls: "out" }, "The Rust server isn't connected right now.")));
    const shown = (x) => (typeof x === "boolean" ? (x ? "on" : "off") : String(x));
    const group = (g) => {
      const now = Object.fromEntries(g.items.map((i) => [i.cmd, i.value])), boxes = [];
      const tag = h("span", { cls: "tag" });
      const save = btn("Save", async () => {
        const values = Object.fromEntries(boxes.map((b) => [b.cmd, b.get()]).filter(([cmd, x]) => x !== now[cmd]));
        if (Object.values(values).some((x) => Number.isNaN(x))) return toast("One of those isn't a number", true);
        const r = await call("rustSet", { values });
        Object.assign(now, r.values);
        boxes.forEach((b) => { if (Object.hasOwn(r.values, b.cmd)) b.put(r.values[b.cmd]); });
        check();
        toast(r.failed.length ? `Your server wouldn't change: ${r.failed.join(", ")}` : "Saved on your server", r.failed.length > 0);
      }, "main");
      const check = () => {
        save.hidden = !boxes.some((b) => b.get() !== now[b.cmd]);
        const n = g.items.filter((i) => now[i.cmd] !== i.normal).length;
        tag.textContent = n ? `${n} changed` : "Default";
      };
      const rows = g.items.map((i) => {
        const about = h("div", { cls: "grow" }, h("b", null, i.label), h("div", { cls: "sub" }, `${i.help} Rust default: ${shown(i.normal)}`));
        if (typeof i.normal === "boolean") {
          const box = h("input", { type: "checkbox", cls: "switch", checked: i.value, role: "switch", "aria-label": i.label, onchange: () => check() });
          boxes.push({ cmd: i.cmd, normal: i.normal, get: () => box.checked, put: (x) => { box.checked = x; } });
          return h("div", { cls: "row" }, about, box);
        }
        const input = h("input", { type: "number", min: i.min, max: i.max, step: "any", inputMode: "decimal", value: String(i.value), "aria-label": i.label, oninput: () => check() });
        boxes.push({ cmd: i.cmd, normal: i.normal, get: () => (input.value.trim() === "" ? NaN : Number(input.value)), put: (x) => { input.value = String(x); } });
        return h("div", { cls: "row rs-row" }, about, input);
      });
      const box = h("details", { cls: "card rs" }, h("summary", null, `${g.icon} ${g.name} `, tag), h("div", { cls: "rows" }, rows),
        h("div", { cls: "bar" }, save, btn("Use Rust's defaults", () => { boxes.forEach((b) => b.put(b.normal)); check(); toast("Press Save to send it"); })));
      check();
      return box;
    };
    draw(h("h1", null, "Server settings"),
      h("p", { cls: "sub out" }, "These change your Rust server for everyone, straight away. If your server restarts, the bot puts them back."),
      v.groups.length ? v.groups.map(group) : h("div", { cls: "card" }, h("p", { cls: "out" }, "Your server didn't send its settings. Try again in a minute.")),
      h("div", null, btn("Read them from the server again", () => { rustFresh = true; return go("rust"); })));
  },
  async settings() {
    const v = await look("settings");
    const one = (s) => {
      const change = async (value) => {
        if (s.key === "test_mode" && !value && !await confirmBox({ title: "Open the bot to everyone?", text: "Players will be able to use every player command, kit and game. Everyone in your Discord will see it.", yes: "Open it", type: "open" })) return { value: s.value };
        if (s.key === "site_url" && !await confirmBox({ title: "Change the website address?", text: "This panel will stop working if it's wrong. You can put it back with /set in Discord.", yes: "Change it", bad: true })) return { value: s.value };
        const r = await call("setting", { key: s.key, value });
        const saved = String(r.value) === String(value);
        toast(saved ? "Saved" : r.text, !saved);
        s.value = r.value;
        return r;
      };
      const about = h("div", { cls: "grow" }, h("b", null, s.label), s.help ? h("div", { cls: "sub" }, s.help) : null);
      if (typeof s.normal === "boolean") return h("div", { cls: "row" }, about, toggle(s.value, change, s.label));
      const input = h("input", { value: String(s.value), "aria-label": s.label, ...(typeof s.normal === "number" ? { type: "number", min: 0, step: "any", inputMode: "decimal" } : {}) });
      const save = btn("Save", async () => { const r = await change(input.value.trim()); input.value = String(r.value); save.hidden = true; }, "main");
      save.hidden = true;
      input.oninput = () => { save.hidden = input.value.trim() === String(s.value); };
      return h("div", { cls: "row wrap" }, about, h("div", { cls: "bar slim" }, input, save));
    };
    draw(h("h1", null, "Bot settings"), v.groups.map((g) => (g.title === "Advanced" || g.title === "Other"
      ? h("details", { cls: "card" }, h("summary", null, g.title), h("div", { cls: "rows" }, g.list.map(one)))
      : h("div", { cls: "card" }, h("h2", null, g.title), h("div", { cls: "rows" }, g.list.map(one))))));
  },

  async live() {
    const v = await call("live");
    const says = { live: "Live now", off: "Not live", wait: "Checking soon", missing: "Can't find this name", error: "Couldn't check" };
    const named = (list, id) => list.find((x) => x.id === id)?.name;
    const card = (s) => h("div", { cls: `card lv${s.live ? " hot" : ""}` }, h("div", { cls: "lv-top" }, s.avatar ? h("img", { src: s.avatar, alt: "", width: 52, height: 52 }) : h("span", { cls: "big" }, "👤"),
      h("div", { cls: "grow" }, h("h2", null, s.name), h("div", { cls: "sub" }, `Posts in #${named(v.channels, s.channel) ?? "a channel that's gone"}${s.ping ? `, pings @${named(v.roles, s.ping) ?? "a role that's gone"}` : ", no ping"}`),
        s.live ? h("div", { cls: "lv-now" }, `🔴 Live for ${long(Math.max(60_000, Date.now() - s.since))}${s.watching !== null ? `, ${num(s.watching)} watching` : ""}`) : s.last ? h("div", { cls: "sub" }, `Last live ${ago(s.last.at)} for ${s.last.length}${s.last.peak !== null ? `, most watching ${num(s.last.peak)}` : ""}`) : null),
      toggle(s.on, (on) => call("liveSwitch", { id: s.id, on }), `Announce ${s.name}`)),
    h("div", { cls: "bar" }, s.accounts.map((a) => h("a", { cls: `lv-acc ${a.platform} ${a.state}`, href: a.link, target: "_blank", rel: "noopener noreferrer", title: a.why || says[a.state] }, h("b", null, LIVE_ON[a.platform]), ` ${a.name} `, h("small", null, s.on ? says[a.state] : "Off")))),
    h("div", { cls: "bar" }, btn("✏️ Edit", () => liveEdit(s, v)), btn("👀 Show me the card", async () => { toast((await call("liveSample", { id: s.id })).text); }), btn("🗑️ Remove", async () => {
      if (!await confirmBox({ title: `Remove ${s.name}?`, text: "The bot stops posting when they go live. You can add them again any time.", yes: "Remove", bad: true })) return;
      await call("liveRemove", { id: s.id }); toast("Removed"); await go("live");
    }, "bad")));
    draw(h("h1", null, "Live announcements"),
      h("div", { cls: "card" }, h("div", { cls: "row" }, h("p", { cls: "out grow" }, "When one of your streamers goes live, the bot posts a card and pings your role. When they stop, the same card changes to Stream ended, with how long they were on and the most people watching."), h("span", { cls: "tag" }, `${v.list.length}/${v.max}`)),
        h("div", { cls: "bar" }, Object.entries(LIVE_ON).map(([k, name]) => h("span", { cls: `lv-acc ${k}` }, h("b", null, name)))),
        v.test ? h("p", { cls: "sub out" }, "Test mode is on, so cards only go to your test channel (or your DMs) and nobody gets pinged.") : null,
        h("div", { cls: "bar" }, btn("➕ Add streamer", () => liveEdit(null, v), "main"), h("span", { cls: "sub" }, v.checked ? `Checked ${ago(v.checked)}. It looks about once a minute.` : "It looks about once a minute."))),
      v.list.length ? v.list.map(card) : h("div", { cls: "card" }, h("p", { cls: "sub out" }, "Nobody yet. Press Add streamer to put your first one on.")));
    const was = JSON.stringify([v.list, v.test]);
    every(30_000, async () => { const n = await call("live"); if (JSON.stringify([n.list, n.test]) !== was && !document.querySelector("dialog[open]")) go("live"); });
  },

  async show() {
    const v = await call("show"), now = h("div"), line = h("div", { cls: "rows" }), log = h("div", { cls: "rows" }), tools = h("div", { cls: "bar" }), modes = h("div", { cls: "bar" });
    const list = v.prizes.map((p) => ({ ...p })), box = h("div", { cls: "rows" }), chances = [["3", "Common"], ["2", "Normal"], ["1", "Rare"]];
    const minutes = h("input", { type: "number", inputMode: "numeric", min: 0, max: 10080, value: v.minutes }), held = h("p", { cls: "sub out" }), auto = h("input", { type: "checkbox", checked: v.auto }), who = h("input", { placeholder: "Gamertag", maxLength: 32, autocapitalize: "none", autocomplete: "off", spellcheck: false });
    const again = async () => status(await call("show"));
    const press = (op, a) => async () => { const r = await call(op, a); if (r?.text) toast(r.text); await again(); };
    function kitsNow() {
      const left = v.kits.filter((k) => !list.some((p) => p.kit === k.kit)), add = pick([["", "Add a kit…"], ...left.map((k) => [k.kit, k.name])], "");
      add.onchange = () => { const k = left.find((x) => x.kit === add.value); if (k) { list.push({ ...k, chance: 2 }); kitsNow(); } };
      box.replaceChildren(...list.map((p) => { const c = pick(chances, String(p.chance), { cls: "slim" }); c.onchange = () => { p.chance = Number(c.value); }; return h("div", { cls: "row" }, h("span", { cls: "grow" }, p.name), c, btn("Remove", () => { list.splice(list.indexOf(p), 1); kitsNow(); }, "quiet")); }), ...(list.length < v.most ? [add] : []));
    }
    function status(x) {
      held.textContent = x.waiting ? `${x.waiting} ${x.waiting === 1 ? "person is" : "people are"} waiting to go again.` : "Nobody's waiting. Everyone can have a go.";
      modes.replaceChildren(...Object.entries({ off: "⏹️ Off", wheel: "🎡 Kit wheel", crates: "📦 Lucky crates" }).map(([k, text]) => btn(text, press("showFlip", { mode: k }), x.mode === k ? "main" : "")));
      const t = x.tiktok, on = x.mode !== "off";
      now.replaceChildren(h("h2", { cls: on ? "good" : "" }, on ? `${x.mode === "wheel" ? "🎡 The wheel" : "📦 The crates"} ${x.mode === "wheel" ? "is" : "are"} on` : "Off"), h("p", { cls: "sub out" }, !on ? "Nothing shows on your live. Press one to turn it on." : t.state === "on" ? `🔴 Reading chat on ${t.name}'s live.` : t.state === "joining" ? "Joining your live..." : t.why || `It starts reading chat by itself when ${t.name || "you"} ${t.name ? "goes" : "go"} live. It checks once a minute.`));
      tools.replaceChildren(...(on ? [btn("Try it (gives nothing)", press("showAdd", { test: true })), ...(x.turn?.phase === "pick" ? [1, 2, 3].map((n) => btn(`Open ${n}`, press("showGo", { what: n }))) : []), ...(!x.auto ? [btn("Next person", press("showGo", { what: "next" }), "main")] : []), x.line.length ? btn("Clear the queue", press("showGo", { what: "clear" }), "quiet") : null].filter(Boolean) : []));
      line.replaceChildren(...(x.turn ? [h("div", { cls: "row" }, h("span", { cls: "grow" }, `Now: ${x.turn.tag}`), h("span", { cls: "sub" }, x.turn.phase === "pick" ? "picking" : x.turn.phase === "play" ? "playing" : `won ${x.turn.prize}`))] : []), ...x.line.map((n, i) => h("div", { cls: "row" }, `${i + 1}. ${n}`)), ...(x.turn || x.line.length ? [] : [h("p", { cls: "sub" }, "Nobody's waiting.")]), ...(x.owed.length ? [h("p", { cls: "sub" }, `Gets it when they next join: ${x.owed.join(", ")}`)] : []));
      log.replaceChildren(...(x.recent.length ? x.recent.map((r) => h("div", { cls: "row" }, h("span", { cls: "grow" }, r.text), h("span", { cls: "sub" }, ago(r.at)))) : [h("p", { cls: "sub" }, "Nobody's won yet.")]));
    }
    status(v); kitsNow();
    draw(h("h1", null, "TikTok games"), h("div", { cls: "card" }, now, modes, tools),
      h("div", { cls: "card" }, h("h2", null, "Time between goes"), held, h("div", { cls: "bar" }, btn("🔄 Reset everyone now", press("showGo", { what: "reset" }), "main")), h("div", { cls: "sg-three" }, field("Minutes each person waits", minutes, "60 is an hour, 1440 is a day, 0 is no wait. It changes for people already waiting too.")), h("div", { cls: "bar" }, btn("Save the time", async () => { const r = await call("showWait", { minutes: minutes.value.trim() === "" ? -1 : Number(minutes.value) }); toast(r.text); await again(); }, "main"))),
      h("div", { cls: "card" }, h("h2", null, "Put it on your live"), h("p", { cls: "sub out" }, "Add this as a link or browser source in TikTok Live Studio or OBS, about 800 x 800. It's see-through when it's off, so you can leave it there. Keep the link to yourself."), h("div", { cls: "bar" }, btn("📋 Copy the link", async () => { await navigator.clipboard.writeText(v.link); toast("Copied"); }, "main"))),
      h("div", { cls: "card" }, h("h2", null, "Queue"), line, h("div", { cls: "bar" }, who, btn("Add them", async () => { const r = await call("showAdd", { name: who.value }); who.value = ""; toast(r.text); await again(); }))),
      h("div", { cls: "card" }, h("h2", null, "Kits they can win"), h("p", { cls: "sub out" }, "Common comes up about twice as often as Normal, and Rare about a third as often."), box, h("label", { cls: "bar", style: "flex-wrap:nowrap" }, auto, "Play the next person by itself (off: you press Next person)"), h("div", { cls: "bar" }, btn("Save", async () => { const r = await call("showSet", { prizes: list.map((p) => ({ kit: p.kit, chance: p.chance })), auto: auto.checked }); toast(r.text); await again(); }, "main"))),
      popCard(), h("div", { cls: "card" }, h("h2", null, "Winners"), log));
    every(3000, async () => { const x = await call("show"); if (go.now === "show") status(x); });
  },

  // Try the bot on any host's server: G-Portal, Nitrado or another one
  hosttest() {
    const host = h("input", { placeholder: "5.123.45.67", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    const port = h("input", { type: "number", inputMode: "numeric", min: 1, max: 65535, placeholder: "28016" });
    const password = h("input", { type: "password", autocomplete: "off" });
    const list = h("ul", { cls: "hostlist", role: "status" }), top = h("h2", null, "Results"), card = h("div", { cls: "card", hidden: true }, top, list);
    const ICONS = { good: "✅", bad: "❌", maybe: "❔" };
    async function watch(r) {
      for (card.hidden = false; ; r = await call("hostTestState")) {
        if (!card.isConnected) return;
        list.replaceChildren(...r.steps.map((s) => h("li", null, `${ICONS[s.state]} `, h("b", null, s.name), s.note ? h("span", null, s.note) : null)));
        top.textContent = r.running ? "Testing..." : r.works ? "The bot works on this server" : "The bot can't fully run on this server yet";
        if (!r.running) return;
        await new Promise((ok) => setTimeout(ok, 1500));
      }
    }
    const go = btn("Test it", async () => { const a = { host: host.value, port: Number(port.value), password: password.value }; password.value = ""; await watch(await call("hostTest", a)); }, "main");
    draw(h("h1", null, "Test a server"),
      h("div", { cls: "card" }, h("h2", null, "Will the bot work on it?"), h("p", { cls: "sub out" }, "For G-Portal, Nitrado or any other host. It only looks, so nothing on the server changes. Your password is used once and never saved."),
        field("Server address", host), field("RCON port", port, "Not the game port. Your host shows it next to the RCON password."), field("RCON password", password),
        h("div", { cls: "bar" }, go, btn("Test my server now", async () => watch(await call("hostTest", { own: true }))))), card);
  },

  popcard() { draw(h("h1", null, "Pop on stream"), popCard()); },

  async viewers() {
    const v = await call("viewers");
    const n = (value, min, max) => h("input", { type: "number", inputMode: "numeric", min, max, value });
    const says = { off: ["Off", ""], waiting: ["Waiting for you to go live", ""], joining: ["Joining your live...", ""], on: ["🔴 Connected to your live", "good"], error: ["Not working", "bad"] };
    const zoo = Object.entries(v.animals), f = {
      tiktok: h("input", { value: v.tiktok, placeholder: v.name || "Your TikTok name", maxLength: 60, autocapitalize: "none", autocomplete: "off", spellcheck: false }), say: h("input", { type: "checkbox", checked: v.say }),
      followOn: h("input", { type: "checkbox", checked: v.follow.on }), wait: n(v.follow.wait, 5, 600),
      giftOn: h("input", { type: "checkbox", checked: v.gift.on }), giftWhat: pick(zoo, v.gift.entity), giftN: n(v.gift.amount, 1, v.most),
      likesOn: h("input", { type: "checkbox", checked: v.likesRule.on }), likesEvery: n(v.likesRule.every, 50, 1000000), likesWhat: pick(zoo, v.likesRule.entity), likesN: n(v.likesRule.amount, 1, v.most),
      boomOn: h("input", { type: "checkbox", checked: v.boom.on }), boomEvery: n(v.boom.every, 50, 1000000), boomWhat: pick(Object.entries(v.booms), v.boom.entity), boomEnd: pick([["kill", "You die"], ["injure", "You get knocked down"], ["none", "Just the bangs"]], v.boom.end),
    };
    const save = () => call("viewersSet", { tiktok: f.tiktok.value, say: f.say.checked, follow: { on: f.followOn.checked, wait: Number(f.wait.value) }, gift: { on: f.giftOn.checked, entity: f.giftWhat.value, amount: Number(f.giftN.value) },
      likes: { on: f.likesOn.checked, every: Number(f.likesEvery.value), entity: f.likesWhat.value, amount: Number(f.likesN.value) }, boom: { on: f.boomOn.checked, every: Number(f.boomEvery.value), entity: f.boomWhat.value, end: f.boomEnd.value } });
    const rule = (what, on, title, text, ...boxes) => h("div", { cls: "card" }, h("label", { cls: "bar" }, on, h("h2", null, title)), h("p", { cls: "sub out" }, text), boxes.length ? h("div", { cls: "sg-three" }, boxes) : null,
      h("div", { cls: "bar" }, btn("▶️ Try it on me now", async () => { await save(); toast((await call("viewersTest", { what })).text); })));
    const base = h("p", { cls: "sub out" }), warn = () => { base.textContent = /rocket|explosive\.timed/.test(f.boomWhat.value) ? "⚠️ These can damage bases near you, yours and other people's. Grenades are the safest pick." : ""; };
    f.boomWhat.onchange = warn; warn();
    const now = h("div"), log = h("div", { cls: "rows" });
    const status = (x) => { const [text, cls] = x.state === "waiting" && x.why ? ["Trying to join your live", ""] : says[x.state] ?? says.off; now.replaceChildren(h("h2", { cls }, text), h("p", { cls: "sub out" }, x.why || (x.state === "on" ? `${num(x.likes ?? 0)} likes so far. ${x.inGame ? `You're in game as ${x.tag}.` : `You're not in game as ${x.tag || "anyone"} yet, so nothing will happen.`}` : x.on ? `It joins by itself when ${x.name || "you"} goes live. It checks once a minute.` : "Turn it on before you go live."))); log.replaceChildren(...(x.recent.length ? x.recent.map((r) => h("div", { cls: "row" }, h("span", { cls: "grow" }, r.text), h("span", { cls: "sub" }, ago(r.at)))) : [h("p", { cls: "sub out" }, "Nothing yet.")])); };
    status(v);
    draw(h("h1", null, "Viewers vs you"),
      h("div", { cls: "card" }, h("div", { cls: "row" }, h("div", { cls: "grow" }, now), toggle(v.on, async (on) => { await call("viewersFlip", { on }); status(await call("viewers")); }, "Viewers vs you")),
        field("Your TikTok name", f.tiktok, "No login needed. Never type your TikTok password for this."), h("label", { cls: "bar", style: "flex-wrap:nowrap" }, f.say, "Say who did it in game chat (everyone on the server sees it)")),
      rule("follow", f.followOn, "Someone follows", "You fall asleep. Press a button to wake up. Each person only counts once.", field("Seconds between sleeps", f.wait)),
      rule("gift", f.giftOn, "Someone sends a gift", `For each gift. A big streak is capped at ${v.most} at once.`, field("How many", f.giftN), field("Animal", f.giftWhat)),
      rule("likes", f.likesOn, "Likes", "All your viewers' likes added together.", field("Every", f.likesEvery), field("How many", f.likesN), field("Animal", f.likesWhat)),
      h("div", null, rule("boom", f.boomOn, "The big one", "Bangs close in on you, then you get hit. If it lands on the same number as the animals, you only get this one.", field("Every (likes)", f.boomEvery), field("With", f.boomWhat), field("How it ends", f.boomEnd)), base),
      h("div", { cls: "bar" }, btn("Save", save, "main", "Saved")), h("div", { cls: "card" }, h("h2", null, "What's happened"), log));
    every(5000, async () => { const x = await call("viewers"); if (go.now === "viewers") status(x); });
  },

  async channels() {
    const v = await look("channels");
    const options = [["", "Off"], ...v.channels.map((c) => [c.id, `#${c.name}${c.under ? ` (${c.under})` : ""}`])];
    draw(h("h1", null, "Channels"), h("p", { cls: "sub out" }, `Where the bot posts each thing.${v.test ? " While test mode is on, most player feeds wait." : ""}`),
      h("div", { cls: "card" }, h("div", { cls: "two" }, v.feeds.map((f) => {
        const s = pick(options, f.id);
        s.onchange = async () => { if (await act(s, () => call("channelSet", { feed: f.key, id: s.value }), "Saved") === null) s.value = f.id; else f.id = s.value; };
        return field(f.label, s);
      }))));
  },

  async commands() {
    const v = await look("commands");
    const find = h("input", { type: "search", placeholder: "Search a command", "aria-label": "Search a command" });
    const cards = v.run.sort((a, b) => a.name.localeCompare(b.name)).map((c) => {
      const d = h("details", { cls: "card" }, h("summary", null, `/${c.name} `, h("span", { cls: "sub" }, c.about)));
      d.addEventListener("toggle", () => { if (d.open && d.children.length === 1) d.append(commandForm(c)); });
      return [d, `${c.name} ${c.about}`.toLowerCase()];
    });
    const rows = v.all.sort((a, b) => a[0].localeCompare(b[0])).map(([name, about, level, on]) => [h("div", { cls: "row" }, h("div", { cls: "grow" }, h("b", null, `/${name}`), h("div", { cls: "sub" }, about)), h("span", { cls: "tag" }, { user: "players", mod: "mods", admin: "admins" }[level] ?? level), name === "cblt" ? h("span", { cls: "tag" }, "always on") : toggle(on, (value) => call("commandSwitch", { name, on: value }), `/${name}`)), `${name} ${about}`.toLowerCase()]);
    find.oninput = () => { const t = find.value.trim().toLowerCase().replace(/^\//, ""); for (const [e, words] of [...cards, ...rows]) e.hidden = !words.includes(t); };
    draw(h("h1", null, "Commands"), find, h("h2", null, "Use one"), cards.map(([d]) => d), h("div", { cls: "card" }, h("h2", null, "Turn them on or off"), h("p", { cls: "sub out" }, "A command that's off says so to anyone who tries it. You can always use them."), h("div", { cls: "rows" }, rows.map(([r]) => r))));
  },

  async console() {
    const out = h("div", { cls: "log", role: "log", tabIndex: 0 });
    const live = h("div", { cls: "log", tabIndex: 0 });
    const input = h("input", { placeholder: "serverinfo", autocomplete: "off", autocapitalize: "off", spellcheck: false, "aria-label": "Server command" });
    const past = [];
    let at = 0;
    const send = h("button", { cls: "main" }, "Send");
    const form = h("form", { cls: "bar line", onsubmit: async (e) => {
      e.preventDefault();
      const command = input.value.trim();
      if (!command || send.disabled) return;
      if (/^(quit|restart|global\.(quit|restart)|server\.stop|kill|wipe|global\.kick(all)|ban|global\.ban)/i.test(command) && !await confirmBox({ title: "Send this?", text: command, yes: "Send", bad: true })) return;
      past.push(command); at = past.length;
      out.append(h("div", { cls: "me" }, `> ${command}`));
      const r = await act(send, () => call("console", { command }));
      if (r) { out.append(h("div", null, r.text || "(the server didn't say anything back)")); input.value = ""; }
      out.scrollTop = out.scrollHeight;
      input.focus();
    } }, input, send);
    input.onkeydown = (e) => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); at = Math.min(past.length, Math.max(0, at + (e.key === "ArrowUp" ? -1 : 1))); input.value = past[at] ?? ""; };
    const which = pick([["game", "Server messages"], ["bot", "Bot log"]], "game", { "aria-label": "Which log" });
    let v = await look("logs");
    const show = () => {
      const end = live.scrollHeight - live.scrollTop - live.clientHeight < 40;
      live.replaceChildren(...v[which.value].map((l) => h("div", { cls: l.bad ? "bad" : "" }, h("i", null, `${date(l.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} `), l.text)), v[which.value].length ? "" : "Nothing yet.");
      if (end) live.scrollTop = live.scrollHeight;
    };
    which.onchange = () => { show(); live.scrollTop = live.scrollHeight; };
    draw(h("h1", null, "Console"), h("div", { cls: "card" }, h("p", { cls: "sub out" }, v.connected ? "Type any server command. It runs straight away on your real server." : "The Rust server isn't connected right now."), out, form),
      h("div", { cls: "card" }, h("div", { cls: "two" }, h("h2", null, "Live"), which), live));
    show();
    live.scrollTop = live.scrollHeight;
    every(6000, async () => { v = await call("logs"); show(); });
  },

  async data() {
    const v = await look("data");
    const cell = (x) => h("td", null, x && typeof x === "object" ? date(x.t) : x);
    draw(h("h1", null, "Look through"), h("p", { cls: "sub out" }, "Everything the bot remembers."), v.sections.map(([title, heads, rows]) => {
      const body = h("tbody");
      const find = h("input", { type: "search", placeholder: "Search", "aria-label": `Search ${title}` });
      const fill = () => { const t = find.value.trim().toLowerCase(); body.replaceChildren(...rows.filter((r) => !t || r.some((x) => typeof x !== "object" && String(x).toLowerCase().includes(t))).slice(0, 300).map((r) => h("tr", null, r.map(cell)))); };
      const d = h("details", { cls: "card" }, h("summary", null, `${title} `, h("span", { cls: "tag" }, num(rows.length))));
      d.addEventListener("toggle", () => { if (!d.open || d.children.length > 1) return; if (!rows.length) return d.append(h("p", { cls: "sub out" }, "Nothing here.")); fill(); d.append(find, h("div", { cls: "scroll" }, h("table", null, h("thead", null, h("tr", null, heads.map((x) => h("th", null, x)))), body))); });
      find.oninput = fill;
      return d;
    }));
  },

  async access() {
    const v = await look("access");
    const box = h("div");
    const chosen = memberPick((m) => act(null, async () => {
      if (!await confirmBox({ title: `Let ${m.name} in?`, text: "They'll be able to use this whole panel: the console, everyone's money, all of it. Only add people you fully trust.", yes: "Let them in" })) return;
      await call("accessAdd", { id: m.id }); toast("Added"); await go("access");
    }));
    if (v.mine) box.append(h("p", { cls: "sub out" }, "Add another owner by their Discord name."), chosen);
    draw(h("h1", null, "Who can get in"),
      h("div", { cls: "card" }, h("div", { cls: "rows" }, h("div", { cls: "row" }, h("b", { cls: "grow" }, v.owner.name), h("span", { cls: "tag on" }, "Owner")),
        (v.roles ?? []).map((r) => h("div", { cls: "row" }, h("div", { cls: "grow" }, h("b", null, `Anyone with the ${r} role`), h("div", { cls: "sub" }, "Take the role off someone in Discord and they're out.")))),
        v.others.map((p) => h("div", { cls: "row" }, h("b", { cls: "grow" }, p.name), v.mine ? btn("Remove", async () => { await call("accessRemove", { id: p.id }); toast("Removed"); await go("access"); }, "bad") : null))), box),
      h("div", { cls: "card" }, h("h2", null, "Open right now"), h("div", { cls: "rows" }, v.open.map((s) => h("div", { cls: "row" }, h("span", { cls: "grow" }, `${s.me ? "This device" : "Another device"}, opened ${ago(s.since)}`), h("span", { cls: "tag" }, `used ${ago(s.last)}`)))),
        h("p", { cls: "sub out" }, "Each link works once. You're logged out after 2 hours of not using it, or 12 hours at most."),
        h("div", null, btn("Log out all my devices", async () => { await call("leave", { all: true }); over("You're logged out everywhere."); }, "bad"))));
  },
};

function sayBox() {
  const input = h("input", { placeholder: "Everyone in game sees this", maxLength: 200, "aria-label": "Message to send in game" });
  const send = h("button", { cls: "main" }, "Send");
  return h("form", { cls: "bar line", onsubmit: async (e) => { e.preventDefault(); if (!input.value.trim() || send.disabled) return; const r = await act(send, () => call("run", { name: "say", given: { message: input.value.trim() } })); if (r) { toast("Sent"); input.value = ""; } } }, input, send);
}
async function kitMore(k) {
  const v = await call("kitItems", { kit: k.kit });
  const mins = h("input", { type: "number", min: 0, value: k.minutes ?? 0 });
  $("ask").onclose = null;
  $("ask").replaceChildren(h("form", { method: "dialog" }, h("h2", null, k.name),
    v.items ? h("p", { cls: "out" }, v.items.map(([i, n]) => `${num(n)} x ${i}`).join("\n") || "This kit is empty.") : h("p", { cls: "out sub" }, "Couldn't read what's inside."),
    k.emote ? field("Minutes between claims", mins) : null,
    h("div", { cls: "bar" }, k.emote ? btn("Save", async () => { await call("kitMinutes", { emote: k.emote, minutes: Number(mins.value) }); $("ask").close(); toast("Saved"); await go("kits"); }, "main") : null, h("button", { cls: "plain" }, "Close"))));
  $("ask").showModal();
}
// ---------- In game: everyone on the server ----------
const IG_RANKS = [["", "User"], ["VIP", "VIP"], ["Moderator", "Mod"], ["Admin", "Admin"], ["Owner", "Owner"]];
const IG_ORDER = ["Owner", "Admin", "Moderator", "VIP", ""];
const igName = (rank) => IG_RANKS.find(([r]) => r === rank)?.[1] ?? rank;
const igNow = (p) => [p.seconds !== undefined && `on for ${long(p.seconds * 1000)}`, p.ping !== undefined && `${num(p.ping)} ms`, p.health !== undefined && `${num(p.health)} health`, p.on, p.linked && "linked"].filter(Boolean).join(" · ");
// Changes someone's rank. Asks first for the ones that can do damage
async function igRank(name, rank, was) {
  const can = { Admin: "Admins can spawn things, teleport, kick and ban people.", Owner: "Owners can do anything on your server, even take it off you. Only give this to someone you really trust." }[rank];
  if (can && !await confirmBox({ title: `Make ${name} ${rank === "Owner" ? "an Owner" : "an Admin"}?`, text: can, yes: `Make them ${igName(rank)}`, bad: true })) return false;
  if ((was === "Owner" || was === "Admin") && !can && !await confirmBox({ title: `Take ${igName(was)} off ${name}?`, text: rank ? `They'll be ${igName(rank)} instead.` : "They'll be a normal player.", yes: "Take it off", bad: true })) return false;
  const r = await call("ingameRank", { name, rank });
  toast(r.rank ? `${r.name} is now ${igName(r.rank)}${r.was ? ` (was ${igName(r.was)})` : ""}` : `${r.name} is a normal player now`);
  return true;
}
function igRow(p, me, refresh, on) {
  const mine = me && p.name.toLowerCase() === me.toLowerCase();
  const rank = pick(IG_RANKS, p.rank, { cls: "ig-rank", "aria-label": `${p.name}'s rank`, disabled: mine });
  rank.dataset.rank = p.rank;
  rank.onchange = async () => {
    rank.blur();
    let done = false;
    try { rank.disabled = true; done = await igRank(p.name, rank.value, p.rank); } catch (err) { failed(err); }
    rank.disabled = false;
    if (done) await refresh().catch(failed); else rank.value = p.rank;
  };
  const row = h("div", { cls: `ig-row${p.muted ? " quiet" : ""}` },
    h("div", { cls: "ig-who" }, h("b", null, p.name), mine && h("span", { cls: "tag" }, "You"), p.muted && h("span", { cls: "tag bad" }, p.until ? `Muted for ${long(p.until - Date.now())}` : "Muted"), !on && h("span", { cls: "tag" }, "Not on"), on && h("div", { cls: "sub ig-now" }, igNow(p))),
    h("div", { cls: "ig-do" }, rank,
      on && h("button", { type: "button", onclick: () => giveBox(p.name) }, "Give"),
      on && h("button", { type: "button", onclick: () => tpBox(p.name, me) }, "TP"),
      !mine && (on || p.muted) && (p.muted ? btn("Unmute", async () => { await call("ingameMute", { name: p.name, on: false }); toast(`${p.name} can talk again`); await refresh(); }) : h("button", { type: "button", onclick: () => muteBox(p.name, refresh) }, "Mute")),
      !mine && on && h("button", { type: "button", cls: "bad", onclick: () => kickBox(p.name, refresh) }, "Kick"),
      h("button", { type: "button", cls: "plain", onclick: () => openPlayer(p.name) }, "More")));
  row.dataset.who = p.name;
  return row;
}
// The game's own colours and new lines, drawn as real elements
// A message with a colour blend, and how it'll look. Used for everything on the Messages in game page
const BLENDS = [["Blue to red", ["#2f7bff", "#ff2d2d"]], ["Cobalt", ["#1d5bff", "#7fd4ff"]], ["Fire", ["#ff2d2d", "#ffd23c"]], ["Toxic", ["#c6ff3a", "#13c96b"]], ["Purple to pink", ["#7a3cff", "#ff4db8"]], ["Gold", ["#ffb300", "#fff1b8"]], ["Ice", ["#ffffff", "#6fd0ff"]], ["Rainbow", ["#ff3b3b", "#ffb52b", "#f6ff3b", "#3bff72", "#3bb8ff", "#b13bff"]]];
function sayBlend(text, colours) {
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), all = [...text];
  return all.map((ch, n) => {
    const e = h("span", null, ch); if (!colours.length) return e;
    const at = (all.length > 1 ? n / (all.length - 1) : 0) * (colours.length - 1), i = Math.max(0, Math.min(colours.length - 2, Math.floor(at))), a = rgb(colours[i]), b = rgb(colours[i + 1] ?? colours[i]);
    e.style.color = `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * (at - i))).join(",")})`; return e;
  });
}
function sayEditor(m, hint = "") {
  let colours = [...m.colours];
  const text = h("textarea", { maxLength: 200, rows: 3, value: m.text, placeholder: hint, "aria-label": "The message" }), out = h("div", { cls: "tip-text" }), dots = h("div", { cls: "say-dots" });
  const first = h("input", { type: "checkbox", cls: "switch", checked: Boolean(m.first), "aria-label": "Only colour the top line" }), bars = h("input", { type: "checkbox", cls: "switch", checked: m.bars !== false, "aria-label": "Lines above and below" }), firstRow = h("label", { cls: "say-first" }, first, "Only colour the top line");
  const preview = () => {
    const lines = (text.value || hint || "Your message shows here").split("\n").map((l) => l.trim()).filter(Boolean);
    const rule = (c) => sayBlend("-".repeat(32), c);
    const under = (l) => { const i = Math.max(0, l.search(/[^.!?]+[.!?]?$/)), e = h("span", null, l.slice(i)); if (colours.length) { const light = (x) => parseInt(x.slice(1, 3), 16) * 0.3 + parseInt(x.slice(3, 5), 16) * 0.59 + parseInt(x.slice(5, 7), 16) * 0.11; e.style.color = [...colours].sort((a, b) => light(b) - light(a))[0]; } return [l.slice(0, i), e]; };
    const body = lines.flatMap((l, n) => [n ? h("br") : null, ...(first.checked && n ? (bars.checked ? under(l) : [l]) : sayBlend(l, colours))]).filter(Boolean);
    out.replaceChildren(...(bars.checked ? [...rule(colours), h("br"), ...body, h("br"), ...rule([...colours].reverse())] : body));
    firstRow.hidden = lines.length < 2;
  };
  const colourRow = () => {
    dots.replaceChildren(...colours.map((c, i) => { const e = h("input", { type: "color", value: c, "aria-label": `Colour ${i + 1}` }); e.oninput = () => { colours[i] = e.value; preview(); }; return h("span", { cls: "say-dot" }, e, h("button", { type: "button", "aria-label": `Remove colour ${i + 1}`, onclick: () => { colours.splice(i, 1); colourRow(); preview(); } }, "×")); }),
      colours.length < 6 ? h("button", { type: "button", cls: "mini", onclick: () => { colours.push(colours.length ? "#ffffff" : "#2f7bff"); colourRow(); preview(); } }, "Add a colour") : "");
  };
  const ready = h("div", { cls: "say-ready" }, BLENDS.map(([name, list]) => { const b = h("button", { type: "button", title: name, "aria-label": name, onclick: () => { colours = [...list]; colourRow(); preview(); } }); b.style.background = `linear-gradient(90deg,${list.join(",")})`; return b; }));
  text.oninput = first.onchange = bars.onchange = preview;
  const set = (x) => { text.value = x.text; colours = [...x.colours]; first.checked = Boolean(x.first); bars.checked = x.bars !== false; colourRow(); preview(); };
  set(m);
  return { box: h("div", { cls: "say-edit" }, text, h("b", null, "Colours"), ready, dots, firstRow, h("label", { cls: "say-first" }, bars, "Lines above and below"), h("b", null, "How it'll look"), out), get: () => ({ text: text.value, colours: [...colours], first: first.checked, bars: bars.checked }), set };
}
function inGame(text) {
  const out = [];
  let colour = "";
  for (const bit of String(text).split(/(<br>|<color=#[0-9a-f]{6}>|<\/color>)/i)) {
    if (/^<br>$/i.test(bit)) out.push(h("br"));
    else if (/^<color=/i.test(bit)) colour = bit.slice(7, 14);
    else if (/^<\/color>$/i.test(bit)) colour = "";
    else if (bit) { const s = h("span", null, bit); if (colour) s.style.color = colour; out.push(s); }
  }
  return out;
}
// Moves someone: to a monument, a saved place, another player or exact coordinates
async function tpBox(name, me) {
  const box = askBox(h("div", { cls: "ig-give" }, h("h2", null, "Teleports"), h("p", { cls: "sub out" }, "Getting the list...")));
  box.classList.add("ig-wide");
  box.onclose = () => box.classList.remove("ig-wide");
  let v;
  try { v = await call("tps"); } catch (err) { box.close(); return failed(err); }
  if (!box.open) return;
  const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase(), self = same(name, me);
  const send = async (who, to) => { const r = await call("tpMove", { who, to }); $("ask").close(); toast(to.player ? (same(r.name, me) ? `You're with ${r.where}` : same(r.where, me) ? `${r.name} is with you` : `${r.name} is with ${r.where}`) : same(r.name, me) ? `You're at ${r.where}` : `${r.name} is at ${r.where}`); };
  const here = me && v.online.some((n) => same(n, me));
  const xyz = ["X", "Y", "Z"].map((l) => h("input", { type: "number", step: "any", inputMode: "decimal", placeholder: l, "aria-label": l }));
  const places = v.places.filter((p) => !p.old), others = v.online.filter((n) => !same(n, name) && !same(n, me));
  const group = (title, list) => list.length ? [h("h3", null, title), h("div", { cls: "tp-grid" }, list.map((p) => btn(p.name, () => send(name, { place: p.name }))))] : [];
  const who = pick([["", "Pick a player"], ...others.map((n) => [n, n])], "", { "aria-label": "Player" });
  box.replaceChildren(h("div", { cls: "ig-give" }, h("h2", null, self ? "Where do you want to go?" : `Move ${name}`),
    !self && (here ? h("div", { cls: "tp-two" }, btn("Bring them to me", () => send(name, { player: me }), "main"), btn("Take me to them", () => send(me, { player: name }))) : h("p", { cls: "sub out" }, "Get on the server to bring them to you.")),
    ...group("Monuments", places.filter((p) => p.monument)), ...group("Your places", places.filter((p) => !p.monument)),
    others.length ? [h("h3", null, "To another player"), h("div", { cls: "ig-kit" }, who, btn("Go", () => (who.value ? send(name, { player: who.value }) : void toast("Pick a player first", true))))] : null,
    h("h3", null, "Exact coordinates"), h("div", { cls: "tp-xyz" }, ...xyz, btn("Go", () => (xyz.some((x) => x.value.trim() === "") ? void toast("Type all three numbers", true) : send(name, { at: xyz.map((x) => Number(x.value)) })))),
    h("div", { cls: "bar" }, shut())));
}
const askBox = (...kids) => { const box = $("ask"); box.onclose = null; box.replaceChildren(...kids); if (!box.open) box.showModal(); return box; };
const shut = (text = "Cancel") => h("button", { type: "button", cls: "plain", onclick: () => $("ask").close() }, text);
function muteBox(name, refresh) {
  const times = [[10, "10 minutes"], [60, "1 hour"], [1440, "1 day"], [10_080, "1 week"], [0, "Until I turn it off"]];
  askBox(h("form", { onsubmit: (e) => e.preventDefault() }, h("h2", null, `Mute ${name}`), h("p", { cls: "sub out" }, "Nobody hears them or sees their messages in game. For how long?"),
    h("div", { cls: "ig-times" }, times.map(([m, text]) => btn(text, async () => { await call("ingameMute", { name, on: true, minutes: m }); $("ask").close(); toast(`${name} is muted${m ? ` for ${text}` : ""}`); await refresh(); }))), h("div", { cls: "bar" }, shut())));
}
function kickBox(name, refresh) {
  const why = h("input", { placeholder: "Why? They'll see this", maxLength: 120, "aria-label": "Why" });
  const yes = h("button", { cls: "bad" }, "Kick them");
  askBox(h("form", { onsubmit: async (e) => { e.preventDefault(); if (await act(yes, () => call("ingameKick", { name, reason: why.value.trim() }))) { $("ask").close(); toast(`${name} was kicked`); await refresh().catch(failed); } } },
    h("h2", null, `Kick ${name}?`), h("p", { cls: "sub out" }, "They can join again straight away. To keep them out, press More, then Ban."), why, h("div", { cls: "bar" }, yes, shut())));
}
// Give someone, or everyone, any item, a ready set or a whole kit
function giveBox(who, many = 1) {
  const all = who === "*", to = all ? `all ${many} players` : who;
  let picked = null, sure = "";
  const find = h("input", { type: "search", placeholder: `Search ${KIT_BY.size} items, like AK`, "aria-label": "Search items", autocomplete: "off", oninput: () => fill() });
  const list = h("div", { cls: "kb-list ig-items" }), bar = h("div", { cls: "ig-pick" });
  // For everyone, the button asks once more before it sends
  const send = async (button, what, text) => {
    if (all && sure !== text) { sure = text; button.dataset.was ??= button.textContent; button.textContent = `Sure? Give ${to} ${text}`; return; }
    sure = "";
    if (button.dataset.was) button.textContent = button.dataset.was;
    const r = await call("ingameGive", { who, ...what });
    toast(all ? `Gave ${r.names.length} players ${text}` : `Gave ${r.names[0]} ${text}`);
  };
  const choose = (i) => {
    picked = i; sure = "";
    const n = h("input", { type: "number", min: 1, max: 999999, value: i.a, inputMode: "numeric", "aria-label": "How many", oninput: () => { sure = ""; go.textContent = "Give"; delete go.dataset.was; } });
    const go = btn("Give", (b) => { const a = Number(n.value); if (!Number.isInteger(a) || a < 1 || a > 999_999) return void toast("Pick a whole number", true); return send(b, { items: [{ c: i.c, a }] }, `${num(a)} x ${i.n}`); }, "main");
    const quick = { Ammo: [64, 128, 256], Resources: [1000, 5000, 10_000], Guns: [1, 2], Armour: [1, 2] }[i.cat] ?? [1, 5, 10];
    bar.replaceChildren(kitPic(i.c), h("div", { cls: "grow" }, h("b", null, i.n), h("div", { cls: "bar" }, quick.map((q) => h("button", { type: "button", onclick: () => { n.value = q; n.oninput?.(); sure = ""; go.textContent = "Give"; delete go.dataset.was; } }, num(q))))), n, go);
    fill();
  };
  const fill = () => {
    const q = find.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const every = [...KIT_BY.values()];
    const found = q ? every.filter((i) => words.every((w) => `${i.n} ${i.c} ${i.cat}`.toLowerCase().includes(w))) : every.filter((i) => i.cat === "Guns");
    list.replaceChildren(...found.slice(0, 40).map((i) => h("button", { type: "button", cls: `kb-item${picked?.c === i.c ? " on" : ""}`, onclick: () => choose(i) }, kitPic(i.c), i.n)), found.length ? "" : h("p", { cls: "sub out" }, "Nothing with that name."));
  };
  const kit = pick([["", "Pick a kit"]], "", { "aria-label": "Kit" });
  look("builder").then((b) => kit.replaceChildren(h("option", { value: "" }, "Pick a kit"), ...b.kits.map((k) => h("option", { value: k.kit }, k.name)))).catch(() => {});
  kit.onchange = () => { sure = ""; giveKit.textContent = "Give kit"; delete giveKit.dataset.was; };
  const giveKit = btn("Give kit", (b) => { if (!kit.value) return void toast("Pick a kit first", true); return send(b, { kit: kit.value }, kit.selectedOptions[0].textContent); });
  bar.append(h("p", { cls: "sub out" }, "Tap an item, then pick how many."));
  fill();
  const box = askBox(h("div", { cls: "ig-give" }, h("h2", null, `Give ${to} something`),
    h("div", { cls: "bar ig-sets" }, Object.entries(KIT_SETS).map(([name, items]) => btn(name, (b) => send(b, { items: readList(items) }, name)))),
    find, list, bar, h("div", { cls: "ig-kit" }, kit, giveKit), h("div", { cls: "bar" }, shut("Close"))));
  box.classList.add("ig-wide");
  box.onclose = () => box.classList.remove("ig-wide");
}
async function openPlayer(name) {
  await go(`player:${name}`);
}
async function playerPage(name) {
  const v = await call("player", { name });
  const again = () => go(`player:${name}`);
  const amount = h("input", { type: "number", min: 0, placeholder: "Amount", "aria-label": "Amount" });
  const scrap = (how, text) => btn(text, async () => {
    if (amount.value === "") return toast("Type an amount first", true);
    if (how === "set" && !await confirmBox({ title: `Set to ${num(amount.value)}?`, text: `This replaces what ${name} has in their wallet.`, yes: "Set it" })) return;
    const r = await call("scrap", { name, amount: Number(amount.value), how }); toast(`They now have ${num(r.wallet)} in their wallet${r.bank ? ` and ${num(r.bank)} in the bank` : ""}`); amount.value = "";
  });
  const what = h("input", { placeholder: "rifle.ak or a kit name", autocapitalize: "off", "aria-label": "What to give" });
  const many = h("input", { type: "number", min: 1, value: 1, "aria-label": "How many" });
  const type = pick([["item", "Item"], ["kit", "Kit"]], "item", { "aria-label": "Item or kit" });
  const why = h("input", { placeholder: "Why", "aria-label": "Why" });
  const time = pick([[1, "1 hour"], [6, "6 hours"], [24, "1 day"], [72, "3 days"], [168, "7 days"], [720, "30 days"]], 24, { "aria-label": "How long" });
  const runs = (n, given) => async () => { const r = await call("run", { name: n, given }); toast(r.text || "Done"); };
  draw(h("div", { cls: "bar" }, h("button", { type: "button", onclick: () => go("players") }, "Back")), h("h1", null, name),
    h("div", { cls: "card" }, answer({ ...v, boxes: v.boxes?.map((b) => ({ ...b, title: "" })) })),
    h("div", { cls: "card" }, h("h2", null, "Money"), h("div", { cls: "bar line" }, amount, scrap("give", "Give"), scrap("take", "Take"), scrap("set", "Set"))),
    h("div", { cls: "card" }, h("h2", null, "Give in game"), h("div", { cls: "two" }, type, what, many), h("div", null, btn("Give", () => (what.value.trim() ? runs("give", { player: name, type: type.value, what: what.value.trim(), amount: Number(many.value) })() : toast("Type what to give first", true)), "main"))),
    h("div", { cls: "card" }, h("h2", null, "Ban"), h("div", { cls: "two" }, time, why), h("div", { cls: "bar" }, btn("Ban", async () => { if (await confirmBox({ title: `Ban ${name}?`, text: `For ${time.selectedOptions[0].textContent}. They get kicked straight away.`, yes: "Ban", bad: true })) { await runs("temp-ban", { player: name, hours: Number(time.value), reason: why.value.trim() || "No reason given" })(); await again(); } }, "bad"), btn("Unban", async () => { await runs("unban", { player: name })(); await again(); }))));
}
// Every price in a box, saved together
function shopPrices(v, cats) {
  const boxes = new Map(v.items.map((x) => [x.name, h("input", { type: "number", min: 0, step: 1, value: x.price, inputMode: "numeric", "aria-label": `Price of ${x.name}`, oninput: () => count(), onfocus: (e) => e.target.select() })]));
  const wrong = (el) => !/^\d+$/.test(el.value.trim());
  const edited = () => v.items.filter((x) => boxes.get(x.name).value.trim() !== String(x.price));
  const save = h("button", { type: "button", cls: "main", onclick: async () => {
    const list = edited(), bad = list.find((x) => wrong(boxes.get(x.name)));
    if (bad) { boxes.get(bad.name).focus(); return void toast(`${bad.name} needs a whole number`, true); }
    const r = await act(save, () => call("shopPrices", { prices: Object.fromEntries(list.map((x) => [x.name, Number(boxes.get(x.name).value)])) }));
    if (r) { toast(r.text); go("shop"); }
  } });
  const count = () => { const n = edited().length; save.disabled = !n; save.textContent = n ? `Save ${n} price${n === 1 ? "" : "s"}` : "Nothing changed yet"; for (const x of v.items) boxes.get(x.name).classList.toggle("new", boxes.get(x.name).value.trim() !== String(x.price)); };
  const each = (list, job) => { for (const x of list) { const el = boxes.get(x.name); if (!wrong(el)) el.value = job(Number(el.value)); } count(); };
  const round = (n) => (n >= 100 ? Math.round(n / 10) * 10 : Math.round(n));
  draw(h("h1", null, "Change prices"), h("p", { cls: "sub out" }, `Type the new prices in ${v.currency}. Nothing changes until you press Save at the bottom.`),
    cats.map((c) => { const list = v.items.filter((x) => x.category === c); return h("div", { cls: "card" }, h("div", { cls: "row wrap" }, h("div", { cls: "grow" }, h("h2", null, c)), h("div", { cls: "bar" }, h("button", { type: "button", onclick: () => each(list, (n) => round(n * 0.9)) }, "10% off"), h("button", { type: "button", onclick: () => each(list, (n) => round(n * 1.1)) }, "10% more"), h("button", { type: "button", onclick: () => each(list, (n) => n * 2) }, "Double"))),
      h("div", { cls: "rows" }, list.map((x) => h("label", { cls: "row sp-row" }, h("div", { cls: "grow" }, h("b", null, x.name), h("div", { cls: "sub" }, x.amount > 1 ? `for ${num(x.amount)}` : "each")), boxes.get(x.name))))); }),
    h("div", { cls: "sp-gap" }), h("div", { cls: "float" }, h("div", { cls: "bar" }, save, h("button", { type: "button", cls: "plain", onclick: () => go("shop") }, "Cancel"))));
  count();
  scrollTo(0, 0);
}
function shopEdit(x, cats) {
  const f = { name: h("input", { value: x?.name ?? "", required: true, maxLength: 80 }), price: h("input", { type: "number", min: 0, value: x?.price ?? "", required: true }), type: pick([["item", "Item"], ["kit", "Kit"]], x?.type ?? "item"), code: h("input", { value: x?.code ?? "", required: true, autocapitalize: "off", placeholder: "rifle.ak" }), amount: h("input", { type: "number", min: 1, value: x?.amount ?? 1, required: true }), category: h("input", { value: x?.category ?? "", placeholder: "General", list: "cats" }), minutes: h("input", { type: "number", min: 0, value: x?.minutes ?? 0 }), vip: h("input", { type: "checkbox", checked: x?.vip === true }) };
  f.category.setAttribute("list", "cats");
  const box = $("ask");
  const save = h("button", { cls: "main" }, "Save");
  box.onclose = null;
  box.replaceChildren(h("form", { onsubmit: async (e) => {
    e.preventDefault();
    const n = (k) => Number(f[k].value);
    if (await act(save, () => call("shopSave", { was: x?.name, name: f.name.value, price: n("price"), type: f.type.value, code: f.code.value.trim(), amount: n("amount"), category: f.category.value.trim(), minutes: n("minutes"), vip: f.vip.checked }), "Saved")) { box.close(); go("shop"); }
  } }, h("h2", null, x ? "Edit item" : "Add an item"), field("Name", f.name), h("div", { cls: "two" }, field("Price", f.price), field("Type", f.type), field("Item code or kit name", f.code), field("How many", f.amount), field("Category", f.category), field("Minutes between buys", f.minutes)), h("datalist", { id: "cats" }, cats.map((c) => h("option", { value: c }))), h("label", { cls: "bar" }, f.vip, "VIP only"),
  h("div", { cls: "bar" }, save, h("button", { type: "button", cls: "plain", onclick: () => box.close() }, "Cancel"), x && btn("Remove", async () => { box.close(); if (await confirmBox({ title: `Remove ${x.name}?`, text: "Players won't be able to buy it any more.", yes: "Remove", bad: true })) { await call("shopRemove", { name: x.name }); toast("Removed"); go("shop"); } }, "bad"))));
  box.showModal();
}
// What's being typed in the broadcast box, kept while you look at other pages
const bcDraft = { text: "", n: 20, unit: 1 };
// Draws [red]text[/red], [b], [size=150] and fades the way the game does. Only ever makes text and colours
function bcDraw(text, colours) {
  const out = [];
  const now = { colour: [], b: 0, i: 0, u: 0, size: [] };
  const put = (t, colour) => { if (!t) return; const e = h("span", null, t); e.style.color = colour ?? now.colour.at(-1) ?? "#fff"; if (now.b) e.style.fontWeight = "700"; if (now.i) e.style.fontStyle = "italic"; if (now.u) e.style.textDecoration = "underline"; if (now.size.length) e.style.fontSize = `${Math.min(300, now.size.at(-1))}%`; out.push(e); };
  const re = /\{gradient:#?([0-9a-f]{6})>#?([0-9a-f]{6})\}([\s\S]*?)\{\/gradient\}|\[(\/?)(color|size|[a-z]+)(?:=#?(\w+))?\]/gi;
  let at = 0;
  for (const m of text.matchAll(re)) {
    const tag = m[5]?.toLowerCase(), end = m[4] === "/";
    if (tag && !colours[tag] && !["color", "size", "b", "i", "u"].includes(tag)) continue;
    put(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1]) { const rgb = (c) => [0, 2, 4].map((n) => parseInt(c.slice(n, n + 2), 16)); const [a, b] = [rgb(m[1]), rgb(m[2])], l = [...m[3].replace(/\[[^\]]*\]/g, "")]; l.forEach((ch, n) => put(ch, `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * (l.length > 1 ? n / (l.length - 1) : 0))).join(",")})`)); }
    else if (tag === "size") { if (end) now.size.pop(); else now.size.push(Number(m[6]) || 100); }
    else if (["b", "i", "u"].includes(tag)) now[tag] = Math.max(0, now[tag] + (end ? -1 : 1));
    else if (end) now.colour.pop();
    else now.colour.push(tag === "color" ? `#${m[6]}` : colours[tag]);
  }
  put(text.slice(at));
  return out;
}
// Spawn names that work on Rust Console
const RIDES = [["testridablehorse", "Horse"], ["rhib", "RHIB"], ["rowboat", "Rowboat"], ["minicopter.entity", "Minicopter"], ["scraptransporthelicopter", "Scrap helicopter"], ["attackhelicopter.entity", "Attack helicopter"], ["2module_car_spawned.entity", "Small car"], ["3module_car_spawned.entity", "Medium car"], ["4module_car_spawned.entity", "Large car"], ["motorbike", "Motorbike"], ["motorbike_sidecar", "Motorbike with sidecar"], ["pedalbike", "Bicycle"], ["pedaltrike", "Trike"], ["kayak", "Kayak"], ["hotairballoon", "Hot air balloon"]];
const thingName = (v, code) => v.groups.flatMap((g) => g.items).find((i) => i.code === code)?.name ?? code;
function thingSelect(v, value, change, label) {
  const known = v.groups.some((g) => g.items.some((i) => i.code === value));
  const e = h("select", { "aria-label": label }, known || !value ? null : h("option", { value }, value), v.groups.map((g) => { const o = h("optgroup"); o.label = `${g.icon} ${g.name}`; o.append(...g.items.map((i) => h("option", { value: i.code }, i.name))); return o; }));
  e.value = value;
  e.onchange = () => change(e.value);
  return e;
}
// The list, plus a box for anything that isn't on it
function thingPick(v, value) {
  const known = v.groups.some((g) => g.items.some((i) => i.code === value));
  const e = thingSelect(v, known ? value : "codelockedhackablecrate", () => { own.value = ""; }, "What to spawn");
  const own = h("input", { placeholder: "Not on the list? Type its spawn name", "aria-label": "Spawn name", value: known ? "" : value, autocapitalize: "none", autocomplete: "off", spellcheck: false });
  return { box: h("div", { cls: "two" }, field("What", e), field("Or something else", own)), get: () => own.value.trim() || e.value };
}
function seg(options, value, change, label) {
  const e = h("div", { cls: "seg", role: "group", "aria-label": label });
  e.append(...options.map(([x, text]) => h("button", { type: "button", "aria-pressed": String(x === value), onclick: (ev) => { for (const b of e.children) b.setAttribute("aria-pressed", String(b === ev.currentTarget)); change(x); } }, text)));
  return e;
}
// Reads X, Y and Z, or says what's missing
function spotAt() {
  const at = [spot.x, spot.y, spot.z];
  if (at.some((n) => String(n).trim() === "" || !Number.isFinite(Number(n)))) { toast("Press Use their position first, or type X, Y and Z", true); return null; }
  return at.map(Number);
}
function standing(v) {
  if (!v.online.includes(spot.player)) spot.player = v.online.find((n) => n.toLowerCase() === v.me.toLowerCase()) ?? v.online[0] ?? "";
  const who = pick(v.online.length ? v.online.map((n) => [n, n]) : [["", "Nobody's online"]], spot.player, { "aria-label": "Player", onchange: () => { spot.player = who.value; } });
  const box = (k) => h("input", { type: "number", step: "any", inputMode: "decimal", value: spot[k], oninput: (e) => { spot[k] = e.target.value; } });
  const at = { x: box("x"), y: box("y"), z: box("z") };
  return h("div", { cls: "card" }, h("h2", null, "Where it goes"), h("p", { cls: "sub out" }, "Pick someone in game and press the button, or type X, Y and Z yourself."),
    h("div", { cls: "bar line" }, who, btn("📍 Use their position", async () => {
      if (!who.value) return toast("Nobody's on the server right now", true);
      const r = await call("whereIs", { player: who.value });
      ["x", "y", "z"].forEach((k, n) => { spot[k] = String(r.at[n]); at[k].value = spot[k]; });
      toast(`Got ${r.who}'s position`);
    }, "main")),
    h("div", { cls: "two" }, field("X (east and west)", at.x), field("Y (height)", at.y), field("Z (north and south)", at.z)));
}
function pointEdit(p, v) {
  const n = (value, min, max, step) => h("input", { type: "number", value, min, max, required: true, step: step ?? 1, inputMode: "decimal" });
  const at = p?.at ?? [spot.x, spot.y, spot.z];
  const f = { name: h("input", { value: p?.name ?? "", maxLength: 40, placeholder: "Oil rig crate" }), x: n(at[0], -10000, 10000, "any"), y: n(at[1], -10000, 10000, "any"), z: n(at[2], -10000, 10000, "any"), min: n(p?.min ?? 1, 1, 20), max: n(p?.max ?? 1, 1, 20), spread: n(p?.spread ?? 0, 0, 100, "any"), on: h("input", { type: "checkbox", checked: p?.on ?? false }), waitMin: n(p?.waitMin ?? 30, 5, 10080), waitMax: n(p?.waitMax ?? 60, 5, 10080) };
  const what = thingPick(v, p?.entity ?? quick.entity);
  const timer = h("div", { cls: "two" }, field("Minutes, from", f.waitMin), field("Minutes, to", f.waitMax));
  timer.hidden = !f.on.checked;
  f.on.onchange = () => { timer.hidden = !f.on.checked; };
  const box = $("ask"), save = h("button", { cls: "main" }, "Save");
  box.onclose = null;
  box.replaceChildren(h("form", { onsubmit: async (e) => {
    e.preventDefault();
    const num2 = (x) => Number(x.value);
    if (await act(save, () => call("pointSave", { id: p?.id, name: f.name.value, entity: what.get(), at: [num2(f.x), num2(f.y), num2(f.z)], min: num2(f.min), max: num2(f.max), spread: num2(f.spread), on: f.on.checked, waitMin: num2(f.waitMin), waitMax: num2(f.waitMax) }), "Saved")) { box.close(); go("entities"); }
  } }, h("h2", null, p ? `Edit ${p.name}` : "Add a spawn point"), field("Name", f.name), what.box,
  h("div", { cls: "sg-three" }, field("X", f.x), field("Y (height)", f.y), field("Z", f.z)), h("div", { cls: "sg-three" }, field("From", f.min), field("To", f.max), field("Spread (m)", f.spread)),
  h("label", { cls: "bar" }, f.on, "Spawn by itself on a timer"), timer, h("div", { cls: "bar" }, save, h("button", { type: "button", cls: "plain", onclick: () => box.close() }, "Cancel"))));
  box.showModal();
}
const LIVE_ON = { tiktok: "TikTok", twitch: "Twitch", youtube: "YouTube", kick: "Kick" };
function liveEdit(s, v) {
  let user = s?.user ?? "";
  const like = v.list[0]; // the next one usually goes in the same place
  const channel = pick([["", "Pick a channel"], ...v.channels.map((c) => [c.id, `#${c.name}${c.under ? ` (${c.under})` : ""}`])], s?.channel ?? like?.channel ?? v.channels.find((c) => /stream|live/i.test(c.name))?.id ?? "");
  const ping = pick([["", "Don't ping anyone"], ...v.roles.map((r) => [r.id, `@${r.name}`])], s ? s.ping : like?.ping ?? v.roles.find((r) => /(live|stream).*ping/i.test(r.name))?.id ?? "");
  const boxes = Object.fromEntries(Object.entries(LIVE_ON).map(([k]) => [k, h("input", { value: s?.accounts.find((a) => a.platform === k)?.name ?? "", maxLength: 200, placeholder: "Name or link", autocapitalize: "none", autocomplete: "off", spellcheck: false })]));
  const box = $("ask"), save = h("button", { cls: "main" }, "Save");
  box.onclose = null;
  box.replaceChildren(h("form", { onsubmit: async (e) => {
    e.preventDefault();
    if (!user) return toast("Pick who it is from the list first", true);
    const r = await act(save, () => call("liveSave", { id: s?.id, user, channel: channel.value, ping: ping.value, on: s?.on ?? true, accounts: Object.fromEntries(Object.entries(boxes).map(([k, b]) => [k, b.value])) }));
    if (r) { box.close(); toast(r.warn || "Saved", Boolean(r.warn)); go("live"); }
  } }, h("h2", null, s ? `Edit ${s.name}` : "Add a streamer"), s ? null : h("div", { cls: "field" }, h("span", null, "Who in your Discord"), memberPick((m) => { user = m.id; })),
  h("div", { cls: "two" }, Object.entries(boxes).map(([k, b]) => field(LIVE_ON[k], b))), h("p", { cls: "sub out" }, "Fill in the ones they stream on and leave the rest empty."),
  h("div", { cls: "two" }, field("Post in", channel), field("Ping", ping)), h("div", { cls: "bar" }, save, h("button", { type: "button", cls: "plain", onclick: () => box.close() }, "Cancel"))));
  box.showModal();
}
function vehicleEdit(x, v) {
  let emote = x?.emote ?? "";
  const face = h("b");
  const show = () => { face.textContent = emote ? emoteName(emote).split(": ").slice(1).join(": ") : "Only through /actions"; };
  show();
  const kind = pick([...(x && !RIDES.some(([e]) => e === x.entity) ? [[x.entity, x.entity]] : []), ...RIDES, ["", "Something else"]], x?.entity ?? "minicopter.entity");
  const f = { label: h("input", { value: x?.label ?? "", required: true, maxLength: 30 }), icon: h("input", { value: x?.icon ?? "🚗", maxLength: 8 }), entity: h("input", { value: x?.entity ?? "minicopter.entity", required: true, autocapitalize: "off", spellcheck: false }), minutes: h("input", { type: "number", min: 0, value: x?.minutes ?? 60, required: true }), fuel: h("input", { type: "checkbox", checked: x?.fuel ?? true }), parts: h("input", { type: "checkbox", checked: x?.parts ?? false }) };
  const other = field("Spawn name", f.entity);
  other.hidden = true;
  kind.onchange = () => { other.hidden = kind.value !== ""; if (kind.value) { f.entity.value = kind.value; if (!f.label.value) f.label.value = kind.selectedOptions[0].textContent; } };
  const box = $("ask");
  const save = h("button", { cls: "main" }, "Save");
  const form = h("form", { onsubmit: async (e) => {
    e.preventDefault();
    if (await act(save, () => call("vehicleSave", { key: x?.key, label: f.label.value, icon: f.icon.value.trim(), entity: f.entity.value.trim(), emote, minutes: Number(f.minutes.value), fuel: f.fuel.checked, parts: f.parts.checked, off: x?.off }), "Saved")) { box.close(); go("vehicles"); }
  } }, h("h2", null, x ? `Edit ${x.label}` : "Add a vehicle"), field("Vehicle", kind), other, h("div", { cls: "two" }, field("Name players see", f.label), field("Emoji", f.icon)),
  h("div", { cls: "row" }, h("div", { cls: "grow" }, h("div", { cls: "sub" }, "Gesture after Let's Go"), face), h("button", { type: "button", onclick: async () => {
    const e = await emotePick({ emotes: v.emotes, none: "No gesture", text: "Players do this after Let's Go.", taken: (g) => v.list.find((o) => o.key !== x?.key && o.emote === g)?.label ?? null }, emote);
    if (e !== null) { emote = e; show(); }
    box.replaceChildren(form); box.onclose = null; box.showModal();
  } }, "Change")),
  field("Minutes between spawns", f.minutes), h("label", { cls: "bar" }, f.fuel, "Give low grade with it"), h("label", { cls: "bar" }, f.parts, "Give engine parts too (for cars)"),
  h("div", { cls: "bar" }, save, h("button", { type: "button", cls: "plain", onclick: () => box.close() }, "Cancel"), x && btn("Remove", async () => { box.close(); if (await confirmBox({ title: `Remove ${x.label}?`, text: "Players won't be able to spawn it. You can add it again any time.", yes: "Remove", bad: true })) { await call("vehicleRemove", { key: x.key }); toast("Removed"); go("vehicles"); } }, "bad")));
  box.onclose = null;
  box.replaceChildren(form);
  box.showModal();
}
let once = 0;
function memberPick(done, label = "Discord name") {
  const input = h("input", { placeholder: "Start typing their name", autocomplete: "off", "aria-label": label });
  const list = h("div", { cls: "rows" });
  let timer;
  input.oninput = () => {
    clearTimeout(timer);
    const mine = ++once;
    timer = setTimeout(async () => {
      if (input.value.trim().length < 2) return list.replaceChildren();
      const r = await act(null, () => call("members", { text: input.value.trim() }));
      if (!r || mine !== once) return;
      list.replaceChildren(...r.list.map((m) => h("button", { type: "button", cls: "pick row", onclick: () => { list.replaceChildren(); input.value = m.name; done(m); } }, h("b", { cls: "grow" }, m.name), h("span", { cls: "sub" }, m.user))), r.list.length ? "" : h("p", { cls: "sub out" }, "Nobody found."));
    }, 400);
  };
  return h("div", null, input, list);
}
// Any bot command, as a form
function commandForm(c) {
  const wrap = h("div", { cls: "rows gap" });
  const out = h("div");
  const build = (sub) => {
    const values = {};
    const options = sub ? sub.options : c.options;
    const inputs = options.map((o) => {
      const name = `${o.name.replaceAll("-", " ")}${o.required ? "" : " (optional)"}`;
      const set = (v) => { values[o.name] = v; };
      if (o.type === "member") return h("div", null, field(name, h("span"), o.about), memberPick((m) => set(m.id), o.name));
      let input;
      if (o.choices) { input = pick([["", "Pick one"], ...o.choices.map(([t, v]) => [v, t])], ""); input.onchange = () => set(input.value); }
      else if (o.type === "yesno") { input = pick([["", "Not set"], ["true", "Yes"], ["false", "No"]], ""); input.onchange = () => set(input.value); }
      else if (o.type === "channel" || o.type === "role") {
        input = pick([["", "Loading…"]], "");
        input.onchange = () => set(input.value);
        call(o.type === "channel" ? "channels" : "roles").then((r) => input.replaceChildren(h("option", { value: "" }, "None"), ...(r.channels ?? r.list).map((x) => h("option", { value: x.id }, x.name)))).catch(failed);
      } else {
        input = h("input", o.type === "number" ? { type: "number", min: o.min, max: o.max } : { autocomplete: "off" });
        const hints = o.suggest && h("datalist", { id: `d${++once}` });
        if (hints) { input.setAttribute("list", hints.id); input.after(hints); }
        let timer;
        const hint = () => { if (!hints) return; clearTimeout(timer); timer = setTimeout(() => call("suggest", { command: c.name, sub: sub?.name, option: o.name, text: input.value }).then((r) => hints.replaceChildren(...r.list.map((x) => h("option", { value: x })))).catch(() => {}), 250); };
        input.oninput = () => { set(input.value); hint(); };
        input.onfocus = hint;
        return h("div", null, field(name, input, o.about), hints || null);
      }
      return field(name, input, o.about);
    });
    let post = null;
    if (c.post) { post = pick([["", "Loading…"]], ""); call("channels").then((r) => post.replaceChildren(h("option", { value: "" }, "Pick a channel"), ...r.channels.map((x) => h("option", { value: x.id }, `#${x.name}`)))).catch(failed); }
    const risky = /^(wipe-|clear-|banboom|temp-ban|restart|timedrestart|admin-embed|admin-spin|nuke|trigger|del-|console|unlink)/.test(c.name) || /^(clear|delete|remove)$/.test(sub?.name ?? "");
    wrap.replaceChildren(...[subs, sub && h("p", { cls: "sub out" }, sub.about), h("div", { cls: "two" }, inputs, post && field("Post it in", post)),
      h("div", null, btn("Run", async () => {
        if (risky && !await confirmBox({ title: `Run /${c.name}${sub ? ` ${sub.name}` : ""}?`, text: sub?.about ?? c.about, yes: "Run it", bad: true })) return;
        out.replaceChildren(h("p", { cls: "sub out" }, "Working…"));
        try { out.replaceChildren(answer(await call("run", { name: c.name, sub: sub?.name, given: values, post: post?.value }))); } catch (err) { out.replaceChildren(); throw err; }
      }, "main")), out].filter(Boolean));
  };
  const subs = c.subs.length ? pick(c.subs.map((s) => [s.name, `${s.name}: ${s.about}`]), c.subs[0].name, { "aria-label": "What to do" }) : null;
  if (subs) subs.onchange = () => { out.replaceChildren(); build(c.subs.find((s) => s.name === subs.value)); };
  build(c.subs[0]);
  return wrap;
}

// ---------- Moving around ----------
const TABS = [
  ["Core", [["home", "Home", "🏠"], ["ingame", "In game", "🟢"], ["rust", "Server settings", "🛠️"], ["settings", "Bot settings", "⚙️"], ["players", "Players", "👥"], ["console", "Console", "💻"], ["tasks", "Scheduled jobs", "⏰"], ["insights", "Insights", "📊"], ["access", "Access", "🔑"]]],
  ["Economy", [["shop", "Shop", "💰"], ["kits", "Kits and wipe", "🎒"], ["builder", "Kit builder", "🧰"]]],
  ["Gameplay", [["vehicles", "Vehicles", "🏍️"], ["events", "Events", "🎉"], ["arena", "Arena games", "🏟️"], ["prison", "Prison", "⛓️"], ["purge", "Purge event", "☠️"], ["teleports", "Teleports", "📍"], ["entities", "Entities", "📦"], ["signs", "Signs", "🪧"]]],
  ["Server & community", [["says", "Messages in game", "💬"], ["broadcast", "Broadcast", "📢"], ["tips", "Tips on the side", "💡"], ["live", "Live announcements", "🔴"], ["viewers", "Viewers vs you", "🎮"], ["show", "TikTok games", "🎡"], ["popcard", "Pop on stream", "📺"], ["channels", "Channels", "#️⃣"], ["commands", "Commands", "🤖"], ["data", "Look through", "📜"], ["hosttest", "Test a server", "🔌"]]],
];
// On a phone the menu slides in from the left
function menu(open) {
  $("tabs").classList.toggle("open", open);
  $("shade").hidden = !open;
  $("menu").setAttribute("aria-expanded", String(open));
  if (open) $("tabs").querySelector("[aria-current]")?.focus();
}
$("menu").onclick = () => menu(!$("tabs").classList.contains("open"));
$("shade").onclick = () => menu(false);
addEventListener("keydown", (e) => { if (e.key === "Escape" && $("tabs").classList.contains("open")) { menu(false); $("menu").focus(); } });
let turn = 0, timer = null;
function every(ms, job) {
  const mine = turn;
  const next = () => { timer = setTimeout(async () => {
    if (mine !== turn) return;
    if (!document.hidden) try { await job(); } catch (err) { if (err instanceof Gone) return over(err.message || undefined); }
    if (mine === turn && me) next();
  }, ms); };
  next();
}
async function go(name) {
  const mine = ++turn;
  clearTimeout(timer);
  document.querySelector(".float")?.remove();
  const [tab, ...rest] = name.split(":");
  const same = go.now === name;
  go.now = name;
  for (const b of $("tabs").querySelectorAll("button")) if (b.dataset.tab === (tab === "player" ? "players" : tab)) { b.setAttribute("aria-current", "page"); b.scrollIntoView({ block: "nearest" }); } else b.removeAttribute("aria-current");
  used = null;
  touched = false;
  page.classList.toggle("wide", tab === "builder");
  if (!same && !kept.has(tab === "broadcast" ? "broadcasts" : tab)) draw(h("p", { cls: "mid" }, "Loading…"));
  if (!same) scrollTo(0, 0);
  // A page that answers late must not draw over the one you've moved on to
  const real = draw;
  try { await (tab === "player" ? playerPage(rest.join(":")) : pages[tab]()); } catch (err) {
    if (err instanceof Gone) return over(err.message || undefined);
    if (mine === turn) real(h("div", { cls: "card" }, h("p", { cls: "out" }, err.message), h("div", null, h("button", { type: "button", cls: "main", onclick: () => go(name) }, "Try again"))));
  }
  if (mine !== turn) { if (me) go(go.now); } else freshen(mine);
}
async function begin() {
  const token = location.hash.slice(1);
  history.replaceState(null, "", "/owner"); // so the link isn't left in the address bar
  if (!window.crypto?.subtle) return over("This browser is too old for the control panel.");
  try {
    if (/^[\w-]{43}$/.test(token)) {
      const raw = unb64(token);
      const link = await sha(enc.encode("cobalt-panel-key|"), raw);
      const id = [...await sha(enc.encode("cobalt-panel-id|"), raw)].map((b) => b.toString(16).padStart(2, "0")).join("");
      const secret = crypto.getRandomValues(new Uint8Array(32));
      await use(id, link);
      await call("hello", { secret: b64(secret) });
      await use(id, await sha(link, secret)); // the link is dead from here: only this tab has the new key
      try { sessionStorage.setItem("cobalt-panel", JSON.stringify({ id, raw: b64(me.raw) })); } catch { /* private mode: works until the tab closes */ }
    } else {
      let saved = null;
      try { saved = JSON.parse(sessionStorage.getItem("cobalt-panel")); } catch { /* nothing saved */ }
      if (!saved) return over("Your control panel opens from a private link.");
      await use(saved.id, unb64(saved.raw));
    }
  } catch (err) { return over(err.message || undefined); }
  $("tabs").replaceChildren(h("div", { cls: "brand" }, h("img", { src: "/cobalt-logo-sm.png", alt: "", width: 40, height: 40 }), h("div", null, h("b", null, "Cobalt 3x"), h("span", null, "Control panel"))),
    h("div", { cls: "links" }, TABS.map(([title, list]) => [h("h3", null, title), list.map(([key, text, icon]) => { const b = h("button", { type: "button", onclick: () => { menu(false); go(key); } }, text); b.dataset.tab = key; b.dataset.icon = icon; return b; })])));
  document.body.classList.add("in");
  $("tabs").hidden = $("menu").hidden = $("leave").hidden = false;
  $("leave").onclick = () => act($("leave"), async () => { await call("leave"); over("You're logged out."); });
  await go("home");
  getAhead();
}
addEventListener("hashchange", () => { if (location.hash.length > 40) location.reload(); });
begin();
