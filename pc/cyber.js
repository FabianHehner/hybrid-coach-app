// Der Körper im Kopfbereich: vorgerenderte Ansichten (Blender/Cycles, tools/render/), live gemischt.
// Jede Ansicht liegt in Ebenen vor: a = Grundbild, b = Glut (Muskeln | Nerven | übriges | Maske und Tiefe), c = Muskelgruppe je Pixel.
// Der Shader tönt trainierte Muskeln blau (je mehr Sätze, desto satter), lässt Nerven feuern und das Herz im Ruhepuls schlagen.
// Für hellen Grund gebaut: Farben decken über den Alphakanal, statt Licht zu addieren.
// Zwischen zwei Ansichten wird über die Tiefe verschoben, deshalb dreht sich der Körper weich.
const N = 48, STEP = 360 / N, ASP = 640 / 1500, CAM = { d: 5.75, h: .98, t: .875, f: 18 / 110 }, RAD = Math.PI / 180;
const wrap = (a) => ((a % 360) + 540) % 360 - 180;

const GEO = `#version 300 es
precision highp float; precision highp int;
const float D=${CAM.d}, CH=${CAM.h}, F=${CAM.f}, ASP=${ASP}; const float P=${Math.atan2(CAM.h - CAM.t, CAM.d)};`;
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;

// Gemeinsamer Teil: Probe einer Stelle im Körper → Grundbild, Glut, Maske
const BODY = `${GEO}
in vec2 v; out vec4 o;
uniform sampler2D a0,b0,c0,a1,b1,c1; uniform vec2 yaw; uniform float to, mixw, time, beat, scan, nerv, fire, sweep; uniform float lv[12], lo[12]; uniform int hot; uniform vec4 box; // Körperrahmen in uv: x, y (oben), Breite, Höhe
float ex(float x,float r){ return pow(x,2.2)*r; }
float gray(sampler2D t, vec2 u, float k){ vec2 h=vec2(textureSize(t,0)); float w=640./2240.; return texture(t, vec2((clamp(u.x,.002,.998)+k)*w, u.y)).r; }
float maskAt(sampler2D t, vec2 u){ return texture(t, vec2((1920.+clamp(u.x,.005,.995)*320.)/2240., clamp(u.y,.002,.996)*.5)).r; }
float depthAt(sampler2D t, vec2 u){ return texture(t, vec2((1920.+clamp(u.x,.005,.995)*320.)/2240., .5+clamp(u.y,.004,.996)*.5)).r*1.5+5.; }
vec3 unproj(vec2 u, float z){ vec2 n=vec2((u.x*2.-1.)*ASP, 1.-u.y*2.)*F*z; float c=cos(P), s=sin(P); return vec3(n.x, -D+z*c+n.y*s, CH-z*s+n.y*c); }
vec2 proj(vec3 q){ float c=cos(P), s=sin(P); vec3 r=q-vec3(0.,-D,CH); float z=r.y*c-r.z*s, y=r.y*s+r.z*c; return vec2(r.x/(F*z)/ASP*.5+.5, .5-y/(F*z)*.5); }
vec3 turn(vec3 q, float d){ float c=cos(d), s=sin(d); return vec3(q.x*c+q.y*s, -q.x*s+q.y*c, q.z); }
vec2 warp(sampler2D b, vec2 q, float d, out vec3 w){ vec2 u=q; vec3 L; for(int i=0;i<3;i++){ L=unproj(u, depthAt(b,u)); u+=q-proj(turn(L,d)); } w=L; return u; }
// Stärke des Muskels und ob er hier sichtbar ist. Beim Umschalten wandert der neue Stand von den Füßen zum Kopf.
vec2 level(sampler2D t, vec2 u, float y){ ivec2 s=textureSize(t,0); vec2 f=u*vec2(s)-.5; ivec2 i=ivec2(floor(f)); f=fract(f); vec2 r=vec2(0.); float k=smoothstep(sweep+.02,sweep-.02,y);
  for(int j=0;j<2;j++) for(int x=0;x<2;x++){ vec4 c=texelFetch(t,clamp(i+ivec2(x,j),ivec2(0),s-1),0); int g=clamp(int(c.r*255.+.5),0,11); float l=mix(lo[g],lv[g],k); if(hot>0) l = g==hot ? max(l,.55)+.2 : l*.3; r+=vec2(l,c.g)*(x==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y); } return r; }
float hash(vec3 q){ return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5453); }
void probe(sampler2D a, sampler2D b, sampler2D c, vec2 q, float from, out vec3 base, out vec3 em, out float al){
  float d=to-from; vec3 L; vec2 u=warp(b,q,d,L); vec3 w=turn(L,-from);           // Weltpunkt: gleich in jeder Ansicht
  vec2 k=step(vec2(0.),u)*step(u,vec2(1.)); float on=k.x*k.y; vec4 t0=texture(a,u); al=t0.a*on;
  base=pow(t0.rgb,vec3(2.2))*2.5*on;
  float m=ex(gray(b,u,0.),3.), n=ex(gray(b,u,1.),2.), g=ex(gray(b,u,2.),2.5), y=1.-q.y;
  // Muskeln: natürlich → silberblau → sattes Blau, die Fasern bleiben sichtbar
  vec2 lm=level(c,u,y); float l=min(lm.x,1.15), mk=lm.y*min(1.,l/.2), lum=dot(base,vec3(.30,.55,.15)), t=clamp((l-.12)/.75,0.,1.), band=exp(-pow((y-sweep)*34.,2.))*step(sweep,1.1);
  base=mix(base, lum*mix(vec3(.80,1.,1.28),vec3(.09,.46,1.75),t)*(.62+.75*min(m,1.2))+pow(m,2.2)*l*vec3(.10,.26,.45), mk);
  base+=lm.y*band*vec3(.12,.42,.85)*al; em=vec3(.03,.28,1.)*(mk*t*t*.55+lm.y*band*.8);
  // Nerven: Signale laufen vom Kopf über die Wirbelsäule in Arme und Beine
  float s=abs(w.x)+.9*abs(w.z-1.25)+.05*sin(w.x*31.+w.z*17.), p=0.; if(w.z>1.42) s=(1.7-w.z)*.5;
  for(int i=0;i<3;i++){ float f=float(i); p+=pow(max(0.,sin(6.2832*(s*(1.1+.37*f)-time*(.36+.11*f)*nerv+f*.31))),60.); }
  p=min(p,1.)*fire; n=clamp(n*.9,0.,1.); base=mix(base, mix(vec3(.02,.19,.92),vec3(.30,.85,1.6),p)*al, n); em+=n*p*vec3(.05,.5,1.)*1.3;
  // Herz im Takt des Ruhepulses, Hirn mit einzelnen feuernden Zellen
  float hr=smoothstep(.13,.05,length(w.xz-vec2(.05,1.29)))*step(w.y,.02), br=smoothstep(1.595,1.625,w.z);
  base+=g*hr*vec3(.62,.05,.06)*(.25+1.1*beat); em+=g*hr*vec3(.9,.10,.14)*beat*.9;
  if(br>0.){ vec3 q3=floor(w*62.), c3=fract(w*62.)-.5; float r=hash(q3), tt=fract(time*(.2+r*.4)+r*7.), sp=step(.55,hash(q3+7.))*exp(-tt*6.)*smoothstep(.5,.0,length(c3))*fire*br*min(1.,g*6.); base=mix(base,vec3(.05,.45,1.5)*al,sp*.8); em+=sp*vec3(.05,.45,1.); }
  em*=on;
}
void body(vec2 uv, out vec3 base, out vec3 em, out float al){
  vec2 q=(uv-box.xy)/box.zw; base=vec3(0.); em=vec3(0.); al=0.; if(q.x<-.02||q.x>1.02||q.y<-.01||q.y>1.01) return;
  vec3 b,e; float a; probe(a0,b0,c0,q,yaw.x,base,em,al);
  if(mixw>.001){ probe(a1,b1,c1,q,yaw.y,b,e,a); base=mix(base,b,mixw); em=mix(em,e,mixw); al=mix(al,a,mixw); }
  // Aufbau beim Laden: Lichtlinie von den Füßen zum Kopf
  float y=1.-q.y, r=smoothstep(scan+.004,scan-.012,y); base*=r; em*=r; al*=r; if(scan<1.02) em+=vec3(.05,.45,1.)*exp(-pow((y-scan)*260.,2.))*maskAt(b0,q)*1.6;
}`;
const TONE = `vec3 tone(vec3 x){ x=max(x,0.)*1.05; x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); return mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x)); }`;
const FS_EM = `${BODY} void main(){ vec3 b,e; float a; body(vec2(v.x,1.-v.y),b,e,a); o=vec4(min(e,vec3(1.6)),1.); }`;
const FS_BLUR = `${GEO} in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 dir; void main(){ vec3 c=texture(t,v).rgb*.16; float w[6]=float[6](.146,.117,.082,.05,.027,.012); for(int i=0;i<6;i++){ vec2 d=dir*(float(i)*1.6+1.2); c+=(texture(t,v+d).rgb+texture(t,v-d).rgb)*w[i]; } o=vec4(c,1.); }`;
const FS = `${BODY} uniform sampler2D glow, wide; uniform vec2 res; ${TONE}
void main(){ vec2 uv=vec2(v.x,1.-v.y); vec3 b,e; float a; body(uv,b,e,a); vec3 c=tone(b/max(a,.004))*a;
  // Spiegelung im Boden
  float fl=box.y+box.w*.978; if(uv.y>fl){ vec3 b2,e2; float a2; vec2 m=vec2(uv.x+(hash(vec3(floor(uv*res),1.))-.5)*.004,2.*fl-uv.y); body(m,b2,e2,a2); float f=exp(-(uv.y-fl)/box.w*20.)*.30*(1.-a); c+=tone(b2/max(a2,.004))*a2*f; a+=a2*f; }
  // Schein: blauer Hauch über der Seite, deckend gemischt
  vec3 g=texture(glow,v).rgb*.30+texture(wide,v).rgb*.55; float ga=clamp(max(g.r,max(g.g,g.b))*.75,0.,.6); vec3 gc=g/max(max(g.r,max(g.g,g.b)),.001);
  c=c*(1.-ga*.35)+mix(gc,vec3(1.),.12)*ga*(1.-a*.65); a=a+(1.-a)*ga; o=vec4(min(c,vec3(a)),a); }`;

export async function cyber(host, { levels, rhr = 55, ready = .7, onHover, onYaw, onPick, base = "body-img/", image, quality }) {
  const cv = document.createElement("canvas"), gl = cv.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("kein WebGL2");
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q.replace("[0]", "")] = gl.getUniformLocation(p, q); } return { p, u }; };
  const PE = prog(FS_EM), PB = prog(FS_BLUR), PF = prog(FS);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const tex = (img, one, near) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); one ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const fbo = () => ({ t: gl.createTexture(), f: gl.createFramebuffer(), w: 0, h: 0 }), E = [fbo(), fbo(), fbo(), fbo()];
  const sizeFbo = (q, w, h) => { if (q.w === w && q.h === h) return; q.w = w; q.h = h; gl.bindTexture(gl.TEXTURE_2D, q.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q.t, 0); };

  // ---- Ansichten: erst die Vorderseite, der Rest im Hintergrund. Komprimiert im Speicher, als Textur nur die zuletzt gezeigten.
  const name = (i) => (i % 24 ? "F" : "H") + String(i).padStart(2, "0"), blobs = new Map(), live = new Map(), busy = new Map(); let tick = 0;
  const get = async (i) => { if (!blobs.has(i)) blobs.set(i, Promise.all(["a", "b", "c"].map(async (k) => { if (image) return image(name(i) + k); const r = await fetch(`${base}${name(i)}${k}.webp`); if (!r.ok) throw new Error(`${name(i)}${k}: ${r.status}`); return r.blob(); })).catch((e) => { blobs.delete(i); throw e; })); return blobs.get(i); };
  const opt = { premultiplyAlpha: "none", colorSpaceConversion: "none" }, c2 = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const load = (i) => { if (live.has(i)) { live.get(i).at = ++tick; return Promise.resolve(); } if (!busy.has(i)) busy.set(i, (async () => { const im = await Promise.all((await get(i)).map((b) => createImageBitmap(b, opt)));
    live.set(i, { a: tex(im[0]), b: tex(im[1], true), c: tex(im[2], false, true), id: im[2], at: ++tick }); im[0].close(); im[1].close();
    if (live.size > 14) { const [k, q] = [...live].filter(([k]) => k !== 0 && k !== 24).sort((x, y) => x[1].at - y[1].at)[0]; ["a", "b", "c"].forEach((n) => gl.deleteTexture(q[n])); q.id.close(); live.delete(k); } })().finally(() => busy.delete(i))); return busy.get(i); };
  await load(0);
  let all = false; (async () => { const order = [24]; for (let k = 1; k < 24; k++) order.push(k, N - k); for (let i = 0; i < order.length; i += 4) await Promise.all(order.slice(i, i + 4).map((q) => get(q).catch(() => {}))); all = true; })();

  // ---- Zustand
  let yaw = 0, goal = 0, vel = 0, px = 0, py = 0, sway = 0, drag = null, seen = true, raf = 0, last = 0, t0 = 0, q = quality || Math.min(devicePixelRatio || 1, 2), pace = .016, since = 0, tried = null, fixed = false, lazy = false, hot = -1, cw = 0, ch = 0; let sweep = 2; const lv = new Float32Array(12), lo = new Float32Array(12), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const setLevels = (xs) => { lo.set(sweep > .5 ? lv : lo); lv.fill(0); xs.forEach((x, i) => { lv[i + 1] = x; }); sweep = still ? 2 : -.05; last = performance.now(); wake(); };
  setLevels(levels); host.append(cv); cv.setAttribute("aria-hidden", "true");
  // Rahmen des Körpers im Element. zoom.k: 0 = ganzer Körper, 1 = herangefahren an zoom.at
  const zoom = { k: 0, on: false, at: [0, 0, 1], f: 1 }, rest = () => { const h = ch * .955, w = h * ASP; return [(cw - w) / 2, ch * .004, w, h]; };
  const spot = ([x, y, z], b, a = yaw + sway) => { const r = a * RAD, c = Math.cos(r), s = Math.sin(r), X = x * c + y * s, Y = -x * s + y * c, P = Math.atan2(CAM.h - CAM.t, CAM.d), dy = Y + CAM.d, dz = z - CAM.h, D = dy * Math.cos(P) - dz * Math.sin(P), u = dy * Math.sin(P) + dz * Math.cos(P); return [b[0] + (X / (CAM.f * D) / ASP * .5 + .5) * b[2], b[1] + (.5 - u / (CAM.f * D) * .5) * b[3], Y]; };
  const box = () => { const b = rest(), k = zoom.k * zoom.k * (3 - 2 * zoom.k); if (k < .0005) return b; const p = spot(zoom.at, b, Math.round((yaw + sway) / 180) * 180), f = Math.exp(Math.log(zoom.f) * k), q = (f - 1) / Math.max(1e-6, zoom.f - 1) * zoom.f / f, tx = p[0] + (cw * .5 + (p[0] - cw * .5) * zoom.f * .75 - p[0]) * q, ty = p[1] + (ch * .46 - p[1]) * q; return [tx - (p[0] - b[0]) * f, ty - (p[1] - b[1]) * f, b[2] * f, b[3] * f]; };
  // Punkt im Körper (Meter, Blender-Achsen) → Stelle im Element
  const point = (p) => { const q = spot(p, box()); return { x: q[0], y: q[1], front: q[2] < .02 }; };
  const nearest = (i) => { for (let k = 0; k <= 24; k++) for (const j of [(i + k) % N, (i - k + N) % N]) if (live.has(j)) return j; return 0; };

  function draw(now) {
    raf = 0; const gap = (now - last) / 1000 || .016, dt = Math.min(.05, gap); last = now; t0 += Math.min(.25, gap);
    if (!drag) { if (Math.abs(vel) > 4) { yaw += vel * dt; vel *= Math.exp(-dt * 3.2); goal = yaw; if (Math.abs(vel) <= 4) { const n = Math.round(yaw / 180) * 180; if (Math.abs(yaw - n) < 32) goal = n; } } else yaw += (goal - yaw) * (1 - Math.exp(-dt * 5)); }
    zoom.k += Math.sign((zoom.on ? 1 : 0) - zoom.k) * Math.min(Math.abs((zoom.on ? 1 : 0) - zoom.k), still ? 1 : gap * 1.5);
    sway += ((still ? 0 : px * 3.2) - sway) * (1 - Math.exp(-dt * 4)); if (sweep < 1.2 && t0 > .9) sweep += Math.min(.2, gap) * 1.25;
    const a = ((yaw + sway) % 360 + 360) % 360, f = a / STEP, i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, fr = f - Math.floor(f);
    load(i0).catch(() => {}); if (fr > .22) load(i1).catch(() => {}); if (Math.abs(vel) > 20 || drag) load((i0 + (vel < 0 ? N - 1 : 2)) % N).catch(() => {});
    let A = live.has(i0) ? i0 : live.has(i1) ? i1 : nearest(i0), B = live.has(i1) ? i1 : A, w = A === i0 && B === i1 ? Math.min(1, Math.max(0, (fr - .3) / .4)) : 0; w = w * w * (3 - 2 * w); if (w > .999) { A = B; w = 0; }
    const FA = live.get(A), FB = live.get(B); FA.at = FB.at = ++tick; const from = (i) => (a + wrap(i * STEP - a)) * RAD;
    const Q = quality || Math.min(q, Math.sqrt(3.6e6 / (cw * ch))), W = Math.max(2, Math.round(cw * Q)), H = Math.max(2, Math.round(ch * Q)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g4 = [W >> 2, H >> 2], g8 = [W >> 4, H >> 4]; sizeFbo(E[0], ...g4); sizeFbo(E[1], ...g4); sizeFbo(E[2], ...g8); sizeFbo(E[3], ...g8);
    const b = box(), T = (now / 1000) % 600, bp = (T * rhr / 60) % 1, beat = Math.exp(-bp * 9) + .55 * Math.exp(-Math.pow((bp - .28) * 14, 2)), scan = still ? 2 : Math.min(2, t0 / 1.5);
    const use = (P, out, w2, h2) => { gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.viewport(0, 0, w2, h2); }, bind = (P, n, unit, t) => { if (!P.u[n]) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[n], unit); };
    const set = (P) => { bind(P, "a0", 0, FA.a); bind(P, "b0", 1, FA.b); bind(P, "c0", 2, FA.c); bind(P, "a1", 3, FB.a); bind(P, "b1", 4, FB.b); bind(P, "c1", 5, FB.c); const u = P.u; gl.uniform2f(u.yaw, from(A), from(B)); gl.uniform1f(u.to, a * RAD); gl.uniform1f(u.mixw, w); gl.uniform1f(u.time, still ? 0 : T); gl.uniform1f(u.beat, still ? .4 : beat); gl.uniform1f(u.scan, scan); gl.uniform1f(u.nerv, .7 + ready * .6); gl.uniform1f(u.fire, .35 + ready); gl.uniform1fv(u.lv, lv); gl.uniform1fv(u.lo, lo); gl.uniform1f(u.sweep, sweep); gl.uniform1i(u.hot, hot + 1); gl.uniform4f(u.box, b[0] / cw, b[1] / ch, b[2] / cw, b[3] / ch); };
    use(PE, E[0].f, ...g4); set(PE); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const blur = (src, dst, dx, dy) => { use(PB, dst.f, dst.w, dst.h); bind(PB, "t", 0, src.t); gl.uniform2f(PB.u.dir, dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 3); }, r = ch / 900;
    blur(E[0], E[1], r * 1.1 / cw, 0); blur(E[1], E[0], 0, r * 1.1 / ch); blur(E[0], E[2], r * 7 / cw, 0); blur(E[2], E[3], 0, r * 7 / ch);
    use(PF, null, W, H); set(PF); bind(PF, "glow", 6, E[0].t); bind(PF, "wide", 7, E[3].t); gl.uniform2f(PF.u.res, cw, ch); gl.drawArrays(gl.TRIANGLES, 0, 3);
    onYaw?.(yaw + sway, point, zoom.k);
    // Zu langsam → Auflösung runter. Hilft das nicht (Bildschirm mit 30 Hz), wieder rauf. Ohne Grafikkarte nur noch auf Eingaben zeichnen.
    if (!quality && !lazy && gap < 1) { pace += (gap - pace) * .08; if (++since > 45) { if (tried && pace > tried.pace * .85 && pace < .06) { q = tried.q; fixed = true; tried = null; since = 0; } else if (!fixed && pace > .026 && q > .6) { tried = { q, pace }; q = Math.max(.6, q * .75); since = 0; } else if (pace > .14) lazy = true; } }
    if (seen && !document.hidden && (!lazy || drag || t0 < 2 || sweep < 1.2 || Math.abs(goal - yaw) > .2 || Math.abs(vel) > 4 || (zoom.k !== 0 && zoom.k !== 1))) wake();
  }
  function wake() { if (!raf && seen && cw && !document.hidden) raf = requestAnimationFrame(draw); }
  const size = () => { const r = host.getBoundingClientRect(); cw = r.width; ch = r.height; wake(); }; new ResizeObserver(size).observe(host); size();
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; last = performance.now(); wake(); }).observe(host); document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); });
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { px = Math.max(-1, Math.min(1, (e.clientX / innerWidth - .5) * 2)); } }, { passive: true });

  // ---- Bedienung: ziehen dreht, Zeigen auf einen Muskel nennt ihn
  const pickAt = (e) => { const r = cv.getBoundingClientRect(), b = box(), u = (e.clientX - r.left - b[0]) / b[2], v = (e.clientY - r.top - b[1]) / b[3], a = yaw + sway, i = nearest(((Math.round(a / STEP) % N) + N) % N), d = live.get(i)?.id; if (!d || u < 0 || u > 1 || v < 0 || v > 1) return -1; c2.canvas.width = c2.canvas.height = 1; c2.drawImage(d, Math.floor(u * d.width), Math.floor(v * d.height), 1, 1, 0, 0, 1, 1); const p = c2.getImageData(0, 0, 1, 1).data; return p[1] > 100 ? p[0] - 1 : -1; };
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw, t: e.timeStamp, lx: e.clientX }; vel = 0; cv.setPointerCapture(e.pointerId); onHover?.(-1); });
  cv.addEventListener("pointermove", (e) => { if (drag) { const n = drag.yaw - (e.clientX - drag.x) * .42, dt = Math.max(1, e.timeStamp - drag.t) / 1000; vel = vel * .6 - (e.clientX - drag.lx) * .42 / dt * .4; drag.t = e.timeStamp; drag.lx = e.clientX; yaw = goal = n; wake(); } else { const i = pickAt(e); if (i !== hot) { hot = i; wake(); } onHover?.(i, e); cv.style.cursor = i >= 0 ? "pointer" : "grab"; } });
  const up = () => { if (!drag) return; drag = null; if (Math.abs(vel) < 25) { vel = 0; const n = Math.round(yaw / 180) * 180; goal = Math.abs(yaw - n) < 25 ? n : yaw; } vel = Math.max(-420, Math.min(420, vel)); wake(); };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("pointerleave", () => { hot = -1; onHover?.(-1); wake(); });
  cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); host.classList.add("lost"); });
  return { setLevels, point, look: (at, f = 2.4) => { zoom.on = !!at; if (at) { if (zoom.k < .05) { zoom.at = at; zoom.f = f; } else if (zoom.at !== at) { zoom.k = 0; zoom.at = at; zoom.f = f; } goal = Math.round(yaw / 360) * 360; vel = 0; } last = performance.now(); wake(); }, highlight: (i) => { hot = i; wake(); }, face: (back) => { const n = Math.round(yaw / 360) * 360; goal = back ? n + (yaw >= n ? 180 : -180) : n; vel = 0; wake(); }, get back() { return Math.abs(wrap(goal)) > 90; }, get q() { return q; }, get loaded() { return all; }, jump: (y) => { yaw = goal = y; wake(); } };
}
