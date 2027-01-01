// Bedienfeld „Stark runter … Stark hoch“ für eine Einheit. Dashboard und App nutzen dasselbe, das Aussehen kommt aus dem CSS der Seite.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
import { openCustom, customizable } from "../js/customize-ui.js";
const SIGN = { "-2": "−−", "-1": "−", 0: "Plan", 1: "+", 2: "++" };

// Vorausgewählt ist, was im Kalender steht. Gibt es eine Empfehlung aus dem Check-in und noch keine Wahl, dann diese.
export const startLevel = (L) => (L.cur === "go" && L.rec && L.list.find((x) => x.key === L.rec.key)) || L.list.find((x) => x.key === L.cur) || L.list.find((x) => x.n === 0);

// custom = { key, day, indoor, ftp }: Rad-Einheiten bekommen daneben „Customize“ (customize-ui.js), es startet mit der gerade gewählten Stufe.
// L = levels(...). onPick(stufe) zeichnet die Einheit neu, onCommit(stufe) schreibt sie und gibt ein Promise zurück (fehlt es, gibt es keinen Knopf).
export function levelBar(host, L, { onPick, onCommit, note = "", custom = null }) {
  let sel = startLevel(L), busy = false, err = "";
  const plan = L.list.find((x) => x.n === 0);
  const draw = () => {
    const cur = sel.key === L.cur || (L.cur === "go" && sel.n === 0), d = sel.load - plan.load;
    const own = custom && customizable(L, sel); host.innerHTML = `<div class="lv-line"><div class="lv-row" role="radiogroup" aria-label="Intensität der Einheit">${[-2, -1, 0, 1, 2].map((n) => { const x = L.list.find((q) => q.n === n); return `<button type="button" role="radio" data-n="${n}" aria-checked="${x === sel}" ${x && !busy ? "" : "disabled"} aria-label="${x ? esc(`${x.label}: ${x.text}`) : "nicht möglich"}" class="${x && x.key === L.cur ? "cur" : ""}${x && x.key === L.rec?.key ? " rec" : ""}">${SIGN[n]}</button>`; }).join("")}</div>${own ? `<button type="button" class="lv-cu${sel.key === "own" ? " on" : ""}" ${busy ? "disabled" : ""}>Customize</button>` : ""}</div>
      ${L.rec ? `<p class="lv-rec"><b>Empfohlen: ${esc(L.rec.key === "rest" ? "Pause" : L.list.find((x) => x.key === L.rec.key)?.label || "Leichter")}.</b> ${esc(L.rec.why)}</p>` : ""}
      <p class="lv-say"><b>${esc(sel.n === 0 ? "Plan" : sel.label)}</b> ${esc(sel.n === 0 ? `${sel.min} min, Load ${sel.load}` : `${sel.text}${/\d (min|h)\b/.test(sel.text) ? "" : `, ${sel.min} min`}, Load ${sel.load}${d ? ` (${d > 0 ? "+" : "−"}${Math.abs(d)})` : ""}`)}</p>
      ${sel.warn ? `<p class="lv-warn">${esc(sel.warn)}</p>` : ""}
      ${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}
      ${cur ? (L.cur !== "go" ? `<p class="lv-note">Steht so im Kalender.</p>` : "") : onCommit ? `<button type="button" class="lv-go" ${busy ? "disabled" : ""}>${busy ? "Schreibe in den Kalender …" : sel.n === 0 ? "Zurück zum Plan" : "In den Kalender übernehmen"}</button>` : note ? `<p class="lv-note">${note}</p>` : ""}`;
    host.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { sel = L.list.find((x) => x.n === +b.dataset.n); err = ""; draw(); onPick?.(sel); host.querySelector(`[data-n="${sel.n}"]`)?.focus({ preventScroll: true }); }));
    const cu = host.querySelector(".lv-cu"); if (cu) cu.onclick = () => openCustom({ ...custom, L, sel, onCommit, note });
    const go = host.querySelector(".lv-go"); if (go) go.onclick = async () => { busy = true; err = ""; draw(); try { await onCommit(sel); L.cur = sel.key; } catch (e) { err = `Nicht gespeichert: ${e.message}`; } busy = false; draw(); };
  };
  draw();
  return { get sel() { return sel; } };
}
