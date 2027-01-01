// Anmeldung wie in der App: Der intervals.icu-Key ist das Passwort. Er bleibt auf diesem Gerät und entschlüsselt auch die Bilder.
import { setKey, testKey } from "../js/api.js";
export function login(msg = "") {
  document.body.classList.add("locked");
  document.querySelector("main").innerHTML = `<form class="login glass card"><h1>Hybrid Coach</h1><p>Das Dashboard öffnet sich mit deinem API-Key aus intervals.icu, demselben wie in der App.</p><label for="key">API-Key</label><input id="key" type="password" autocomplete="current-password" required><button type="submit" class="lv-go">Öffnen</button><p class="lv-warn" role="alert">${msg}</p><p class="small">Du findest ihn in intervals.icu unter Einstellungen, Entwicklereinstellungen. Er wird nur in diesem Browser gespeichert.</p></form>`;
  const f = document.querySelector(".login"), out = f.querySelector("[role=alert]");
  f.onsubmit = async (e) => { e.preventDefault(); setKey(f.key.value); out.textContent = "Prüfe …"; try { await testKey(); location.reload(); } catch { setKey(""); out.textContent = "Dieser Key funktioniert nicht."; } };
  return new Promise(() => {});   // ab hier wartet die Seite auf den Key
}
