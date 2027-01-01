import { levelBar, startLevel } from "./levels-ui.js";
import { time, stat, stack, radar, curve, ride, profile, scatter, pyramid, sessions, bell, dur, zone, de, day, wday, esc, ms, showTip, hideTip } from "./charts.js";
import { strengthView } from "../js/strength-ui.js";
import { seasonView } from "../js/season-ui.js";
import { guideHtml } from "../js/guide.js";
import { RATIO } from "../js/config.js";
import { weeksView } from "../js/weeks.js";
import { fuelLine, fuelSheet, fuelLabel } from "../js/fuel-ui.js";
import { CI_Q, CI_LABEL, checkinText } from "../js/checkin.js";

const $ = (id) => document.getElementById(id), DAY = 864e5;
// In der Web-App (…/pc/) live aus intervals.icu, auf der privaten Claude-Seite aus der mitgelieferten data.json
const live = /\/pc\/(index\.html)?$/.test(location.pathname) ? await import("./live.js") : null;
if (live && !live.hasAccess()) await (await import("./login.js")).login();
const D = await (live ? live.load() : fetch("data.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })).catch(async (e) => {
  if (e.code === "auth") await (await import("./login.js")).login("Der Key wurde abgelehnt. Bitte neu eingeben.");
  $("brief").innerHTML = "<p>Die Trainingsdaten konnten nicht geladen werden. Bitte die Seite neu laden.</p>"; throw e; });
  weeksView($("weeks"), D.weekLoads);   // Kalender geändert → geplante Wochen neu
const shift = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10), diff = (a, b) => Math.round((ms(a) - ms(b)) / DAY);
const T = D.today, first = D.days[0].d, hm = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const sign = (x, n = 0) => (x > 0 ? "+" : x < 0 ? "−" : "±") + de(Math.abs(x), n);
const when = (d) => { const n = diff(d, T); return n === 0 ? "Heute" : n === 1 ? "Morgen" : n === -1 ? "Gestern" : new Date(ms(d)).toLocaleDateString("de-DE", { timeZone: "UTC", weekday: "long" }); };
const longDay = (d) => day(d, { day: "numeric", month: "long" });
const rich = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(\d)x(\d)/g, "$1×$2");
const IC = {
  good: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" stroke-width="2"/><path d="M7.500 12.500l3 3 6-6.500"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3L2.500 20h19z" stroke-width="2"/><path d="M12 10v4.500M12 17.200v.1"/></svg>',
  bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.500" stroke-width="2"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>',
  miss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke-dasharray="3 4.07"/><path d="M8 12h8"/></svg>',
};
IC.info = IC.plan;

// ---------------------------------------------------------------- Kopf
let ready = D.now.ready; const race = diff(D.goal.race.date, T), tsb = D.now.tsb, cut1 = (n) => { const p = n.split(" · "); return [p[0].replace(/^Q\d$/, p[1] || p[0]).replace(/^Gruppe oder /, ""), p.slice(/^Q\d$/.test(p[0]) ? 2 : 1).join(", ")].map((t) => esc(t).replace(/(\d)x(\d)/g, "$1×$2")); };
const stamp = (d) => `${when(d)}, ${Math.abs(diff(d, T)) <= 1 ? wday(d) : day(d)}`, dots = (t) => t.replace(/\.\.(?!\.)/g, ".");   // „19.12.“ am Satzende nicht doppelt punkten
// Schmale Zeile über der Figur: Block, Fokus, was gerade zählt, nächste harte Einheit
const formNow = () => D.now.hard ? "Nur locker" : ready != null && ready < 55 ? "Müde" : tsb > 5 ? "Frisch und bereit" : tsb > -10 ? "In Balance" : tsb > -25 ? "Im Aufbau" : "Stark ermüdet";
function brief() {
  const form = formNow(), b = D.brief, k = b.key && cut1(b.key.n), cells = [["Block", b.block], ["Fokus", b.focus], ["Form heute", [form, `Bilanz ${sign(tsb)}${ready != null ? `, Bereitschaft ${ready}` : ""}`]], ["Auffällig", b.take], ["Nächste harte Einheit", b.key && [k[0], stamp(b.key.d)]], ["Rund um Köln", [`${race} Tage`, `FTP ${D.athlete.ftp} von ${D.goal.ftp} W`]]].filter(([, v]) => v);
  $("brief").innerHTML = `<dl>${cells.map(([t, v]) => `<div${t === "Auffällig" ? ' class="hot"' : t === "Nächste harte Einheit" ? ` class="key${b.key?.over ? " over" : ""}"` : ""}><dt>${t}</dt><dd><b>${t === "Nächste harte Einheit" ? v[0] : esc(v[0])}</b> <span>${esc(v[1])}</span></dd></div>`).join("")}</dl>`;
}
brief();
const clip = (v) => Math.max(0, Math.min(1, v)), lastOf = (k) => [...D.days].reverse().find((x) => x[k] != null);
// Sechs Kennwerte: jeder hängt über eine Linie an seiner Stelle im Körper (Meter, Blender-Achsen)
const rh = lastOf("rhr"), hv = lastOf("hrv"), hv7 = avg(D.days.slice(-7).map((x) => x.hrv)), hvBase = avg(D.days.slice(-35, -7).map((x) => x.hrv)), sl = lastOf("sleep"), dR = rh ? rh.rhr - D.now.rhrBase : 0;
// VO2max: Uhr, aber nur nach der neuen Berechnung von Apple. Fehlt so ein Wert, zählt die Schätzung aus den besten 5 min auf dem Rad.
const voNew = D.body.vo2.filter((x) => x.d >= D.goal.vo2From), voOld = D.body.vo2.filter((x) => x.d < D.goal.vo2From), voW = voNew.at(-1), vo = voW?.v ?? D.body.vo2ride, kgN = D.body.kg.at(-1), kgGoal = D.body.path.at(-1);
const readySlot = () => ({ v: ready ?? "–", u: "von 100", s: D.now.checkin ? `Mit Check-in, Uhr allein ${D.now.watch ?? "–"}` : D.now.readyDate ? `Wert der Uhr, ${diff(D.now.readyDate, T) >= -1 ? when(D.now.readyDate).toLowerCase() : when(D.now.readyDate)}` : "", p: (ready ?? 0) / 100 });
const SLOTS = [
  { n: "Bereitschaft", ...readySlot(), at: [-.045, -.06, 1.655], z: 2.9 },
  { n: "HRV", v: hv7 ? Math.round(hv7) : "–", u: "ms, Ø 7 Tage", s: `Üblich ${Math.round(hvBase || 0)} ms, Schlaf ${sl ? hm(sl.sleep) : "–"} h`, p: hvBase ? hv7 / hvBase : 0, at: [-.19, 0, 1.33], z: 1.9 },
  { n: "VO2max", v: vo ? de(vo, 1) : "–", u: `von ${D.goal.vo2}`, s: voW ? `Uhr, ${day(voW.d)}${D.body.vo2ride ? ` Auf dem Rad geschätzt ${de(D.body.vo2ride)}` : ""}` : vo ? "Aus deinen besten 5 min auf dem Rad geschätzt" : "", p: vo ? vo / D.goal.vo2 : 0, at: [-.085, -.08, 1.31], z: 2.1 },
  { n: "Fitness", v: de(D.now.ctl), u: `von ${D.goal.ctl} CTL`, s: rh ? `Ruhepuls ${rh.rhr}, ${dR ? `${Math.abs(dR)} ${dR > 0 ? "über" : "unter"} deiner Basis` : "genau deine Basis"}` : "", p: D.now.ctl / D.goal.ctl, at: [.0, -.12, 1.27], z: 2.1 },
  { n: "Gewicht", v: kgN ? de(kgN.v, 1) : "–", u: "kg", s: kgN ? `Vom ${day(kgN.d)} ${kgGoal ? `Ziel ${de(kgGoal.v, 1)} kg bis ${new Date(ms(kgGoal.d)).toLocaleDateString("de-DE", { month: "long", timeZone: "UTC" })}` : ""}` : "", p: null, at: [-.10, -.04, .98], z: 1.8 },
  { n: "FTP", v: D.athlete.ftp, u: `von ${D.goal.ftp} W`, s: `${de(D.athlete.ftp / D.athlete.kg, 2)} W/kg, noch ${D.goal.ftp - D.athlete.ftp} W bis Köln`, p: D.athlete.ftp / D.goal.ftp, at: [-.13, -.06, .60], z: 1.7 },
];
const PU = D.pulse, puN = PU && (PU.d7 || PU.d28);
if (PU?.usual && puN) SLOTS.splice(4, 0, { n: `Watt bei Puls ${PU.hr}`, v: puN.w, u: PU.d7 ? "W, 7 Tage" : "W, 4 Wochen", s: `${PU.d7 && PU.d28 ? `4 Wochen ${PU.d28.w} W, ` : ""}üblich ${PU.usual} W`, p: puN.w / PU.usual, at: [-.315, -.03, .86], z: 2.1 });
const slotHtml = (x) => `<span class="n">${x.n}</span><span class="v">${x.v}<small>${x.u}</small></span><span class="s">${esc(x.s)}</span>${x.p == null ? "" : `<span class="cells" aria-hidden="true" style="--p:${clip(x.p)}"></span>`}`;
$("slots").innerHTML = SLOTS.map((x, i) => `<button class="slot glass" data-i="${i}" aria-pressed="false">${slotHtml(x)}</button>`).join("");
if (live) document.querySelector(".bar b").innerHTML = `<a href="../${location.search}"><span class="wide">Hybrid Coach</span><span class="slim">‹ App</span></a>`;
// Check-in: vier Fragen, einmal am Tag. Gespeichert in intervals.icu, die App zeigt denselben.
function checkinCard(open = false) {
  const h = $("checkin"), c = D.now.checkin; if (!live && !c) { h.hidden = true; return; } h.hidden = false;
  if (!open) { h.innerHTML = `<p>${c ? checkinText(c) : "Wie geht es dir heute?"}</p>${live ? `<button type="button" class="${c ? "lv-x" : "lv-go"}">${c ? "Ändern" : "Check-in"}</button>` : ""}`; const b = h.querySelector("button"); if (b) b.onclick = () => checkinCard(true); return; }
  const v = Object.fromEntries(CI_Q.map(([k]) => [k, c?.[k] || null])), draw = (err = "", busy = false) => {
    h.innerHTML = `${CI_Q.map(([k, , q]) => `<div class="ci"><span id="ci-${k}">${esc(q)}</span><div class="lv-row" role="radiogroup" aria-labelledby="ci-${k}">${CI_LABEL[k].map((t, i) => `<button type="button" role="radio" data-k="${k}" data-v="${i + 1}" aria-checked="${v[k] === i + 1}">${t}</button>`).join("")}</div></div>`).join("")}<div class="ci-end"><button type="button" class="lv-go" ${busy || !CI_Q.every(([k]) => v[k]) ? "disabled" : ""}>${busy ? "Speichere …" : "Auswerten"}</button><button type="button" class="lv-x">Abbrechen</button></div>${err ? `<p class="lv-warn">${esc(err)}</p>` : ""}`;
    h.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { v[b.dataset.k] = +b.dataset.v; draw(); h.querySelector(`[data-k=${b.dataset.k}][data-v="${b.dataset.v}"]`).focus({ preventScroll: true }); }));
    h.querySelector(".lv-x").onclick = () => checkinCard();
    h.querySelector(".lv-go").onclick = async () => { draw("", true); try { Object.assign(D, await live.checkin(v)); } catch (e) { return draw(`Nicht gespeichert: ${e.message}`); }
      ready = D.now.ready; Object.assign(SLOTS[0], readySlot()); $("slots").querySelector("[data-i='0']").innerHTML = slotHtml(SLOTS[0]); brief(); nextCards(); checkinCard(); };
  };
  draw();
}
checkinCard();

// Zeitraum wählen: links Wochen, rechts Trainingsblöcke (jeder begonnene Block, ab Block 2)
function slicer(host, weeks, pick, on) {
  const bl = D.dist.ranges.filter((r) => r.block), group = (xs, l) => `<div class="seg glass" role="group" aria-label="${l}">${xs.map(([k, t]) => `<button data-k="${k}" aria-pressed="${k === pick}">${esc(t)}</button>`).join("")}</div>`;
  host.innerHTML = `${group(weeks, "Zeitraum in Wochen")}<span class="or">Block</span>${group(bl.map((r) => [r.k, r.label]), "Zeitraum nach Trainingsblock")}`;
  host.querySelectorAll("button").forEach((b) => { b.onclick = () => { host.querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", q === b)); on(b.dataset.k); }; });
}
const rangeOf = (k) => D.dist.ranges.find((r) => r.k === k);

// ---------------------------------------------------------------- Trainingsverteilung
const KINDS = {
  pyramidal: ["Pyramidal", "Viel locker, dann Tempo, wenig hart.", [34, 18, 7]], polarized: ["Polarisiert", "Viel locker, kaum Tempo, dazu klar hart.", [34, 6, 16]], threshold: ["Schwellenlastig", "Sehr viel Zeit an der Schwelle.", [22, 12, 30]],
  near: ["Fast polarisiert", "Mehr hart als Tempo, aber der Abstand ist klein."], base: ["Fast nur Grundlage", "Kaum Zeit über 75 % FTP."], none: ["Keine Fahrten", ""],
};
$("dist-types").innerHTML = ["pyramidal", "polarized", "threshold"].map((k) => `<li data-k="${k}"><svg width="40" height="30" aria-hidden="true">${KINDS[k][2].map((w, i) => `<rect x="${20 - w / 2}" y="${21 - i * 10}" width="${w}" height="8" fill="var(${["--base", "--tempo", "--thr"][i]})"/>`).join("")}</svg>${KINDS[k][0]}</li>`).join("");
const ratioOf = (n) => (!n.hard ? `${n.easy} : 0` : n.easy >= n.hard ? `${de(n.easy / n.hard, n.easy % n.hard ? 1 : 0)} : 1` : `1 : ${de(n.hard / n.easy, 1)}`);
let distKey = "d28", redrawFocus = null;
function distribution() {
  const R = rangeOf(distKey), x = R.s, K = KINDS[x.kind], w = R.block ? `Block „${R.label}“` : R.label, inW = R.block ? `im ${w}` : `in ${w}`, A = R.ahead, [lo, hi] = RATIO, goal = Math.round(lo / (lo + 1) * 100), q = x.n.easy / (x.n.hard || .1);
  $("dist-kind").textContent = K[0]; $("dist-say").textContent = `${K[1]} ${R.block ? `${w}${R.now ? " bisher" : ""}` : `Letzte ${w}`}: ${de(x.share.easy)} % der Zeit locker.${x.share.tempo >= 10 ? ` ${de(x.share.tempo)} % Tempo sind zu viel Grauzone.` : ""}`;
  document.querySelectorAll("#dist-types li").forEach((n) => n.classList.toggle("on", n.dataset.k === x.kind));
  pyramid($("c-pyramid"), [["easy", "Locker", "--base", "bis 75 % FTP"], ["tempo", "Tempo", "--tempo", "Grauzone, 76 bis 83 % FTP"], ["hard", "Schwelle, VO2max", "--thr", `ab 84 % FTP<br>${hm(x.min.thr / 60)} h Schwelle mit Sweet Spot, ${hm(x.min.top / 60)} h VO2max`]].map(([k, l, c, z]) => ({ v: x.share[k], label: l, text: `${de(x.share[k], x.share[k] < 10 ? 1 : 0)} %, ${hm(x.min[k] / 60)} h`, color: `var(${c})`, split: k === "hard" && [x.min.top / (x.min.hard || 1), "var(--over)"], tip: `<b>${l}: ${de(x.share[k], 1)} %</b>${z}<br>${hm(x.min[k] / 60)} h ${inW}` })), `Zeitverteilung: ${K[0]}`);
  $("dist-ratio").innerHTML = `${ratioOf(x.n)}<small>Richtwert ${lo} bis ${hi} : 1</small>`;
  $("dist-ratio-say").textContent = `${x.n.easy} lockere und ${x.n.hard} harte Fahrten ${inW}${x.n.tempo ? `, dazu ${x.n.tempo} mit viel Tempo` : ""}. ${!x.n.easy && !x.n.hard ? "" : q < lo ? "Das ist härter als der Richtwert." : q > hi ? "Das ist lockerer als der Richtwert." : "Das passt zum Richtwert."}${A.to ? ` Geplant bis ${day(A.to)}: ${A.easy} lockere, ${A.hard} harte.` : ""}`;
  $("dist-bar").innerHTML = `<div class="ratio"><i style="flex:${x.n.easy || .01}">Locker ${x.n.easy}</i>${x.n.thr ? `<i style="flex:${x.n.thr}"><span>Schwelle</span>${x.n.thr}</i>` : ""}${x.n.top ? `<i class="vo2" style="flex:${x.n.top}"><span>VO2max</span>${x.n.top}</i>` : ""}<u style="left:${goal}%"></u></div><p class="ratio-note" style="padding-right:calc(${100 - goal}% - 4.4em)">ab ${goal} % locker</p>`;
  const inR = (d) => d >= R.from && d <= R.to; $("c-cal").replaceChildren();
  sessions($("c-cal"), { cal: D.dist.cal.filter((q) => inR(q.d)), gym: D.dist.gym.filter(inR), gymPlan: D.dist.gymPlan.filter(inR), from: R.from, weeks: Math.round((diff(R.to, R.from) + 1) / 7), today: T }, "Lockere und harte Einheiten je Woche");
  $("c-cal").insertAdjacentHTML("beforeend", `<div class="legend"><span><i class="o" style="background:var(--base)"></i>Locker</span><span><i class="o" style="background:var(--tempo)"></i>Tempo</span><span><i class="o" style="background:var(--thr)"></i>Schwelle</span><span><i class="o" style="background:var(--over)"></i>VO2max</span><span><i style="background:var(--b)"></i>Gym</span><span><i class="o" style="border:2px solid var(--thr)"></i>Geplant</span></div>`);
  redrawFocus?.();
}
slicer($("dist-pick"), [["d28", "4 Wochen"], ["d84", "12 Wochen"]], distKey, (k) => { distKey = k; distribution(); }); distribution();

// ---------------------------------------------------------------- Aktueller Block
function block() {
  const cur = D.blocks.find((b) => b.now), ahead = cur ? cur.keys.filter((k) => k.d >= T).slice(0, 4) : [];
  $("block").innerHTML = `<div>${cur ? `<p class="small">Block ${cur.n}, Woche ${cur.week} von ${cur.weeks}</p><h2>${esc(cur.name)}</h2><p class="goal">${esc(cur.goal)}</p>
  <div class="pips" aria-hidden="true">${[...Array(cur.weeks)].map((_, i) => `<i class="${i + 1 < cur.week ? "done" : i + 1 === cur.week ? "now" : ""}${cur.deload && Math.floor(diff(cur.deload, cur.from) / 7) === i ? " easy" : ""}"></i>`).join("")}</div>${cur.deload ? `<p class="small">Letzte Woche leichter, ab ${day(cur.deload)}</p>` : ""}` : "<h2>Kein Block geplant</h2>"}</div>
  ${ahead.length ? `<div><h3>Harte Einheiten im Block</h3><ul class="keys">${ahead.map((k) => `<li${k.over ? ' class="over"' : ""}><b>${cut1(k.n).filter(Boolean).slice(0, 2).join(" ")}</b><time>${wday(k.d)}</time></li>`).join("")}</ul></div>` : ""}
  <div><h3>Diese Woche</h3><ul class="days">${D.week.map((w) => `<li class="${w.d === T ? "today" : ""}" data-tip="${esc(w.items.map((x) => `${x.n}, ${x.min} min${x.done ? ", erledigt" : ""}`).join("|") || "Frei")}" data-d="${w.d}">${day(w.d, { weekday: "short" }).replace(".", "")}<div class="cell">${w.items.map((x) => `<i class="${x.k}${x.done ? " done" : x.past ? " miss" : ""}"></i>`).join("")}</div></li>`).join("")}</ul>
  <div class="weekline"><span>Rad <b>${hm(D.weekSum.h)}</b> von ${hm(D.weekSum.hPlan)} h</span><span>Gym <b>${D.weekSum.gym}</b> von ${D.weekSum.gymPlan}</span></div></div>`;
  $("block").querySelectorAll(".days li").forEach((n) => { n.addEventListener("pointermove", (e) => showTip(`<b>${wday(n.dataset.d)}</b>${n.dataset.tip.split("|").map(esc).join("<br>")}`, e)); n.addEventListener("pointerleave", hideTip); });
}
block();

// ---------------------------------------------------------------- Nächste drei: jede mit fünf Stufen zum Ausprobieren und Übernehmen
function nextCards() {
  $("next").innerHTML = D.next.map((s, i) => `<article class="glass card"><div class="when">${stamp(s.d)}</div><div class="lv-head" id="lvh-${i}"></div><div class="lv" id="lv-${i}"></div><div class="lv-body chart" id="lvb-${i}"></div><div id="lvg-${i}"></div>${s.d === T ? `<div class="fu-row" data-fuel="${s.d}|${s.kind === "ride" ? "Rad" : "Gym"}"></div>` : ""}</article>`).join("") || "<p>Im Kalender steht keine weitere Einheit.</p>";
  D.next.forEach((s, i) => {
    const show = (x) => {
      const main = x.steps.filter((q) => !q.ramp).sort((a, b) => b.lo - a.lo || b.sec - a.sec), work = main.filter((q) => q.lo >= Math.max(76, main[0].lo - 12)), sprint = s.type === "Z2" && work.length, calm = [...main].sort((a, b) => b.sec - a.sec)[0], key = sprint ? calm : work[0] || calm, [t, sub] = cut1(x.name);
      const w = key && (key.w[0] === key.w[1] ? `${key.w[0]}` : `${key.w[0]}–${key.w[1]}`), big = [[x.min, "min"], key && [w, work.length && !sprint ? `Watt, ${work.length} × ${dur(key.sec)}` : "Watt"], s.cap && x.n !== null && [`≤ ${s.cap}`, "Puls"]].filter(Boolean);
      $(`lvh-${i}`).innerHTML = `<h3>${t}${sub ? `<small>${sub}</small>` : ""}</h3><div class="big">${big.map(([v, k]) => `<div>${esc(v)}<small>${esc(k)}</small></div>`).join("")}</div>`;
      const sets = x.n === 0 && s.exercises.length ? s.exercises : x.sets; $(`lvb-${i}`).replaceChildren(); $(`lvg-${i}`).innerHTML = guideHtml(x.guide);
      if (x.steps.length) profile($(`lvb-${i}`), x.steps, `Aufbau ${x.name}`); else if (sets.length) $(`lvb-${i}`).innerHTML = `<ul class="sets">${sets.map((e) => `<li><span>${esc(e.name)}</span><b>${esc(e.text)}</b></li>`).join("")}</ul>`;
    };
    const L = { ...s.levels, rec: s.rec }; show(startLevel(L) || L.list[0]);
    levelBar($(`lv-${i}`), L, { onPick: show, custom: s.kind === "ride" && { key: s.id, day: s.d, indoor: s.indoor, ftp: D.athlete.ftp }, note: "Übernehmen geht in der Web-App.", onCommit: live && s.id != null ? async (lv) => { Object.assign(D, await live.commit(s.id, lv)); brief(); block(); nextCards(); distribution(); planTab.update(D.season); } : null });
  });
  if (fuelReady) fuelLines();
}
let fuelReady = false;                                          // Die Zeilen füllt fuelLines, sobald auch „Zuletzt“ steht
nextCards();

// ---------------------------------------------------------------- Zweiter Tab: alle Einheiten bis zum Rennen (#plan)
const planTab = seasonView($("season"), { items: D.season, today: T, ftp: D.athlete.ftp, gym: "#gym", note: "Übernehmen geht in der Web-App.",
  change: live && (async (op, e, arg) => { Object.assign(D, await live.change(e.id, op, arg)); brief(); block(); nextCards(); distribution(); return D.season; }) });
// Die Daten bleiben im Hintergrund in voller Breite stehen, damit Diagramme und 3D-Szenen ihre Größe behalten
const gymData = () => ({ items: D.season, log: D.gymLog || [], setup: D.gymSetup });
const redraw = (d) => { Object.assign(D, d); brief(); block(); nextCards(); distribution(); planTab.update(D.season); return gymData(); };
let gymTab = null;                                              // Dritter Tab, erst beim ersten Öffnen gebaut (fragt dann Hevy)
function view() {
  const v = { "#plan": "plan", "#gym": "gym" }[location.hash] || "data"; document.body.classList.toggle("plan-on", v !== "data"); $("plan-view").hidden = v !== "plan"; $("gym-view").hidden = v !== "gym";
  document.querySelectorAll(".views a").forEach((a) => (a.dataset.view === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (v === "gym") gymTab ? gymTab.update(gymData()) : (gymTab = strengthView($("strength"), { ...gymData(), today: T, note: "Übernehmen geht in der Web-App.", ...(live ? { savePlan: async (u, own) => redraw(await live.gymPlan(u.id, own)), saveSetup: async (s) => redraw(await live.gymSetup(s)) } : {}) }));
  if (v !== "data") scrollTo(0, 0); else if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
addEventListener("hashchange", view); view();

// ---------------------------------------------------------------- Letzte drei
$("last").innerHTML = D.last.map((s, i) => { const [t, sub] = cut1(s.name); return `<article class="glass card">
  <div class="top"><span class="when">${stamp(s.d)}</span><span class="result ${s.tone}">${IC[s.tone]}${esc(s.word)}</span></div><h3>${t}${sub ? `<small>${sub}</small>` : ""}</h3>
  ${s.trace ? `<div class="mini" id="trace-${i}"></div>` : s.did ? `<ul class="fill">${[...s.did].sort((a, b) => b.lower - a.lower).slice(0, 4).map((e) => `<li><span>${esc(e.name.replace(/ \(.+\)/, ""))}${e.lower && s.extra ? " (nicht geplant)" : ""}</span><b>${esc(e.text)}</b></li>`).join("")}</ul>` : ""}
  ${s.next ? `<p class="say">${esc(s.next)}</p>` : ""}
  <details><summary>Details</summary><p>${esc(s.headline)}</p><dl class="facts">${[...s.facts.map(([k, v]) => [k, v]), ...s.blocks.map((b) => [b.k, b.v])].map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>${s.extra && !s.did ? `<p>${esc(s.extra)}</p>` : ""}</details><div class="fu-row" data-fuel="${s.d}|${s.kind === "ride" ? "Rad" : "Gym"}"></div></article>`; }).join("");
D.last.forEach((s, i) => s.trace && ride($(`trace-${i}`), s, `Watt und Puls, ${s.name}`));

// ---------------------------------------------------------------- Verpflegung: eine Zeile in der Karte der Einheit, Eingabe und Nachtragen im Fenster
const saveFuel = live && (async (r, v) => { Object.assign(D, await live.fuel(r, v)); fuelLines(); return fuelOf(r.d, r.kind); });
function fuelOf(d, kind) { return D.fuel.find((x) => x.d === d && x.kind === kind); }
function fuelLines() {
  document.querySelectorAll("[data-fuel]").forEach((h) => fuelLine(h, fuelOf(...h.dataset.fuel.split("|")), saveFuel && ((r) => fuelSheet(D.fuel, saveFuel, r))));
  $("fuel-all").textContent = saveFuel ? fuelLabel(D.fuel) : "Verpflegung der letzten 14 Tage"; $("fuel-all").hidden = !D.fuel.some((r) => saveFuel || r.entry);
}
$("fuel-all").onclick = () => fuelSheet(D.fuel, saveFuel);
fuelLines(); fuelReady = true;

// ---------------------------------------------------------------- Weg nach Köln
const road = D.blocks.filter((b) => !b.past);
function pickBlock(n) {
  const b = road.find((x) => x.n === n); road.forEach((x) => $(`b-${x.n}`).setAttribute("aria-pressed", x.n === n));
  $("road-info").innerHTML = `<div><h3>${esc(b.name)}</h3><p>${esc(b.goal)}</p><p class="small">${day(b.from)} bis ${day(b.to)}${b.hours ? `, ${esc(b.hours)} Rad pro Woche` : ""}</p></div><ul class="tags">${b.core.map((c) => `<li>${rich(c)}</li>`).join("")}</ul>`;
}
$("road").innerHTML = road.map((b) => `<button id="b-${b.n}" style="--w:${b.weeks + 1.2};--p:${b.now ? clip(diff(T, b.from) / (diff(b.to, b.from) + 1)) * 100 : 0}%"><i></i><span>${esc(b.name)}</span><small>ab ${day(b.from)}</small></button>`).join("");
road.forEach((b) => { $(`b-${b.n}`).onclick = () => pickBlock(b.n); }); if (road.length) pickBlock((road.find((b) => b.now) || road[0]).n);

// ---------------------------------------------------------------- Leistung
$("s-profile").textContent = `90 Tage gegen Ziel, ${D.goal.ftp} W FTP`;
const pc = (v) => `${Math.round(v * 100)} %`;
radar($("c-profile"), D.radar.profile.map((a) => ({ ...a, short: a.is ? `${de(a.is)} W, ${pc(a.v)}` : "–", detail: a.is ? `${de(a.is)} von ${de(a.goal)} W, ${de(a.is / D.athlete.kg, 2)} W/kg, am ${day(a.d)}` : "keine Daten" })), "Leistungsprofil", Math.round(Math.max(222, Math.min(330, innerHeight * .26))));
// Lage unter den Radfahrern bei intervals.icu: Prozentrang → Stelle auf der Glocke
const zOf = (p) => { const q = Math.min(p, 1 - p), t = Math.sqrt(-2 * Math.log(q)), z = t - (2.30753 + .27061 * t) / (1 + .99229 * t + .04481 * t * t); return p < .5 ? -z : z; }, CO = D.cohort;
$("s-norm").textContent = `So viele von ${de(CO.n)} schlägst du`;
$("ranks").innerHTML = CO.marks.map((x) => `<li><span>${x.label}</span><b>${x.pct}<small>%</small></b><em>${de(x.v, x.dec)} ${x.unit}</em></li>`).join("");
bell($("c-norm"), CO.marks.map((x) => ({ z: zOf(x.pct / 100), label: x.label, tip: `<b>${x.label}: ${de(x.v, x.dec)} ${x.unit}</b>Besser als ${x.pct} von 100, ${CO.who} bei intervals.icu<br>Mitte der Gruppe: ${de(x.mid, x.dec)} ${x.unit}${x.k === "vo2" ? x.watch ? "<br>Dein Wert von der Uhr, die Gruppe aus der 5-min-Leistung geschätzt" : "<br>Aus der 5-min-Leistung geschätzt" : x.k === "s5" ? "<br>Bestwert der letzten 90 Tage" : ""}` })), "Vergleich mit anderen Radfahrern");
radar($("c-balance"), D.radar.balance.map((a) => ({ ...a, short: a.is, detail: `${a.is}, Ziel ${a.goal}: ${pc(a.v)}` })), "Balance");

const steps = [{ d: T, v: D.athlete.ftp }, ...D.goal.milestones.filter((m) => m.date > T).map((m) => ({ d: m.date, v: m.ftp, l: m.label }))], nextM = steps[1];
$("t-ftp").textContent = `FTP ${D.athlete.ftp} W, Weg zu ${D.goal.ftp} W`;
$("s-ftp").textContent = nextM ? `Nächste Station: ${nextM.v} W am ${longDay(nextM.d)}.` : "";
time($("c-ftp"), { from: shift(T, -120), to: D.goal.race.date, h: 280, yMin: 280, yMax: 340, unit: " W", dec: 0, label: "eFTP-Verlauf und Zielpfad",
  series: [{ name: "eFTP", color: "var(--a)", pts: D.days.map((x) => ({ d: x.d, v: x.eftp })) }, { name: "Zielpfad", color: "var(--b)", dash: "2 6", noEnd: true, pts: steps }],
  tipFor: (b) => `eFTP ${de(b.v)} W`,
  extra: (s, { X, Y, add }) => steps.forEach((p, i) => { if (!i) return; const o = add("circle", { cx: X(p.d), cy: Y(p.v), r: 5, fill: "var(--b)", stroke: "var(--paper)", "stroke-width": 2 }); add("text", { x: X(p.d) - (i === steps.length - 1 ? 0 : 0), y: Y(p.v) - 11, "text-anchor": i === steps.length - 1 ? "end" : "middle", class: "strong" }, de(p.v)); }) });
$("c-ftp").insertAdjacentHTML("beforeend", `<div class="legend"><span><i class="l" style="background:var(--a)"></i>eFTP aus intervals.icu</span><span><i class="o" style="background:var(--b)"></i>Zielpfad laut Winterplan</span></div>`);

const goalPts = D.radar.profile.map((p, i) => ({ s: [5, 60, 300, 1200, 3600][i], w: p.goal })), worst = D.radar.profile.reduce((a, b) => (b.v < a.v ? b : a));
$("t-curve").textContent = `Größte Lücke: ${worst.label}`;
$("s-curve").textContent = `${de(worst.is)} W statt ${de(worst.goal)} W.`;
curve($("c-curve"), { d90: D.curve.d90, d28: D.curve.d28, goal: goalPts }, "Leistungskurve");
$("c-curve").insertAdjacentHTML("beforeend", `<div class="legend"><span><i class="l" style="background:var(--a)"></i>90 Tage</span><span><i class="l" style="background:var(--a-soft)"></i>28 Tage</span><span><i class="l" style="background:var(--b)"></i>Zielprofil</span></div>`);

// ---------------------------------------------------------------- Körper: Gewicht und VO2max
if (kgN) {
  $("s-kg").textContent = `${de(kgN.v, 1)} kg am ${longDay(kgN.d)}.${kgGoal ? ` Mit ${D.goal.ftp} W und ${de(kgGoal.v, 1)} kg wären es ${de(D.goal.ftp / kgGoal.v, 2)} W/kg, heute ${de(D.athlete.ftp / D.athlete.kg, 2)}.` : ""}`;
  time($("c-kg"), { from: shift(D.body.kg[0].d, -7), to: D.goal.race.date, h: 220, yMin: 79, yMax: 85, unit: " kg", dec: 1, label: "Gewicht", series: [{ name: "Gewogen", color: "var(--a)", pts: D.body.kg, dots: true }, { name: "Ziel", color: "var(--b)", dash: "2 6", noEnd: true, pts: D.body.path }], tipFor: (b) => `${de(b.v, 1)} kg`, extra: (s, { X, Y, add }) => kgGoal && (add("circle", { cx: X(kgGoal.d), cy: Y(kgGoal.v), r: 5, fill: "var(--b)", stroke: "var(--paper)", "stroke-width": 2 }), add("text", { x: X(kgGoal.d), y: Y(kgGoal.v) - 11, "text-anchor": "middle", class: "strong" }, `${de(kgGoal.v, 1)} kg`)) });
  $("c-kg").insertAdjacentHTML("beforeend", `<div class="legend"><span><i class="l" style="background:var(--a)"></i>Gewogen (${D.body.kg.length} Werte seit Juni)</span><span><i class="o" style="background:var(--b)"></i>Zielpfad ab 11.01., 0,2 kg pro Woche</span></div>`);
}
if (D.body.vo2.length) {
  $("s-vo2").textContent = `${voW ? `${de(voW.v, 1)} am ${longDay(voW.d)}. ` : ""}Ziel ${D.goal.vo2} bis Köln.${D.body.vo2ride ? ` Auf dem Rad geschätzt ${de(D.body.vo2ride)}.` : ""} Apple rechnet seit Dezember anders, ältere Werte sind nicht vergleichbar.`;
  time($("c-vo2"), { from: D.body.vo2[0].d, to: D.goal.race.date, h: 220, dec: 1, label: "VO2max der Uhr mit Ziel", hoverAll: true, series: [{ color: "var(--a)", pts: voNew, dots: true }, { color: "#A9B4C0", pts: voOld, dots: true, noEnd: true }],
    tipFor: (b) => `VO2max ${de(b.v, 1)}${b.d < D.goal.vo2From ? "<br>Alte Berechnung der Uhr" : ""}`,
    extra: (s, { X, Y, m, add }) => { const x = X(D.goal.vo2From), gx = X(D.goal.race.date), gy = Y(D.goal.vo2);
      add("line", { x1: x, x2: x, y1: m.t, y2: 220 - m.b, stroke: "var(--b)", "stroke-dasharray": "2 5" }); add("text", { x: x + 6, y: m.t + 9 }, "Neue Berechnung");
      if (vo) add("line", { x1: X(voW?.d ?? T), x2: gx, y1: Y(vo), y2: gy, stroke: "var(--b)", "stroke-width": 2, "stroke-dasharray": "2 6", "stroke-linecap": "round" });
      if (vo && !voW) add("circle", { cx: X(T), cy: Y(vo), r: 4.5, fill: "var(--paper)", stroke: "var(--a)", "stroke-width": 2 });
      add("circle", { cx: gx, cy: gy, r: 5, fill: "var(--b)", stroke: "var(--paper)", "stroke-width": 2 }); add("text", { x: gx, y: gy - 11, "text-anchor": "end", class: "strong" }, `Ziel ${D.goal.vo2}`); } });
  $("c-vo2").insertAdjacentHTML("beforeend", `<div class="legend">${voW ? `<span><i class="l" style="background:var(--a)"></i>Uhr, ml/kg/min</span>` : `<span><i class="o" style="border:2px solid var(--a)"></i>Auf dem Rad geschätzt</span>`}<span><i class="l" style="background:#A9B4C0"></i>Uhr, alte Berechnung</span><span><i class="o" style="background:var(--b)"></i>Ziel</span></div>`);
}

// ---------------------------------------------------------------- Kraft
const MUS = { d7: "in den letzten 7 Tagen", w4: "pro Woche im Schnitt der letzten 4 Wochen", next: D.nextGym ? `geplant am ${wday(D.nextGym.d)}` : "geplant" };
let mode = "d7", figure = null; const musLevels = () => D.muscles.map((m) => Math.min(1, m[mode] / 12) ** .85);   // feste Skala: 12 Sätze = volles Blau, sonst sähen alle drei Ansichten gleich aus
const NOTE = { d7: "Je blauer, desto mehr Sätze in den letzten 7 Tagen", w4: "Je blauer, desto mehr Sätze pro Woche, Schnitt der letzten 4 Wochen", next: D.nextGym ? `Geplante Sätze für ${D.nextGym.n.split(" · ")[0]} am ${wday(D.nextGym.d)}` : "Kein Gym geplant" };
function muscles() {
  const max = Math.max(10, ...D.muscles.flatMap((m) => [m.d7, m.w4, m.next])), tot = [...D.muscles].sort((a, b) => b[mode] - a[mode]);
  const zero = D.muscles.filter((m) => m[mode] < 0.5).map((m) => m.label);
  $("body-lead").textContent = dots(`Am meisten: ${tot[0].label} und ${tot[1].label} ${MUS[mode]}.${zero.length ? ` Ohne Satz: ${zero.join(", ").replace(/, ([^,]+)$/, " und $1")}.` : ""}`);
  $("muscles").innerHTML = D.muscles.map((m, i) => `<button id="m-${m.k}" data-i="${i}"><span>${m.label}</span><span class="t"><i style="width:${m[mode] / max * 100}%"></i></span><em>${de(m[mode], m[mode] % 1 ? 1 : 0)}</em></button>`).join("");
  $("muscles").querySelectorAll("button").forEach((b) => { const on = () => figure?.highlight(+b.dataset.i), off = () => figure?.highlight(-1); b.onpointerenter = on; b.onfocus = on; b.onpointerleave = off; b.onblur = off; });
  figure?.setLevels(musLevels()); $("mus-note").textContent = dots(NOTE[mode]); callText();
}
// Beschriftung am Körper: vorn und hinten die Muskeln, die man dort sieht (Blender-Achsen)
const CALLS = [["shoulders", 0, [.205, -.02, 1.40]], ["chest", 0, [.10, -.12, 1.30]], ["biceps", 0, [.235, -.03, 1.18]], ["abs", 0, [.07, -.10, 1.08]], ["quads", 0, [.13, -.09, .70]], ["midback", 1, [.07, .10, 1.36]], ["triceps", 1, [.225, .05, 1.24]], ["lats", 1, [.11, .10, 1.16]], ["glutes", 1, [.10, .12, .92]], ["hams", 1, [.11, .08, .66]], ["calves", 1, [.09, .08, .34]]].map(([k, back, at]) => ({ m: D.muscles.find((q) => q.k === k), back, at }));
$("calls").innerHTML = `<svg>${CALLS.map(() => "<g><path/><circle r=\"3\"/></g>").join("")}</svg>${CALLS.map((c) => `<div class="call"><b></b><span>${c.m.label}</span></div>`).join("")}`;
const callEls = [...$("calls").querySelectorAll(".call")], callG = [...$("calls").querySelectorAll("g")];
function callText() { callEls.forEach((n, i) => { const v = CALLS[i].m[mode], t = `${de(v, v % 1 ? 1 : 0)}`, b = n.firstChild; if (b.textContent !== t) { b.textContent = t; n.classList.remove("flash"); void n.offsetWidth; n.classList.add("flash"); } n.classList.toggle("none", !v); }); }
document.querySelectorAll("[data-mus]").forEach((b) => { b.onclick = () => { mode = b.dataset.mus; document.querySelectorAll("[data-mus]").forEach((q) => q.setAttribute("aria-pressed", q.dataset.mus === mode)); muscles(); }; });
muscles();
const LC = ["var(--a)", "var(--b)"];
$("lifts").innerHTML = D.lifts.map((l) => { const two = l.lines.length > 1, n = (q) => { const p = q.pts.at(-1); return `<dd>${p ? de(p.v) : "–"} <small>kg, Ziel ${q.goal}${p ? `<br>${esc(p.t)}, ${day(p.d)}` : ""}</small></dd>`; };
  return `<div class="glass card${two ? " pair" : ""}"><b class="lt">${esc(l.label)}</b><dl>${l.lines.map((q, i) => `<div>${two ? `<dt><i style="background:${LC[i]}"></i>${esc(q.name)}</dt>` : `<dt class="sr">Geschätztes Maximum</dt>`}${n(q)}</div>`).join("")}</dl><div class="chart" id="lift-${l.key}"></div>${l.body ? `<p class="fine">Geschätztes Maximum für eine Wiederholung, mit ${de(l.body, 1)} kg Körpergewicht</p>` : ""}</div>`; }).join("");
D.lifts.forEach((l) => { const all = l.lines.flatMap((q) => q.pts); if (!all.length) return;
  time($(`lift-${l.key}`), { from: first, to: T, h: l.lines.length > 1 ? 170 : 130, unit: " kg", dec: 1, label: `Geschätztes Maximum ${l.label}`, ref: l.lines.length > 1 ? null : { v: l.lines[0].goal, label: "" }, series: l.lines.map((q, i) => ({ name: q.name, color: LC[i], pts: q.pts, dots: true })), tipFor: (b) => (l.lines.length > 1 ? l.lines.map((q) => { const p = q.pts.filter((x) => x.d <= b.d).at(-1); return p ? `${q.name}: ${p.t} (${day(p.d)}), ${de(p.v)} kg` : ""; }).filter(Boolean).join("<br>") : `${b.t}<br>Maximum ${de(b.v)} kg`) }); });

// ---------------------------------------------------------------- Verlauf
const roll = (k, n = 7) => D.days.map((x, i) => ({ d: x.d, v: i < n - 1 ? null : avg(D.days.slice(i - n + 1, i + 1).map((y) => y[k])) }));
let histKey = "84";
function history() {
  const rb = histKey[0] === "b" ? D.blocks.find((b) => `b${b.n}` === histKey) : null, from = rb ? rb.from : +histKey ? shift(T, -histKey) : first, to = rb && rb.to < T ? rb.to : T, notes = D.notes, base = { from, to, notes }, corr = (dec) => ({ k: 1, sd: true, dec });
  const serie = (k, color, dec) => [{ color, noLine: true, dots: true, pts: D.days.map((x) => ({ d: x.d, v: x[k] })), noEnd: true }, { color, noDots: true, pts: roll(k), name: "Ø 7 Tage" }].reverse();
  const last7 = (k) => avg(D.days.slice(-7).map((x) => x[k]));
  const tipOf = (k, u, dec) => (b) => { const x = D.days.find((y) => y.d === b.d); return `Tag: ${de(x?.[k], dec)}${u}<br>Ø 7 Tage: ${de(b.v, dec)}${u}`; };
  const cmp = (k, u, dec) => { const q = stat(D.days.filter((x) => x.d >= from && x.d <= to).map((x) => x[k])), v = last7(k); return `Ø 7 Tage ${de(v, dec)}${u}${q ? `, ${v > q.mean + q.sd ? "über" : v < q.mean - q.sd ? "unter" : "in"} deinem normalen Bereich (${de(q.mean - q.sd, dec)} bis ${de(q.mean + q.sd, dec)})` : ""}`; };
  $("s-rhr").textContent = cmp("rhr", "", 0); time($("c-rhr"), { ...base, stats: corr(0), series: serie("rhr", "var(--b)"), label: "Ruhepuls", tipFor: tipOf("rhr", "", 0) });
  $("s-hrv").textContent = cmp("hrv", " ms", 0); time($("c-hrv"), { ...base, stats: corr(0), series: serie("hrv", "var(--a)"), label: "HRV", tipFor: tipOf("hrv", " ms", 0) });
  $("s-sleep").textContent = cmp("sleep", " h", 1); time($("c-sleep"), { ...base, stats: corr(1), series: serie("sleep", "var(--a)"), label: "Schlaf", ref: { v: 7.5, label: "Ziel 7,5 h" }, tipFor: tipOf("sleep", " h", 1) });
  $("s-ready").textContent = cmp("ready", "", 0); time($("c-ready"), { ...base, stats: corr(0), series: serie("ready", "var(--a)"), yMax: 100, label: "Readiness", tipFor: tipOf("ready", "", 0) });
  const inR = D.days.filter((x) => x.d >= from && x.d <= to), sc = stat(inR.map((x) => x.ctl)), sa = stat(inR.map((x) => x.atl));
  $("s-load").textContent = `Fitness ${de(D.now.ctl)} (Ø ${de(sc.mean)}, Median ${de(sc.med)}). Ermüdung ${de(D.now.atl)} (Ø ${de(sa.mean)}, Median ${de(sa.med)}).`;
  time($("c-load"), { ...base, h: 230, endLabels: 92, label: "CTL und ATL", series: [{ name: "Fitness", color: "var(--a)", area: true, pts: D.days.map((x) => ({ d: x.d, v: x.ctl })) }, { name: "Ermüdung", color: "var(--b)", pts: D.days.map((x) => ({ d: x.d, v: x.atl })) }], tipFor: (b) => { const x = D.days.find((y) => y.d === b.d); return `Fitness ${de(x.ctl)}<br>Ermüdung ${de(x.atl)}<br>Form ${sign(x.ctl - x.atl)}<br>Load ${de(x.ride)} Rad, ${de(x.gym)} Gym`; } });
  const W = D.weeks.filter((w) => !w.ahead && shift(w.m, 6) >= from && w.m <= to), full = W.filter((w) => shift(w.m, 6) < T);
  $("s-weeks").textContent = `Ø ${de(avg(full.map((w) => w.ride + w.gym)))} Load, davon ${de(avg(full.map((w) => w.gym)))} im Gym.`;
  stack($("c-weeks"), { stats: stat(full.map((w) => w.ride + w.gym)), label: "Last pro Woche", colors: ["var(--a)", "var(--b)"], rows: W.map((w) => ({ label: day(w.m), parts: [w.ride, w.gym], tip: `<b>Woche ab ${day(w.m)}</b>Rad ${w.ride} (${w.rideN} Fahrten)<br>Gym ${w.gym} (${w.gymN} Einheiten)<br>Summe ${w.ride + w.gym}` })) });
  const z = W.reduce((a, w) => ({ e: a.e + w.easy, g: a.g + w.tempo, t: a.t + w.easy + w.tempo + w.thr + w.top }), { e: 0, g: 0, t: 0 });
  $("s-zones").textContent = `Ø ${de(avg(full.map((w) => w.h)), 1)} h pro Woche, ${z.t ? `${pc(z.e / z.t)} der Zeit locker, ${pc(z.g / z.t)} Tempo` : "–"}.`;
  stack($("c-zones"), { stats: stat(full.map((w) => w.h)), dec: 1, label: "Radstunden nach Intensität", colors: ["var(--base)", "var(--tempo)", "var(--thr)", "var(--over)", "var(--z0)"], rows: W.map((w) => ({ label: day(w.m), parts: [w.easy, w.tempo, w.thr, w.top, w.rest], tip: `<b>Woche ab ${day(w.m)}: ${de(w.h, 1)} h</b>Locker ${de(w.easy, 1)} h<br>Tempo ${de(w.tempo, 1)} h<br>Schwelle mit Sweet Spot ${de(w.thr, 1)} h<br>Über Schwelle ${de(w.top, 1)} h${w.rest > 0.1 ? `<br>Ohne Wattmesser ${de(w.rest, 1)} h` : ""}` })) });
}
slicer($("hist-pick"), [["28", "4 Wochen"], ["84", "12 Wochen"], ["0", "Seit Juni"]], histKey, (k) => { histKey = k; history(); });
history();
const leg = (id, items) => $(id).insertAdjacentHTML("afterend", `<div class="legend">${items.map(([c, l, k = ""]) => `<span><i class="${k}" style="background:${c}"></i>${l}</span>`).join("")}</div>`);
for (const k of ["rhr", "hrv", "sleep", "ready"]) leg(`c-${k}`, [["var(--a)", "normaler Bereich", "zone"], ["", "Mittel", "mean"], ["", "Median", "median"], ...(k === "sleep" ? [["", "Ziel 7,5 h", "goal"]] : [])]);
leg("c-weeks", [["var(--a)", "Rad"], ["var(--b)", "Gym"]]); leg("c-zones", [["var(--base)", "Locker"], ["var(--tempo)", "Tempo"], ["var(--thr)", "Schwelle"], ["var(--over)", "VO2max"], ["var(--z0)", "Ohne Wattmesser"]]);

// Puls gegen Watt: Trendlinie aus den 90 Tagen vor den letzten zwei Wochen
const cut = shift(T, -14), old = D.ef.filter((p) => p.d <= cut && p.d > shift(cut, -90)), recent = D.ef.filter((p) => p.d > cut);
if (old.length >= 5 && recent.length) {
  const mx = avg(old.map((p) => p.w)), my = avg(old.map((p) => p.hr)), b = old.reduce((a, p) => a + (p.w - mx) * (p.hr - my), 0) / old.reduce((a, p) => a + (p.w - mx) ** 2, 0), fit = { a: my - b * mx, b };
  const l = recent[recent.length - 1], up = Math.round(l.hr - (fit.a + fit.b * l.w));
  $("t-hr").textContent = up > 2 ? `Bei gleichen Watt schlägt das Herz ${up} Mal mehr pro Minute` : up < -2 ? `Bei gleichen Watt schlägt das Herz ${-up} Mal weniger pro Minute` : "Puls bei gleichen Watt wieder im üblichen Bereich";
  $("s-hr").textContent = `Letzte Fahrt (${day(l.d)}) gegen den Trend der 90 Tage davor.`;
  scatter($("c-hr"), { old, now: recent, fit }, "Puls gegen Watt");
  leg("c-hr", [["var(--a)", "90 Tage davor", "o"], ["var(--b)", "Letzte 14 Tage", "o"]]);
} else $("c-hr").closest("figure").hidden = true;

// ---------------------------------------------------------------- Fuß
const at = new Date(D.at);
$("stand").textContent = dots(`Datenstand ${at.toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })} Uhr aus intervals.icu und Hevy. Gewicht ${de(D.athlete.kg, 1)} kg vom ${D.athlete.kgDate ? day(D.athlete.kgDate) : "–"}.${D.gaps.length ? ` Gym vom ${D.gaps.map((g) => day(g.d)).join(", ")} hat in intervals.icu keine Last, hier zählt der Wert aus Hevy (${D.gaps.map((g) => g.load).join(", ")}).` : ""}${D.curve.missing.length ? ` Leistungskurve ohne die Fahrt vom ${D.curve.missing.map((d) => day(d)).join(", ")}.` : ""}`);

// ---------------------------------------------------------------- Trainingsfokus je Woche
const ROWS = [{ k: "gym", label: "Kraft", color: "--gym", what: "Zeit im Gym" }, { k: "base", label: "Grundlage", color: "--base", what: "bis 75 % FTP" }, { k: "thr", label: "Schwelle", color: "--thr", what: "84 bis 105 % FTP, mit Sweet Spot" }, { k: "vo2", label: "VO2max", color: "--over", what: "106 bis 150 % FTP" }, { k: "spr", label: "Sprint", color: "--over", what: "über 150 % FTP" }];
const mins = (n) => (n >= 60 ? `${hm(n / 60)} h` : `${n} min`), isPart = (w) => !w.ahead && shift(w.m, 6) >= T, val = (w, k) => w.focus[k] + (w.plan?.[k] || 0);
let FW = [], fmax = [];
// Wochen des gewählten Zeitraums. Volle Höhe = stärkste Woche der letzten 12 Wochen, damit sich Zeiträume vergleichen lassen.
function focusWeeks() {
  const R = rangeOf(distKey), old = rangeOf("d84").from; FW = D.weeks.filter((w) => w.m >= R.from && w.m <= R.to && (!w.ahead || w.plan));
  fmax = ROWS.map((r) => Math.max(1, ...D.weeks.filter((w) => w.m >= old).map((w) => val(w, r.k)), ...FW.map((w) => val(w, r.k))));
  const done = FW.filter((w) => !w.ahead), s = ROWS.map((r, j) => ({ r, v: avg(done.map((w) => w.focus[r.k] / fmax[j])) || 0 })).slice(1).sort((a, b) => b.v - a.v)[0];
  $("s-focus").textContent = `${s.v > .3 ? `Vor allem ${s.r.label}. ` : ""}Volle Höhe = stärkste der letzten 12 Wochen${FW.some((w) => w.ahead) ? ", blass = geplant" : ""}.`;
}
// Hinweise beim Drüberfahren: Block, ganze Woche oder ganze Kategorie. Vergleich immer mit den vier Wochen davor.
const before = (w, k) => { const i = D.weeks.indexOf(w), xs = D.weeks.slice(Math.max(0, i - 4), i); return xs.length ? Math.round(avg(xs.map((x) => val(x, k)))) : null; }, prev = (w) => D.weeks[D.weeks.indexOf(w) - 1];
const weekName = (w) => (isPart(w) ? "Diese Woche" : `Woche ab ${day(w.m)}`), tipRow = (n, v, c) => `<tr><th>${c ? `<i style="background:var(${c})"></i>` : ""}${n}</th><td>${v}</td></tr>`, minsOr = (n) => (n == null ? "–" : mins(n));
function blockTip(w, r, j) {
  const p = w.plan?.[r.k] || 0, l = prev(w);
  return `<b>${r.label}: ${mins(val(w, r.k))}</b>${weekName(w)}${w.name ? `, ${w.name}` : ""}${w.ahead ? ", geplant" : p ? `, davon ${mins(p)} noch geplant` : ""}<table>${l ? tipRow("Woche davor", mins(val(l, r.k))) : ""}${tipRow("Ø 4 Wochen davor", minsOr(before(w, r.k)))}${tipRow("Stärkste Woche", mins(fmax[j]))}</table>${j && w.rest > .1 ? `Dazu ${de(w.rest, 1)} h ohne Wattmesser` : ""}`;
}
function weekTip(w) {
  const open = w.plan && !w.ahead && ROWS.some((r) => w.plan[r.k] > 0);
  return `<b>${weekName(w)}${w.name ? `: ${w.name}` : ""}</b>${w.ahead ? "Geplant" : `${isPart(w) ? "Bisher " : ""}${de(w.h, 1)} h Rad, ${w.gymN}x Gym, Load ${w.ride + w.gym}`}<table><tr class="h"><th></th><td>${open ? "mit Plan" : "Woche"}</td><td>Ø 4 davor</td></tr>${ROWS.map((r) => `<tr><th><i style="background:var(${r.color})"></i>${r.label}</th><td>${mins(val(w, r.k))}</td><td>${minsOr(before(w, r.k))}</td></tr>`).join("")}</table>`;
}
function rowTip(r, j) {
  const k = D.weeks.findIndex(isPart), w = D.weeks[k], l = prev(w), p = w.plan?.[r.k] || 0, xs = D.weeks.slice(Math.max(0, k - 11), k + 1), best = xs.reduce((a, x) => (val(x, r.k) > val(a, r.k) ? x : a)), top = Math.max(1, val(best, r.k));
  return `<b>${r.label}</b>${r.what}<span class="mini" aria-hidden="true">${xs.map((x) => `<i style="height:${Math.max(2, val(x, r.k) / top * 34)}px;background:var(${x === w ? "--a" : "--z0"})"></i>`).join("")}</span><table>${tipRow("Diese Woche", mins(val(w, r.k)))}${p ? tipRow("davon noch geplant", mins(p)) : ""}${l ? tipRow("Letzte Woche", mins(val(l, r.k))) : ""}${tipRow("Ø 4 Wochen davor", minsOr(before(w, r.k)))}${tipRow(`Stärkste, ab ${day(best.m)}`, mins(val(best, r.k)))}</table>`;
}
const focusTip = ({ i, j }, e) => {
  showTip(i == null ? rowTip(ROWS[j], j) : j == null ? weekTip(FW[i]) : blockTip(FW[i], ROWS[j], j), e);
  // Neben die Karte, auf dem Handy darüber, damit die Blöcke frei bleiben
  const t = $("tip"), c = $("focus").closest("figure").getBoundingClientRect(), f = $("focus").getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight, side = c.left > w + 20;
  const x = side ? c.left - w - 10 : Math.max(8, (innerWidth - w) / 2), y = side ? Math.min(innerHeight - h - 8, Math.max(8, f.top + 20)) : Math.max(64, f.top - h + 8);
  t.style.transform = `translate(${x}px,${y}px)`;
};
const focusTable = () => `<table><tr><th>Woche ab</th><th>Schwerpunkt</th>${ROWS.map((r) => `<th>${r.label}</th>`).join("")}</tr>${FW.map((w) => `<tr><td>${day(w.m)}${w.ahead ? " (geplant)" : ""}</td><td>${w.name || ""}</td>${ROWS.map((r) => `<td>${val(w, r.k)} min</td>`).join("")}</tr>`).join("")}</table>`;
focusWeeks();

// ---------------------------------------------------------------- 3D zuletzt, damit alles andere auch ohne WebGL steht
const num = (x) => de(x, x % 1 ? 1 : 0);
(async () => { try {
  const [THREE, { focus3d }] = await Promise.all([import("./vendor/three.module.min.js"), import("./focus3d.js")]);
  let scene = null; const F = $("focus");
  redrawFocus = () => { focusWeeks(); scene?.destroy(); F.replaceChildren();
    scene = focus3d(THREE, F, { max: fmax, weeks: FW.map((w) => ({ label: day(w.m), name: w.name, now: isPart(w), v: Object.fromEntries(ROWS.map((r) => [r.k, val(w, r.k)])), part: isPart(w), ahead: !!w.ahead })), rows: ROWS, onHover: (p, e) => (p ? focusTip(p, e) : hideTip()) });
    F.insertAdjacentHTML("beforeend", `<div class="sr">${focusTable()}</div>`); };
  redrawFocus();
} catch (e) { console.warn("3D-Blöcke nicht verfügbar:", e); redrawFocus = () => { focusWeeks(); $("focus").innerHTML = focusTable(); }; $("focus").classList.add("flat"); redrawFocus(); } })();

function callouts(yaw, point) {
  const C = $("cyber"), S = $("calls"), c = Math.cos(yaw * Math.PI / 180), W = S.clientWidth, ox = C.offsetLeft, oy = C.offsetTop;
  for (const back of [0, 1]) { const show = clip((back ? -c : c) * 2.4 - 1.2); let y = -99; CALLS.forEach((k, i) => { if (k.back !== back) return; const n = callEls[i], g = callG[i]; n.style.opacity = g.style.opacity = show; if (!show) return;
    const p = point(k.at), e = point([back ? .43 : .43, 0, k.at[2]]), ax = p.x + ox, ay = p.y + oy, side = back ? -1 : 1, w = n.offsetWidth, lx = side > 0 ? Math.min(W - w + 40, e.x + ox + 6) : Math.max(-40, e.x + ox - 6 - w); y = Math.max(y + 48, ay - 16);
    n.classList.toggle("left", side < 0); n.style.transform = `translate(${lx.toFixed(1)}px,${y.toFixed(1)}px)`; const sx = side > 0 ? lx - 5 : lx + w + 5; g.children[0].setAttribute("d", `M${sx.toFixed(1)},${(y + 13).toFixed(1)}h${-side * 8}L${ax.toFixed(1)},${ay.toFixed(1)}`); g.children[1].setAttribute("cx", ax); g.children[1].setAttribute("cy", ay); }); }
}
const wires = $("wires"), slotEls = [...document.querySelectorAll(".slot")]; let wired = "";
wires.innerHTML = SLOTS.map(() => `<g><path/><circle r="3.500"/><circle class="o" r="9"/></g>`).join("");
function wire(yaw, point, zoom) {
  const H = $("top").getBoundingClientRect(), C = $("cyber").getBoundingClientRect(), key = `${yaw.toFixed(2)}|${zoom.toFixed(3)}|${H.width | 0}|${C.left | 0}|${(C.top - H.top) | 0}|${C.height | 0}`; if (key === wired) return; wired = key; callouts(yaw, point);
  const narrow = innerWidth <= 1080; wires.style.display = narrow ? "none" : ""; if (narrow) return;
  SLOTS.forEach((x, i) => { const r = slotEls[i].getBoundingClientRect(), a = point(x.at), ax = a.x + C.left - H.left, ay = a.y + C.top - H.top, sx = r.right - H.left, sy = r.top + r.height / 2 - H.top, bend = Math.min(ax - 14, Math.max(sx + 24, ax - Math.abs(ay - sy) - 12)), g = wires.children[i];
    g.children[0].setAttribute("d", `M${sx},${sy}H${bend.toFixed(1)}L${ax.toFixed(1)},${ay.toFixed(1)}`); for (const c of [g.children[1], g.children[2]]) { c.setAttribute("cx", ax); c.setAttribute("cy", ay); } g.style.opacity = clip(Math.cos(yaw * Math.PI / 180) * 1.6) * (slotEls[i].getAttribute("aria-pressed") === "true" ? 1 : 1 - zoom); });
}
try {
  const { cyber } = await import("./cyber.js");
  figure = await cyber($("cyber"), { levels: musLevels(), rhr: rh?.rhr || 55, ready: clip((ready ?? 70) / 100), image: live?.image, onYaw: wire, onHover: (i, e) => { document.querySelectorAll("#muscles button").forEach((b, k) => b.classList.toggle("on", k === i)); if (i < 0) hideTip(); else showTip(`<b>${D.muscles[i].label}</b>${num(D.muscles[i][mode])} Sätze ${MUS[mode]}`, e); } });
  const zoomTo = (n) => { slotEls.forEach((b, k) => b.setAttribute("aria-pressed", k === n)); $("cyber").classList.toggle("near", n >= 0); figure.look(n < 0 ? null : SLOTS[n].at, n < 0 ? 1 : SLOTS[n].z); if (n >= 0) $("turn").textContent = "Rückseite"; };
  slotEls.forEach((b, k) => { b.onclick = () => zoomTo(b.getAttribute("aria-pressed") === "true" ? -1 : k); }); addEventListener("keydown", (e) => e.key === "Escape" && zoomTo(-1));
  $("turn").onclick = () => { zoomTo(-1); figure.face(!figure.back); $("turn").textContent = figure.back ? "Vorderseite" : "Rückseite"; };
} catch (e) { console.warn("Körper nur als Standbild:", e); const img = new Image(); img.alt = ""; $("cyber").replaceChildren(img); if (live) live.image("still").then((b) => { img.src = URL.createObjectURL(b); }).catch(() => img.remove()); else img.src = "body-img/still.webp"; $("turn").hidden = true; wires.style.display = "none"; $("calls").hidden = true; document.querySelector(".pick .seg").hidden = true; }

// Bleibt das Dashboard offen (Desktop-App, zweiter Bildschirm), holt es sich von selbst frische Daten:
// beim Zurückkehren nach 10 min, sonst nach 30 min ohne Eingabe. Nie, während Check-in, eine Stufe oder die Verpflegung offen ist.
if (live) {
  const born = Date.now(); let touched = born; const old = (min) => Date.now() - born > min * 6e4, open = () => document.querySelector("#checkin [data-k], [id^=lv-] .lv-go, .sp-panel, .sp-bar, .cu-dlg, .fu-dlg");
  const fresh = () => { if (!document.hidden && navigator.onLine && !open() && !gymTab?.busy()) location.reload(); };
  for (const e of ["pointerdown", "wheel", "keydown"]) addEventListener(e, () => { touched = Date.now(); }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (old(10)) fresh(); });
  setInterval(() => { if (old(30) && Date.now() - touched > 6e5) fresh(); }, 6e4);
  live.autoUpdate("../sw.js", () => !!open() || !!gymTab?.busy());                                       // neue Version: gleich beim Öffnen oder Zurückkehren
}
