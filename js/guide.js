// Was bei einer Einheit zählt, in Klartext: ein Satz zur Ausführung (do), eine Empfehlung zur Verpflegung (eat)
// und, wo es eine gibt, die Grenze (stop). Dashboard, App und Plan bis Köln zeigen alle diesen Text statt der
// Stichworte aus dem Kalender. Gerechnet wird aus Art, Dauer, Schritten und Nachbartagen, deshalb passt er zu jeder Stufe.
// Mengen: Winterplan „Abbruch / Anpassung“ und CLAUDE.md. Steht im Kalender-Text „… g KH/h“, gilt diese Angabe.
// Öffentliche Datei: keine Gesundheitsangaben.
import { classify, KIND } from "./rules.js";
import { strip, planOf } from "./marker.js";
import { planSteps } from "./review.js";

const dayOf = (e) => e.start_date_local.slice(0, 10);
const shift = (s, n) => new Date(Date.parse(s + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const hard = (e) => e.category !== "NOTE" && !!KIND[classify(planOf(e))].key;
const range = (a, b) => (b && b !== a ? `${a} bis ${b}` : `${a}`);
const find = (re, t) => re.exec(t)?.[1] ?? null;
const dur = (sec) => (sec < 60 || sec % 60 ? `${sec} s` : `${sec / 60} min`);

// Sätze wie „10x / 30s 121% / 30s 50%“ aus dem Workout-Text
const repSets = (desc) => [...desc.matchAll(/^(\d+)x\s*\n-\s+(\d+)(m|s)\s+(\d+)(?:-\d+)?(%|w\b)/gm)].map((m) => ({ n: +m[1], sec: +m[2] * (m[3] === "m" ? 60 : 1), pct: m[5] === "%" ? +m[4] : +m[4] / 3 })).filter((x) => x.pct >= 105 && x.n >= 3);

function rideDo(kind, name, desc, steps, tomorrow) {
  const cap = +(find(/HF(?:-Deckel| ≤)\s*(\d{3})/, desc) || 135), work = steps.filter((s) => !s.ramp && s.lo >= 76 && s.sec >= 240), n = work.length, m = n ? dur(work[0].sec) : "";
  if (kind === "test") return "Kontrolliert starten und erst ab Minute 12 steigern. Nur mit frischen Beinen fahren.";
  if (/Renntempo/i.test(name)) return "Lange locker rollen, dann die Blöcke im Tempo fahren, das du im Rennen halten willst.";
  if (/Rennsimulation/i.test(name)) return "Zwei Stunden ruhig fahren, die letzte Stunde hart, wie im Rennen.";
  if (kind === "vo2") {
    const sets = repSets(desc);
    if (/maximal/i.test(name)) return "Einmal 5 Minuten so stark wie möglich: zügig starten, gleichmäßig halten, in der letzten Minute alles geben.";
    if (/Antritte/i.test(name)) return "Jeden Antritt aus der Kurve heraus voll fahren, dazwischen wirklich locker rollen.";
    if (sets[0]?.sec > 90) return `${sets[0].n} × ${dur(sets[0].sec)} hart, aber gleichmäßig: Die letzte Wiederholung soll so stark sein wie die erste.`;
    return `${sets.length ? `${sets.length > 1 ? `${sets.length} Sätze` : "Ein Satz"} mit ${sets[0].n} kurzen harten Wiederholungen` : "Kurze harte Wiederholungen"}. Fahr sie so, dass am Satzende noch zwei gehen würden.`;
  }
  if (/Over-Under/i.test(name)) return "Eine Minute knapp über, eine Minute knapp unter der Schwelle, ohne Pause dazwischen.";
  if (kind === "threshold") return n ? `${n} × ${m} gleichmäßig an der Schwelle. Lieber etwas tiefer anfangen und hinten halten.` : "Gleichmäßig an der Schwelle fahren, lieber etwas tiefer anfangen und hinten halten.";
  if (kind === "long" || kind === "sst") {
    const group = /Gruppe/i.test(`${name} ${desc}`) ? " Fährst du in der Gruppe, ersetzt das die Blöcke." : "";
    return `${n ? `Erst locker einrollen, dann ${/Anstieg/i.test(name) ? `${n} Anstiege à ${m} mit Druck` : `${n} × ${m} zügig, aber kontrolliert`}.` : "Lang und gleichmäßig fahren."}${group}`;
  }
  if (kind === "opener" || /^Opener/i.test(name)) return "Nur die Beine wach machen: ein paar kurze Belastungen, sonst ganz locker.";
  // locker
  const sprints = steps.filter((s) => s.lo >= 150 && s.sec <= 40), check = tomorrow && find(/Prüfwert.*?≤\s*(\d{3})/, desc), rpm = /\d+rpm/.test(desc);
  const base = `Locker rollen, Puls bis ${cap}.`;
  if (check) return `${base} Liegt er in Minute 30 bis 60 über ${check}, fährst du morgen nur locker statt hart.`;
  if (sprints.length) return `${base} Zwischendurch ${sprints.length} kurze Sprints à ${sprints[0].sec} s, danach sofort wieder ruhig.`;
  if (/optional/i.test(name)) return `${base} Nur wenn du Lust und Zeit hast, sonst weglassen.`;
  return `${base} ${rpm ? "Die Wechsel zwischen schnellem und langsamem Treten sind nur Abwechslung." : "Steigt er höher, nimm Watt raus."}`;
}

function rideStop(kind, name, desc) {
  const out = [], first = /HF am Ende von Satz 1 > (\d{3}).*?@ (\d{3}) W/.exec(desc), end = find(/(\d{3})\s*→\s*Schluss/, desc), rest = find(/Ende der Satzpause\s*<\s*(\d{3})/, desc);
  if (/maximal/i.test(name)) return "";
  if (kind === "vo2") {
    if (first) out.push(`Puls nach Satz 1 über ${first[1]}: Rest mit ${first[2]} W.`); else if (rest) out.push(`Puls am Ende der Satzpause noch über ${rest}: letzten Satz weglassen.`);
    out.push(end ? `Puls über ${end} oder Druck auf der Brust: aufhören.` : out.length ? "" : "Wirst du mehr als 5 % schwächer: 10 Watt runter.");
  } else if (/Over-Under/i.test(name)) out.push("Puls über 180: Satz beenden.");
  else if (kind === "threshold") out.push("Puls über 177 vor der letzten Wiederholung: 5 Watt runter.");
  else if ((kind === "sst" || kind === "long") && /SST/i.test(name)) out.push("Puls über 174: 5 Watt runter.");
  return out.filter(Boolean).join(" ");
}

function rideEat(kind, name, desc, min, { out, tomorrow, yesterday, gymToday }) {
  const said = /(\d+)(?:–(\d+))?\s*g KH(?:\/h| pro Stunde)/.exec(desc), key = KIND[kind].key, h = min / 60;
  const perHour = (a, b) => `Unterwegs ${range(a, b)} g Kohlenhydrate und ${key && !out ? "750 bis 1.000" : "500 bis 750"} ml pro Stunde.`;
  const evening = tomorrow ? " Abends viel Reis, Nudeln oder Kartoffeln, denn morgen wird es hart." : "";
  if (kind === "test") return "Zwei bis drei Stunden vorher 60 bis 100 g Kohlenhydrate, nichts Schweres. Im Test reicht Wasser.";
  if (key && h < 1.75) {
    const before = /morgens/i.test(desc) ? "Nicht nüchtern: vorher ein kleines Frühstück, zum Beispiel Toast mit Honig und eine Banane." : "Nicht nüchtern: zwei bis drei Stunden vorher 60 bis 100 g Kohlenhydrate.";
    return `${before} ${min >= 70 ? perHour(60, 80) : "Unterwegs eine Flasche mit rund 30 g Kohlenhydraten."}`;
  }
  if (h >= 1.4) {
    const rate = said ? [said[1], said[2]] : h >= 3 && out ? [70, 80] : h >= 2.5 ? [60, 80] : h >= 1.75 ? [40, 60] : [30, 40];
    return `${tomorrow && h < 1.75 ? "Nicht nüchtern: vorher normal essen oder kurz davor eine Banane." : "Vorher normal essen."} ${perHour(...rate)}${evening}`;
  }
  if (gymToday) return `Zwischen Gym und Rad etwas essen, unterwegs reicht Wasser.${evening}`;
  if (tomorrow || yesterday || kind === "opener" || /Opener/i.test(name)) return `Vorher normal essen, unterwegs reicht Wasser.${evening}`;
  return "Wasser reicht. Nüchtern ist okay, bringt aber keinen Vorteil.";
}

function gymGuide(kind, name, desc, key) {
  const rpe = [...(/RPE(?:-Deckel)?\s*(\d+(?:,\d)?)(?:–(\d+(?:,\d)?))?/.exec(desc) || [])].slice(1).filter(Boolean).map((x) => +x.replace(",", ".")), deload = /Deload|leicht$/i.test(name);
  const lo = rpe.length ? Math.floor(10 - Math.max(...rpe)) : 2, hi = rpe.length ? Math.ceil(10 - Math.min(...rpe)) : 3, tank = `${range(lo, hi)} ${hi === 1 ? "Wiederholung" : "Wiederholungen"}`;
  const upper = key === "upper" || /nur Upper/i.test(name) || !/Squat|Box Jump|Beinbeuger|Beinpresse/i.test(desc);
  const text = deload ? `Leichte Woche: ${upper ? "nur Oberkörper, " : ""}halbe Sätze, alles soll sich einfach anfühlen.`
    : `${upper ? "Nur Oberkörper." : kind === "gymA" ? `Explosiv mit den Box Jumps starten, danach ist ${/Back Squat/i.test(desc) ? "die Kniebeuge die Hauptübung: gründlich aufwärmen" : "der Split Squat die Hauptübung"}.` : /Squat/i.test(desc) ? "Mit der Kniebeuge anfangen und gründlich aufwärmen, dann der Oberkörper." : "Erst kurz die Beine, dann der Oberkörper."} In den großen Übungen ${tank} im Tank lassen${/Seitheben/i.test(desc) || !/\dx\d/.test(desc) ? ", Seitheben bis ans Limit" : ""}.`;
  return { do: text, eat: "Zwei bis drei Stunden vorher Kohlenhydrate essen, danach 40 g Protein.", stop: /Leiste/.test(desc) && !upper ? "Zieht es in der Leiste: Beine für heute streichen." : "" };
}

// ev = Eintrag (für Tag, Art, drinnen oder draußen), x = gewählte Stufe {key, name, min, description}, events = Nachbartage
export function guide(ev, x = {}, events = []) {
  const plan = planOf(ev), day = dayOf(ev), name = x.name || ev.name || "", own = strip(plan.description || ""), desc = strip(x.description ?? own), min = x.min ?? Math.round((ev.moving_time || 0) / 60);
  if (x.key === "rest") return { do: "Heute frei. Verpasstes holst du nicht nach.", eat: "Normal essen, genug Protein.", stop: "" };
  if (ev.type === "WeightTraining") return gymGuide(classify(plan), name, x.key === "upper" ? desc : `${desc} ${/Leiste/.test(own) ? "Leiste" : ""}`, x.key);
  if (/^Rennen/.test(name)) return { do: "In den ersten 30 Minuten Kräfte sparen und an den Anstiegen im Bergischen vorn fahren.", eat: "Drei Stunden vorher 150 g Kohlenhydrate. Im Rennen 80 bis 90 g pro Stunde, ab dem Start.", stop: "" };
  const kind = x.key === "z2" ? "z2" : classify({ name: plan.name, type: ev.type }), near = (d) => events.filter((e) => dayOf(e) === d && e.id !== ev.id);
  const ctx = { out: ev.type === "Ride" && ev.indoor !== true, tomorrow: near(shift(day, 1)).some(hard), yesterday: near(shift(day, -1)).some(hard), gymToday: near(day).some((e) => e.type === "WeightTraining") };
  return { do: rideDo(kind, name, desc, planSteps(desc, 300), ctx.tomorrow), eat: rideEat(kind, name, desc, min, ctx), stop: rideStop(kind, name, desc) };
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const guideHtml = (g) => (g ? `<dl class="gd"><div><dt>So geht’s</dt><dd>${esc(g.do)}</dd></div>${g.stop ? `<div><dt>Grenze</dt><dd>${esc(g.stop)}</dd></div>` : ""}<div><dt>Essen</dt><dd>${esc(g.eat)}</dd></div></dl>` : "");
