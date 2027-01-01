// Kraft: Fabians Übungen, die Regel für das nächste Gewicht und der Weg der Übungen über die kommenden Einheiten.
// Reine Rechnung ohne Netz. Regeln aus docs/plan/Gymplan_Winter_2026-27.md („Das System“).
// Öffentliche Datei: keine Gewichte, die rechnet die App erst im Browser aus den letzten Sätzen.
import { BLOCKS } from "./config.js";
import { strip, unpack } from "./marker.js";
import { gymItems } from "./levels.js";

const dayOf = (e) => e.start_date_local.slice(0, 10);
const shift = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
export const de = (n) => String(n).replace(".", ",");

// Übungen: k = Kürzel, name = im Kalender, id = Übung in Hevy, log = Namen im Hevy-Protokoll, g = Platz (für Alternativen),
// r = Wiederholungen von–bis, step = kleinster Gewichtssprung, t = big (Grundübung), iso (bis ans Limit), jump (ohne Steigerung),
// bw = Körpergewicht zählt (0 kg ist ein gültiges Gewicht), low = Beine, pair = Superset-Partner, warm = Aufwärmsätze
const X = (k, name, id, log, g, r, step, t, o = {}) => ({ k, name, id, log: [].concat(log), g, r, step, t, rest: t === "big" ? 150 : t === "jump" ? 90 : 60, ...o });
export const CATALOG = [
  X("boxjump", "Box Jump", "56092DD1", "Box Jump", "jump", [3, 3], 0, "jump", { bw: true, low: true }),
  X("split", "Split Squat", "20C1A3CB", "Split Squat (Kurzhantel)", "legs", [8, 10], 2.5, "big", { low: true, rest: 90, each: true }),
  X("bulgarian", "Bulgarian Split Squat", "B5D3A742", "Bulgarian Split Squat (Kurzhantel)", "legs", [8, 10], 2.5, "big", { low: true, rest: 90, each: true }),
  X("squat", "Back Squat", "D04AC939", "Squat (Langhantel)", "legs", [5, 6], 2.5, "big", { low: true, rest: 180, warm: true, knee: true }),
  X("legpress", "Beinpresse", "C7973E0E", "Beinpresse (Maschine)", "legs", [8, 10], 5, "big", { low: true, rest: 120 }),
  X("rdl", "Rumänisches Kreuzheben", "2B4B7310", "Rumänisches Kreuzheben (Langhantel)", "hams", [8, 10], 2.5, "big", { low: true, rest: 120, warm: true }),
  X("legcurl", "Beinbeuger", "11A123F3", "Beinbeugen sitzend (Maschine)", "hams", [10, 12], 7, "iso", { low: true, easy: true }),
  X("smith", "Schrägbank Smith", "3A6FA3D1", "Schrägbankdrücken (Multipresse)", "press", [8, 10], 2.5, "big", { warm: true }),
  X("inclinebb", "Schrägbank LH", "50DFDFAB", "Schrägbankdrücken (Langhantel)", "press", [6, 8], 2.5, "big", { warm: true, rest: 180, zoned: true }),
  X("inclinedb", "Schrägbank KH", "07B38369", "Schrägbankdrücken (Kurzhantel)", "press", [8, 10], 2.5, "big", { each: true }),
  X("benchdb", "Bankdrücken KH", "3601968B", "Bankdrücken (Kurzhantel)", "press", [8, 10], 2.5, "big", { each: true }),
  X("chinup", "Chin-up", "29083183", "Chin Up", "pull", [7, 10], 2.5, "big", { bw: true, pair: "dips", rest: 90 }),
  X("pullup", "Klimmzug", "729237D1", ["Klimmzug (Gewichtet)", "Klimmzug"], "pull", [6, 8], 2.5, "big", { bw: true, rest: 180, zoned: true, hold: 35 }),
  X("lat1", "Einarmiger Latzug", "2EE45F81", "Einarmiger Latzug", "pull", [8, 12], 5, "big", { rest: 90 }),
  X("dips", "Dips", "6FCD7755", "Brust-Dips", "push2", [8, 12], 2.5, "big", { bw: true, pair: "chinup", rest: 120 }),
  X("deficit", "Negativer Liegestütz", "C43825EA", "Negativer Liegestütz", "push2", [10, 20], 0, "iso", { bw: true }),
  X("fly", "Flys Kabel", "6B4C797E", "Fliegende sitzend (Kabelzug)", "push2", [12, 15], 2, "iso"),
  X("tbar", "T-Bar-Rudern", "6A8D3193", "Brustgestütztes T-Bar Rudern", "row", [8, 10], 2.5, "big", { rest: 120 }),
  X("rowcable", "Kabelrudern", "C3BCABB3", "Sitzendes Rudern - Weiter Stangengriff (Kabelzug)", "row", [8, 10], 4, "big", { rest: 120 }),
  X("rowdb", "KH-Rudern", "914F3A96", "Rudern auf der Schrägbank (Kurzhantel)", "row", [10, 12], 2.5, "big", { rest: 90, each: true }),
  X("rowmachine", "Rudern Maschine", "1DF4A847", "Rudern sitzend (Maschine)", "row", [10, 12], 5, "big", { rest: 90 }),
  X("latdb", "Seitheben", "422B08F1", "Seitheben (Kurzhantel)", "delts", [15, 20], 2, "iso", { each: true }),
  X("latcable", "Seitheben Kabel", "BE289E45", "Seitheben (Kabelzug)", "delts", [15, 20], 1, "iso"),
  X("latmachine", "Seitheben Maschine", "D5D0354D", "Seitheben (Maschine)", "delts", [12, 15], 2.5, "iso"),
  X("facepull", "Face Pull", "BE640BA0", "Face Pull", "rear", [12, 15], 4, "iso"),
  X("triceps", "Trizeps über Kopf", "B5EFBF9C", "Überkopf-Trizepsstrecken (Kabelzug)", "tri", [10, 12], 2, "iso", { pair: "curl" }),
  X("preacher", "Preacher Curl", "4F942934", "Preacher Curl (Langhantel)", "curl", [10, 12], 2.5, "iso", { pair: "tri" }),
  X("hammer", "Hammer Curl", "7E3BC8B6", "Hammer Curl (Kurzhantel)", "curl", [8, 12], 2.5, "iso", { pair: "tri", each: true }),
  X("incurl", "Incline Curl", "8BAB2735", "Incline Curl sitzend (Kurzhantel)", "curl", [10, 12], 2.5, "iso", { pair: "tri", each: true }),
  X("cablecurl", "Curl hinter dem Rücken", "2DBCA395", "Curl hinter dem Rücken (Kabelzug)", "curl", [10, 12], 2, "iso", { pair: "tri" }),
  X("abwheel", "Ab Wheel", "99D5F10E", "Ab Wheel", "core", [8, 12], 0, "iso", { bw: true }),
];
// Superset-Paare über den Platz statt über einzelne Übungen
const PAIRS = [["pull", "push2"], ["tri", "curl"]];
export const GROUP = { jump: "Sprünge", legs: "Beine", hams: "Beinbeuger", press: "Drücken", pull: "Ziehen", push2: "Brust 2", row: "Rudern", delts: "Schultern", rear: "Hintere Schulter", tri: "Trizeps", curl: "Bizeps", core: "Rumpf", other: "Weitere" };

// Fabians Auswahl je Phase (22. bis 24.12.2026): [Übung, Sätze, eigener Wdh-Bereich]. more = kommt in Gym B dazu, wenn „nur Upper“ im Plan steht.
// Ab Block 4 zweimal pro Woche Schrägbank LH und Klimmzug: einmal schwer, einmal mit mehr Wiederholungen (Gymplan v5.0).
const HEAVY = [4, 5], MORE = [["triceps", 2], ["latcable", 3], ["facepull", 2]], UP = [["inclinebb", 3], ["pullup", 3, HEAVY], ["tbar", 2], ["preacher", 2]];
export const PHASES = [
  { from: "2026-12-22", A: [["boxjump", 3], ["split", 3], ["chinup", 3], ["dips", 2], ["smith", 3], ["tbar", 3], ["latdb", 3], ["abwheel", 2]],
    B: [["squat", 3], ["legcurl", 2], ["inclinebb", 3], ["pullup", 3], ["tbar", 2], ["preacher", 2], ["deficit", 2]], more: MORE },
  // Gym B liegt am Samstag vor der langen harten Fahrt, deshalb alle Beine in Gym A (Gymplan v5.3)
  { from: "2027-01-11", split: true, A: [["boxjump", 3], ["squat", 3], ["split", 2, [6, 8]], ["legcurl", 2], ["inclinebb", 3, HEAVY], ["pullup", 3], ["tbar", 2]], B: [...UP, ["deficit", 2], ["latcable", 3], ["abwheel", 2]], more: [] },
  // Bis zum Rennen: von den Beinen bleibt nur die Kniebeuge, weniger Beiwerk
  { from: "2027-03-08", split: true, A: [["boxjump", 3], ["squat", 3], ["inclinebb", 3, HEAVY], ["pullup", 3], ["tbar", 2], ["latdb", 2]], B: [...UP, ["latcable", 2]], more: [] },
];
export const phaseOf = (day) => PHASES.findLast((p) => p.from <= day) || PHASES[0];
// Auswahl, die an einem Tag gilt: Fabians eigene Fassung dieser Phase, sonst die aus dem Plan
export const setupFor = (setup, day) => { const p = phaseOf(day); return { ...p, ...(setup?.by?.[p.from] || {}) }; };
export const DEFAULT = { v: 1, by: {}, custom: [] };
export const SETUP_ID = "hc-kraft-setup";
export const setupOf = (events) => { const e = (events || []).find((x) => x.external_id === SETUP_ID), s = e && unpack(e.description)?.orig; return s?.v === 1 && s.by ? { custom: [], ...s } : DEFAULT; };

export const catalogOf = (setup) => [...CATALOG, ...(setup?.custom || []).map((c) => ({ g: "other", r: [8, 12], step: 2.5, t: "iso", rest: 90, log: [c.name], ...c }))];
const norm = (s) => s.toLowerCase().replace(/ über kopf kabel$/, " über kopf").replace(/[^a-zäöüß0-9]/g, "");
const ALIAS = { klimmzuggewichtet: "pullup", tbarrudernbrustgestützt: "tbar", kabelrudernweit: "rowcable", splitsquatkh: "split", seithebenkh: "latdb", curl: "cablecurl", trizepscurl: "triceps", schrägbank: "inclinebb", khrudernschrägbank: "rowdb" };
// „Klimmzug +2,5“ (alte Schreibweise) → Übung und Zusatzgewicht
export function lookup(name, cat = CATALOG) {
  const m = /^(.*?)\s\+(\d+(?:[.,]\d+)?)$/.exec(name), n = norm(m ? m[1] : name.replace(/\s(BW)$/, "")), x = cat.find((c) => norm(c.name) === n) || cat.find((c) => c.k === ALIAS[n]);
  return x ? { x, kg: m ? +m[2].replace(",", ".") : null } : null;
}

// ---- Wann war eine Übung zuletzt dran? Entlastungswochen zählen nicht, sonst startet man danach zu leicht.
const inDeload = (d) => BLOCKS.some((b) => b.deload && d >= b.deload && d < shift(b.deload, 7));
// zone = Wdh-Bereich: Schwere (bis 5 Wdh) und leichtere Tage derselben Übung steigern getrennt
export function lastOf(x, hevy, zone = null) {
  const hits = hevy.map((h) => { const e = (h.exercises || []).find((q) => (q.id && q.id === x.id) || x.log.includes(q.name)); if (!e) return null;
    const sets = e.sets.filter((s) => s.type !== "warmup" && s.reps); return sets.length ? { d: h.date_local.slice(0, 10), sim: h.sim, sets: sets.map((s) => ({ reps: s.reps, kg: s.weight_kg || 0, rpe: s.rpe ?? null })) } : null; }).filter(Boolean).sort((a, b) => (a.d < b.d ? 1 : -1));
  const same = zone && x.zoned ? hits.filter((h) => (Math.max(...h.sets.map((s) => s.reps)) <= 5) === (zone[1] <= 5)) : hits, from = same.length ? same : hits;
  const real = from.filter((h) => !inDeload(h.d)), last = real[0] || from[0]; if (!last) return null;
  // Seit wann steht das Arbeitsgewicht? Für die Bremse in suggest
  const kg = work(last).kg; let since = last.d; for (const h of real) { if (work(h).kg !== kg || diff(since, h.d) > 28) break; since = h.d; }
  return { ...last, since };
}
const rpeOf = (sets) => { const v = sets.map((s) => s.rpe).filter(Boolean); return v.length ? Math.max(...v) : null; };
// Arbeitsgewicht = das Gewicht mit den meisten Sätzen, bei Gleichstand das höhere
function work(last) { const n = {}; last.sets.forEach((s) => (n[s.kg] = (n[s.kg] || 0) + 1)); const kg = +Object.entries(n).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]; return { kg, sets: last.sets.filter((s) => s.kg === kg) }; }
export const setsText = (sets, x) => { const reps = sets.map((s) => s.reps), same = new Set(reps).size === 1, kgs = [...new Set(sets.map((s) => s.kg))].filter(Boolean); return `${same ? `${sets.length}×${reps[0]}` : reps.join("/")}${kgs.length ? `, ${x?.bw ? "+" : ""}${kgs.map(de).join(" / ")} kg` : ""}`; };
const round = (kg, step) => Math.round(Math.max(0, kg) / (step || 2.5)) * (step || 2.5);

// Nächste Vorgabe aus den letzten Sätzen. target = [von, bis] Ziel-RPE, r = Wiederholungsbereich
export function suggest(x, last, { target = [7, 8], deload = false, day, r = x.r, brake = false } = {}) {
  const [lo, hi] = r, up = x.step || 0;
  if (x.t === "jump") return { reps: lo, kg: null, move: "same", why: "Explosiv, nie bis zur Ermüdung. Hier steigt nichts." };
  if (!last) return { reps: lo, kg: x.bw ? 0 : null, move: "new", why: x.bw ? "Neu im Plan. Erst einmal am unteren Ende anfangen." : "Noch keine Werte. Im ersten Satz ein Gewicht suchen, das sich nach der Ziel-RPE anfühlt." };
  const w = work(last), min = Math.min(...w.sets.map((s) => s.reps)), rpe = rpeOf(w.sets), at = rpe ? ` bei RPE ${de(rpe)}` : "", iso = x.t === "iso", load = (kg) => (kg ? `${x.bw ? "+" : ""}${de(kg)} kg` : "Körpergewicht");
  const same = w.kg ? "Gleiches Gewicht, " : "", cap = (t) => t[0].toUpperCase() + t.slice(1), more = (n) => (n === 1 ? "eine Wiederholung" : `${n} Wiederholungen`);
  if (deload) return x.bw ? { reps: lo, kg: 0, move: "deload", why: "Entlastung: halbe Sätze, ohne Zusatzgewicht." } : { reps: lo, kg: w.kg ? round(w.kg * .875, up) : 0, move: "deload", why: "Entlastung: halbe Sätze, etwa 12 % leichter." };
  const pause = day ? diff(day, last.d) : 0;
  if (pause > 28) return { reps: lo, kg: w.kg, move: "restart", why: `${Math.round(pause / 7)} Wochen her. ${cap(`${same}am unteren Ende neu anfangen.`)}` };
  // Bremse für den Oberkörper: höchstens eine Gewichtsstufe je Block, sonst läuft die Last der Kraft davon (Gymplan v5.0)
  const wait = x.hold || 21;
  if (brake && !x.low && !iso && min >= hi && (!rpe || rpe <= 8) && up && diff(day, last.since) < wait) return { reps: hi, kg: w.kg, move: "same", why: `Der Bereich ist voll. Das Gewicht bleibt ${wait / 7} Wochen gleich, dann ${load(w.kg + up)}.` };
  // Bereich voll: mehr Gewicht. Grundübungen nur, wenn es höchstens RPE 8 war.
  if (min >= hi && (iso || !rpe || rpe <= 8)) return up ? { reps: lo, kg: w.kg + up, move: "up", why: `Alle Sätze mit ${min} Wdh${at}, der Bereich ist voll. Also ${load(w.kg + up)} und zurück auf ${lo}.` } : { reps: hi, kg: w.kg, move: "same", why: `${hi} Wdh sind das obere Ende. Sauber halten.` };
  if (iso) { const n = Math.min(hi, Math.max(lo, min + (hi - lo >= 5 ? 2 : 1))); return { reps: n, kg: w.kg, move: "rep", why: `Zuletzt ${min} Wdh${at}. ${cap(`${same}${more(n - min)} mehr.`)}` }; }
  // Grundübungen: eine Wiederholung mehr, minus das, was der letzte Satz über der heutigen Ziel-RPE lag
  // Hochgetastet (z. B. 60/65/65): erst alle Sätze auf das Arbeitsgewicht bringen, dann mehr Wiederholungen
  const light = last.sets.length - w.sets.length;
  if (light > 0 && last.sets.every((s) => s.kg <= w.kg) && (!rpe || rpe <= target[1]) && min >= lo) return { reps: min, kg: w.kg, move: "sets", why: `Zuletzt ${w.sets.length} von ${last.sets.length} Sätzen mit ${load(w.kg)}${at}. Jetzt alle Sätze damit.` };
  const over = rpe ? Math.max(0, rpe - target[1]) : 0, n = Math.min(hi, min + 1 - Math.ceil(over));
  if (n < lo && over >= 1 && w.kg >= up * 2) return { reps: lo, kg: Math.min(w.kg - up, round(w.kg * .95, up)), move: "down", why: `Zuletzt ${min} Wdh${at}, das Ziel ist RPE ${de(target[1])}. Deshalb 5 % leichter.` };
  if (n > min) return { reps: Math.max(n, Math.min(lo, min + 1)), kg: w.kg, move: "rep", why: `Zuletzt ${min} Wdh${at}. ${cap(`${same}eine Wiederholung mehr.`)}` };
  return { reps: Math.max(1, n), kg: w.kg, move: "same", why: `Zuletzt ${min} Wdh${at}, das Ziel ist RPE ${de(target[1])}. ${n < min ? cap(`${same}${more(min - n)} weniger.`) : "Noch einmal gleich."}` };
}

// ---- Alle kommenden Gym-Einheiten mit Übungen. Jede baut auf der davor auf, als wäre sie nach Plan gelaufen.
const targetOf = (text, deload) => { const m = /Ziel-RPE\s*(\d+(?:,\d)?)(?:–(\d+(?:,\d)?))?/.exec(text || ""), f = (s) => +s.replace(",", "."); return m ? [f(m[1]), f(m[2] || m[1])] : deload ? [6, 6] : [7, 8]; };
// Kniebeuge höchstens RPE 8 (Gymplan)
const capped = (x, [a, b]) => (x.knee ? [Math.min(a, 8), Math.min(b, 8)] : [a, b]);
export function units({ items, hevy, today, setup = DEFAULT, to = "9999" }) {
  const cat = catalogOf(setup), hist = [...hevy], inText = (x, reps, ph) => (ph.split && x.zoned && reps <= 5 ? HEAVY : x.r);
  return items.filter((e) => e.type === "WeightTraining" && !e.off && !e.done && !e.missed && dayOf(e) >= today && dayOf(e) <= to).map((e) => {
    const kind = e.kind === "gymB" ? "B" : "A", mark = unpack(e.description), state = mark?.orig?.was ? "own" : mark && mark.level !== "go" ? "level" : "auto", text = strip(e.description || "");
    const deload = /deload|leicht$/i.test(e.name), upper = /nur Upper/i.test(e.name), target = targetOf(text, deload), day = dayOf(e), ph = setupFor(setup, day), had = gymItems(text).map((q) => ({ q, l: lookup(q.name, cat) }));
    const info = (x, o = {}) => { const last = lastOf(x, hist, ph.split ? o.r || x.r : null), s = suggest(x, last, { target: capped(x, target), deload, day, brake: !!ph.split, ...o });
      if (last?.sim && !deload && x.t !== "jump") s.why = `Baut auf dem ${+last.d.slice(8)}.${+last.d.slice(5, 7)}. auf. ${s.why.replace(/^.*?\. (?=[A-Z])/, "")}`;
      return { x, last: lastOf(x, hevy), s }; };
    let list;
    if (state === "auto" && /Auswahl nur für diesen Tag/.test(text)) {
      // Abgesprochene Ausnahme im Plan: Übungen und Sätze aus dem Text, Gewichte wie immer aus den letzten Sätzen
      list = had.filter((h) => h.l).map(({ q, l }) => { const i = info(l.x); return { ...i, r: l.x.r, sets: q.sets, reps: i.s.reps, kg: i.s.kg }; });
    } else if (state === "auto") {
      const more = upper && kind === "B" ? ph.more.filter(([k]) => !ph.B.some(([q]) => cat.find((c) => c.k === q)?.g === cat.find((c) => c.k === k).g)) : [];
      list = [...ph[kind], ...more].map(([k, n, own]) => ({ x: cat.find((c) => c.k === k), n, own })).filter(({ x }) => x && !(upper && x.low)).map(({ x, n, own }) => {
        // Beine: Sätze und Bereich gibt der Winterplan vor (ab Februar weniger), steht im Text der Einheit
        const q = x.g === "legs" ? had.find((h) => h.l?.x.g === "legs")?.q : null, r = own ? own : q?.lo && q.lo < x.r[0] ? [q.lo, q.lo + 2] : x.r, i = info(x, { r });
        return { ...i, r, sets: deload ? Math.max(1, Math.round(n / 2)) : Math.min(n, q?.sets || n), reps: i.s.reps, kg: i.s.kg };
      });
      if (deload && kind === "B") list = list.filter((q) => !q.x.low || (q.x.g === "legs" && had.some((h) => h.l?.x.low)));   // Entlastung: Beine nur, wenn der Plan sie nennt
    } else list = had.filter((h) => h.l).map(({ q, l }) => ({ ...info(l.x, { r: inText(l.x, q.lo, ph) }), r: inText(l.x, q.lo, ph), sets: q.sets, reps: q.lo, kg: q.kg ? +q.kg.replace(",", ".") : l.kg ?? (l.x.bw && l.x.t !== "jump" ? 0 : null) }));
    hist.push({ sim: true, date_local: `${day}T18:00:00`, exercises: deload ? [] : list.filter((q) => q.reps && (q.kg != null || q.x.bw)).map((q) => ({ id: q.x.id, name: q.x.log[0], sets: Array.from({ length: q.sets }, () => ({ reps: q.reps, weight_kg: q.kg || 0, rpe: Math.min(8, target[1]) })) })) });
    return { e, id: e.id, ext: e.external_id, d: day, kind, deload, upper, target, state, items: list };
  });
}

// ---- Zurück in den Kalender: Name und Text so, dass App, Dashboard und Widget sie lesen können (gymItems in levels.js)
const itemLine = (q) => `${q.x.name} ${q.sets}x${q.reps}${q.x.t === "iso" && q.reps < q.r[1] && q.x.t !== "jump" && !q.x.easy ? "+" : ""}${q.kg ? ` @ ${de(q.kg)}` : ""}`;
export function planText(u, items) {
  const lead = items.find((q) => q.x.t === "big") || items[0], head = `Gym ${u.kind}`, low = items.some((q) => q.x.low);
  const name = u.deload ? u.e.name : `${head}${low ? "" : " · nur Upper"}${lead ? ` · ${lead.x.name} ${lead.sets}x${lead.reps}${lead.kg ? ` @ ${de(lead.kg)}` : ""}` : ""}`;
  const rpe = u.target[0] === u.target[1] ? de(u.target[0]) : `${de(u.target[0])}–${de(u.target[1])}`;
  const when = /Am Vormittag[^.(]*/.exec(strip(u.e.description || ""))?.[0].trim();   // Hinweis zur Tageszeit aus dem Plan behalten
  return { name, description: `${when ? `${when}. ` : ""}Ziel-RPE ${rpe}. ${items.map(itemLine).join(", ")}.${low ? " Zieht es in der Leiste: abbrechen, Rest streichen." : ""}` };
}

// ---- Was an einer Einheit auffällt. Nur Hinweise.
export function hints(u, items, season) {
  const out = [], HARD = ["vo2", "threshold", "sst", "long", "test", "race"], next = season.find((e) => !e.off && HARD.includes(e.kind) && diff(dayOf(e), u.d) >= 0 && diff(dayOf(e), u.d) <= 1);
  const legs = items.filter((q) => q.x.low && !["jump"].includes(q.x.t) && !q.x.easy);
  if (next && legs.length) out.push(`${diff(dayOf(next), u.d) ? "Am Tag danach" : "Am selben Tag"} steht „${next.name.replace(/^Q\d · /, "")}“. Beine besser weglassen.`);
  if (u.kind === "B" && items.some((q) => q.x.knee)) out.push("Kniebeugen in Gym B: Da hat es schon zweimal gezogen. Gründlich aufwärmen und beim ersten Ziehen aufhören.");
  if (phaseOf(u.d)[u.kind].some(([k]) => /^lat(db|cable)$/.test(k)) && !items.some((q) => q.x.g === "delts")) out.push("Seitheben fehlt. Das ist für die Schultern der wichtigste Teil.");
  const n = items.reduce((t, q) => t + q.sets, 0); if (n > 24) out.push(`${n} Sätze sind viel für eine Stunde.`);
  return out;
}

// Hat Fabian in der letzten Einheit etwas anderes gemacht als vorgesehen? → [{kind, from, to, d}]
// setup = Auswahl der laufenden Phase
export function swaps(setup, hevy, kindOf, cat = CATALOG) {
  const out = [];
  for (const kind of ["A", "B"]) {
    const h = hevy.filter((q) => kindOf(q) === kind).sort((a, b) => (a.date_local < b.date_local ? 1 : -1))[0]; if (!h) continue;
    const did = h.exercises.map((e) => cat.find((c) => (e.id && c.id === e.id) || c.log.includes(e.name))).filter(Boolean), have = setup[kind].map(([k]) => cat.find((c) => c.k === k)).filter(Boolean);
    for (const x of have) { if (did.includes(x) || x.low) continue; const y = did.find((q) => q.g === x.g && !have.includes(q)); if (y) out.push({ kind, from: x, to: y, d: h.date_local.slice(0, 10) }); }
  }
  return out;
}

// ---- Hevy-Routine einer Einheit
export function routine(u, items) {
  const span = ([a, b]) => (a === b ? de(a) : `${de(a)}–${de(b)}`), rpe = span(u.target), ss = {};
  let n = 0; for (const [a, b] of PAIRS) { const i = items.findIndex((q) => q.x.g === a), j = items.findIndex((q) => q.x.g === b); if (i >= 0 && j >= 0 && Math.abs(i - j) === 1) { ss[i] = ss[j] = n++; } }
  const day = new Date(u.d + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" });
  return { title: `Gym ${u.kind}`, notes: `${day} Ziel-RPE ${rpe}.${u.deload ? " Entlastung, alles leicht." : " Fühlt sich Satz 1 eine Stufe zu schwer an: 5 % runter. Eine Stufe zu leicht: eine Wiederholung mehr."}`,
    exercises: items.map((q, i) => { const { x } = q, kg = q.kg == null ? {} : { weight_kg: q.kg }, warm = x.warm && q.kg >= 40 && !u.deload ? [[.64, 8], [.84, 3]].map(([f, reps]) => ({ type: "warmup", weight_kg: round(q.kg * f, 2.5), reps })) : [];
      return { exercise_template_id: x.id, ...(ss[i] != null ? { superset_id: ss[i] } : {}), rest_seconds: x.rest, notes: x.t === "jump" ? "Explosiv, voll erholen." : `${q.r[0]}–${q.r[1]} Wdh, ${u.deload ? "RPE 6" : x.t === "iso" ? x.easy ? "RPE 7" : "bis RPE 9–10" : `RPE ${span(capped(x, u.target))}`}.${x.each ? " Gewicht je Hand." : ""}`,
        sets: [...warm, ...Array.from({ length: q.sets }, () => ({ type: "normal", ...kg, reps: q.reps }))] }; }) };
}
