// Der ganze Plan bis zum Rennen: Blöcke → Wochen → Tage, alles einklappbar, je Einheit ein „Anpassen“.
// Dashboard und App nutzen dieselbe Ansicht (season.css), nur das Schreiben kommt von der jeweiligen Seite.
import { GOAL } from "./config.js";
import { seasonBlocks, moveHints, dayOf, shift, diff, monday, isGym } from "./season.js";
import { levelView, hm } from "./levels.js";
import { planSteps } from "./review.js";
import { strip } from "./marker.js";
import { guideHtml } from "./guide.js";
import { levelBar } from "../pc/levels-ui.js";
import { profile, zone, showTip, hideTip } from "../pc/charts.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const D = (d, o) => new Date(d + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "UTC", ...o });
const dm = (d) => D(d, { day: "numeric", month: "short" }), long = (d) => D(d, { weekday: "long", day: "numeric", month: "long" }), wd = (d) => D(d, { weekday: "short" }).replace(".", "");
const span = (a, b) => (a.slice(5, 7) === b.slice(5, 7) ? `${+a.slice(8)}.–${dm(b)}` : `${dm(a)} – ${dm(b)}`);
const x = (t) => esc(t).replace(/(\d)x(\d)/g, "$1×$2");
const COLOR = { vo2: "--vo2", threshold: "--thr", sst: "--thr", long: "--thr", test: "--spr", race: "--a", gymA: "--gym", gymB: "--gym" }, colorOf = (e) => `var(${COLOR[e.kind] || "--base"})`;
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
  const best = top.length ? top[0] : hard.length > 6 ? hard[hard.length - 1] : s; return `${Math.round((best.lo + best.hi) / 200 * ftp)} W`;
}
function spark(steps) {
  const T = steps.reduce((t, s) => t + s.sec, 0); let t = 0, last = null; if (!T) return "";
  const out = []; for (const s of steps) { const m = (s.lo + s.hi) / 2, h = Math.min(100, Math.max(12, m / 1.35)), w = s.sec / T * 200; if (last && last.c === zone(m) && last.h === h) last.w += w; else out.push(last = { x: t, w, h, c: zone(m) }); t += w; }
  return `<svg class="sp-spark" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">${out.map((b) => `<rect x="${b.x.toFixed(1)}" y="${(100 - b.h).toFixed(0)}" width="${Math.max(.8, b.w - .6).toFixed(1)}" height="${b.h.toFixed(0)}" fill="${b.c}"/>`).join("")}</svg>`;
}

// cfg: { items, today, ftp, change?(op, item, arg) → Promise<items>, note? }. Ohne change nur ansehen und durchspielen.
export function seasonView(host, cfg) {
  let items = cfg.items, sel = null, busy = false, err = "", target = null; const { today, ftp } = cfg, open = new Set();
  const start = seasonBlocks(items, today), nowB = start.find((b) => b.now) || start[0];
  if (nowB) { open.add(`b${nowB.n}`); nowB.weeks.filter((w) => w.now || w.m === shift(monday(today), 7)).forEach((w) => open.add(w.m)); }

  const card = (e) => {
    const [t, s] = title(e), steps = isGym(e) || e.off ? [] : planSteps(strip(e.description || ""), ftp), min = Math.round((e.moving_time || 0) / 60);
    const tag = e.off ? "gestrichen" : e.done ? "erledigt" : e.missed ? "verpasst" : e.flex === 2 ? "optional" : e.flex === 1 ? "kann weichen" : "";
    const state = [e.from && `verschoben von ${wd(e.from)}`, e.changed && !/^go$/.test(levelOf(e)) && "angepasst"].filter(Boolean).join(", "), can = !e.done && !e.missed && e.kind !== "race";
    return `<article class="sp-card${e.preview ? " pre" : ""}${e.off ? " off" : ""}${e.done ? " done" : ""}${e.missed ? " miss" : ""}${e.kind === "race" ? " race" : ""}${sel === e.id ? " sel" : ""}" style="--k:${colorOf(e)}">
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
      ${on ? `<div class="sp-days">${[...Array(7)].map((_, i) => { const d = shift(w.m, i), xs = w.items.filter((e) => dayOf(e) === d); return `<div class="sp-day${d === today ? " today" : ""}${xs.length ? "" : " free"}"><div class="sp-d">${wd(d)} <b>${+d.slice(8)}.</b>${xs.filter((e) => !e.off).length > 1 ? "<small>2 Einheiten</small>" : ""}</div>${xs.map(card).join("") || '<p class="sp-free">frei</p>'}</div>`; }).join("")}</div>${w.items.some((e) => e.id === sel) ? `<div class="sp-panel" id="sp-panel"></div>` : ""}` : ""}</div>`; };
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
    const h = host.querySelector("#sp-panel"), e = items.find((q) => q.id === sel); if (!h || !e) return;
    const d = dayOf(e), mon = monday(d);
    if (e.off) { h.innerHTML = `<div class="sp-ph"><h3>${x(title(e)[0])}</h3><p>${long(d)}, gestrichen</p></div>${cfg.change ? `<button type="button" class="lv-go" data-do="restore" ${busy ? "disabled" : ""}>${busy ? "Schreibe in den Kalender …" : "Wieder in den Plan nehmen"}</button>` : ""}${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}<button type="button" class="lv-x" data-close>Schließen</button>`; return wire(h, e); }
    const L = levelView(e, { ftp, events: items.filter((q) => !q.off) });
    h.innerHTML = `<div class="sp-ph"><h3 id="sp-t"></h3><p>${long(d)}${e.from ? `, geplant war ${long(e.from)}` : ""}${e.preview ? ". Noch Vorschau: Erst eine Änderung legt die Einheit in den Kalender." : ""}</p></div>
      <div class="sp-cols"><div><h4>Intensität</h4><div class="lv" id="sp-lv"></div>
      <h4>Tag</h4><div class="lv-row sp-7" role="radiogroup" aria-label="Tag der Einheit">${[...Array(7)].map((_, i) => { const q = shift(mon, i); return `<button type="button" role="radio" data-day="${q}" aria-checked="${q === (target || d)}" class="${q === d ? "cur" : ""}" ${q < today || busy ? "disabled" : ""}>${wd(q)}</button>`; }).join("")}</div><div id="sp-move"></div>
      ${cfg.change ? `<h4>Ganz weglassen</h4><button type="button" class="sp-drop" data-do="drop" ${busy ? "disabled" : ""}>Einheit streichen</button>` : ""}${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}</div>
      <div><div class="chart" id="sp-body"></div><div id="sp-guide"></div></div></div><button type="button" class="lv-x" data-close>Schließen</button>`;
    const show = (v) => { const [t, s] = title({ name: v.name }); h.querySelector("#sp-t").innerHTML = `${x(t)}${s ? ` <small>${x(s)}</small>` : ""}`; const b = h.querySelector("#sp-body"); b.replaceChildren(); h.querySelector("#sp-guide").innerHTML = guideHtml(v.guide);
      if (v.steps.length) profile(b, v.steps, `Aufbau ${v.name}`); else if (v.sets.length) b.innerHTML = `<ul class="sets">${v.sets.map((q) => `<li><span>${esc(q.name)}</span><b>${esc(q.text)}</b></li>`).join("")}</ul>${e.preview ? '<p class="sp-note">Die Gewichte stehen in der Hevy-Routine, sobald der Block im Kalender ist.</p>' : ""}`; };
    show(L.list.find((q) => q.key === L.cur) || L.list[0]);
    levelBar(h.querySelector("#sp-lv"), L, { onPick: show, note: cfg.note || "", onCommit: cfg.change ? (lv) => run("level", e, lv) : null });
    const mv = h.querySelector("#sp-move"), to = target && target !== d ? target : null;
    if (to) { const hints = moveHints(e, to, items); mv.innerHTML = `${hints.map((q) => `<p class="lv-warn">${x(q)}</p>`).join("") || `<p class="lv-note">Passt in die Woche.</p>`}${cfg.change ? `<button type="button" class="lv-go" data-do="move" ${busy ? "disabled" : ""}>${busy ? "Schreibe in den Kalender …" : `Auf ${D(to, { weekday: "long" })} verschieben`}</button>` : `<p class="lv-note">${cfg.note || ""}</p>`}`; }
    wire(h, e);
  }
  const wire = (h, e) => {
    h.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => { target = b.dataset.day; err = ""; panel(); host.querySelector(`[data-day="${target}"]`)?.focus({ preventScroll: true }); }));
    h.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => run(b.dataset.do, e, target).catch((q) => { err = `Nicht gespeichert: ${q.message}`; panel(); })));
    h.querySelector("[data-close]").onclick = () => { const id = sel; pick(null); host.querySelector(`[data-mod="${CSS.escape(String(id))}"]`)?.focus({ preventScroll: true }); };
  };
  // Nach dem Schreiben alles neu zeichnen. Aus einer Vorschau wird dabei ein Kalender-Eintrag mit neuer id, gleich bleibt die external_id.
  async function run(op, e, arg) {
    if (busy) return; busy = true; err = ""; if (op !== "level") panel(); const ext = String(e.external_id || e.id).replace(/-off$/, "");
    try { items = await cfg.change(op, e, arg); target = null; sel = items.find((q) => String(q.external_id || q.id).replace(/-off$/, "") === ext)?.id ?? null; busy = false; draw(); }
    finally { busy = false; }
  }
  const pick = (id) => { sel = id; target = null; err = ""; draw(); };
  function draw() {
    const bs = seasonBlocks(items, today), all = items.filter((e) => !e.off && !e.done && !e.missed), pre = items.find((e) => e.preview), y = scrollY;
    host.innerHTML = `<div class="sp-lead"><p>${all.length} Einheiten bis zum Rennen, davon ${all.filter((e) => e.flex === 2).length} optional. ${pre ? `Bis ${dm(shift(monday(dayOf(pre)), -1))} steht alles im Kalender, danach ist es die Vorschau aus dem Winterplan.` : "Alles steht im Kalender."}</p>
      <ul class="sp-key"><li><b class="sp-tag sp-opt">optional</b> fällt zuerst weg, wenn die Woche eng wird</li><li><b class="sp-tag">kann weichen</b> fällt als Nächstes weg</li><li>Ohne Kennzeichen: bleibt</li></ul></div>${bs.map(blockHtml).join("")}`;
    hideTip(); host.querySelectorAll("[data-open]").forEach((n) => hover(n, bs));
    host.querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => { const k = b.dataset.open; open.has(k) ? open.delete(k) : open.add(k); draw(); host.querySelector(`[data-open="${k}"]`)?.focus({ preventScroll: true }); }));
    host.querySelectorAll("[data-mod]").forEach((b) => (b.onclick = () => { const it = items.find((e) => String(e.id) === b.dataset.mod), was = sel === it.id; pick(was ? null : it.id); if (!was) host.querySelector("#sp-panel")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }));
    panel(); if (scrollY !== y) scrollTo(0, y);
  }
  draw();
  return { update(next) { items = next; draw(); }, mount(el, next) { host = el; items = next; draw(); } };
}
