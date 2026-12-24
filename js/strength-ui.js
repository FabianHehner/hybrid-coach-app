// Tab „Kraft“: nächste Gym-Einheiten bearbeiten und nach Hevy schicken, Progression ansehen, eigene Übungen festlegen.
// Gerechnet wird in strength.js, geschrieben über commit.js (Kalender) und hevy.js (Hevy). Aussehen: season.css.
// Auf dem Handy (compact) nur die nächste Einheit: Übung tauschen, Werte ändern, nach Hevy.
import { units, planText, hints, swaps, routine, suggest, lastOf, setsText, catalogOf, setupFor, phaseOf, PHASES, GROUP, de } from "./strength.js";
import { connected, setHevyKey, hevyKey, testHevy, inHevy, push, sig, templates } from "./hevy.js";
import { BLOCKS } from "./config.js";
import { gymType } from "./rules.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const D = (d, o) => new Date(d + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "UTC", ...o });
const long = (d) => D(d, { weekday: "long", day: "numeric", month: "long" }), dm = (d) => D(d, { day: "numeric", month: "numeric" });
const rpe = (t) => (t[0] === t[1] ? de(t[0]) : `${de(t[0])} bis ${de(t[1])}`);
const num = (s) => { const n = parseFloat(String(s).replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : null; };
const value = (q) => `${q.sets}×${q.reps}${q.kg ? ` <small>${q.x.bw ? "+" : ""}${de(q.kg)}</small>` : ""}`;

// cfg: { items, log, setup, today, compact, savePlan?(unit, own|null) → Promise<{items, log, setup}>, saveSetup?(setup) → …, note }
export function strengthView(host, cfg) {
  let { items, log, setup } = cfg, busy = "", err = {}, ok = {}, show = {}, remote = null, remoteErr = "", tmp = null, all = null, ph = null; const draft = {}, { today, compact } = cfg;
  const cat = () => catalogOf(tmp || setup), find = (k) => cat().find((x) => x.k === k);
  // Bis zum Ende des nächsten Blocks, mindestens sechs Wochen
  const now = BLOCKS.findIndex((b) => today <= b.to), to = (BLOCKS[now + 1] || BLOCKS.at(-1)).to;
  // Deine Übungen gelten je Phase des Plans: die laufende und die nächste lassen sich ändern
  const phNow = phaseOf(today), phNext = PHASES.find((p) => p.from > today); ph = phNow.from;
  const pick = () => setupFor(tmp || setup, ph), found = () => swaps(setupFor(setup, today), log, (h) => gymType({ start_date_local: h.date_local, name: h.title }, items), cat());
  let us = []; const calc = () => { us = units({ items, hevy: log, today, setup, to }); }; calc();
  const next = (k) => us.find((u) => u.kind === k), shown = (k) => us.find((u) => u.kind === k && u.ext === show[k]) || next(k), listOf = (u) => draft[u.ext] || u.items, dirty = (u) => !!draft[u.ext];

  // Was steht gerade in Hevy? Einmal beim Öffnen und nach jedem Schreiben gefragt
  async function peek() { if (!connected()) return; try { remote = await inHevy(); remoteErr = ""; } catch (e) { remote = null; remoteErr = e.message; } draw(); }

  // ---- Auswahl: erst derselbe Platz, dann alles andere
  const options = (x, taken) => { const c = cat(), free = (q) => q.k === x.k || !taken.includes(q.k), g = c.filter((q) => q.g === x.g && free(q)), o = c.filter((q) => q.g !== x.g && free(q)), op = (q) => `<option value="${q.k}"${q.k === x.k ? " selected" : ""}>${esc(q.name)}</option>`;
    return `<optgroup label="${GROUP[x.g]}">${g.map(op).join("")}</optgroup>${Object.entries(GROUP).filter(([k]) => k !== x.g).map(([k, l]) => { const xs = o.filter((q) => q.g === k); return xs.length ? `<optgroup label="${l}">${xs.map(op).join("")}</optgroup>` : ""; }).join("")}`; };
  const adder = (taken, attr) => `<select class="st-add" ${attr} aria-label="Übung hinzufügen"><option value="">+ Übung</option>${Object.entries(GROUP).map(([k, l]) => { const xs = cat().filter((q) => q.g === k && !taken.includes(q.k)); return xs.length ? `<optgroup label="${l}">${xs.map((q) => `<option value="${q.k}">${esc(q.name)}</option>`).join("")}</optgroup>` : ""; }).join("")}</select>`;

  // ---- 1 · Einheit
  const state = (u) => { const first = us.find((q) => q.kind === u.kind) === u, there = remote?.[`Gym ${u.kind}`], same = there && there === sig(routine(u, listOf(u)));
    return { first, same, there: !!there, cal: u.state !== "auto" }; };
  function unitHtml(u) {
    const xs = listOf(u), st = state(u), taken = xs.map((q) => q.x.k), warn = hints(u, xs, items), n = xs.reduce((t, q) => t + q.sets, 0), dis = busy ? "disabled" : "";
    const line = dirty(u) ? "Geändert, noch nicht gespeichert" : u.state === "own" ? `Deine Fassung${st.first && connected() && remote ? (st.same ? ", steht in Hevy" : ", noch nicht in Hevy") : ", steht im Kalender"}` : u.state === "level" ? `Stufe aus dem Kalender${st.first && remote && !st.same ? ", noch nicht in Hevy" : ""}` : st.first && st.same ? "Mein Vorschlag, steht in Hevy" : "Mein Vorschlag, noch nicht übernommen";
    const can = cfg.savePlan, go = st.first && connected(), need = dirty(u) || u.state === "auto" || (go && !st.same);
    return `<article class="st-unit" data-unit="${esc(u.ext)}"><header><h3>Gym ${u.kind}<small>${long(u.d)}</small></h3><p>${u.deload ? "Entlastung, " : u.upper ? "Nur Oberkörper, " : ""}RPE ${rpe(u.target)}, ${n} Sätze</p><p class="st-state${dirty(u) ? " on" : ""}">${line}</p></header>
      <ul class="st-list">${xs.map((q, i) => `<li><select data-swap="${i}" aria-label="Übung ${i + 1}" ${dis}>${options(q.x, taken)}</select>
        <span class="st-num"><input type="text" inputmode="numeric" data-f="sets" data-i="${i}" value="${q.sets}" aria-label="Sätze ${esc(q.x.name)}" ${dis}><i>×</i><input type="text" inputmode="numeric" data-f="reps" data-i="${i}" value="${q.reps}" aria-label="Wiederholungen ${esc(q.x.name)}" ${dis}>${q.x.t === "jump" ? "<em></em>" : `<em><input type="text" inputmode="decimal" data-f="kg" data-i="${i}" value="${q.kg == null ? "" : de(q.kg)}" placeholder="?" aria-label="${q.x.bw ? "Zusatzgewicht" : "Kilogramm"} ${esc(q.x.name)}" ${dis}>${q.x.bw ? "extra" : "kg"}</em>`}</span>
        ${compact ? "" : `<span class="st-row"><button type="button" data-up="${i}" aria-label="${esc(q.x.name)} nach oben" ${i && !busy ? "" : "disabled"}>↑</button><button type="button" data-del="${i}" aria-label="${esc(q.x.name)} entfernen" ${dis}>×</button></span>`}
        <p>${esc(q.edit ? `Selbst gesetzt. Vorschlag: ${q.s.reps} Wdh${q.s.kg ? ` mit ${de(q.s.kg)} kg` : ""}.` : q.s.why)}${q.last && q.x.t !== "jump" ? `<span>${dm(q.last.d)} ${setsText(q.last.sets, q.x)}</span>` : ""}</p></li>`).join("")}</ul>
      ${compact ? "" : `<div class="st-more">${adder(taken, "data-add")}<button type="button" data-find ${dis}>Andere Übung aus Hevy</button></div><div class="st-find" data-findbox hidden></div>`}
      ${warn.map((t) => `<p class="lv-warn">${esc(t)}</p>`).join("")}${err[u.ext] ? `<p class="lv-warn">${esc(err[u.ext])}</p>` : ""}
      <footer>${!can ? `<p class="lv-note">${esc(cfg.note || "")}</p>` : `${need ? `<button type="button" class="lv-go" data-save ${dis}>${busy === u.ext ? "Schreibe …" : go ? (dirty(u) || u.state === "auto" ? "Übernehmen und nach Hevy" : "Nach Hevy") : "In den Kalender übernehmen"}</button>` : ""}
        ${dirty(u) ? `<button type="button" class="st-sub" data-undo ${dis}>Änderungen verwerfen</button>` : u.state === "own" ? `<button type="button" class="st-sub" data-reset ${dis}>Zurück zum Vorschlag</button>` : ""}
        ${ok[u.ext] && !dirty(u) ? `<p class="lv-note" role="status">${esc(ok[u.ext])}</p>` : !st.first ? `<p class="lv-note">Nach Hevy kommt sie, wenn sie als nächstes Gym ${u.kind} dran ist.</p>` : ""}`}</footer></article>`;
  }

  // ---- 2 · Progression
  function progress(k) {
    const xs = us.filter((u) => u.kind === k), keys = [...new Set([...xs.filter((u) => !u.deload).reverse(), ...xs].flatMap((u) => listOf(u).map((q) => q.x.k)))].filter((q) => find(q)?.t !== "jump"); if (!xs.length) return "";
    const rule = (x) => { const r = xs.filter((u) => !u.deload).flatMap(listOf).findLast((q) => q.x.k === x.k)?.r || x.r; return `${r[0]}–${r[1]} Wdh${x.step ? `, dann +${de(x.step)} kg` : ""}`; };
    return `<div class="st-scroll"><table class="st-prog"><caption>Gym ${k}</caption><thead><tr><th scope="col">Übung</th><th scope="col">Zuletzt</th>${xs.map((u) => `<th scope="col" class="${u.deload ? "light" : ""}${u === shown(k) ? " on" : ""}"><button type="button" data-show="${esc(u.ext)}" data-k="${k}" aria-label="Gym ${k} am ${long(u.d)} bearbeiten">${dm(u.d)}<small>${u.deload ? "Entlastung" : `RPE ${u.target[0] === u.target[1] ? de(u.target[0]) : `${de(u.target[0])}–${de(u.target[1])}`}`}</small></button></th>`).join("")}</tr></thead>
      <tbody>${keys.map((q) => { const x = find(q), l = lastOf(x, log); let prev = l ? Math.max(...l.sets.map((s) => s.kg)) : null;
        return `<tr><th scope="row">${esc(x.name)}<small>${rule(x)}</small></th><td>${l ? setsText(l.sets, x).replace(/, (.*) kg$/, " <small>$1</small>") : "–"}</td>${xs.map((u) => { const it = listOf(u).find((w) => w.x.k === q); if (!it) return `<td class="${u.deload ? "light" : ""}">–</td>`; const up = !u.deload && it.kg != null && prev != null && it.kg > prev; if (!u.deload && it.kg != null) prev = it.kg; return `<td class="${u.deload ? "light" : ""}${up ? " up" : ""}">${value(it)}</td>`; }).join("")}</tr>`; }).join("")}</tbody></table></div>`;
  }

  // ---- 3 · Deine Übungen
  function setupHtml() {
    const s = pick(), hint = tmp || ph !== phNow.from ? [] : found();
    const col = (k) => `<div><h3>Gym ${k}</h3><ul class="st-pick">${s[k].map(([q, n], i) => { const x = find(q); return x ? `<li><span>${GROUP[x.g]}</span><select data-set="${k}" data-i="${i}" aria-label="${GROUP[x.g]} in Gym ${k}">${options(x, s[k].map(([z]) => z))}</select><label><input type="text" inputmode="numeric" data-setn="${k}" data-i="${i}" value="${n}" aria-label="Sätze ${esc(x.name)}">Sätze</label><button type="button" data-setdel="${k}" data-i="${i}" aria-label="${esc(x.name)} aus Gym ${k} entfernen">×</button></li>` : ""; }).join("")}</ul>${adder(s[k].map(([z]) => z), `data-setadd="${k}"`)}</div>`;
    return `<section class="st-setup"><h2>Deine Übungen</h2><p class="st-lead">Aus dieser Auswahl baue ich jede kommende Einheit. Ein Tausch oben gilt nur für den einen Tag, hier gilt er für den ganzen Abschnitt.</p>
      ${phNext ? `<div class="st-phase" role="group" aria-label="Abschnitt">${[phNow, phNext].map((p, i) => `<button type="button" data-ph="${p.from}" aria-pressed="${p.from === ph}">${i ? `Ab ${dm(p.from)}` : "Jetzt"}</button>`).join("")}</div>` : ""}
      ${hint.map((h, i) => `<p class="st-hint">Am ${dm(h.d)} hast du in Gym ${h.kind} ${esc(h.to.name)} statt ${esc(h.from.name)} gemacht. <button type="button" data-take="${i}">Immer so planen</button></p>`).join("")}
      <div class="st-two">${col("A")}${col("B")}</div>
      ${err.setup ? `<p class="lv-warn">${esc(err.setup)}</p>` : ""}${tmp ? `<footer>${cfg.saveSetup ? `<button type="button" class="lv-go" data-setsave ${busy ? "disabled" : ""}>${busy === "setup" ? "Speichere …" : "Auswahl speichern"}</button>` : `<p class="lv-note">${esc(cfg.note || "")}</p>`}<button type="button" class="st-sub" data-setundo>Verwerfen</button></footer>` : ok.setup ? `<p class="lv-note" role="status">${esc(ok.setup)}</p>` : ""}</section>`;
  }

  function hevyBar() {
    if (!cfg.savePlan) return "";
    if (connected()) return remoteErr ? `<p class="st-hevy"><span>Hevy antwortet nicht: ${esc(remoteErr)}.</span><button type="button" data-hx>Key neu eingeben</button></p>` : compact ? "" : `<p class="st-hevy"><span>Mit Hevy verbunden. Deine Einheiten liegen dort im Ordner „Hybrid Coach“ als „Gym A“ und „Gym B“.</span>${hevyKey() ? `<button type="button" data-hx>Trennen</button>` : ""}</p>`;
    return `<form class="st-hevy" data-hform><label for="hkey">Hevy verbinden</label><input id="hkey" type="password" autocomplete="off" placeholder="API-Key" required><button type="submit" class="lv-go">Verbinden</button><span>Den Key findest du auf hevy.com in den Einstellungen unter „Developer“. Er bleibt auf diesem Gerät.</span>${err.hevy ? `<p class="lv-warn">${esc(err.hevy)}</p>` : ""}</form>`;
  }

  function draw() {
    const y = scrollY, a = shown("A"), b = shown("B"), two = [a, b].filter(Boolean).sort((p, q) => (p.d < q.d ? -1 : 1));
    if (compact) host.innerHTML = `<div class="strength">${two.length ? `${hevyBar()}${unitHtml([next("A"), next("B")].filter(Boolean).sort((p, q) => (p.d < q.d ? -1 : 1))[0])}` : ""}</div>`;
    else host.innerHTML = `<div class="strength">${hevyBar()}<div class="st-units">${two.map(unitHtml).join("") || "<p>Bis zum Ende des nächsten Blocks steht kein Gym im Plan.</p>"}</div>
      <section><h2>Geplante Progression</h2><p class="st-lead">So geht es weiter, wenn jede Einheit klappt. Nach jedem Training rechne ich mit deinen echten Sätzen neu. Blau heißt: mehr Gewicht als davor. Mit einem Klick auf ein Datum öffnest du die Einheit oben.</p>${progress("A")}${progress("B")}</section>${setupHtml()}</div>`;
    wire(); if (scrollY !== y) scrollTo(0, y);
  }

  function wire() {
    const q = (s, f) => host.querySelectorAll(s).forEach(f);
    q("[data-unit]", (el) => {
      const u = us.find((z) => z.ext === el.dataset.unit), edit = (f) => { const xs = listOf(u).map((z) => ({ ...z })); f(xs); draft[u.ext] = xs; delete err[u.ext]; delete ok[u.ext]; draw(); }, on = (s, ev, f) => el.querySelectorAll(s).forEach((n) => { n[ev] = () => f(n); });
      const fresh = (x) => { const last = lastOf(x, log), s = suggest(x, last, { target: u.target, deload: u.deload, day: u.d }); return { x, last, s, r: x.r, reps: s.reps, kg: s.kg }; };
      on("[data-swap]", "onchange", (n) => edit((xs) => { const i = +n.dataset.swap; xs[i] = { ...fresh(find(n.value)), sets: xs[i].sets }; }));
      on("[data-f]", "onchange", (n) => edit((xs) => { const z = xs[+n.dataset.i], f = n.dataset.f, v = num(n.value); if (f === "kg") z.kg = v ?? (z.x.bw ? 0 : null); else if (v >= 1) z[f] = Math.min(f === "sets" ? 10 : 50, Math.round(v)); z.edit = z.reps !== z.s.reps || (z.kg || 0) !== (z.s.kg || 0); }));
      on("[data-up]", "onclick", (n) => edit((xs) => { const i = +n.dataset.up; xs.splice(i - 1, 0, xs.splice(i, 1)[0]); }));
      on("[data-del]", "onclick", (n) => { if (listOf(u).length > 1) edit((xs) => xs.splice(+n.dataset.del, 1)); });
      on("[data-add]", "onchange", (n) => n.value && edit((xs) => { const x = find(n.value); xs.push({ ...fresh(x), sets: u.deload ? 1 : 2 }); }));
      on("[data-find]", "onclick", () => finder(el.querySelector("[data-findbox]"), (x) => edit((xs) => xs.push({ ...fresh(x), sets: 2 }))));
      on("[data-undo]", "onclick", () => { delete draft[u.ext]; draw(); });
      on("[data-reset]", "onclick", () => run(u, null)); on("[data-save]", "onclick", () => run(u, listOf(u)));
    });
    q("[data-show]", (n) => (n.onclick = () => { show[n.dataset.k] = n.dataset.show; draw(); host.querySelector(`[data-unit="${CSS.escape(n.dataset.show)}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" }); }));
    const s2 = (f) => { tmp = structuredClone(tmp || setup); const { A, B } = structuredClone(pick()); f((tmp.by[ph] = { A, B })); delete ok.setup; draw(); };
    q("[data-set]", (n) => (n.onchange = () => s2((s) => { s[n.dataset.set][+n.dataset.i] = [n.value, s[n.dataset.set][+n.dataset.i][1]]; }))); q("[data-setn]", (n) => (n.onchange = () => s2((s) => { const v = num(n.value); if (v >= 1) s[n.dataset.setn][+n.dataset.i][1] = Math.min(10, Math.round(v)); })));
    q("[data-setdel]", (n) => (n.onclick = () => s2((s) => { if (s[n.dataset.setdel].length > 1) s[n.dataset.setdel].splice(+n.dataset.i, 1); }))); q("[data-setadd]", (n) => (n.onchange = () => n.value && s2((s) => s[n.dataset.setadd].push([n.value, 2]))));
    q("[data-take]", (n) => (n.onclick = () => { const h = found()[+n.dataset.take]; s2((s) => { const i = s[h.kind].findIndex((z) => z[0] === h.from.k); s[h.kind][i] = [h.to.k, s[h.kind][i][1]]; }); }));
    q("[data-ph]", (n) => (n.onclick = () => { ph = n.dataset.ph; draw(); }));
    q("[data-setundo]", (n) => (n.onclick = () => { tmp = null; draw(); })); q("[data-setsave]", (n) => (n.onclick = () => keepSetup(tmp).then(() => { ok.setup = "Gespeichert. Alle Vorschläge sind neu gerechnet."; draw(); }).catch(() => {})));
    q("[data-hx]", (n) => (n.onclick = () => { setHevyKey(""); remote = null; remoteErr = ""; draw(); }));
    q("[data-hform]", (f) => (f.onsubmit = async (e) => { e.preventDefault(); const b = f.querySelector("button"); setHevyKey(f.querySelector("input").value); b.disabled = true; b.textContent = "Prüfe …"; try { await testHevy(); delete err.hevy; draw(); await peek(); } catch (x) { setHevyKey(""); err.hevy = x.code === "auth" ? "Dieser Key funktioniert nicht." : `Hevy ist gerade nicht erreichbar (${x.message}).`; draw(); } }));
  }

  // Volle Übungsliste aus Hevy: Treffer wird Teil der eigenen Auswahl, damit der Kalender-Text sie wiederfindet
  async function finder(box, take) {
    if (!connected()) { box.hidden = false; box.innerHTML = '<p class="lv-note">Dafür zuerst Hevy verbinden.</p>'; return; }
    box.hidden = false; box.innerHTML = '<p class="lv-note">Lade deine Hevy-Übungen …</p>';
    try { all = await templates(); } catch (e) { box.innerHTML = `<p class="lv-warn">${esc(e.message)}</p>`; return; }
    box.innerHTML = '<input type="search" placeholder="Name suchen" aria-label="Übung in Hevy suchen"><ul></ul>'; const inp = box.querySelector("input"), ul = box.querySelector("ul"); inp.focus();
    inp.oninput = () => { const w = inp.value.toLowerCase().split(/\s+/).filter(Boolean), hit = w.length ? all.filter((t) => w.every((z) => t.title.toLowerCase().includes(z))).slice(0, 8) : [];
      ul.innerHTML = hit.map((t) => `<li><button type="button" data-t="${esc(t.id)}">${esc(t.title)}</button></li>`).join("") || (w.length ? "<li>Nichts gefunden</li>" : "");
      ul.querySelectorAll("button").forEach((b) => (b.onclick = () => { const t = all.find((z) => z.id === b.dataset.t), known = cat().find((c) => c.id === t.id); if (known) return take(known);
        // Name ohne Klammern, Komma und Doppelpunkt, sonst liest ihn der Kalender-Text nicht (gymItems)
        const name = t.title.replace(/[():;,]/g, " ").replace(/\s+/g, " ").trim(), c = { k: `h${t.id}`, id: t.id, name: name[0].toUpperCase() + name.slice(1), log: [t.title], ...(/bodyweight|reps_only/.test(t.type || "") ? { bw: true } : {}) };
        setup = { ...setup, custom: [...(setup.custom || []), c] }; if (tmp) tmp.custom = setup.custom; take(find(c.k)); })); };
  }

  const adopt = (d) => { ({ items, log, setup } = d); calc(); };
  async function keepSetup(s) { busy = "setup"; delete err.setup; draw(); try { adopt(await cfg.saveSetup(s)); tmp = null; } catch (e) { err.setup = `Nicht gespeichert: ${e.message}`; throw e; } finally { busy = ""; draw(); } }
  // Erst der Kalender (die Wahrheit), dann Hevy. Klappt Hevy nicht, bleibt der Knopf stehen.
  async function run(u, xs) {
    if (busy) return; busy = u.ext; delete err[u.ext]; delete ok[u.ext]; draw(); const custom = setup.custom || [], ext = u.ext, first = us.find((q) => q.kind === u.kind) === u;
    try {
      if (!xs) { adopt(await cfg.savePlan(u, null)); delete draft[ext]; ok[ext] = "Wieder mein Vorschlag."; }
      else {
        if (xs.some((q) => custom.some((c) => c.k === q.x.k))) adopt(await cfg.saveSetup(setup));
        if (dirty(u) || u.state === "auto") { adopt(await cfg.savePlan(u, planText(u, xs))); delete draft[ext]; }
        ok[ext] = "Steht im Kalender.";
        if (first && connected()) { try { await push(routine(u, xs)); ok[ext] = `Steht im Kalender und in Hevy als „Gym ${u.kind}“.`; remote = await inHevy().catch(() => remote); } catch (e) { delete ok[ext]; err[ext] = `Im Kalender gespeichert, aber nicht in Hevy: ${e.message}`; } }
      }
    } catch (e) { err[ext] = `Nicht gespeichert: ${e.message}`; }
    busy = ""; draw();
  }
  draw(); peek();
  return { update(d) { adopt({ setup, ...d }); draw(); }, busy: () => !!busy || !!tmp || Object.keys(draft).length > 0 };
}
