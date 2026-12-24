"use strict";
// Вигадані дані для демо-режиму (mode.js): рік тренувань, сон, відновлення, план і силовий журнал. Жодна цифра не належить реальній людині.
window.DEMO = (() => {
  let s = 20261; const R = () => (s = s * 16807 % 2147483647) / 2147483647, N = (m, d) => m + d * Math.sqrt(-2 * Math.log(R())) * Math.cos(2 * Math.PI * R());
  const p2 = n => String(n).padStart(2, "0"), now = new Date(), T = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
  const add = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dow = d => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7, ri = Math.round, r1 = x => ri(x * 10) / 10, C = LAYER.A_COLS;
  const acts = [], ga = [], ld = {}, FTP = 230;
  const push = (d, h, type, name, min, load, hr, z, o = {}) => {
    const r = { date: `${d}T${h}`, type, name, moving: min * 60, load: ri(load), avgHr: ri(hr), maxHr: ri(hr + 24), trimp: ri(load * 1.2), hrZones: z.map(x => ri(x * min * 60)), kcal: ri(min * 9), device: "Демо-годинник", id: "demo" + acts.length, ...o };
    acts.push(r); ld[d] = (ld[d] || 0) + r.load;
    if (d > add(T, -70)) ga.push({ start: r.date, type: { VirtualRide: "indoor_cycling", Run: "running", BJJ: "mixed_martial_arts" }[type] || "strength_training", name, durS: min * 60, avgHr: r.avgHr, maxHr: r.maxHr, kcal: r.kcal, load: r1(load * 1.7), aTE: r1(2 + R() * 2.4), anTE: r1(R() * 2.4), label: z[3] > .2 ? "LACTATE_THRESHOLD" : type === "WeightTraining" ? "ANAEROBIC_CAPACITY" : "AEROBIC_BASE", bb: -ri(8 + R() * 14), water: ri(min * 11), modMin: ri(min / 3), vigMin: ri(min / 3), z: r.hrZones });
  };
  for (let i = -420; i <= 0; i++) {
    const d = add(T, i), w = dow(d), ease = Math.floor((i + 420) / 7) % 4 === 3 ? .6 : 1;
    if (R() < .1 || (i < -200 && i > -212)) continue;
    if (w === 1 || w === 3) { const hard = w === 3, np = hard ? N(212, 6) + (i + 420) * .03 : N(158, 6), min = ri((hard ? 65 : 75) * ease), hr = hard ? 148 : 131; push(d, "18:40", "VirtualRide", hard ? "Поріг 3×12 хв" : "Рівна їзда Z2", min, (min / 60) * (np / FTP) ** 2 * 100, hr, hard ? [.1, .3, .25, .3, .05] : [.2, .72, .08, 0, 0], { distKm: r1(min * .5), avgW: ri(np - 6), np: ri(np), pZones: hard ? [600, 1200, 300, 1500, 60, 10, 900] : [600, min * 50, 60, 0, 0, 0, 0], ef: r1(np / hr), decoupling: r1(1 + R() * 5), cadence: 87, vi: hard ? 1.1 : 1, kj: ri(np * min * .06), ftp: FTP }); }
    if (w === 5) { const min = ri((62 + R() * 34) * ease), pace = N(5.6, .12) - (i + 420) * .0006; push(d, "09:10", "Run", "Довгий біг", min, min * 1.05, 146, [.1, .55, .3, .05, 0], { distKm: r1(min / pace), cadence: 172, elev: ri(R() * 120) }); }
    if (w === 6 && R() < .55) { const min = 34; push(d, "10:20", "Run", "Легкий біг", min, 30, 134, [.4, .6, 0, 0, 0], { distKm: r1(min / N(6, .1)), cadence: 168 }); }
    if (w === 0 || w === 4) push(d, "17:20", "WeightTraining", "Силове", ri(55 + R() * 15), 34 + R() * 12, 114, [.6, .3, .1, 0, 0]);
    if (w === 2) push(d, "19:30", "BJJ", "БЖЖ", ri(85 + R() * 12), 66 + R() * 26, 137, [.15, .3, .25, .2, .1]);
  }
  const rows = []; let c = 40, a = 40; const hist = [];
  for (let i = -399; i <= 0; i++) {
    const d = add(T, i), l = ld[d] || 0, y = ld[add(d, -1)] || 0; c += (l - c) / 42; a += (l - a) / 7; hist.push(c);
    const sl = Math.max(5.2, Math.min(9.2, N(7.4, .6)));
    rows.push([d, r1(c), r1(a), r1(c - (hist.at(-8) ?? c)), l, ri(N(58, 3.4) - y * .04 + (sl - 7.4) * 2), ri(N(51, 1.1) + y * .015), ri(sl * 3600), ri(Math.min(96, sl * 9.6 + N(9, 4))), null, ri(6000 + R() * 7000), i % 5 ? null : r1(N(72 - (i + 399) * .004, .3)), null, null]);
  }
  const L = rows.at(-1), wk = rows.slice(-7);
  const G = { date: T, source: "демо", activities: ga, hrvBaseline: { low: 46, balLow: 52, balUp: 63 }, hrvWeek: wk.map(r => [r[0], 57, r[5], r[5] + 18, "Balanced"]), sleepWindow: ["23:10", "06:45"] };
  G.hrvNight = Array.from({ length: 91 }, (_, k) => { const t = (23 * 60 + 10 + k * 5) % 1440; return [`${p2(Math.floor(t / 60))}:${p2(t % 60)}`, ri(50 + 15 * Math.sin(k / 91 * 3.1) + N(0, 5))]; });
  G.sleepCols = ["date", "score", "total", "deep", "light", "rem", "awake", "resp", "spo2", "skinTempC", "bbGain", "needMin", "restless", "stress"];
  G.sleepWeek = wk.map(r => [r[0], r[8], r[7], ri(r[7] * .18), ri(r[7] * .56), ri(r[7] * .22), 800, r1(N(13.8, .3)), ri(N(96, .6)), r1(N(0, .2)), 55, 470, 28, ri(N(17, 3))]);
  G.sleepNight = { score: L[8], avgStress: 16, awakeCount: 2, spo2: [96, 91, 99], resp: [13.8, 10, 17], needBaseline: 470, needActual: 480, nextNeed: 475, bedStartMin: -70, bedEndMin: -10, align: { status: "ALIGNED", optMid: 175, lastMid: 178 }, phases: { deepPercentage: 18, lightPercentage: 56, remPercentage: 22 }, ideal: { deepPercentage: [16, 33], lightPercentage: [30, 64], remPercentage: [21, 31] } };
  G.dailyCols = ["date", "rhr", "stress", "bbHigh", "bbLow", "bbCharged", "bbDrained", "steps", "modMin", "vigMin", "kcal", "spo2", "resp", "stressMax", "restPct", "lowPct", "medPct", "highPct", "bbNow", "hrMin", "hrMax"];
  G.daily = rows.slice(-28).map(r => [r[0], r[6], ri(N(29, 5)), ri(N(86, 6)), ri(N(26, 7)), 60, 58, r[10], 22, 30, 2500, 96, 14, 90, .45, .3, .18, .07, 64, 46, 164]);
  G.today = Object.fromEntries(G.dailyCols.map((k, i) => [k, G.daily.at(-1)[i]]));
  const sum = (d, n) => { let x = 0; for (let k = 0; k < n; k++) x += 1.7 * (ld[add(d, -k)] || 0); return x; };
  G.loadHistory = Array.from({ length: 42 }, (_, i) => { const d = add(T, i - 41), x = ri(sum(d, 7)), y = ri(sum(d, 28) / 4); return [d, x, y, ri(x / y * 100) / 100]; });
  G.loadBalance28 = { low: 860, high: 640, anaerobic: 300 }; G.fitnessAge = { chrono: 38, fitness: 31 };
  const P = { weight: 71, age: 38, zones: { ftp: FTP, power: [55, 75, 90, 105, 120, 150], lthr: 160, maxHr: 178, rhr: 50, hr: [130, 144, 153, 163, 178] }, range: "", curve: [[1, 790], [5, 712], [15, 590], [30, 452], [60, 358], [120, 306], [300, 265], [600, 246], [1200, 233], [1800, 221], [3600, 199], [5400, 176]], curveAll: [[5, 834, "x"], [15, 672, "x"], [30, 518, "x"], [60, 414, "x"], [120, 338, "x"], [300, 289, "x"], [600, 263, "x"], [1200, 251, "x"], [1800, 239, "x"], [3600, 224, "x"], [5400, 206, "x"]], models: [["MS_2P", 226, 14800, null], ["MORTON_3P", 223, 17500, 820], ["FFT_CURVES", 230, 15400, 800], ["ECP", 228, 15200, 810]], rankGroup: "Male", rank: { "5s": 46, "1m": 52, "5m": 57, "20m": 60, "60m": 50, "90m": 41, eFTP: 58 }, eftp: { raw: 228, used: 230, floored: false } };

  // ---------- план і силовий журнал ----------
  const TXT = {
    A: "Мета: Присід і тяга, спина й кор.\n\nРозминка 8 хв\n- Гоблет-присід — 2x8\n\nA\n- Присідання зі штангою 4x5 @80кг відп 2:30 RIR 2\n- Підтягування 4x6 @вага тіла відп 2хв\n\nB\n- Румунська тяга 3x8 @75кг відп 2хв RIR 2\n- Планка 3x45с відп 60с",
    B: "Мета: Жим, тяга в нахилі й стабільність.\n\nРозминка 8 хв\n- Скапулярні підтягування — 2x8\n\nA\n- Жим лежачи 4x6 @65кг відп 2хв RIR 2\n- Тяга штанги в нахилі 4x8 @60кг відп 2хв\n\nB\n- Болгарські випади 3x8/бік @2x16кг відп 90с\n- Прогулянка фермера 3x40с @2x24кг відп 90с",
  };
  const workouts = []; for (let i = -84; i <= 11; i++) { const d = add(T, i), w = dow(d); if (w === 0 || w === 4) workouts.push({ id: "s-" + d, date: d, sport: "strength", title: w ? "Сила Б" : "Сила А", text: TXT[w ? "B" : "A"], time: "17:20" }); if (w === 5 && i >= 0) workouts.push({ id: "r-" + d, date: d, sport: "run", title: "Довгий біг", text: "", mins: 80, time: "09:00" }); }
  const planned = { workouts, recurring: [{ sport: "bjj", title: "БЖЖ", from: add(T, -90), days: [3], mins: 90, time: "19:30" }] };
  const settings = { updatedAt: add(T, -9) + "T10:00:00Z" };
  // конструктор розбору тексту (WK.session) уже завантажений, коли сторінка просить журнал
  let logs = null;
  function journal() {
    if (logs) return logs; logs = {};
    for (const w of workouts) {
      if (w.sport !== "strength" || w.date >= T) continue; const n = Math.round((Date.parse(w.date) - Date.parse(add(T, -84))) / 6048e5), x = WK.session(w), sets = {};
      for (const e of x.exercises) { const kg = +(String(e.load || "").match(/(\d+)\s*кг/) || [])[1] || 0, base = kg ? Math.max(4, kg - (e.impl > 1 ? 0 : 10) + (e.impl > 1 ? 0 : Math.floor(n / 1.5) * 1.25)) : ""; sets[e.key] = Array.from({ length: e.sets }, (_, k) => ({ w: base, r: Math.max(1, (parseInt(e.reps, 10) || 6) + (k ? 0 : n % 2)), done: true })); }
      logs[w.id] = { sets, status: "done", rpe: 7, startedAt: `${w.date}T15:20:00Z`, finishedAt: `${w.date}T16:22:00Z`, updatedAt: `${w.date}T16:22:00Z` };
    }
    return logs;
  }
  const FILES = { "settings.json": () => settings, "planned.json": () => planned, "logs.json": () => ({ logs: journal() }) };
  const D = { wellness: { cols: LAYER.W_COLS.slice(0, 14), rows }, activities: { cols: C, rows: acts.map(x => C.map(k => x[k] ?? null)) }, power: P, garmin: G };
  const events = { events: [1, 3, 8, 10].map(k => { const d = add(add(T, -dow(T)), k), hard = dow(d) === 3; return { date: d, name: hard ? "Поріг 3×12 хв" : "Рівна їзда Z2", category: "WORKOUT", type: "Ride", mins: hard ? 65 : 75, load: hard ? 72 : 52, if: hard ? 84 : 65, zones: hard ? { Z1: 600, Z2: 1200, Z3: 300, Z4: 1800 } : { Z1: 600, Z2: 3900 }, id: "e" + k, desc: hard ? "- 15m 55-65%\n3x\n- 12m 95-100%\n- 5m 50%\n- 10m 50%" : "- 75m 62-70%" }; }) };
  return { data: n => D[n] || null, file: p => FILES[p] ? JSON.stringify(FILES[p]()) : null, events: () => events, status: () => ({ generatedAt: new Date(now - 36e5).toISOString(), intervals: { ok: true, parts: {} }, garmin: { ok: true, dataDate: T, parts: {} }, history: [] }) };
})();
