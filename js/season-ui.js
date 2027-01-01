// Der ganze Plan bis zum Rennen: Blöcke → Wochen → Tage, alles einklappbar, je Einheit ein „Anpassen“.
// Dashboard und App nutzen dieselbe Ansicht (season.css), nur das Schreiben kommt von der jeweiligen Seite.
// Verschieben: Karte ziehen (Handy: am Griff), Pfeiltasten auf dem Griff oder Tag im Panel. Alles wird erst vorgemerkt
// (moves) und mit einem Klick in der Leiste unten gesammelt in den Kalender geschrieben.
import { GOAL } from "./config.js";
import { seasonBlocks, moveHints, dayOf, shift, diff, monday, isGym } from "./season.js";
import { levelView, hm } from "./levels.js";
import { planSteps, wattsOf } from "./review.js";
import { hardTone } from "./rules.js";
import { strip, planOf } from "./marker.js";
import { guideHtml } from "./guide.js";
import { levelBar } from "../pc/levels-ui.js";
import { profile, zone, showTip, hideTip } from "../pc/charts.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const D = (d, o) => new Date(d + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "UTC", ...o });
const dm = (d) => D(d, { day: "numeric", month: "short" }), long = (d) => D(d, { weekday: "long", day: "numeric", month: "long" }), wd = (d) => D(d, { weekday: "short" }).replace(".", "");
const span = (a, b) => (a.slice(5, 7) === b.slice(5, 7) ? `${+a.slice(8)}.–${dm(b)}` : `${dm(a)} – ${dm(b)}`);
const x = (t) => esc(t).replace(/(\d)x(\d)/g, "$1×$2");
const TONE = { over: "--over", thr: "--thr", "": "--base" }, colorOf = (e) => `var(${e.kind === "race" ? "--a" : isGym(e) ? "--gym" : TONE[hardTone(planOf(e))]})`;
const GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.500" cy="3.500" r="1.400"/><circle cx="10.500" cy="3.500" r="1.400"/><circle cx="5.500" cy="8" r="1.400"/><circle cx="10.500" cy="8" r="1.400"/><circle cx="5.500" cy="12.500" r="1.400"/><circle cx="10.500" cy="12.500" r="1.400"/></svg>';
const PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/></svg>';

// „Q1 · VO2 30/30 3x10“ → [„VO2 30/30 3×10“, Rest]
function title(e) { const p = e.name.replace(/ \(optional\)/i, "").split(" · "), q = /^(Q\d|Rennen)$/.test(p[0]); return [(q ? p[1] : p[0]).replace(/^Gruppe oder /, ""), p.slice(q ? 2 : 1).join(", ")]; }
// Eine Einheit in zwei Stücken, mehr nicht: Schwerpunkt und grober Inhalt („VO2max“, „30/30, 3×10“)
function gist(e) {
  const n = e.name.replace(/ \(optional\)/i, ""), min = Math.round((e.moving_time || 0) / 60), len = min >= 90 ? `${hm(min)} h` : `${min} min`, set = /(\d+)x(\d+)/.exec(n), xs = set && `${set[1]}×${set[2]}`, light = /deload|leicht|locker/i.test(n);
  const by = {
    vo2: () => ["VO2max", /(\d+\/\d+)/.test(n) ? `${/(\d+\/\d+)/.exec(n)[1]}, ${xs}` : /Kurven/.test(n) ? `Kurven-Antritte, ${xs}` : `${xs} min`],
    threshold: () => ["Schwelle", `${xs} min${/Over-Unders/.test(n) ? " Over-Unders" : /Anstiege/.test(n) ? " am Anstieg" : ""}`],
    long: () => ["Lange Fahrt", set ? `${xs} min ${/SST/.test(n) ? "Sweet Spot" : /Anstiege/.test(n) ? "am Anstieg" : /simulation/i.test(n) ? "wie im Rennen" : "Renntempo"}` : len],
    sst: () => ["Sweet Spot", set ? `${xs} min` : len],
    gymA: () => ["Kraft", /upper/i.test(n) ? "Oberkörper, leicht" : light ? "Beine und Oberkörper, leicht" : "Beine und Oberkörper"],
    gymB: () => ["Kraft", `${/upper/i.test(n) ? "Oberkörper" : "Beine und Oberkörper"}${light ? ", leicht" : ""}`],
    test: () => ["FTP-Test", "20 min voll"], opener: () => ["Opener", `${len}, kurz antreten`], race: () => ["Rennen", GOAL.race.name], fatmax: () => ["Grundlage", `${len} zügig`],
  };
  if (by[e.kind] && (set || !/^(vo2|threshold)$/.test(e.kind))) return by[e.kind]();
  const kick = /(\d+)x(\d+) ?s\b/.exec(n); return ["Grundlage", `${len}${kick ? ` + ${kick[1]}×${kick[2]} s Sprints` : ""}`];
}
// Watt der Arbeitsblöcke, bei lockeren Fahrten der längste Abschnitt
function watts(steps, ftp) {
  const calm = steps.filter((s) => !s.ramp && s.sec >= 20), top = calm.filter((s) => s.lo >= 76 && s.sec >= 120), hard = top.length ? top : calm.filter((s) => s.lo >= 105);
  const pick = hard.length > 1 || top.length ? hard : [...calm].sort((a, b) => b.sec - a.sec), s = pick[0]; if (!s) return "";
  const best = top.length ? top[0] : hard.length > 6 ? hard[hard.length - 1] : s; const [a, b] = wattsOf(best, ftp); return `${Math.round((a + b) / 2)} W`;
}
function spark(steps) {
  const T = steps.reduce((t, s) => t + s.sec, 0); let t = 0, last = null; if (!T) return "";
  const out = []; for (const s of steps) { const m = (s.lo + s.hi) / 2, h = Math.min(100, Math.max(12, m / 1.35)), w = s.sec / T * 200; if (last && last.c === zone(m) && last.h === h) last.w += w; else out.push(last = { x: t, w, h, c: zone(m) }); t += w; }
  return `<svg class="sp-spark" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">${out.map((b) => `<rect x="${b.x.toFixed(1)}" y="${(100 - b.h).toFixed(0)}" width="${Math.max(.8, b.w - .6).toFixed(1)}" height="${b.h.toFixed(0)}" fill="${b.c}"/>`).join("")}</svg>`;
}

// cfg: { items, today, ftp, change?(op, item, arg) → Promise<items>, note? }. Ohne change nur ansehen und durchspielen.
export function seasonView(host, cfg) {
  let items = cfg.items, sel = null, busy = false, err = ""; const { today, ftp } = cfg, open = new Set();
  // Diese und nächste Woche sind offen, auch wenn die nächste schon zum nächsten Block gehört
  seasonBlocks(items, today).forEach((b, i) => { const ws = b.weeks.filter((w) => w.now || w.m === shift(monday(today), 7)); if (b.now || !i || ws.length) open.add(`b${b.n}`); ws.forEach((w) => open.add(w.m)); });

  // ---- Vorgemerkte Tage: Kennung → neuer Tag. Überlebt ein Neuladen der Seite, aber nicht das Schließen.
  const KEEP = "hc.moves", ext = (e) => String(e.external_id || e.id).replace(/-off$/, ""), last = GOAL.race.date;
  const moves = new Map(), movable = (e) => !!e && !e.off && !e.done && e.kind !== "race"; let swap = null, say = "";
  if (cfg.change) try { for (const [k, d] of JSON.parse(sessionStorage.getItem(KEEP) || "[]")) moves.set(k, d); } catch {}
  const keep = () => { if (cfg.change) try { moves.size ? sessionStorage.setItem(KEEP, JSON.stringify([...moves])) : sessionStorage.removeItem(KEEP); } catch {} };
  const raw = (k) => items.find((e) => ext(e) === k);
  function tidy() { for (const [k, d] of moves) { const e = raw(k); if (!movable(e) || d < today || dayOf(e) === d) moves.delete(k); } keep(); }
  // Der Plan, wie er nach dem Übernehmen aussieht
  const shown = () => items.map((e) => { const d = moves.get(ext(e)); return d ? { ...e, start_date_local: `${d}T00:00:00`, home: dayOf(e), missed: false } : e; }).sort((a, b) => a.start_date_local.localeCompare(b.start_date_local) || (isGym(a) ? 0 : 1) - (isGym(b) ? 0 : 1));
  function stage(k, day) {
    const e = raw(k), was = moves.get(k) || dayOf(e); if (busy || !movable(e) || day < today || day > last || day === was) return false;
    day === dayOf(e) ? moves.delete(k) : moves.set(k, day); err = ""; keep();
    // Liegt dort schon eine Einheit derselben Art, lässt sie sich mit einem Klick auf den frei gewordenen Tag legen
    const o = was >= today && shown().find((q) => dayOf(q) === day && ext(q) !== k && isGym(q) === isGym(e) && movable(q)); swap = o ? { k: ext(o), to: was } : null;
    say = `${title(e)[0]} liegt jetzt auf ${long(day)}, noch nicht im Kalender.`; const m = monday(day), b = seasonBlocks(shown(), today).find((q) => q.weeks.some((w) => w.m === m)); if (b) { open.add(`b${b.n}`); open.add(m); }
    draw(); return true;
  }

  const card = (e) => {
    const [t, s] = title(e), steps = isGym(e) || e.off ? [] : planSteps(strip(e.description || ""), ftp), min = Math.round((e.moving_time || 0) / 60);
    const tag = e.off ? "gestrichen" : e.done ? "erledigt" : e.missed ? "verpasst" : e.flex === 2 ? "optional" : e.flex === 1 ? "kann weichen" : "";
    const lv = levelOf(e), state = [e.home ? `vorher ${wd(e.home)}, noch nicht gespeichert` : e.from && `verschoben von ${wd(e.from)}`, e.changed && lv === "own" ? "deine Fassung" : e.changed && lv !== "go" && "angepasst"].filter(Boolean).join(", "), can = !e.done && !e.missed && e.kind !== "race", mv = movable(e) && !busy;
    return `<article class="sp-card${e.preview ? " pre" : ""}${e.off ? " off" : ""}${e.done ? " done" : ""}${e.missed ? " miss" : ""}${e.kind === "race" ? " race" : ""}${sel === e.id ? " sel" : ""}${mv ? " mv" : ""}${e.home ? " staged" : ""}" style="--k:${colorOf(e)}"${mv ? ` data-card="${esc(ext(e))}"` : ""}>
      ${mv ? `<button type="button" class="sp-grip" data-grip="${esc(ext(e))}" aria-label="${esc(`${e.name}, ${long(dayOf(e))}. Mit den Pfeiltasten auf einen anderen Tag legen`)}" title="Ziehen oder Pfeiltasten">${GRIP}</button>` : ""}
      ${tag ? `<span class="sp-tag${e.flex === 2 && !e.done && !e.missed && !e.off ? " sp-opt" : ""}">${tag}</span>` : ""}
      <h4>${x(t)}</h4>${s ? `<p class="sp-sub">${x(s)}</p>` : ""}${spark(steps)}
      <p class="sp-num">${e.done?.sec ? `${Math.round(e.done.sec / 60)} min` : min >= 120 ? `${hm(min)} h` : `${min} min`}${steps.length && !e.done ? `<span>${watts(steps, ftp)}</span>` : ""}${e.done?.load ? `<span>Load ${e.done.load}</span>` : ""}</p>
      ${state ? `<p class="sp-state">${state}</p>` : ""}
      ${can && !e.off && isGym(e) && cfg.gym ? `<a class="sp-gym" href="${cfg.gym}">Übungen planen</a>` : ""}
      ${can ? `<button type="button" class="sp-mod" data-mod="${esc(e.id)}" aria-expanded="${sel === e.id}" aria-label="${esc(`${e.name} am ${long(dayOf(e))} anpassen`)}">${PEN}${e.off ? "Zurückholen" : "Anpassen"}</button>` : ""}</article>`;
  };
  const levelOf = (e) => /\[hc:(\w+):/.exec(e.description || "")?.[1] || "";
  const strip7 = (w) => `<span class="sp-strip" aria-hidden="true">${[...Array(7)].map((_, i) => { const xs = w.items.filter((e) => dayOf(e) === shift(w.m, i) && !e.off); return `<i>${xs.map((e) => `<u class="${e.flex === 2 ? "sp-opt" : ""}${e.done ? " done" : e.missed ? " miss" : ""}" style="--k:${colorOf(e)};height:${Math.max(5, Math.min(24, (e.moving_time || 0) / 60 / 180 * 24 + 4)).toFixed(0)}px"></u>`).join("")}</i>`; }).join("")}</span>`;
  const week = (w) => { const on = open.has(w.m), end = shift(w.m, 6);
    return `<div class="sp-week${w.now ? " now" : ""}${w.past ? " past" : ""}"><button type="button" class="sp-wh" data-open="${w.m}" aria-expanded="${on}"><span class="sp-wn"><b>${span(w.m, end)}</b><small>${w.now ? "Diese Woche" : `Woche ${w.n}${w.past ? ", gemacht" : ""}`}${w.tag ? `, ${w.tag}` : ""}</small></span>${strip7(w)}<span class="sp-ws"><b>${hm(Math.round(w.sec / 60))} h</b><small>${w.hard} hart, ${w.gym}x Gym, Load ${w.load}</small></span></button>
      ${on ? `<div class="sp-days">${[...Array(7)].map((_, i) => { const d = shift(w.m, i), xs = w.items.filter((e) => dayOf(e) === d); return `<div class="sp-day${d === today ? " today" : ""}${xs.length ? "" : " free"}" data-day-cell="${d}"><div class="sp-d">${wd(d)} <b>${+d.slice(8)}.</b>${xs.filter((e) => !e.off).length > 1 ? "<small>2 Einheiten</small>" : ""}</div>${xs.map(card).join("") || '<p class="sp-free">frei</p>'}</div>`; }).join("")}</div>${w.items.some((e) => e.id === sel) ? `<div class="sp-panel" id="sp-panel"></div>` : ""}` : ""}</div>`; };
  const blockHtml = (b) => { const on = open.has(`b${b.n}`), left = diff(b.from, today);
    return `<section class="sp-block${b.now ? " now" : ""}"><button type="button" class="sp-bh" data-open="b${b.n}" aria-expanded="${on}"><span class="sp-bn"><small>${b.now ? "Läuft gerade" : left < 14 ? `in ${left} Tagen` : `in ${Math.round(left / 7)} Wochen`}</small><b>${esc(b.name)}</b></span><span class="sp-bf">${esc(b.focus)}</span><span class="sp-bs"><b>${span(b.from, b.to)}</b><small>${b.total > 1 ? `${b.total} Wochen` : "1 Woche"}, ${b.count} Einheiten</small></span></button>${on ? `<div class="sp-weeks">${b.weeks.map(week).join("")}</div>` : ""}</section>`; };

  // Beim Drüberfahren: Woche → je Einheit der Schwerpunkt, zugeklappter Block → je Woche die harten Einheiten
  const HARD = ["vo2", "threshold", "sst", "long", "test", "race"], dot = (e) => `<i style="background:${colorOf(e)}"></i>`;
  const weekTip = (w) => `<b>${span(w.m, shift(w.m, 6))}${w.tag ? `, ${w.tag}` : ""}</b><table class="sp-tip">${w.items.filter((e) => !e.off).map((e, i, xs) => { const [a, b] = gist(e), d = dayOf(e); return `<tr${e.flex === 2 ? ' class="opt"' : ""}><th>${i && dayOf(xs[i - 1]) === d ? "" : wd(d)}</th><td>${dot(e)}<strong>${a}</strong></td><td>${esc(b)}${e.done ? ", erledigt" : e.missed ? ", verpasst" : e.flex === 2 ? ", optional" : ""}</td></tr>`; }).join("")}</table>`;
  const blockTip = (b) => `<b>${esc(b.name)}</b><table class="sp-tip">${b.weeks.map((w) => { const xs = w.items.filter((e) => !e.off && HARD.includes(e.kind)); return `<tr><th>${dm(w.m)}</th><td>${xs.map((e) => `<span>${dot(e)}<strong>${gist(e)[0]}</strong> ${esc(gist(e)[1])}</span>`).join("") || "<span>nur locker</span>"}</td></tr>`; }).join("")}</table>`;
  function hover(n, bs) {
    const k = n.dataset.open, b = bs.find((q) => `b${q.n}` === k), w = b ? null : bs.flatMap((q) => q.weeks).find((q) => q.m === k), html = () => (b ? (open.has(k) ? "" : blockTip(b)) : w ? weekTip(w) : "");
    const at = (e) => { const h = html(); if (h) showTip(h, e); };
    n.onpointermove = (e) => { if (e.pointerType !== "touch") at(e); }; n.onpointerleave = n.onblur = hideTip;
    n.onfocus = () => { if (n.matches(":focus-visible")) { const r = n.getBoundingClientRect(); at({ clientX: r.left + 200, clientY: r.top }); } };
  }

  function panel() {
    const h = host.querySelector("#sp-panel"), e = shown().find((q) => q.id === sel); if (!h || !e) return;
    const d = dayOf(e), mon = monday(d);
    if (e.off) { h.innerHTML = `<div class="sp-ph"><h3>${x(title(e)[0])}</h3><p>${long(d)}, gestrichen</p></div>${cfg.change ? `<button type="button" class="lv-go" data-do="restore" ${busy ? "disabled" : ""}>${busy ? "Schreibe in den Kalender …" : "Wieder in den Plan nehmen"}</button>` : ""}${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}<button type="button" class="lv-x" data-close>Schließen</button>`; return wire(h, e); }
    const L = levelView(e, { ftp, events: shown().filter((q) => !q.off) }), home = e.home || d, tips = e.home ? moveHints(e, d, shown()) : [];
    h.innerHTML = `<div class="sp-ph"><h3 id="sp-t"></h3><p>${long(d)}${e.from ? `, geplant war ${long(e.from)}` : ""}${e.preview ? ". Noch Vorschau: Erst eine Änderung legt die Einheit in den Kalender." : ""}</p></div>
      <div class="sp-cols"><div><h4>Intensität</h4><div class="lv" id="sp-lv"></div>
      <h4>Tag</h4><div class="lv-row sp-7" role="radiogroup" aria-label="Tag der Einheit">${[...Array(7)].map((_, i) => { const q = shift(mon, i); return `<button type="button" role="radio" data-day="${q}" aria-checked="${q === d}" class="${q === home ? "cur" : ""}" ${q < today || busy ? "disabled" : ""}>${wd(q)}</button>`; }).join("")}</div>${e.home ? `${tips.map((q) => `<p class="lv-warn">${x(q)}</p>`).join("")}<p class="lv-note">Vorgemerkt. Mit „Übernehmen“ unten kommt es in den Kalender.</p>` : `<p class="lv-note">Oder zieh die Karte auf einen anderen Tag.</p>`}
      ${cfg.change ? `<h4>Ganz weglassen</h4><button type="button" class="sp-drop" data-do="drop" ${busy ? "disabled" : ""}>Einheit streichen</button>` : ""}${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}</div>
      <div><div class="chart" id="sp-body"></div><div id="sp-guide"></div></div></div><button type="button" class="lv-x" data-close>Schließen</button>`;
    const show = (v) => { const [t, s] = title({ name: v.name }); h.querySelector("#sp-t").innerHTML = `${x(t)}${s ? ` <small>${x(s)}</small>` : ""}`; const b = h.querySelector("#sp-body"); b.replaceChildren(); h.querySelector("#sp-guide").innerHTML = guideHtml(v.guide);
      if (v.steps.length) profile(b, v.steps, `Aufbau ${v.name}`); else if (v.sets.length) b.innerHTML = `<ul class="sets">${v.sets.map((q) => `<li><span>${esc(q.name)}</span><b>${esc(q.text)}</b></li>`).join("")}</ul>${e.preview ? '<p class="sp-note">Die Gewichte stehen in der Hevy-Routine, sobald der Block im Kalender ist.</p>' : ""}`; };
    show(L.list.find((q) => q.key === L.cur) || L.list[0]);
    levelBar(h.querySelector("#sp-lv"), L, { onPick: show, custom: !isGym(e) && { key: ext(e), day: d, indoor: e.indoor === true, ftp }, note: cfg.note || "", onCommit: cfg.change ? (lv) => run("level", e, lv) : null });
    wire(h, e);
  }
  const wire = (h, e) => {
    h.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => { stage(ext(e), b.dataset.day); host.querySelector(`[data-day="${b.dataset.day}"]`)?.focus({ preventScroll: true }); }));
    h.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => run(b.dataset.do, e).catch((q) => { err = `Nicht gespeichert: ${q.message}`; panel(); })));
    h.querySelector("[data-close]").onclick = () => { const id = sel; pick(null); host.querySelector(`[data-mod="${CSS.escape(String(id))}"]`)?.focus({ preventScroll: true }); };
  };
  // Nach dem Schreiben alles neu zeichnen. Aus einer Vorschau wird dabei ein Kalender-Eintrag mit neuer id, gleich bleibt die external_id.
  async function run(op, e, arg) {
    if (busy) throw new Error("Es läuft noch eine Änderung"); busy = true; err = ""; if (op !== "level") panel(); const k = ext(e);
    try { items = await cfg.change(op, e, arg); if (op === "drop") moves.delete(k); sel = raw(k)?.id ?? null; busy = false; draw(); }
    finally { busy = false; }
  }
  const pick = (id) => { sel = id; err = ""; draw(); };

  // ---- Leiste mit den vorgemerkten Tagen
  function barHtml() {
    if (!moves.size) return ""; const now = shown(), n = moves.size, xs = now.filter((e) => e.home), o = swap && now.find((e) => ext(e) === swap.k);
    return `<section class="sp-bar" aria-label="Vorgemerkte Änderungen"><div class="sp-bl"><b>${n === 1 ? "1 Einheit" : `${n} Einheiten`} verschoben, noch nicht im Kalender</b>
      <ul>${xs.map((e) => { const h = moveHints(e, dayOf(e), now); return `<li><span><strong>${x(title(e)[0])}</strong> ${wd(e.home)} ${+e.home.slice(8)}. → ${wd(dayOf(e))} ${+dayOf(e).slice(8)}.</span><button type="button" data-unmove="${esc(ext(e))}" ${busy ? "disabled" : ""} aria-label="${esc(`${e.name} zurück auf ${long(e.home)}`)}">Zurück</button>${h.map((t) => `<small>${x(t)}</small>`).join("")}</li>`; }).join("")}</ul>${err && !sel ? `<p class="lv-warn">${esc(err)}</p>` : ""}</div>
      <div class="sp-ba">${o ? `<button type="button" class="sp-swap" data-swap ${busy ? "disabled" : ""}>Tauschen: ${x(title(o)[0])} auf ${D(swap.to, { weekday: "long" })}</button>` : ""}<button type="button" class="sp-sub" data-clear ${busy ? "disabled" : ""}>Verwerfen</button>${cfg.change ? `<button type="button" class="lv-go" data-commit ${busy ? "disabled" : ""}>${busy ? "Schreibe in den Kalender …" : "In den Kalender übernehmen"}</button>` : `<p class="lv-note">${esc(cfg.note || "")}</p>`}</div></section>`;
  }
  // Eine nach der anderen. Bricht es ab, bleibt vorgemerkt, was noch nicht im Kalender steht.
  async function commitMoves() {
    if (busy) return; busy = true; err = ""; swap = null; sel = null; draw(); const n = moves.size;
    try { for (const [k, to] of [...moves]) { const e = raw(k); if (e) items = await cfg.change("move", e, to); moves.delete(k); keep(); } say = `${n === 1 ? "1 Einheit steht" : `${n} Einheiten stehen`} im Kalender.`; }
    catch (q) { err = `Nicht alles gespeichert: ${q.message}. Was hier noch steht, fehlt im Kalender.`; }
    busy = false; draw();
  }

  // ---- Ziehen. Maus: ganze Karte, Finger: nur der Griff, damit Scrollen normal geht.
  function grab(ev) {
    const card = ev.target.closest?.("[data-card]"), grip = ev.target.closest?.("[data-grip]"); if (!card || busy || ev.button || !ev.isPrimary) return;
    if (!grip && (ev.pointerType !== "mouse" || ev.target.closest("a, button"))) return;
    const k = card.dataset.card, e = shown().find((q) => ext(q) === k); if (!movable(e)) return;
    const x0 = ev.clientX, y0 = ev.clientY, r = card.getBoundingClientRect(); let ghost = null, over = null, px = x0, py = y0, raf = 0;
    const others = shown(), cellAt = () => { const c = document.elementFromPoint(px, py)?.closest("[data-day-cell]"); return c && host.contains(c) && c.dataset.dayCell >= today && c.dataset.dayCell <= last ? c : null; };
    const place = () => { const c = (v, size, max) => Math.max(8, Math.min(v, max - size - 8)); ghost.style.transform = `translate(${c(r.left + px - x0, r.width, innerWidth)}px, ${c(r.top + py - y0, ghost.offsetHeight, innerHeight)}px) rotate(-1deg)`; };
    const aim = () => { const c = cellAt(); if (c === over) return; over?.classList.remove("over"); over = c; const p = ghost.querySelector(".sp-gh"); if (!c) { p.textContent = ""; p.hidden = true; return; }
      c.classList.add("over"); const d = c.dataset.dayCell, hs = d === dayOf(e) ? [] : moveHints(e, d, others); p.hidden = false; p.className = `sp-gh${hs.length ? " warn" : ""}`; p.innerHTML = `<b>${long(d)}</b>${hs.length ? x(hs[0]) : d === dayOf(e) ? "Hier liegt sie jetzt." : "Passt in die Woche."}`; };
    // Am Rand des Fensters mitscrollen
    const roll = () => { const v = py < 110 ? (py - 110) / 7 : py > innerHeight - 110 ? (py - innerHeight + 110) / 7 : 0; if (v) { scrollBy({ top: v, behavior: "instant" }); aim(); } raf = requestAnimationFrame(roll); };
    const begin = () => { hideTip(); ghost = card.cloneNode(true); ghost.className += " sp-ghost"; ghost.removeAttribute("data-card"); ghost.inert = true; ghost.style.width = `${r.width}px`; ghost.insertAdjacentHTML("beforeend", '<p class="sp-gh" hidden></p>'); host.append(ghost); card.classList.add("lift"); host.classList.add("dragging"); host.querySelectorAll("[data-day-cell]").forEach((c) => c.classList.toggle("no", c.dataset.dayCell < today || c.dataset.dayCell > last)); raf = requestAnimationFrame(roll); };
    const move = (m) => { if (m.pointerId !== ev.pointerId) return; px = m.clientX; py = m.clientY; if (!ghost) { if (Math.hypot(px - x0, py - y0) < 6) return; begin(); } m.preventDefault(); aim(); place(); };
    const end = (m) => { if (m.pointerId != null && m.pointerId !== ev.pointerId) return; stop(); if (m.type === "pointerup" && ghost && over) stage(k, over.dataset.dayCell); };
    const esc_ = (m) => { if (m.key === "Escape" && ghost) { m.preventDefault(); stop(); } };
    const stop = () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); removeEventListener("keydown", esc_, true); removeEventListener("blur", end); ghost?.remove(); card.classList.remove("lift"); host.classList.remove("dragging"); over?.classList.remove("over"); host.querySelectorAll(".no").forEach((c) => c.classList.remove("no")); };
    addEventListener("pointermove", move, { passive: false }); addEventListener("pointerup", end); addEventListener("pointercancel", end); addEventListener("keydown", esc_, true); addEventListener("blur", end);
  }
  function draw() {
    tidy(); if (swap && !raw(swap.k)) swap = null;
    const now = shown(), bs = seasonBlocks(now, today), all = now.filter((e) => !e.off && !e.done && !e.missed), pre = items.find((e) => e.preview), y = scrollY;
    host.innerHTML = `<div class="sp-lead"><p>${all.length} Einheiten bis zum Rennen, davon ${all.filter((e) => e.flex === 2).length} optional. ${pre ? `Bis ${dm(shift(monday(dayOf(pre)), -1))} steht alles im Kalender, danach ist es die Vorschau aus dem Winterplan.` : "Alles steht im Kalender."}</p>
      <ul class="sp-key"><li class="sp-col"><span style="--k:var(--base)">Grundlage</span><span style="--k:var(--thr)">Schwelle, SST</span><span style="--k:var(--over)">VO2max</span><span style="--k:var(--gym)">Kraft</span></li><li><b class="sp-tag sp-opt">optional</b> fällt zuerst weg, wenn die Woche eng wird</li><li><b class="sp-tag">kann weichen</b> fällt als Nächstes weg</li><li>Ohne Kennzeichen: bleibt</li></ul><p>Rad und Kraft lassen sich verschieben: Karte auf einen anderen Tag ziehen, am Handy am Griff ${GRIP}. Gespeichert wird erst, wenn du unten übernimmst.</p></div>${bs.map(blockHtml).join("")}${barHtml()}<p class="sp-live" aria-live="polite">${esc(say)}</p>`;
    hideTip(); host.querySelectorAll("[data-open]").forEach((n) => hover(n, bs));
    host.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => { const k = b.dataset.open; open.has(k) ? open.delete(k) : open.add(k); draw(); host.querySelector(`[data-open="${k}"]`)?.focus({ preventScroll: true }); }));
    host.querySelectorAll("[data-mod]").forEach((b) => (b.onclick = () => { const it = now.find((e) => String(e.id) === b.dataset.mod), was = sel === it.id; pick(was ? null : it.id); if (!was) host.querySelector("#sp-panel")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }));
    host.onpointerdown = grab; host.ondragstart = (e) => e.preventDefault();
    host.querySelectorAll("[data-grip]").forEach((g) => (g.onkeydown = (ev) => { const n = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[ev.key]; if (!n) return; ev.preventDefault(); const k = g.dataset.grip, e = shown().find((q) => ext(q) === k), to = shift(dayOf(e), n);
      if (stage(k, to < today && n > 0 ? today : to)) { const q = host.querySelector(`[data-grip="${CSS.escape(k)}"]`); q?.focus({ preventScroll: true }); q?.closest(".sp-card").scrollIntoView({ block: "nearest" }); } }));
    host.querySelectorAll("[data-unmove]").forEach((b) => (b.onclick = () => { moves.delete(b.dataset.unmove); swap = null; err = ""; draw(); }));
    const on = (s, f) => { const b = host.querySelector(s); if (b) b.onclick = f; };
    on("[data-clear]", () => { moves.clear(); swap = null; err = ""; say = "Verworfen."; draw(); }); on("[data-swap]", () => { const { k, to } = swap; stage(k, to); swap = null; draw(); }); on("[data-commit]", commitMoves);
    panel(); if (scrollY !== y) scrollTo({ top: y, behavior: "instant" });
  }
  draw();
  return { update(next) { items = next; draw(); }, mount(el, next) { host = el; items = next; draw(); } };
}
