window.HARPOON_LEVELS = [
  {
    level: 1,
    name: "Trench Outpost",
    targetSpeed: 55,
    spawnInterval: 1.5,
    hazardInterval: 5.0,
    hazardSpeed: 75,
    spotlights: [{ xRatio: 0.5, speed: 0.85 }],
    stations: [
      { id: "S1", xRatio: 0.18, y: 250, polarity: "CYAN" },
      { id: "S2", xRatio: 0.5, y: 150, polarity: "AMBER" },
      { id: "S3", xRatio: 0.82, y: 250, polarity: "CYAN" },
    ],
    nodes: [
      { id: "N1", xRatio: 0.5, y: 265, polarity: "CYAN" },
    ],
    requiredPairs: [["S1", "S2"], ["S2", "S3"]],
  },
  {
    level: 2,
    name: "Cross-Current Relay",
    targetSpeed: 68,
    spawnInterval: 1.25,
    hazardInterval: 4.2,
    hazardSpeed: 90,
    spotlights: [{ xRatio: 0.35, speed: 1.05 }],
    stations: [
      { id: "S1", xRatio: 0.15, y: 220, polarity: "CYAN" },
      { id: "S2", xRatio: 0.5, y: 135, polarity: "CYAN" },
      { id: "S3", xRatio: 0.85, y: 220, polarity: "AMBER" },
    ],
    nodes: [
      { id: "N1", xRatio: 0.36, y: 250, polarity: "CYAN" },
      { id: "N2", xRatio: 0.64, y: 250, polarity: "AMBER" },
    ],
    requiredPairs: [["S1", "N1"], ["N1", "S3"]],
  },
  {
    level: 3,
    name: "Dual Spotlight Gauntlet",
    targetSpeed: 80,
    spawnInterval: 1.05,
    hazardInterval: 3.4,
    hazardSpeed: 105,
    spotlights: [
      { xRatio: 0.3, speed: 1.15, mode: "sweep" },
      { xRatio: 0.7, speed: 1.1, mode: "rotate" },
    ],
    stations: [
      { id: "S1", xRatio: 0.16, y: 260, polarity: "AMBER" },
      { id: "S2", xRatio: 0.5, y: 145, polarity: "CYAN" },
      { id: "S3", xRatio: 0.84, y: 260, polarity: "AMBER" },
    ],
    nodes: [
      { id: "N1", xRatio: 0.33, y: 195, polarity: "CYAN" },
      { id: "N2", xRatio: 0.67, y: 195, polarity: "AMBER" },
    ],
    requiredPairs: [["S1", "S2"], ["S2", "N2"], ["N2", "S3"]],
  },
  {
    level: 4,
    name: "Abyssal Core Finale",
    targetSpeed: 94,
    spawnInterval: 0.85,
    hazardInterval: 2.7,
    hazardSpeed: 120,
    spotlights: [
      { xRatio: 0.25, speed: 1.35, mode: "rotate" },
      { xRatio: 0.75, speed: 1.45, mode: "rotate" },
    ],
    stations: [
      { id: "S1", xRatio: 0.14, y: 245, polarity: "CYAN" },
      { id: "S2", xRatio: 0.5, y: 130, polarity: "AMBER" },
      { id: "S3", xRatio: 0.86, y: 245, polarity: "CYAN" },
    ],
    nodes: [
      { id: "N1", xRatio: 0.32, y: 215, polarity: "CYAN" },
      { id: "N2", xRatio: 0.68, y: 215, polarity: "AMBER" },
    ],
    requiredPairs: [["S1", "N1"], ["N1", "S2"], ["S2", "N2"], ["N2", "S3"]],
  },
];
