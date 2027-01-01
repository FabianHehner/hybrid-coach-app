// Fünf Stufen für jede geplante Einheit: stark runter, leicht runter, Plan, leicht hoch, stark hoch.
// Gesteigert wird immer eine Sache: VO2 über Wiederholungen je Satz, Schwelle und SST über Minuten im Block,
// lockere Fahrten über die Dauer, Gym über Wiederholungen und Sätze. Watt bleiben gleich.
// Warm-up, Pausen, Sprints und Hinweise der geplanten Einheit bleiben stehen.
// Die Schlüssel (z2, upper, easier, go, plus) sind dieselben wie in rules.js, neu ist nur plus2.
import { classify, KIND } from "./rules.js";
import { normalizeWorkout } from "./api.js";
import { strip, planOf, unpack } from "./marker.js";
import { planSteps, wattsOf } from "./review.js";
import { guide } from "./guide.js";
import { OWN, OWN_LABEL, ownText } from "./workout.js";

export const STEP_LABEL = { "-2": "Stark runter", "-1": "Leicht runter", 0: "Plan", 1: "Leicht hoch", 2: "Stark hoch" };
const STEP = /^-\s+(\d+)(m|s)\s+(.*)$/, REP = /^(\d+)x$/;
const dayOf = (e) => e.start_date_local.slice(0, 10);
const shift = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const hm = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
const r5 = (min) => Math.round(min / 5) * 5;

// ---- Workout-Text ⇄ Zeilen, die man verändern kann
function parse(desc) {
  let rep = null;
  return normalizeWorkout(desc).split("\n").map((raw) => {
    const l = raw.trim(), r = REP.exec(l), s = STEP.exec(l);
    if (r) return (rep = { type: "rep", n: +r[1] });
    if (!s) { if (l === "") rep = null; return { type: "text", raw }; }
    const p = /(\d+)(?:-(\d+))?%/.exec(s[3]), w = /(\d+)w\b/i.exec(s[3]);
    return { type: "step", rep, sec: +s[1] * (s[2] === "m" ? 60 : 1), rest: s[3], ramp: /ramp/.test(s[3]), lo: p ? +p[1] : null, hi: p ? +(p[2] || p[1]) : null, watt: w ? +w[1] : null };
  });
}
const print = (xs) => xs.map((x) => (x.type === "rep" ? `${x.n}x` : x.type === "step" ? `- ${x.sec % 60 ? `${x.sec}s` : `${x.sec / 60}m`} ${x.rest}` : x.raw)).join("\n").trim();
const copy = (xs) => { const m = new Map(xs.filter((x) => x.type === "rep").map((r) => [r, { ...r }])); return xs.map((x) => (x.type === "rep" ? m.get(x) : x.rep ? { ...x, rep: m.get(x.rep) } : { ...x })); };
const times = (s) => s.rep?.n || 1;
const steps = (xs) => xs.filter((x) => x.type === "step");
const minutes = (xs) => Math.round(steps(xs).reduce((t, s) => t + s.sec * times(s), 0) / 60);
const stress = (xs, ftp) => steps(xs).reduce((t, s) => { const p = s.watt ? s.watt / ftp : (s.lo + s.hi) / 200 || .5; return t + s.sec * times(s) * p * p; }, 0) / 36;

const renameSets = (name, a, b) => (/\d+x\d+(?!\s*s\b)/.test(name) ? name.replace(/\d+x\d+(?!\s*s\b)(?!.*\d+x\d+(?!\s*s\b))/, `${a}x${b}`) : `${name} ${a}x${b}`);
const renameTime = (name, min) => /\d+:\d\d\s*h/.test(name) ? name.replace(/\d+:\d\d\s*h/, `${hm(min)} h`) : /\d+\s*min/.test(name) ? name.replace(/\d+\s*min/, `${min} min`) : /^(\S+)\s\d{2,3}\b/.test(name) ? name.replace(/\d{2,3}/, min) : `${name} · ${min} min`;

const easyText = (min, why) => `${why} HF ≤ 135, Deckel vor Watt.\n\n- 10m ramp 45-55%\n- ${min - 15}m 55-60%\n- 5m 50%`;

function rideLevels(plan, kind, ftp) {
  const base = parse(strip(plan.description || "")), out = {}, planMin = minutes(base) || Math.round((plan.moving_time || 0) / 60), meta = KIND[kind];
  const put = (n, name, xs, text) => { out[n] = { name, min: minutes(xs), text, description: print(xs), load: stress(xs, ftp) }; };
  const sets = base.filter((x) => x.type === "rep" && x.n >= 3 && steps(base).some((s) => s.rep === x && s.lo >= 105 && s.sec <= 360));
  const work = steps(base).filter((s) => !s.ramp && s.lo >= 76 && s.sec >= 300);
  out[0] = { name: plan.name, min: planMin, text: "Wie geplant", description: strip(plan.description || ""), load: stress(base, ftp) };

  if (kind === "threshold" && sets.length && !work.length) {
    // Over-Unders: ein Wechsel mehr oder weniger je Satz, im Namen stehen die Minuten
    const was = sets[0].n, cyc = steps(base).filter((s) => s.rep === sets[0]).reduce((t, s) => t + s.sec, 0) / 60, k = sets.length;
    for (const n of [-1, 1, 2]) { const xs = copy(base), reps = Math.max(2, was + n); base.forEach((x, i) => { if (sets.includes(x)) xs[i].n = reps; });
      put(n, renameSets(plan.name, k, Math.round(reps * cyc)), xs, `${k} × ${Math.round(reps * cyc)} min statt ${k} × ${Math.round(was * cyc)} min`); }
  } else if (kind === "vo2" && sets.length) {
    const first = steps(base).find((s) => s.rep === sets[0]), long = first.sec > 90, by = long ? 1 : 2, was = sets[0].n, k = sets.length;
    for (const n of [-1, 1, 2]) { const xs = copy(base), reps = Math.max(long ? 2 : 4, was + n * by); if (reps === was) continue;
      base.forEach((x, i) => { if (sets.includes(x)) xs[i].n = reps; });
      put(n, long && k === 1 ? renameSets(plan.name, reps, Math.round(first.sec / 60)) : renameSets(plan.name, k, reps), xs, k > 1 ? `${k} × ${reps} statt ${k} × ${was}` : `${reps} statt ${was} Wiederholungen`); }
  } else if (work.length && meta.key && kind !== "test") {
    const m = Math.round(work[0].sec / 60), n0 = work.reduce((t, s) => t + times(s), 0), d = m >= 18 ? 5 : m >= 12 ? 3 : 2;
    for (const n of [-1, 1]) { const xs = copy(base); base.forEach((x, i) => { if (work.includes(x)) xs[i].sec += n * d * 60; }); put(n, renameSets(plan.name, n0, m + n * d), xs, `${n0} × ${m + n * d} min statt ${n0} × ${m} min`); }
    const xs = copy(base), i = base.indexOf(work[0]);
    if (xs[i].rep) { xs[i].rep.n += 1; put(2, renameSets(plan.name, n0 + 1, m), xs, `${n0 + 1} × ${m} min statt ${n0} × ${m} min`); }
  } else if (!meta.key && kind !== "opener" && planMin >= 40) {
    // Dauer ändern: in 15-min-Schritten, am längsten lockeren Abschnitt
    const calm = steps(base).filter((s) => !s.ramp && (s.lo ?? 0) >= 50 && s.lo < 76), main = [...calm].sort((a, b) => b.sec * times(b) - a.sec * times(a))[0];
    if (main) for (const n of [-1, 1, 2]) {
      const add = n * Math.max(15, Math.round(planMin * .15 / 15) * 15), per = Math.round(add / times(main)), xs = copy(base), s = xs[base.indexOf(main)];
      s.sec += per * 60; if (s.sec < 300) continue;
      put(n, renameTime(plan.name, r5(minutes(xs))), xs, `${hm(r5(minutes(xs)))} h statt ${hm(r5(planMin))} h`);
    }
  }
  if (meta.key || kind === "opener") { const min = kind === "long" ? 90 : kind === "opener" ? 45 : 60; out[-2] = { name: `Z2 ${min} min (statt ${meta.label})`, min, text: `Nur Z2, ${min} min locker`, description: easyText(min, `Nur Zone 2 statt ${plan.name}.`) }; }
  else { const min = Math.max(30, Math.min(45, r5(planMin) - 30)); if (min < (out[-1]?.min ?? planMin) - 5) out[-2] = { name: renameTime(plan.name.replace(/\s\+\s.*$|\s·\sVariation/, ""), min), min, text: `${min} min ganz locker`, description: easyText(min, "Kurz und locker.") }; }
  if (out[-2]) out[-2].load = stress(parse(out[-2].description), ftp);
  return out;
}

// ---- Gym: Übungen stehen als „Name 3x8 @ 25“ im Kalender-Text
const LOWER = /Squat|Kniebeuge|Beinpresse|Trap|Kreuzheben|RDL|Box Jump|Ausfallschritt|Lunge|Beinbeug|Beinstreck|Waden/i, SMALL = /Seitheben|Face Pull|Curl|Trizeps|Flys|Ab Wheel|Rear|Waden|Box Jump/i;
const ITEM = /(\*{0,2})([A-ZÄÖÜ][^,:;()]*?)\s(\d+)x(\d+)?(?:([–-])(\d+))?(\+?)(\s@\s\d+(?:,\d+)?)?/g;
export function gymItems(desc = "") {
  const text = strip(desc).replace(/\bHevy:\s*[AB] · (?:[^.]*\d{2}\.\d{2}\.|[^.]*\.)\s*/, "§").replace(/^[^§]*§/, "").split(/(?<=[.)])\s+(?=[A-ZÄÖÜ*])/).filter((x) => !/optional/i.test(x)).join(" ").replace(/(\+\d+),(\d)/g, "$1.$2"), out = [];
  for (const m of text.matchAll(ITEM)) out.push({ name: m[2].replace(/\*/g, "").replace(/(\+\d+)\.(\d)/, "$1,$2").replace(/^(und|dazu)\s+/i, "").trim(), sets: +m[3], lo: m[4] ? +m[4] : null, hi: m[6] ? +m[6] : null, plus: m[7], kg: m[8] ? m[8].replace(/\s@\s/, "") : null });
  return out.filter((x) => x.name.length > 2);
}
export const itemText = (x) => `${x.sets}×${x.lo ?? "max"}${x.hi ? `–${x.hi}` : ""}${x.plus}${x.kg ? ` @ ${x.kg} kg` : ""}`;
function gymLevels(plan) {
  const items = gymItems(plan.description), planMin = Math.round((plan.moving_time || 3600) / 60), n0 = items.reduce((t, x) => t + x.sets, 0) || 1, load = plan.icu_training_load || 40, out = {};
  const head = plan.name.split(" · ")[0], base = plan.name.replace(/ · [^·]*\d+x\d+[^·]*$/, ""), lower = items.some((x) => LOWER.test(x.name));
  const put = (n, name, xs, text, rule) => { const k = xs.reduce((t, x) => t + x.sets, 0); out[n] = { name, min: Math.round(planMin * (.25 + .75 * k / n0) / 5) * 5, text, load: load * k / n0, items: xs,
    description: `${rule}\n\n${xs.map((x) => `${x.name} ${x.sets}x${x.lo ?? ""}${x.hi ? `–${x.hi}` : ""}${x.plus}${x.kg ? ` @ ${x.kg}` : ""}`).join(", ")}.\n\nDiese Liste gilt. Nach Hevy kommt sie über den Tab „Kraft“.` }; };
  out[0] = { name: plan.name, min: planMin, text: "Wie geplant", description: strip(plan.description || ""), load, items };
  if (!items.length) return out;
  const up = items.filter((x) => !LOWER.test(x.name)).map((x) => ({ ...x, sets: Math.max(1, x.sets - 1) }));
  put(-2, `${head} · nur Upper, kurz`, up, lower ? "Nur Oberkörper, 1 Satz weniger" : "Überall 1 Satz weniger, RPE 6", "Stark runter: keine Beine, RPE-Deckel 7.");
  put(-1, `${base} · leichter`, items.map((x) => ({ ...x, sets: x.sets >= 3 ? x.sets - 1 : x.sets })), "Hauptübungen 1 Satz weniger", "Leicht runter: 1 Satz weniger, gleiche Gewichte, RPE-Deckel 7,5.");
  put(1, `${base} · mehr`, items.map((x) => (SMALL.test(x.name) || !x.lo ? x : { ...x, lo: x.lo + 1, hi: x.hi ? x.hi + 1 : null })), "Hauptübungen 1 Wdh mehr", "Leicht hoch: 1 Wiederholung mehr je Satz, gleiche Gewichte, RPE-Deckel 8,5.");
  put(2, `${base} · deutlich mehr`, items.map((x) => (SMALL.test(x.name) || LOWER.test(x.name) ? x : { ...x, sets: x.sets + 1 })), "Oberkörper 1 Satz mehr", "Stark hoch: 1 Satz mehr in den Oberkörper-Hauptübungen, Beine wie geplant, RPE-Deckel 8,5.");
  return out;
}

const KEY = { "-1": "easier", 0: "go", 1: "plus", 2: "plus2" };
// Liefert { plan, now, list: [{n, key, label, name, min, load, text, description, warn, items?}] }, von stark runter bis stark hoch.
export function levels(ev, { ftp = 300, events = [] } = {}) {
  const plan = planOf(ev), kind = classify(plan), gym = ev.type === "WeightTraining", raw = gym ? gymLevels(plan) : rideLevels(plan, kind, ftp);
  const note = strip(plan.description || ""), day = dayOf(ev), k0 = raw[0].load || 1, planLoad = plan.icu_training_load || k0;
  const tomorrow = events.find((e) => dayOf(e) === shift(day, 1) && KIND[classify(planOf(e))].key), mon = shift(day, -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7));
  const deload = events.some((e) => dayOf(e) >= mon && dayOf(e) <= shift(mon, 6) && /deload|entlastung|\btest\b/i.test(planOf(e).name || ""));
  const why = /keine Plus-Variante/i.test(note) ? "Der Plan sagt hier ausdrücklich: keine Plus-Variante." : deload ? "Das ist eine Entlastungswoche." : tomorrow ? `Am Tag danach steht „${planOf(tomorrow).name}“ an.` : "";
  const cur = unpack(ev.description)?.level || "go", list = [];
  for (const n of [-2, -1, 0, 1, 2]) {
    const x = raw[n]; if (!x) continue;
    list.push({ n, key: n === -2 ? (gym ? "upper" : "z2") : KEY[n], label: STEP_LABEL[n], ...x, load: n === 0 ? plan.icu_training_load ?? Math.round(k0) : Math.round(x.load / k0 * planLoad), warn: n > 0 ? why : "" });
  }
  return { plan, kind, gym, cur, list };
}

// Fertig zum Anzeigen: je Stufe der Klartext (guide.js) und die Schritte mit Watt bzw. die Sätze. Steht schon eine Stufe im Kalender, gilt deren gespeicherte Fassung.
export function levelView(e, { ftp = 300, events = [] } = {}) {
  const L = levels(e, { ftp, events }), hit = L.list.find((x) => x.key === L.cur);
  if (L.cur !== "go") { const now = { name: e.name, min: Math.round((e.moving_time || 0) / 60), load: e.icu_training_load ?? hit?.load ?? null, description: strip(e.description || "") }; if (hit) Object.assign(hit, now); else L.list.push({ n: null, key: L.cur, ...(L.cur === OWN ? { label: OWN_LABEL, text: ownText(e.description) || "Selbst eingestellt" } : { label: "Angepasst", text: "Beim Check-in angepasst" }), warn: "", ...now }); }
  const steps = (desc) => planSteps(desc, ftp).map((s) => ({ ...s, w: wattsOf(s, ftp) }));
  return { cur: L.cur, gym: L.gym, list: L.list.map(({ items, ...x }) => ({ ...x, guide: guide(e, x, events), steps: L.gym ? [] : steps(x.description), sets: items ? items.map((q) => ({ name: q.name, text: itemText(q) })) : [] })) };
}
