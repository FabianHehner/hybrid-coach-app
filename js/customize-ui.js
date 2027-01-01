// „Customize“: eine Rad-Einheit frei umbauen. Fenster über der Seite (Handy: ganzer Bildschirm), für Dashboard und App gleich.
// Gerechnet wird in workout.js. Geschrieben wird erst beim Klick auf „In den Kalender übernehmen“, als Stufe „own“ (commit.js),
// deshalb bleiben der Plan und die Stufen −− bis ++ immer erreichbar. Aussehen: season.css (.cu-…).
import { OWN, OWN_LABEL, read, print, clone, bars, seconds, load, work, gist, find, setSec, setWatt, addWatt, nextSec, setReps, setSets, copyOf, remove, addSet, fit, canFit, rename, editHints, wattText, durText } from "./workout.js";
import { classify } from "./rules.js";
import { profile, zone, hideTip } from "../pc/charts.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const x = (t) => esc(t).replace(/(\d)x(\d)/g, "$1×$2"), sign = (n, u = "") => `${n > 0 ? "+" : "−"}${Math.abs(n)}${u}`;
const long = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const ICON = { copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg>', del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' };
// „12“, „12 min“, „2:30“, „90 s“ → Sekunden. Eine nackte Zahl zählt in der Einheit, die gerade dasteht.
function parseDur(t, was) {
  const s = t.trim().toLowerCase().replace(",", "."), c = /^(\d+):(\d{1,2})\s*(h|std)?/.exec(s), n = parseFloat(s);
  if (c) return c[3] ? +c[1] * 3600 + +c[2] * 60 : +c[1] * 60 + +c[2]; if (!Number.isFinite(n) || n <= 0) return null;
  return /h|std/.test(s) ? n * 3600 : /m/.test(s) ? n * 60 : /s/.test(s) ? n : was < 60 ? n : n * 60;
}
const drafts = new Map();                                       // Angefangenes bleibt, bis man es verwirft oder die Seite neu lädt

// cfg: { key, day, name (Plan), kind?, indoor, ftp, plan: {name, description, load}, from: {name, description, load}, warn, onCommit?(lv) → Promise, note }
export function customize(cfg) {
  const { ftp } = cfg, kind = classify({ name: cfg.plan.name, type: "Ride" }), plan = read(cfg.plan.description, ftp), planText = print(plan), planLoad = load(plan) || 1, id = `${cfg.key}|${ftp}|${cfg.from.description}`;
  const d = drafts.get(id) || { base: read(cfg.from.description, ftp) }; d.now ||= clone(d.base);
  const { base } = d, start = print(base); let busy = false, err = "";
  const dlg = document.createElement("dialog"); dlg.className = "cu-dlg"; dlg.setAttribute("aria-labelledby", "cu-title"); document.body.append(dlg);
  const dirty = () => print(d.now) !== start, back = document.activeElement;

  // ---- Bausteine
  const stepper = (k, label, value, { w = "", dis = "" } = {}) => `<span class="cu-st ${w}" role="group" aria-label="${esc(label)}"><button type="button" data-k="${k}|-" aria-label="${esc(label)} weniger" ${dis}>−</button>${value}<button type="button" data-k="${k}|+" aria-label="${esc(label)} mehr" ${dis}>+</button></span>`;
  const inp = (k, v, label, unit = "", mode = "numeric") => `<label><input type="text" inputmode="${mode}" data-k="${k}|=" value="${esc(v)}" aria-label="${esc(label)}">${unit ? `<i>${unit}</i>` : ""}</label>`;
  const mid = (s) => (s.a + s.b) / 2 / ftp * 100;
  function label(s, where) {
    if (s.raw) return "Schritt"; const p = mid(s); if (s.ramp) return s.b >= s.a ? "Hochfahren" : "Ausfahren";
    return p >= 135 ? "Sprint" : p >= 76 ? (s.sec >= 300 ? "Block" : "Intervall") : where === "set" ? "Pause" : where === "last" ? "Ausfahren" : p < 56 ? "Ganz locker" : "Locker";
  }
  function row(s, name, { only = false } = {}) {
    const p = s.raw ? null : [s.a, s.b].map((w) => Math.round(w / ftp * 100)), two = !s.raw && (s.ramp || s.a !== s.b);
    return `<li class="cu-step" style="--k:${s.raw ? "var(--z0)" : zone(mid(s))}"><b class="cu-n">${name}</b>
      ${stepper(`sec|${s.id}`, `Dauer ${name}`, inp(`sec|${s.id}`, durText(s.sec), `Dauer ${name}`, "", "text"))}
      ${s.raw ? `<span class="cu-raw">${esc(s.raw)}</span>` : stepper(`watt|${s.id}`, `Watt ${name}`, two ? `${inp(`a|${s.id}`, s.a, `${name} von Watt`)}<u>${s.ramp ? "→" : "–"}</u>${inp(`b|${s.id}`, s.b, `${name} bis Watt`, "W")}` : inp(`w|${s.id}`, s.a, `Watt ${name}`, "W"), { w: two ? "two" : "" })}
      <span class="cu-p">${p ? `${p[0]}${p[1] !== p[0] ? `–${p[1]}` : ""} %${s.tail ? ` ${esc(s.tail.trim())}` : ""}` : ""}</span>
      ${tools(s, name, only)}</li>`;
  }
  const tools = (s, name, only) => `<span class="cu-x"><button type="button" data-k="copy|${s.id}" aria-label="${esc(name)} verdoppeln" title="Verdoppeln">${ICON.copy}</button><button type="button" data-k="del|${s.id}" aria-label="${esc(name)} entfernen" title="Entfernen" ${only ? "disabled" : ""}>${ICON.del}</button></span>`;
  function seg(g, i, w) {
    const last = i === w.segs.length - 1; if (!g.steps) return row(g, label(g, last ? "last" : ""), { only: w.segs.length < 2 });
    const f = g.steps[0], short = g.sets > 1 || f.sec <= 120, first = i < w.segs.length - 1 && g !== work(w).main && !g.steps.some((s) => mid(s) >= 106) && i < w.segs.indexOf(work(w).main), title = first ? "Warm-up" : g.steps.some((s) => mid(s) >= 135) ? "Sprints" : "Intervalle";
    return `<li class="cu-set"><div class="cu-sh"><b class="cu-n">${title}</b>${short ? `<span class="cu-c">${stepper(`sets|${g.id}`, "Sätze", inp(`sets|${g.id}`, g.sets, "Sätze"))}<em>${g.sets === 1 ? "Satz" : "Sätze"}</em></span>` : ""}<span class="cu-c">${stepper(`reps|${g.id}`, "Wiederholungen", inp(`reps|${g.id}`, g.reps, "Wiederholungen"))}<em>${short && g.sets > 1 ? "pro Satz" : "mal"}</em></span>${tools(g, title, w.segs.length < 2)}</div>
      <ul>${g.steps.map((s) => row(s, label(s, "set"), { only: g.steps.length < 2 })).join("")}${g.pause && g.sets > 1 ? row(g.pause, "Satzpause", { only: true }).replace(/<span class="cu-x">.*?<\/span>/s, "<span></span>") : ""}</ul></li>`;
  }

  function draw() {
    const w = d.now, k = work(w), sec = seconds(w), min = Math.round(sec / 60), ld = Math.round(load(w) / planLoad * cfg.plan.load), min0 = Math.round(seconds(plan) / 60), ld0 = Math.round(cfg.plan.load), name = rename(cfg.from.name, base, w), text = print(w), isPlan = text === planText, changed = dirty(), top = dlg.querySelector(".cu-body")?.scrollTop || 0, focus = document.activeElement?.dataset?.k;
    const hints = isPlan ? [] : editHints(kind, plan, w, { warn: cfg.warn, indoor: cfg.indoor, more: ld > ld0 * 1.03 }), fixed = w.segs.some((g) => [...(g.steps || [g]), ...(g.pause ? [g.pause] : [])].some((s) => /\dw$/.test(s.was?.src || "") ? false : !s.raw && !s.ramp && (!s.was || s.a !== s.was.a || s.b !== s.was.b)));
    const delta = (n, u = "") => (n ? ` <small>${sign(n, u)}</small>` : ""), off = busy ? "disabled" : "", noFit = sec === seconds(plan) || !canFit(w, seconds(plan));
    dlg.innerHTML = `<header class="cu-top"><div><h2 id="cu-title">${x(name.replace(/^Q\d · /, ""))}</h2><p>${long(cfg.day)}</p></div><button type="button" class="cu-close" data-close aria-label="Schließen">${ICON.del}</button></header>
      <div class="cu-body"><div class="chart" id="cu-chart"></div>
      <dl class="cu-sum"><div><dt>Dauer</dt><dd>${min >= 120 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h` : `${min} min`}${delta(min - min0, " min")}</dd></div><div><dt>Load</dt><dd>${ld}${delta(ld - ld0)}</dd></div>${k.main ? `<div><dt>Intervalle</dt><dd>${durText(Math.round(k.sec / 60) * 60 || k.sec)}${delta(Math.round((k.sec - work(plan).sec) / 60), " min")}</dd></div>` : ""}</dl>
      ${k.main ? `<div class="cu-all"><b>Alle Intervalle</b><span>${[-10, -5].map((n) => `<button type="button" data-k="all|${n}" ${off}>${sign(n)}</button>`).join("")}<strong>${wattText(k.steps)} W</strong>${[5, 10].map((n) => `<button type="button" data-k="all|${n}" ${off}>${sign(n)}</button>`).join("")}</span></div>` : ""}
      ${hints.map((t) => `<p class="lv-warn">${esc(t)}</p>`).join("")}
      <ul class="cu-list">${w.segs.map((g, i) => seg(g, i, w)).join("")}</ul>
      <div class="cu-more"><button type="button" data-k="add" ${off}>+ Intervalle einbauen</button>${sec === seconds(plan) || noFit ? "" : `<button type="button" data-k="fit" ${off}>Auf ${min0} min ${sec < seconds(plan) ? "auffüllen" : "kürzen"}</button>`}</div>
      ${fixed ? '<p class="lv-note">Watt, die du änderst, stehen fest im Kalender. Steigt dein FTP, wachsen sie nicht mit.</p>' : ""}</div>
      <footer class="cu-end">${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}${cfg.onCommit ? `<button type="button" class="cu-go" data-go ${off} ${changed ? "" : 'aria-disabled="true"'}>${busy ? "Schreibe in den Kalender …" : changed && isPlan ? "Zurück zum Plan" : "In den Kalender übernehmen"}</button>` : `<p class="lv-note">${esc(cfg.note || "")}</p>`}${changed ? `<button type="button" class="cu-sub" data-reset ${off}>Änderungen verwerfen</button>` : `<span class="lv-note">Noch nichts geändert</span>`}</footer>`;
    profile(dlg.querySelector("#cu-chart"), bars(w), `Aufbau ${name}`); dlg.querySelector(".cu-body").scrollTop = top;
    if (focus) dlg.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
    changed ? drafts.set(id, d) : drafts.delete(id);
  }

  function act(k, el) {
    const w = d.now, [op, sid, dir] = k.split("|"), g = w.segs.find((q) => q.id === sid), s = find(w, sid), by = dir === "-" ? -1 : 1, typed = dir === "=", v = el?.value, num = parseFloat(String(v).replace(",", "."));
    if (op === "all") work(w).steps.forEach((q) => addWatt(q, +sid, ftp));
    else if (op === "add") { const n = addSet(w); draw(); dlg.querySelector(`[data-k="reps|${n}|="]`)?.closest(".cu-set").scrollIntoView({ block: "center" }); return; }
    else if (op === "fit") fit(w, seconds(plan));
    else if (op === "copy") copyOf(w, sid); else if (op === "del") remove(w, sid);
    else if (op === "sec") { const n = typed ? parseDur(v, s.sec) : nextSec(s.sec, by); if (n) setSec(s, n); }
    else if (op === "watt") addWatt(s, by * 5, ftp);
    else if (op === "w") { if (num > 0) setWatt(s, num, num, ftp); } else if (op === "a") { if (num > 0) setWatt(s, num, s.b, ftp); } else if (op === "b") { if (num > 0) setWatt(s, s.a, num, ftp); }
    else if (op === "reps") { if (!typed || num >= 1) setReps(g, typed ? num : g.reps + by); } else if (op === "sets") { if (!typed || num >= 1) setSets(w, g, typed ? num : g.sets + by); }
    err = ""; if (down && typed) late = true; else draw();
  }
  // Wer ein Feld ausfüllt und direkt auf einen Knopf klickt: erst nach dem Klick neu zeichnen, sonst verschwindet der Knopf unter dem Finger
  let down = false, late = false; const up = () => setTimeout(() => { down = false; if (late && dlg.open) { late = false; draw(); } });
  dlg.addEventListener("pointerdown", () => { down = true; }); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  dlg.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (e.target === dlg && !dirty()) return dlg.close(); if (!b || busy) return;       // Klick daneben schließt nur, solange nichts geändert ist
    if (b.dataset.close != null) return dlg.close(); if (b.dataset.reset != null) { d.now = clone(base); err = ""; return draw(); } if (b.dataset.go != null) return dirty() && save();
    if (b.dataset.k) act(b.dataset.k);
  });
  dlg.addEventListener("change", (e) => { if (e.target.dataset.k && !busy) act(e.target.dataset.k, e.target); });
  dlg.addEventListener("focusin", (e) => { if (e.target.matches("input")) e.target.select(); });
  dlg.addEventListener("keydown", (e) => { if (!e.target.matches("input")) return; if (e.key === "Enter") { e.preventDefault(); act(e.target.dataset.k, e.target); }
    // Pfeil hoch und runter im Feld = Plus und Minus
    if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const b = e.target.closest(".cu-st").querySelector(`button:${e.key === "ArrowUp" ? "last" : "first"}-of-type`), k = e.target.dataset.k; act(b.dataset.k); dlg.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus(); } });
  dlg.addEventListener("cancel", (e) => { if (busy) e.preventDefault(); });
  dlg.addEventListener("close", () => { removeEventListener("pointerup", up); removeEventListener("pointercancel", up); hideTip(); dlg.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); });

  async function save() {
    busy = true; err = ""; draw();
    const w = d.now, isPlan = print(w) === planText;
    const lv = isPlan ? { key: "go", label: "Plan", text: "Wie geplant", name: cfg.plan.name, min: Math.round(seconds(w) / 60), load: cfg.plan.load, description: cfg.plan.description }
      : { key: OWN, label: OWN_LABEL, text: `${gist(w)}, geplant ${gist(plan)}`, name: rename(cfg.from.name, base, w), min: Math.round(seconds(w) / 60), load: Math.round(load(w) / planLoad * cfg.plan.load), description: print(w) };
    try { await cfg.onCommit(lv); drafts.delete(id); busy = false; dlg.close(); } catch (e) { busy = false; err = `Nicht gespeichert: ${e.message}`; draw(); }
  }
  draw(); dlg.showModal(); dlg.querySelector("[data-close]").focus({ preventScroll: true });
  return dlg;
}

// Knopf neben den Stufen (levels-ui.js): baut die Angaben aus der Ansicht einer Einheit. e braucht nur Tag und Kennung.
export const customizable = (L, sel) => !L.gym && !!sel?.steps?.length && !!sel.description && !!L.list.find((q) => q.n === 0)?.description;
export function openCustom({ key, day, indoor, ftp, L, sel, onCommit, note }) {
  const plan = L.list.find((q) => q.n === 0), warn = L.list.find((q) => q.n > 0 && q.warn)?.warn || "";
  return customize({ key, day, indoor, ftp, plan, from: sel, warn, onCommit, note });
}
