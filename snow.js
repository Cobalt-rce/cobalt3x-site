/* Cobalt 3x festive snow. One small self-contained file, no libraries.
   Runs from 1 Dec to 6 Jan. Add ?snow=1 to any address to preview it at other times, ?snow=0 to switch it off.
   Look: a few tiny, slightly tilted specks drifting down slowly, plus a layer of settled snow on a few panels
   (panels with the "snowcap" class get it while snow is on). A snowflake button in the top bar turns it on and off. */
(function () {
  'use strict';
  var q = location.search, now = new Date(), mo = now.getMonth(), dy = now.getDate();
  if (/[?&]snow=0\b/.test(q)) return;
  if (!(mo === 11 || (mo === 0 && dy <= 6)) && !/[?&]snow=1\b/.test(q)) return;

  var KEY = 'c3snow', html = document.documentElement;
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  var pref = null;
  try { pref = localStorage.getItem(KEY); } catch (e) {}
  var on = pref ? pref === 'on' : !reduce;

  var cv = null, ctx = null, W = 0, H = 0, dpr = 1, flakes = [], raf = 0, last = 0, tm = 0, btn = null, rt = 0;

  function target() {
    return Math.round(Math.min(100, Math.max(24, (W * H) / 15000)));
  }
  function mk(init) {
    var z = Math.random();
    var r = z < 0.7 ? 0.7 + Math.random() * 0.5 : z < 0.95 ? 1.2 + Math.random() * 0.5 : 1.7 + Math.random() * 0.6;
    return {
      x: Math.random() * W, y: init ? Math.random() * H : -8 - Math.random() * 60, r: r,
      vy: 20 + r * 15 + Math.random() * 16, ax: 5 + Math.random() * 13, w: 0.35 + Math.random() * 0.8,
      p: Math.random() * 6.283, a: 0.5 + Math.random() * 0.4, t: (Math.random() - 0.5) * 0.9
    };
  }
  function size() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = target();
    while (flakes.length < n) flakes.push(mk(true));
    if (flakes.length > n) flakes.length = n;
    flakes.forEach(function (f) { if (f.x > W) f.x = Math.random() * W; });
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
    last = ts; tm += dt;
    var wind = Math.sin(tm * 0.13) * 7;
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.vy * dt; f.x += wind * dt;
      var arg = tm * f.w + f.p, vx = Math.cos(arg) * f.ax * f.w + wind;
      if (f.y > H + 8) { flakes[i] = f = mk(false); }
      if (f.x < -10) f.x += W + 20; else if (f.x > W + 10) f.x -= W + 20;
      ctx.fillStyle = 'rgba(226,233,247,' + f.a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(f.x + Math.sin(arg) * f.ax, f.y, f.r * 1.4, f.r * 0.85, Math.atan2(f.vy, vx) + f.t * 0.4, 0, 6.2832);
      ctx.fill();
    }
  }
  function start() {
    if (raf || document.hidden) return;
    last = 0; raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function show() {
    if (!cv) {
      cv = document.createElement('canvas');
      cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:35';
      ctx = cv.getContext('2d');
      document.body.appendChild(cv);
      size();
    }
    cv.style.display = '';
    html.classList.add('snowy');
    caps();
    start();
  }
  function hide() {
    stop();
    if (cv) { cv.style.display = 'none'; ctx.clearRect(0, 0, W, H); }
    html.classList.remove('snowy');
  }

  /* ---- settled snow: a lumpy white drift drawn into every <i class="sc"> ---- */
  var capN = 0, ro = null;
  function lcg(seed) { return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
  function drawCap(el) {
    var w = Math.round(el.getBoundingClientRect().width), h = 34;
    if (w < 24) { el._w = 0; el.innerHTML = ''; return; }
    if (el._w === w) return;
    el._w = w;
    if (!el._seed) el._seed = (Math.random() * 1e9) | 0;
    var R = lcg(el._seed), inside = el.classList.contains('in');
    var base = inside ? 11 : 19, up = inside ? 9 : 15, down = inside ? 5 : 8;
    var f0 = Math.max(2, w / 170), f1 = w / 72, f2 = w / 33, p0 = R() * 6.283, p1 = R() * 6.283, p2 = R() * 6.283, p3 = R() * 6.283;
    function env(x) { return Math.pow(Math.max(0, Math.sin(Math.PI * x / w)), 0.42); }
    function lump(x) {
      var t = x / w * 6.283;
      return Math.min(1, Math.max(0.2, 0.58 + 0.25 * Math.sin(t * f0 + p0) + 0.14 * Math.sin(t * f1 + p1) + 0.07 * Math.sin(t * f2 + p2)));
    }
    function yt(x) { return base - up * env(x) * lump(x); }
    function yb(x) { return base + down * env(x) * (0.62 + 0.38 * Math.sin(x / w * 6.283 * f1 * 0.7 + p3)); }
    var xs = [], x;
    for (x = 0; x < w; x += 5) xs.push(x);
    xs.push(w);
    var d = 'M0 ' + base;
    xs.forEach(function (v) { d += 'L' + v + ' ' + yt(v).toFixed(1); });
    for (var i = xs.length - 1; i >= 0; i--) d += 'L' + xs[i] + ' ' + yb(xs[i]).toFixed(1);
    d += 'Z';
    var dots = '', n = Math.round(w / 15);
    for (var k = 0; k < n; k++) {
      var dx = 8 + R() * (w - 16), t0 = yt(dx) + 2, t1 = yb(dx) - 1;
      if (t1 <= t0) continue;
      dots += '<circle cx="' + dx.toFixed(1) + '" cy="' + (t0 + R() * (t1 - t0)).toFixed(1) + '" r="' + (0.5 + R() * 0.6).toFixed(1) + '" fill="rgba(140,156,184,.32)"/>';
    }
    var id = 'scg' + (el._id || (el._id = ++capN));
    el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs><linearGradient id="' + id +
      '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fafd"/><stop offset=".55" stop-color="#e6ebf4"/><stop offset="1" stop-color="#b4c0d5"/></linearGradient></defs><path d="' + d + '" fill="url(#' + id + ')"/>' + dots + '</svg>';
  }
  function caps() {
    var list = document.querySelectorAll('.sc');
    for (var i = 0; i < list.length; i++) {
      drawCap(list[i]);
      if (ro && !list[i]._ro) { list[i]._ro = 1; ro.observe(list[i]); }
    }
  }
  if (window.ResizeObserver) ro = new ResizeObserver(function (es) { es.forEach(function (e) { drawCap(e.target); }); });

  function paint() {
    if (btn) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.title = on ? 'Snow is on. Click to turn it off.' : 'Snow is off. Click to turn it on.';
    }
    if (on) show(); else hide();
  }
  function build() {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cn-snow';
    btn.setAttribute('aria-label', 'Falling snow');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 12L12.00 2.40M12.00 5.60L9.92 3.73M12.00 5.60L14.08 3.73M12 12L3.69 7.20M6.46 8.80L3.79 9.67M6.46 8.80L5.88 6.06M12 12L3.69 16.80M6.46 15.20L5.88 17.94M6.46 15.20L3.79 14.33M12 12L12.00 21.60M12.00 18.40L14.08 20.27M12.00 18.40L9.92 20.27M12 12L20.31 16.80M17.54 15.20L20.21 14.33M17.54 15.20L18.12 17.94M12 12L20.31 7.20M17.54 8.80L18.12 6.06M17.54 8.80L20.21 9.67"/></svg>';
    btn.addEventListener('click', function () {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) {}
      paint();
    });
    var host = document.querySelector('.cn-right');
    if (host) host.insertBefore(btn, host.firstChild);
    else { btn.className += ' fl'; document.body.appendChild(btn); }
  }

  function init() {
    build();
    paint();
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { if (cv && on) { size(); caps(); } }, 150);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else if (on) start();
    });
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
