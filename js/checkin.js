// Die vier Fragen des Check-ins. App und Dashboard nutzen dieselben Texte und denselben Speicher:
// Wellness in intervals.icu, dazu dieses Gerät (dort steht auch das Zeitbudget aus der App).
export const CI_LABEL = {
  fatigue: ["Frisch", "Normal", "Müde", "Platt"],
  soreness: ["Locker", "Normal", "Schwer", "Sehr schwer"],
  stress: ["Ruhig", "Normal", "Stressig", "Sehr stressig"],
  injury: ["Keine", "Leicht", "Deutlich", "Krank"],
};
export const CI_Q = [["fatigue", "Müdigkeit", "Wie müde bist du?"], ["soreness", "Beine", "Wie fühlen sich die Beine an?"], ["stress", "Stress", "Wie viel Stress im Kopf?"], ["injury", "Beschwerden", "Beschwerden? (leicht = Hals kratzt, krank = Fieber/Glieder)"]];
export const CI_KEYS = CI_Q.map(([k]) => k);
// Ein Satz für die Übersicht: „Müde, Beine schwer, stressig, keine Beschwerden“
export const checkinText = (c) => [CI_LABEL.fatigue[c.fatigue - 1], `Beine ${CI_LABEL.soreness[c.soreness - 1]?.toLowerCase()}`, CI_LABEL.stress[c.stress - 1]?.toLowerCase(), c.injury === 4 ? "krank" : `${["keine", "leichte", "deutliche"][c.injury - 1]} Beschwerden`].join(", ");
const lsKey = (date) => `hc.checkin.${date}`;
export const storeCheckin = (date, v) => { try { localStorage.setItem(lsKey(date), JSON.stringify(v)); } catch {} };
// Check-in eines Tages: vom Gerät oder aus intervals.icu (Dashboard, anderes Gerät, iOS-Kurzbefehl)
export function checkinOf(date, wellness) {
  try { const local = JSON.parse(localStorage.getItem(lsKey(date))); if (local) return local; } catch {}
  const w = (wellness || []).find((x) => x.id === date) || {};
  return CI_KEYS.every((k) => w[k] != null) ? Object.fromEntries(CI_KEYS.map((k) => [k, w[k]])) : null;
}
