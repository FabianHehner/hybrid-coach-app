// Trainingsfokus als Glasblöcke: Wochen × Reiz. Höhe je Reihe gegen die stärkste Woche dieser Reihe,
// sonst verschwänden 10 min Sprint neben 5 h Grundlage. Gezeichnet wird nur, wenn sich etwas ändert.
const VERT = `attribute vec3 tint; attribute float amt; attribute float sel; varying vec3 vP, vN, vS, vC; varying float vA, vSel, vW;
void main(){ vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vP=(position+.5)*vS; vN=normal; vC=tint; vA=amt; vSel=sel; vec4 w=instanceMatrix*vec4(position,1.); vW=w.y; gl_Position=projectionMatrix*modelViewMatrix*w; }`;
const FRAG = `precision highp float; varying vec3 vP, vN, vS, vC; varying float vA, vSel, vW; uniform float mirror; uniform vec3 eye;
void main(){ vec3 a=abs(vN), e=min(vP,vS-vP); vec2 t = a.y>.5 ? e.xz : a.x>.5 ? e.yz : e.xy; float d=min(t.x,t.y), top=step(.5,vN.y), h=vP.y/max(vS.y,.001);
  float px=fwidth(d)+.0004, line=1.-smoothstep(.016,.016+px*1.2,d), inner=(1.-smoothstep(.016,.016+px*1.2+.030,d))*(1.-line);
  vec3 L=normalize(vec3(.35,.8,.6)); float dif=.55+.45*max(0.,dot(vN,L)); float side=a.x>.5?.74:1.;
  vec3 c=mix(vC,vec3(1.),.40-.30*h)*(.80+.20*dif)*side; c=mix(c,vC*.55,inner*.45); c=mix(c,vec3(1.),line*.92); float al=.80+.16*h+line*.2;
  if(top>.5){ float g=clamp(1.-(vP.x/vS.x+vP.z/vS.z)*.5,0.,1.); c=mix(vC,vec3(1.),.08+.30*g); c=mix(c,vC*.6,inner*.4); c=mix(c,vec3(1.),line*.95); al=.98; }
  float plan=step(vA,.5)*step(.001,vA); c=mix(c,vec3(1.),plan*.52*(1.-line)); c=mix(c,vC,plan*line*.75); al=mix(al,min(1.,al*.86+line*.3),plan);
  float k=min(1.,vSel), up=max(0.,vSel-1.); c=mix(vec3(.90,.93,.96),c,mix(.30,1.,k)); c=mix(c,vC,up*.5); al*=mix(.30,1.,k); al*=step(.001,vA)*.96+.04; if(mirror>.5){ al*=.22*exp(-(vS.y-vP.y)*1.9)*step(.03,vS.y-.03); }
  gl_FragColor=vec4(c*al,al); }`;

// Gezeichnet wird mit doppelter Auflösung des Bildschirms und dann verkleinert: scharfe Kanten auch auf Monitoren ohne Skalierung.
// Grenze 9 Mio. Pixel, es gibt keine Dauerschleife, deshalb kostet das nur beim Drehen.
const sharp = (w, h) => Math.min(Math.max(2, (devicePixelRatio || 1) * 2), 4, Math.sqrt(9e6 / Math.max(1, w * h)));

export function focus3d(THREE, host, { weeks, rows, max: top, onHover }) {
  const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); R.setClearColor(0, 0); R.outputColorSpace = THREE.LinearSRGBColorSpace;   // Farben direkt in sRGB, wie im CSS
  host.prepend(R.domElement); const cv = R.domElement; cv.setAttribute("aria-hidden", "true");
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100), W = weeks.length, N = W * rows.length, DZ = 1.32, BW = .74; let HMAX = 3.4;
  const css = getComputedStyle(document.documentElement), col = (v) => { const c = new THREE.Color(); c.setStyle(css.getPropertyValue(v).trim(), THREE.LinearSRGBColorSpace); return [c.r, c.g, c.b]; };
  const max = top || rows.map((r) => Math.max(1, ...weeks.map((w) => w.v[r.k]))), rel = (i, j) => weeks[i].v[rows[j].k] / max[j], X = (i) => i - (W - 1) / 2, Z = (j) => (j - (rows.length - 1) / 2) * DZ;
  // Reihenfolge der Dreiecke: abgewandte Seiten zuerst, damit das Glas ohne Sortieren stimmt
  const box = new THREE.BoxGeometry(1, 1, 1), ix = [...box.index.array], f = (n) => ix.slice(n * 6, n * 6 + 6); box.setIndex([...f(3), ...f(5), ...f(1), ...f(0), ...f(4), ...f(2)]);   // unten, hinten, links, rechts, vorn, oben
  const mat = (mirror) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { mirror: { value: mirror }, eye: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mk = (m) => { const g = box.clone(), q = new THREE.InstancedMesh(g, mat(m), N); g.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("amt", new THREE.InstancedBufferAttribute(new Float32Array(N), 1)); g.setAttribute("sel", new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1), 1)); q.frustumCulled = false; sc.add(q); return q; };
  // Boden: feine Linien, darunter das Spiegelbild
  const line = []; for (let i = 0; i <= W; i++) line.push(X(i) - .5, 0, Z(0) - DZ / 2, X(i) - .5, 0, Z(rows.length - 1) + DZ / 2); for (let j = 0; j <= rows.length; j++) line.push(X(0) - .5, 0, Z(j) - DZ / 2, X(W - 1) + .5, 0, Z(j) - DZ / 2);
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(line, 3)), new THREE.LineBasicMaterial({ color: 0x1E3A62, transparent: true, opacity: .16, depthTest: false }));
  const mir = mk(1), main = mk(0); mir.renderOrder = 0; grid.renderOrder = 1; main.renderOrder = 2; sc.add(grid);
  const tint = rows.map((r) => col(r.color)), grow = new Float32Array(N), sel = new Float32Array(N).fill(1); let order = [...Array(N).keys()], hot = null, yaw = -.56, goal = -.56, drag = null, t0 = 0, raf = 0, seen = false, cw = 0, ch = 0;
  const M = new THREE.Matrix4(), PITCH = .56, v = new THREE.Vector3();
  const place = () => {
    const c = Math.cos(yaw), s = Math.sin(yaw), depth = (n) => { const i = n % W, j = (n / W) | 0; return X(i) * -s + Z(j) * c; }; order.sort((a, b) => depth(a) - depth(b));
    order.forEach((n, k) => { const i = n % W, j = (n / W) | 0, a = rel(i, j) * grow[n], h = Math.max(.035, a * HMAX), sm = 1;
      M.makeScale(BW, h, BW * 1.15).setPosition(X(i), h / 2, Z(j)); main.setMatrixAt(k, M); M.makeScale(BW, h, BW * 1.15).setPosition(X(i), -h / 2, Z(j)); mir.setMatrixAt(k, M);
      for (const q of [main, mir]) { q.geometry.attributes.tint.setXYZ(k, ...tint[j]); q.geometry.attributes.amt.setX(k, rel(i, j) > 0 ? (weeks[i].ahead ? .3 : 1) : 0); q.geometry.attributes.sel.setX(k, sel[n] * sm); } });
    for (const q of [main, mir]) { q.instanceMatrix.needsUpdate = true; for (const a of ["tint", "amt", "sel"]) q.geometry.attributes[a].needsUpdate = true; }
  };
  const labels = document.createElement("div"); labels.className = "lab3"; host.append(labels); const rowL = rows.map((r) => { const n = document.createElement("span"); n.className = "row"; n.innerHTML = `<i style="background:var(${r.color})"></i>${r.label}`; labels.append(n); return n; }), weekL = weeks.map((w) => { const n = document.createElement("span"); n.className = "wk"; n.innerHTML = `<i>${w.label}</i> <b>${w.name || ""}</b>`; if (w.now) n.classList.add("now"); labels.append(n); return n; });
  const px = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * cw, (1 - v.y) / 2 * ch]; };
  function camera() {
    cam.position.set(Math.sin(-yaw) * 20 * Math.cos(PITCH), 20 * Math.sin(PITCH), Math.cos(-yaw) * 20 * Math.cos(PITCH)); cam.lookAt(0, 0, 0); cam.left = -1; cam.right = 1; cam.top = 1; cam.bottom = -1; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // Blockhöhe an die Karte anpassen: hohe Karte, höhere Blöcke
    { const ex = X(W - 1) + .5, ez = Z(rows.length - 1) + DZ / 2; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const x of [-ex, ex]) for (const z of [-ez, ez]) { v.set(x, 0, z).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      HMAX = Math.min(6.4, Math.max(3.4, ((x1 - x0) / (cw - 130) * (ch - 90) - (y1 - y0)) / Math.cos(PITCH))); }
    // Rahmen aus den Eckpunkten, damit immer alles hineinpasst (links Platz für die Reihennamen)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const ex = X(W - 1) + .5, ez = Z(rows.length - 1) + DZ / 2; for (const x of [-ex, ex]) for (const z of [-ez, ez]) for (const y of [0, HMAX]) { v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const dir = (x, z) => { const a = v.set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse).clone(), b = v.set(x, 0, z).applyMatrix4(cam.matrixWorldInverse), dx = b.x - a.x, dy = a.y - b.y, l = Math.hypot(dx, dy); return [dx / l, dy / l, l]; };
    const u = dir(0, -1), q = dir(1, 0), tight = q[2] / ((x1 - x0) / (cw - 130)) * (u[0] * q[1] - u[1] * q[0]) < 15; labels.classList.toggle("tight", tight); weekL.forEach((n, i) => { n.firstChild.hidden = tight && (W - 1 - i) % 4 !== 0; });
    const lens = weekL.map((n) => n.offsetWidth + 6), k0 = (x1 - x0) / (cw - 130);
    // Rand nur so breit, wie die einzelnen Wochennamen wirklich über die Ecke hinausragen
    const lm = 4 + Math.max(0, ...lens.map((l, i) => l * u[0] - (i + .5) * q[2] * q[0] / k0)), rm = 78, tm = 2, bm = 6 + Math.max(...lens.map((l, i) => l * -u[1] - (W - 1 - i) * q[2] * q[1] / k0)), k = Math.max((x1 - x0) / (cw - lm - rm), (y1 - y0) / (ch - tm - bm)), cx = (x0 + x1) / 2 + (rm - lm) / 2 * k, cy = (y0 + y1) / 2 - (bm - tm) / 2 * k; cam.left = cx - cw / 2 * k; cam.right = cx + cw / 2 * k; cam.top = cy + ch / 2 * k; cam.bottom = cy - ch / 2 * k; cam.updateProjectionMatrix();
    const at = rows.map((_, j) => px(ex + .25, 0, Z(j))), gap = Math.max(16, at[1][1] - at[0][1]), my = at.reduce((a, p) => a + p[1], 0) / at.length; rowL.forEach((n, j) => { n.style.transform = `translate(${at[j][0]}px,${my + (j - (rows.length - 1) / 2) * gap}px) translateY(-50%)`; }); const step = q[2] / k * (u[0] * q[1] - u[1] * q[0]), every = Math.ceil(10.5 / step);
    weekL.forEach((n, i) => { const [x, y] = px(X(i), 0, ez + .12), w = n.offsetWidth, h = n.offsetHeight; n.hidden = (W - 1 - i) % every !== 0; n.style.transform = `matrix(${u[0]},${u[1]},${q[0]},${q[1]},${x - w * u[0] - h / 2 * q[0]},${y - w * u[1] - h / 2 * q[1]})`; });
  }
  // Hervorhebung: ein Block mit seiner Woche und Reihe, eine ganze Woche oder eine ganze Reihe
  const glow = (i, j) => { if (!hot) return 1; const a = hot.i === i, b = hot.j === j; return hot.i == null || hot.j == null ? (a || b ? 1.12 : .3) : a && b ? 1.35 : a || b ? .82 : .38; };
  function draw(now) {
    raf = 0; if (!t0) t0 = now; const t = (now - t0) / 1000; let busy = false;
    for (let n = 0; n < N; n++) { const i = n % W, j = (n / W) | 0, q = Math.min(1, Math.max(0, (t - i * .045 - j * .09) / .7)), e = 1 - (1 - q) ** 4; if (e !== grow[n]) grow[n] = e; if (q < 1) busy = true; const w = glow(i, j); sel[n] += (w - sel[n]) * .3; if (Math.abs(w - sel[n]) > .01) busy = true; }
    if (!drag && Math.abs(goal - yaw) > .002) { yaw += (goal - yaw) * .14; busy = true; }
    camera(); place(); R.render(sc, cam); if (busy) wake();
  }
  const wake = () => { if (!raf && seen && cw) raf = requestAnimationFrame(draw); };
  const size = () => { cw = host.clientWidth; ch = host.clientHeight; if (!cw) return; R.setPixelRatio(sharp(cw, ch)); R.setSize(cw, ch, false); wake(); }; const ro = new ResizeObserver(size), io = new IntersectionObserver((e) => { seen = e[0].isIntersecting; wake(); }, { threshold: .15 }); ro.observe(host); size(); io.observe(host);
  // Treffer: Block unter dem Zeiger, sonst nächster Fußpunkt auf dem Boden
  const ray = new THREE.Raycaster(), hitB = new THREE.Box3(), pt = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pick = (e) => { const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam); let best = -1, bd = 1e9;
    for (let n = 0; n < N; n++) { const i = n % W, j = (n / W) | 0, h = Math.max(.05, rel(i, j) * HMAX); hitB.min.set(X(i) - BW / 2, 0, Z(j) - BW * .58); hitB.max.set(X(i) + BW / 2, h, Z(j) + BW * .58); if (ray.ray.intersectBox(hitB, pt)) { const d = pt.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = n; } } }
    if (best < 0 && ray.ray.intersectPlane(plane, pt)) { const i = Math.round(pt.x + (W - 1) / 2), j = Math.round(pt.z / DZ + (rows.length - 1) / 2); if (i >= 0 && i < W && j >= 0 && j < rows.length) best = j * W + i; } return best < 0 ? null : { i: best % W, j: (best / W) | 0 }; };
  // Zeiger auf Block, Wochenname oder Reihenname. Bei Touch bleibt die Auswahl stehen, bis woanders getippt wird.
  const mark = (h, e) => { if (h?.i !== hot?.i || h?.j !== hot?.j) { hot = h; wake(); weekL.forEach((n, i) => n.classList.toggle("on", hot?.i === i)); rowL.forEach((n, j) => n.classList.toggle("on", hot?.j === j)); } onHover?.(h, e); };
  const hover = (n, h) => { n.addEventListener("pointerenter", (e) => mark(h, e)); n.addEventListener("pointermove", (e) => mark(h, e)); n.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") mark(null); }); };
  weekL.forEach((n, i) => hover(n, { i })); rowL.forEach((n, j) => hover(n, { j }));
  const away = (e) => { if (hot && !host.contains(e.target)) mark(null); }; document.addEventListener("pointerdown", away);
  cv.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw, far: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => { if (drag) { if (Math.abs(e.clientX - drag.x) > 5 && !drag.far) { drag.far = true; mark(null); } if (!drag.far) return; yaw = goal = Math.max(-1.05, Math.min(-.12, drag.yaw + (e.clientX - drag.x) * .006)); wake(); return; } mark(pick(e), e); });
  const up = (e) => { if (drag && !drag.far && e.type === "pointerup" && e.pointerType === "touch") mark(pick(e), e); drag = null; }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") mark(null); });
  return { destroy() { document.removeEventListener("pointerdown", away); onHover?.(null); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); seen = false; cw = 0; for (const q of [main, mir, grid]) { q.geometry.dispose(); q.material.dispose(); } R.dispose(); R.forceContextLoss(); } };
}
