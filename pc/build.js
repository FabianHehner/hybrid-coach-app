// Rechnet alles aus, was das Dashboard zeigt. Reine Funktion ohne Dateien und ohne Netz:
// im Browser füttert sie live.js direkt aus intervals.icu, in Node dashboard/build_data.mjs aus den Dateien des data-Branch.
// Regeln und Bewertungen kommen aus der App (../js), damit Dashboard und App nie verschieden urteilen.
import { fuelRows } from "../js/fuel.js";
import { rate, planSteps, wattsOf } from "../js/review.js";
import { KIND, SST_FROM, classify, hardTone, decide, readiness, weekContext } from "../js/rules.js";
import { strip, planOf } from "../js/marker.js";
import { GOAL, BLOCKS } from "../js/config.js";
import { levelView, gymItems, itemText } from "../js/levels.js";
import { seasonItems } from "../js/season.js";
import { weekLoads } from "../js/weeks.js";
import { CI_KEYS } from "../js/checkin.js";
import { setupOf } from "../js/strength.js";
import { BLOCK_DETAIL, BLOCK_FOCUS, CTL_PATH, COHORT, WEIGHT_PATH, LIFTS, MUSCLES, musclesOf } from "./plan.js";

export const START = "2026-06-01";                // Beginn der Verläufe (Saisonaufbau)

const dayOf = (x) => x.start_date_local.slice(0, 10);
const shift = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const monday = (s) => shift(s, -((new Date(s + "T12:00:00Z").getUTCDay() + 6) % 7));
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const sum = (xs, f) => xs.reduce((s, x) => s + (f(x) || 0), 0);
const isRide = (x) => /Ride/.test(x.type || "");
const isGym = (x) => x.type === "WeightTraining";


// raw = { today, at, activities, wellness, events, athlete, hevy, routines, notes, streams: {id: {watts, heartrate, time}}, curves?: {d90, d28} }
export function build(raw) {
const TODAY = raw.today, notes = raw.notes || [];
const acts = raw.activities.filter((a) => a.start_date_local && a.type && dayOf(a) <= TODAY).map((a) => ({ ...a }))
  .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local));
const wellAll = [...raw.wellness].sort((a, b) => a.id.localeCompare(b.id));
const well = wellAll.filter((w) => w.id <= TODAY);
const season = seasonItems(raw.events, acts, TODAY);   // ganzer Plan bis zum Rennen für den Plan-Tab, alles andere rechnet mit den nächsten 6 Wochen
const events = raw.events.filter((e) => e.category === "WORKOUT" && dayOf(e) <= shift(TODAY, 42) && !/-orig$/.test(e.external_id || "") && !/^Original/.test(e.name || ""))
  .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local));
const athlete = raw.athlete, hevy = [...raw.hevy].sort((a, b) => a.date_local.localeCompare(b.date_local)), routines = raw.routines || [];
const ride = (athlete.sportSettings || []).find((s) => (s.types || []).includes("Ride")) || {};
const FTP = ride.ftp || 300;
if (!well.length || !acts.length) throw new Error("Keine Daten");
const streams = (id) => raw.streams?.[id] || null;

// ---------------------------------------------------------------- Tage und Wochen
// Krafteinheiten über die Hevy-Verbindung kommen ohne Last nach intervals.icu: dann zählt die Session-RPE-Last aus Hevy.
const hevyFor = (a) => hevy.find((h) => Math.abs(new Date(h.date_local) - new Date(a.start_date_local)) < 3 * 36e5) || hevy.find((h) => h.date_local.slice(0, 10) === dayOf(a));
const gaps = [];
for (const a of acts.filter((x) => isGym(x) && x.icu_training_load == null)) { const h = hevyFor(a); if (h?.load) { a.icu_training_load = h.load; if (dayOf(a) > shift(TODAY, -28)) gaps.push({ d: dayOf(a), load: h.load }); } }
const loadOn = {}; for (const a of acts) { const d = (loadOn[dayOf(a)] ??= { ride: 0, gym: 0, sec: 0 }); if (isGym(a)) d.gym += a.icu_training_load || 0; else d.ride += a.icu_training_load || 0; if (isRide(a)) d.sec += a.moving_time || 0; }
const watch = well.map((w) => w.readiness);
const days = well.filter((w) => w.id >= START).map((w) => ({
  d: w.id, ctl: r1(w.ctl), atl: r1(w.atl), ride: loadOn[w.id]?.ride || 0, gym: loadOn[w.id]?.gym || 0,
  rhr: w.restingHR ?? null, hrv: w.hrvSDNN != null ? Math.round(w.hrvSDNN) : null, sleep: w.sleepSecs ? r1(w.sleepSecs / 3600) : null,
  ready: w.readiness ?? null, eftp: r1(w.sportInfo?.[0]?.eftp) }));

// Sekunden je Bereich: Grundlage bis 75 % FTP, Tempo (Grauzone) 76–83 %, Schwelle 84–105 % mit Sweet Spot, VO2max 106–150 % (30/30 und 30/15 liegen bei 120–130 %), Sprint darüber.
// intervals.icu liefert Z3 (76–90 %), Z4 (91–105 %) und überlappend SS (84–97 %). Daraus lässt sich der Teil von Z3 ab 84 % eingrenzen: exakt, wenn
// Z3 oder Z4 leer ist (Blöcke auf der Rolle), sonst anteilig. Gegen 60 Fahrten mit 1-Hz-Daten geprüft (01.01.2027): Rolle auf 1 min genau, draußen meist 1–3 min daneben.
function zoneSecs(a) {
  const t = Object.fromEntries((a.icu_zone_times || []).map((q) => [q.id, q.secs])), z = (i) => t[`Z${i}`] || 0, z3 = z(3), z4 = z(4), ss = t.SS || 0;
  const sweet = z3 ? Math.max(0, ss - z4, Math.min(z3, ss, ss * z3 / (z3 + z4))) : 0;
  return { base: z(1) + z(2), tempo: z3 - sweet, thr: z4 + sweet, vo2: z(5) + z(6), spr: z(7) };
}
const FOCUS0 = { base: 0, tempo: 0, thr: 0, vo2: 0, spr: 0 }, hrs = (s) => Math.round(s / 360) / 10;

const weeks = [];
for (let m = monday(START); m <= TODAY; m = shift(m, 7)) {
  const z = shift(m, 6), xs = acts.filter((a) => dayOf(a) >= m && dayOf(a) <= z), rides = xs.filter(isRide);
  const fz = { ...FOCUS0 }; rides.forEach((a) => { const z = zoneSecs(a); for (const k in fz) fz[k] += z[k]; });
  weeks.push({ m, h: Math.round(sum(rides, (a) => a.moving_time) / 360) / 10, ride: Math.round(sum(xs.filter((a) => !isGym(a)), (a) => a.icu_training_load)),
    gym: Math.round(sum(xs.filter(isGym), (a) => a.icu_training_load)), gymN: xs.filter(isGym).length, rideN: rides.length,
    easy: hrs(fz.base), tempo: hrs(fz.tempo), thr: hrs(fz.thr), top: hrs(fz.vo2 + fz.spr),
    // Fokus je Woche in Minuten, Kraft = Zeit im Gym
    focus: { ...Object.fromEntries(Object.entries(fz).map(([k, v]) => [k, Math.round(v / 60)])), gym: Math.round(sum(xs.filter(isGym), (a) => a.moving_time) / 60) },
    rest: Math.max(0, hrs(sum(rides, (a) => a.moving_time) - sum(Object.values(fz), (v) => v))) });
}

// Geplanter Fokus der laufenden und kommenden Wochen, aus den Schritten der Einheiten im Kalender
const isDone = (e) => acts.some((a) => dayOf(a) === dayOf(e) && (isGym(a) ? isGym(e) : isRide(a) && !isGym(e)));
const open = events.filter((e) => dayOf(e) >= TODAY && !isDone(e)), minOf = (e) => Math.round((e.moving_time || 0) / 60);
for (let m = monday(TODAY); open.length && m <= dayOf(open[open.length - 1]); m = shift(m, 7)) {
  let w = weeks.find((x) => x.m === m); if (!w) weeks.push(w = { m, ahead: true, h: 0, ride: 0, gym: 0, gymN: 0, rideN: 0, easy: 0, tempo: 0, thr: 0, top: 0, rest: 0, focus: { ...FOCUS0, gym: 0 } });
  const pf = { ...FOCUS0, gym: 0 }, xs = open.filter((e) => monday(dayOf(e)) === m);
  for (const e of xs) { if (isGym(e)) { pf.gym += e.moving_time || 3600; continue; } for (const q of planSteps(strip(e.description || ""), FTP)) { const c = (q.lo + q.hi) / 2; pf[c <= 75 ? "base" : c < SST_FROM ? "tempo" : c <= 105 ? "thr" : c <= 150 && q.sec >= 20 ? "vo2" : "spr"] += q.sec; } }
  w.plan = Object.fromEntries(Object.entries(pf).map(([k, v]) => [k, Math.round(v / 60)]));
}
weeks.forEach((w) => { if (BLOCKS.some((b) => b.deload && monday(b.deload) === w.m)) w.deload = true; });
// Ein Wort je Woche: was sie im Vergleich zu den stärksten Wochen ausgemacht hat. Kraft bleibt außen vor, die ist jede Woche gleich.
{ const all = (w, k) => w.focus[k] + (w.plan?.[k] || 0), max = (k) => Math.max(1, ...weeks.map((w) => all(w, k))), top = { base: max("base"), thr: max("thr"), vo2: max("vo2") };
  weeks.forEach((w) => { const z = shift(w.m, 6), r = Object.fromEntries(Object.entries(top).map(([k, m]) => [k, all(w, k) / m])), over = z < TODAY;
    const test = acts.some((a) => isRide(a) && dayOf(a) >= w.m && dayOf(a) <= z && /\btest\b/i.test(a.name || "")) || events.some((e) => dayOf(e) > TODAY && dayOf(e) >= w.m && dayOf(e) <= z && /^test\b/i.test(e.name || ""));
    w.name = test ? "Test" : over && w.h < 2.5 && w.gymN < 2 ? "Pause" : w.deload ? "Leicht" : r.thr > .75 && r.vo2 > .75 ? "Intensiv" : { base: "Grundlage", thr: "Schwelle", vo2: "VO2max" }[Object.entries(r).sort((a, b) => b[1] - a[1])[0][0]]; }); }

// ---------------------------------------------------------------- Verteilung: nach Zeit und nach Fahrten
// Drei Stufen nach Fabians Regel (01.01.2027): locker bis 75 % FTP, Tempo 76 bis 83 % (Grauzone), hart ab 84 % (Schwelle mit Sweet Spot und VO2max zusammen).
// Eine Fahrt heißt nach ihrem Reiz: VO2max ab 8 min über 105 % FTP, Schwelle ab 20 min und zugleich 15 % der Fahrzeit ab 84 %. Reicht es nur mit dem Tempo zusammen, ist es eine Tempofahrt und zählt weder als locker noch als hart.
// Der Anteil zählt mit, weil draußen jede Kuppe ein paar Sekunden über 75 % bringt und sich das auf langen Z2-Fahrten summiert.
// War eine harte Einheit geplant, reichen 10 min, damit auch ein abgebrochener Block zählt.
// Zwei Fahrten mit weniger als 60 min Pause sind eine Einheit. Gym zählt nicht mit.
const PARTS = ["easy", "tempo", "thr", "top"];
const zoneMin = (a) => { const s = zoneSecs(a), z = { easy: s.base / 60, tempo: s.tempo / 60, thr: s.thr / 60, top: (s.vo2 + s.spr) / 60 }; if (sum(PARTS, (k) => z[k]) < 1 && (a.icu_intensity ?? 99) < 70) z.easy = a.moving_time / 60; return z; };
const rideSessions = []; let prevEnd = 0;
for (const a of acts.filter((x) => isRide(x) && x.moving_time >= 900 && dayOf(x) >= START)) {
  const z = zoneMin(a), t = Date.parse(a.start_date_local.slice(0, 19) + "Z"), q = rideSessions[rideSessions.length - 1];
  if (q && q.d === dayOf(a) && t - prevEnd < 36e5) { for (const k in z) q[k] += z[k]; q.min += a.moving_time / 60; } else rideSessions.push({ d: dayOf(a), min: a.moving_time / 60, ...z });
  prevEnd = t + (a.elapsed_time || a.moving_time) * 1000;
}
const keyDays = new Set(events.filter((e) => !isGym(e) && KIND[classify(planOf(e))].key).map(dayOf));
rideSessions.forEach((q) => { const need = keyDays.has(q.d) ? 10 : Math.max(20, 0.15 * sum(PARTS, (k) => q[k])), hard = q.thr + q.top;
  q.cls = q.top >= 8 ? "top" : hard >= need ? "thr" : q.tempo + hard >= need ? "tempo" : "easy"; for (const k of ["min", ...PARTS]) q[k] = Math.round(q[k]); });
// Trainingsart nach Zeit. Polarisiert: locker > hart > Tempo und Polarization-Index log10(locker / Tempo × hart × 100) > 2 (Formel und Grenze aus Treff et al. 2019).
// Achtung: In der Forschung liegt die Schwelle in der Mitte, nicht bei hart. Dieselben Wochen heißen dort oft pyramidal. Die Zuordnung hier ist Fabians Entscheidung.
// Pyramidal: locker > Tempo > hart. Schwellenlastig: ab 40 % zwischen 76 und 105 % FTP (Sun et al. 2025: 40 bis 60 %).
// Eigene Praxisgrenzen, keine Studienwerte: polarisiert erst ab 5 % hart, sonst ab 90 % locker Grundlage.
function kindOf(min) {
  const all = sum(PARTS, (k) => min[k]); if (!all) return "none";
  const low = min.easy / all, mid = min.tempo / all, hard = (min.thr + min.top) / all;
  if ((min.tempo + min.thr) / all >= .4) return "threshold";
  if (hard >= .05 && low > hard && hard > mid && Math.log10(low / (mid || .01) * hard * 100) > 2) return "polarized";
  return low >= .9 ? "base" : hard > mid ? "near" : "pyramidal";
}
function spread(from, to) {
  const xs = rideSessions.filter((q) => q.d >= from && q.d <= to), min = Object.fromEntries(PARTS.map((k) => [k, sum(xs, (q) => q[k])])), all = sum(PARTS, (k) => min[k]) || 1, pc = (v) => Math.round(v / all * 1000) / 10; min.hard = min.thr + min.top;
  const n = Object.fromEntries(PARTS.map((k) => [k, xs.filter((q) => q.cls === k).length])); n.hard = n.thr + n.top;
  return { share: { easy: pc(min.easy), tempo: pc(min.tempo), hard: pc(min.hard) }, min, n, kind: kindOf(min) };
}

// Puls bei gegebener Leistung: lockere Fahrten auf der Rolle, ab 40 min, unter 72 % Intensität
const ef = acts.filter((a) => a.type === "VirtualRide" && dayOf(a) >= START && a.icu_intensity && a.icu_intensity < 72 && a.moving_time >= 2400 && a.average_heartrate && a.icu_weighted_avg_watts)
  .filter((a, i, all) => !all.some((b) => b !== a && dayOf(b) === dayOf(a) && b.start_date_local < a.start_date_local))   // zweite Fahrt des Tages ist vorbelastet
  .map((a) => ({ d: dayOf(a), w: a.icu_weighted_avg_watts, hr: Math.round(a.average_heartrate), min: Math.round(a.moving_time / 60) }));

// ---------------------------------------------------------------- Bestleistungen aus den 1-Hz-Streams
const DUR = [1, 5, 15, 30, 60, 120, 180, 300, 480, 720, 1200, 1800, 2700, 3600];
function meanMax(st) {
  const W = st.watts || [], T = st.time || W.map((_, i) => i), best = {};
  let from = 0;
  for (let i = 1; i <= W.length; i++) {
    if (i < W.length && T[i] - T[i - 1] <= 5) continue;                    // Pause: nie darüber hinweg mitteln
    const cum = [0]; for (let k = from; k < i; k++) cum.push(cum[cum.length - 1] + (W[k] || 0));
    for (const n of DUR) for (let k = n; k < cum.length; k++) { const v = (cum[k] - cum[k - n]) / n; if (v > (best[n] || 0)) best[n] = v; }
    from = i;
  }
  return best;
}
function curve(from, to) {
  const best = {}, missing = [];
  for (const a of acts.filter((x) => isRide(x) && dayOf(x) > from && dayOf(x) <= to)) {
    const st = streams(a.id); if (!st?.watts) { if (a.device_watts) missing.push(dayOf(a)); continue; }
    for (const [n, v] of Object.entries(meanMax(st))) if (!best[n] || v > best[n].w) best[n] = { w: Math.round(v), d: dayOf(a) };
  }
  return { pts: DUR.filter((n) => best[n]).map((n) => ({ s: n, ...best[n] })), missing };
}
const c90 = raw.curves?.d90 || curve(shift(TODAY, -90), TODAY), c28 = raw.curves?.d28 || curve(shift(TODAY, -28), TODAY);
const at = (n) => c90.pts.find((p) => p.s === n)?.w ?? null;

// ---------------------------------------------------------------- Radar wie in der App (Fortschritt → Fahrerprofil und Balance)
const lastWeight = [...well].reverse().find((w) => w.weight), kg = lastWeight?.weight || athlete.icu_weight || GOAL.weight;
const P = GOAL.profile;
const profile = [["Sprint 5 s", 5, P.s5], ["1 min", 60, P.m1], ["5 min", 300, P.m5], ["20 min", 1200, P.m20], ["60 min", 3600, P.m60]]
  .map(([label, n, goal]) => ({ label, is: at(n), goal, unit: "W", v: at(n) ? at(n) / goal : 0, d: c90.pts.find((p) => p.s === n)?.d }));
const cur = well[well.length - 1], a28 = acts.filter((a) => dayOf(a) > shift(TODAY, -28)), w14 = well.slice(-14);
const zt = { low: 0, all: 0 }; a28.forEach((a) => (a.icu_zone_times || []).forEach((z) => { if (/^Z[1-7]$/.test(z.id)) { zt.all += z.secs; if (z.id === "Z1" || z.id === "Z2") zt.low += z.secs; } }));
const sleep14 = mean(w14.map((w) => (w.sleepSecs ? w.sleepSecs / 3600 : null))), rhr14 = mean(w14.map((w) => w.restingHR));
const low = zt.all ? zt.low / zt.all : null, gym28 = a28.filter(isGym).length, ratio = at(1200) && at(300) ? at(1200) / at(300) : null;
const de = (x, n = 0) => (x == null ? "–" : x.toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n }));
const balance = [
  { label: "Fitness", v: cur.ctl / GOAL.ctl, is: `CTL ${de(cur.ctl)}`, goal: `CTL ${GOAL.ctl}` },
  { label: "Schwelle", v: ratio ? ratio / 0.88 : 0, is: `20/5 min ${de(ratio, 2)}`, goal: "0,88 (20 min / 5 min)" },
  { label: "Locker-Anteil", v: low != null ? low / 0.75 : 0, is: `${de(low * 100)} %`, goal: "75 % in Z1/Z2" },
  { label: "Erholung", v: sleep14 && rhr14 ? 0.6 * Math.min(1, sleep14 / 7.5) + 0.4 * Math.min(1, 50 / rhr14) : 0, is: `${de(sleep14, 1)} h · Puls ${de(rhr14)}`, goal: "7,5 h · Puls 50" },
  { label: "Kraft", v: gym28 / 8, is: `${gym28}× in 4 Wochen`, goal: "8× in 4 Wochen" },
  { label: "Konstanz", v: a28.length / 4 / 5, is: `${de(a28.length / 4, 1)} pro Woche`, goal: "5 pro Woche" },
];

// ---------------------------------------------------------------- Vergleich mit Radfahrern bei intervals.icu (plan.js, COHORT)
// pct = Anteil der Gruppe mit weniger Leistung, zwischen den 5-%-Stufen geradlinig. Für die VO2max der Gruppe rechnet intervals.icu aus 5 min (Sitko et al. 2022).
// Fabians Wert kommt von der Uhr (sein Wunsch, 22.12.), gemessen an derselben Skala. Es zählen nur Werte nach der neuen Berechnung von Apple
// (GOAL.vo2From). Ohne so einen Wert in 90 Tagen zählt seine 5-min-Leistung.
const rank = (xs, v) => { const i = xs.findIndex((x) => x > v); return i < 0 ? 100 : i === 0 ? 0 : 5 * (i - 1 + (v - xs[i - 1]) / (xs[i] - xs[i - 1])); };
const w5 = at(5) / kg, w300 = at(300) / kg, vo5 = (w) => 16.6 + 8.87 * w, vo2w = well.findLast((w) => w.vo2max && w.id >= GOAL.vo2From && w.id <= TODAY && diff(TODAY, w.id) <= 90)?.vo2max, vo = vo2w || vo5(w300);
const cohort = { who: COHORT.who, n: COHORT.n, date: COHORT.date, marks: [
  { k: "ftp", label: "FTP", unit: "W/kg", dec: 2, v: FTP / kg, mid: COHORT.ftp[10], pct: rank(COHORT.ftp, FTP / kg) },
  { k: "vo2", label: "VO2max", unit: "", dec: 1, watch: !!vo2w, v: vo, mid: vo5(COHORT.m5[10]), pct: rank(COHORT.m5.map(vo5), vo) },
  { k: "s5", label: "Sprint 5 s", unit: "W/kg", dec: 1, v: w5, mid: COHORT.s5[10], pct: rank(COHORT.s5, w5) },
].filter((x) => x.k === "ftp" || (x.k === "vo2" ? vo2w || w300 : w5) > 0).map((x) => ({ ...x, v: Math.round(x.v * 100) / 100, mid: Math.round(x.mid * 100) / 100, pct: Math.min(99, Math.max(1, Math.round(x.pct))) })) };

// ---------------------------------------------------------------- Einheiten
const cleanName = (n = "") => n.replace(/^(Deload: )?Zwift - (Intervals icu: )?/, "").trim();
const clean = (t = "") => strip(t).replace(/\s*\((?:v\d|\d+\.\d+\.: )[^()]*\)/g, "").replace(/\s+([.,:])/g, "$1").trim();
const sameKind = (a, e) => isGym(a) === isGym(e) && (isGym(a) || isRide(a));
const routineFor = (ev) => {
  const t = /Hevy:\s*(.+?\d{2}\.\d{2}\.)/.exec(ev?.description || "")?.[1];
  return t ? [...routines].reverse().find((r) => r.title.startsWith(t)) || null : null;
};
// Übungen der geplanten Einheit: aus der Hevy-Routine, sonst aus dem Text im Kalender
const planItems = (ev) => gymItems(planOf(ev).description).map((x) => ({ name: x.name, n: x.sets, text: itemText(x), muscles: musclesOf(x.name) }));
const working = (ex) => ex.sets.filter((s) => s.type !== "warmup");
const setText = (sets) => {                                              // „3×5 @ 60“ oder „5/5/4 @ 62,5“
  const reps = sets.map((s) => s.reps), kgs = sets.map((s) => s.weight_kg).filter((x) => x), same = new Set(reps).size === 1;
  const w = kgs.length ? ` @ ${[...new Set(kgs)].map((k) => de(k, k % 1 ? 1 : 0)).join("/")} kg` : "";
  return `${same ? `${sets.length}×${reps[0]}` : reps.join("/")}${w}`;
};

function trace(st, n = 240) {
  const W = (st.watts || []).map((x) => x || 0), H = st.heartrate || [], k = Math.max(1, Math.ceil(W.length / n)), w = [], h = [];
  for (let i = 0; i < W.length; i += k) { w.push(Math.round(mean(W.slice(i, i + k)))); const x = H.slice(i, i + k).filter(Boolean); h.push(x.length ? Math.round(mean(x)) : null); }
  return { step: k, w, h };
}

function rideSession(group, ev) {
  const plan = ev ? { ...planOf(ev), description: strip(planOf(ev).description || "") } : null;
  const main = [...group].sort((a, b) => (b.icu_training_load || 0) - (a.icu_training_load || 0))[0], st = streams(main.id);
  const res = st ? rate({ act: main, event: plan, streams: st, ftp: main.icu_ftp || FTP }) : null;
  const rest = group.filter((a) => a !== main && a.moving_time > 600), blocks = res?.rows?.length ? res.rows : [];
  const missing = /Block(e)? fehlt|Blöcke fehlt/.test((res?.why || []).join(" "));
  const kind = plan ? classify(plan) : "z2", easy = plan && !KIND[kind].key;
  let word = "Gefahren", tone = "info";
  if (res?.score != null) {
    tone = res.tone;
    word = missing ? "Abgebrochen" : easy ? (res.score >= 85 ? "Locker geblieben" : res.score >= 70 ? "Etwas zu hoch" : "Zu hoch gefahren") : res.score >= 85 ? "Getroffen" : res.score >= 70 ? "Knapp verfehlt" : "Verfehlt";
    if (missing && tone === "good") tone = "warn";
  } else if (kind === "test") { word = "Test gefahren"; tone = "good"; }
  const facts = [["Dauer", `${Math.round(sum(group, (a) => a.moving_time) / 60)} min`], ["Watt (NP)", `${main.icu_weighted_avg_watts ?? "–"} W`],
    ["Puls Ø / max", `${Math.round(main.average_heartrate || 0) || "–"} / ${main.max_heartrate ?? "–"}`], ["Load", `${Math.round(sum(group, (a) => a.icu_training_load))}${ev?.icu_training_load ? ` von ${ev.icu_training_load}` : ""}`]];
  const extra = rest.map((a) => `Danach ${Math.round(a.moving_time / 60)} min locker mit ${a.icu_weighted_avg_watts} W bei Puls ${Math.round(a.average_heartrate)}.`).join(" ");
  const cap = /HF(?:-Deckel| ≤)\s*(\d{3})/.exec(plan?.description || "")?.[1] || /Deckel\s*(\d{3})/.exec(plan?.description || "")?.[1];
  return { kind: "ride", type: KIND[kind].label, d: dayOf(main), name: plan?.name || cleanName(main.name), word, tone, score: res?.score ?? null, headline: (res?.headline || "").replace(/(\d+)–\1\b/g, "$1"), blocks, extra, next: res?.next || "",
    why: (res?.why || []).map((x) => x.replace(/(\d+)–\1\b/g, "$1")), facts, cap: cap ? +cap : null, trace: st ? trace(st) : null, steps: plan ? planSteps(plan.description, FTP).map((s) => ({ ...s, w: wattsOf(s, FTP) })) : [] };
}

function gymSession(act, ev) {
  const log = hevyFor(act);
  const rt = routines.find((r) => log && r.title === log.title) || routineFor(ev);
  const did = (log?.exercises || []).map((e) => ({ name: e.name, sets: e.sets.length, text: setText(e.sets), rpe: r1(mean(e.sets.map((s) => s.rpe))), lower: !!e.is_lower }));
  const planned = rt ? sum(rt.exercises.filter((e) => !/optional/i.test(e._name)), (e) => working(e).length) : ev ? planItems(ev).reduce((t, x) => t + x.n, 0) || null : null, done = sum(did, (e) => e.sets);
  const planLower = rt ? rt.exercises.some((e) => /Squat|Trap|Beinpresse|RDL/.test(e._name)) : true;
  const lowerExtra = did.filter((e) => e.lower), target = /Ziel-RPE\s*(\d+(?:,\d)?(?:–\d+(?:,\d)?)?)/.exec(`${ev?.description || ""} ${rt?.notes || ""}`)?.[1];
  const rpe = log?.session_rpe ?? null, hi = target ? parseFloat(target.split("–").pop().replace(",", ".")) : null, high = rpe && hi && rpe > hi + 0.4;
  const extra = rt && !planLower && lowerExtra.length ? `Zusätzlich ${lowerExtra.map((e) => `${e.name.replace(/ \(.+\)/, "")} ${e.text}`).join(", ")}, geplant war nur Oberkörper.` : "";
  const main = /Back Squat|Trap Bar/.exec(ev?.name || "")?.[0], left = main && did.length && !did.some((e) => (main === "Trap Bar" ? /Kreuzheben|Trap/ : /^Squat/).test(e.name));
  return { kind: "gym", type: /Gym B/.test(ev?.name || log?.title || "") ? "Gym B" : "Gym A", d: dayOf(act), name: left ? `${ev.name.split(" · ")[0]} · Ohne ${main}` : ev?.name || log?.title || act.name, word: extra ? "Mehr als geplant" : high ? "Schwerer als geplant" : "Erledigt",
    tone: extra || high ? "warn" : "good", score: null, headline: `${done}${planned ? ` von ${planned}` : ""} Sätze${rpe ? ` · RPE ${de(rpe, 1)}${target ? ` (Ziel ${target})` : ""}` : ""}`,
    blocks: [], extra, next: extra && events.some((e) => dayOf(e) === shift(dayOf(act), 1) && KIND[classify(e)].key) ? "Beine am Tag vor einer Key-Einheit weglassen." : high ? "Nächstes Mal gleiche Gewichte, RPE im Ziel halten." : "Gewichte nach Satz-1-Check steigern.",
    why: [], facts: [["Dauer", `${log?.duration_min || Math.round(act.moving_time / 60)} min`], ["Sätze", String(done)], ["Volumen", `${de(sum(log?.exercises || [], (e) => e.volume_kg) / 1000, 1)} t`], ["RPE", de(rpe, 1)]], did };
}

const eventOn = (d, a) => events.find((e) => e.id === a.paired_event_id) || events.find((e) => dayOf(e) === d && sameKind(a, e));
function sessionsOn(d) {
  const xs = acts.filter((a) => dayOf(a) === d), rides = xs.filter((a) => isRide(a) && a.moving_time > 600), gyms = xs.filter(isGym), out = [];
  if (rides.length) { const paired = rides.find((a) => a.paired_event_id) || rides[0]; out.push({ t: rides[0].start_date_local, s: rideSession(rides, eventOn(d, paired)) }); }
  gyms.forEach((a) => out.push({ t: a.start_date_local, s: gymSession(a, eventOn(d, a)) }));
  return out.sort((a, b) => b.t.localeCompare(a.t)).map((x) => x.s);
}
const last = []; for (let d = TODAY; last.length < 3 && d >= START; d = shift(d, -1)) last.push(...sessionsOn(d)); last.length = Math.min(3, last.length);

// Mit Check-in rechnet dieselbe Regel wie in der App, für heute kommt eine empfohlene Stufe dazu
const wNow = well.find((w) => w.id === TODAY) || {}, checkin = raw.checkin || (CI_KEYS.every((k) => wNow[k] != null) ? Object.fromEntries(CI_KEYS.map((k) => [k, wNow[k]])) : null);
const ready = readiness({ wellness: well, checkin, date: TODAY }), lastWatch = [...well].reverse().find((w) => w.readiness != null);
const recOf = (e) => { if (!checkin || dayOf(e) !== TODAY) return null; const now = new Date(raw.at || `${TODAY}T12:00:00`), ctx = weekContext({ now, date: TODAY, acts, events, wellness: well });
  const o = decide({ event: planOf(e), ready, checkin, ftp: FTP, ctx }).options.find((x) => x.recommended); return o ? { key: o.level, why: o.why } : null; };
const levelsOf = (e) => levelView(e, { ftp: FTP, events });
const next = events.filter((e) => dayOf(e) > TODAY || (dayOf(e) === TODAY && !isDone(e))).slice(0, 3).map((e) => {
  const p = planOf(e), kind = classify(p), rt = isGym(e) ? routineFor(e) : null, desc = strip(p.description || "");
  const cap = /HF(?:-Deckel| ≤)\s*(\d{3})/.exec(desc)?.[1] || /Deckel\s*(\d{3})/.exec(desc)?.[1];
  const rpm = desc.split("\n").map((l) => /(\d+)rpm/.exec(l)?.[1]).filter(Boolean);
  return { id: e.id ?? null, levels: levelsOf(e), rec: recOf(e), kind: isGym(e) ? "gym" : "ride", indoor: e.indoor === true, type: KIND[kind].label, key: !!KIND[kind].key, d: dayOf(e), name: p.name, cap: cap ? +cap : null, rpm: [...new Set(rpm)].map(Number),
    exercises: rt ? rt.exercises.map((x) => ({ name: x._name, text: setText(working(x)), warm: x.sets.filter((s) => s.type === "warmup").map((s) => `${s.weight_kg}×${s.reps}`).join(", "), rest: x.rest_seconds, muscles: musclesOf(x._name) })) : isGym(e) ? planItems(e) : [] };
});

// ---------------------------------------------------------------- Woche und Blöcke
const mon = monday(TODAY), week = [...Array(7)].map((_, i) => { const d = shift(mon, i); return { d, items: events.filter((e) => dayOf(e) === d).map((e) => ({ n: planOf(e).name, k: isGym(e) ? "gym" : ({ over: "key over", thr: "key", "": "z2" })[hardTone(planOf(e))], min: Math.round((e.moving_time || 0) / 60), done: isDone(e), past: d < TODAY })) }; });
const inWeek = (x) => dayOf(x) >= mon && dayOf(x) <= shift(mon, 6), wa = acts.filter(inWeek), we = events.filter(inWeek);
const weekSum = { h: sum(wa.filter(isRide), (a) => a.moving_time) / 3600, hPlan: sum(we.filter((e) => !isGym(e)), (e) => e.moving_time) / 3600,
  tss: sum(wa.filter(isRide), (a) => a.icu_training_load), tssPlan: sum(we.filter((e) => !isGym(e)), (e) => e.icu_training_load), gym: wa.filter(isGym).length, gymPlan: we.filter(isGym).length };
const blocks = BLOCKS.map((b) => {
  const now = TODAY >= b.from && TODAY <= b.to;
  const keys = now ? events.filter((e) => dayOf(e) >= b.from && dayOf(e) <= b.to && KIND[classify(planOf(e))].key && KIND[classify(planOf(e))].ride).map((e) => {
    const d = dayOf(e), s = isDone(e) ? sessionsOn(d).find((x) => x.kind === "ride") : null;
    const ill = notes.find((n) => d >= n.from && d <= n.to);
    return { d, n: planOf(e).name, over: hardTone(planOf(e)) === "over", state: s ? (s.tone === "good" ? "done" : "part") : d < TODAY ? "miss" : "plan", word: s?.word || (d < TODAY ? ill?.label || "Ausgefallen" : null) };
  }) : [];
  return { ...b, ...BLOCK_DETAIL[b.n], short: BLOCK_FOCUS[b.n], now, past: b.to < TODAY, weeks: Math.round((diff(b.to, b.from) + 1) / 7), week: now ? Math.floor(diff(TODAY, b.from) / 7) + 1 : null, keys };
});

// ---------------------------------------------------------------- Fitness-Pfad: Ist, Kalender, Plan
const lastEvent = events.length ? dayOf(events[events.length - 1]) : TODAY;
const calendar = wellAll.filter((w) => w.id > TODAY && w.id <= lastEvent).map((w) => ({ d: w.id, ctl: r1(w.ctl) }));
const path = CTL_PATH.filter((p) => p.d > lastEvent);

// ---------------------------------------------------------------- Kraft
const e1 = (s, bw) => { const w = (s.weight_kg || 0) + bw; return w && s.reps && s.rpe ? w * (1 + (s.reps + 10 - s.rpe) / 30) : null; };
const lifts = LIFTS.map((l) => ({ key: l.key, label: l.label, body: l.body ? kg : null, lines: l.lines.map(({ re, name, goal }) => ({ name: name || l.label, goal, pts: hevy.map((h) => {
  const top = h.exercises.filter((e) => re.test(e.name)).flatMap((e) => e.sets).map((s) => [e1(s, l.body ? kg : 0), s]).filter(([v]) => v).sort((a, b) => b[0] - a[0])[0]; if (!top) return null;
  const [v, q] = top, w = q.weight_kg ? `${de(q.weight_kg, q.weight_kg % 1 ? 1 : 0)} kg × ` : ""; return { d: h.date_local.slice(0, 10), v: r1(v), t: `${l.body && w ? "+" : ""}${w}${q.reps}${w ? "" : " Wdh"} @ ${de(q.rpe, q.rpe % 1 ? 1 : 0)}` }; }).filter(Boolean) })), often: l.often }))
  .filter((l) => !l.often || l.lines[0].pts.filter((p) => p.d > shift(TODAY, -42)).length >= l.often);
const unknown = new Set();
const setsIn = (from) => { const m = Object.fromEntries(MUSCLES.map(([k]) => [k, 0]));
  hevy.filter((h) => h.date_local.slice(0, 10) > from && h.date_local.slice(0, 10) <= TODAY).forEach((h) => h.exercises.forEach((e) => { const mm = musclesOf(e.name); if (!Object.keys(mm).length) unknown.add(e.name); for (const [k, f] of Object.entries(mm)) m[k] += f * e.sets.length; })); return m; };
const s7 = setsIn(shift(TODAY, -7)), s28 = setsIn(shift(TODAY, -28)), s84 = setsIn(shift(TODAY, -84));
const nextGym = events.find((e) => isGym(e) && (dayOf(e) > TODAY || (dayOf(e) === TODAY && !isDone(e)))), nrt = nextGym && routineFor(nextGym);
const sNext = Object.fromEntries(MUSCLES.map(([k]) => [k, 0])); nrt?.exercises.forEach((x) => { for (const [k, f] of Object.entries(musclesOf(x._name))) sNext[k] += f * working(x).length; });
if (nextGym && !nrt) planItems(nextGym).forEach((x) => { for (const [k, f] of Object.entries(x.muscles)) sNext[k] += f * x.n; });
const muscles = MUSCLES.map(([k, label]) => ({ k, label, d7: s7[k], w4: Math.round(s28[k] / 4 * 10) / 10, w12: Math.round(s84[k] / 12 * 10) / 10, next: sNext[k] }));

// ---------------------------------------------------------------- Bereitschaft

// Kalender der Einheiten seit Juni, Zukunft aus dem Plan. Zeiträume: 4 und 12 Kalenderwochen mit der laufenden, dazu jeder Block, der begonnen hat.
const planned = open.filter((e) => !isGym(e)).map((e) => ({ d: dayOf(e), min: minOf(e), cls: { over: "top", thr: "thr" }[hardTone(planOf(e))] || "easy", plan: true }));
const aheadN = (to) => planned.filter((q) => q.d <= to).reduce((o, q) => { o[q.cls === "easy" ? "easy" : "hard"]++; o.to = q.d; return o; }, { easy: 0, hard: 0, to: null });
const back = (n) => shift(mon, -7 * (n - 1));
const ranges = [
  ...[4, 12].map((n) => ({ k: `d${n * 7}`, label: `${n} Wochen`, from: back(n), to: shift(mon, 13), s: spread(back(n), TODAY), ahead: aheadN(shift(TODAY, 28)) })),
  ...BLOCKS.filter((b) => b.from <= TODAY).map((b) => ({ k: `b${b.n}`, block: b.n, label: b.name, now: b.to >= TODAY, from: monday(b.from), to: shift(monday(b.to), 6), s: spread(b.from, b.to < TODAY ? b.to : TODAY), ahead: aheadN(b.to) })),
];
const dist = { ranges, cal: [...rideSessions, ...planned], gym: acts.filter((a) => isGym(a) && dayOf(a) >= START).map(dayOf), gymPlan: open.filter(isGym).map(dayOf) };

// ---------------------------------------------------------------- Kopfzeile: ein Satz, der gerade zählt. Nur gemessene Werte, der wichtigste zuerst.
const cutD = shift(TODAY, -14), efOld = ef.filter((p) => p.d <= cutD && p.d > shift(cutD, -90)), efNow = ef.filter((p) => p.d > cutD);
let pulse = null;
if (efOld.length >= 5 && efNow.length) { const mx = mean(efOld.map((p) => p.w)), my = mean(efOld.map((p) => p.hr)), k = sum(efOld, (p) => (p.w - mx) * (p.hr - my)) / sum(efOld, (p) => (p.w - mx) ** 2), l = efNow[efNow.length - 1], a0 = my - k * mx;
  // Watt bei Puls 135: Abstand jeder lockeren Rollenfahrt zur üblichen Linie, gemittelt nach Dauer, umgerechnet in Watt
  const HR = 135, at135 = (n) => { const xs = ef.filter((p) => p.d > shift(TODAY, -n)); if (!xs.length || !(k > .15)) return null; const off = sum(xs, (p) => (p.hr - a0 - k * p.w) * p.min) / sum(xs, (p) => p.min); return { w: Math.round((HR - a0 - off) / k), n: xs.length }; };
  pulse = { a: a0, b: k, d: l.d, up: Math.round(l.hr - (a0 + k * l.w)), hr: HR, usual: k > .15 ? Math.round((HR - a0) / k) : null, d7: at135(7), d28: at135(28) }; }
const ctl14 = well.find((w) => w.id === shift(TODAY, -14))?.ctl, dCtl = ctl14 != null ? Math.round(cur.ctl - ctl14) : 0, gapK = [...profile].filter((p) => p.is).sort((x, y) => x.v - y.v)[0];
const dm = (d) => `${d.slice(8)}.${d.slice(5, 7)}.`;
const take = ready.hard.length ? ["Heute nur locker", { sleep: "zu wenig Schlaf", rhr3: "Ruhepuls 3 Tage erhöht", trend: "Ruhepuls hoch, HRV tief", soreness: "schwere Beine" }[ready.hard[0]] || "Check-in von heute"]
  : pulse && pulse.up >= 5 ? [`Puls ${pulse.up} Schläge über normal`, `bei gleichen Watt, Fahrt vom ${dm(pulse.d)}`]
  : cur.ctl - cur.atl < -25 ? ["Sehr müde", `Form ${de(cur.ctl - cur.atl).replace("-", "−")}, Ermüdung ${de(cur.atl)}`]
  : dCtl >= 2 ? [`Fitness steigt auf ${de(cur.ctl)}`, `+${dCtl} in zwei Wochen`]
  : dCtl <= -3 ? [`Fitness fällt auf ${de(cur.ctl)}`, `−${-dCtl} in zwei Wochen`]
  : gapK ? [`Größte Lücke: ${gapK.label}`, `${de(gapK.is)} statt ${de(gapK.goal)} W`] : null;
const nb = BLOCKS.find((b) => TODAY >= b.from && TODAY <= b.to), nk = open.find((e) => KIND[classify(planOf(e))].key);
const brief = { block: nb ? [nb.name, `Woche ${Math.floor(diff(TODAY, nb.from) / 7) + 1} von ${Math.round((diff(nb.to, nb.from) + 1) / 7)}`] : null, focus: nb ? BLOCK_FOCUS[nb.n] : null, take, key: nk ? { d: dayOf(nk), n: nk.name, over: hardTone(planOf(nk)) === "over" } : null };

// Körperwerte: Gewicht und VO2max der Uhr. Zielpfad Gewicht aus dem Gymplan (Defizit ab 11.01., 0,2 kg pro Woche).
const series = (k) => well.filter((w) => w[k]).map((w) => ({ d: w.id, v: r1(w[k]) })), body = { kg: series("weight"), vo2: series("vo2max"), vo2ride: w300 > 0 ? Math.round((16.6 + 8.87 * w300) * 10) / 10 : null,
  path: WEIGHT_PATH.weeks ? [{ d: TODAY, v: kg }, { d: WEIGHT_PATH.from, v: kg }, { d: shift(WEIGHT_PATH.from, WEIGHT_PATH.weeks * 7), v: r1(kg - WEIGHT_PATH.weeks * WEIGHT_PATH.perWeek) }].filter((p, i) => i || p.d < WEIGHT_PATH.from) : [] };

return {
  at: raw.at, built: new Date().toISOString(), today: TODAY,
  fuel: fuelRows({ activities: acts, events, wellness: well, today: TODAY }),
  athlete: { ftp: FTP, lthr: ride.lthr || null, kg, kgDate: lastWeight?.id || null, eftp: r1(cur.sportInfo?.[0]?.eftp) },
  goal: { ftp: GOAL.ftp, ctl: GOAL.ctl, kg: GOAL.weight, vo2: GOAL.vo2, vo2From: GOAL.vo2From, race: GOAL.race, milestones: GOAL.milestones }, notes, brief, pulse,
  now: { ctl: r1(cur.ctl), atl: r1(cur.atl), tsb: r1(cur.ctl - cur.atl), ready: checkin ? ready.score : lastWatch?.readiness ?? null, watch: lastWatch?.readiness ?? null, readyDate: lastWatch?.id ?? null, checkin, hard: ready.hard.length > 0, rhrBase: ready.rhrBase },
  season, weekLoads: weekLoads({ items: season, acts, today: TODAY }), gymLog: hevy.filter((h) => h.date_local.slice(0, 10) > shift(TODAY, -90)).map((h) => ({ date_local: h.date_local, title: h.title, exercises: h.exercises.map(({ id, name, sets }) => ({ id, name, sets })) })), gymSetup: setupOf(raw.events), unknown: [...unknown], gaps, days, calendar, path, weeks, ef, curve: { d90: c90.pts, d28: c28.pts, missing: c90.missing }, radar: { profile, balance }, dist, body, cohort, last, next, week, weekSum, blocks, lifts, muscles, nextGym: nextGym ? { d: dayOf(nextGym), n: planOf(nextGym).name } : null,
};
}
