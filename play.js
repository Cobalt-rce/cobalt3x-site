// The player portal, /portal. Boards, bounties and gestures come from /api/play. A player's own page comes from /api/me, after /link in Discord.
"use strict";
(() => {
  const page = document.getElementById("page"), INVITE = "https://discord.gg/cobalt3x", $all = (s) => document.querySelectorAll(s);
  const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode: works until the tab closes */ } } };
  let login = "", mine = null, why = "", play = null, kits = null, late = 0, board = "kills", find = "", shown = "";
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) k === "cls" ? (e.className = v) : k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }
  const ICONS = {
    home: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6", shop: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0A2.7 2.7 0 0020 9M9 20v-6h6v6",
    pick: "M4 20L14 10M7 5c5-2 10 0 13 3 0 0-3-1-5-1M20 8c2 4 1 8-1 11 0-3-1-6-3-8M11 6l7 7", pad: "M7 7h10a5 5 0 015 5v3a3 3 0 01-5.600 1.500L15 14H9l-1.400 2.500A3 3 0 012 15v-3a5 5 0 015-5zM7 10v3M5.500 11.500h3M16 10.500h.01M18.500 12h.01", shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5", moon: "M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z",
    gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C7 7 7 2.500 9.500 3S12 7 12 7s0-4.500 2.500-4S17 7 12 7", cup: "M7 4h10v6a5 5 0 01-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 15v4M8 20h8",
    you: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7", aim: "M12 20a8 8 0 100-16 8 8 0 000 16zM12 1v6M12 17v6M1 12h6M17 12h6", book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14",
    hand: "M8 12V5a1.700 1.700 0 013.400 0v6M11.400 11V4a1.700 1.700 0 013.400 0v7M14.800 11V6a1.700 1.700 0 013.400 0v9c0 4-2.500 6-6 6-4 0-5-2-8-7-.8-1.500 1-2.800 2.300-1.500L8 14", day: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 3", star: "M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300 7.600 14 3 9.600l6.300-.8z", ride: "M3 16v-3l3-5h9l4 5h2v3h-2M8 16h7M5.500 19a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM17.500 19a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  };
  function icon(name) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", ICONS[name]); s.append(p); return s; }
  const num = (n) => Number(n || 0).toLocaleString("en-GB"), now = () => Date.now() + late;
  const long = (ms) => { const m = Math.max(1, Math.ceil(ms / 60_000)), d = Math.floor(m / 1440), hr = Math.floor((m % 1440) / 60); return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m % 60}m` : `${m}m`; };
  const every = (m) => (m >= 1440 && m % 1440 === 0 ? (m === 1440 ? "24 hours" : `${m / 1440} days`) : m >= 60 && m % 60 === 0 ? (m === 60 ? "hour" : `${m / 60} hours`) : `${m} minutes`);
  const hours = (m) => (m < 60 ? `${Math.round(m)}m` : `${num(Math.floor(m / 60))}h`);
  const money = () => play?.portal?.currency || mine?.currency || "Cobalt Scrap", P = () => play?.portal ?? {}, open = () => Boolean(play?.portal && !play.portal.soon);
  const ext = (href, cls, ...kids) => h("a", { href, cls, target: "_blank", rel: "noopener" }, ...kids);

  // Next Thursday 6pm in the UK, whatever the time zone or clocks
  function wipe() {
    const uk = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t).map((x) => [x.type, x.value])); return p; };
    const t = new Date(now()); t.setUTCMinutes(0, 0, 0);
    for (let i = 1; i <= 8 * 24; i += 1) { const at = t.getTime() + i * 3_600_000, p = uk(at); if (p.weekday === "Thu" && p.hour === "18") return at; }
    return 0;
  }

  // ---------- Pieces ----------
  // The 3D map at the top of the home page. Kept between redraws, so it doesn't start again every minute
  let isle = null;
  // A still picture of the same map. It shows straight away, and stays if a device can't do 3D
  const poster = () => { const m = play?.map; return m && h("picture", null, h("source", { media: "(max-width: 899px)", srcset: `/map-${m.seed}-${m.size}-tall.webp` }), h("img", { cls: "still", src: `/map-${m.seed}-${m.size}.webp`, alt: "", onerror: (e) => e.target.remove() })); };
  const names = h("div", { cls: "pins" }), spot = h("div", { cls: "spot", role: "status" });
  // The grid square a place is in, the same way the map in game counts them
  const square = (u, v) => { const n = Math.floor(play.map.size / 146.3), x = Math.floor(u * n), y = Math.floor(v * n); return x < 0 || y < 0 || x >= n || y >= n ? "Out at sea" : `Grid ${x > 25 ? String.fromCharCode(64 + Math.floor(x / 26)) : ""}${String.fromCharCode(65 + x % 26)}${y}`; };
  const place = (p) => { spot.closest(".top")?.classList.toggle("near", Boolean(p)); spot.replaceChildren(...(p ? [h("b", null, p[0]), h("span", null, `${square(p[2], p[3])}${/outpost|bandit|fishing|ranch/.test(p[1]) ? ". Safe zone" : ""}`), h("button", { type: "button", onclick: () => Island.show.back() }, "Back to the whole map")] : [])); };
  // The last few kills and big moments, in the corner of the map
  const feed = h("ol", { cls: "feed", "aria-label": "Latest in the server" });
  const BIG = { heli: "Heli taken down", bradley: "Bradley destroyed", smallHack: "Small oil being taken", small: "Small oil taken", largeHack: "Large oil being taken", large: "Large oil taken" };
  const ago = (at) => { const m = Math.floor((now() - at) / 60_000); return m < 1 ? "now" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`; };
  function going(v) {
    window.Island?.live?.(v ?? {});
    const all = [...(v?.fights ?? []).map(([a, b, kd, , at]) => [at, h("span", null, h("b", null, a), " killed ", h("em", null, b)), h("i", null, `${Number(kd).toFixed(2)} K/D`)]), ...(v?.news ?? []).filter(([k]) => BIG[k]).map(([k, at]) => [at, h("span", { cls: "big" }, BIG[k])])].filter(([at]) => now() - at < 3 * 3_600_000).sort((a, b) => b[0] - a[0]).slice(0, 5);
    feed.replaceChildren(...all.map(([at, ...bits]) => h("li", null, bits, h("time", null, ago(at)))));
  }
  async function pulse() {
    if (document.hidden || !feed.isConnected) return;
    const v = await fetch("/api/live", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (v) { late = v.at - Date.now(); going(v.live); }
  }
  function island() {
    if (isle) return isle;
    const canvas = h("canvas", { cls: "isle", role: "img", "aria-label": "This wipe's map in 3D. Drag to spin it." });
    isle = canvas;
    const go = () => { const id = play?.map?.id; if (!id || !canvas.isConnected || canvas.dataset.id === id || !window.Island) return; canvas.dataset.id = id; const q = encodeURIComponent(id); Island.show(canvas, { height: `/api/map?p=height&m=${q}`, colour: `/api/map?p=colour&m=${q}`, extra: fetch(`/map-${play.map.seed}-${play.map.size}.json`).then((r) => (r.ok ? r.json() : null)), pins: { box: canvas.nextSibling, avoid: () => canvas.closest(".top")?.querySelectorAll(".top:not(.near) .say,.dock,.spot,.feed"), chosen: place, now }, lost: () => canvas.closest(".top")?.classList.add("flat") }).then((ok) => ok || Promise.reject()).catch((err) => { console.warn("3D map:", err?.message ?? "not supported here"); canvas.closest(".top")?.classList.add("flat"); }); };
    canvas.go = go; return canvas;
  }
  const hero = (pic, title, ...text) => h("div", { cls: `hero ${pic}` }, pic && h("img", { src: `/play-${pic}.webp`, alt: "", decoding: "async" }), h("div", null, h("h1", null, title), ...text));
  const row = (ic, title, sub, right, cls) => h("li", null, ic && h("span", { cls: "ic" }, icon(ic)), h("div", { cls: "t" }, h("b", null, title), sub && h("span", null, sub)), right && h("em", { cls: cls || "" }, right));
  const none = (text) => h("p", { cls: "none" }, text);
  const soon = "This opens when our new bot goes live. Join our Discord to hear when.";
  const waiting = () => none(play ? (play.portal ? soon : "The numbers aren't loading right now. Try again in a minute.") : "Loading…");
  const face = (v) => (v.avatar ? h("img", { src: v.avatar, alt: "", width: 64, height: 64 }) : h("span", { cls: "face", "aria-hidden": "true" }, v.tag[0]));
  const status = () => { const s = play?.status, on = s && now() - s.ts < 300_000; return h("p", { cls: `live${on ? " on" : ""}` }, h("i"), on ? `${s.players} of ${s.max} online${s.queue ? `, ${s.queue} in the queue` : ""}` : "Search “Cobalt 3x” in game to join"); };
  function clock(short) {
    const box = h("div", { cls: "clock", role: "timer", "aria-label": "Time until the next wipe" }), at = wipe();
    const tick = () => { const s = Math.max(0, Math.floor((at - now()) / 1000)), v = [["days", Math.floor(s / 86400)], ["hours", Math.floor(s / 3600) % 24], ["mins", Math.floor(s / 60) % 60], ["secs", s % 60]]; if (!box.firstChild) box.append(...v.map(([n]) => h("div", null, h("b"), h("span", null, short ? n[0] : n)))); v.forEach(([, x], i) => { box.children[i].firstChild.textContent = String(x).padStart(2, "0"); }); };
    tick(); const id = setInterval(() => (box.isConnected ? tick() : clearInterval(id)), 1000);
    return box;
  }
  const BOARDS = { kills: ["Kills", (r) => num(r[1]), (r) => `${(r[1] / Math.max(1, r[2])).toFixed(2)} K/D`], hours: ["Hours", (r) => hours(r[1]), null], scrap: ["Scrap", (r) => num(r[1]), null], clans: ["Clans", (r) => num(r[1]), (r) => `${r[2]} ${r[2] === 1 ? "person" : "people"}`] };
  const board1 = (k) => (k === "clans" ? P().clans : P().boards?.[k]) ?? [];
  const bar = (n, best) => h("i", { cls: "bar2", style: `--w:${Math.max(2, Math.round(n / Math.max(1, best) * 100))}%` });
  function topThree(which) {
    const [one, ...rest] = board1(which).slice(0, 3), [, big, sub] = BOARDS[which];
    return [h("div", { cls: "first" }, h("i", null, "1"), h("div", null, h("b", null, one[0]), sub && h("span", null, sub(one))), h("em", null, big(one)), bar(1, 1)),
      rest.length ? h("ul", { cls: "rows race" }, rest.map((r, i) => h("li", { cls: `r${i + 2}` }, h("span", { cls: "n" }, String(i + 2)), h("div", { cls: "t" }, h("b", null, r[0]), sub && h("span", null, sub(r))), h("em", { cls: "big" }, big(r)), bar(r[1], one[1])))) : null];
  }
  const kitRow = (k) => {
    const ready = k.own && !k.locked && k.ready <= now();
    return row("hand", k.name, k.own ? `Gesture: ${k.gesture}` : "You don't have this one", k.own ? (k.locked ? (k.opens ? `Opens in ${long(k.opens - now())}` : "Locked") : ready ? "Ready" : long(k.ready - now())) : null, ready ? "go" : "");
  };
  const when = (at) => [at <= now() ? "Ready" : long(at - now()), at <= now() ? "go" : ""];

  // ---------- Pages ----------
  const card = () => h("a", { href: "#me", cls: "me", style: "color:inherit;text-decoration:none" }, h("div", { cls: "who" }, face(mine), h("div", null, h("h2", null, mine.tag), h("p", { cls: `live${mine.online ? " on" : ""}` }, h("i"), mine.online ? "In game now" : "Not in game"))), nums());
  const nums = () => h("div", { cls: "nums" }, h("div", { cls: "gold" }, h("b", null, num(mine.wallet + mine.bank)), h("span", null, mine.currency)), [[num(mine.kills), "kills"], [(mine.kills / Math.max(1, mine.deaths)).toFixed(2), "K/D"], [hours(mine.minutes), "played"]].map(([a, b]) => h("div", null, h("b", null, a), h("span", null, b))));
  const PAGES = {
    home: () => {
      const s = play?.status, on = s && now() - s.ts < 300_000, pay = P().pay, free = (P().kits ?? []).find((k) => k.free), wanted = P().bounties ?? [];
      return [h("div", { cls: `top${spot.firstChild ? " near" : ""}` }, poster(), island(), names, h("div", { cls: "say" }, h("h1", null, "Cobalt ", h("i", null, "3x")), h("p", null, "Tap a place on this week's map")), feed, h("div", { cls: "low" }, spot,
        h("div", { cls: "dock" }, on && h("div", null, h("b", null, num(s.players), h("small", null, ` of ${num(s.max)}`)), h("span", null, "in the server")), h("div", null, clock(true), h("span", null, "until wipe")), h("p", null, ext(INVITE, "btn", "Join"), h("a", { cls: "btn soft", href: "#shop" }, "Kits"))))),
      mine && h("div", { cls: "wrap big slim" }, h("section", null, card())),
      h("div", { cls: "night" }, h("div", null, h("h2", null, "Base protection"), h("p", null, "Do two gestures at your base and it's looked after. The colour of the zone tells you what's going on.")), h("img", { src: "/play-night.webp", alt: "A base at night inside a red zone", loading: "lazy", width: 1920, height: 880 }),
        h("ol", { cls: "zone3" }, [["g", "Green", "Someone's on. The base can be raided."], ["b", "Blue", "You all just logged off. It locks in 5 minutes."], ["r", "Red", "Locked. Nobody can damage it."]].map(([c, a, b]) => h("li", { cls: c }, h("b", null, a), h("span", null, b))))),
      h("div", { cls: "wrap big" },
        open() && h("div", { cls: "two" }, h("section", null, h("h2", null, "Wanted"), h("p", null, P().bounty ? `${P().bounty.streak} kills without dying puts you on this list.` : "Kill streaks put you on this list."), wanted.length ? h("ul", { cls: "rows" }, wanted.slice(0, 5).map(([n, r]) => row("aim", n, "Kill them to claim it", num(r), "gold"))) : none("Nobody's wanted right now.")),
          h("section", null, h("h2", null, "Most kills"), h("p", null, h("a", { href: "#boards" }, "See all the leaderboards")), P().boards?.kills?.length ? topThree("kills") : none("Nobody's on the board yet."))),
        h("section", null, h("h2", null, "Free every day"), !open() ? waiting() : h("ul", { cls: "rows" }, row("gift", "Daily reward", ["Type ", h("code", null, "/daily"), " in our Discord"], num(pay?.daily), "gold"), row("aim", "Every kill", null, num(pay?.kill), "gold"), row("day", `Every ${pay?.playtime} minutes you play`, null, num(pay?.minutes), "gold"), free && row("hand", free.name, `Gesture: ${free.gesture}`, `Every ${every(free.minutes)}`)))),
      h("section", { cls: "rail" }, h("h2", null, "Kits"), h("p", null, "Buy one, then claim it in game with a gesture."), h("div", null, (kits ?? []).map((k) => ext(k.link, `tile${k.name === "Bradley Kit" ? " low1" : ""}`, h("i", null, k.img && h("img", { src: k.img, alt: "", loading: "lazy" })), h("b", null, k.name), h("span", null, `£${Number(k.price).toFixed(2)}${k.per ? ` / ${k.per}` : ""}, claim ${k.every}`)))))].filter(Boolean);
    },

    boards: () => {
      const list = board1(board), [, big, sub] = BOARDS[board], me = mine?.tag?.toLowerCase(), rank = mine?.rank?.[board];
      const line = (r, i) => h("li", { cls: r[0].toLowerCase() === me ? "mine" : "" }, h("span", { cls: "n" }, String(i + 1)), h("div", { cls: "t" }, h("b", null, r[0]), sub && h("span", null, sub(r))), h("em", { cls: "big" }, big(r)), bar(r[1], list[0]?.[1]));
      return [hero("bounty", "Leaderboards"), h("div", { cls: "wrap" }, h("section", null, h("div", { cls: "pick", role: "group", "aria-label": "Which leaderboard" }, Object.entries(BOARDS).map(([k, [n]]) => h("button", { type: "button", "aria-pressed": String(k === board), onclick: () => { board = k; draw(true); } }, n))),
        !open() ? waiting() : !list.length ? none(board === "clans" ? "No clan's got a kill this wipe yet." : "Nobody's on this board yet.") : [topThree(board), h("ul", { cls: "rows race" }, list.slice(3).map((r, i) => line(r, i + 3)), rank > list.length && line([mine.tag, ...({ kills: [mine.kills, mine.deaths], hours: [mine.minutes], scrap: [mine.wallet + mine.bank] })[board]], rank - 1))]))];
    },

    bounties: () => { const b = P().bounty; return [hero("bounty", "Bounties", h("p", null, b ? `Get ${b.streak} kills without dying and there's a price on your head. Whoever kills you gets paid.` : "Kill streaks put a price on your head.")), h("div", { cls: "wrap" }, h("section", null, h("h2", null, "Wanted now"),
      !open() ? waiting() : P().bounties?.length ? h("ul", { cls: "rows" }, P().bounties.map(([n, r]) => row("aim", n, "Kill them to claim it", num(r), "gold"))) : none("Nobody's wanted right now.")), b && h("section", null, h("h2", null, "How it pays"), h("ul", { cls: "rows" }, row("star", "Claim a bounty", "Paid as soon as you get the kill", num(b.reward), "gold"), row("aim", "Every kill", "No streak needed", num(P().pay?.kill), "gold"))))]; },

    rewards: () => { const p = P().pay, n = P().nuke, x = P().extras; return [hero("shop", "Free rewards", h("p", null, `Everything here is free. It's paid in ${money()} you spend in our Discord shop.`)), h("div", { cls: "wrap" },
      n && n.expires > now() && h("section", null, h("h2", null, "Nuke dropped"), h("p", null, `Claim ${num(n.reward)} ${money()} in our Discord before it runs out in ${long(n.expires - now())}.`), ext(INVITE, "btn", "Claim in Discord")),
      h("div", { cls: "two" }, h("section", null, h("h2", null, "Every day"), !open() ? waiting() : h("ul", { cls: "rows" }, row("gift", "Daily reward", ["Type ", h("code", null, "/daily"), ` for ${num(p?.daily)}`], ...(mine?.daily !== undefined ? when(mine.daily) : [num(p?.daily), "gold"])))),
        h("section", null, h("h2", null, "Just by playing"), !open() ? waiting() : h("ul", { cls: "rows" }, row("aim", "Every kill", null, num(p?.kill), "gold"), row("day", `Every ${p?.playtime} minutes`, "While you're on the server", num(p?.minutes), "gold"), row("star", "Every bounty", null, num(P().bounty?.reward), "gold")))),
      x && h("section", null, h("h2", null, "More to win"), h("ul", { cls: "rows" }, x.happy > now() && row("star", "Happy hour is on", "Kills and playing time pay double", long(x.happy - now()), "go"),
        row("you", "Bring a mate", `Play together for ${x.minutes} minutes over 2 days. You both get paid, and you get a free spin`, num(x.invite), "gold"), row("cup", "Weekly winners", "Most kills and most hours. Each win also gets a Tier 2 spin", num(x.week), "gold"), row("day", "Daily streak", "Your daily's worth more every day in a row. Day 7 gives you a free spin"), row("aim", "Wipe pass", `${x.pass} challenges every wipe that pay by themselves`)), h("p", { style: "margin-top:18px" }, "Press the buttons in the rewards channel in our Discord.")),
      h("section", null, h("h2", null, "Free kits"), !open() ? waiting() : P().kits?.some((k) => k.free) ? h("ul", { cls: "rows" }, P().kits.filter((k) => k.free).map((k) => row("hand", k.name, `Gesture: ${k.gesture}`, k.locked ? "Locked" : `Every ${every(k.minutes)}`))) : none("No free kits right now.")))]; },

    shop: () => {
      const list = P().shop ?? [], q = find.trim().toLowerCase(), hits = list.filter((s) => !q || s[0].toLowerCase().includes(q)), box = h("div");
      const fill = (rows) => { const cats = new Map(); for (const s of rows) cats.set(s[3], [...(cats.get(s[3]) ?? []), s]); box.replaceChildren(...(rows.length ? [...cats].flatMap(([c, l]) => [h("h3", { cls: "cat" }, c), h("ul", { cls: "rows" }, l.map((s) => h("li", null, h("div", { cls: "t" }, h("b", null, s[0]), s[2] > 1 && h("span", null, `${num(s[2])} at a time`)), h("em", { cls: "gold" }, num(s[1])))))]) : [none("Nothing with that name.")])); };
      fill(hits);
      return [hero("shop", "Shop", h("p", null, "Buy kits in our store, or spend the scrap you've earned.")), h("div", { cls: "wrap" },
        ...[["Subscriptions", "Keep claiming while you're subscribed. They renew by themselves until you cancel.", "per"], ["Kits", "One payment. Claim it again and again with a gesture in game.", false], ["One-time claims", "Pay once, claim it once. Get in the server and do “Here Take This”, and it lands in your inventory.", true]].map((g) => [g[0], g[1], (k) => (g[2] === "per" ? Boolean(k.per) : !k.per && Boolean(k.once) === g[2])]).filter(([, , fits]) => (kits ?? []).some(fits)).map(([title, text, fits]) => h("section", null, h("h2", null, title), h("p", null, text), h("div", { cls: "kits" }, kits.filter(fits).map((k) => h("article", { cls: "kit" }, k.img ? h("img", { src: k.img, alt: "", loading: "lazy", width: 1080, height: 1266 }) : h("span"), h("div", null, h("h3", null, k.name), h("p", null, `${k.text} Claim it ${k.every}.`)), ext(k.link, "btn", `${k.per ? "Subscribe" : "Get it"} for £${Number(k.price).toFixed(2)}${k.per ? ` / ${k.per}` : ""}`)))))),
        h("section", null, h("h2", null, "Scrap shop"), h("p", null, `Costs ${money()}. Type `, h("code", null, "/shop"), " in our Discord to buy."), !list.length ? waiting() : [h("input", { cls: "find", type: "search", value: find, placeholder: "Search the scrap shop", "aria-label": "Search the scrap shop", oninput: (e) => { find = e.target.value; const s = find.trim().toLowerCase(); fill(list.filter((x) => !s || x[0].toLowerCase().includes(s))); } }), box]))];
    },

    guide: () => [hero("home", "How to play", h("p", null, "3x gather, teams of up to 5, and a fresh wipe every Thursday at 6pm UK time.")), h("div", { cls: "wrap" },
      h("section", null, h("h2", null, "Start here"), h("ol", { cls: "steps" }, [["Join the server", "Search “Cobalt 3x” in the community servers list."], ["Link your account", ["Type ", h("code", null, "/link"), " in our Discord with your gamertag, then do the two quick chats it gives you in game."]], ["Use quick chat for everything", "Kits, vehicles and base protection all work with gestures. No typing."]].map(([a, b]) => h("li", null, h("b", null, a), h("span", null, b)))), h("p", { style: "margin-top:24px" }, ext(INVITE, "btn", "Open our Discord"))),
      h("section", { cls: "zones" }, h("h2", null, "Base protection"), h("p", null, "Stand at your base. Team leader does ", h("b", null, "Can I Build Around Here?"), " then ", h("b", null, "Yes"), ". Use ", h("b", null, "Goodbye"), " instead of Yes to remove it."), h("ul", { cls: "rows" }, [["#4be39f", "Green", "Someone in your team is online. You can be raided."], ["#5a94ff", "Blue", "You all just logged off. 5 minutes until it's protected, and you can still be raided."], ["#ff6b66", "Red", "Protected. Nobody can damage your base."]].map(([c, a, b]) => h("li", null, h("em", { style: `background:${c}` }), h("div", { cls: "t" }, h("b", null, a), h("span", null, b)))))),
      h("div", { cls: "two" }, h("section", null, h("h2", null, "Kit gestures"), !open() ? waiting() : h("ul", { cls: "rows" }, (P().kits ?? []).map((k) => row("hand", k.gesture, k.name, `Every ${every(k.minutes)}`)))),
        h("section", null, h("h2", null, "Vehicles"), h("p", null, "Do ", h("b", null, "Let's Go"), " first, then the gesture."), !open() ? waiting() : h("ul", { cls: "rows" }, (P().vehicles ?? []).map((v) => row("ride", v.name, `Gesture: ${v.gesture}`, `Every ${every(v.minutes)}`))))))],

    me: () => {
      if (!login) return [hero("home", "Link your account", h("p", null, "Do it once, then your scrap, stats and kits are always here.")), h("div", { cls: "wrap" }, h("section", null, why && h("p", { cls: "err", role: "alert", style: "margin-bottom:24px" }, why), h("ol", { cls: "steps" }, [["Join our Discord", ["Type ", h("code", null, "/link"), " with your gamertag."]], ["Hop in game", "Do the two quick chats the bot gives you."], ["Press Open my page", "It's in the message the bot sends you. You'll stay logged in on this device."]].map(([a, b]) => h("li", null, h("b", null, a), h("span", null, b)))), h("p", { style: "margin-top:26px" }, ext(INVITE, "btn", "Open our Discord")), h("p", { style: "margin-top:18px;color:var(--mu)" }, "Already linked? Type /link with your gamertag again for a new link.")))];
      if (!mine) return [h("div", { cls: "wrap" }, h("section", null, why ? [h("p", { cls: "err", role: "alert" }, why), h("p", { style: "margin-top:16px" }, h("button", { type: "button", cls: "btn", onclick: () => { why = ""; draw(true); load(); } }, "Try again"))] : none("Loading your page…")))];
      const r = mine.rank ?? {}, order = (k) => (!k.own ? 3 : k.locked ? 2 : k.ready > now() ? 1 : 0);
      return [h("div", { cls: "wrap" }, h("section", { cls: "me" }, h("div", { cls: "who" }, face(mine), h("div", null, h("h1", null, mine.tag), h("p", { cls: `live${mine.online ? " on" : ""}` }, h("i"), mine.online ? "In game now" : "Not in game"))), nums()),
        mine.waiting ? h("p", { cls: "note" }, `You've got ${mine.waiting === 1 ? "something" : `${mine.waiting} things`} waiting from the store. Join the server and type /claim in Discord.`) : null,
        mine.bounty ? h("p", { cls: "note" }, `You're wanted. There's ${num(mine.bounty)} ${mine.currency} on your head.`) : null,
        h("div", { cls: "two" }, h("section", null, h("h2", null, "Your numbers"), h("ul", { cls: "rows" }, row("cup", "Kills rank", null, r.kills ? `#${num(r.kills)}` : "Not yet", "big"), row("day", "Hours rank", null, r.hours ? `#${num(r.hours)}` : "Not yet", "big"), row("aim", "Deaths", null, num(mine.deaths), "big"), row("star", "Kill streak", "Right now", num(mine.streak), "big"), mine.clan && row("you", "Clan", null, mine.clan), row("shop", "In the bank", null, num(mine.bank), "gold"))),
          h("section", null, h("h2", null, "Ready for you"), h("ul", { cls: "rows" }, mine.daily !== undefined && row("gift", mine.nextDaily ? `Daily reward: ${num(mine.nextDaily)}` : "Daily reward", mine.dayStreak ? `/daily in Discord. ${mine.dayStreak} in a row` : "/daily in Discord", ...when(mine.daily)), mine.spin !== undefined && row("star", "Daily spin", "/spin in Discord", ...when(mine.spin)), (mine.kits ?? []).filter((k) => k.own).sort((a, b) => order(a) - order(b)).map(kitRow)))),
        mine.pass && h("section", null, h("h2", null, `Wipe pass: level ${mine.pass.filter((c) => c[4]).length} of ${mine.pass.length}`), h("p", null, `It pays by itself while you play, and starts again every wipe.`), h("ul", { cls: "rows" }, mine.pass.map(([name, at, of, pay, done]) => row(done ? "star" : "aim", name, done ? "Done" : `${num(at)} of ${num(of)}`, done ? "Paid" : num(pay), done ? "go" : "gold")))),
        h("p", null, h("button", { type: "button", cls: "plain", onclick: async () => { const t = login; forget(); draw(true); await ask("out", t); } }, "Log out on this device")))];
    },
  };
  const NAV = [["home", "Home", "home"], ["shop", "Shop", "shop"], ["rewards", "Rewards", "gift"], ["boards", "Ranks", "cup"], ["me", "You", "you"]], WIDE = [["home", "Home"], ["shop", "Shop"], ["rewards", "Rewards"], ["boards", "Leaderboards"], ["bounties", "Bounties"], ["guide", "How to play"], ["me", "Your account"]];
  document.getElementById("tabs").append(...NAV.map(([to, n, ic]) => h("a", { href: `#${to}` }, icon(ic), n)));
  document.getElementById("top").append(...WIDE.map(([to, n]) => h("a", { href: `#${to}` }, n)));
  const foot = () => h("footer", null, h("nav", { "aria-label": "More" }, WIDE.slice(1).map(([to, n]) => h("a", { href: `#${to}` }, n)), h("a", { href: "/" }, "Store home"), h("a", { href: "/support" }, "Support")), h("p", null, "Cobalt 3x is a community server. It isn't run by or connected to Facepunch, Double Eleven, Sony or Microsoft."));
  function draw(same) {
    const at = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : "home";
    const typing = document.activeElement?.classList?.contains("find");
    if (same && typing) return; // don't rebuild the page under someone's search
    if (at !== "home") { isle = null; spot.replaceChildren(); names.replaceChildren(); } // the 3D map stops when you leave the page
    const y = scrollY, along = same && page.querySelector(".rail>div")?.scrollLeft, focus = same && document.activeElement?.closest?.(".pick") ? board : null;
    page.replaceChildren(...PAGES[at]().flat().filter(Boolean), foot());
    for (const a of $all("#tabs a,#top a")) a.getAttribute("href") === `#${at}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    document.title = `${WIDE.find(([k]) => k === at)[1]} | Cobalt 3x`;
    if (at !== shown) { scrollTo(0, 0); if (shown) page.focus({ preventScroll: true }); } else scrollTo(0, y);
    isle?.go?.();
    if (along) page.querySelector(".rail>div")?.scrollTo(along, 0);
    if (focus) [...page.querySelectorAll(".pick button")].find((b) => b.getAttribute("aria-pressed") === "true")?.focus({ preventScroll: true });
    shown = at;
  }

  // ---------- Getting things ----------
  async function ask(op, token) { try { return await (await fetch("/api/me", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, token }), cache: "no-store" })).json(); } catch { return { error: "Couldn't reach the website. Check your internet and try again." }; } }
  function forget() { login = ""; mine = null; why = ""; keep.set("c3-me", null); keep.set("c3-tag", null); }
  function took(v) {
    if (v?.out) { forget(); why = v.error || ""; } else if (v?.tag) { mine = v; why = ""; keep.set("c3-tag", v.tag); if (v.at) late = v.at - Date.now(); } else if (!mine) why = v?.error || "That didn't work. Try again in a minute.";
  }
  async function load() {
    const mark = login, [a, b] = await Promise.all([fetch("/api/play", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null), login ? ask("me", login) : null]);
    if (a) { play = a; late = a.at - Date.now(); going(a.live); } else play ??= {};
    if (login && login === mark && b) took(b);
    draw(true);
  }
  async function begin() {
    const token = location.hash.slice(1);
    login = keep.get("c3-me") ?? "";
    if (/^[\w-]{43}$/.test(token)) {
      history.replaceState(null, "", "#me"); // so the link isn't left in the address bar
      draw();
      const v = await ask("open", token);
      if (v.login) { login = v.login; keep.set("c3-me", login); took(v); } else if (!login) why = v.error || "";
    }
    draw(); load();
  }
  addEventListener("hashchange", () => (/^#[\w-]{43}$/.test(location.hash) ? begin() : draw()));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60_000);
  setInterval(pulse, 15_000);
  fetch("/play-kits.json").then((r) => r.json()).then((k) => { kits = k; if (shown === "shop") draw(true); }).catch(() => {});
  begin();
})();
