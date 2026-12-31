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
// D: x road, y dirt track, z flat ground under a monument
uniform sampler2D uMark;
float ground(sampler2D A,vec2 u){vec4 a=texture(A,u);vec3 b=texture(uMark,u).rgb;float in_=smoothstep(.0,.35,a.w)*(1.-b.z)*(1.-.75*max(b.x,b.y)),y=a.x;
float up=smoothstep(.02,.13,y);vec2 q=u+.004*vec2(vn(u*60.),vn(u*60.+9.));
y+=in_*((fbm(q*38.)-.47)*.012+(ridge(q*22.)-.42)*(.005+.030*up)+(ridge(q*70.)-.42)*(.001+.006*up));
return a.w>0.?max(y,.0012):min(y,-.0005);}`;
  const QUAD = "#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=p;gl_Position=vec4(p*2.-1.,0,1);}";
  // Step 1: the ground with every tree standing on it
  const F1 = `${HEAD}in vec2 uv;uniform sampler2D A,uTall;out vec4 o;${NOISE}
void main(){vec4 a=texture(A,uv);vec3 mk=texture(uMark,uv).rgb;float hb=texture(uTall,uv).r*.06;float y=ground(A,uv),e=.0016,sl=length(vec2(ground(A,uv+vec2(e,0))-y,ground(A,uv+vec2(0,e))-y))/(e*2.);
float sn=smoothstep(.35,.65,a.z+(fbm(uv*30.)-.47)*.5),de=smoothstep(.35,.65,a.y+(fbm(uv*26.+4.)-.47)*.5)*(1.-sn),gr=1.-max(sn,de);
float wood=smoothstep(.46,.60,fbm(uv*9.+2.)*.6+fbm(uv*34.)*.4);
float d=(gr*(.10+.88*wood)+sn*(.05+.72*smoothstep(.5,.64,fbm(uv*11.+8.)))+de*(.035+.10*wood))*(1.-smoothstep(.45,.85,sl))*smoothstep(.05,.16,a.w)*(1.-smoothstep(.10,.16,y)*.8)*(1.-step(.12,max(mk.z,max(mk.x,mk.y*.8))));y+=hb;
float t=0.,id=0.;for(int k=0;k<2;k++){float S=k==0?300.:430.;vec2 g=uv*S+float(k)*17.3,c=floor(g);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 n=c+vec2(i,j),r=h2(n+float(k)*71.);if(h1(n*1.7+3.1)>d)continue;float R=(.42+.34*r.x)*(de>.5?.62:1.),q=length(n+r-g)/R;if(q<1.){float v=(1.-q*q)*(.6+.4*r.y);if(v>t){t=v;id=r.x*.7+.3*r.y;}}}}
float z=clamp((y+t*.0052+.1)/.5,0.,1.)*65535.;o=vec4(floor(z/256.)/255.,mod(z,256.)/255.,t,id);}`;
  // Step 2: colour, sunlight, shadows and the dark in the valleys
  const F2 = `${HEAD}in vec2 uv;uniform sampler2D A,G,uTall;uniform float px;out vec4 o;${NOISE}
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
vec3 mk=texture(uMark,uv).rgb;float pad=smoothstep(.25,.8,mk.z+(f2-.47)*.5);vec3 yard=mix(mix(vec3(.30,.215,.135),vec3(.22,.165,.11),smoothstep(.35,.65,f2)),vec3(.23,.22,.205),smoothstep(.45,.62,f1*.4+f3*.6)*.7);yard=mix(yard,vec3(.62,.66,.72),sn*smoothstep(.45,.62,f3*.6+f2*.4)*.8);c=mix(c,yard*(.8+.4*f3),pad);
float trk=smoothstep(.3,.62,mk.y+(f3-.47)*.3);c=mix(c,vec3(.31,.215,.125)*(.75+.5*f3),trk*.85);float rd=smoothstep(.34,.56,mk.x);c=mix(c,vec3(.075,.077,.083)*(.8+.45*f3),rd*.94);
float id=g.a;vec3 leaf=mix(vec3(.030,.050,.016),vec3(.092,.108,.030),id);leaf=mix(leaf,mix(vec3(.23,.10,.022),vec3(.33,.20,.045),id),cold*step(.35,id));leaf=mix(leaf,mix(vec3(.11,.12,.045),vec3(.20,.19,.08),id),de);leaf=mix(leaf,mix(vec3(.030,.050,.040),vec3(.60,.66,.72),smoothstep(.45,.95,t)*(.35+.5*id)),sn);
c=mix(c,leaf*(.62+.7*t),smoothstep(.02,.16,t));
vec3 S=normalize(vec3(-.70,.50,.42));vec2 sd=S.xz*.5;float s=1.,k=px*1.4;for(int i=0;i<46;i++){vec2 q=uv+sd*k;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break;s=min(s,(y+S.y*k-hh(q))/(k*.075)+.55);k*=1.135;if(s<0.)break;}s=clamp(s,0.,1.);
float ao=0.;for(int i=0;i<8;i++){float w=float(i)*.785+h1(uv*4000.)*.7;vec2 D=vec2(cos(w),sin(w));float hi=0.;for(int j=0;j<4;j++){float r=px*2.5*pow(2.9,float(j));hi=max(hi,(hh(uv+D*r)-y)/(r*2.));}ao+=hi/sqrt(1.+hi*hi);}ao=1.-ao/8.;ao=clamp(ao*ao,0.,1.);
float l=max(dot(n,S),0.)*s;vec3 col=c*(l*vec3(3.15,2.42,1.62)+ao*(.45+.55*n.y)*vec3(.34,.44,.68)+.05*ao*vec3(1.,.7,.4));
o=vec4(sqrt(clamp(col/2.4,0.,1.)),1.);}`;
  const VS = `#version 300 es
precision highp float;in vec2 p;in float n;uniform mat4 M;out vec2 uv;out vec3 w;
void main(){uv=p;w=vec3(p.x*2.-1.,n,p.y*2.-1.);gl_Position=M*vec4(w,1.);}`;
  const HV = `#version 300 es
precision highp float;precision highp sampler2D;in vec2 p;uniform sampler2D A;out float high;${NOISE}
void main(){high=max(ground(A,p),0.);gl_Position=vec4(0.);}`;
  const HF = "#version 300 es\nprecision lowp float;out vec4 o;void main(){o=vec4(0.);}";
  const AIR = `
uniform vec3 eye;uniform float t,night;const vec3 BG=vec3(.0022,.0038,.0148);
vec3 dusk(vec3 c){return mix(c,vec3(dot(c,vec3(.25,.5,.25)))*vec3(.088,.152,.345)+c*.045,night);}
vec3 tone(vec3 c){c*=1.12;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
float cloud(vec2 u){float n=vn(u*2.3+vec2(t*.012,t*.007))*.6+vn(u*5.1+vec2(t*.016,-t*.004))*.4;return mix(1.,.52,smoothstep(.52,.76,n));}`;
  const FS = `${HEAD}in vec2 uv;in vec3 w;uniform sampler2D A,C;uniform vec4 hot[5];uniform vec3 beam;out vec4 o;${NOISE}${AIR}
void main(){float d=texture(A,uv).w+(vn(uv*420.)-.5)*.05+(vn(uv*150.)-.5)*.05;float a=smoothstep(-.012,.022,d);if(a<.02)discard;
vec3 c=texture(C,uv).rgb;c=dusk(c*c*2.4*cloud(uv));vec3 mk=texture(uMark,uv).rgb;float lamp=vn(uv*520.);c+=night*(smoothstep(.2,.9,mk.z)*(.10+.42*smoothstep(.55,.85,lamp))*vec3(1.,.62,.27)+smoothstep(.35,.6,mk.x)*smoothstep(.72,.86,vn(uv*300.+3.))*vec3(.55,.36,.17));
for(int i=0;i<5;i++){float q=length(w.xz-hot[i].xy)/max(hot[i].z,.001);c+=vec3(1.5,.17,.035)*hot[i].w*(.82+.18*sin(t*2.1+float(i)*1.7))*(exp(-q*q*2.2)*.55+smoothstep(.16,.0,abs(q-1.))*.5);}
if(beam.z>0.){float q=length(w.xz-beam.xy)/.075;c+=(c*5.+vec3(.05))*vec3(.92,.97,1.)*beam.z*smoothstep(1.,.45,q);}float D=length(eye-w);c=mix(c,vec3(.020,.034,.078),(1.-exp(-max(D-1.1,0.)*.20)));o=vec4(tone(c),a);}`;
  // Monument buildings: plain shapes, lit the same way as the ground
  const BV = `#version 300 es
in vec3 p;in vec3 n;in vec4 k;uniform mat4 M;out vec3 w,nn;out vec4 kk;void main(){w=p;nn=n;kk=k;gl_Position=M*vec4(p,1.);}`;
  const BF = `${HEAD}in vec3 w,nn;in vec4 kk;out vec4 o;${NOISE}${AIR}
void main(){vec3 n=normalize(nn),S=normalize(vec3(-.70,.50,.42));vec2 q=abs(n.y)>.6?w.xz:vec2(dot(w.xz,vec2(n.z,-n.x)),w.y);float g=vn(q*900.)*.6+vn(q*260.)*.4;vec3 c=kk.rgb*(.72+.5*g);
if(abs(n.y)<.5)c*=mix(.86,1.,step(.22,fract(q.x*420.)))*mix(.62,1.,smoothstep(0.,.006,kk.a));else c*=.94;
float l=max(dot(n,S),0.);vec3 col=c*(l*vec3(3.15,2.42,1.62)*cloud(w.xz*.5+.5)+(.5+.5*n.y)*vec3(.34,.44,.68)+.06*vec3(1.,.7,.4));col=dusk(col);if(abs(n.y)<.5){vec2 g2=q*vec2(620.,560.);col+=night*step(.58,h1(floor(g2)+7.))*smoothstep(.0,.25,fract(g2.x))*step(.2,fract(g2.y))*vec3(1.25,.74,.30)*.8;}float D=length(eye-w);col=mix(col,vec3(.020,.034,.078),(1.-exp(-max(D-1.1,0.)*.20)));o=vec4(tone(col),1.);}`;
  const MV = `#version 300 es
in vec3 p;in vec3 n;in vec4 k;uniform mat4 M,W;out vec3 w,nn;out vec4 kk;void main(){w=(W*vec4(p,1.)).xyz;nn=mat3(W)*n;kk=k;gl_Position=M*vec4(w,1.);}`;
  const WV = "#version 300 es\nin vec2 p;uniform mat4 M;out vec3 w;void main(){w=vec3((p.x-.5)*11.,0.,(p.y-.5)*11.);gl_Position=M*vec4(w,1.);}";
  const WF = `${HEAD}in vec3 w;uniform sampler2D A;out vec4 o;${NOISE}${AIR}
void main(){vec2 u=w.xz*.5+.5;vec2 k=clamp(u,.002,.998);float out_=length(u-k),d=-texture(A,k).w+out_*14.;d+=(vn(u*420.)-.5)*.05+(vn(u*150.)-.5)*.05;
vec2 q=w.xz*46.;float D=length(eye-w),fade=exp(-D*.35);
vec2 n=vec2(vn(q+t*.55)-vn(q+vec2(.6,0)+t*.55),vn(q+t*.55)-vn(q+vec2(0,.6)+t*.55))*.55+vec2(vn(q*2.7-t*.8)-vn(q*2.7+vec2(.6,0)-t*.8),vn(q*2.7-t*.8)-vn(q*2.7+vec2(0,.6)-t*.8))*.4;
vec3 N=normalize(vec3(n.x*fade,1.,n.y*fade)),V=normalize(eye-w),S=normalize(vec3(-.70,.50,.42));
float big=fbm(w.xz*3.1+t*.01);vec3 c=mix(vec3(.004,.014,.036),vec3(.007,.024,.056),big);
c=mix(c,vec3(.014,.085,.110),exp(-max(d,0.)*1.35)*.9);c=mix(c,vec3(.10,.22,.20),exp(-max(d,0.)*6.5)*.75);
float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);c+=F*vec3(.10,.13,.22)*.65;
c*=mix(1.,.42,night);vec3 H=normalize(S+V);c+=(pow(max(dot(N,H),0.),260.)*vec3(1.7,1.15,.66)*1.3+pow(max(dot(N,H),0.),26.)*vec3(.10,.065,.035))*mix(vec3(1.),vec3(.16,.30,.62),night);
float fo=smoothstep(.40,.75,vn(u*330.+t*.25)*.55+vn(u*120.-t*.12)*.45);float line=(1.-smoothstep(.0,.10,d))*.62+(1.-smoothstep(.0,.035,abs(d-.20-.05*sin(t*.5+vn(u*30.)*7.))))*.26;c=mix(c,vec3(.72,.78,.82)*mix(1.,.22,night),clamp(line*fo,0.,1.));
c*=mix(1.,cloud(u),.5);float far=smoothstep(1.05,2.7,length(w.xz));o=vec4(tone(mix(c,BG,far)),1.);}`;

  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) for (let k = 0; k < 4; k += 1) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  const pic = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const nap = () => new Promise((ok) => setTimeout(ok, 0));

  // The two pictures -> one grid: height, desert, snow and distance from the shore
  const M_ = 2 / 3500; // a metre on the ground
  // Smooth lines through the traced points
  function trace(g, N, pts, w0, w1) {
    const at = (p) => [p[0] * N, p[1] * N], out = []; // Catmull-Rom, cut into short pieces so the width can change along it
    for (let i = 0; i < pts.length - 1; i += 1) { const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]].map(at); for (let k = 0; k < 14; k += 1) { const t = k / 14, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([f(0), f(1)]); } }
    out.push(at(pts.at(-1))); g.lineCap = g.lineJoin = "round";
    out.slice(1).forEach((p, i) => { g.lineWidth = Math.max(1, (w0 + (w1 - w0) * (i / out.length)) * N); g.beginPath(); g.moveTo(...out[i]); g.lineTo(...p); g.stroke(); });
  }
  // Drawn by the processor on purpose. Thousands of little strokes at once can knock a graphics card over
  const board = (N) => { const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#000"; g.fillRect(0, 0, N, N); return [c, g]; };

  // What stands at each kind of monument. Sizes in metres: [shape, x, z, width, depth, height, turn, colour, lift]
  const C = { conc: "#8d8a84", dark: "#4c4d50", rust: "#7d4a2c", white: "#c9ccd0", red: "#8a3a2c", blue: "#3a5a78", green: "#4a6848", yel: "#b98a2c", wood: "#6d4c31", tin: "#77808a", tan: "#9a835f" };
  const row = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const KINDS = {
    launch: [["box", -70, 18, 74, 40, 30, 0, C.conc], ["box", -70, 18, 60, 28, 6, 0, C.tin, 30], ["box", -20, 40, 26, 40, 16, 0, C.tin], ["box", -110, -22, 30, 22, 12, 0, C.dark], ["box", 78, -34, 34, 34, 5, 0, C.dark], ["cyl", 78, -34, 11, 11, 74, 0, C.white, 5], ["cone", 78, -34, 11, 11, 20, 0, C.red, 79], ["box", 97, -34, 11, 14, 84, 0, C.red, 4], ["box", 88, -34, 10, 4, 3, 0, C.dark, 62], ["box", 88, -34, 10, 4, 3, 0, C.dark, 38], ["cyl", 40, -62, 9, 9, 14, 0, C.white], ["cyl", 62, -72, 9, 9, 14, 0, C.white], ["box", 20, 4, 24, 16, 9, 0, C.conc], ["box", 52, 34, 30, 14, 8, 0, C.rust], ["box", 118, 12, 18, 26, 10, 0, C.conc]],
    airfield: [["pave", 0, 26, 270, 26], ["pave", 0, -14, 230, 14], ["pave", -80, 6, 14, 46], ["pave", 80, 6, 14, 46], ...row(3, (i) => ["hall", -62 + i * 52, -52, 42, 34, 17, 0, C.tin]), ["box", 92, -46, 12, 12, 30, 0, C.conc], ["box", 92, -46, 18, 18, 7, 0, C.dark, 30], ["box", -108, -44, 30, 18, 9, 0, C.conc], ["box", 118, -20, 18, 30, 8, 0, C.rust], ["box", 40, 25, 26, 4.500, 4, 12, C.white, 2], ["box", 44, 25, 5, 30, 1.500, 12, C.white, 4], ["box", -46, 6, 22, 4, 4, 70, C.white, 2]],
    power: [["cyl", -52, -36, 25, 25, 46, 0, C.conc], ["cyl", -52, -36, 21, 21, 8, 0, C.white, 46], ["cyl", -4, -48, 25, 25, 46, 0, C.conc], ["cyl", -4, -48, 21, 21, 8, 0, C.white, 46], ["box", 48, -14, 52, 34, 24, 0, C.conc], ["box", 48, -14, 30, 20, 9, 0, C.dark, 24], ["cyl", 84, -34, 5, 5, 62, 0, C.red], ["box", -40, 24, 46, 22, 14, 0, C.rust], ["box", 14, 34, 34, 18, 10, 0, C.tin], ["box", 66, 34, 26, 26, 8, 0, C.conc], ["cyl", -84, 10, 11, 11, 13, 0, C.white], ["cyl", -86, 36, 11, 11, 13, 0, C.white]],
    water: [["cyl", -46, -34, 19, 19, 8, 0, C.conc], ["cyl", -46, -34, 16, 16, .6, 0, "#3a6a66", 8], ["cyl", -46, 12, 19, 19, 8, 0, C.conc], ["cyl", -46, 12, 16, 16, .6, 0, "#3a6a66", 8], ["cyl", 2, -36, 19, 19, 8, 0, C.conc], ["cyl", 2, -36, 16, 16, .6, 0, "#3a6a66", 8], ["box", 44, -24, 40, 30, 17, 0, C.conc], ["cyl", 72, 14, 9, 9, 40, 0, C.white], ["cyl", 72, 14, 14, 14, 9, 0, C.blue, 40], ["box", 18, 24, 48, 18, 11, 0, C.rust], ["box", -14, 52, 34, 14, 8, 0, C.tin]],
    train: [...row(4, (i) => ["pave", 0, -30 + i * 11, 180, 3]), ["box", -30, -36, 60, 5, 6, 0, C.rust], ["box", 34, -30, 44, 5, 6, 0, C.blue], ["box", 6, -8, 56, 5, 6, 0, C.dark], ["box", -44, 30, 62, 26, 15, 0, C.conc], ["box", 26, 34, 50, 24, 13, 0, C.rust], ["box", 66, 26, 14, 14, 46, 0, C.tin], ["box", 66, 26, 20, 20, 6, 0, C.dark, 46], ["box", -88, 14, 22, 18, 10, 0, C.tin], ["cyl", 90, 0, 7, 7, 26, 0, C.white]],
    dome: [["ball", 0, 0, 44, 44, 40, 0, C.white, 4], ["cyl", 0, 0, 22, 22, 5, 0, C.rust], ["box", 34, 12, 14, 10, 7, 0, C.rust], ["box", -34, -10, 12, 12, 9, 0, C.dark]],
    outpost: [...row(14, (i) => { const a = i / 14 * 6.283; return ["box", Math.cos(a) * 82, Math.sin(a) * 82, 5, 38, 9, a * -57.300, C.conc]; }), ["box", -14, -16, 36, 24, 18, 0, C.tin], ["box", 30, -22, 26, 20, 12, 0, C.green], ["box", 24, 22, 30, 18, 14, 0, C.white], ["box", -26, 24, 24, 22, 10, 0, C.rust], ["box", 0, 0, 7, 7, 40, 0, C.dark], ["box", -48, -2, 12, 24, 8, 0, C.blue], ["box", 52, 2, 14, 14, 9, 0, C.conc]],
    bandit: [["cyl", 0, 4, 20, 20, .5, 0, "#31463a", .3], ...row(9, (i) => { const a = i * 0.7; return ["box", Math.cos(a) * 31, Math.sin(a) * 31, 13 + i % 3 * 3, 10, 7 + i % 4 * 2, i * 37, [C.wood, C.rust, C.tin, C.tan][i % 4], 2]; }), ["box", 0, -8, 18, 14, 12, 12, C.wood, 2], ["cyl", 14, 14, 2, 2, 24, 0, C.dark]],
    arctic: [...row(3, (i) => ["box", -24 + i * 24, -8, 18, 12, 9, 0, i % 2 ? C.white : C.red, 5]), ["box", 0, 14, 30, 13, 10, 0, C.blue, 5], ["ball", 36, 16, 10, 10, 16, 0, C.white, 2], ["cyl", -36, 16, 2, 2, 34, 0, C.red], ["box", -18, -32, 20, 8, 6, 0, C.dark]],
    military: [["hall", -26, -16, 30, 20, 11, 0, C.tan], ["hall", 12, -20, 30, 20, 11, 0, C.tan], ["box", 38, 14, 20, 16, 9, 0, C.conc], ["box", -18, 24, 34, 12, 8, 0, C.green], ["box", 4, 6, 7, 7, 22, 0, C.dark], ...row(10, (i) => { const a = i / 10 * 6.283; return ["box", Math.cos(a) * 58, Math.sin(a) * 50, 3, 30, 5, a * -57.300, C.tan]; })],
    harbour: [["box", 6, -44, 104, 17, 10, 4, "#6e2f24"], ["box", -34, -44, 16, 14, 14, 4, C.white, 10], ["box", 24, -44, 40, 13, 5, 4, C.rust, 10], ["box", 0, -26, 120, 12, 3, 0, C.conc], ["box", -34, -18, 5, 5, 44, 0, C.yel], ["box", -34, -34, 4, 46, 4, 0, C.yel, 40], ["box", 34, -18, 5, 5, 44, 0, C.yel], ["box", 34, -34, 4, 46, 4, 0, C.yel, 40], ["box", -30, 22, 46, 26, 13, 0, C.tin], ["box", 34, 26, 36, 22, 10, 0, C.conc], ...row(9, (i) => ["box", -52 + i * 13, 0, 11, 5, 5 + i % 3 * 4.500, i % 2 * 90, [C.red, C.blue, C.yel, C.green, C.rust][i % 5]])],
    fishing: [["box", 0, 0, 62, 7, 2, 0, C.wood, 2], ["box", -18, 14, 7, 28, 2, 0, C.wood, 2], ["box", 18, 14, 7, 28, 2, 0, C.wood, 2], ["box", -22, -9, 14, 11, 9, 0, C.blue, 3], ["box", 4, -10, 16, 12, 10, 0, C.wood, 3], ["box", 27, -8, 12, 10, 8, 0, C.red, 3], ["box", -20, 30, 12, 10, 8, 0, C.tin, 3]],
    ranch: [["box", -10, -8, 28, 17, 10, 0, C.red], ["box", -10, -8, 29, 9, 5, 0, C.dark, 10], ["box", 18, 8, 16, 12, 7, 0, C.wood], ...row(4, (i) => ["box", i < 2 ? 0 : i === 2 ? -34 : 34, i === 0 ? 26 : i === 1 ? -26 : 0, i < 2 ? 68 : 1.500, i < 2 ? 1.500 : 52, 2.500, 0, C.wood])],
    quarry: [["cyl", -6, 0, 17, 17, .5, 0, "#4a3a2c", .2], ["box", 14, 0, 10, 14, 11, 0, C.yel], ["box", 2, 0, 24, 4, 3, 0, C.dark, 10], ["box", -20, 14, 10, 8, 5, 0, C.rust]],
    gas: [["pave", 0, 0, 44, 32], ["box", 8, 6, 24, 14, 1.500, 0, C.red, 7], ["box", -1, 6, 1.500, 1.500, 7, 0, C.white], ["box", 17, 6, 1.500, 1.500, 7, 0, C.white], ["box", -8, -10, 24, 11, 7, 0, C.white]],
    rig: [...[[-24, -18], [24, -18], [-24, 18], [24, 18]].map(([x, z]) => ["cyl", x, z, 4, 4, 22, 0, C.yel]), ["box", 0, 0, 66, 50, 5, 0, C.dark, 22], ["box", -14, -8, 26, 22, 18, 0, C.rust, 27], ["box", 16, 10, 22, 20, 12, 0, C.conc, 27], ["cyl", 20, -14, 3, 3, 42, 0, C.red, 27], ["cyl", -14, 14, 9, 9, 2, 0, C.green, 45]],
    rig2: [...[[-38, -26], [38, -26], [-38, 26], [38, 26]].map(([x, z]) => ["cyl", x, z, 6, 6, 28, 0, C.yel]), ["box", 0, 0, 100, 72, 6, 0, C.dark, 28], ["box", -22, -10, 40, 32, 26, 0, C.rust, 34], ["box", 24, 14, 34, 28, 16, 0, C.conc, 34], ["box", 24, 14, 20, 18, 12, 0, C.tin, 50], ["cyl", 34, -22, 4, 4, 58, 0, C.red, 34], ["cyl", -24, 22, 12, 12, 2, 0, C.green, 60]],
  };
  // The ones that move. Nose along x, sizes in metres and a lot bigger than life
  const MOVERS = {
    cargo: [["box", 0, 0, 270, 44, 17, 0, "#7c2d25", -3], ["box", 122, 0, 34, 30, 20, 0, "#7c2d25", -2], ["box", -4, 0, 262, 38, 2, 0, C.dark, 14], ["box", -104, 0, 30, 34, 44, 0, C.white, 14], ["box", -112, 0, 10, 12, 16, 0, C.red, 58], ["box", -88, 0, 5, 42, 6, 0, C.dark, 48], ...row(18, (i) => ["box", -64 + Math.floor(i / 3) * 29, -12 + i % 3 * 12, 26, 11, 11 + (i * 7) % 3 * 10, 0, [C.blue, C.red, C.yel, C.green, C.rust, C.tin][i % 6], 16])],
    heli: [["box", 6, 0, 58, 20, 20, 0, "#5f6b45", 0], ["box", 38, 0, 16, 16, 13, 0, "#8fb6c4", 1], ["box", -46, 0, 62, 7, 7, 0, "#5f6b45", 10], ["box", -76, 0, 12, 3, 24, 0, "#5f6b45", 10], ["box", -70, 0, 8, 26, 2, 0, "#5f6b45", 12], ["box", 8, 0, 14, 12, 7, 0, C.dark, 20], ["box", 6, 17, 28, 9, 9, 0, C.dark, 2], ["box", 6, -17, 28, 9, 9, 0, C.dark, 2], ["box", 6, 12, 48, 2, 2, 0, C.dark, -8], ["box", 6, -12, 48, 2, 2, 0, C.dark, -8]],
    rotor: [["box", 0, 0, 128, 7, 1.500, 0, "#1c1e20", 0], ["box", 0, 0, 7, 128, 1.500, 0, "#1c1e20", 0], ["cyl", 0, 0, 5, 5, 5, 0, C.dark, -3]],
  };
  const NEAR = 1.45; // drawn a bit bigger than life, or you'd never find them
  function parts(place) {
    const [, kind, u, v, , turn] = place, a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), big = NEAR * (kind.startsWith("rig") || /fishing|gas|quarry|ranch|dome|arctic|military/.test(kind) ? 1.5 : 1);
    return (KINDS[kind] ?? []).map(([shape, x, z, w, d, h = 0, t = 0, col = C.conc, up = 0]) => ({ shape, x: u + (x * c - z * s) * big * M_ / 2, z: v + (x * s + z * c) * big * M_ / 2, w: w * big * M_, d: d * big * M_, h: h * big * M_ * 0.9, a: a + t * Math.PI / 180, col, up: up * big * M_ * 0.9 }));
  }

  function read(hi, ci, more) {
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
    const [rc, rg] = board(N); rg.strokeStyle = "#fff"; for (const [w0, w1, p] of more.rivers) trace(rg, N, p, w0, w1);
    const river = new Uint8Array(L), rp = rg.getImageData(0, 0, N, N).data; for (let i = 0; i < L; i += 1) if (rp[i * 4] > 110) { river[i] = 1; wet[i] = 1; }
    const blur = (a, times) => { let b = new Float32Array(L); for (let k = 0; k < times * 2; k += 1) { const s = k % 2 ? N : 1; for (let i = 0; i < L; i += 1) { const at = (n) => a[i + n * s] ?? a[i]; b[i] = at(-2) * 0.1 + at(-1) * 0.22 + a[i] * 0.36 + at(1) * 0.22 + at(2) * 0.1; } [a, b] = [b, a]; } return a; };
    const dist = (from) => { const a = new Float32Array(L).fill(1e4); for (let i = 0; i < L; i += 1) if (wet[i] === from) a[i] = 0; const go = (i, n, w) => { if (n >= 0 && n < L && a[n] + w < a[i]) a[i] = a[n] + w; }; for (let i = 0; i < L; i += 1) { go(i, i - 1, 1); go(i, i - N, 1); go(i, i - N - 1, 1.41); go(i, i - N + 1, 1.41); } for (let i = L - 1; i >= 0; i -= 1) { go(i, i + 1, 1); go(i, i + N, 1); go(i, i + N + 1, 1.41); go(i, i + N - 1, 1.41); } return a; };
    // the biome of the sea next to a coast is its own coast's, so edges don't turn green
    const spread = (a) => { const w = Float32Array.from(wet, (v) => 1 - v), n = blur(a.map((v, i) => v * w[i]), 4), m = blur(w, 4); return n.map((v, i) => (m[i] > 0.01 ? v / m[i] : 0)); };
    const land = dist(1), sea = dist(0); y = blur(y, 2); de = spread(de); sn = spread(sn);
    if (more.rivers.length) { const keep = wet.slice(); wet.fill(0); river.forEach((v, i) => { wet[i] = v; }); const off = dist(1); wet.set(keep); for (let i = 0; i < L; i += 1) { const k = Math.min(1, off[i] / 26); y[i] *= 0.12 + 0.88 * k * k * (3 - 2 * k); } } // rivers sit in valleys
    const shore = blur(Float32Array.from(land, (v, i) => (wet[i] ? 0.5 - sea[i] : v - 0.5) / 16), 1);
    for (let i = 0; i < L; i += 1) { const s = shore[i]; out[i * 4] = s > 0 ? 0.0015 + Math.min(1, s * 1.4) * 0.007 + y[i] ** 1.6 * 0.125 : Math.max(-0.05, s * 0.03); out[i * 4 + 1] = de[i]; out[i * 4 + 2] = sn[i]; out[i * 4 + 3] = Math.max(-8, Math.min(8, s)); }
    // Level the ground under each monument
    const base = more.places.map(([, , u, v, size]) => {
      if (!size) return 0;
      const cx = u * N, cy = v * N, q = size * N, box = Math.ceil(q * 1.5), each = (f) => { for (let y0 = Math.max(0, Math.floor(cy - box)); y0 < Math.min(N, cy + box); y0 += 1) for (let x0 = Math.max(0, Math.floor(cx - box)); x0 < Math.min(N, cx + box); x0 += 1) f((y0 * N + x0) * 4, Math.hypot(x0 - cx, y0 - cy) / q); };
      let sum = 0, n = 0; each((i, k) => { if (k < 0.8 && out[i + 3] > 0) { sum += out[i]; n += 1; } });
      const flat = n ? Math.max(0.005, sum / n) : 0.0015;
      each((i, k) => { if (out[i + 3] > 0) { const t = Math.max(0, Math.min(1, (1.4 - k) / 0.55)), m = t * t * (3 - 2 * t); out[i] += (flat - out[i]) * m; } });
      return flat;
    });
    return { N, out, base };
  }

  // Night, as a number from 0 to 1, from the clock in game
  const nightAt = (hour) => { if (typeof hour !== "number") return 0; const f = (a, b) => { const k = Math.max(0, Math.min(1, (hour - a) / (b - a))); return k * k * (3 - 2 * k); }; return hour > 12 ? f(18, 20) : 1 - f(5.6, 7.6); };
  let live = null, news = null, tell = null; // news: the newest thing the page was told is going on
  async function show(canvas, { height, colour, detail, extra, pins, lost }) {
    live?.();
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!gl) return false;
    const [hi, ci, more] = await Promise.all([pic(height), pic(colour), Promise.resolve(extra).catch(() => null)]).then(([a, b, c]) => [a, b, { rivers: [], roads: [], dirt: [], places: [], ...c }]);
    if (!canvas.isConnected) return false;
    const make = (vs, fs, keep) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } ["p", "n", "k"].forEach((n, i) => gl.bindAttribLocation(p, i, n)); if (keep) gl.transformFeedbackVaryings(p, [keep], gl.SEPARATE_ATTRIBS); gl.linkProgram(p); const u = {}; return { p, at: (n) => (u[n] ??= gl.getUniformLocation(p, n)) }; };
    const tex = (unit, min, mag) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    const grid = read(hi, ci, more), all = more.places.map(parts); await nap();
    tex(0, gl.LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, grid.N, grid.N, 0, gl.RGBA, gl.FLOAT, grid.out);

    // Roads, tracks and yards in one picture, how tall buildings are in another
    const BN = 2048, [dc, dg] = board(BN), [ec, eg] = board(BN);
    dg.globalCompositeOperation = "lighter";
    more.places.forEach(([, kind, u, v, size]) => { if (!size || kind === "fishing") return; const g = dg.createRadialGradient(u * BN, v * BN, 0, u * BN, v * BN, size * BN); g.addColorStop(0, "#0000ff"); g.addColorStop(0.72, "#0000ff"); g.addColorStop(1, "#000000"); dg.fillStyle = g; dg.fillRect((u - size) * BN, (v - size) * BN, size * 2 * BN, size * 2 * BN); });
    dg.globalCompositeOperation = "lighten"; dg.strokeStyle = "#ff0000"; for (const p of more.roads) trace(dg, BN, p, 0.0042, 0.0042); dg.strokeStyle = "#00ff00"; for (const p of more.dirt) trace(dg, BN, p, 0.0032, 0.0032);
    eg.globalCompositeOperation = "lighten";
    const stamp = (g, b, col) => { g.save(); g.translate(b.x * BN, b.z * BN); g.rotate(b.a); g.fillStyle = col; const w = b.w / 2 * BN, d = b.d / 2 * BN; if (/cyl|ball|cone/.test(b.shape)) { g.beginPath(); g.arc(0, 0, w, 0, 7); g.fill(); } else g.fillRect(-w / 2, -d / 2, w, d); g.restore(); };
    more.places.forEach((p, i) => { if (p[4]) for (const b of all[i]) if (b.shape === "pave") stamp(dg, b, "#ff0000"); else if (b.h > 0.001) stamp(eg, b, `rgb(${Math.min(255, Math.round((b.h + b.up) / 0.06 * 255))},0,0)`); });
    await nap(); for (const [unit, c] of [[3, dc], [4, ec]]) { tex(unit, gl.LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); }

    // The buildings themselves
    const V = [];
    const face = (n, k, ...q) => { for (const j of q.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) V.push(...q[j].slice(0, 3), ...n, ...k, q[j][3]); };
    const raise = (b, low) => {
      if (b.shape === "pave") return;
      const y0 = low + b.up, y1 = y0 + b.h, c = Math.cos(b.a), s = Math.sin(b.a), X = b.x * 2 - 1, Z = b.z * 2 - 1, k = [1, 3, 5].map((j) => (parseInt(b.col.slice(j, j + 2), 16) / 255) ** 2.2);
      const at = (x, z, y) => [X + x * c - z * s, y, Z + x * s + z * c, y - low], dir = (x, z, y = 0) => { const l = Math.hypot(x, y, z) || 1; return [(x * c - z * s) / l, y / l, (x * s + z * c) / l]; };
      const w = b.w / 2, d = b.d / 2, foot = b.up ? y0 : y0 - 0.004;
      if (b.shape === "box") { const q = [[-w, -d], [w, -d], [w, d], [-w, d]]; q.forEach((p, j) => { const n = q[(j + 1) % 4]; face(dir(p[0] + n[0], p[1] + n[1]), k, at(...p, foot), at(...n, foot), at(...n, y1), at(...p, y1)); }); face([0, 1, 0], k, ...q.map((p) => at(...p, y1))); if (b.up) face([0, -1, 0], k, ...q.map((p) => at(...p, y0))); return; }
      const n = b.shape === "hall" ? 8 : 18;
      if (b.shape === "hall") { for (let j = 0; j < n; j += 1) { const [p, q] = [j, j + 1].map((t) => { const g = t / n * Math.PI; return [-Math.cos(g) * d, y0 + Math.sin(g) * b.h, g]; }), m = (p[2] + q[2]) / 2; face(dir(0, -Math.cos(m), Math.sin(m)), k, at(-w, p[0], p[1]), at(w, p[0], p[1]), at(w, q[0], q[1]), at(-w, q[0], q[1])); for (const e of [-1, 1]) face(dir(e, 0), k.map((v) => v * 0.6), at(e * w, 0, y0), at(e * w, p[0], p[1]), at(e * w, q[0], q[1])); } return; }
      const rows = b.shape === "ball" ? 9 : 1;
      for (let j = 0; j < n; j += 1) for (let r0 = 0; r0 < rows; r0 += 1) {
        const [g, e] = [j, j + 1].map((t) => t / n * 6.2832), ring = (t) => (b.shape === "ball" ? [Math.cos((t / rows - 0.35) / 0.65 * 1.571) * w, y0 + (Math.sin((t / rows - 0.35) / 0.65 * 1.571) * 0.65 + 0.35) * b.h] : b.shape === "cone" ? [t ? 0 : w, t ? y1 : y0] : [w, t ? y1 : foot]);
        const [R0, h0] = ring(r0), [R1, h1] = ring(r0 + 1), m = (g + e) / 2, up = (R0 - R1) / Math.max(1e-6, h1 - h0);
        face(dir(Math.cos(m), Math.sin(m), up), k, at(Math.cos(g) * R0, Math.sin(g) * R0, h0), at(Math.cos(e) * R0, Math.sin(e) * R0, h0), at(Math.cos(e) * R1, Math.sin(e) * R1, h1), at(Math.cos(g) * R1, Math.sin(g) * R1, h1));
        if (b.shape === "cyl") face([0, 1, 0], k, at(0, 0, y1), at(Math.cos(g) * w, Math.sin(g) * w, y1), at(Math.cos(e) * w, Math.sin(e) * w, y1));
      }
    };
    all.forEach((list, i) => list.forEach((b) => raise(b, grid.base[i])));
    const still_ = V.length / 10, part = {};
    for (const [name, list] of Object.entries(MOVERS)) { const from = V.length / 10; const big = name === "cargo" ? 1 : 1.7; for (const [shape, ...v] of list) { const [x, z, w, d, h, a, col, up] = v.map((n, i) => (i < 5 || i === 7 ? n * big : n)); raise({ shape, x: x * M_ / 2 + 0.5, z: z * M_ / 2 + 0.5, w: w * M_, d: d * M_, h: h * M_, a: a * Math.PI / 180, col, up: up * M_ || 1e-6 }, 0); } part[name] = [from, V.length / 10 - from]; }
    const town = V.length ? gl.createVertexArray() : null;
    const plane = (n) => { const v = gl.createVertexArray(), pts = new Float32Array((n + 1) ** 2 * 2), idx = new Uint32Array(n * n * 6); for (let y = 0, i = 0; y <= n; y += 1) for (let x = 0; x <= n; x += 1) { pts[i++] = x / n; pts[i++] = y / n; } for (let y = 0, i = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const a = y * (n + 1) + x, b = a + n + 1; idx.set([a, b, a + 1, a + 1, b, b + 1], i); i += 6; } gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); const f = () => { gl.bindVertexArray(v); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); }; f.v = v; f.n = pts.length / 2; return f; };
    const quad = plane(1), small = matchMedia("(pointer: coarse)").matches, mesh = plane(small ? 300 : 420);

    // Paint the ground once, a small square at a time, and let the graphics card finish each one before giving it more.
    // A quick try first says how fast it is, and that decides how sharp the ground gets.
    let gone = false; canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gone = true; live?.(); canvas.classList.remove("up"); lost?.(); });
    const done = () => new Promise((ok) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const look = () => { if (gone || !f || gl.clientWaitSync(f, 0, 0) !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(f); ok(); } else setTimeout(look, 4); }; setTimeout(look, 0); });
    const fb = gl.createFramebuffer(), grounds = make(QUAD, F1), light = make(QUAD, F2);
    const paint = async (q, to, T, x, y, size) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
      gl.viewport(0, 0, T, T); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, size, size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.useProgram(q.p); gl.uniform1i(q.at("A"), 0); gl.uniform1i(q.at("G"), 1); gl.uniform1i(q.at("uMark"), 3); gl.uniform1i(q.at("uTall"), 4); gl.uniform1f(q.at("px"), 1 / T); quad();
      const t = performance.now(); await done(); return performance.now() - t;
    };
    const blank = (unit, T, levels, ...how) => { const t = tex(unit, ...how); gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, T, T); gl.activeTexture(gl.TEXTURE5); return t; };
    const alive = () => !gone && canvas.isConnected;
    const trial = blank(1, 1024, 1, gl.NEAREST, gl.NEAREST), spare = blank(2, 1024, 1, gl.LINEAR, gl.LINEAR);
    await paint(grounds, trial, 1024, 448, 448, 64); await paint(light, spare, 1024, 448, 448, 64); // the first go includes getting ready
    const idle = (await paint(grounds, trial, 1024, 448, 512, 64)) + (await paint(light, spare, 1024, 448, 512, 64)); // waiting takes a moment even when there's nothing to do
    const pace = Math.max(0, (await paint(grounds, trial, 1024, 256, 256, 512)) + (await paint(light, spare, 1024, 256, 256, 512)) - idle);
    gl.deleteTexture(trial); gl.deleteTexture(spare);
    if (!alive()) return !gone;
    if (pace > 1500) { gl.getExtension("WEBGL_lose_context")?.loseContext(); return false; } // too slow for this. The picture stays
    const T = Math.min(detail || (pace > 600 ? 1024 : small || pace > 25 ? 2048 : 4096), gl.getParameter(gl.MAX_TEXTURE_SIZE)), S = pace > 250 ? 128 : pace > 60 ? 256 : 512;
    const one = blank(1, T, 1, gl.NEAREST, gl.NEAREST), skin = blank(2, T, Math.floor(Math.log2(T)) + 1, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
    for (const [q, to] of [[grounds, one], [light, skin]]) for (let y = 0; y < T; y += S) for (let x = 0; x < T; x += S) { await paint(q, to, T, x, y, S); if (!alive()) return !gone; }
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteProgram(grounds.p); gl.deleteProgram(light.p);
    { // corner heights
      const q = make(HV, HF, "high"), b = gl.createBuffer(), t = gl.createTransformFeedback();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, mesh.n * 4, gl.STATIC_COPY); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.useProgram(q.p); gl.uniform1i(q.at("A"), 0); gl.uniform1i(q.at("uMark"), 3); gl.bindVertexArray(mesh.v); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, b);
      gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, mesh.n); gl.endTransformFeedback(); gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0); gl.deleteProgram(q.p); await done(); if (!alive()) return !gone;
    }
    gl.deleteTexture(one); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, skin); gl.generateMipmap(gl.TEXTURE_2D);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic"); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const land = make(VS, FS), water = make(WV, WF), build = town && make(BV, BF), moving = town && make(MV, BF);
    if (town) { gl.bindVertexArray(town); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); [[3, 0], [3, 12], [4, 24]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); }); }

    // Flying to a place, and back out to the whole map
    const aim = { x: 0, y: 0, z: 0, k: 0, to: 0 };
    function fly(p, m) {
      aim.of = p ? m ?? null : aim.of;
      if (p && m) { aim.x = m.at[0]; aim.y = m.at[1]; aim.z = m.at[2]; aim.kind = p[1]; }
      else if (p) { const i = more.places.indexOf(p); aim.x = p[2] * 2 - 1; aim.z = p[3] * 2 - 1; aim.y = grid.base[i]; aim.kind = p[1]; }
      aim.to = p ? 1 : 0; if (still) aim.k = aim.to; push = 0; sorted = 0; pins?.chosen?.(p ?? null); if (still) draw(performance.now());
    }
    show.back = () => fly(null);

    // ---------- What's going on right now ----------
    let dark = nightAt(news?.hour); const hot = new Float32Array(20), out = { cargo: null, heli: null };
    const spin3 = (x, y, z, a) => { const c = Math.sin(a), s = -Math.cos(a); return new Float32Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, y, z, 1]); }; // a: which way it's facing, like a compass
    function movers(use, t, dt) {
      dark += (nightAt(news?.hour) - dark) * (still ? 1 : 1 - Math.exp(-dt * 0.8));
      if (!out.cargo && !out.heli) return;
      use(moving); const put = (name, W) => { gl.uniformMatrix4fv(moving.at("W"), false, W); gl.drawArrays(gl.TRIANGLES, ...part[name]); };
      for (const [kind, m] of Object.entries(out)) {
        if (!m) continue;
        const ease = still ? 1 : 1 - Math.exp(-dt * 0.16); m.x += (m.to[0] - m.x) * ease; m.z += (m.to[1] - m.z) * ease; m.a += Math.atan2(Math.sin(m.to[2] - m.a), Math.cos(m.to[2] - m.a)) * ease;
        if (kind === "cargo") { m.at = [m.x, 0, m.z]; put("cargo", spin3(m.x, Math.sin(t * 0.8) * 0.0008, m.z, m.a)); }
        else { const g = still ? 0.6 : t * 0.42, x = m.x + Math.cos(g) * 0.085, z = m.z + Math.sin(g) * 0.085, y = 0.185 + Math.sin(t * 0.7) * 0.004, a = Math.atan2(-Math.sin(g), -Math.cos(g)); m.at = [x, y, z]; put("heli", spin3(x, y, z, a)); put("rotor", spin3(x + Math.sin(a) * 0.0078, y + 0.028, z - Math.cos(a) * 0.0078, still ? a + 0.6 : t * 19)); }
        m.tag.w = [m.at[0], m.at[1] + 0.055, m.at[2]];
      }
    }
    const write = (x, ...bits) => { const text = bits.map((b) => b.textContent ?? b).join(""); if (x.says === text) return; x.says = text; x.e.replaceChildren(...bits); x.wide = 0; };
    const small_ = (text) => { const e = document.createElement("i"); e.textContent = text; return e; };
    tell = () => {
      const v = news ?? {}, near = (u, w_) => more.places.map((p, i) => [Math.hypot(p[2] - u, p[3] - w_), i]).sort((a, b) => a[0] - b[0])[0] ?? [1, -1];
      for (const [kind, name] of [["cargo", "Cargo Ship"], ["heli", "Patrol Heli"]]) {
        const at = v[kind], m = out[kind];
        if (!at) { if (m) { m.tag.e.remove(); tags.splice(tags.indexOf(m.tag), 1); if (aim.of === m) fly(null); out[kind] = null; } continue; }
        const to = [at[0] * 2 - 1, at[1] * 2 - 1, at[2] * Math.PI / 180];
        if (m) { m.to = to; continue; }
        const n = out[kind] = { x: to[0], z: to[1], a: to[2], to, at: [to[0], 0, to[1]] };
        const e = document.createElement("button"); e.type = "button"; e.textContent = name; e.className = "moving"; e.tabIndex = -1; e.addEventListener("click", () => fly([name, kind, (n.at[0] + 1) / 2, (n.at[2] + 1) / 2], n));
        n.tag = { e, w: [to[0], 0.05, to[1]], on: false }; if (pins) { pins.box.append(e); tags.unshift(n.tag); }
      }
      // Oil rigs being taken, and the places with the most kills
      const heat = pins?.heat ? [...(v.busy ?? []), ...(v.hot ?? []).filter((x) => x[3] >= 3)].reduce((all_, x) => { const had = all_.find((y) => y[0] === x[0]); if (had) had[3] += x[3]; else all_.push([...x]); return all_; }, []).sort((a, b) => b[3] - a[3]) : (v.hot ?? []).filter((x) => x[3] >= 3);
      const mins = Object.fromEntries((v.rigs ?? []).map(([k, until]) => [k === "small" ? "rig" : "rig2", until])), most = Math.max(1, ...heat.map((x) => x[3])), fights = new Map((v.hot ?? []).map((x) => [x[0], x[3]])), kills = new Map(); hot.fill(0);
      heat.slice(0, 5).forEach(([, u, w_, n], i) => { const [far, k] = near(u, w_), p = far < 0.07 ? more.places[k] : null; if (p) kills.set(p, fights.get(heat[i][0]) ?? 0); hot.set([(p ? p[2] : u) * 2 - 1, (p ? p[3] : w_) * 2 - 1, Math.max(0.055, (p?.[4] ?? 0) * 2.3), 0.35 + 0.65 * n / most], i * 4); });
      for (const x of tags) if (x.p) {
        const until = mins[x.p[1]], n = kills.get(x.p), left = Math.max(0, Math.round((until - (pins.now?.() ?? Date.now())) / 1000));
        x.e.classList.toggle("taking", until !== undefined); x.e.classList.toggle("fight", until === undefined && Boolean(n));
        if (until !== undefined) write(x, `${x.p[0]} `, small_(left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "being taken")); else if (n) write(x, `${x.p[0]} `, small_(`${n} kill${n === 1 ? "" : "s"}`)); else write(x, x.p[0]);
      }
      if (still) draw(performance.now());
    };
    const beat = setInterval(() => { if (news?.rigs?.length) tell?.(); }, 1000);
    // Name labels. The big places come first, and one that would sit on another or on the page's words waits its turn
    const RANK = ["launch", "airfield", "power", "outpost", "water", "train", "rig2", "rig", "bandit", "dome", "harbour", "arctic", "military", "fishing", "ranch", "quarry", "gas"];
    const tags = pins ? more.places.map((p, i) => { const e = document.createElement("button"); e.type = "button"; e.textContent = p[0]; e.className = p[1]; e.tabIndex = -1; e.addEventListener("click", () => fly(p)); const top = Math.max(0.012, ...all[i].map((b) => b.up + b.h)) + grid.base[i] + 0.012; return { e, p, says: p[0], w: [p[2] * 2 - 1, top, p[3] * 2 - 1], rank: RANK.indexOf(p[1]), on: false }; }).sort((a, b) => a.rank - b.rank) : [];
    pins?.box.replaceChildren(...tags.map((x) => x.e)); let sorted = 0;
    function label(M, W, H, now) {
      const pick = now - sorted > 250; let taken, off;
      if (pick) { sorted = now; const c = canvas.getBoundingClientRect(); taken = []; for (const el of pins.avoid?.() ?? []) { off = el.getBoundingClientRect(); if (off.width) taken.push([off.left - c.left - 6, off.top - c.top - 6, off.right - c.left + 6, off.bottom - c.top + 14]); } }
      for (const x of tags) {
        const [a, b, d] = x.w, q = M[3] * a + M[7] * b + M[11] * d + M[15], X = ((M[0] * a + M[4] * b + M[8] * d + M[12]) / q * 0.5 + 0.5) * W, Y = (0.5 - (M[1] * a + M[5] * b + M[9] * d + M[13]) / q * 0.5) * H;
        x.wide ||= x.e.offsetWidth; x.e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`;
        if (!pick) continue;
        const r = [X - x.wide / 2 - 5, Y - 40, X + x.wide / 2 + 5, Y + 4], ok = r[0] > 0 && r[2] < W && r[1] > 0 && Y < H * (pins.low ?? 1) && !taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
        if (ok) taken.push(r); if (ok !== x.on) { x.on = ok; x.e.classList.toggle("on", ok); x.e.tabIndex = ok ? 0 : -1; }
      }
    }

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let slow = 0, scale = 1, shown_ = 0, spin = 0.35, tilt = 0.56, push = 0, drag = null, seen = true, on = true, id = 0, last = 0, began = 0;
    const down = (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture?.(e.pointerId); canvas.classList.add("held"); };
    const move = (e) => { if (!drag) return; push = (e.clientX - drag[0]) * 0.004; spin += push; if (e.pointerType === "mouse") tilt = Math.min(1.2, Math.max(0.36, tilt + (e.clientY - drag[1]) * 0.003)); drag = [e.clientX, e.clientY]; if (still) draw(performance.now()); };
    const up = () => { drag = null; canvas.classList.remove("held"); };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
    const eye = new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen && on && !still) { cancelAnimationFrame(id); id = requestAnimationFrame(draw); } }); eye.observe(canvas);
    function draw(now) {
      if (!on || !canvas.isConnected) return stop();
      if (!still && !drag && Math.abs(push) < 0.0005 && Math.abs(aim.to - aim.k) < 0.002 && now - shown_ < 30) { id = requestAnimationFrame(draw); return; } // 30 a second is plenty for a slow turn
      const gap = now - shown_; shown_ = now; if (gap < 400) { slow = slow * 0.9 + (gap > 48 ? 0.1 : 0); if (slow > 0.6 && scale > 0.5) { scale -= 0.17; slow = 0; } }
      began ||= now; const dt = Math.min(80, now - last) / 1000; last = now;
      const dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 1.5) * scale, w = Math.round(canvas.clientWidth * dpr), hgt = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
      if (!drag) { spin += push + (still ? 0 : dt * (aim.to ? 0.06 : 0.035)); push *= 0.94; }
      const k = still ? 1 : Math.min(1, (now - began) / 2600), t = still ? 3 : now / 1000, asp = w / hgt, wide = asp > 1.1;
      if (aim.of && aim.to) { const g = still ? 1 : 1 - Math.exp(-dt * 4); ["x", "y", "z"].forEach((n_, i) => { aim[n_] += (aim.of.at[i] - aim[n_]) * g; }); }
      if (!still) aim.k += (aim.to - aim.k) * (1 - Math.exp(-dt * 3.2)); const near = aim.k * aim.k * (3 - 2 * aim.k), whole = wide ? 2.62 : 2.9 / Math.max(0.5, asp) ** 0.5, close = /launch|airfield|power|outpost/.test(aim.kind) ? 0.62 : /rig|train|water|harbour|cargo|heli/.test(aim.kind) ? 0.5 : 0.4;
      const far = (whole * (pins?.centre && wide ? 0.86 : 1) + (close * (wide ? 1 : 1.5) - whole) * near) , f = 1 / Math.tan(0.33), n = 0.05, z = 14;
      const P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, (pins?.centre ? -0.02 : wide ? 0.13 : -0.16) * (1 - near), (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); // moves the island out from behind the words
      const c = Math.cos(tilt), s = Math.sin(tilt), a = Math.cos(spin), b = Math.sin(spin);
      const M = mul(P, mul(new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, -far, 1]), mul(new Float32Array([a, 0, -b, 0, 0, 1, 0, 0, b, 0, a, 0, 0, 0, 0, 1]), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -aim.x * near, -aim.y * near, -aim.z * near, 1]))));
      const E = [-b * c * far + aim.x * near, s * far + aim.y * near, a * c * far + aim.z * near];
      gl.viewport(0, 0, w, hgt); gl.clearColor(0.0275, 0.047, 0.1255, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const use = (q) => { gl.useProgram(q.p); gl.uniform1i(q.at("A"), 0); gl.uniform1i(q.at("C"), 2); gl.uniform1i(q.at("uMark"), 3); gl.uniformMatrix4fv(q.at("M"), false, M); gl.uniform3fv(q.at("eye"), E); gl.uniform1f(q.at("t"), t); gl.uniform1f(q.at("night"), dark); };
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); use(water); quad();
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); use(land); gl.uniform4fv(land.at("hot"), hot); gl.uniform3f(land.at("beam"), out.heli?.at[0] ?? 0, out.heli?.at[2] ?? 0, out.heli ? 0.12 + 0.88 * dark : 0); mesh();
      if (town) { gl.disable(gl.BLEND); use(build); gl.bindVertexArray(town); gl.drawArrays(gl.TRIANGLES, 0, still_); movers(use, t, dt); }
      if (tags.length && k > 0.3) label(M, canvas.clientWidth, canvas.clientHeight, now);
      if (!still && seen) id = requestAnimationFrame(draw);
    }
    function stop() { on = false; clearInterval(beat); tell = null; cancelAnimationFrame(id); eye.disconnect(); if (live === stop) live = null; gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    live = stop; tell(); draw(performance.now()); canvas.classList.add("up");
    return true;
  }
  return { show, live: (v) => { news = v; tell?.(); } };
})();
