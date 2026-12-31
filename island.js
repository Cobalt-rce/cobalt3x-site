// This wipe's map, drawn to look like a real place. It takes the map's height and biome pictures, works out the
// ground (sand, grass, forest, rock, snow), the light and the shadows once, then just moves the camera around it.
"use strict";
window.Island = (() => {
  const HEAD = "#version 300 es\nprecision highp float;precision highp sampler2D;\n";
  const NOISE = `
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float ridge(vec2 p){float a=.5,s=0.,w=1.;for(int i=0;i<5;i++){float n=1.-abs(vn(p)*2.-1.);n*=n;s+=a*n*w;w=clamp(n*1.6,0.,1.);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
// A: x height, y desert, z snow, w distance from the shore (land is positive)
float ground(sampler2D A,vec2 u){vec4 a=texture(A,u);float in_=smoothstep(.0,.35,a.w),y=a.x;
float up=smoothstep(.02,.13,y);vec2 q=u+.004*vec2(vn(u*60.),vn(u*60.+9.));
y+=in_*((fbm(q*38.)-.47)*.012+(ridge(q*22.)-.42)*(.005+.030*up)+(ridge(q*70.)-.42)*(.001+.006*up));
return a.w>0.?max(y,.0012):min(y,-.0005);}`;
  const QUAD = "#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=p;gl_Position=vec4(p*2.-1.,0,1);}";
  // Step 1: the ground with every tree standing on it
  const F1 = `${HEAD}in vec2 uv;uniform sampler2D A;out vec4 o;${NOISE}
void main(){vec4 a=texture(A,uv);float y=ground(A,uv),e=.0016,sl=length(vec2(ground(A,uv+vec2(e,0))-y,ground(A,uv+vec2(0,e))-y))/(e*2.);
float sn=smoothstep(.35,.65,a.z+(fbm(uv*30.)-.47)*.5),de=smoothstep(.35,.65,a.y+(fbm(uv*26.+4.)-.47)*.5)*(1.-sn),gr=1.-max(sn,de);
float wood=smoothstep(.46,.60,fbm(uv*9.+2.)*.6+fbm(uv*34.)*.4);
float d=(gr*(.10+.88*wood)+sn*(.05+.72*smoothstep(.5,.64,fbm(uv*11.+8.)))+de*(.035+.10*wood))*(1.-smoothstep(.45,.85,sl))*smoothstep(.05,.16,a.w)*(1.-smoothstep(.10,.16,y)*.8);
float t=0.,id=0.;for(int k=0;k<2;k++){float S=k==0?300.:430.;vec2 g=uv*S+float(k)*17.3,c=floor(g);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 n=c+vec2(i,j),r=h2(n+float(k)*71.);if(h1(n*1.7+3.1)>d)continue;float R=(.42+.34*r.x)*(de>.5?.62:1.),q=length(n+r-g)/R;if(q<1.){float v=(1.-q*q)*(.6+.4*r.y);if(v>t){t=v;id=r.x*.7+.3*r.y;}}}}
float z=clamp((y+t*.0052+.1)/.5,0.,1.)*65535.;o=vec4(floor(z/256.)/255.,mod(z,256.)/255.,t,id);}`;
  // Step 2: colour, sunlight, shadows and the dark in the valleys
  const F2 = `${HEAD}in vec2 uv;uniform sampler2D A,G;uniform float px;out vec4 o;${NOISE}
float hh(vec2 u){vec2 c=texture(G,u).rg;return (floor(c.r*255.+.5)*256.+floor(c.g*255.+.5))/65535.*.5-.1;}
void main(){vec4 a=texture(A,uv),g=texture(G,uv);float y=hh(uv),t=g.b,e=px*1.2;
vec3 n=normalize(vec3(hh(uv-vec2(e,0))-hh(uv+vec2(e,0)),e*4.,hh(uv-vec2(0,e))-hh(uv+vec2(0,e))));
float E=.0022,b=ground(A,uv),bx=ground(A,uv+vec2(E,0)),by=ground(A,uv+vec2(0,E));vec3 m=normalize(vec3(b-bx,E*2.,b-by));float sl=1.-m.y;
float f1=fbm(uv*14.),f2=fbm(uv*60.+3.),f3=fbm(uv*240.),f4=vn(uv*900.);
float sn=smoothstep(.30,.56,a.z+(fbm(uv*30.)-.47)*.55+(f3-.47)*.2),de=smoothstep(.36,.64,a.y+(fbm(uv*26.+4.)-.47)*.6)*(1.-sn);
float cold=smoothstep(.02,.3,a.z)*(1.-sn);
vec3 sand=mix(vec3(.60,.41,.235),vec3(.43,.265,.145),smoothstep(.3,.7,f1*.55+f2*.45));sand=mix(sand,vec3(.70,.53,.34),smoothstep(.52,.72,f2)*.6);sand*=.86+.28*f3;sand*=1.+.05*sin((uv.x*.8+uv.y)*1500.+f2*22.);
vec3 grass=mix(vec3(.125,.150,.045),vec3(.265,.235,.095),smoothstep(.32,.68,f1*.5+f2*.5));grass=mix(grass,vec3(.25,.175,.10),smoothstep(.56,.70,f2*.6+f3*.4)*.65);grass*=.74+.52*f3;grass=mix(grass,vec3(.27,.17,.07)*(.7+.6*f3),cold*.75);
vec3 snow=mix(vec3(.80,.86,.94),vec3(.93,.95,.97),f2)*(.93+.12*f3);snow=mix(snow,vec3(.40,.37,.33),smoothstep(.60,.72,f3*.55+f2*.45)*.55);
float band=.5+.5*sin(y*620.+f2*9.);vec3 rock=mix(vec3(.225,.205,.185),vec3(.34,.315,.285),f3)*(.78+.4*f4);vec3 red=mix(vec3(.30,.165,.095),vec3(.47,.29,.175),band*.6+f3*.4)*(.8+.35*f4);vec3 grey=mix(vec3(.15,.16,.185),vec3(.31,.32,.35),f3)*(.75+.45*f4);
vec3 c=mix(mix(grass,sand,de),snow,sn);
float cl=smoothstep(.085,.22,sl+(f3-.47)*.14+(f2-.47)*.06);c=mix(c,mix(rock,red,de),cl*(1.-sn));c=mix(c,grey,smoothstep(.17,.34,sl+(f3-.47)*.20)*sn);
float peak=smoothstep(.095,.125,y+(f2-.47)*.03)*(1.-smoothstep(.2,.42,sl))*(1.-de);c=mix(c,vec3(.88,.91,.95),peak);
float beach=(1.-smoothstep(.10,.24,a.w+(f2-.47)*.12))*(1.-smoothstep(.12,.3,sl));c=mix(c,mix(vec3(.52,.43,.29),vec3(.66,.70,.74),sn)*(.85+.3*f3),beach*.9);c*=mix(.52,1.,smoothstep(.0,.06,a.w));
float id=g.a;vec3 leaf=mix(vec3(.030,.050,.016),vec3(.092,.108,.030),id);leaf=mix(leaf,mix(vec3(.23,.10,.022),vec3(.33,.20,.045),id),cold*step(.35,id));leaf=mix(leaf,mix(vec3(.11,.12,.045),vec3(.20,.19,.08),id),de);leaf=mix(leaf,mix(vec3(.030,.050,.040),vec3(.60,.66,.72),smoothstep(.45,.95,t)*(.35+.5*id)),sn);
c=mix(c,leaf*(.62+.7*t),smoothstep(.02,.16,t));
vec3 S=normalize(vec3(-.70,.50,.42));vec2 sd=S.xz*.5;float s=1.,k=px*1.4;for(int i=0;i<46;i++){vec2 q=uv+sd*k;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break;s=min(s,(y+S.y*k-hh(q))/(k*.075)+.55);k*=1.135;if(s<0.)break;}s=clamp(s,0.,1.);
float ao=0.;for(int i=0;i<8;i++){float w=float(i)*.785+h1(uv*4000.)*.7;vec2 D=vec2(cos(w),sin(w));float hi=0.;for(int j=0;j<4;j++){float r=px*2.5*pow(2.9,float(j));hi=max(hi,(hh(uv+D*r)-y)/(r*2.));}ao+=hi/sqrt(1.+hi*hi);}ao=1.-ao/8.;ao=clamp(ao*ao,0.,1.);
float l=max(dot(n,S),0.)*s;vec3 col=c*(l*vec3(3.15,2.42,1.62)+ao*(.45+.55*n.y)*vec3(.34,.44,.68)+.05*ao*vec3(1.,.7,.4));
o=vec4(sqrt(clamp(col/2.4,0.,1.)),1.);}`;
  const VS = `#version 300 es
precision highp float;precision highp sampler2D;in vec2 p;uniform sampler2D A;uniform mat4 M;out vec2 uv;out vec3 w;${NOISE}
void main(){uv=p;w=vec3(p.x*2.-1.,max(ground(A,p),0.),p.y*2.-1.);gl_Position=M*vec4(w,1.);}`;
  const AIR = `
uniform vec3 eye;uniform float t;const vec3 BG=vec3(.0022,.0038,.0148);
vec3 tone(vec3 c){c*=1.12;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
float cloud(vec2 u){float n=vn(u*2.3+vec2(t*.012,t*.007))*.6+vn(u*5.1+vec2(t*.016,-t*.004))*.4;return mix(1.,.52,smoothstep(.52,.76,n));}`;
  const FS = `${HEAD}in vec2 uv;in vec3 w;uniform sampler2D A,C;out vec4 o;${NOISE}${AIR}
void main(){float d=texture(A,uv).w+(vn(uv*420.)-.5)*.05+(vn(uv*150.)-.5)*.05;float a=smoothstep(-.012,.022,d);if(a<.02)discard;
vec3 c=texture(C,uv).rgb;c=c*c*2.4*cloud(uv);float D=length(eye-w);c=mix(c,vec3(.020,.034,.078),(1.-exp(-max(D-1.1,0.)*.20)));o=vec4(tone(c),a);}`;
  const WV = "#version 300 es\nin vec2 p;uniform mat4 M;out vec3 w;void main(){w=vec3((p.x-.5)*11.,0.,(p.y-.5)*11.);gl_Position=M*vec4(w,1.);}";
  const WF = `${HEAD}in vec3 w;uniform sampler2D A;out vec4 o;${NOISE}${AIR}
void main(){vec2 u=w.xz*.5+.5;vec2 k=clamp(u,.002,.998);float out_=length(u-k),d=-texture(A,k).w+out_*14.;d+=(vn(u*420.)-.5)*.05+(vn(u*150.)-.5)*.05;
vec2 q=w.xz*46.;float D=length(eye-w),fade=exp(-D*.35);
vec2 n=vec2(vn(q+t*.55)-vn(q+vec2(.6,0)+t*.55),vn(q+t*.55)-vn(q+vec2(0,.6)+t*.55))*.55+vec2(vn(q*2.7-t*.8)-vn(q*2.7+vec2(.6,0)-t*.8),vn(q*2.7-t*.8)-vn(q*2.7+vec2(0,.6)-t*.8))*.4;
vec3 N=normalize(vec3(n.x*fade,1.,n.y*fade)),V=normalize(eye-w),S=normalize(vec3(-.70,.50,.42));
float big=fbm(w.xz*3.1+t*.01);vec3 c=mix(vec3(.004,.014,.036),vec3(.007,.024,.056),big);
c=mix(c,vec3(.014,.085,.110),exp(-max(d,0.)*1.35)*.9);c=mix(c,vec3(.10,.22,.20),exp(-max(d,0.)*6.5)*.75);
float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);c+=F*vec3(.10,.13,.22)*.65;
vec3 H=normalize(S+V);c+=pow(max(dot(N,H),0.),260.)*vec3(1.7,1.15,.66)*1.3+pow(max(dot(N,H),0.),26.)*vec3(.10,.065,.035);
float fo=smoothstep(.40,.75,vn(u*330.+t*.25)*.55+vn(u*120.-t*.12)*.45);float line=(1.-smoothstep(.0,.10,d))*.62+(1.-smoothstep(.0,.035,abs(d-.20-.05*sin(t*.5+vn(u*30.)*7.))))*.26;c=mix(c,vec3(.72,.78,.82),clamp(line*fo,0.,1.));
c*=mix(1.,cloud(u),.5);float far=smoothstep(1.05,2.7,length(w.xz));o=vec4(tone(mix(c,BG,far)),1.);}`;

  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) for (let k = 0; k < 4; k += 1) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  const pic = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const nap = () => new Promise((ok) => setTimeout(ok, 0));

  // The two pictures -> one grid: height, desert, snow and distance from the shore
  function read(hi, ci) {
    const N = 512, L = N * N, get = (img) => { const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
    const d = get(hi), c = get(ci), wet = new Uint8Array(L), out = new Float32Array(L * 4);
    let y = new Float32Array(L), de = new Float32Array(L), sn = new Float32Array(L);
    for (let i = 0; i < L; i += 1) {
      const R = d[i * 4], B = d[i * 4 + 2], words = i % N > N * 0.78 && i > L * 0.93; // the site's name is printed in that corner
      wet[i] = words || B - R > 24 ? 1 : 0;
      y[i] = wet[i] ? 0 : Math.max(0, R - 30) / 225;
      const r = c[i * 4], g = c[i * 4 + 1], b = c[i * 4 + 2];
      if (!wet[i]) { if (b > 150 && r > 140) sn[i] = 1; else if (r - b > 25 && r > 125) de[i] = 1; }
    }
    const blur = (a, times) => { let b = new Float32Array(L); for (let k = 0; k < times * 2; k += 1) { const s = k % 2 ? N : 1; for (let i = 0; i < L; i += 1) { const at = (n) => a[i + n * s] ?? a[i]; b[i] = at(-2) * 0.1 + at(-1) * 0.22 + a[i] * 0.36 + at(1) * 0.22 + at(2) * 0.1; } [a, b] = [b, a]; } return a; };
    const dist = (from) => { const a = new Float32Array(L).fill(1e4); for (let i = 0; i < L; i += 1) if (wet[i] === from) a[i] = 0; const go = (i, n, w) => { if (n >= 0 && n < L && a[n] + w < a[i]) a[i] = a[n] + w; }; for (let i = 0; i < L; i += 1) { go(i, i - 1, 1); go(i, i - N, 1); go(i, i - N - 1, 1.41); go(i, i - N + 1, 1.41); } for (let i = L - 1; i >= 0; i -= 1) { go(i, i + 1, 1); go(i, i + N, 1); go(i, i + N + 1, 1.41); go(i, i + N - 1, 1.41); } return a; };
    // the biome of the sea next to a coast is its own coast's, so edges don't turn green
    const spread = (a) => { const w = Float32Array.from(wet, (v) => 1 - v), n = blur(a.map((v, i) => v * w[i]), 4), m = blur(w, 4); return n.map((v, i) => (m[i] > 0.01 ? v / m[i] : 0)); };
    const land = dist(1), sea = dist(0); y = blur(y, 2); de = spread(de); sn = spread(sn);
    const shore = blur(Float32Array.from(land, (v, i) => (wet[i] ? 0.5 - sea[i] : v - 0.5) / 16), 1);
    for (let i = 0; i < L; i += 1) { const s = shore[i]; out[i * 4] = s > 0 ? 0.0015 + Math.min(1, s * 1.4) * 0.007 + y[i] ** 1.6 * 0.125 : Math.max(-0.05, s * 0.03); out[i * 4 + 1] = de[i]; out[i * 4 + 2] = sn[i]; out[i * 4 + 3] = Math.max(-8, Math.min(8, s)); }
    return { N, out };
  }

  let live = null;
  async function show(canvas, { height, colour, detail }) {
    live?.();
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!gl) return false;
    const [hi, ci] = await Promise.all([pic(height), pic(colour)]);
    if (!canvas.isConnected) return false;
    const make = (vs, fs) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); const u = {}; return { p, at: (n) => (u[n] ??= gl.getUniformLocation(p, n)) }; };
    const tex = (unit, min, mag) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    const grid = read(hi, ci); await nap();
    tex(0, gl.LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, grid.N, grid.N, 0, gl.RGBA, gl.FLOAT, grid.out);

    const plane = (n) => { const v = gl.createVertexArray(), pts = new Float32Array((n + 1) ** 2 * 2), idx = new Uint32Array(n * n * 6); for (let y = 0, i = 0; y <= n; y += 1) for (let x = 0; x <= n; x += 1) { pts[i++] = x / n; pts[i++] = y / n; } for (let y = 0, i = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const a = y * (n + 1) + x, b = a + n + 1; idx.set([a, b, a + 1, a + 1, b, b + 1], i); i += 6; } gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); return () => { gl.bindVertexArray(v); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); }; };
    const quad = plane(1), small = matchMedia("(pointer: coarse)").matches, mesh = plane(small ? 360 : 520);

    // Paint the ground once, in tiles, so the page never freezes while it works
    const T = Math.min(detail || (small ? 2048 : 4096), gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const fb = gl.createFramebuffer(), one = tex(1, gl.NEAREST, gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T, T);
    const skin = tex(2, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(T)) + 1, gl.RGBA8, T, T);
    const paint = async (fs, to) => {
      const s = make(QUAD, fs), K = T > 2048 ? 8 : 4, S = T / K;
      for (let i = 0; i < K * K; i += 1) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
        gl.viewport(0, 0, T, T); gl.enable(gl.SCISSOR_TEST); gl.scissor((i % K) * S, Math.floor(i / K) * S, S, S); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
        gl.useProgram(s.p); gl.uniform1i(s.at("A"), 0); gl.uniform1i(s.at("G"), 1); gl.uniform1f(s.at("px"), 1 / T); quad(); gl.flush();
        await nap(); if (!canvas.isConnected) return false;
      }
      gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteProgram(s.p); return true;
    };
    gl.activeTexture(gl.TEXTURE3); // so nothing is read and painted at once
    if (!(await paint(F1, one)) || !(await paint(F2, skin))) { gl.getExtension("WEBGL_lose_context")?.loseContext(); return true; }
    gl.deleteTexture(one); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, skin); gl.generateMipmap(gl.TEXTURE_2D);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic"); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const land = make(VS, FS), water = make(WV, WF);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let spin = 0.35, tilt = 0.56, push = 0, drag = null, seen = true, on = true, id = 0, last = 0, began = 0;
    const down = (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture?.(e.pointerId); canvas.classList.add("held"); };
    const move = (e) => { if (!drag) return; push = (e.clientX - drag[0]) * 0.004; spin += push; if (e.pointerType === "mouse") tilt = Math.min(1.2, Math.max(0.36, tilt + (e.clientY - drag[1]) * 0.003)); drag = [e.clientX, e.clientY]; if (still) draw(performance.now()); };
    const up = () => { drag = null; canvas.classList.remove("held"); };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
    const eye = new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen && on && !still) { cancelAnimationFrame(id); id = requestAnimationFrame(draw); } }); eye.observe(canvas);
    function draw(now) {
      if (!on || !canvas.isConnected) return stop();
      began ||= now; const dt = Math.min(50, now - last) / 1000; last = now;
      const dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.75), w = Math.round(canvas.clientWidth * dpr), hgt = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
      if (!drag) { spin += push + (still ? 0 : dt * 0.035); push *= 0.94; }
      const k = still ? 1 : Math.min(1, (now - began) / 2600), t = still ? 3 : now / 1000, asp = w / hgt, wide = asp > 1.1;
      const far = (wide ? 2.2 : 2.9 / Math.max(0.5, asp) ** 0.5) * (1 + 0.16 * (1 - k) ** 3), f = 1 / Math.tan(0.33), n = 0.05, z = 14;
      const P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, wide ? -0.42 : 0, wide ? -0.02 : -0.52, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); // moves the island out from behind the words
      const c = Math.cos(tilt), s = Math.sin(tilt), a = Math.cos(spin), b = Math.sin(spin);
      const M = mul(P, mul(new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, -far, 1]), new Float32Array([a, 0, -b, 0, 0, 1, 0, 0, b, 0, a, 0, 0, 0, 0, 1])));
      const E = [-b * c * far, s * far, a * c * far];
      gl.viewport(0, 0, w, hgt); gl.clearColor(0.0275, 0.047, 0.1255, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const use = (q) => { gl.useProgram(q.p); gl.uniform1i(q.at("A"), 0); gl.uniform1i(q.at("C"), 2); gl.uniformMatrix4fv(q.at("M"), false, M); gl.uniform3fv(q.at("eye"), E); gl.uniform1f(q.at("t"), t); };
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); use(water); quad();
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use(land); mesh();
      if (!still && seen) id = requestAnimationFrame(draw);
    }
    function stop() { on = false; cancelAnimationFrame(id); eye.disconnect(); if (live === stop) live = null; gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    live = stop; draw(performance.now()); canvas.classList.add("up");
    return true;
  }
  return { show };
})();
