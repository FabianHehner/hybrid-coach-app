// Kleine SVG-Diagramme ohne Bibliothek. Gezeichnet wird in echten Pixeln (clientWidth),
// bei jeder Größenänderung neu. Farben kommen aus style.css, Text trägt nie die Serienfarbe.
const NS = "http://www.w3.org/2000/svg";
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const de = (x, n = 0) => (x == null || isNaN(x) ? "–" : x.toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n }));
export const ms = (d) => Date.parse(d + "T12:00:00Z");
export const day = (d, o = { day: "2-digit", month: "2-digit" }) => new Date(ms(d)).toLocaleDateString("de-DE", { timeZone: "UTC", ...o });
export const wday = (d) => day(d, { weekday: "short", day: "2-digit", month: "2-digit" });
const el = (tag, a = {}, text) => { const n = document.createElementNS(NS, tag); for (const k in a) if (a[k] != null) n.setAttribute(k, a[k]); if (text != null) n.textContent = text; return n; };

// ---- Tooltip: eine Box für die ganze Seite
const tip = document.getElementById("tip");
export function showTip(html, e) {
  tip.innerHTML = html; tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight, x = Math.min(innerWidth - w - 8, Math.max(8, e.clientX + 14)), y = e.clientY - h - 14 < 8 ? e.clientY + 18 : e.clientY - h - 14;
  tip.style.transform = `translate(${x}px,${y}px)`;
}
export const hideTip = () => { tip.hidden = true; };

const draws = new Map(), sizes = new ResizeObserver((es) => es.forEach((e) => { const f = draws.get(e.target); if (f && f.w !== e.target.clientWidth) { f.w = e.target.clientWidth; f(); } }));
function mount(host, h, label, draw) {
  const f = () => { const w = host.clientWidth; if (!w) return; const s = el("svg", { width: w, height: h, role: "img", "aria-label": label }); host.querySelector("svg")?.remove(); host.prepend(s); draw(s, w, h); };
  f.w = host.clientWidth; draws.set(host, f); f(); sizes.observe(host);
}
const add = (s, tag, a, t) => s.appendChild(el(tag, a, t));
const nice = (lo, hi, n = 3) => { const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw), out = []; for (let v = Math.ceil(lo / st - 1e-9) * st || 0; v <= hi + 1e-9; v += st) out.push(Math.round(v * 1000) / 1000); return out; };
const pathOf = (pts) => { let d = "", up = true; for (const p of pts) { if (p[1] == null) { up = true; continue; } d += `${up ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`; up = false; } return d; };
const topBar = (x, y, w, h, r = 4) => { r = Math.min(r, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

function monthTicks(a, b, w) {
  const span = (ms(b) - ms(a)) / 864e5, out = [];
  if (span <= 45) { for (let t = ms(b); t >= ms(a); t -= 7 * 864e5) out.push([t, day(new Date(t).toISOString().slice(0, 10))]); return out; }
  const d = new Date(ms(a)); d.setUTCDate(1); const step = Math.ceil((span / 30) * 46 / Math.max(120, w));
  for (let i = 0; +d <= ms(b); d.setUTCMonth(d.getUTCMonth() + 1), i++) if (+d >= ms(a) && i % step === 0) out.push([+d, d.toLocaleDateString("de-DE", { month: "short", timeZone: "UTC" })]);
  return out;
}

// ---- Mittel und Median als feine Linien, Werte am rechten Rand. Liegen beide fast gleich, bleibt eine Linie mit zwei Zahlen.
export const stat = (xs) => { const v = xs.filter((x) => x != null).sort((a, b) => a - b), n = v.length; if (n < 3) return null; const mean = v.reduce((a, b) => a + b, 0) / n; return { n, mean, med: n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2, sd: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) }; };
const statLines = (s, q, { x1, x2, Y, dec = 0 }) => {
  const ym = Y(q.mean), yd = Y(q.med), one = Math.abs(ym - yd) < 3, gap = 13, up = yd < ym ? 1 : -1, mid = (ym + yd) / 2, tight = Math.abs(ym - yd) < gap, tm = tight ? mid + up * gap / 2 : ym, td = tight ? mid - up * gap / 2 : yd;
  add(s, "line", { x1, x2, y1: ym, y2: ym, class: "mean" }); if (!one) add(s, "line", { x1, x2, y1: yd, y2: yd, class: "median" });
  add(s, "text", { x: x2 + 10, y: tm + 4, class: "stat" }, `Ø ${de(q.mean, dec)}`); add(s, "text", { x: x2 + 10, y: td + 4, class: "stat" }, `Med. ${de(q.med, dec)}`);
};

// ---- Zeitreihe. stats = {k: Index der Reihe, sd: Korridor zeigen, dec}. series = [{pts:[{d,v}], color, area, name, dots}], ref = {v,label}, band = [lo,hi], notes = [{from,to,label}], bars = [{d,v}]
export function time(host, { series, from, to, h = 170, unit = "", dec = 0, ref, band, notes = [], label, yMin, yMax, tipFor, extra, endLabels, step, stats, hoverAll }) {
  mount(host, h, label, (s, W) => {
    const m = { l: 34, r: endLabels ? endLabels : stats ? 66 : 14, t: 14, b: 24 }, X = (d) => m.l + ((typeof d === "number" ? d : ms(d)) - ms(from)) / (ms(to) - ms(from) || 1) * (W - m.l - m.r);
    const vis = series.map((q) => ({ ...q, pts: q.pts.filter((p) => p.d >= from && p.d <= to) })), vals = vis.flatMap((q) => q.pts.map((p) => p.v)).filter((v) => v != null);
    const st = stats && stat((vis[stats.k] || vis[0]).pts.map((p) => p.v)); if (st && stats.sd) band = [st.mean - st.sd, st.mean + st.sd];
    if (!vals.length) { add(s, "text", { x: m.l, y: h / 2 }, "Keine Daten in diesem Zeitraum"); return; }
    let lo = yMin ?? Math.min(...vals, ref?.v ?? Infinity, band?.[0] ?? Infinity), hi = yMax ?? Math.max(...vals, ref?.v ?? -Infinity, band?.[1] ?? -Infinity);
    if (yMin == null) lo -= (hi - lo) * 0.08; if (yMax == null) hi += (hi - lo) * 0.08;
    const Y = (v) => h - m.b - (v - lo) / (hi - lo || 1) * (h - m.t - m.b);
    for (const n of notes) { const a = Math.max(X(from), X(n.from)), b = Math.min(X(to), X(n.to)); if (b > a && n.from <= to) { add(s, "rect", { x: a, y: m.t, width: b - a, height: h - m.t - m.b, fill: "var(--b)", opacity: .07 }); add(s, "text", { x: (a + b) / 2, y: m.t - 3, "text-anchor": "middle" }, n.label); } }
    if (band) add(s, "rect", { x: m.l, y: Y(band[1]), width: W - m.l - m.r, height: Y(band[0]) - Y(band[1]), fill: "var(--a)", opacity: .1 });
    for (const v of nice(lo, hi)) { add(s, "line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: "var(--line)" }); add(s, "text", { x: m.l - 7, y: Y(v) + 4, "text-anchor": "end" }, de(v)); }
    for (const [t, l] of monthTicks(from, to, W)) add(s, "text", { x: X(t), y: h - 5, "text-anchor": X(t) > W - 24 ? "end" : X(t) < m.l + 10 ? "start" : "middle" }, l);
    if (ref) { add(s, "line", { x1: m.l, x2: W - m.r, y1: Y(ref.v), y2: Y(ref.v), stroke: "var(--ink-2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }); }
    if (st) statLines(s, st, { x1: m.l, x2: W - m.r, Y, dec: stats.dec });
    extra?.(s, { X, Y, W, m, add: (t, a, x) => add(s, t, a, x) });
    for (const q of vis) {
      const P = q.pts.map((p) => [X(p.d), p.v == null ? null : Y(p.v)]);
      if (q.area) { const ok = P.filter((p) => p[1] != null); if (ok.length > 1) add(s, "path", { d: `${pathOf(ok)}L${ok[ok.length - 1][0]},${Y(lo)}L${ok[0][0]},${Y(lo)}Z`, fill: q.color, opacity: .1 }); }
      if (q.dots) P.forEach((p, i) => p[1] != null && add(s, "circle", { cx: p[0], cy: p[1], r: 2.5, fill: q.color, opacity: .45 }));
      if (!q.noLine) add(s, "path", { d: pathOf((q.line ? q.line.filter((p) => p.d >= from && p.d <= to) : q.pts).map((p) => [X(p.d), p.v == null ? null : Y(p.v)])), fill: "none", stroke: q.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": q.dash });
      const L = [...(q.line || q.pts)].filter((p) => p.d >= from && p.d <= to && p.v != null).pop();
      if (L && !q.noEnd) { add(s, "circle", { cx: X(L.d), cy: Y(L.v), r: 4.5, fill: q.color, stroke: "var(--paper)", "stroke-width": 2 }); if (endLabels) add(s, "text", { x: X(L.d) + 10, y: Y(L.v) + 4, class: "strong" }, q.name); }
    }
    // Fadenkreuz
    const main = hoverAll ? vis.flatMap((q) => q.pts) : vis[0].pts, cross = add(s, "line", { y1: m.t, y2: h - m.b, stroke: "var(--ink)", "stroke-width": 1, visibility: "hidden" }), dots = vis.map((q) => add(s, "circle", { r: 4.5, fill: q.color, stroke: "var(--paper)", "stroke-width": 2, visibility: "hidden" }));
    const hit = add(s, "rect", { x: m.l - 6, y: 0, width: W - m.l - m.r + 12, height: h, fill: "transparent" });
    const off = () => { hideTip(); cross.setAttribute("visibility", "hidden"); dots.forEach((c) => c.setAttribute("visibility", "hidden")); };
    hit.addEventListener("pointermove", (e) => {
      const px = e.clientX - s.getBoundingClientRect().left; let b = main[0]; for (const p of main) if (Math.abs(X(p.d) - px) < Math.abs(X(b.d) - px)) b = p;
      cross.setAttribute("x1", X(b.d)); cross.setAttribute("x2", X(b.d)); cross.setAttribute("visibility", "visible");
      const row = vis.map((q, i) => { const p = q.pts.find((z) => z.d === b.d); if (p?.v == null) { dots[i].setAttribute("visibility", "hidden"); return ""; } dots[i].setAttribute("cx", X(p.d)); dots[i].setAttribute("cy", Y(p.v)); dots[i].setAttribute("visibility", "visible"); return `${q.name ? esc(q.name) + " " : ""}${de(p.v, dec)}${unit}`; }).filter(Boolean);
      showTip(`<b>${wday(b.d)}</b>${tipFor ? tipFor(b) : row.join("<br>") || "kein Wert"}`, e);
    });
    hit.addEventListener("pointerleave", off);
  });
}

// ---- Gestapelte Wochenbalken. rows = [{label, parts:[..], tip}], names/colors je Teil
export function stack(host, { rows, colors, h = 200, unit = "", label, ref, stats, dec = 0 }) {
  mount(host, h, label, (s, W) => {
    const m = { l: 34, r: stats ? 66 : 10, t: 14, b: 24 }, tot = rows.map((r) => r.parts.reduce((a, b) => a + b, 0)), hi = Math.max(...tot, ref?.v || 0) * 1.06, Y = (v) => h - m.b - v / hi * (h - m.t - m.b);
    for (const v of nice(0, hi)) { add(s, "line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: "var(--line)" }); add(s, "text", { x: m.l - 7, y: Y(v) + 4, "text-anchor": "end" }, de(v)); }
    const st = (W - m.l - m.r) / rows.length, bw = Math.min(24, st - 4), every = Math.ceil(44 / st);
    rows.forEach((r, i) => {
      const x = m.l + i * st + (st - bw) / 2; let y = h - m.b; const g = add(s, "g", {}), last = r.parts.reduce((k, p, j) => (p > 0 ? j : k), -1);
      r.parts.forEach((p, j) => { if (p <= 0) return; const ph = Math.max(1, p / hi * (h - m.t - m.b) - (j === last ? 0 : 2)); const top = y - ph; g.append(el("path", { d: j === last ? topBar(x, top, bw, ph) : `M${x},${top}h${bw}v${ph}h${-bw}Z`, fill: colors[j] })); y = top - 2; });
      if ((rows.length - 1 - i) % every === 0) add(s, "text", { x: x + bw / 2, y: h - 5, "text-anchor": "middle", class: i === rows.length - 1 ? "strong" : null }, r.label);
      const hit = add(s, "rect", { x: m.l + i * st, y: 0, width: st, height: h, fill: "transparent" });
      hit.addEventListener("pointermove", (e) => { showTip(r.tip, e); g.setAttribute("opacity", .75); }); hit.addEventListener("pointerleave", () => { hideTip(); g.removeAttribute("opacity"); });
    });
    if (stats) statLines(s, stats, { x1: m.l, x2: W - m.r, Y, dec });
    if (ref) { add(s, "line", { x1: m.l, x2: W - m.r, y1: Y(ref.v), y2: Y(ref.v), stroke: "var(--ink-2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }); add(s, "text", { x: m.l + 4, y: Y(ref.v) - 6 }, ref.label); }
  });
}

// ---- Spinnendiagramm wie in der App: äußerer Ring = Ziel
export function radar(host, axes, label, h = 340) {
  mount(host, h, label, (s, W, H) => {
    // Fünfeck reicht nach unten nur 0,81 R (Mitte sitzt tiefer), Sechseck ein ganzes R
    const n = axes.length, tall = 1 + (n % 2 ? Math.cos(Math.PI / n) : 1), R = Math.min((h - 82) / tall, W / 2 - 92), cx = W / 2, cy = (h - 82 - tall * R) / 2 + 46 + R, pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }, poly = (f) => axes.map((a, i) => pt(i, R * f(a)).map((v) => v.toFixed(1)).join()).join(" ");
    add(s, "polygon", { points: poly(() => 1), fill: "var(--a)", opacity: .08 });
    [.25, .5, .75].forEach((f) => add(s, "polygon", { points: poly(() => f), fill: "none", stroke: "var(--line)" }));
    axes.forEach((_, i) => { const [x, y] = pt(i, R); add(s, "line", { x1: cx, y1: cy, x2: x, y2: y, stroke: "var(--line)" }); });
    add(s, "polygon", { points: poly(() => 1), fill: "none", stroke: "var(--ink-2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" });
    const v = (a) => Math.max(.04, Math.min(1.14, a.v));
    add(s, "polygon", { points: poly(v), fill: "var(--a)", "fill-opacity": .15, stroke: "var(--a)", "stroke-width": 2, "stroke-linejoin": "round" });
    const weak = axes.reduce((a, b) => (b.v < a.v ? b : a));
    axes.forEach((a, i) => {
      const [x, y] = pt(i, R * v(a)), [lx, ly] = pt(i, R * Math.max(1, v(a)) + 20), an = Math.abs(lx - cx) < 12 ? "middle" : lx > cx ? "start" : "end", up = ly < cy - R * .6;
      add(s, "text", { x: lx, y: ly - (up ? 14 : 2), "text-anchor": an, class: "strong" }, a.label);
      add(s, "text", { x: lx, y: ly + (up ? 2 : 14), "text-anchor": an }, a.short);
      add(s, "circle", { cx: x, cy: y, r: 5, fill: a === weak ? "var(--b)" : "var(--a)", stroke: "var(--paper)", "stroke-width": 2 });
      const hit = add(s, "circle", { cx: x, cy: y, r: 24, fill: "transparent" });
      hit.addEventListener("pointermove", (e) => showTip(`<b>${esc(a.label)}</b>${esc(a.detail)}`, e)); hit.addEventListener("pointerleave", hideTip);
    });
  });
}

// ---- Leistungskurve über log. Dauer
export const dur = (n) => (n < 60 ? `${n} s` : `${n / 60} min`);
export function curve(host, { d90, d28, goal }, label) {
  mount(host, 280, label, (s, W, H) => {
    const m = { l: 40, r: 16, t: 14, b: 26 }, lx = (n) => Math.log(n), a = lx(5), b = lx(3600), X = (n) => m.l + (lx(n) - a) / (b - a) * (W - m.l - m.r), lo = Math.log(200), hi = Math.log(1350), Y = (v) => H - m.b - (Math.log(v) - lo) / (hi - lo) * (H - m.t - m.b);   // log., sonst verschwinden die langen Dauern
    for (const v of [200, 300, 400, 600, 800, 1200]) { add(s, "line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: "var(--line)" }); add(s, "text", { x: m.l - 7, y: Y(v) + 4, "text-anchor": "end" }, de(v)); }
    for (const n of W < 460 ? [5, 60, 300, 3600] : [5, 30, 60, 300, 1200, 3600]) add(s, "text", { x: X(n), y: H - 6, "text-anchor": n === 5 ? "start" : n === 3600 ? "end" : "middle" }, dur(n));
    const f = (q) => q.filter((p) => p.s >= 5);
    add(s, "path", { d: pathOf(f(d28).map((p) => [X(p.s), Y(p.w)])), fill: "none", stroke: "var(--a-soft)", "stroke-width": 2 });
    add(s, "path", { d: pathOf(f(d90).map((p) => [X(p.s), Y(p.w)])), fill: "none", stroke: "var(--a)", "stroke-width": 2.5 });
    f(d90).forEach((p) => add(s, "circle", { cx: X(p.s), cy: Y(p.w), r: 4, fill: "var(--a)", stroke: "var(--paper)", "stroke-width": 2 }));
    goal.forEach((g) => { add(s, "path", { d: `M${X(g.s) - 9},${Y(g.w)}h18`, stroke: "var(--b)", "stroke-width": 3, "stroke-linecap": "round" }); });
    const cross = add(s, "line", { y1: m.t, y2: H - m.b, stroke: "var(--ink)", visibility: "hidden" }), hit = add(s, "rect", { x: m.l, y: 0, width: W - m.l - m.r, height: H, fill: "transparent" });
    hit.addEventListener("pointermove", (e) => { const px = e.clientX - s.getBoundingClientRect().left, p = f(d90).reduce((u, q) => (Math.abs(X(q.s) - px) < Math.abs(X(u.s) - px) ? q : u)), r = d28.find((q) => q.s === p.s), g = goal.find((q) => q.s === p.s);
      cross.setAttribute("x1", X(p.s)); cross.setAttribute("x2", X(p.s)); cross.setAttribute("visibility", "visible");
      showTip(`<b>${dur(p.s)}</b>90 Tage: ${p.w} W am ${day(p.d)}${r ? `<br>28 Tage: ${r.w} W am ${day(r.d)}` : ""}${g ? `<br>Zielprofil: ${g.w} W` : ""}`, e); });
    hit.addEventListener("pointerleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); });
  });
}

// ---- Verlauf einer Fahrt: Watt oben, Puls unten, gemeinsame Zeitachse
export function ride(host, { trace, cap }, label) {
  mount(host, 132, label, (s, W, H) => {
    const { w, h, step } = trace, n = w.length, X = (i) => i / (n - 1) * W, h1 = 78, y2 = 88, h2 = H - y2, hi = Math.max(260, ...w), hv = h.filter(Boolean), a = Math.min(90, ...hv), b = Math.max(cap || 0, ...hv) + 4;
    const Y1 = (v) => h1 - v / hi * h1, Y2 = (v) => y2 + h2 - (v - a) / (b - a) * h2;
    add(s, "path", { d: `M0,${h1}${w.map((v, i) => `L${X(i).toFixed(1)},${Y1(v).toFixed(1)}`).join("")}L${W},${h1}Z`, fill: "var(--a)", opacity: .16 }); add(s, "path", { d: pathOf(w.map((v, i) => [X(i), Y1(v)])), fill: "none", stroke: "var(--a)", "stroke-width": 1.5, "stroke-linejoin": "round" });
    if (cap) { add(s, "line", { x1: 0, x2: W, y1: Y2(cap), y2: Y2(cap), stroke: "var(--ink-2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }); }
    add(s, "path", { d: pathOf(h.map((v, i) => [X(i), v ? Y2(v) : null])), fill: "none", stroke: "var(--b)", "stroke-width": 2, "stroke-linejoin": "round" });
    const c = add(s, "line", { y1: 0, y2: H, stroke: "var(--ink)", visibility: "hidden" }), hit = add(s, "rect", { x: 0, y: 0, width: W, height: H, fill: "transparent" });
    hit.addEventListener("pointermove", (e) => { const i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - s.getBoundingClientRect().left) / W * (n - 1)))); c.setAttribute("x1", X(i)); c.setAttribute("x2", X(i)); c.setAttribute("visibility", "visible"); showTip(`<b>Minute ${Math.round(i * step / 60)}</b>${w[i]} W<br>Puls ${h[i] ?? "–"}${cap ? ` (Deckel ${cap})` : ""}`, e); });
    hit.addEventListener("pointerleave", () => { hideTip(); c.setAttribute("visibility", "hidden"); });
  });
}

// ---- Aufbau einer geplanten Rad-Einheit: Breite = Zeit, Höhe = % FTP
export const zone = (p) => (p >= 105 ? "var(--over)" : p >= 76 ? "var(--thr)" : p >= 56 ? "var(--base)" : "var(--z0)");
export function profile(host, steps, label) {
  mount(host, 190, label, (s, W, H) => {
    const tot = steps.reduce((a, b) => a + b.sec, 0), t = 24, b = 24, hi = Math.max(100, ...steps.map((q) => q.hi)), Y = (p) => H - b - p / hi * (H - t - b); let x = 0, lastLabel = -99, lastW = null;
    const longest = [...steps].sort((p, q) => q.sec - p.sec)[0].sec;
    for (const q of steps) {
      const w = q.sec / tot * W, x1 = x + (w > 4 ? 1 : 0), x2 = x + w - (w > 4 ? 1 : 0), mid = (q.lo + q.hi) / 2;
      const g = q.ramp ? add(s, "path", { d: `M${x1},${H - b}V${Y(q.lo)}L${x2},${Y(q.hi)}V${H - b}Z`, fill: zone(q.lo) }) : add(s, "path", { d: topBar(x1, Y(mid), Math.max(1, x2 - x1), H - b - Y(mid), 3), fill: zone(mid) });
      const txt = q.w[0] === q.w[1] ? `${q.w[0]} W` : `${q.w[0]}–${q.w[1]} W`;
      if (!q.ramp && w > 26 && (q.sec >= longest * .5 || q.lo >= 76) && x + w / 2 - lastLabel > txt.length * 7.5 + 8) { add(s, "text", { x: x + w / 2, y: Y(mid) - 7, "text-anchor": "middle", class: "strong" }, txt); lastLabel = x + w / 2; }
      const from = Math.round(x / W * tot / 60);
      g.addEventListener("pointermove", (e) => showTip(`<b>${q.ramp ? "Hochfahren auf " : ""}${txt}</b>${q.sec >= 60 ? `${q.sec / 60} min` : `${q.sec} s`} ab Minute ${from} · ${q.lo === q.hi ? q.lo : `${q.lo}–${q.hi}`} % FTP`, e)); g.addEventListener("pointerleave", hideTip); x += w;
    }
    add(s, "line", { x1: 0, x2: W, y1: Y(100), y2: Y(100), stroke: "var(--ink-2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }); add(s, "text", { x: W, y: Y(100) - 6, "text-anchor": "end" }, "FTP");
    for (let k = 0; k <= tot; k += tot > 6000 ? 1800 : 900) add(s, "text", { x: k / tot * W, y: H - 6, "text-anchor": k ? (k / tot > .97 ? "end" : "middle") : "start" }, k ? `${k / 60}` : "0 min");
  });
}

// ---- Puls gegen Watt: ruhige Fahrten davor und jetzt
export function scatter(host, { old, now, fit, from, to }, label) {
  mount(host, 300, label, (s, W, H) => {
    const m = { l: 38, r: 20, t: 14, b: 40 }, all = [...old, ...now], x0 = Math.min(...all.map((p) => p.w)) - 5, x1 = Math.max(...all.map((p) => p.w)) + 5, y0 = Math.min(...all.map((p) => p.hr)) - 4, y1 = Math.max(...all.map((p) => p.hr)) + 5, X = (v) => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), Y = (v) => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    for (const v of nice(y0, y1, 4)) { add(s, "line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: "var(--line)" }); add(s, "text", { x: m.l - 7, y: Y(v) + 4, "text-anchor": "end" }, de(v)); }
    for (const v of nice(x0, x1, 5)) add(s, "text", { x: X(v), y: H - 22, "text-anchor": "middle" }, `${v} W`);
    add(s, "text", { x: m.l, y: H - 3 }, "Watt (NP) nach rechts, Puls Ø nach oben");
    const fx = (v) => fit.a + fit.b * v; add(s, "line", { x1: X(x0 + 2), y1: Y(fx(x0 + 2)), x2: X(x1 - 2), y2: Y(fx(x1 - 2)), stroke: "var(--a)", "stroke-width": 1.5, "stroke-dasharray": "6 4" });
    const dot = (p, c) => { const o = add(s, "circle", { cx: X(p.w), cy: Y(p.hr), r: 6, fill: c, stroke: "var(--paper)", "stroke-width": 2 }); o.addEventListener("pointermove", (e) => showTip(`<b>${wday(p.d)}</b>${p.w} W bei Puls ${p.hr}, ${p.min} min<br>${p.hr - fx(p.w) > 0 ? "+" : ""}${de(p.hr - fx(p.w))} Schläge gegen den Trend`, e)); o.addEventListener("pointerleave", hideTip); };
    now.forEach((p) => add(s, "line", { x1: X(p.w), x2: X(p.w), y1: Y(p.hr), y2: Y(fx(p.w)), stroke: "var(--b)", opacity: .5 }));
    old.forEach((p) => dot(p, "var(--a)")); now.forEach((p) => dot(p, "var(--b)"));
    // Datum an die erste freie Stelle: rechts, links, darüber, darunter
    const dots = all.map((p) => [X(p.w) - 7, Y(p.hr) - 7, 14, 14]), used = [], tw = 42;
    now.forEach((p) => {
      const x = X(p.w), y = Y(p.hr), spots = [[x + 10, y - 8], [x - 10 - tw, y - 8], [x - tw / 2, y - 26], [x - tw / 2, y + 10]];
      const free = spots.find(([a, b]) => a + tw < W && ![...dots, ...used].some((r) => a < r[0] + r[2] && a + tw > r[0] && b < r[1] + r[3] && b + 16 > r[1])) || spots[2];
      used.push([...free, tw, 16]); add(s, "text", { x: free[0], y: free[1] + 13, class: "strong" }, day(p.d));
    });
  });
}

// ---- Verteilung als Glasstapel: Breite = Anteil der Zeit. Unten locker, oben hart. split = [Anteil, Farbe] teilt eine Stufe rechts in einer zweiten Farbe
export function pyramid(host, layers, label) {
  mount(host, 250, label, (s, W, H) => {
    const lw = 128, mw = W - lw - 26, cx = mw / 2, h = 58, gap = 10, dx = 16, dy = 9; let y = H - 16;
    const defs = add(s, "defs"), max = Math.max(...layers.map((l) => l.v));
    add(s, "ellipse", { cx: cx + dx / 2, cy: H - 9, rx: mw * layers[0].v / max / 2 + 8, ry: 8, fill: "var(--b)", opacity: .10 });
    layers.forEach((l, i) => {
      const w = Math.max(l.split ? 20 : 10, l.v / max * (mw - 6)), x = cx - w / 2, t = y - h, g = add(s, "g"), id = `py${i}`, gr = el("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }); gr.append(el("stop", { offset: 0, "stop-color": l.color, "stop-opacity": .95 }), el("stop", { offset: 1, "stop-color": l.color, "stop-opacity": .62 })); defs.append(gr);
      g.append(el("path", { d: `M${x},${t}l${dx},${-dy}h${w}l${-dx},${dy}Z`, fill: l.color, opacity: .45 }), el("path", { d: `M${x + w},${t}l${dx},${-dy}v${h}l${-dx},${dy}Z`, fill: l.color, opacity: .8 }), el("path", { d: `M${x + w},${t}l${dx},${-dy}v${h}l${-dx},${dy}Z`, fill: "#04122E", opacity: .16 }), el("path", { d: `M${x},${t}h${w}v${h}h${-w}Z`, fill: `url(#${id})` }), el("path", { d: `M${x},${y}V${t}H${x + w}L${x + w + dx},${t - dy}M${x},${t}l${dx},${-dy}h${w}`, fill: "none", stroke: "#fff", "stroke-width": 1.3, opacity: .85 }));
      add(s, "line", { x1: x + w + dx + 6, x2: mw + 20, y1: t + h / 2, y2: t + h / 2, stroke: "var(--line)" });
      add(s, "text", { x: mw + 26, y: t + h / 2 - 3, class: "strong" }, l.label); add(s, "text", { x: mw + 26, y: t + h / 2 + 14 }, l.text);
      if (l.split?.[0] > 0) { const [f, c] = l.split, v = Math.max(6, Math.min(w, f * w)), q = x + w - v, e = (d, a) => el("path", { d, fill: c, opacity: a });   // deckt den rechten Teil der Stufe ab, die weiße Kante bleibt obenauf
        g.insertBefore(el("path", { d: `M${q},${t}l${dx},${-dy}H${x + w + dx}v${h}l${-dx},${dy}H${q}Z`, fill: "#F4F7FA" }), g.lastChild); for (const n of [e(`M${q},${t}l${dx},${-dy}H${x + w + dx}l${-dx},${dy}Z`, .45), e(`M${x + w},${t}l${dx},${-dy}v${h}l${-dx},${dy}Z`, .95), e(`M${q},${t}H${x + w}v${h}H${q}Z`, .85)]) g.insertBefore(n, g.lastChild); }
      g.addEventListener("pointermove", (e) => showTip(l.tip, e)); g.addEventListener("pointerleave", hideTip); y = t - gap;
    });
  });
}

// ---- Kalender der Einheiten: Spalte = Woche, Zeile = Wochentag, Kreisfläche = Dauer. Offen = geplant
export function sessions(host, { cal, gym, gymPlan, from, weeks, today }, label) {
  mount(host, 262, label, (s, W, H) => {
    const l = 30, b = 24, t = 6, st = (W - l) / weeks, rh = (H - b - t) / 7, D0 = ms(from), pos = (d) => { const n = Math.round((ms(d) - D0) / 864e5); return [l + (Math.floor(n / 7) + .5) * st, t + (n % 7 + .5) * rh]; }, now = Math.floor((ms(today) - D0) / 864e5 / 7);
    if (now < weeks) add(s, "rect", { x: l + now * st + 1, y: 0, width: st - 2, height: H - b + 2, fill: "var(--a)", opacity: .07 });
    "Mo Di Mi Do Fr Sa So".split(" ").forEach((x, i) => { add(s, "text", { x: 0, y: t + (i + .5) * rh + 4 }, x); add(s, "line", { x1: l, x2: W, y1: t + (i + .5) * rh, y2: t + (i + .5) * rh, stroke: "var(--line)" }); });
    for (let i = 0; i < weeks; i++) if ((now - i) % Math.ceil(50 / st) === 0) add(s, "text", { x: l + (i + .5) * st, y: H - 5, "text-anchor": "middle", class: i === now ? "strong" : null }, day(new Date(D0 + i * 7 * 864e5).toISOString().slice(0, 10)));
    const tipOn = (n, html) => { n.addEventListener("pointermove", (e) => showTip(html, e)); n.addEventListener("pointerleave", hideTip); };
    for (const [xs, open] of [[gym, false], [gymPlan, true]]) for (const d of xs) { const [x, y] = pos(d), both = cal.some((q) => q.d === d), o = add(s, "rect", { x: x + (both ? 8 : -5), y: y - (both ? 13 : 5), width: both ? 8 : 10, height: both ? 8 : 10, fill: open ? "var(--paper)" : "var(--b)", stroke: "var(--b)", "stroke-width": 1.5 }); tipOn(o, `<b>${wday(d)}</b>Gym${open ? " (geplant)" : ""}`); }
    for (const q of cal) { const [x, y] = pos(q.d), c = `var(${{ top: "--over", thr: "--thr", tempo: "--tempo", easy: "--base" }[q.cls]})`, o = add(s, "circle", { cx: x, cy: y, r: Math.max(4.5, Math.min(13, st / 2 - 2, Math.sqrt(q.min) * .78)), fill: q.plan ? "var(--paper)" : c, stroke: q.plan ? c : "var(--paper)", "stroke-width": q.plan ? 2 : 1.5 });
      tipOn(o, `<b>${wday(q.d)}: ${{ top: "Hart, VO2max", thr: "Hart, Schwelle", tempo: "Tempo, Grauzone", easy: "Locker" }[q.cls]}${q.plan ? ", geplant" : ""}</b>${q.min} min${q.plan ? "" : `<br>${q.easy} min locker, ${q.tempo} min Tempo<br>${q.thr} min Schwelle mit Sweet Spot, ${q.top} min darüber`}`); }
  });
}

// ---- Verteilung der Radfahrer: flache Glasglocke, Perlen = eigene Werte (z = Lage des Prozentrangs). Zahlen stehen darunter, nicht im Bild.
export function bell(host, marks, label, h = 104) {
  mount(host, h, label, (s, W, H) => {
    const a = -2.75, b = 2.75, m = { l: 2, r: 2, t: 9, b: 19 }, X = (z) => m.l + (z - a) / (b - a) * (W - m.l - m.r), Y = (p) => H - m.b - p * (H - m.t - m.b), f = (z) => Math.exp(-z * z / 2);
    const line = (from, to) => [...Array(121)].map((_, i) => { const z = from + (to - from) * i / 120; return [X(z), Y(f(z))]; }), area = (from, to) => `${pathOf(line(from, to))}L${X(to)},${Y(0)}L${X(from)},${Y(0)}Z`, all = area(a, b), best = Math.max(...marks.map((k) => k.z));
    const defs = add(s, "defs"), grad = (id, stops, x2 = 0, y2 = 1) => { const g = el("linearGradient", { id, x1: 0, y1: 0, x2, y2 }); stops.forEach(([o, c, q]) => g.append(el("stop", { offset: o, "stop-color": c, "stop-opacity": q }))); defs.append(g); };
    grad("bl-glass", [[0, "#fff", .95], [.45, "#DCE8F6", .55], [1, "#B9CDE6", .35]]); grad("bl-me", [[0, "#7DB4FF", .75], [.55, "#2F78F0", .5], [1, "#1660E8", .22]]); grad("bl-gloss", [[0, "#fff", .85], [1, "#fff", 0]]); grad("bl-edge", [[0, "#8DBBF7", .5], [.5, "#1660E8", .95], [1, "#8DBBF7", .5]], 1, 0);
    const blur = el("filter", { id: "bl-blur", x: "-20%", y: "-20%", width: "140%", height: "160%" }); blur.append(el("feGaussianBlur", { stdDeviation: 7 })); const cp = el("clipPath", { id: "bl-clip" }); cp.append(el("path", { d: all })); defs.append(blur, cp);
    add(s, "path", { d: all, fill: "#1C3862", opacity: .2, filter: "url(#bl-blur)", transform: "translate(0 7)" });
    add(s, "path", { d: all, fill: "url(#bl-glass)" }); add(s, "path", { d: area(a, Math.min(b, best)), fill: "url(#bl-me)" });
    // Lichtkante: helle Innenlinie und schräger Glanz wie auf einer Glasscheibe
    const g = add(s, "g", { "clip-path": "url(#bl-clip)" }); add(g, "path", { d: pathOf(line(a, b)), fill: "none", stroke: "#fff", "stroke-width": 5, opacity: .85 }); add(g, "path", { d: `M${X(-1.5)},${Y(0)}L${X(-.55)},0H${X(-.05)}L${X(-1)},${Y(0)}Z`, fill: "url(#bl-gloss)", opacity: .6 });
    add(s, "path", { d: pathOf(line(a, b)), fill: "none", stroke: "url(#bl-edge)", "stroke-width": 1.25 });
    for (const [z, l, an] of [[-1.282, "10 %"], [0, "Mitte"], [1.282, "Top 10 %"], [2.326, "Top 1 %"]]) { add(s, "line", { x1: X(z), x2: X(z), y1: Y(0), y2: Y(0) + 4, stroke: "var(--ink-2)", opacity: .6 }); add(s, "text", { x: X(z), y: H - 3, "text-anchor": an || "middle", class: "stat" }, l); }
    [...marks].forEach((k) => { const x = X(Math.max(a, Math.min(b, k.z))), y = Y(f(k.z)); add(s, "line", { x1: x, x2: x, y1: y, y2: Y(0), stroke: "#fff", "stroke-width": 1.5, opacity: .9 }); add(s, "circle", { cx: x, cy: y, r: 6.5, fill: "#fff", opacity: .95 }); add(s, "circle", { cx: x, cy: y, r: 4.2, fill: "var(--a)" }); add(s, "circle", { cx: x - 1.3, cy: y - 1.4, r: 1.3, fill: "#fff", opacity: .85 });
      const hit = add(s, "rect", { x: x - 9, y: y - 12, width: 18, height: Y(0) - y + 12, fill: "transparent" }); hit.addEventListener("pointermove", (e) => showTip(k.tip, e)); hit.addEventListener("pointerleave", hideTip); });
  });
}
