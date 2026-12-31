// A player's own page. The bot gives them the link after /link in Discord, and answers every question itself.
"use strict";
(() => {
  const page = document.getElementById("page"), INVITE = "https://discord.gg/cobalt3x";
  const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode: works until the tab closes */ } } };
  let login = "", timer = 0, late = 0;
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) k === "cls" ? (e.className = v) : k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }
  const num = (n) => Number(n).toLocaleString("en-GB");
  const long = (ms) => { const m = Math.max(1, Math.ceil(ms / 60_000)), d = Math.floor(m / 1440), hr = Math.floor((m % 1440) / 60); return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m % 60}m` : `${m}m`; };
  async function ask(op, token) {
    try { return await (await fetch("/api/me", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, token }), cache: "no-store" })).json(); } catch { return { error: "Couldn't reach the website. Check your internet and try again." }; }
  }
  const draw = (wide, ...kids) => { page.className = wide ? "in" : ""; page.replaceChildren(...kids.flat().filter(Boolean)); };
  function forget() { login = ""; keep.set("c3-me", null); keep.set("c3-tag", null); clearTimeout(timer); }

  function how(error) {
    const step = (n, ...text) => h("li", null, h("i", null, String(n)), h("span", null, ...text));
    draw(false, h("h1", null, "Link your account"), h("p", { cls: "sub" }, "Do it once in our Discord, then see your scrap, stats and kits here."), error ? h("p", { cls: "err", role: "alert" }, error) : null,
      h("div", { cls: "card" }, h("ol", { cls: "how" }, step(1, "Join our Discord and type ", h("code", null, "/link"), " with your gamertag"), step(2, "Do the two quick chats it gives you in game"), step(3, "Press ", h("b", null, "Open my page"), " in the message the bot sends you")),
        h("a", { cls: "btn discord", href: INVITE, target: "_blank", rel: "noopener" }, "Open our Discord"), h("p", { cls: "small" }, "Already linked? Type /link with your gamertag again and it'll give you your page.")));
  }
  function show(v) {
    keep.set("c3-tag", v.tag);
    const at = Date.now() + late, order = (k) => (!k.own ? 3 : k.locked ? 2 : k.ready > at ? 1 : 0);
    const kit = (k) => {
      const ready = k.own && !k.locked && k.ready <= at;
      return h("div", { cls: `kit${ready ? " ready" : k.own ? "" : " no"}` }, h("div", null, h("b", null, k.name), h("small", null, `Gesture: ${k.gesture}`)),
        k.own ? h("em", null, k.locked ? (k.opens ? `Opens in ${long(k.opens - at)}` : "Locked") : ready ? "Ready" : long(k.ready - at)) : h("a", { href: "/#vip-kits" }, "Get it →"));
    };
    const n = (big, value, label) => h("div", { cls: `num${big ? " big" : ""}` }, h("b", null, value), h("span", null, label));
    draw(true, h("div", { cls: "top" }, v.avatar ? h("img", { src: v.avatar, alt: "", width: 76, height: 76 }) : h("span", { cls: "face" }, "👤"), h("div", null, h("h1", null, v.tag), h("p", { cls: v.online ? "on" : "" }, h("i"), v.online ? "In game now" : "Not in game"))),
      h("div", { cls: "nums" }, n(true, num(v.wallet + v.bank), v.bank ? `${v.currency} (${num(v.bank)} of it in the bank)` : v.currency), n(false, num(v.kills), "kills"), n(false, num(v.deaths), "deaths"), n(false, (v.kills / Math.max(1, v.deaths)).toFixed(2), "K/D"), n(false, v.minutes < 60 ? `${v.minutes}m` : `${num(Math.floor(v.minutes / 60))}h`, "played")),
      v.waiting ? h("p", { cls: "note" }, `🎁 You've got ${v.waiting === 1 ? "something" : `${v.waiting} things`} waiting from the store. Join the server and use /claim in Discord.`) : null,
      v.kits.length ? [h("h2", { cls: "kh" }, "Your kits"), h("div", { cls: "kits" }, v.kits.slice().sort((a, b) => order(a) - order(b)).map(kit))] : null,
      h("button", { type: "button", cls: "plain", onclick: async () => { const t = login; forget(); how(); await ask("out", t); } }, "Log out on this device"));
  }
  async function load(first) {
    clearTimeout(timer);
    const v = document.hidden && !first ? null : await ask("me", login);
    if (!login) return;
    if (v?.out) { forget(); return how(v.error); }
    if (v?.tag) { late = v.at - Date.now(); show(v); }
    else if (v && first) draw(false, h("p", { cls: "err", role: "alert" }, v.error || "That didn't work."), h("p"), h("button", { type: "button", onclick: () => load(true) }, "Try again"));
    timer = setTimeout(load, 30_000);
  }
  async function begin() {
    const token = location.hash.slice(1);
    if (location.hash) history.replaceState(null, "", "/me"); // so the link isn't left in the address bar
    login = keep.get("c3-me") ?? "";
    if (/^[\w-]{43}$/.test(token)) {
      const v = await ask("open", token);
      if (v.login) { login = v.login; keep.set("c3-me", login); }
      else if (!login) return how(v.error);
    }
    login ? load(true) : how();
  }
  addEventListener("hashchange", () => { if (location.hash.length > 40) begin(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && login) load(); });
  begin();
})();
