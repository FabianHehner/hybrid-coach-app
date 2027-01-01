// Dashboard in der Web-App: holt bei jedem Öffnen alles frisch aus intervals.icu und rechnet im Browser.
// Der API-Key liegt nur im localStorage dieses Geräts (derselbe wie in der App). Mit ?demo=1 kommen die Dateien aus dem Repo.
import { call, saveFuel, saveWellness, repoJson, isDemo, hasAccess, today, iso, addDays, loadStreams, isBackup, demoEvents } from "../js/api.js";
import { checkinOf, storeCheckin, CI_KEYS } from "../js/checkin.js";
import { commitLevel, moveEvent, isBackupOf, dropEvent, restoreEvent, ownPlan, saveSetup } from "../js/commit.js";
import { GOAL } from "../js/config.js";
import { gymLog } from "../js/gymlog.js";
import { preview } from "../js/season.js";
import { build, START } from "./build.js";

export { hasAccess };
export { autoUpdate } from "../js/update.js";

// ---- Leistungskurve: intervals.icu rechnet sie fertig, sonst bräuchte es alle 1-Hz-Daten
const DUR = [1, 5, 15, 30, 60, 120, 180, 300, 480, 720, 1200, 1800, 2700, 3600];
function curvesOf(raw) {
  const of = (id) => { const c = (raw?.list || []).find((x) => x.id === id); if (!c) return null; const w = c.watts || c.values || [];
    return { pts: DUR.map((s) => { const i = c.secs.indexOf(s), a = raw.activities?.[c.activity_id?.[i]]; return i < 0 || !w[i] ? null : { s, w: Math.round(w[i]), d: a?.start_date_local?.slice(0, 10) || null }; }).filter(Boolean), missing: [] }; };
  const d90 = of("90d"), d28 = of("28d"); return d90 && d28 ? { d90, d28 } : undefined;
}

let raw = null;
async function fetchAll() {
  const now = today(), t = iso(now);
  if (isDemo()) {
    const [athlete, activities, wellness, events] = await Promise.all(["intervals_athlete.json", "intervals_activities.json", "intervals_wellness.json", "intervals_events.json"].map(repoJson));
    const c = (await repoJson("dashboard/data.json").catch(() => null))?.curve;
    raw = { athlete, activities, wellness, events: demoEvents(events), curves: c ? { d90: { pts: c.d90, missing: [] }, d28: { pts: c.d28, missing: [] } } : undefined };
  } else {
    const [athlete, activities, wellness, events, curves] = await Promise.all([
      call("athlete/0"),
      call("athlete/0/activities", { query: { oldest: START, newest: iso(addDays(now, 1)) } }),
      call("athlete/0/wellness", { query: { oldest: START, newest: iso(addDays(now, 42)) } }),
      call("athlete/0/events", { query: { oldest: START, newest: GOAL.race.date } }),
      call("athlete/0/power-curves", { query: { curves: "90d,28d", type: "Ride" } }).catch(() => null),
    ]);
    raw = { athlete, activities, wellness, events, curves: curvesOf(curves) };
  }
  raw.today = t; raw.at = new Date().toISOString(); raw.routines = []; raw.streams = {};
  raw.checkin = checkinOf(t, raw.wellness);
  raw.hevy = raw.activities.filter((a) => a.type === "WeightTraining").map(gymLog).filter(Boolean);
  raw.notes = raw.events.filter((e) => e.category === "SICK" || e.category === "INJURED").map((e) => ({ from: e.start_date_local.slice(0, 10), to: iso(addDays(new Date((e.end_date_local || e.start_date_local).slice(0, 10) + "T12:00:00"), e.end_date_local ? -1 : 0)), label: "Pause" }));
}

// Erst rechnen und mitschreiben, welche 1-Hz-Daten gebraucht werden, dann genau diese laden
async function compute() {
  const want = new Set(), have = raw.streams;
  const pass = build({ ...raw, curves: raw.curves || { d90: { pts: [], missing: [] }, d28: { pts: [], missing: [] } }, streams: new Proxy(have, { get: (o, id) => { if (!(id in o)) want.add(id); return o[id]; } }) });
  if (!want.size) return pass;
  await Promise.all([...want].map((id) => loadStreams(id).then((s) => { have[id] = s; }).catch(() => { have[id] = null; })));
  return build({ ...raw, curves: raw.curves || { d90: { pts: [], missing: [] }, d28: { pts: [], missing: [] } } });
}

export async function load() { await fetchAll(); return compute(); }

// Eine Stufe in den Kalender schreiben und das Dashboard mit dem neuen Stand rechnen
export async function commit(id, level) {
  const ev = raw.events.find((e) => e.id === id); if (!ev) throw new Error("Einheit nicht mehr im Kalender");
  const backups = raw.events.filter(isBackup), day = ev.start_date_local.slice(0, 10), saved = await commitLevel(ev, level, { backups });
  raw.events = raw.events.filter((e) => !(isBackup(e) && e.start_date_local.slice(0, 10) === day)).map((e) => (e.id === id ? saved : e));
  return compute();
}

// Plan-Tab: eine Einheit anpassen, verschieben, streichen oder zurückholen. Auch Einheiten, die erst in der Vorschau stehen.
export async function change(id, op, arg) {
  const old = raw.events.find((e) => e.id === id), ev = old || preview().find((e) => e.id === id); if (!ev) throw new Error("Einheit nicht mehr im Kalender");
  if (op === "level" && old) return commit(id, arg);
  const saved = op === "level" ? await commitLevel(ev, arg) : op === "move" ? await moveEvent(ev, arg, { backups: raw.events }) : op === "drop" ? await dropEvent(ev) : await restoreEvent(ev);
  raw.events = [...raw.events.filter((e) => e.id !== id && !(op === "move" && isBackupOf(e, ev))), saved];
  return compute();
}

// Tab „Kraft“: eigene Fassung einer Gym-Einheit speichern (own = null: zurück zum Vorschlag), Übungsauswahl speichern
export async function gymPlan(id, own) {
  const ev = raw.events.find((e) => e.id === id) || preview().find((e) => e.id === id); if (!ev) throw new Error("Einheit nicht mehr im Kalender");
  const saved = await ownPlan(ev, own); raw.events = [...raw.events.filter((e) => e.id !== id), ...(saved.preview ? [] : [saved])];
  return compute();
}
export async function gymSetup(setup) { const n = await saveSetup(raw.events, setup); raw.events = [...raw.events.filter((e) => e.external_id !== n.external_id), n]; return compute(); }

// Check-in speichern (Wellness in intervals.icu, damit App, Widget und Dashboard denselben haben) und neu rechnen
export async function checkin(v) {
  const fields = Object.fromEntries(CI_KEYS.map((k) => [k, v[k]])); await saveWellness(raw.today, fields); storeCheckin(raw.today, { ...(raw.checkin || {}), ...fields });
  raw.checkin = { ...(raw.checkin || {}), ...fields }; const w = raw.wellness.find((x) => x.id === raw.today); w ? Object.assign(w, fields) : raw.wellness.push({ id: raw.today, ...fields });
  return compute();
}

// Verpflegung einer Einheit speichern (Kommentar der Wellness) und neu rechnen
export async function fuel(r, v) {
  const w = raw.wellness.find((x) => x.id === r.d), comments = await saveFuel(r.d, r.kind, v, w?.comments);
  w ? (w.comments = comments) : raw.wellness.push({ id: r.d, comments }); return compute();
}

export { image } from "./vault.js";
