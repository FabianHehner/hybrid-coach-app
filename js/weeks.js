// Schmaler Wochenüberblick neben der Figur (Dashboard) und auf „Heute“ über der Einheit (App): Load als Balken, Radstunden darunter.
// Sechs Wochen zurück, weil die Fitness (CTL) mit 42 Tagen rechnet, dazu diese Woche und die nächsten drei aus dem Plan.
import { seasonItems, dayOf, shift, monday, isGym, CAMP } from "./season.js";
import { BLOCKS } from "./config.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const de = (x, n = 0) => x.toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n }), dm = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
const sum = (xs, f) => xs.reduce((t, x) => t + (f(x) || 0), 0), isRide = (a) => /Ride/.test(a.type || "");

// did = gefahren und gehoben, plan = was ab heute noch offen ist. Verschobenes zählt am neuen Tag, Gestrichenes und Verpasstes nicht.
export function weekLoads({ events, items, acts, today, back = 6, ahead = 3 }) {
  const plan = (items || seasonItems(events, acts, today)).filter((e) => !e.off && !e.done && !e.missed && dayOf(e) >= today), now = monday(today);
  return [...Array(back + 1 + ahead)].map((_, i) => {
    const m = shift(now, (i - back) * 7), z = shift(m, 6), inW = (x) => dayOf(x) >= m && dayOf(x) <= z, a = acts.filter(inW), p = plan.filter(inW);
    const part = (xs, sec) => ({ h: sum(xs.filter((x) => !isGym(x) && (sec || isRide(x))), (x) => x.moving_time) / 3600, load: Math.round(sum(xs, (x) => x.icu_training_load)), gym: xs.filter(isGym).length });
    return { m, z, when: i < back ? "past" : i === back ? "now" : "next", did: part(a), plan: part(p, true), easy: BLOCKS.some((b) => b.deload && monday(b.deload) === m), pause: BLOCKS.some((b) => b.pause === m), camp: CAMP.from === m };
  });
}

const hours = (h) => de(h, h < 9.95 ? 1 : 0);                 // ab 10 h ohne Komma, sonst stoßen die Zahlen auf dem Handy zusammen
const gymN = (n) => (n ? `, ${n}× Gym` : "");
function say(w) {
  const h = w.did.h + w.plan.h, load = w.did.load + w.plan.load, tag = w.easy ? ", Entlastung" : w.pause ? ", kurze Pause" : w.camp ? ", Camp" : "";
  if (w.when === "now") return `<b>Diese Woche ${de(w.did.h, 1)} von ${de(h, 1)} h</b>, Load ${w.did.load} von ${load}${tag}`;
  return `<b>${dm(w.m)} bis ${dm(w.z)}: ${de(h, 1)} h</b>${gymN(w.did.gym + w.plan.gym)}, Load ${w.when === "next" ? "etwa " : ""}${load}${tag}`;
}

export function weeksView(host, rows) {
  const all = (w) => w.did.load + w.plan.load, top = Math.max(1, ...rows.map(all)), now = rows.find((w) => w.when === "now"), pct = (v) => (v / top * 100).toFixed(1);
  host.innerHTML = `<p class="wk-say" aria-live="polite">${say(now)}</p><div class="wk-grid"><div class="wk-key" aria-hidden="true"><span>Load</span><i></i><span>Rad h</span><span>ab</span></div>${rows.map((w, i) =>
    `<button type="button" class="wk-col wk-${w.when}" data-i="${i}" aria-label="${esc(say(w).replace(/<[^>]+>/g, ""))}"><span class="wk-l">${all(w)}</span><span class="wk-bar">${w.plan.load ? `<i class="plan" style="height:${pct(w.plan.load)}%"></i>` : ""}${w.did.load ? `<i class="did" style="height:${pct(w.did.load)}%"></i>` : ""}</span><b>${hours(w.did.h + w.plan.h)}</b><span class="wk-d">${(!i && +w.m.slice(8, 10) < 10) || (i && w.m.slice(5, 7) !== rows[i - 1].m.slice(5, 7)) ? `${+w.m.slice(8, 10)}.${+w.m.slice(5, 7)}.` : `${w.m.slice(8, 10)}.`}</span></button>`).join("")}</div>`;
  const p = host.querySelector(".wk-say"), set = (w) => { p.innerHTML = say(w || now); };
  host.querySelectorAll(".wk-col").forEach((b) => { const w = rows[+b.dataset.i]; b.onpointerenter = b.onfocus = b.onclick = () => set(w); b.onblur = () => set(); b.onpointerleave = (e) => { if (e.pointerType === "mouse") set(); }; });
}
