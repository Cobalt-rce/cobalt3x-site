// Links a Discord account to a gamertag. The login stays in this tab and is only used to ask the Cobalt bot.
"use strict";
(() => {
  const APP = "1567523570425528340", INVITE = "https://discord.gg/cobalt3x";
  const card = document.getElementById("card");
  const keep = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* private mode */ } } };
  let token = "", timer = 0, turn = 0;
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) k === "cls" ? (e.className = v) : k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }
  const draw = (...kids) => { clearTimeout(timer); turn += 1; card.replaceChildren(...kids.flat().filter(Boolean)); };
  const wrong = (text) => (text ? h("p", { cls: "err", role: "alert" }, text) : null);
  async function ask(op, more) {
    try {
      const r = await fetch("/api/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, token, ...more }), cache: "no-store" });
      return await r.json();
    } catch { return { error: "Couldn't reach the website. Check your internet and try again." }; }
  }
  function login() {
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    keep.set("c3-state", state);
    location.href = `https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: APP, response_type: "token", redirect_uri: `${location.origin}/link`, scope: "identify connections", state })}`;
  }
  const who = (v) => h("div", { cls: "who" }, v.avatar ? h("img", { src: v.avatar, alt: "", width: 52, height: 52 }) : h("span", { cls: "face" }, "👤"), h("div", null, h("small", null, "Logged in as"), h("b", null, v.name)));
  const out = () => h("button", { type: "button", cls: "plain", onclick: () => { token = ""; keep.set("c3-login", null); first(); } }, "Not you? Use another Discord account");

  function first(error) {
    draw(wrong(error), h("h2", null, "It takes 10 seconds"), h("p", null, "Log in with Discord and pick your gamertag. That's it."), h("button", { type: "button", cls: "discord", onclick: login }, "Log in with Discord"));
  }
  async function link(v, name, sure, button) {
    button.disabled = true;
    const r = await ask("start", { gamertag: name, sure });
    button.disabled = false;
    show(r.name ? r : { ...v, ...r }, name);
  }
  function form(v, error) {
    const known = (v.tags ?? []).map((t) => h("button", { type: "button", onclick: (e) => link(v, t.name, true, e.currentTarget) }, `Link as ${t.name}`, h("small", null, t.on)));
    const tag = h("input", { maxLength: 32, required: true, autocomplete: "off", autocapitalize: "none", spellcheck: false, placeholder: "Exactly how it looks in game" });
    const go = h("button", { cls: known.length ? "second" : "" }, "Link me");
    const box = h("form", { cls: "card-form", onsubmit: (e) => { e.preventDefault(); link(v, tag.value, false, go); } }, h("label", null, "Your gamertag or PSN name", tag), go);
    draw(who(v), wrong(error), v.join ? h("a", { cls: "btn discord", href: INVITE, target: "_blank", rel: "noopener" }, "Join the Discord") : null, known, known.length ? h("p", { cls: "or" }, "or type a different one") : null, box, out());
    if (form.typed) tag.value = form.typed;
  }
  function sure(v) {
    draw(who(v), h("h2", null, "Is this spelled right?"), h("p", { cls: "tag" }, v.sure), h("p", null, "We haven't seen that name on the server yet, so check it matches your name in game, spaces and numbers too."),
      h("button", { type: "button", onclick: (e) => link(v, v.sure, true, e.currentTarget) }, "Yes, link me"), h("button", { type: "button", cls: "plain", onclick: () => form(v) }, "No, change it"));
  }
  function steps(v) {
    const left = h("span");
    const until = Date.now() + v.wait.left * 1000;
    draw(who(v), h("h2", null, "One quick check"), h("p", null, "This name already has scrap, so we need to know it's yours. Join Cobalt 3x as ", h("b", null, v.wait.name), " and do these two quick chats, in this order:"),
      h("ol", null, v.wait.steps.map((s, i) => h("li", { cls: i < v.wait.done ? "done" : i === v.wait.done ? "now" : "" }, h("i", null, i < v.wait.done ? "✓" : String(i + 1)), s))),
      v.server === false ? wrong("The server's offline right now, so the bot can't see your quick chats yet.") : null,
      h("p", { cls: "time" }, left), h("button", { type: "button", cls: "plain", onclick: () => form(v) }, "Wrong gamertag? Go back"));
    const mine = turn;
    const count = () => { const s = Math.max(0, Math.round((until - Date.now()) / 1000)); left.textContent = `Waiting for you, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left`; };
    count();
    const clock = setInterval(() => (mine === turn ? count() : clearInterval(clock)), 1000);
    const look = async () => {
      if (mine !== turn) return;
      const n = document.hidden ? null : await ask("check");
      if (mine !== turn) return;
      if (n?.linked) return done(n);
      if (n?.login) return first(n.error);
      if (Date.now() > until) return form(v, "Time ran out. Press Next to get two new ones.");
      if (n?.wait && n.wait.done !== v.wait.done) return steps(n);
      timer = setTimeout(look, 3000);
    };
    timer = setTimeout(look, 3000);
    document.onvisibilitychange = () => { if (!document.hidden && mine === turn) { clearTimeout(timer); look(); } };
  }
  function done(v) {
    try { localStorage.setItem("c3-linked", v.linked); } catch { /* fine without */ }
    draw(h("div", { cls: "big", "aria-hidden": "true" }, "✅"), h("div", { cls: "mid" }, h("h2", null, "You're linked"), h("p", null, `${v.name} on Discord is ${v.linked} in game.`)), h("a", { cls: "btn", href: "/#vip-kits" }, "See the kits"), h("p", { cls: "small" }, "Wrong gamertag? Ask staff in our Discord to unlink you."), out());
  }
  function show(v, typed) {
    if (typed) form.typed = typed;
    if (v.login) { token = ""; keep.set("c3-login", null); return first(v.error); }
    if (!v.name) return draw(wrong(v.error || "That didn't work."), h("button", { type: "button", onclick: begin }, "Try again"));
    if (v.linked) return done(v);
    if (v.wait) return steps(v);
    if (v.sure) return sure(v);
    form(v, v.error);
  }
  async function begin() {
    draw(h("p", { cls: "mid" }, "Checking…"));
    const mine = turn, v = await ask("me");
    if (mine === turn) show(v);
  }

  const back = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, "", "/link"); // so the login isn't left in the address bar
  if (back.get("access_token")) {
    const right = keep.get("c3-state");
    keep.set("c3-state", null);
    if (!right || back.get("state") !== right) return first("That login didn't start on this page. Press the button to try again.");
    token = back.get("access_token");
    keep.set("c3-login", token);
    return void begin();
  }
  if (back.get("error")) return first("You didn't finish logging in. Press the button to try again.");
  token = keep.get("c3-login") ?? "";
  token ? begin() : first();
})();
