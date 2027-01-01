// Eine Rad-Einheit zum Bearbeiten: Kalender-Text ⇄ Abschnitte, die man einzeln ändern kann (Oberfläche: customize-ui.js).
// Ein Abschnitt ist entweder ein Schritt oder eine Serie: sets × reps × [Schritte], dazwischen die Satzpause.
// Unberührte Schritte behalten ihre % FTP. Selbst gesetzte Watt stehen als feste Watt im Kalender („380w“),
// damit genau die Zahl gefahren wird, die Fabian eingestellt hat. Rampen bleiben in %, Watt-Rampen sind bei intervals.icu nicht dokumentiert.
import { normalizeWorkout } from "./api.js";
import { strip } from "./marker.js";
import { planSteps } from "./review.js";
import { loadOf } from "./season.js";

export const OWN = "own", OWN_LABEL = "Deine Fassung";
const LINE = /^-\s+(\d+)(m|s)\s+(.*)$/, TARGET = /^(ramp\s+)?(\d+)(?:-(\d+))?(%|w\b)(.*)$/i, REP = /^(\d+)x$/;
const HEAD = /^[^\n(]+\(([^\n)]*)\), in der App gewählt am [^\n]*\n*/;   // Kopfzeile aus commitLevel
export const ownText = (desc) => HEAD.exec(desc || "")?.[1] || "";
let uid = 0; const id = () => `s${++uid}`;
const clampW = (w) => Math.min(1500, Math.max(40, Math.round(w))), clampS = (s) => Math.min(6 * 3600, Math.max(5, Math.round(s)));

function step(line, ftp) {
  const m = LINE.exec(line); if (!m) return null;
  const sec = +m[1] * (m[2] === "m" ? 60 : 1), t = TARGET.exec(m[3]); if (!t) return { id: id(), sec, raw: m[3] };   // unbekanntes Ziel: nur die Dauer ist änderbar
  const f = t[4] === "%" ? ftp / 100 : 1, a = Math.round(+t[2] * f), b = Math.round(+(t[3] || t[2]) * f);
  return { id: id(), sec, ramp: !!t[1], a, b, tail: t[5].trimEnd(), was: { a, b, src: `${t[1] || ""}${t[2]}${t[3] ? `-${t[3]}` : ""}${t[4]}` } };
}
const target = (s, ftp) => { if (s.raw) return s.raw; const p = (w) => Math.round(w / ftp * 100), same = s.was && s.a === s.was.a && s.b === s.was.b;
  return `${same ? s.was.src : s.ramp ? `ramp ${p(s.a)}-${p(s.b)}%` : s.a === s.b ? `${s.a}w` : `${s.a}-${s.b}w`}${s.tail || ""}`; };
const line = (s, ftp) => `- ${s.sec % 60 ? `${s.sec}s` : `${s.sec / 60}m`} ${target(s, ftp)}`;
const same = (x, y, ftp) => x.length === y.length && x.every((s, i) => line(s, ftp) === line(y[i], ftp));

// Kalender-Text → { ftp, notes, segs }. Ausgeschriebene gleiche Sätze werden zu einer Serie zusammengefasst.
export function read(desc, ftp) {
  const notes = [], raw = []; let rep = null;
  for (const full of normalizeWorkout(strip(desc || "").replace(HEAD, "")).split("\n")) {
    const l = full.trim(), r = REP.exec(l), s = step(l, ftp);
    if (r) { raw.push(rep = { id: id(), reps: +r[1], steps: [] }); continue; }
    if (s) { rep ? rep.steps.push(s) : raw.push(s); continue; }
    rep = null; if (l) notes.push(l);
  }
  const segs = [], list = raw.filter((x) => !x.steps || x.steps.length);
  for (let i = 0; i < list.length; i++) {
    const x = list[i]; if (!x.steps) { segs.push(x); continue; }
    const g = { ...x, sets: 1, pause: null };
    while (list[i + 1] && !list[i + 1].steps && list[i + 2]?.steps && list[i + 2].reps === g.reps && same(list[i + 2].steps, g.steps, ftp) && (!g.pause || same([list[i + 1]], [g.pause], ftp))) { g.pause ??= list[i + 1]; g.sets++; i += 2; }
    segs.push(g);
  }
  return { ftp, notes: notes.join("\n"), segs };
}

// Zurück in die Schreibweise von intervals.icu
export function print(w) {
  const out = [], L = (s) => line(s, w.ftp);
  for (const g of w.segs) {
    if (!g.steps) { out.push(L(g)); continue; }
    for (let k = 0; k < g.sets; k++) { out.push("", ...(g.reps > 1 ? [`${g.reps}x`] : []), ...g.steps.map(L), ""); if (g.pause && k < g.sets - 1) out.push(L(g.pause)); }
  }
  return `${w.notes ? `${w.notes}\n\n` : ""}${out.join("\n")}`.replace(/\n{3,}/g, "\n\n").trim();
}
export const flat = (w) => w.segs.flatMap((g) => (g.steps ? Array.from({ length: g.sets }, (_, k) => [...Array.from({ length: g.reps }, () => g.steps).flat(), ...(g.pause && k < g.sets - 1 ? [g.pause] : [])]).flat() : [g]));
export const seconds = (w) => flat(w).reduce((t, s) => t + s.sec, 0);
export const load = (w) => loadOf(print({ ...w, notes: "" }), w.ftp);
export const bars = (w) => planSteps(print({ ...w, notes: "" }), w.ftp).map((s) => ({ ...s, w: s.w || [s.lo, s.hi].map((p) => Math.round(p * w.ftp / 100)) }));
export const clone = (w) => structuredClone(w);

// ---- Die Intervalle, um die es geht: der Abschnitt mit der meisten Zeit ab 76 % FTP, dazu ähnlich harte.
// So zählen die kurzen Öffner im Warm-up und Sprints am Ende einer langen Fahrt nicht mit.
const pct = (s, ftp) => (s.a + s.b) / 2 / ftp * 100, hard = (s, ftp) => !s.raw && !s.ramp && pct(s, ftp) >= 76, inside = (g) => g.steps || [g], times = (g) => (g.steps ? g.sets * g.reps : 1);
export function work(w) {
  const xs = w.segs.map((g) => ({ g, steps: inside(g).filter((s) => hard(s, w.ftp)) })).filter((x) => x.steps.length).map((x) => ({ ...x, sec: times(x.g) * x.steps.reduce((t, s) => t + s.sec, 0), top: Math.max(...x.steps.map((s) => pct(s, w.ftp))) }));
  const main = [...xs].sort((a, b) => b.sec - a.sec)[0]; if (!main) return { main: null, steps: [], sec: 0 };
  const hit = xs.filter((x) => Math.abs(x.top - main.top) <= 12); return { main: main.g, steps: hit.flatMap((x) => x.steps), sec: hit.reduce((t, x) => t + x.sec, 0) };
}
export const wattText = (steps) => { const lo = Math.min(...steps.map((s) => s.a)), hi = Math.max(...steps.map((s) => s.b)); return lo === hi ? `${lo}` : `${lo}–${hi}`; };
export const durText = (sec) => (sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} min` : `${sec / 60} min`);
// Kurz gesagt, was gefahren wird: „3x12 min @ 280 W, 75 min“. Ohne Klammern, der Text steht in der Kopfzeile in Klammern.
export function gist(w) {
  const { main: g, steps } = work(w), min = `${Math.round(seconds(w) / 60)} min`;
  if (!g) { const calm = flat(w).filter((s) => !s.raw && !s.ramp).sort((a, b) => b.sec - a.sec)[0]; return calm ? `${min} @ ${wattText([calm])} W` : min; }
  const n = w.segs.filter((x) => inside(x).some((s) => steps.includes(s))), first = steps[0], shape = g.steps ? `${g.sets > 1 ? `${g.sets}x` : ""}${g.reps}x${durText(first.sec)}` : n.length > 1 && steps.every((s) => s.sec === first.sec) ? `${n.length}x${durText(first.sec)}` : durText(first.sec);
  return `${shape} @ ${wattText(steps)} W, ${min}`;
}

// ---- Ändern. Alle Funktionen verändern w direkt und bekommen die id aus der Oberfläche.
const all = (w) => w.segs.flatMap((g) => (g.steps ? [...g.steps, ...(g.pause ? [g.pause] : [])] : [g]));
export const find = (w, sid) => all(w).find((s) => s.id === sid);
export const setSec = (s, sec) => { s.sec = clampS(sec); };
export function setWatt(s, a, b, ftp) {
  if (s.raw) return;
  if (s.ramp) { const snap = (x) => Math.round(Math.max(30, Math.round(x / ftp * 100)) * ftp / 100); s.a = snap(a); s.b = snap(b); return; }
  [s.a, s.b] = [clampW(a), clampW(b)].sort((x, y) => x - y);
}
export const addWatt = (s, d, ftp) => { const by = s.ramp ? Math.sign(d) * Math.max(Math.abs(d), Math.ceil(ftp / 100)) : d; setWatt(s, s.a + by, s.b + by, ftp); };
// Nächster runder Wert: unter 1 min in 5 s, bis 5 min in 30 s, bis 20 min in 1 min, darüber in 5 min
export function nextSec(sec, dir) { const q = dir < 0 ? sec - 1 : sec, n = q < 60 ? 5 : q < 300 ? 30 : q < 1200 ? 60 : 300; return clampS(dir > 0 ? Math.floor(sec / n) * n + n : Math.ceil(sec / n) * n - n); }
export const setReps = (g, n) => { g.reps = Math.min(40, Math.max(1, Math.round(n))); };
export function setSets(w, g, n) { g.sets = Math.min(10, Math.max(1, Math.round(n))); if (g.sets > 1 && !g.pause) { const p = Math.round(w.ftp * .45); g.pause = { id: id(), sec: 240, ramp: false, a: p, b: p, tail: "" }; } }
const fresh = (s) => ({ ...structuredClone(s), id: id() });
export function copyOf(w, sid) {
  const i = w.segs.findIndex((g) => g.id === sid); if (i >= 0) { const g = w.segs[i], n = fresh(g); if (n.steps) { n.steps = n.steps.map(fresh); if (n.pause) n.pause = fresh(n.pause); } w.segs.splice(i + 1, 0, n); return n.id; }
  for (const g of w.segs) { const k = g.steps?.findIndex((s) => s.id === sid) ?? -1; if (k >= 0) { const n = fresh(g.steps[k]); g.steps.splice(k + 1, 0, n); return n.id; } }
}
export function remove(w, sid) {
  if (w.segs.some((g) => g.id === sid)) { if (w.segs.length > 1) w.segs = w.segs.filter((g) => g.id !== sid); return; }
  for (const g of w.segs) if (g.steps?.length > 1) g.steps = g.steps.filter((s) => s.id !== sid);
}
// Neue Serie vor dem Ausfahren: 4 × 1 min zügig, zum Weiterbauen
export function addSet(w) {
  const W = (p) => Math.round(w.ftp * p / 5) * 5, s = (sec, p) => ({ id: id(), sec, ramp: false, a: W(p), b: W(p), tail: "" }), g = { id: id(), reps: 4, sets: 1, pause: null, steps: [s(60, 1.05), s(120, .5)] };
  const last = w.segs.at(-1), end = last && !last.steps && (last.ramp || last.raw || pct(last, w.ftp) < 58) && w.segs.length > 1; w.segs.splice(end ? w.segs.length - 1 : w.segs.length, 0, g); return g.id;
}

// Dauer wie geplant halten: Der längste lockere Abschnitt gleicht aus. Ist keiner da, kommt einer vor das Ausfahren.
const calmSeg = (w) => w.segs.filter((g) => !g.steps && !g.ramp && !g.raw && pct(g, w.ftp) >= 50 && pct(g, w.ftp) < 76).sort((x, y) => y.sec - x.sec)[0];
export const canFit = (w, sec) => { const d = sec - seconds(w); return d > 0 || (calmSeg(w)?.sec || 0) + d >= 60; };
export function fit(w, sec) {
  const d = sec - seconds(w), c = calmSeg(w); if (!d || !canFit(w, sec)) return;
  if (c) c.sec += d; else { const p = Math.round(w.ftp * .57); w.segs.splice(Math.max(0, w.segs.length - 1), 0, { id: id(), sec: d, ramp: false, a: p, b: p, tail: "" }); }
}

// ---- Name: „3x12“, „30/30“, „+ 6x30 s“ und die Dauer ziehen mit, alles andere bleibt (an den Schlüsselwörtern erkennt die App die Art der Einheit)
function tokens(g, ftp) {
  if (!g.steps) return {}; const h = g.steps.filter((s) => hard(s, ftp)), f = h[0]; if (!f) return {};
  const rest = g.steps.find((s) => s !== f), cyc = g.steps.reduce((t, s) => t + s.sec, 0) / 60, m = f.sec / 60;
  return { sprint: f.sec < 60 ? `${g.sets * g.reps}x${f.sec} s` : null, slash: rest && f.sec < 120 ? `${f.sec}/${rest.sec}` : null,
    minutes: f.sec >= 60 && h.length === 1 && g.sets === 1 ? `${g.reps}x${+m.toFixed(1)}` : null, waves: h.length > 1 && h.length === g.steps.length ? `${g.sets}x${Math.round(g.reps * cyc)}` : null, sets: f.sec < 120 ? `${g.sets}x${g.reps}` : null };
}
const re = (t) => new RegExp(`(?<![\\d/])${t.replace(/ /g, "\\s*")}(?![\\d/])`);
export function rename(name, base, now) {
  let out = name;
  for (const g of base.segs) {
    const a = tokens(g, base.ftp), n = now.segs.find((x) => x.id === g.id), b = n ? tokens(n, now.ftp) : {};
    if (a.sprint && !b.sprint && !b.minutes && re(a.sprint).test(out)) { out = out.replace(new RegExp(`\\s*\\+\\s*${a.sprint.replace(/ /g, "\\s*")}`), ""); continue; }
    if (a.slash && b.slash) out = out.replace(re(a.slash), b.slash.replace("/", "\u0001"));
    for (const k of ["sprint", "waves", "minutes", "sets"]) if (a[k] && b[k] && re(a[k]).test(out)) { out = out.replace(re(a[k]), b[k].replace("x", "\u0002")); break; }
  }
  const t0 = Math.round(seconds(base) / 60), t1 = Math.round(seconds(now) / 60);
  if (t0 !== t1) { const hm = `${Math.floor(t1 / 60)}:${String(t1 % 60).padStart(2, "0")} h`;
    if (/\d+:\d\d\s*h/.test(out)) out = out.replace(/\d+:\d\d\s*h/, hm); else if (/\d+\s*min/.test(out)) out = out.replace(/\d+\s*min/, `${t1} min`); else out = out.replace(/^(Z2 )\d{2,3}\b/, `$1${t1}`); }
  return out.replace(/\u0001/g, "/").replace(/\u0002/g, "x");
}

// ---- Was an der Änderung auffällt. Nur Hinweise, verboten wird nichts.
export function editHints(kind, plan, now, { warn = "", indoor = false, more = false } = {}) {
  const out = [], a = work(plan), b = work(now), top = (x) => Math.max(...x.steps.map((s) => s.b)), long = (w) => Math.max(0, ...w.segs.filter((g) => g.steps && inside(g).some((s) => hard(s, w.ftp))).map((g) => g.steps.find((s) => !hard(s, w.ftp))?.sec || 0));
  const easy = kind === "z2" || kind === "fatmax";
  if (!easy && a.main && b.main && top(b) - top(a) >= 8) out.push(`${top(b) - top(a)} W über dem Plan. Bei dir steigt zuerst die Zeit, dann die Watt. Hinten raus wird es sonst eng.`);
  if (kind === "threshold" && a.main && b.main && long(now) < long(plan)) out.push("Kürzere Pausen als geplant. Bei Schwelle bleiben die Pausen besser so lang wie im Plan.");
  if (easy && b.sec - (a.main ? a.sec : 0) >= 600) out.push("Damit ist es keine lockere Fahrt mehr. Zwischen zwei harten Einheiten sollten 48 h liegen.");
  if (more && warn) out.push(warn);
  if (indoor && seconds(now) > 9000 && seconds(now) > seconds(plan)) out.push("Über 2:30 h auf der Rolle wird es zäh. Länger besser draußen.");
  return out;
}
