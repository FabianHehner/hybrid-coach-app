// Ziel und Core-Einheiten je Trainingsblock für das PC-Dashboard.
// Quelle: docs/plan/Winterplan_2026-27_Block1.md, Tabelle „Blockplan bis Rund um Köln“ und
// „Ziel und Zwischenziele“. Zeiträume, Umfang und Fokus kommen aus app/js/config.js (BLOCKS).
// Ändert sich der Winterplan, beide Dateien nachziehen. Für den laufenden Block nimmt
// build.js die Core-Einheiten zusätzlich aus dem Kalender.
export const BLOCK_DETAIL = {
  2: { goal: "FTP 303 bestätigen und den vierten Rad-Tag etablieren", core: ["30/15 VO2", "Schwelle 3x15", "SST 2x25 bis 3x20"] },
  3: { goal: "Nach der Pause wieder Umfang tragen, Fitness 50 bis 53 am 03.01.", core: ["30/30 VO2, 3x10", "Lange Z2 2:30 h mit 30-s-Sprints", "Z2 1:30 bis 2:00 h"] },
  4: { goal: "Zeit an der Schwelle von 32 auf 40 min, FTP nach den Schwelleneinheiten nachstellen", core: ["Schwelle 4x8 und 4x10 @ 95 %", "30/30 VO2, zweimal (21.01. und 06.02.)", "Long mit SST 3x12 bis 3x20"] },
  5: { goal: "FTP 318 W, Schwellenblöcke verlängern", core: ["Schwelle 4x12, 3x15 und 2x20 @ 94–96 %", "30/15 VO2 3x10 zum Erhalt", "Long 3 bis 4 h draußen mit Anstiegen"] },
  6: { goal: "Viel Volumen und lange Anstiege im Camp", core: ["Camp 08.–14.03., Anstiege 2x20 und 2x30 min @ 90–92 %", "Woche danach locker", "Ab 25.03. 30/15 als Einstieg in den VO2-Block"] },
  7: { goal: "5 min Richtung 394 W, FTP 325 W", core: ["Hart: 5x5, 30/15, 6x4 und noch einmal 5x5", "So lang mit 5x4 und 5x5 @ 110–112 %, dann 4x8 @ 105 %", "Sa 01.05. Kurven-Antritte 2x8 zur Entlastung"] },
  8: { goal: "Race-Pace, Punch und Durability für die Strecke", core: ["Over-Unders 3x10", "Anstiege 4x6 mit Antritt oben", "Rennsimulation 3 h, letzte Stunde hart"] },
  9: { goal: "Frisch am Start: Form +5 bis +10, FTP 332 W", core: ["Opener 3x3 min @ 105 %", "Rennen am 23.05."] },
};

// Kopfzeile des Dashboards: Fokus je Block in zwei kurzen Teilen
export const BLOCK_FOCUS = {
  2: ["Vier Rad-Tage, Schwelle zurück", "zwei harte Einheiten pro Woche"],
  3: ["Umfang hoch, VO2max halten", "eine harte Einheit pro Woche"],
  4: ["Mehr Zeit an der Schwelle", "32 auf 40 min, 30/30 zum Erhalt"],
  5: ["Längere Schwellenblöcke", "4×12 bis 2×20 min, lange Fahrten draußen"],
  6: ["Volumen und lange Anstiege", "höchstens zwei harte Tage im Camp"],
  7: ["VO2max hoch, Schwelle halten", "zwei Reize pro Woche, 5 min auf 394 W"],
  8: ["Renntempo und Antritte", "Rennsimulation über 3 h"],
  9: ["Frisch werden", "wenig Umfang, kurze Opener"],
};

// CTL-Ziele inkl. Gym (Winterplan, „Ziel und Zwischenziele“ und Blockplan)
export const CTL_PATH = [
  { d: "2027-02-06", ctl: 50 },
  { d: "2027-02-27", ctl: 52 },
  { d: "2027-05-02", ctl: 57 },
  { d: "2027-05-23", ctl: 54 },
];

// Vergleich mit anderen Radfahrern: Prozentränge aus intervals.icu, „Bestleistungen → Leistungsprofil“, abgelesen am 22.12.2026.
// Stufen 0, 5, 10 … 95, 100 %, Leistung in W/kg. Die Gruppe ändert sich langsam, einmal im Jahr neu ablesen reicht.
export const COHORT = {
  who: "Männer unter 40", n: 45274, date: "2026-12-22",
  s5: [0.02, 4.25, 5.67, 6.87, 7.76, 8.5, 9.16, 9.75, 10.31, 10.87, 11.4, 11.94, 12.49, 13.05, 13.61, 14.24, 14.89, 15.68, 16.61, 18, 25.6],
  m5: [0.48, 2.45, 2.83, 3.08, 3.28, 3.45, 3.6, 3.75, 3.89, 4.02, 4.15, 4.28, 4.42, 4.56, 4.7, 4.86, 5.04, 5.25, 5.51, 5.88, 7.85],
  ftp: [0.51, 2.1, 2.4, 2.61, 2.77, 2.91, 3.04, 3.16, 3.27, 3.39, 3.49, 3.61, 3.72, 3.84, 3.96, 4.08, 4.23, 4.4, 4.61, 4.92, 6.54],
};

// Gewicht: Defizit pausiert bis 10.01.2027, danach 0,2 kg pro Woche über 15 Wochen (Gymplan, Abschnitt „Recovery“)
export const WEIGHT_PATH = { from: "2027-01-11", weeks: 15, perWeek: 0.2 };

// Kraftziele bis Köln (Gymplan v5.0, „Kraftziele 2027“), e1RM = Last × (1 + (Wdh + RIR) / 30)
export const LIFTS = [
  { key: "bench", label: "Schrägbank Langhantel", lines: [{ re: /^Schrägbankdrücken \(Langhantel\)/, goal: 90 }] },   // 75x4 @ 8, 72,5x5 @ 8 wären 89
  { key: "split", label: "Split Squat Kurzhantel", lines: [{ re: /^(Bulgarian )?Split Squat/, goal: 37 }] },            // 27,5x10
  // Klimmzug und Chin-up mit Körpergewicht gerechnet, damit beide in einen Chart passen. Unterstützte zählen nicht.
  { key: "pull", label: "Klimmzug und Chin-up", body: true, lines: [{ name: "Klimmzug", re: /^Klimmzug( \(Gewichtet\))?$/, goal: 115 }, { name: "Chin-up", re: /^Chin.?Up/i, goal: 117 }] },   // +5 kg x7 @ 8 und 10 Wdh @ 8
  // Erscheint von selbst, sobald Kniebeugen wieder regelmäßig drin sind (3 Einheiten in 6 Wochen)
  { key: "squat", label: "Back Squat", often: 3, lines: [{ re: /^Squat|Kniebeuge/, goal: 96 }] },                       // 77,5x5 @ 8 ohne Ziehen
];

// Fabians feste Auswahl unter der Woche (22.12.2026): Schrägbank Smith, T-Bar-Rudern, Split Squat, dazu Box Jump, Chin-up, Dips.
// Hevy-Übung → Muskelgruppen. 1 = Hauptmuskel, 0,5 = Mithelfer (halbe Sätze).
export const MUSCLES = [
  ["chest", "Brust"], ["shoulders", "Schultern"], ["triceps", "Trizeps"], ["biceps", "Bizeps"], ["lats", "Lat"], ["midback", "Oberer Rücken"],
  ["abs", "Bauch"], ["glutes", "Po"], ["quads", "Quadrizeps"], ["hams", "Beinbeuger"], ["calves", "Waden"],
];
export const EXERCISES = [
  [/Beinbeuge/, { hams: 1 }],
  [/Beinstrecken/, { quads: 1 }],
  [/Beinheben|Ab Wheel|Crunch|Plank/, { abs: 1 }],
  [/Wadendrücken|Waden/, { calves: 1 }],
  [/Rumänisches Kreuzheben|RDL/, { hams: 1, glutes: 1 }],
  [/Kreuzheben/, { glutes: 1, hams: 0.5, quads: 0.5, midback: 0.5 }],
  [/Split Squat/, { quads: 1, glutes: 1 }],
  [/Ausfallschritt|Lunge/, { quads: 1, glutes: 1 }],
  [/Squat|Kniebeuge|Beinpresse/, { quads: 1, glutes: 0.5 }],
  [/Box Jump/, { quads: 0.5, glutes: 0.5, calves: 0.5 }],
  [/Face Pull/, { shoulders: 1, midback: 0.5 }],
  [/Seitheben/, { shoulders: 1 }],
  [/Schulter(presse|drücken)/, { shoulders: 1, triceps: 0.5 }],
  [/Flys|Fliegende/, { chest: 1 }],
  [/Dip/, { chest: 0.5, triceps: 1 }],
  [/Trizeps/, { triceps: 1 }],
  [/Curl/, { biceps: 1 }],
  [/Enger Griff/, { triceps: 1, chest: 0.5 }],
  [/[Rr]udern/, { midback: 1, lats: 0.5, biceps: 0.5 }],      // vor „bank“: Rudern auf der Schrägbank
  [/bank|Brustpresse|Bankdrücken|Liegestütz/, { chest: 1, triceps: 0.5, shoulders: 0.5 }],
  [/Klimmz|Chin|Latzug/, { lats: 1, biceps: 0.5 }],
];
export const musclesOf = (name) => (EXERCISES.find(([re]) => re.test(name)) || [null, {}])[1];
