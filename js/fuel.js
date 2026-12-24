// Verpflegung je Einheit: lesen, schreiben, Liste bauen. Reine Funktionen, gespeichert wird über saveFuel in api.js.
// Ablage: eine Zeile je Art im Kommentar der Wellness des Tages (intervals.icu), damit Handy, Dashboard und Wochenreview
// denselben Stand haben und der Eintrag schon vor der Fahrt geht:
//   Verpflegung Rad: vorher 33 g, unterwegs 60 g, Energie am Ende gut (35 g Frosties, Flasche)
// Alle Mengen in g Kohlenhydrate. „0 g“ heißt bewusst nichts, ein fehlender Wert heißt nicht erfasst. Andere Zeilen im Kommentar bleiben stehen.
export const ENERGY = ["gut", "okay", "leer"];
const LINE = /^Verpflegung (Rad|Gym):\s*(.*)$/;

export function parseFuel(comments) {
  const out = {};
  for (const l of String(comments || "").split("\n")) {
    const m = LINE.exec(l.trim()); if (!m) continue;
    const [, head, note] = /^(.*?)(?:\s*\((.*)\))?$/.exec(m[2]), g = (k) => { const x = new RegExp(`${k} (\\d+) g`).exec(head); return x ? +x[1] : null; };
    out[m[1]] = { before: g("vorher"), during: g("unterwegs"), energy: /Energie am Ende (gut|okay|leer)/.exec(head)?.[1] || null, note: note || "" };
  }
  return out;
}

const isEmpty = (v) => !v || (v.before == null && v.during == null && !v.energy && !v.note?.trim());
export function mergeFuel(comments, kind, v) {
  const rest = String(comments || "").split("\n").filter((l) => LINE.exec(l.trim())?.[1] !== kind);
  if (!isEmpty(v)) {
    const head = [v.before != null && `vorher ${v.before} g`, v.during != null && `unterwegs ${v.during} g`, v.energy && `Energie am Ende ${v.energy}`].filter(Boolean).join(", "), note = (v.note || "").replace(/\s+/g, " ").trim();
    rest.push(`Verpflegung ${kind}: ${head}${note ? `${head ? " " : ""}(${note})` : ""}`);
  }
  return rest.join("\n").trim();
}

const dayOf = (x) => x.start_date_local.slice(0, 10), isRide = (x) => /Ride/.test(x.type || "");
export const fuelKind = (x) => (x.type === "WeightTraining" ? "Gym" : isRide(x) ? "Rad" : null);

// Einheiten der letzten Tage, neueste zuerst. Zwei Fahrten an einem Tag sind eine Zeile, denn die Verpflegung lässt sich nicht trennen.
// Heute zählt auch die geplante Einheit, damit das Essen davor gleich eingetragen werden kann.
export function fuelRows({ activities, events, wellness, today, days = 14 }) {
  const from = new Date(Date.parse(today + "T12:00:00Z") - (days - 1) * 864e5).toISOString().slice(0, 10), rows = new Map();
  const plan = (events || []).filter((e) => (e.category === "WORKOUT" || !e.category) && !/-orig$/.test(e.external_id || ""));
  for (const a of activities) {
    const d = dayOf(a), kind = fuelKind(a); if (!kind || d < from || d > today || (kind === "Rad" && a.moving_time < 600)) continue;
    const r = rows.get(d + kind) || { d, kind, name: null, sec: 0, garmin: null, done: true, t: a.start_date_local };
    r.name ??= plan.find((e) => dayOf(e) === d && fuelKind(e) === kind)?.name || (a.name || kind).replace(/^(Deload: )?Zwift - (Intervals icu: )?/, "");
    r.sec += a.moving_time || 0; if (a.carbs_ingested) r.garmin = (r.garmin || 0) + a.carbs_ingested;
    rows.set(d + kind, r);
  }
  for (const e of plan) { const kind = fuelKind(e); if (kind && dayOf(e) === today && !rows.has(today + kind)) rows.set(today + kind, { d: today, kind, name: e.name, sec: e.moving_time || 0, garmin: null, done: false, t: e.start_date_local }); }
  const own = new Map(wellness.map((w) => [w.id, parseFuel(w.comments)]));
  return [...rows.values()].sort((a, b) => b.d.localeCompare(a.d) || b.t.localeCompare(a.t)).map(({ t, sec, ...r }) => ({ ...r, min: Math.round(sec / 60), entry: own.get(r.d)?.[r.kind] || null }));
}
