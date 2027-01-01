// Vorschau aller Einheiten nach dem Kalender: vom 11.01. bis Rund um Köln, abgeleitet aus dem Winterplan
// (docs/plan/Winterplan_2026-27_Block1.md v8.18: Blockplan + Wochenschablone, Gym nach Gymplan v5.5).
// Ändert sich der Plan, hier nachziehen. Der Kalender in intervals.icu hat immer Vorrang: Steht eine Woche dort,
// verschwindet ihre Vorschau. Passt man eine Vorschau-Einheit an, kommt nur diese Einheit in den Kalender (commit.js).
// Öffentliche Datei: keine Gewichte aus dem Gym, keine Gesundheitsangaben.
import { BLOCKS, GOAL } from "./config.js";
import { classify } from "./rules.js";
import { strip, planOf, unpack } from "./marker.js";
import { planSteps } from "./review.js";

export const CAMP = { from: "2027-03-08", fixed: true };   // Girona: Woche 08.–14.03., 5–6 Tage (Fabian, 28.12.). Montag der Camp-Woche

export const dayOf = (e) => e.start_date_local.slice(0, 10);
export const shift = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const diff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
export const monday = (s) => shift(s, -((new Date(s + "T12:00:00Z").getUTCDay() + 6) % 7));
export const isGym = (e) => e.type === "WeightTraining";
export const isRace = (e) => /^Rennen/.test(e.name || "");

// Last wie intervals.icu: 30-s-Mittel, vierte Potenz, gegen FTP
export function loadOf(desc, ftp = null) {
  let t = 0, avg = 0, sum4 = 0; const ring = new Array(30).fill(0); let s = 0;
  for (const q of planSteps(desc, ftp)) for (let i = 0; i < q.sec; i++) { const p = q.ramp ? q.lo + (q.hi - q.lo) * i / q.sec : (q.lo + q.hi) / 2; s += p - ring[t % 30]; ring[t % 30] = p; avg = s / 30; sum4 += avg ** 4; t++; }
  return t ? Math.round((sum4 / t) ** .5 / 1e4 * t / 3600 * 100) : 0;
}

// ---- Bausteine der Workouts (Syntax von intervals.icu, Watt in % FTP)
const WARM = "- 5m ramp 45-60%\n- 12m 60%\n\n3x\n- 30s 100%\n- 1m 50%\n\n- 2m 50%", COOL = "- 4m ramp 55-45%";
const total = (d) => planSteps(d).reduce((t, q) => t + q.sec, 0) / 60;
// Füllt mit lockerer Zeit bis zur gewünschten Dauer auf
const fill = (head, tail, min, pct = 57) => { const rest = Math.round(min - total(head) - total(tail)); return [head, rest > 0 ? `- ${rest}m ${pct}%` : "", tail].filter(Boolean).join("\n"); };
const sets = (k, n, on, off, pause) => Array.from({ length: k }, (_, i) => `${n}x\n- ${on}\n- ${off}\n${i < k - 1 ? `\n- ${pause}\n` : ""}`).join("\n");
const blocks = (n, m, pct, pause) => `${n}x\n- ${m}m ${pct}%\n- ${pause}m 50%\n`;
const KICKS = "4x\n- 10s 260%\n- 2m50s 52%\n".replace("2m50s", "170s");

const z2 = (min, extra = "") => fill(`- 10m ramp 45-57%${extra ? `\n- ${Math.max(15, min - 50)}m 62%\n\n${extra}` : ""}`, "- 5m 50%", min, 62);
const vo2 = (k, n, on, pct, off, min, pause = 4) => fill(`${WARM}\n\n${sets(k, n, `${on}s ${pct}%`, `${off}s 50%`, `${pause}m 45%`)}`, COOL, min);
const thr = (n, m, pct, pause, min) => fill(`- 10m ramp 45-70%\n\n${blocks(n, m, pct, pause)}`, COOL, min);
// Long: eine Stunde locker, dann der Block, am Ende vier Antritte
const long = (n, m, pct, pause, min, kicks = true) => { const head = `- 10m ramp 45-60%\n- 50m 63%\n\n${blocks(n, m, pct, pause)}`, tail = `${kicks ? `${KICKS}\n` : ""}- 5m 50%`; return fill(head, `\n${tail}`, min, 62); };

const RULE = {
  z2: "Puls ≤ 135, der Deckel gilt vor Watt.",
  thr: "Pausen nie kürzen. Puls über 177 vor der letzten Wiederholung → −5 W für den Rest.",
  sst: "Block in der zweiten Stunde, Puls bis 172, Deckel 174. Fährt die Gruppe, zählt sie genauso: im Flachen Puls ≤ 140, Druck an den Anstiegen, dann ohne den Block.",
  vo2: "Zwei Wiederholungen in Reserve lassen. Wiederholung mehr als 5 % unter der ersten → −10 W.",
  climb: "Draußen, Anstiege vorher auf der Karte suchen. Fährt die Gruppe, zählt sie genauso.",
};

// ---- Gym: Übungen und Wiederholungen aus dem Gymplan, Gewichte rechnet der Plan erst kurz vorher aus den letzten Ist-Werten
const KG = "Die Gewichte stehen in der Hevy-Routine, sobald der Block im Kalender ist.";
// Schrägbank LH und Klimmzug stehen in beiden Einheiten: einmal schwer (bis 5 Wdh), einmal leichter
const gymA = (rpe, legs, press, pull, spring = false) => `Ziel-RPE ${rpe}: Box Jump 3x3, ${legs}, Schrägbank LH ${press} (schwer), Klimmzug ${pull}, T-Bar-Rudern 2x8${spring ? ", Seitheben 2x15+" : ""}. Kniebeuge höchstens RPE 8, gründlich aufwärmen. ${KG}`;
const gymB = (rpe, press, pull, spring = false) => `Am Vormittag, das Rad frühestens drei Stunden später. Ziel-RPE ${rpe}, nur Oberkörper: Schrägbank LH ${press}, Klimmzug ${pull} (schwer), T-Bar-Rudern 2x8, Preacher Curl 2x10${spring ? ", Seitheben Kabel 2x15+" : ", Negativer Liegestütz 2x15, Seitheben Kabel 3x15+, Ab Wheel 2x8"}. ${KG}`;
const A_EASY = "Ziel-RPE 6, Sätze halbiert: Box Jump 2x3, Back Squat 2x5, Schrägbank LH 2x4, Klimmzug 2x6, T-Bar-Rudern 1x8.";
const B_EASY = "Ziel-RPE 6, nur Oberkörper: Schrägbank LH 2x6, Klimmzug 2x4, T-Bar-Rudern 1x8, Preacher Curl 1x10, Seitheben Kabel 2x15.";

// ---- Wochen: [Wochentag 0–6, Kürzel, Name, Beschreibung, {out: draußen, load}]
const A = (sub, d, load = 40) => [1, "gyma", `Gym A · ${sub}`, d, { load, min: load < 30 ? 45 : 60 }];
const B = (sub, d, load = 30, dow = 5) => [dow, "gymb", `Gym B · ${sub}`, d, { load, min: load < 25 ? 40 : 55 }];
const Z = (dow, min, name, why = "", extra = "", o = {}) => [dow, "z2", name, `${why ? `${why} ` : ""}${RULE.z2}\n\n${z2(min, extra)}`, o];
const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const wed = Z(2, 75, "Z2 75 min", "Am Tag nach dem Gym eher am unteren Ende."), sat = (m, o = {}) => Z(5, m, `Z2 ${m} min`, "Am Nachmittag nach dem Gym, morgen wird es lang. Fällt als Erstes weg, wenn die Woche eng wird.", "", o);
// Lockere Fahrten 2 und 3 (Fabian, 28.12.: 2 harte, 3 lockere, Montag immer frei): Freitag und Samstag nach dem Gym
const fri = (m, o = {}) => Z(4, m, `Z2 ${m} min`, "Am Tag nach der harten Einheit.", "", o);
const Q1 = (name, note, d) => [3, "q1", `Q1 · ${name}`, `${note}\n\n${d}`, {}], Q2 = (name, note, d, o = {}) => [6, "q2", `Q2 · ${name}`, `${note}\n\n${d}`, o];
const OUT = { out: true };

const WEEKS = {
  // Block 4 · Schwelle I
  "2027-01-11": [A("Back Squat 3x5", gymA("7", "Back Squat 3x5, Split Squat 2x6, Beinbeuger 2x10", "3x4", "3x7")), wed, Q1("Schwelle 4x8", RULE.thr, thr(4, 8, 95, 4, 75)), B("nur Upper · Schrägbank 3x7", gymB("7", "3x7", "3x4"), 30), fri(75), sat(60), Q2("Gruppe oder Long 3x12 SST", RULE.sst, long(3, 12, 86, 5, 150))],
  "2027-01-18": [A("Back Squat 3x6", gymA("7,5–8", "Back Squat 3x6, Split Squat 2x7, Beinbeuger 2x10", "3x5", "3x8")), wed, Q1("VO2 30/30 3x10", RULE.vo2, vo2(3, 10, 30, 121, 30, 75)), B("nur Upper · Schrägbank 3x8", gymB("7,5–8", "3x8", "3x5"), 30), fri(75), sat(60), Q2("Gruppe oder Long 3x15 SST", RULE.sst, long(3, 15, 86, 5, 150))],
  "2027-01-25": [A("Back Squat 3x5", gymA("8–8,5", "Back Squat 3x5, Split Squat 2x8, Beinbeuger 2x10", "3x5", "3x6")), wed, Q1("Schwelle 4x10", RULE.thr, thr(4, 10, 95, 4, 75)), B("nur Upper · Schrägbank 3x6", gymB("8–8,5", "3x6", "3x5"), 30), fri(75), sat(60), Q2("Gruppe oder Long 3x20 SST", RULE.sst, long(3, 20, 86, 5, 150))],
  // Entlastung ohne Test (Fabian, 28.12.): FTP folgt den Schwelleneinheiten, am Samstag stattdessen ein kurzer Reiz
  "2027-02-01": [A("Deload", A_EASY, 25), Z(2, 60, "Z2 60 min + 4x10 s", "Entlastungswoche.", "4x\n- 10s 260%\n- 170s 52%\n"), Z(3, 75, "Z2 75 min", "Entlastungswoche."), B("Deload (nur Upper)", B_EASY, 20, 4),
    [5, "q1", "Q1 · VO2 30/30 2x10", `Kurzer Reiz, die einzige harte Einheit der Woche. Müde → streichen. ${RULE.vo2} Keine Plus-Variante.\n\n${vo2(2, 10, 30, 120, 30, 60)}`, {}], Z(6, 120, "Z2 2:00 h", "Entlastungswoche.")],
  // Block 5 · Schwelle II: Beine im Gym bleiben bei 7 Sätzen, alle in Gym A
  "2027-02-08": [A("Back Squat 3x5", gymA("7", "Back Squat 3x5, Split Squat 2x6, Beinbeuger 2x10", "3x4", "3x6"), 37), wed, Q1("Schwelle 4x12", RULE.thr, thr(4, 12, 94, 4, 78)), B("nur Upper · Schrägbank 3x6", gymB("7", "3x6", "3x5"), 30), fri(60), sat(60), Q2("Gruppe oder Long 3x10 Anstiege", `${RULE.climb} Am Ende vier Antritte aus der Kurve.`, long(3, 10, 93, 8, 195), OUT)],
  "2027-02-15": [A("Back Squat 3x6", gymA("7,5–8", "Back Squat 3x6, Split Squat 2x7, Beinbeuger 2x10", "3x5", "3x7"), 37), wed, Q1("Schwelle 3x15", RULE.thr, thr(3, 15, 94, 5, 75)), B("nur Upper · Schrägbank 3x7", gymB("7,5–8", "3x7", "3x4"), 30), fri(60), sat(60), Q2("Gruppe oder Long 3x15 Anstiege", `${RULE.climb} Am Ende vier Antritte aus der Kurve.`, long(3, 15, 91, 8, 225), OUT)],
  "2027-02-22": [A("Back Squat 3x5", gymA("8", "Back Squat 3x5, Split Squat 2x8, Beinbeuger 2x10", "3x5", "3x8"), 37), wed, Q1("VO2 30/15 3x10", `Kurzer Reiz zum Erhalt, der Schwerpunkt bleibt die Schwelle. ${RULE.vo2}`, vo2(3, 10, 30, 122, 15, 75, 3)), B("nur Upper · Schrägbank 3x8", gymB("8", "3x8", "3x5"), 30), fri(60), sat(60), Q2("Gruppe oder Long 2x20 Anstiege", `${RULE.climb} Am Ende vier Antritte aus der Kurve.`, long(2, 20, 91, 10, 225), OUT)],
  // Leichte Woche direkt vor Girona. Die 2x20 am Donnerstag schließt den Schwellenblock ab, danach nur noch locker.
  "2027-03-01": [A("Deload", A_EASY, 25), Z(2, 60, "Z2 60 min + 4x10 s", "Entlastungswoche.", "4x\n- 10s 260%\n- 170s 52%\n"), Q1("Schwelle 2x20", `Abschluss des Schwellenblocks, die einzige harte Einheit der Woche. Bei schweren Beinen 2x12. ${RULE.thr} Keine Plus-Variante.`, thr(2, 20, 96, 6, 75)), B("Deload (nur Upper)", B_EASY, 20, 4), Z(5, 60, "Z2 60 min (optional)", "Entlastungswoche."), Z(6, 105, "Z2 1:45 h", "Locker, damit du frisch in Girona ankommst.")],
  // Block 7 · VO2
  "2027-03-29": [A("Back Squat 3x5", gymA("7", "Back Squat 3x5", "3x4", "3x6", true), 35), wed, Q1("VO2 5x5", `Draußen am gleichmäßigen Anstieg, 4 min Pause. ${RULE.vo2}`, vo2Long(5, 5, 113, 4, 75)), B("nur Upper · Schrägbank 3x6", gymB("7", "3x6", "3x4", true), 30), fri(60, OUT), sat(60, OUT), Q2("Gruppe oder Long 5x4 Anstiege", `${RULE.climb} Zweiter VO2max-Reiz der Woche: jede Wiederholung gleich stark. ${RULE.vo2}`, long(5, 4, 112, 5, 210), OUT)],
  // Kurze Pause: Donnerstagabend bis Sonntag kein Sport. Die harte Einheit rückt auf Dienstag, Gym A mit Beinen auf Mittwoch, Gym B und Long entfallen.
  "2027-04-05": [[1, "q1", "Q1 · VO2 30/15 3x13", `Die einzige harte Einheit der Woche, ab Donnerstagabend ist Pause. ${RULE.vo2} Keine Plus-Variante.\n\n${vo2(3, 13, 30, 125, 15, 75, 3)}`, {}], [2, "gyma", "Gym A · Back Squat 3x6", gymA("7,5–8", "Back Squat 3x6", "3x5", "3x7", true), { load: 35, min: 60 }], Z(3, 60, "Z2 60 min (optional)", "Nur wenn vor der Abreise Zeit ist.", "", OUT)],
  "2027-04-12": [A("Back Squat 3x5", gymA("7,5", "Back Squat 3x5", "3x4", "3x7", true), 35), wed, Q1("VO2 6x4", `Draußen oder auf der Rolle, 4 min Pause. ${RULE.vo2}`, vo2Long(6, 4, 116, 4, 80)), B("nur Upper · Schrägbank 3x7", gymB("7,5", "3x7", "3x5", true), 30), fri(60, OUT), sat(60, OUT), Q2("Gruppe oder Long 5x5 Anstiege", `${RULE.climb} Zweiter VO2max-Reiz der Woche: jede Wiederholung gleich stark. ${RULE.vo2}`, long(5, 5, 110, 6, 225), OUT)],
  "2027-04-19": [A("Back Squat 3x6", gymA("8", "Back Squat 3x6", "3x5", "3x8", true), 35), wed, Q1("VO2 5x5", `Gleiche Einheit und möglichst gleicher Anstieg wie am 01.04., 4 min Pause. Der Vergleich zeigt, was der Block gebracht hat. ${RULE.vo2}`, vo2Long(5, 5, 113, 4, 75)), B("nur Upper · Schrägbank 3x8", gymB("8", "3x8", "3x5", true), 30), fri(60, OUT), sat(60, OUT), Q2("Gruppe oder Long 4x8 Anstiege", RULE.climb, long(4, 8, 105, 7, 240), OUT)],
  "2027-04-26": [A("Deload", A_EASY, 25), Z(2, 60, "Z2 60 min + 4x10 s", "Entlastungswoche.", "4x\n- 10s 260%\n- 170s 52%\n"), Z(3, 75, "Z2 75 min", "Entlastungswoche.", "", OUT), B("Deload (nur Upper)", B_EASY, 20, 4),
    [5, "q1", "Q1 · VO2 Kurven-Antritte 2x8", `Kurzer Reiz, die einzige harte Einheit der Woche. Rund um einen Kreisel oder Wendepunkt, jeder Antritt aus dem Sattel. Fährt die Gruppe, zählt sie genauso. Müde → streichen. ${RULE.vo2} Keine Plus-Variante.\n\n${vo2(2, 8, 20, 160, 40, 60)}`, OUT], Z(6, 120, "Z2 2:00 h", "Entlastungswoche.", "", OUT)],
  // Block 8 · Rennform
  "2027-05-03": [A("Back Squat 3x5", gymA("7", "Back Squat 3x5", "3x4", "3x6", true), 33), wed, Q1("Schwelle Over-Unders 3x10", "Eine Minute knapp über, eine Minute knapp unter der Schwelle, ohne Pause dazwischen. Puls über 180 → Satz beenden.", fill(`- 10m ramp 45-70%\n- 5m 60%\n\n${sets(3, 5, "1m 105%", "1m 92%", "5m 50%")}`, COOL, 70)), B("nur Upper · Schrägbank 3x6", gymB("7", "3x6", "3x4", true), 28), fri(60, OUT), sat(60, OUT), Q2("Long 3:00 h Rennsimulation 3x15", "Essen und Trinken wie im Rennen, 80–90 g KH pro Stunde. Zwei Stunden ruhig, die letzte Stunde hart.", fill(`- 10m ramp 45-60%\n- 100m 65%\n\n${blocks(3, 15, 92, 4)}`, "- 5m 50%", 180), OUT)],
  "2027-05-10": [[1, "gyma", "Gym A · letzte Beine vor dem Rennen", `${gymA("7", "Back Squat 2x5", "3x5", "3x6", true)} Ab 13.05. keine Beine mehr im Gym.`, { load: 32, min: 55 }], wed, Q1("Schwelle 4x6 Anstiege", "Am Anstieg, die letzten 15 s jeder Wiederholung als Antritt über die Kuppe. Pausen nie kürzen.", fill("- 10m ramp 45-70%\n- 6m 60%\n\n4x\n- 6m 102%\n- 15s 170%\n- 4m 50%\n", COOL, 75)), B("nur Upper · Schrägbank 3x7", gymB("7", "3x7", "3x4", true), 26), fri(60, OUT), sat(60, OUT), Q2("Gruppe oder Long 2x15 Renntempo", "Der letzte lange Ritt. Am Ende frisch absteigen.", long(2, 15, 92, 8, 180), OUT)],
  // Taper
  "2027-05-17": [[1, "opener", "Opener 3x3 min", "Kurz hart, viel Pause.\n\n" + fill("- 12m ramp 45-65%\n- 5m 60%\n\n3x\n- 3m 105%\n- 4m 50%\n", COOL, 60), OUT], Z(2, 75, "Z2 75 min", "Beine locker halten.", "", OUT), [3, "gymb", "Gym B · nur Upper, leicht", B_EASY, { load: 15, min: 35, opt: true }], Z(3, 60, "Z2 60 min + 4x10 s", "", "4x\n- 10s 260%\n- 170s 52%\n", OUT),
    [5, "z2", "Opener 45 min am Vortag", "Rad und Verpflegung prüfen.\n\n- 10m ramp 45-60%\n- 15m 62%\n\n3x\n- 1m 100%\n- 3m 50%\n\n- 8m 50%", OUT], [6, "race", `Rennen · ${GOAL.race.name}`, "Velodom 120: 121 km, etwa 1.180 hm. In den ersten 30 Minuten Kräfte sparen, an den Anstiegen im Bergischen vorn fahren, 80–90 g KH pro Stunde.", { out: true, min: 210, load: 250 }]],
};
function vo2Long(n, m, pct, pause, min) { return fill(`- 10m ramp 45-65%\n- 5m 60%\n\n${n}x\n- ${m}m ${pct}%\n- ${pause}m 48%\n`, COOL, min); }

// Block 6 hängt am Camp: danach eine leichte Woche, dann eine Aufbauwoche als Einstieg in den VO2-Block
const CLIMB = (dow, n, m, pct, min) => [dow, "q2", `Q2 · Long ${n}x${m} Anstiege`, `Camp-Tag mit Anstiegen. Höchstens zwei harte Tage in der Woche.\n\n${long(n, m, pct, 15, min, false)}`, OUT];
const GIRONA = {
  build: () => [A("Back Squat 3x5", gymA("7", "Back Squat 3x5", "3x4", "3x6", true), 35), wed, Q1("VO2 30/15 3x13", `Einstieg in den VO2max-Block. ${RULE.vo2}`, vo2(3, 13, 30, 125, 15, 75, 3)), B("nur Upper · Schrägbank 3x6", gymB("7", "3x6", "3x4", true), 30), fri(60, OUT), sat(60, OUT), Q2("Gruppe oder Long 3x15 Anstiege", RULE.climb, long(3, 15, 92, 8, 210), OUT)],
  camp: () => [Z(1, 180, "Z2 3:00 h", "Ankommen, Beine einrollen.", "", OUT), CLIMB(2, 2, 20, 92, 240), Z(3, 120, "Z2 2:00 h (optional)", "Ruhetag oder Kaffeerunde.", "", OUT), Z(4, 210, "Z2 3:30 h", "Lang und gleichmäßig.", "", OUT), CLIMB(5, 2, 30, 90, 270), Z(6, 120, "Z2 2:00 h (optional)", "Ausrollen.", "", OUT)],
  after: () => [Z(2, 60, "Z2 60 min", "Woche nach dem Camp, nur locker."), [1, "gyma", "Gym A · Deload", A_EASY, { load: 25, min: 45 }], Z(3, 60, "Z2 60 min + 4x10 s", "Woche nach dem Camp.", "4x\n- 10s 260%\n- 170s 52%\n"), B("Deload (nur Upper)", B_EASY, 20, 4), Z(5, 75, "Z2 75 min (optional)", "", "", OUT), Z(6, 120, "Z2 2:00 h", "", "", OUT)],
};
const G = BLOCKS.find((b) => b.n === 6);
for (let m = G.from; m < G.to; m = shift(m, 7)) WEEKS[m] = m === CAMP.from ? GIRONA.camp() : m === shift(CAMP.from, 7) ? GIRONA.after() : GIRONA.build();

let cache = null;
// Alle Einheiten der Vorschau im Format der Kalender-Einträge. id = external_id, preview = steht nicht im Kalender.
export function preview() {
  return (cache ??= Object.entries(WEEKS).sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([mon, xs]) => xs.map(([dow, key, name, description, o]) => {
    const day = shift(mon, dow), gym = /^gym/.test(key), min = o.min ?? Math.round(total(description)), id = `hc-${day}-${key}`;
    return { id, external_id: id, preview: true, category: "WORKOUT", start_date_local: `${day}T00:00:00`, type: gym ? "WeightTraining" : o.out ? "Ride" : "VirtualRide", ...(gym ? {} : { indoor: !o.out }), name, moving_time: min * 60, description, icu_training_load: o.load ?? loadOf(description), ...(o.opt ? { optional: true } : {}) };
  })).sort((a, b) => a.start_date_local.localeCompare(b.start_date_local)));
}

export const isOff = (e) => e.category === "NOTE" && /-off$/.test(e.external_id || "");
const offId = (e) => (e.external_id || "").replace(/-off$/, "");

// Kalender + Vorschau = der ganze Plan ab dem laufenden Block. events: alles aus intervals.icu, auch Notizen (gestrichene Einheiten).
export function seasonItems(events, acts, today) {
  const start = (BLOCKS.find((b) => today <= b.to) || BLOCKS.at(-1)).from, end = BLOCKS.at(-1).to;
  const cal = events.filter((e) => dayOf(e) >= start && dayOf(e) <= end && ((e.category === "WORKOUT" && !/-orig$/.test(e.external_id || "") && !/^Original/.test(e.name || "")) || isOff(e)));
  // Drei unveränderte Einträge machen eine Woche zur Kalenderwoche. Einzelne angepasste Vorschau-Einheiten tun das nicht.
  const own = {}; for (const e of cal) if (!isOff(e) && !unpack(e.description)) own[monday(dayOf(e))] = (own[monday(dayOf(e))] || 0) + 1;
  const ids = new Set(cal.map(offId)), group = (e) => `${dayOf(e)}${isGym(e)}`, taken = new Set(cal.filter((e) => !isOff(e) && !unpack(e.description)).map(group));
  const pre = preview().filter((e) => dayOf(e) >= today && !(own[monday(dayOf(e))] >= 3) && !ids.has(e.id) && !taken.has(group(e)));
  const done = (e) => acts.find((a) => dayOf(a) === dayOf(e) && (isGym(a) ? isGym(e) : /Ride/.test(a.type || "") && !isGym(e)));
  return [...cal, ...pre].map((e) => {
    const off = isOff(e), p = planOf(e), src = off ? { ...e, ...unpack(e.description)?.orig } : e, a = off ? null : done(e), kind = isRace(p) ? "race" : classify({ ...p, type: src.type });
    return { id: e.id, external_id: e.external_id, category: e.category, start_date_local: e.start_date_local, type: src.type, indoor: src.indoor, name: off ? src.name : e.name, moving_time: src.moving_time, description: e.description, icu_training_load: src.icu_training_load,
      preview: !!e.preview, off, kind, changed: !off && !!unpack(e.description), from: !off && p.day && p.day !== dayOf(e) ? p.day : null,
      // Reihenfolge aus dem Winterplan, wenn die Woche eng wird: Samstag-Z2 → Freitag-Z2 → Mittwoch-Z2 → Gym B. Key, Long und Gym A bleiben.
      flex: /optional/i.test(p.name) || e.optional ? 2 : ["z2", "fatmax"].includes(kind) && !/-q2$/.test(e.external_id || "") || kind === "gymB" ? 1 : 0,
      done: a ? { load: a.icu_training_load ?? null, sec: a.moving_time || 0 } : null, missed: !off && !a && dayOf(e) < today };
  }).sort((a, b) => a.start_date_local.localeCompare(b.start_date_local) || (a.type === "WeightTraining" ? -1 : 1) - (b.type === "WeightTraining" ? -1 : 1));
}

// Blöcke → Wochen → Einheiten, mit Summen. Erledigtes zählt mit den echten Werten, Verpasstes und Gestrichenes nicht.
export function seasonBlocks(items, today) {
  return BLOCKS.filter((b) => b.to >= today).map((b) => {
    const weeks = [];
    for (let m = b.from; m <= b.to; m = shift(m, 7)) {
      const xs = items.filter((e) => dayOf(e) >= m && dayOf(e) <= shift(m, 6)), on = xs.filter((e) => !e.off); if (!xs.length) continue;
      const did = on.filter((e) => !e.missed), rides = did.filter((e) => !isGym(e)), hard = did.filter((e) => ["vo2", "threshold", "sst", "long", "test", "race"].includes(e.kind));
      weeks.push({ m, n: Math.round(diff(m, b.from) / 7) + 1, items: xs, now: today >= m && today <= shift(m, 6), past: shift(m, 6) < today, sec: rides.reduce((t, e) => t + (e.done?.sec || e.moving_time || 0), 0), load: Math.round(did.reduce((t, e) => t + (e.done?.load ?? e.icu_training_load ?? 0), 0)), gym: did.length - rides.length, hard: hard.length,
        preview: xs.every((e) => e.preview || e.changed || e.off) && xs.some((e) => e.preview), tag: b.n === 9 ? "Rennwoche" : on.some((e) => e.kind === "test") ? "Entlastung und Test" : b.deload === m || (b.n === 6 && m === shift(CAMP.from, 7)) ? "Entlastung" : b.pause === m ? "Kurze Pause" : b.n === 6 && m === CAMP.from ? `Camp${CAMP.fixed ? "" : ", Termin offen"}` : "" });
    }
    return { ...b, weeks, count: weeks.reduce((t, w) => t + w.items.filter((e) => !e.off).length, 0), now: today >= b.from, total: Math.round((diff(b.to, b.from) + 1) / 7) };
  });
}

// Was am neuen Tag stört. Nur Hinweise, verboten wird nichts.
export function moveHints(item, day, items) {
  const others = items.filter((e) => e.id !== item.id && !e.off), at = (d) => others.filter((e) => dayOf(e) === d), out = [], KEY = ["vo2", "threshold", "sst", "long", "test", "race"], key = KEY.includes(item.kind), nm = (e) => strip(e.name).replace(/^Q\d · /, "");
  if (item.missed) out.push("Verpasst. Nachholen musst du nichts, 80 % der Einheiten reichen.");
  const off = BLOCKS.find((b) => b.pause && day >= shift(b.pause, 4) && day <= shift(b.pause, 6)); if (off) out.push("An dem Tag ist kein Sport geplant.");
  // Ein Tag pro Woche bleibt ganz frei: nur melden, wenn die Woche ohne diese Einheit noch einen freien Tag hätte
  const wk = [...Array(7)].map((_, i) => shift(monday(day), i)); if (!at(day).length && !wk.some((d) => d !== day && !at(d).length)) out.push("Damit hat die Woche keinen freien Tag mehr.");
  const same = at(day).filter((e) => isGym(e) === isGym(item)); if (same.length) out.push(`An dem Tag steht schon „${nm(same[0])}“.`);
  const near = [shift(day, -1), shift(day, 1)].flatMap(at);
  if (key) { const k = near.find((e) => KEY.includes(e.kind)); if (k) out.push(`Direkt daneben liegt „${nm(k)}“. Zwischen zwei harten Einheiten sollten 48 h liegen.`); const g = [day, shift(day, -1)].flatMap(at).find((e) => e.kind === "gymA"); if (g && !/deload|upper/i.test(g.name)) out.push("Gym A mit Beinen liegt weniger als 48 h davor."); }
  if (item.kind === "gymA" && !/deload|upper/i.test(item.name)) { const k = [day, shift(day, 1)].flatMap(at).find((e) => KEY.includes(e.kind)); if (k) out.push(`Weniger als 48 h bis „${nm(k)}“.`); }
  if (/^gym/.test(item.kind)) { const g = others.find((e) => /^gym/.test(e.kind) && e.kind !== item.kind && Math.abs(diff(dayOf(e), day)) < 3); if (g) out.push(`Weniger als 72 h Abstand zu „${nm(g)}“.`); }
  return out;
}
