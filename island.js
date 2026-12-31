// This wipe's map as an island you can spin. Plain WebGL: one height picture, one colour picture, and snow.
"use strict";
window.Island = (() => {
  const VS = `#version 300 es
in vec2 p;uniform sampler2D H;uniform mat4 M;uniform float rise;uniform vec2 sea;out vec2 uv;out float hh;
void main(){uv=p;float h=texture(H,p).r;hh=h;float y=max(h-sea.x,-.03)*sea.y*rise;gl_Position=M*vec4((p.x-.5)*2.,y,(p.y-.5)*2.,1.);}`;
  const FS = `#version 300 es
precision highp float;in vec2 uv;in float hh;uniform sampler2D H,C;uniform vec2 sea,px;uniform float t,rise;out vec4 o;
void main(){float l=texture(H,uv-vec2(px.x,0)).r,r=texture(H,uv+vec2(px.x,0)).r,u=texture(H,uv-vec2(0,px.y)).r,d=texture(H,uv+vec2(0,px.y)).r;
vec3 n=normalize(vec3((l-r)*sea.y,px.x*3.2,(u-d)*sea.y));vec3 sun=normalize(vec3(-.55,.62,-.4));float light=max(dot(n,sun),0.);
vec3 c=texture(C,uv).rgb;float land=smoothstep(-.004,.006,hh-sea.x);
float g=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(g),c,1.45),0.);c=pow(c,vec3(.78))*(.38+1.12*light)+vec3(.02,.05,.17)*(1.-light);
float rim=1.-smoothstep(.0,.055,abs(hh-sea.x));vec2 q=(uv-.5)*2.;float edge=1.-smoothstep(.80,1.,length(q)*.98);
float wave=.5+.5*sin(length(q)*46.-t*1.1+hh*60.);vec3 water=mix(vec3(.04,.13,.36),vec3(.16,.50,1.),rim*.85+wave*.07);
float a=mix(edge*(.55+rim*.45),1.,land);o=vec4(mix(water,c,land)*a,a);}`;
  const SV = `#version 300 es
in vec4 s;uniform mat4 M;uniform float t,dpr;out float f;
void main(){float y=1.15-fract(s.y+t*(.035+s.w*.03))*1.35;vec3 q=vec3((s.x-.5)*2.5+sin(t*.5+s.w*40.)*.04,y,(s.z-.5)*2.5+cos(t*.4+s.w*30.)*.04);gl_Position=M*vec4(q,1.);gl_PointSize=dpr*(1.6+s.w*3.6)*2.2/gl_Position.w;f=smoothstep(-.2,.1,y)*(1.-smoothstep(.95,1.15,y))*(.35+s.w*.5);}`;
  const SF = `#version 300 es
precision mediump float;in float f;out vec4 o;void main(){float a=(1.-smoothstep(.15,.5,length(gl_PointCoord-.5)))*f;o=vec4(vec3(.93,.97,1.)*a,a);}`;
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) for (let k = 0; k < 4; k += 1) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  const pic = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  // The height picture is grey for land and blue for water. This turns it into plain heights, with the shore at SEA
  const SEA = 0.25, LIFT = 0.27;
  function heights(img) {
    const w = img.width, h = img.height, c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h).data; let a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let i = 0; i < a.length; i += 1) { const R = d[i * 4], B = d[i * 4 + 2], words = i % w > w * 0.78 && i > a.length * 0.93, wet = words || B - R > 24; a[i] = wet ? SEA - 0.12 + Math.max(0, Math.min(1, (words ? 0 : (R - 38) / 70))) * 0.08 : SEA + 0.025 + Math.max(0, R - 28) / 227 * (1 - SEA) * 0.95; }
    for (let k = 0; k < 4; k += 1) { // softens the steps
      const step = k % 2 ? w : 1;
      for (let i = 0; i < a.length; i += 1) { const at = (n) => a[i + n * step] ?? a[i]; b[i] = at(-2) * 0.1 + at(-1) * 0.22 + a[i] * 0.36 + at(1) * 0.22 + at(2) * 0.1; }
      [a, b] = [b, a];
    }
    return { w, h, a };
  }
  let live = null;
  async function show(canvas, { height, colour }) {
    live?.();
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return false;
    const [hi, ci] = await Promise.all([pic(height), pic(colour)]);
    if (!canvas.isConnected) return false;
    const make = (vs, fs) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); return p; };
    const land = make(VS, FS), snow = make(SV, SF), at = (p, n) => gl.getUniformLocation(p, n);
    const tex = (img, unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
    const H = heights(hi);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, H.w, H.h, 0, gl.RED, gl.FLOAT, H.a);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    tex(ci, 1);
    const N = 260, pts = new Float32Array((N + 1) ** 2 * 2), idx = new Uint32Array(N * N * 6);
    for (let y = 0, i = 0; y <= N; y += 1) for (let x = 0; x <= N; x += 1) { pts[i++] = x / N; pts[i++] = y / N; }
    for (let y = 0, i = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) { const a = y * (N + 1) + x, b = a + N + 1; idx.set([a, b, a + 1, a + 1, b, b + 1], i); i += 6; }
    const vao = (p, name, data, size) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return v; };
    const lv = vao(land, "p", pts, 2); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const FL = 420, sv = vao(snow, "s", Float32Array.from({ length: FL * 4 }, Math.random), 4);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let spin = -0.5, tilt = 0.62, push = 0, drag = null, seen = true, on = true, id = 0, last = 0, began = 0;
    const down = (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture?.(e.pointerId); canvas.classList.add("held"); };
    const move = (e) => { if (!drag) return; push = (e.clientX - drag[0]) * 0.006; spin += push; if (e.pointerType === "mouse") tilt = Math.min(1.25, Math.max(0.3, tilt + (e.clientY - drag[1]) * 0.004)); drag = [e.clientX, e.clientY]; if (still) draw(performance.now()); };
    const up = () => { drag = null; canvas.classList.remove("held"); };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
    const eye = new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen && on && !still) { cancelAnimationFrame(id); id = requestAnimationFrame(draw); } }); eye.observe(canvas);
    function draw(now) {
      if (!on || !canvas.isConnected) return stop();
      began ||= now; const dt = Math.min(50, now - last) / 1000; last = now;
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), hgt = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
      if (!drag) { spin += push + (still ? 0 : dt * 0.09); push *= 0.93; }
      const k = Math.min(1, (now - began) / 1800), rise = still ? 1 : 1 - (1 - k) ** 4, t = now / 1000;
      const asp = w / hgt, far = asp < 1 ? 3.05 / Math.max(0.62, asp) ** 0.55 : 2.9, f = 1 / Math.tan(0.36), n = 0.1, z = 12;
      const P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]);
      const c = Math.cos(tilt), s = Math.sin(tilt), a = Math.cos(spin), b = Math.sin(spin);
      const M = mul(P, mul(new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0.02, -far, 1]), new Float32Array([a, 0, -b, 0, 0, 1, 0, 0, b, 0, a, 0, 0, 0, 0, 1])));
      gl.viewport(0, 0, w, hgt); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.useProgram(land); gl.bindVertexArray(lv);
      gl.uniform1i(at(land, "H"), 0); gl.uniform1i(at(land, "C"), 1); gl.uniformMatrix4fv(at(land, "M"), false, M); gl.uniform1f(at(land, "rise"), rise); gl.uniform1f(at(land, "t"), t); gl.uniform2f(at(land, "sea"), SEA, LIFT); gl.uniform2f(at(land, "px"), 1.5 / H.w, 1.5 / H.h);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      gl.depthMask(false); gl.useProgram(snow); gl.bindVertexArray(sv); gl.uniformMatrix4fv(at(snow, "M"), false, M); gl.uniform1f(at(snow, "t"), still ? 3 : t); gl.uniform1f(at(snow, "dpr"), dpr); gl.drawArrays(gl.POINTS, 0, FL); gl.depthMask(true);
      if (!still && seen) id = requestAnimationFrame(draw);
    }
    function stop() { on = false; cancelAnimationFrame(id); eye.disconnect(); if (live === stop) live = null; gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    live = stop; draw(performance.now()); canvas.classList.add("up");
    return true;
  }
  return { show };
})();
