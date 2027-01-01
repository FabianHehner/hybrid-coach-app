// Ziele, Meilensteine und Blöcke aus docs/plan/Winterplan_2026-27_Block1.md (v8.0).
// Ändert sich der Plan, hier nachziehen.
export const GOAL = {
  ftp: 332,
  weight: 83,
  vo2: 60,   // ml/kg/min, Fabians Wahl (28.12.): rund 394 W über 5 min bei 80,5 kg oder 405 W bei 83 kg
  vo2From: "2026-12-01",   // Apple rechnet die VO2max neu, ältere Werte der Uhr sind nicht vergleichbar
  race: { name: "Rund um Köln", date: "2027-05-23" },
  milestones: [
    { date: "2026-12-05", ftp: 303, label: "FTP-Test", note: "Anker bestätigen" },
    { date: "2027-02-06", ftp: 314, label: "Nach Schwelle I", note: "Ziel 313–315 W, ohne Test" },
    { date: "2027-02-27", ftp: 318, label: "Vor Girona", note: "Ziel 318 W, ohne Test" },
    { date: "2027-05-02", ftp: 325, label: "Nach dem VO2-Block", note: "Ziel 325 W, ohne Test" },
    { date: "2027-05-23", ftp: 332, label: "Rund um Köln", note: "4,0 W/kg" },
  ],
  // Leistungsprofil, das zu 332 W FTP als Allrounder passt
  profile: { s5: 1250, m1: 520, m5: 394, m20: 349, m60: 300 },
  ctl: 57,
};

// Lockere Fahrten je harter Fahrt, so sieht für Fabian ein polarisiertes Training aus (01.01.2027, vorher 4 zu 1 bzw. 3 zu 2 je Block)
export const RATIO = [2, 3];

// Blockplan bis Rund um Köln (Winterplan v8.22, Abschnitt "Blockplan"). deload = Start der Entlastungswoche, pause = Woche mit mehreren Tagen ganz ohne Sport.
export const BLOCKS = [
  { n: 2, name: "Übergang", from: "2026-11-16", to: "2026-12-06", focus: "Umfang auf 4 Rad-Tage, Schwelle wieder aufnehmen", deload: "2026-11-30", test: "2026-12-05", hours: "6:30–7:15 h", tss: "375–410" },
  { n: 3, name: "Neustart + Volumen", from: "2026-12-07", to: "2027-01-10", focus: "Neustart nach der Pause: lockerer Umfang bis 10:15 h, eine harte 30/30-Einheit pro Woche", deload: "2027-01-04", hours: "5:45–10:15 h", tss: "240–510" },
  { n: 4, name: "Schwelle I", from: "2027-01-11", to: "2027-02-07", focus: "Schwelle 32 → 40 min gestückelt, SST 36 → 60 min, dazwischen zweimal 30/30", deload: "2027-02-01", hours: "7:15–8:15 h", tss: "325–450" },
  { n: 5, name: "Schwelle II", from: "2027-02-08", to: "2027-03-07", focus: "Schwelle in längeren Stücken (4x12, 3x15, 2x20), lange Fahrten draußen mit Anstiegen", deload: "2027-03-01", hours: "7:45–8:15 h", tss: "345–470" },
  { n: 6, name: "Girona", from: "2027-03-08", to: "2027-03-28", focus: "Volumen, Anstiege 20–30 min bei 90–92 %, danach Erholung und Einstieg in VO2", hours: "Camp 15–20 h", tss: "600–800 im Camp" },
  { n: 7, name: "VO2", from: "2027-03-29", to: "2027-05-02", focus: "VO2-Decke anheben (5 min Richtung 394 W), zwei VO2max-Reize pro Woche, Schwelle halten", pause: "2027-04-05", deload: "2027-04-26", hours: "8–9 h", tss: "380–520" },
  { n: 8, name: "Rennform", from: "2027-05-03", to: "2027-05-16", focus: "Race-Pace, Punch, Durability", hours: "7–8 h", tss: "330–450" },
  { n: 9, name: "Taper", from: "2027-05-17", to: "2027-05-23", focus: "Frisch werden, TSB +5–10", hours: "4 h", tss: "~180 + Rennen" },
];
