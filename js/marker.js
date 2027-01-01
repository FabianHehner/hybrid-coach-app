// Übernimmt man eine Variante, merkt sich die App Stufe und Original-Plan im
// Kalender-Eintrag selbst (letzte Zeile der Beschreibung). So funktioniert
// "Rückgängig" auf jedem Gerät, und push_plan_events.py erkennt angepasste
// Einträge und überschreibt sie nicht.
const RE = /\n*\[hc:(\w+):([A-Za-z0-9+/=]+)\]\s*$/;
const enc = (s) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""));
const dec = (b) => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));

export const strip = (desc = "") => (desc || "").replace(RE, "");
export const pack = (desc, level, orig) => `${strip(desc)}\n\n[hc:${level}:${enc(JSON.stringify(orig))}]`;
export function unpack(desc = "") {
  const m = RE.exec(desc || "");
  if (!m) return null;
  try { return { level: m[1], orig: JSON.parse(dec(m[2])) }; } catch { return null; }
}
// Was der Marker sichert. Wurde die Einheit verschoben, steht der geplante Tag mit drin.
export function origOf(ev) {
  const p = planOf(ev);
  return { name: p.name, description: strip(p.description || ""), moving_time: p.moving_time, icu_training_load: p.icu_training_load ?? null, ...(p.day ? { day: p.day } : {}), ...(p.was ? { was: p.was } : {}) };
}
// Felder für „zurück zum Plan“. Eine verschobene Einheit behält ihren Marker, sonst ginge der geplante Tag verloren.
// Eine im Tab „Kraft“ selbst gebaute Einheit auch: Ihr Plan ist Fabians Fassung, was vorher dastand, steckt in „was“.
export function planFields({ day, was, ...orig }, on) {
  const moved = day && day !== on; return moved || was ? { ...orig, description: pack(orig.description, "go", { ...orig, ...(moved ? { day } : {}), ...(was ? { was } : {}) }) } : orig;
}
// Die ursprünglich geplante Einheit, auch wenn gerade eine Variante im Kalender steht
export const planOf = (ev) => { const m = unpack(ev.description); return m ? { ...ev, ...m.orig } : ev; };
