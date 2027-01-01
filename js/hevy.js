// Hevy-Client für den Tab „Kraft“: schreibt die nächste Einheit als Routine in Fabians Hevy-Konto.
// Zwei feste Routinen („Gym A“, „Gym B“) im Ordner „Hybrid Coach“, sie werden jedes Mal überschrieben (löschen kann die API nicht).
// Der Key (Hevy → Einstellungen → Entwickler, braucht Hevy Pro) liegt nur im localStorage dieses Geräts.
import { isDemo } from "./api.js";

const BASE = "https://api.hevyapp.com/v1", LS = "hc.hevyKey", FOLDER = "Hybrid Coach";
export const hevyKey = () => { try { return localStorage.getItem(LS) || ""; } catch { return ""; } };
export const setHevyKey = (k) => { try { k ? localStorage.setItem(LS, k.trim()) : localStorage.removeItem(LS); } catch {} };
export const connected = () => isDemo() || !!hevyKey();

async function call(path, { method = "GET", body } = {}) {
  const res = await fetch(`${BASE}/${path}`, { method, cache: "no-store", headers: { "api-key": hevyKey(), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 || res.status === 403) throw Object.assign(new Error("Hevy lehnt den Key ab"), { code: "auth" });
  if (res.status === 404 && method === "GET") return null;      // Hevy meldet leere Seiten als 404
  if (!res.ok) throw new Error(`Hevy ${res.status}: ${(await res.text()).slice(0, 140)}`);
  return res.json().catch(() => ({}));
}
async function all(path, key, size = 10) {
  const out = []; for (let page = 1; page < 50; page++) { const d = await call(`${path}?page=${page}&pageSize=${size}`); if (!d) break; out.push(...(d[key] || [])); if (page >= (d.page_count || 1)) break; } return out;
}
export const testHevy = () => call("workouts/count");

let demo = [];                                                   // im Demo-Modus nur im Speicher
async function mine() {
  if (isDemo()) return { folder: { id: 1 }, routines: demo };
  const folder = (await all("routine_folders", "routine_folders")).find((f) => f.title === FOLDER) || null;
  return { folder, routines: folder ? (await all("routines", "routines")).filter((r) => r.folder_id === folder.id && /^Gym [AB]$/.test(r.title)) : [] };
}
// Vergleichbar machen, was in Hevy steht und was hin soll: Übungen und Sätze.
// Ohne den Tag: Hevy gibt die Notiz einer Routine beim Lesen nicht zurück (geprüft 24.12.2026).
export const sig = (r) => JSON.stringify((r.exercises || []).map((e) => [e.exercise_template_id, (e.sets || []).map((s) => [s.type === "warmup" ? "w" : "n", s.weight_kg || 0, s.reps])]));
export async function inHevy() { const { routines } = await mine(); return Object.fromEntries(routines.map((r) => [r.title, sig(r)])); }

export async function push(r) {
  if (isDemo()) { demo = [...demo.filter((x) => x.title !== r.title), r]; return "angelegt"; }
  let { folder, routines } = await mine(); const old = routines.find((x) => x.title === r.title), body = { title: r.title, notes: r.notes, exercises: r.exercises };
  if (old) { await call(`routines/${old.id}`, { method: "PUT", body: { routine: body } }); return "aktualisiert"; }
  if (!folder) { const d = await call("routine_folders", { method: "POST", body: { routine_folder: { title: FOLDER } } }); folder = d.routine_folder || (await mine()).folder; if (!folder?.id) throw new Error("Ordner in Hevy nicht angelegt"); }
  await call("routines", { method: "POST", body: { routine: { ...body, folder_id: folder.id } } }); return "angelegt";
}
// Alle Übungen aus Hevy, für „Andere Übung“. Einmal pro Sitzung geladen.
let tpl = null;
export const templates = () => (tpl ??= isDemo() ? Promise.resolve([{ id: "DEMO0001", title: "Latzug (Kabelzug)", type: "weight_reps" }, { id: "DEMO0002", title: "Schulterdrücken sitzend (Kurzhantel)", type: "weight_reps" }]) : all("exercise_templates", "exercise_templates", 100).catch((e) => { tpl = null; throw e; }));
