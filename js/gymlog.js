// Krafteinheit aus intervals.icu in Übungen und Sätze zerlegen. Für Dashboard, App und Tab „Kraft“.
// Hevy kommt über intervals.icu. Neu als Felder (strength), ältere als Text in der Beschreibung.
const LOWER = /squat|kniebeuge|deadlift|kreuzheben|rdl|romanian|leg press|beinpresse|lunge|ausfallschritt|bulgarian|hip thrust|glute|leg curl|beincurl|beinbeug|leg extension|beinstreck|calf|wade|hack|step.?up/i;
const num = (s) => +String(s).replace(",", ".");
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export function gymLog(a) {
  let ex = [], rpe0 = null, load0 = null;
  if (a.strength?.exercises?.length) ex = a.strength.exercises.map((e) => ({ id: e.external_id || null, name: e.name, sets: (e.sets || []).filter((s) => s.type !== "warmup").map((s) => ({ weight_kg: s.kg ?? null, reps: s.reps ?? null, rpe: s.rpe ?? null })) }));
  else {
    const t = a.description || "", r = /RPE\s*(\d+(?:[.,]\d+)?)/.exec(t); rpe0 = r ? num(r[1]) : null; load0 = +(/Load\s*(\d+)/.exec(t)?.[1] || 0) || null;
    for (const l of t.split("\n")) { const m = /^- (?:\[Bein\] )?(.+?): (.+)$/.exec(l.trim()); if (!m) continue;
      const sets = m[2].split(", ").map((x) => { const w = /^([\d.]+)kg x(\d+)$/.exec(x), o = /^(\d+) Wdh$/.exec(x); return w ? { weight_kg: num(w[1]), reps: +w[2], rpe: rpe0 } : o ? { weight_kg: null, reps: +o[1], rpe: rpe0 } : null; }).filter(Boolean);
      if (sets.length) ex.push({ name: m[1], sets }); }
  }
  ex = ex.filter((e) => e.sets.length).map((e) => ({ ...e, is_lower: LOWER.test(e.name), volume_kg: e.sets.reduce((t, s) => t + (s.weight_kg || 0) * (s.reps || 0), 0) }));
  if (!ex.length) return null;
  const all = ex.flatMap((e) => e.sets.filter((s) => s.rpe).map((s) => ({ r: s.rpe, low: e.is_lower }))), rpe = rpe0 ?? mean(all.map((x) => x.r)) ?? 7, min = Math.max(10, Math.round((a.moving_time || a.elapsed_time || 3600) / 60));
  // Last wie hevy_to_intervals.py: Session-RPE × Minuten / 11, bis 15 % Zuschlag für Beinarbeit
  const share = all.length ? all.filter((x) => x.low).reduce((t, x) => t + x.r, 0) / all.reduce((t, x) => t + x.r, 0) : 0;
  return { date_local: a.start_date_local, title: a.name, duration_min: min, session_rpe: Math.round(rpe * 10) / 10, load: load0 ?? Math.max(1, Math.round(rpe * min / 11 * (1 + .15 * share))), exercises: ex };
}
