// The games on a TikTok live. The Cobalt bot decides everything; this only draws it. Add #try=wheel or #try=crates to see one on its own
(() => {
  const $ = (id) => document.getElementById(id), h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const hash = location.hash.slice(1), demo = hash.startsWith("try=") ? hash.slice(4) : "", KEY = /^[\w-]{24}$/.test(hash) ? hash : "";
  const AT = ["37.4%", "66.1%"], SPIN = 7800, BLUES = ["#1747d1", "#0b2472", "#2f7bff", "#123a9f"];
  const font = Promise.all([document.fonts.load("italic 800 40px BC"), document.fonts.load("600 20px B")]).catch(() => {});
  const num = (n) => Number(n || 0).toLocaleString("en-GB");
  let late = 0, now = () => Date.now() + late, state = null, drawn = "", turnId = "", angle = 0, names = [], frame = 0;

  // ---------- Lightning in the background ----------
  const sky = $("sky"), sx = sky.getContext("2d");
  function bolt(x, y, a, n, w) {
    const pts = [[x, y]];
    for (let i = 0; i < n; i += 1) { const t = a + (Math.random() - 0.5) * 1.5, l = 18 + Math.random() * 40; x += Math.cos(t) * l; y += Math.sin(t) * l; pts.push([x, y]); if (w > 1.4 && Math.random() < 0.25) bolt(x, y, a + (Math.random() < 0.5 ? -0.8 : 0.8), 6, w * 0.5); }
    for (const [width, colour, blur] of [[w * 3, "#2f7bff55", 22], [w, "#a9cdff", 8]]) { sx.beginPath(); pts.forEach((p, i) => (i ? sx.lineTo(...p) : sx.moveTo(...p))); sx.lineWidth = width; sx.strokeStyle = colour; sx.shadowColor = "#2f7bff"; sx.shadowBlur = blur; sx.stroke(); }
  }
  const storm = (n) => { sx.clearRect(0, 0, 900, 880); for (let i = 0; i < n; i += 1) bolt(Math.random() * 900, -10, 1.57 + (Math.random() - 0.5), 20, 2.4); };
  storm(3); setInterval(() => { if (state?.mode && state.mode !== "off") { storm(1 + Math.floor(Math.random() * 3)); sky.animate([{ opacity: 0.9 }, { opacity: 0.35 }, { opacity: 0.7 }, { opacity: 0.45 }], 500); } }, 4200);

  // ---------- The wheel ----------
  const S = 1160, C = S / 2, wheel = h("canvas"), x = wheel.getContext("2d"); wheel.id = "w"; wheel.width = wheel.height = S;
  let face = null;
  const ring = (c, r, w, stops) => { const g = c.createLinearGradient(0, C - r, 0, C + r); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); c.beginPath(); c.arc(C, C, r, 0, 7); c.lineWidth = w; c.strokeStyle = g; c.stroke(); };
  function paintFace() {
    face = h("canvas"); face.width = face.height = S;
    const c = face.getContext("2d"), n = names.length, step = (Math.PI * 2) / n, R = 500;
    c.translate(C, C);
    names.forEach((name, i) => {
      const a = i * step - step / 2;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, a, a + step); c.closePath();
      const g = c.createRadialGradient(0, 0, 90, 0, 0, R), base = BLUES[n % 2 && i === n - 1 ? 3 : i % (n % 4 ? 2 : 4)]; g.addColorStop(0, "#050d2b"); g.addColorStop(0.35, base); g.addColorStop(1, base); c.fillStyle = g; c.fill(); c.lineWidth = 5; c.strokeStyle = "#b9cdf0"; c.stroke();
      c.save(); c.rotate(i * step); c.textAlign = "right"; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.shadowColor = "#000c"; c.shadowBlur = 8; let size = 62;
      const words = name.toUpperCase().replace(/ (KIT|PACK)$/, "|$1").split("|");
      do { c.font = `italic 800 ${size}px BC`; size -= 2; } while (Math.max(...words.map((w) => c.measureText(w).width)) > 300 && size > 24);
      const tall = Math.min(size + 4, (step * 330) / words.length); words.forEach((w, j) => { if (j) { c.font = `italic 800 ${Math.round(size * 0.72)}px BC`; c.fillStyle = "#a9d0ff"; } c.fillText(w, R - 34, (j - (words.length - 1) / 2) * tall); });
      c.restore();
    });
  }
  function paint(t = 0) {
    if (!face) return;
    x.clearRect(0, 0, S, S);
    x.save(); x.translate(C, C); x.rotate(angle); x.drawImage(face, -C, -C); x.restore();
    x.save(); x.shadowColor = "#2f7bff"; x.shadowBlur = 40; ring(x, 522, 46, ["#f4f8ff", "#8693ab", "#e8eefb", "#56637d", "#dbe4f5"]); x.restore(); ring(x, 546, 5, ["#2f7bff", "#9cc4ff", "#2f7bff"]); ring(x, 499, 5, ["#0a1a44", "#2f7bff", "#0a1a44"]);
    for (let i = 0; i < 24; i += 1) { const a = (i / 24) * Math.PI * 2, lit = (i + Math.floor(t / 160)) % 3 === 0; x.beginPath(); x.arc(C + Math.cos(a) * 522, C + Math.sin(a) * 522, 9, 0, 7); x.fillStyle = lit ? "#fff" : "#2a5fe0"; x.shadowColor = "#8fc0ff"; x.shadowBlur = lit ? 24 : 0; x.fill(); } x.shadowBlur = 0;
    const g = x.createRadialGradient(C - 30, C - 40, 10, C, C, 112); g.addColorStop(0, "#fff"); g.addColorStop(0.5, "#9fb0cc"); g.addColorStop(1, "#46536e"); x.beginPath(); x.arc(C, C, 108, 0, 7); x.fillStyle = g; x.fill(); x.beginPath(); x.arc(C, C, 84, 0, 7); x.fillStyle = "#0b2472"; x.fill();
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "italic 800 78px BC"; x.fillText("3X", C - 4, C + 5);
    // the pointer, at the top
    x.save(); x.shadowColor = "#000"; x.shadowBlur = 18; x.beginPath(); x.moveTo(C - 48, 6); x.lineTo(C + 48, 6); x.lineTo(C, 118); x.closePath(); const p = x.createLinearGradient(0, 0, 0, 118); p.addColorStop(0, "#ffe9a6"); p.addColorStop(1, "#f0a91c"); x.fillStyle = p; x.fill(); x.lineWidth = 7; x.strokeStyle = "#fff"; x.stroke(); x.restore();
  }
  // Where the wheel has to stop so that this one's under the pointer. Same spot for the same spin, if the page is reloaded
  const stopAt = (i, id) => { const step = (Math.PI * 2) / names.length, off = ((parseInt(id.slice(0, 4), 16) || 0) / 65535 - 0.5) * step * 0.7; return -Math.PI / 2 - i * step + off; };
  function turnWheel(t) {
    const from = ((angle % 6.28319) + 6.28319) % 6.28319; let to = stopAt(t.win, t.id); while (to < from + 6.28319 * 6) to += 6.28319;
    const begin = t.at, go = () => { const k = Math.min(1, Math.max(0, (now() - begin) / SPIN)); angle = from + (to - from) * (1 - (1 - k) ** 4); if (k < 1 && state?.turn?.id === t.id) frame = requestAnimationFrame(go); };
    cancelAnimationFrame(frame); go();
  }
  setInterval(() => { if (state?.mode === "wheel") paint(performance.now()); }, 33);

  // ---------- The crates ----------
  const crates = h("div"); crates.id = "c";
  for (let i = 1; i <= 3; i += 1) { const k = h("div", "k"); k.style.setProperty("--x", AT[0]); k.style.setProperty("--y", AT[1]); for (const [cls, f] of [["x", "closed"], ["o", "open"]]) { const im = h("img", cls); im.src = `/show-crate-${f}.webp`; im.alt = ""; k.append(im); } k.append(h("b", "", i), h("p")); crates.append(k); }
  function showCrates(t) {
    const mine = t?.pick, since = t ? now() - t.at : 0, play = t?.phase === "play", done = t?.phase === "won" || (play && since > 2400), rest = t?.phase === "won" || (play && since > 3600);
    crates.classList.toggle("pick", !t || t.phase === "pick");
    [...crates.children].forEach((k, i) => { const me = i + 1 === mine; k.classList.toggle("shake", play && me && !done); k.classList.toggle("open", Boolean(mine) && (me ? done : rest)); k.classList.toggle("mine", Boolean(mine) && me); k.classList.toggle("no", Boolean(mine) && !me); if (t?.all?.[i]) k.lastChild.textContent = t.all[i]; });
  }

  // ---------- Words ----------
  const ago = (ms) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 60 ? `${m}m` : m < 2880 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };
  function put(el, ...parts) { el.replaceChildren(...parts.filter(Boolean)); }
  function words() {
    const s = state, t = s.turn, wheelOn = s.mode === "wheel", over = t && (t.phase === "won" || (t.phase === "play" && now() - t.at > (wheelOn ? SPIN + 200 : 2600)));
    const title = over ? "" : !t ? (wheelOn ? "Type your gamertag to spin" : "Type your gamertag & pick a crate") : t.phase === "pick" ? `${t.tag}, pick 1, 2 or 3` : wheelOn ? `${t.tag} is spinning` : `${t.tag} picked ${t.pick}`;
    const sub = over ? "" : !t ? `In chat, just like it looks in game. Free${s.every ? `, once every ${s.every}` : ""}` : t.phase === "pick" ? `Type the number in chat. ${Math.max(0, Math.ceil((t.until - now()) / 1000))}s` : "Good luck!";
    $("t").textContent = over ? "We have a winner" : title; $("s").textContent = over ? "It goes straight to them in game" : sub;
    $("bar").style.width = t?.phase === "pick" ? `${Math.max(0, Math.min(1, (t.until - now()) / Math.max(1, t.until - t.at))) * 100}%` : 0;
    const win = $("win"); win.classList.toggle("on", Boolean(over)); if (over && win.dataset.id !== t.id) { win.dataset.id = t.id; put(win, h("span", "", `${t.tag} won `), h("i", "", t.prize), h("small", "", "Not in the server? It's waiting for when you join.")); storm(6); }
    put($("n"), h("span", "", s.next?.length ? "" : "Queue's clear. You're next!"), h("span")); if (s.next?.length) put($("n"), (() => { const e = h("span"); e.append(h("em", "", "Up next: "), s.next.join(", ") + (s.more ? ` and ${s.more} more` : "")); return e; })());
    const v = s.server, e = h("span"); if (v) { e.append(h("i"), h("b", "", num(v.players)), `/${num(v.max)} online`, v.queue ? `, ${num(v.queue)} queued` : "", v.wiped ? `  •  Wiped ${ago(now() - v.wiped)} ago` : ""); } else e.append("Rust Console 3x");
    const f = h("span"); f.append(h("b", "", "Search “Cobalt 3x”"), "  •  discord.gg/cobalt3x"); put($("v"), e, f);
  }
  function show() {
    const s = state, on = Boolean(s && s.mode && s.mode !== "off"); $("b").classList.toggle("on", on); if (!on) return;
    if (drawn !== s.mode) { drawn = s.mode; const win = h("div"); win.id = "win"; $("m").replaceChildren(s.mode === "wheel" ? wheel : crates, win); turnId = ""; }
    if (s.mode === "wheel") { const list = s.names ?? []; if (list.join() !== names.join()) { names = list; paintFace(); } if (s.turn && s.turn.phase !== "pick" && turnId !== s.turn.id) { turnId = s.turn.id; if (s.turn.phase === "won" || now() - s.turn.at > SPIN) angle = stopAt(s.turn.win, s.turn.id); else turnWheel(s.turn); } } else showCrates(s.turn);
    words();
  }
  setInterval(show, 120);

  // ---------- Asking the bot what's going on ----------
  if (demo) {
    const list = ["Starter Base Pack", "Scrap Boost Pack", "Metal Upgrade Pack", "Bradley Kit", "Deep Sea Kit", "Satchel Pack", "Raid Base Pack", "Test Generator"], s = { mode: demo === "crates" ? "crates" : "wheel", wait: 24, names: list, next: ["L1nkzz__", "DAVIES8915"], more: 3, turn: null, server: { players: 47, max: 100, queue: 0, wiped: Date.now() - 1e8 } };
    font.finally(() => { state = s; const go = () => { const id = Math.random().toString(16).slice(2, 12).padEnd(10, "0"), all = [0, 1, 2].map(() => list[Math.floor(Math.random() * 8)]), pick = 1 + Math.floor(Math.random() * 3), win = Math.floor(Math.random() * 8), crate = s.mode === "crates", t = { id, tag: "ishnxz", win, pick, all, prize: crate ? all[pick - 1] : list[win] };
      if (crate) { s.turn = { id, tag: t.tag, phase: "pick", at: now(), until: now() + 6000 }; setTimeout(() => { s.turn = { ...t, phase: "play", at: now() }; }, 4000); } else s.turn = { ...t, phase: "play", at: now() };
      setTimeout(() => { s.turn = { ...t, phase: "won", at: now() }; }, crate ? 8500 : 9000); setTimeout(() => { s.turn = null; }, 16000); }; setTimeout(go, 3000); setInterval(go, 20000); });
    return;
  }
  if (!KEY) { document.body.append(h("div", "bad", "This link isn't complete. Copy it again from /cblt, TikTok games.")); return; }
  let bad = null;
  async function ask() {
    let wait = 3000;
    try {
      const r = await (await fetch(`/api/show?k=${KEY}`, { cache: "no-store" })).json(); late = r.at - Date.now();
      if (r.wrong) { if (!bad) document.body.append(bad = h("div", "bad", "Waiting for the bot. If this stays, copy the link again from /cblt.")); wait = 10000; }
      else { bad?.remove(); bad = null; state = r.ts && r.at - r.ts > 180000 ? { mode: "off" } : r.show; wait = state.mode === "off" ? 8000 : 1000; }
    } catch { /* tried again in a moment */ }
    setTimeout(ask, wait);
  }
  font.finally(ask);
})();
