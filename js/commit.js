// Schreibt in den Kalender von intervals.icu: Stufe wählen (levels.js), Tag verschieben, streichen, zurückholen.
// Der Original-Plan steckt wie bei den Varianten im Marker der Beschreibung, „Plan“ stellt ihn wieder her.
// Einheiten aus der Vorschau (season.js, preview: true) stehen noch nicht im Kalender und werden dabei angelegt.
import { saveEvent, createEvent, deleteEvent, isBackup } from "./api.js";
import { GOAL } from "./config.js";
import { OWN } from "./workout.js";
import { SETUP_ID } from "./strength.js";
import { pack, strip, unpack, origOf, planFields } from "./marker.js";

const stamp = () => new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
const dayOf = (e) => e.start_date_local.slice(0, 10);
const nextDay = (d) => new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10);
const base = (e) => ({ category: "WORKOUT", start_date_local: e.start_date_local, type: e.type, ...(e.type === "WeightTraining" ? {} : { indoor: !!e.indoor }), external_id: e.external_id, name: e.name, moving_time: e.moving_time, description: e.description, icu_training_load: e.icu_training_load ?? null });

async function write(ev, fields) {
  const saved = ev.preview ? await createEvent({ ...base(ev), ...fields }) : await saveEvent(ev.id, fields);
  return { ...ev, ...(ev.preview ? base(ev) : {}), ...fields, preview: false, id: saved?.id ?? ev.id, ...(saved?.description ? { description: saved.description } : {}), icu_training_load: saved?.icu_training_load ?? fields.icu_training_load ?? ev.icu_training_load ?? null };
}

export async function commitLevel(ev, lv, { backups = [] } = {}) {
  const orig = origOf(ev), day = dayOf(ev), gym = ev.type === "WeightTraining";
  const fields = lv.key === "go" ? planFields(orig, day)
    : { name: lv.name, moving_time: lv.min * 60, ...(gym ? { icu_training_load: lv.load } : {}), description: pack(`${lv.label} (${lv.text}), in der App gewählt am ${stamp()}${lv.key === OWN ? " Der Text darunter gehört zum ursprünglichen Plan." : ""}\n\n${lv.description}`, lv.key, orig) };
  const saved = await write({ ...ev, icu_training_load: lv.load }, fields);
  // Lag vom Check-in noch eine Original-Sicherung daneben, ist sie nach einer neuen Wahl überholt
  for (const b of backups.filter((x) => isBackup(x) && dayOf(x) === day)) await deleteEvent(b.id).catch(() => {});
  return saved;
}

// Auf einen anderen Tag legen. Die gewählte Stufe bleibt, der geplante Tag steht im Marker.
// Eine Original-Sicherung vom Check-in (nur zu dieser Einheit) und die gemerkte Wahl der beiden Tage passen danach nicht mehr.
export async function moveEvent(ev, to, { backups = [] } = {}) {
  const saved = await put(ev, to);
  for (const b of backups.filter((x) => isBackupOf(x, ev))) await deleteEvent(b.id).catch(() => {});
  for (const d of [dayOf(ev), to]) try { localStorage.removeItem(`hc.choice.${d}`); } catch {}
  return saved;
}
export const isBackupOf = (b, ev) => isBackup(b) && dayOf(b) === dayOf(ev) && b.external_id === `${ev.external_id || `hc-${dayOf(ev)}`}-orig`;
async function put(ev, to) {
  const orig = { ...origOf(ev) }, plan = orig.day || dayOf(ev), level = unpack(ev.description)?.level || "go"; orig.day = plan;
  const back = to === plan; if (back) delete orig.day;
  const description = back && level === "go" && !orig.was ? orig.description : pack(level === "go" ? orig.description : strip(ev.description), level, orig);
  return write(ev, { start_date_local: `${to}T00:00:00`, end_date_local: `${nextDay(to)}T00:00:00`, description });
}

// Streichen: Aus der Einheit wird eine Notiz im Kalender, aus der man sie zurückholen kann. Zwift und die Wochensummen sehen sie nicht mehr.
export async function dropEvent(ev) {
  const keep = base(ev), ext = ev.external_id || `hc-off-${ev.id}`;
  const note = await createEvent({ category: "NOTE", start_date_local: ev.start_date_local, end_date_local: `${nextDay(dayOf(ev))}T00:00:00`, name: `Gestrichen · ${ev.name}`, external_id: `${ext}-off`, description: pack(`In der App gestrichen am ${stamp()}.`, "off", keep) });
  if (!ev.preview) { try { await deleteEvent(ev.id); } catch (e) { await deleteEvent(note.id).catch(() => {}); throw e; } }
  return note;
}
export async function restoreEvent(note) {
  const keep = unpack(note.description)?.orig; if (!keep) throw new Error("Original nicht gefunden");
  const ev = await createEvent({ ...keep, start_date_local: note.start_date_local });
  await deleteEvent(note.id);
  return { ...keep, start_date_local: note.start_date_local, ...ev };
}

// Tab „Kraft“: eigene Fassung einer Gym-Einheit. Sie wird zum Plan der Einheit, die Stufen rechnen danach mit ihr.
// push_plan_events.py überschreibt sie wegen des Markers nicht. own = null stellt die Fassung davor wieder her.
export async function ownPlan(ev, own) {
  const { day, was, ...plan } = origOf(ev), on = dayOf(ev), keep = day ? { day } : {};
  if (!own && !was) return ev;
  return write(ev, planFields(own ? { ...plan, ...own, ...keep, was: was || plan } : { ...was, ...keep }, on));
}
// Fabians Übungsauswahl liegt als Notiz am Renntag im Kalender, damit PC, Handy und Coach dieselbe sehen
export async function saveSetup(events, setup) {
  const old = events.find((e) => e.external_id === SETUP_ID), fields = { name: "Hybrid Coach · Übungsauswahl", description: pack("Gehört zum Tab „Kraft“ der Web-App. Bitte nicht löschen.", "setup", setup) };
  if (old) { await saveEvent(old.id, fields); return { ...old, ...fields }; }
  const d = GOAL.race.date, note = { category: "NOTE", start_date_local: `${d}T00:00:00`, end_date_local: `${nextDay(d)}T00:00:00`, external_id: SETUP_ID, ...fields };
  return { ...note, ...(await createEvent(note)) };
}
