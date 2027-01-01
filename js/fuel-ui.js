// Eingabe der Verpflegung, für App und Dashboard gleich. Ein Kasten je Einheit: zugeklappt der Stand, aufgeklappt das Formular.
// Auf der Seite steht nur eine Zeile, Formular und 14-Tage-Liste öffnen sich im Fenster (fuelSheet).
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
// done = gleich das Formular zeigen und nach Speichern oder Abbrechen done() rufen statt zuzuklappen
export function fuelBox(r, { save, label = "Kohlenhydrate", done }) {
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
    $(".fu-no").onclick = done || closed;
    $("form").onsubmit = async (ev) => {
      ev.preventDefault(); const err = $(".fu-err"), fail = (t) => { err.textContent = t; err.hidden = false; };
      const read = (k) => { const t = $(`#${id}-${k}`).value.trim(); return t === "" ? null : /^\d+$/.test(t) ? +t : NaN; }, val = { before: read("b"), during: read("d"), energy, note: $(`#${id}-n`).value };
      if (Number.isNaN(val.before) || Number.isNaN(val.during)) return fail("Bitte ganze Gramm eintragen.");
      const b = $(".fu-save"); b.disabled = true; b.textContent = "Speichere …";
      try { r = await save(r, val) || r; (done || closed)(); } catch (e) { b.disabled = false; b.textContent = "Speichern"; fail(`Nicht gespeichert: ${e.message}`); }
    };
    $(`#${id}-b`).focus({ preventScroll: true });
  };
  (done ? open : closed)();
  return { host, busy: () => !!$("form"), update: (x) => { r = x; if (!$("form")) closed(); } };
}

const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" });
const title = (r) => `${day(r.d)} · ${r.name.replace(/(\d)x(\d)/g, "$1×$2")}`;
const START = "2026-12-23";                                     // Ab hier wird erfasst, ältere Einheiten zählen nicht als offen
const missing = (rows) => rows.filter((r) => r.done && !r.entry && r.d >= START).length;

// Fenster über der Seite (Handy: von unten). one = nur diese Einheit, sonst die Liste der letzten 14 Tage zum Nachtragen
export function fuelSheet(rows, save, one) {
  const dlg = document.createElement("dialog"); dlg.className = "fu-dlg"; dlg.setAttribute("aria-labelledby", "fu-title");
  dlg.innerHTML = `<div class="fu-top"><h2 id="fu-title">Verpflegung</h2><button type="button" class="fu-x" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="fu-body"></div>`;
  const body = dlg.querySelector(".fu-body"), typed = () => [...dlg.querySelectorAll("input")].some((x) => x.value !== x.defaultValue);
  document.body.append(dlg);
  dlg.querySelector(".fu-x").onclick = () => dlg.close();
  dlg.onclick = (e) => { if (e.target === dlg && !typed()) dlg.close(); };                 // Klick daneben schließt, aber nie über Eingetipptes hinweg
  dlg.onclose = () => dlg.remove();
  dlg.showModal();
  if (one) return body.append(fuelBox(one, { save, label: title(one), done: () => dlg.close() }).host), dlg.querySelector("input").focus();
  const list = [...rows], sum = document.createElement("p"); sum.className = "fu-sum"; body.append(sum);
  const head = () => { const n = missing(list); sum.textContent = n ? `Letzte 14 Tage, ${n} ${n === 1 ? "Einheit" : "Einheiten"} noch offen.` : "Letzte 14 Tage, alles eingetragen."; };
  list.forEach((r, i) => { const store = save && (async (x, v) => { list[i] = await save(x, v) || x; head(); return list[i]; }); body.append(fuelBox(r, { save: store, label: title(r) }).host); });
  head();
}

// Eine Zeile in der Karte der Einheit. Leer, wenn es nichts zu zeigen und nichts einzutragen gibt
export function fuelLine(host, r, open) {
  const text = r && summary(r); host.replaceChildren(); host.hidden = !r || (!text && !open); if (host.hidden) return;
  host.innerHTML = `<span><b>Verpflegung</b>${text ? esc(text) : "Noch nichts eingetragen"}</span>${open ? `<button type="button" aria-label="Verpflegung ${r.entry ? "ändern" : "eintragen"}: ${esc(title(r))}">${r.entry ? "Ändern" : "Eintragen"}</button>` : ""}`;
  if (open) host.querySelector("button").onclick = () => open(r);
}

// Beschriftung des Knopfs, der die Liste öffnet
export const fuelLabel = (rows) => { const n = missing(rows); return n ? `Verpflegung nachtragen (${n} offen)` : "Verpflegung der letzten 14 Tage"; };
