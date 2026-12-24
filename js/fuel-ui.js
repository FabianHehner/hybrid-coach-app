// Eingabe der Verpflegung, für App und Dashboard gleich. Ein Kasten je Einheit: zugeklappt der Stand, aufgeklappt das Formular.
import { ENERGY } from "./fuel.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const during = (r) => (r.kind === "Gym" ? "im Training" : "unterwegs");

function summary(r) {
  const v = r.entry;
  if (!v) return r.garmin ? `Garmin meldet ${r.garmin} g unterwegs. Stimmt das?` : "";
  const rate = r.kind === "Rad" && v.during && r.min ? ` (${Math.round(v.during / r.min * 60)} g pro Stunde)` : "";
  return cap([v.before != null && `vorher ${v.before} g`, v.during != null && `${during(r)} ${v.during} g${rate}`, v.energy && `Energie am Ende ${v.energy}`].filter(Boolean).join(", ") || v.note);
}

// r = Zeile aus fuelRows, save(r, werte) speichert und gibt die neue Zeile zurück. label = Überschrift der Zeile
export function fuelBox(r, { save, label = "Kohlenhydrate" }) {
  const host = document.createElement("div"); host.className = "fuel";
  const id = `fu-${r.d}-${r.kind}`, $ = (q) => host.querySelector(q);
  const closed = () => {
    const text = summary(r), note = r.entry && text !== cap(r.entry.note || " ") ? r.entry.note : "";
    host.innerHTML = `<div class="fu-line"><div><b>${esc(label)}</b>${text ? `<span>${esc(text)}</span>` : ""}${note ? `<small>${esc(note)}</small>` : ""}</div>${save ? `<button type="button" class="fu-edit" aria-label="${esc(`${label}: ${r.entry ? "ändern" : "eintragen"}`)}">${r.entry ? "Ändern" : "Eintragen"}</button>` : ""}</div>`;
    if (save) $(".fu-edit").onclick = open;
  };
  const open = () => {
    const v = r.entry || {}, num = (k, t, x) => `<label for="${id}-${k}">${t}<span><input id="${id}-${k}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${x ?? ""}">g</span></label>`;
    let energy = v.energy || null;
    host.innerHTML = `<form><b>${esc(label)}</b><div class="fu-nums">${num("b", "Vorher", v.before)}${num("d", cap(during(r)), v.during ?? r.garmin)}</div>
      <label for="${id}-n">Was genau?<input id="${id}-n" type="text" maxlength="160" autocomplete="off" placeholder="z. B. Banane, 2 Flaschen" value="${esc(v.note || "")}"></label>
      <div class="fu-en" role="group" aria-label="Energie am Ende"><span>Energie am Ende</span>${ENERGY.map((e) => `<button type="button" data-e="${e}" aria-pressed="${energy === e}">${cap(e)}</button>`).join("")}</div>
      <p class="fu-err" role="alert" hidden></p><div class="fu-end"><button class="fu-save">Speichern</button><button type="button" class="fu-no">Abbrechen</button></div></form>`;
    host.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => { energy = energy === b.dataset.e ? null : b.dataset.e; host.querySelectorAll("[data-e]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.e === energy)); }));
    $(".fu-no").onclick = closed;
    $("form").onsubmit = async (ev) => {
      ev.preventDefault(); const err = $(".fu-err"), fail = (t) => { err.textContent = t; err.hidden = false; };
      const read = (k) => { const t = $(`#${id}-${k}`).value.trim(); return t === "" ? null : /^\d+$/.test(t) ? +t : NaN; }, val = { before: read("b"), during: read("d"), energy, note: $(`#${id}-n`).value };
      if (Number.isNaN(val.before) || Number.isNaN(val.during)) return fail("Bitte ganze Gramm eintragen.");
      const b = $(".fu-save"); b.disabled = true; b.textContent = "Speichere …";
      try { r = await save(r, val) || r; closed(); } catch (e) { b.disabled = false; b.textContent = "Speichern"; fail(`Nicht gespeichert: ${e.message}`); }
    };
    $(`#${id}-b`).focus({ preventScroll: true });
  };
  closed();
  return { host, busy: () => !!$("form"), update: (x) => { r = x; if (!$("form")) closed(); } };
}

// Liste der letzten Einheiten, zum Nachtragen und Vergleichen
export function fuelList(host, rows, save) {
  const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" });
  const head = () => { const done = rows.filter((r) => r.done || r.entry); return `${done.filter((r) => r.entry).length} von ${done.length} Einheiten der letzten 14 Tage eingetragen.`; };
  host.innerHTML = `<p class="fu-sum"></p>`; host.firstChild.textContent = head();
  rows.forEach((r, i) => { const one = save && (async (x, v) => { rows[i] = await save(x, v) || x; host.firstChild.textContent = head(); return rows[i]; }); host.append(fuelBox(r, { save: one, label: `${day(r.d)} · ${r.name.replace(/(\d)x(\d)/g, "$1×$2")}` }).host); });
}
