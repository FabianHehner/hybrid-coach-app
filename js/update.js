// Neue Version sofort zeigen: Der Service Worker (sw.js) prüft jede Datei beim Server, diese Datei lädt ein offenes Fenster neu.
// Nur direkt nach dem Öffnen oder Zurückkehren, nie mitten in der Bedienung und nie, solange etwas offen ist oder geschrieben wird.
import { writing } from "./api.js";

export function autoUpdate(worker, busy) {
  if (!("serviceWorker" in navigator) || location.protocol !== "https:" && location.hostname !== "localhost") return;
  const sw = navigator.serviceWorker; let had = !!sw.controller, stale = false, touched = false;
  const apply = () => { if (stale && !touched && !document.hidden && navigator.onLine && !writing() && !busy()) location.reload(); };
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => { touched = true; }, { passive: true, capture: true });
  sw.addEventListener("controllerchange", () => { stale = had; had = true; apply(); });      // beim allerersten Mal ist nichts veraltet
  sw.register(worker).then((reg) => document.addEventListener("visibilitychange", () => {
    if (document.hidden) return; touched = false; apply(); reg.update().catch(() => {});
  })).catch(() => {});
}
