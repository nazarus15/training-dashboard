"use strict";
// Імпорт із файлів, повністю в браузері: файл нікуди не надсилається.
// FIT, GPX, TCX (і .gz), CSV зі Strava, Garmin Connect, Hevy, Strong або власна таблиця, архів ZIP, експорт Apple Health.
// FILES.parse(file) → { kind, activities: [рядки як у activities.json], wellness: { дата: показники }, strength: [силові з підходами] }
window.FILES = (() => {
  const p2 = n => String(n).padStart(2, "0"), num = v => { if (v == null || v === "" || v === "--") return null; const n = +String(v).replace(/[\s\u00a0]/g, "").replace(/^(-?\d{1,3})(,\d{3})+(\.\d+)?$/, m => m.replace(/,/g, "")).replace(",", "."); return isFinite(n) ? n : null; };
  const r0 = v => v == null || !isFinite(v) ? null : Math.round(v), r1 = v => v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
  // момент UTC → «РРРР-ММ-ДДTГГ:ХХ» у часовому поясі профілю
  const local = ms => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: PROF.tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, січ: 1, лют: 2, бер: 3, кві: 4, тра: 5, чер: 6, лип: 7, сер: 8, вер: 9, жов: 10, лис: 11, гру: 12 };
  // дата з таблиці: ISO, «3 Nov 2024, 17:12», «Nov 3, 2024, 5:12:30 PM», «03.11.2024 17:12»; повертає [р, м, д, год, хв] без зсуву поясу
  function parts(s) {
    s = String(s || "").trim(); let m, y, mo, d;
    if (m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)) [, y, mo, d] = m.map(Number);
    else if (m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/)) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if (m = s.match(/^(\d{1,2})\s+([^\s\d.,]{3,})[.,]?\s+(\d{4})/)) { d = +m[1]; mo = MONTHS[m[2].slice(0, 3).toLowerCase()]; y = +m[3]; }
    else if (m = s.match(/^([^\s\d.,]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/)) { d = +m[2]; mo = MONTHS[m[1].slice(0, 3).toLowerCase()]; y = +m[3]; }
    if (!y || !mo || !d || mo > 12 || d > 31) return null;
    const t = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?/); let h = t ? +t[1] : 12; if (t?.[3]) h = h % 12 + (/p/i.test(t[3]) ? 12 : 0);
    return [y, mo, d, h, t ? +t[2] : 0];
  }
  const asLocal = p => p && `${p[0]}-${p2(p[1])}-${p2(p[2])}T${p2(p[3])}:${p2(p[4])}`, asUTC = p => p && local(Date.UTC(p[0], p[1] - 1, p[2], p[3], p[4]));
  const secs = v => { const s = String(v ?? "").trim(); if (/^\d+(:\d+)+([.,]\d+)?$/.test(s)) return Math.round(s.replace(",", ".").split(":").reduce((a, x) => a * 60 + +x, 0)); const h = s.match(/(\d+)\s*h/i), m = s.match(/(\d+)\s*m/i); return h || m ? (h ? +h[1] * 3600 : 0) + (m ? +m[1] * 60 : 0) : num(s); };
  const typeOf = s => { s = String(s || "").toLowerCase(); return /virtual|indoor.{0,4}(cycl|bik|ride)/.test(s) ? "VirtualRide" : /cycl|bik|ride|вело/.test(s) ? "Ride" : /run|біг/.test(s) ? "Run" : /swim|плав/.test(s) ? "Swim" : /strength|weight|силов|функціональн/.test(s) ? "WeightTraining" : /hik|похід/.test(s) ? "Hike" : /walk|ходьб/.test(s) ? "Walk" : /paddl|sup\b/.test(s) ? "StandUpPaddling" : /row/.test(s) ? "Rowing" : /ski/.test(s) ? "NordicSki" : /martial|box|wrestl|бжж|grappl/.test(s) ? "MartialArts" : "Workout"; };
  const act = o => ({ ...o, moving: r0(o.moving), distKm: o.distKm ? r1(o.distKm) : null, avgHr: r0(o.avgHr), maxHr: r0(o.maxHr), avgW: r0(o.avgW) || null, np: r0(o.np) || null, cadence: r0(o.cadence) || null, elev: r0(o.elev), kcal: r0(o.kcal), load: r0(o.load) || null, id: o.id || `f-${o.date}-${r0((o.moving || 0) / 60)}` });

  // нормалізована потужність: середнє за 30 с, четвертий степінь
  function normPower(w) { if (w.length < 300) return null; let s = 0, n = 0, t = 0; for (let i = 0; i < w.length; i++) { s += w[i]; if (i >= 30) s -= w[i - 30]; if (i >= 29) { t += (s / 30) ** 4; n++; } } return (t / n) ** .25; }

  // ---------- FIT ----------
  const FT = { 0: ["Uint8", 1, 255], 1: ["Int8", 1, 127], 2: ["Uint8", 1, 255], 0x83: ["Int16", 2, 32767], 0x84: ["Uint16", 2, 65535], 0x85: ["Int32", 4, 2147483647], 0x86: ["Uint32", 4, 4294967295], 0x88: ["Float32", 4, NaN], 0x89: ["Float64", 8, NaN], 0x0a: ["Uint8", 1, 0], 0x8b: ["Uint16", 2, 0], 0x8c: ["Uint32", 4, 0], 0x0d: ["Uint8", 1, 255] };
  const SPORT = { 1: "Run", 2: "Ride", 4: "Workout", 5: "Swim", 10: "Workout", 11: "Walk", 12: "NordicSki", 13: "AlpineSki", 15: "Rowing", 17: "Hike", 37: "StandUpPaddling", 41: "Kayaking" }, MAKER = { 1: "Garmin", 23: "Suunto", 32: "Wahoo", 123: "Polar", 260: "Zwift", 294: "COROS" };
  function fit(buf) {
    const v = new DataView(buf); if (buf.byteLength < 14 || v.getUint32(8, false) !== 0x2e464954) throw new Error("Це не файл FIT");
    let p = v.getUint8(0); const end = Math.min(buf.byteLength, p + v.getUint32(4, true)), defs = {}, ses = [], pw = [], hr = [], names = []; let maker = null, lastT = 0;
    while (p < end) {
      const h = v.getUint8(p++); let id = h & 15, stamp = null;
      if (h & 0x80) { id = h >> 5 & 3; const o = h & 31; stamp = (lastT & ~31) + o + (o < (lastT & 31) ? 32 : 0); lastT = stamp; }
      else if (h & 0x40) {
        const le = v.getUint8(p + 1) === 0, g = v.getUint16(p + 2, le), n = v.getUint8(p + 4); p += 5; const f = [];
        for (let i = 0; i < n; i++, p += 3) f.push([v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2)]);
        let extra = 0; if (h & 0x20) { const k = v.getUint8(p++); for (let i = 0; i < k; i++, p += 3) extra += v.getUint8(p + 1); }
        defs[id] = { le, g, f, extra }; continue;
      }
      const d = defs[id]; if (!d) throw new Error("Файл FIT пошкоджений");
      const m = stamp ? { 253: stamp } : {}, keep = [0, 12, 18, 20].includes(d.g);
      for (const [k, size, bt] of d.f) {
        if (keep && p + size <= buf.byteLength) {
          if (bt === 7) m[k] = new TextDecoder().decode(new Uint8Array(buf, p, size)).split("\0")[0];
          else { const t = FT[bt] || FT[bt & 0x1f]; if (t && size >= t[1]) { const x = v["get" + t[0]](p, d.le); if (!(x === t[2] || Number.isNaN(x))) m[k] = x; } }
        }
        p += size;
      }
      p += d.extra; if (m[253]) lastT = m[253];
      if (d.g === 0) maker = m[1]; else if (d.g === 12 && m[3]) names.push(m[3]); else if (d.g === 18) ses.push(m); else if (d.g === 20) { if (m[7] != null) pw.push(m[7]); if (m[3]) hr.push(m[3]); }
    }
    const one = ses.length === 1;
    return ses.filter(m => m[2]).map((m, i) => {
      let type = SPORT[m[5]] || "Workout"; const sub = m[6], nm = names[i] || names[0] || "";
      if (type === "Ride" && (sub === 6 || sub === 58)) type = "VirtualRide"; if (sub === 20 || /strength|сил/i.test(nm)) type = "WeightTraining"; if (type === "Workout") type = typeOf(nm);
      return act({ date: local((m[2] + 631065600) * 1000), type, name: nm || type, moving: (m[8] ?? m[7] ?? 0) / 1000, distKm: m[9] ? m[9] / 1e5 : null, avgHr: m[16] ?? (one && hr.length ? hr.reduce((a, x) => a + x, 0) / hr.length : null), maxHr: m[17] ?? (one && hr.length ? hr.reduce((a, x) => Math.max(a, x), 0) : null), cadence: m[18], avgW: m[20], np: m[34] ?? (one ? normPower(pw) : null), load: m[35] ? m[35] / 10 : null, ftp: m[45] || null, elev: m[22], kcal: m[11], device: MAKER[maker] || "Файл FIT" });
    });
  }

  // ---------- GPX, TCX ----------
  const xml = t => { const d = new DOMParser().parseFromString(t, "text/xml"); if (d.querySelector("parsererror")) throw new Error("Файл пошкоджений: XML не читається"); return d; };
  const kids = (e, n) => [...e.getElementsByTagNameNS("*", n)], txt = (e, n) => kids(e, n)[0]?.textContent?.trim();
  function gpx(t) {
    return kids(xml(t), "trk").map(k => {
      const P = kids(k, "trkpt").map(p => ({ t: Date.parse(txt(p, "time")), la: +p.getAttribute("lat"), lo: +p.getAttribute("lon"), e: num(txt(p, "ele")), h: num(txt(p, "hr")), w: num(txt(p, "power") ?? txt(p, "PowerInWatts")) })).filter(p => p.t);
      if (P.length < 2) return null; let D = 0, mv = 0, up = 0, e0 = null; const R = Math.PI / 180;
      for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dt = (b.t - a.t) / 1000, x = Math.sin((b.la - a.la) * R / 2) ** 2 + Math.cos(a.la * R) * Math.cos(b.la * R) * Math.sin((b.lo - a.lo) * R / 2) ** 2, m = 12742000 * Math.asin(Math.sqrt(x)); if (dt > 0 && m / dt > .4) { mv += Math.min(dt, 60); D += m; } if (b.e != null) { e0 ??= b.e; if (Math.abs(b.e - e0) >= 3) { if (b.e > e0) up += b.e - e0; e0 = b.e; } } }
      const h = P.map(p => p.h).filter(Boolean), w = P.map(p => p.w).filter(x => x != null), name = kids(k, "name")[0]?.textContent?.trim() || "Тренування", type = typeOf(txt(k, "type") || name);
      return act({ date: local(P[0].t), type: type === "Workout" && D > 0 ? D / Math.max(1, mv) > 4.6 ? "Ride" : "Run" : type, name, moving: mv || (P.at(-1).t - P[0].t) / 1000, distKm: D / 1000, elev: up, avgHr: h.length ? h.reduce((a, x) => a + x, 0) / h.length : null, maxHr: h.reduce((a, x) => Math.max(a, x), 0) || null, avgW: w.length ? w.reduce((a, x) => a + x, 0) / w.length : null, np: normPower(w), device: "Файл GPX" });
    }).filter(Boolean);
  }
  function tcx(t) {
    return kids(xml(t), "Activity").map(a => {
      const L = kids(a, "Lap"); let mv = 0, D = 0, k = 0, hs = 0, hx = 0; const w = kids(a, "Watts").map(x => num(x.textContent)).filter(x => x != null);
      for (const l of L) { const s = num(txt(l, "TotalTimeSeconds")) || 0; mv += s; D += num(txt(l, "DistanceMeters")) || 0; k += num(txt(l, "Calories")) || 0; const h = kids(l, "AverageHeartRateBpm")[0], x = kids(l, "MaximumHeartRateBpm")[0]; if (h) hs += (num(txt(h, "Value")) || 0) * s; if (x) hx = Math.max(hx, num(txt(x, "Value")) || 0); }
      const type = typeOf(a.getAttribute("Sport") || ""), id = Date.parse(txt(a, "Id") || L[0]?.getAttribute("StartTime")); if (!id || !mv) return null;
      return act({ date: local(id), type, name: txt(a, "Notes") || type, moving: mv, distKm: D / 1000, kcal: k || null, avgHr: hs ? hs / mv : null, maxHr: hx || null, avgW: w.length ? w.reduce((x, y) => x + y, 0) / w.length : null, np: normPower(w), device: "Файл TCX" });
    }).filter(Boolean);
  }

  // ---------- CSV ----------
  function csv(t) {
    t = t.replace(/^\ufeff/, ""); const head = t.slice(0, t.indexOf("\n") + 1 || t.length), sep = [",", ";", "\t"].map(c => [head.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = []; let row = [], c = "", q = false;
    for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === sep) { row.push(c); c = ""; } else if (x === "\n") { row.push(c.replace(/\r$/, "")); rows.push(row); row = []; c = ""; } else c += x; }
    if (c || row.length) { row.push(c); rows.push(row); }
    const H = (rows.shift() || []).map(h => h.trim().toLowerCase()), seen = {}, K = H.map(h => { seen[h] = (seen[h] || 0) + 1; return seen[h] > 1 ? `${h}#${seen[h]}` : h; });
    return { H: K, rows: rows.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(K.map((k, i) => [k, (r[i] ?? "").trim()]))) };
  }
  // колонки щоденних показників у довільній таблиці: слово в назві → поле
  const WELL = [["weight", /^(weight|вага|маса|body ?mass|bodyweight)/], ["hrv", /hrv|rmssd|варіабельн/], ["rhr", /rhr|resting|пульс.*споко|lowest.*heart/], ["sleepScore", /sleep.*score|оцінка.*сн/], ["sleepSecs", /^(total )?sleep|^сон|asleep/], ["steps", /step|крок/], ["stress", /^(avg |average )?stress|стрес/], ["resp", /respirat|дихан/], ["spo2", /spo|сатурац/], ["vo2max", /vo2/]];
  function table(t) {
    const { H, rows } = csv(t), has = (...k) => k.every(x => H.includes(x)); if (!rows.length) throw new Error("Таблиця порожня");
    if (has("activity id", "activity date")) return { kind: "Strava, таблиця", activities: rows.map(r => { const d = asUTC(parts(r["activity date"])), m = num(r["moving time"]) || num(r["elapsed time"]); return d && m ? act({ id: "s" + r["activity id"], date: d, type: r["activity type"].replace(/\s/g, "") === "WeightTraining" ? "WeightTraining" : typeOf(r["activity type"]), name: r["activity name"], moving: m, distKm: r["distance#2"] ? num(r["distance#2"]) / 1000 : num(r.distance), avgHr: num(r["average heart rate"]), maxHr: num(r["max heart rate#2"] || r["max heart rate"]), avgW: num(r["average watts"]), np: num(r["weighted average power"]), cadence: num(r["average cadence"]), elev: num(r["elevation gain"]), kcal: num(r.calories), device: "Strava" }) : null; }).filter(Boolean) };
    if (has("activity type", "date", "title")) { const np = H.find(h => /normalized power/.test(h)), tss = H.find(h => /training stress/.test(h)); return { kind: "Garmin Connect, таблиця", activities: rows.map(r => { const d = asLocal(parts(r.date)), m = secs(r["moving time"] && r["moving time"] !== "00:00:00" ? r["moving time"] : r.time); const type = typeOf(r["activity type"]); return d && m ? act({ date: d, type, name: r.title, moving: m, distKm: type === "Swim" ? num(r.distance) / 1000 : num(r.distance), avgHr: num(r["avg hr"]), maxHr: num(r["max hr"]), np: num(r[np]), avgW: num(r["avg power"]), load: num(r[tss]), elev: num(r["total ascent"]), kcal: num(r.calories), device: "Garmin" }) : null; }).filter(Boolean) }; }
    if (has("exercise_title", "start_time") || has("exercise name", "workout name")) return lifts(rows, H);
    const dc = H.find(h => /^(date|дата|day|день|time|start_?date|datetime|timestamp)/.test(h)); if (!dc) throw new Error("Не знайшов колонки з датою");
    const mv = H.find(h => /^(duration|moving|elapsed|тривал|час, ?хв|хвилин|minutes|mins)/.test(h)), kind = H.find(h => /^(type|sport|вид|activity|тип)/.test(h));
    if (mv && kind) { const g = rx => H.find(h => rx.test(h)), D = g(/dist|відст|км/), hr = g(/(avg|average|сер).*(hr|heart|пульс)|^hr$|^пульс/), hx = g(/max.*(hr|heart|пульс)/), ld = g(/load|tss|навант/), nm = g(/^(name|title|назва)/); return { kind: "Таблиця тренувань", activities: rows.map(r => { const d = asLocal(parts(r[dc])); let m = secs(r[mv]); if (!/:|h/i.test(r[mv]) && !/sec|сек|moving/.test(mv)) m *= 60; return d && m ? act({ date: d, type: typeOf(r[kind]), name: r[nm] || r[kind], moving: m, distKm: num(r[D]), avgHr: num(r[hr]), maxHr: num(r[hx]), load: num(r[ld]), device: "Таблиця" }) : null; }).filter(Boolean) }; }
    const used = new Set(), cols = WELL.map(([k, rx]) => { const h = H.find(x => !used.has(x) && x !== dc && rx.test(x)); if (h) used.add(h); return h && [k, h]; }).filter(Boolean); if (!cols.length) throw new Error("Не впізнав колонок. Потрібні дата і хоча б один показник (вага, HRV, пульс спокою, сон, кроки) або дата, вид і тривалість тренування");
    const wellness = {}; for (const r of rows) { const d = asLocal(parts(r[dc]))?.slice(0, 10); if (!d) continue; const o = wellness[d] ??= {}; for (const [k, h] of cols) { let v = num(r[h]); if (k === "sleepSecs") { v = /:/.test(r[h]) ? secs(r[h]) : v == null ? null : v <= 16 ? v * 3600 : v <= 1000 ? v * 60 : v; if (v != null && /:/.test(r[h]) && r[h].split(":").length === 2) v *= 60; } if (k === "weight" && /lb|фунт/.test(h) && v) v *= .45359237; if (v != null && v > 0) o[k] = k === "weight" ? r1(v) : r0(v); } }
    return { kind: "Таблиця показників", wellness };
  }
  // Hevy і Strong: рядок — підхід
  function lifts(rows, H) {
    const hevy = H.includes("exercise_title"), by = new Map(), wc = H.find(h => /^weight(_kg|_lbs)?( \(\w+\))?$/.test(h)), lb = /lb/.test(wc || "") || rows.some(r => /lb/i.test(r["weight unit"] || ""));
    for (const r of rows) {
      const t0 = parts(hevy ? r.start_time : r.date); if (!t0) continue; if (/warm/i.test(r.set_type || "") || /^(W|Note|Rest)/i.test(r["set order"] || "")) continue;
      const k = asLocal(t0), w = by.get(k) || { date: k, title: (hevy ? r.title : r["workout name"]) || "Силове", ex: new Map() }; by.set(k, w);
      const t1 = hevy && parts(r.end_time); w.secs ??= t1 ? (Date.UTC(t1[0], t1[1] - 1, t1[2], t1[3], t1[4]) - Date.UTC(t0[0], t0[1] - 1, t0[2], t0[3], t0[4])) / 1000 : secs(r.duration || r["workout duration"]);
      const n = hevy ? r.exercise_title : r["exercise name"], s = { w: num(r[wc]), r: num(r.reps), t: num(r.duration_seconds ?? r.seconds), rpe: num(r.rpe) }; if (lb && s.w) s.w = r1(s.w * .45359237); if (!s.r && !s.t) continue;
      if (!w.ex.has(n)) w.ex.set(n, []); w.ex.get(n).push(s);
    }
    const strength = [...by.values()].filter(w => w.ex.size).map(w => ({ date: w.date, title: w.title, secs: w.secs || 3600, ex: [...w.ex].map(([name, sets]) => ({ name, sets })) }));
    return { kind: hevy ? "Hevy" : "Strong", strength, activities: strength.map(w => act({ date: w.date, type: "WeightTraining", name: w.title, moving: w.secs, device: hevy ? "Hevy" : "Strong" })) };
  }

  // ---------- Apple Health ----------
  // export.xml буває на гігабайти, тому читається потоком, рядок за рядком.
  async function apple(stream, tick) {
    const W = {}, acts = [], day = d => W[d] ??= {}, sum = {}, sl = {}, avg = {}; let cur = null, rest = "", n = 0;
    const at = (s, k) => { const i = s.indexOf(` ${k}="`); if (i < 0) return null; const j = i + k.length + 3; return s.slice(j, s.indexOf('"', j)); };
    const Q = { HeartRateVariabilitySDNN: "hrv", RestingHeartRate: "rhr", BodyMass: "weight", OxygenSaturation: "spo2", RespiratoryRate: "resp", VO2Max: "vo2max" }, ms = s => Date.parse(s.replace(/^(\S+) (\S+) ([+-]\d\d)(\d\d)$/, "$1T$2$3:$4"));
    const line = s => {
      if (s.includes("<Record ")) {
        const t = at(s, "type") || "", k = Q[t.replace("HKQuantityTypeIdentifier", "")];
        if (k) { const d = (at(s, "endDate") || "").slice(0, 10); let v = +at(s, "value"); if (!d || !isFinite(v)) return; if (k === "weight" && at(s, "unit") === "lb") v *= .45359237; if (k === "spo2" && v <= 1) v *= 100; const a = (avg[k] ??= {})[d] ??= [0, 0]; a[0] += v; a[1]++; }
        else if (t === "HKQuantityTypeIdentifierStepCount") { const d = (at(s, "startDate") || "").slice(0, 10), q = (sum[d] ??= {}), src = at(s, "sourceName") || ""; q[src] = (q[src] || 0) + (+at(s, "value") || 0); }
        else if (t === "HKCategoryTypeIdentifierSleepAnalysis") { const e = at(s, "endDate"), b = at(s, "startDate"); if (!e || !b) return; const v = (at(s, "value") || "").replace("HKCategoryValueSleepAnalysis", ""), q = ((sl[e.slice(0, 10)] ??= {})[at(s, "sourceName") || ""] ??= {}); q[v] = (q[v] || 0) + (ms(e) - ms(b)) / 1000; }
      } else if (s.includes("<Workout ")) {
        const u = at(s, "durationUnit"), v = +at(s, "duration") || 0, b = at(s, "startDate"); if (!b) return; const nm = (at(s, "workoutActivityType") || "").replace("HKWorkoutActivityType", "");
        cur = { date: b.slice(0, 16).replace(" ", "T"), type: typeOf(nm.replace(/([a-z])([A-Z])/g, "$1 $2")), name: nm.replace(/([a-z])([A-Z])/g, "$1 $2"), moving: u === "sec" ? v : u === "hr" ? v * 3600 : v * 60, device: "Apple Health" };
        const km = at(s, "totalDistance"); if (km) cur.distKm = +km * (at(s, "totalDistanceUnit") === "mi" ? 1.609344 : 1); const kc = at(s, "totalEnergyBurned"); if (kc) cur.kcal = +kc; if (/\/>\s*$/.test(s)) { acts.push(act(cur)); cur = null; }
      } else if (cur && s.includes("<WorkoutStatistics ")) {
        const t = at(s, "type") || ""; if (/HeartRate$/.test(t)) { cur.avgHr = +at(s, "average"); cur.maxHr = +at(s, "maximum"); } else if (/Distance/.test(t)) { const u = at(s, "unit"); cur.distKm = +at(s, "sum") * (u === "mi" ? 1.609344 : u === "m" ? .001 : 1); } else if (/ActiveEnergy/.test(t)) cur.kcal = +at(s, "sum");
      } else if (cur && s.includes("</Workout>")) { acts.push(act(cur)); cur = null; }
    };
    const rd = stream.pipeThrough(new TextDecoderStream()).getReader();
    for (; ;) { const { value, done } = await rd.read(); if (done) break; n += value.length; const L = (rest + value).split("\n"); rest = L.pop(); L.forEach(line); tick?.(n); }
    if (rest) line(rest);
    for (const k in avg) for (const d in avg[k]) { const [a, c] = avg[k][d]; day(d)[k] = k === "weight" || k === "resp" ? r1(a / c) : r0(a / c); }
    // кроки й сон пишуть кілька пристроїв одночасно: беремо одне джерело з найбільшим підсумком, а не суму
    for (const d in sum) day(d).steps = r0(Math.max(...Object.values(sum[d])));
    for (const d in sl) { const T = q => (q.AsleepCore || 0) + (q.AsleepDeep || 0) + (q.AsleepREM || 0) + (q.AsleepUnspecified || 0) + (q.Asleep || 0), b = Object.values(sl[d]).sort((x, y) => T(y) - T(x))[0], t = T(b); if (t > 3600) Object.assign(day(d), { sleepSecs: r0(t), ...(b.AsleepDeep || b.AsleepREM ? { deep: r0(b.AsleepDeep || 0), light: r0(b.AsleepCore || 0), rem: r0(b.AsleepREM || 0), awake: r0(b.Awake || 0) } : {}) }); }
    return { kind: "Apple Health", activities: acts.filter(a => a.moving > 60), wellness: W };
  }

  // ---------- ZIP ----------
  async function zip(file) {
    const tail = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()); let i = tail.byteLength - 22; while (i >= 0 && tail.getUint32(i, true) !== 0x06054b50) i--; if (i < 0) throw new Error("Архів пошкоджений або це не ZIP");
    const n = tail.getUint16(i + 10, true), off = tail.getUint32(i + 16, true), size = tail.getUint32(i + 12, true); if (off === 0xffffffff || n === 0xffff) throw new Error("Архів понад 4 ГБ. Розпакуй його і вибери файл export.xml");
    const c = await file.slice(off, off + size).arrayBuffer(), v = new DataView(c), out = []; let p = 0;
    for (let k = 0; k < n && p + 46 <= c.byteLength; k++) { const nl = v.getUint16(p + 28, true); out.push({ name: new TextDecoder().decode(new Uint8Array(c, p + 46, nl)), m: v.getUint16(p + 10, true), cs: v.getUint32(p + 20, true), us: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true) }); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    const stream = async e => { const h = new DataView(await file.slice(e.at, e.at + 30).arrayBuffer()), s = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = file.slice(s, s + e.cs).stream(); return e.m === 0 ? b : b.pipeThrough(new DecompressionStream("deflate-raw")); };
    return { list: out.filter(e => !e.name.endsWith("/") && !/__MACOSX/.test(e.name)), stream };
  }
  const join = l => l.reduce((a, x) => ({ kind: a.kind || x.kind, activities: a.activities.concat(x.activities || []), wellness: Object.entries(x.wellness || {}).reduce((w, [d, r]) => (w[d] = { ...w[d], ...r }, w), a.wellness), strength: a.strength.concat(x.strength || []), errors: a.errors }), { activities: [], wellness: {}, strength: [], errors: [] });

  async function blob(name, stream, tick) {
    let n = name.toLowerCase(); if (n.endsWith(".gz")) { stream = stream.pipeThrough(new DecompressionStream("gzip")); n = n.slice(0, -3); }
    const res = new Response(stream);
    if (n.endsWith(".fit")) return { kind: "FIT", activities: fit(await res.arrayBuffer()) };
    if (n.endsWith(".xml")) return apple(res.body, tick);
    const t = await res.text();
    if (n.endsWith(".gpx")) return { kind: "GPX", activities: gpx(t.trim()) }; if (n.endsWith(".tcx")) return { kind: "TCX", activities: tcx(t.trim()) };
    if (/\.(csv|tsv|txt)$/.test(n)) return table(t);
    throw new Error("Цей тип файла не підтримується. Підходять FIT, GPX, TCX, CSV, ZIP і export.xml з Apple Health");
  }
  async function parse(file, tick) {
    if (!/\.zip$/i.test(file.name)) return join([await blob(file.name, file.stream(), tick)]);
    const z = await zip(file), xmls = z.list.filter(e => /\.xml$/i.test(e.name) && !/_cda\.xml$/i.test(e.name)).sort((a, b) => b.us - a.us);
    if (xmls[0]) return join([await apple(await z.stream(xmls[0]), n => tick?.(n, xmls[0].us))]);
    // архів Strava: таблиця містить усе потрібне, окремі файли треків не читаємо
    const main = z.list.find(e => /(^|\/)activities\.csv$/i.test(e.name)), L = main ? [main] : z.list.filter(e => /\.(fit|gpx|tcx)(\.gz)?$|\.csv$/i.test(e.name)); if (!L.length) throw new Error("В архіві немає файлів тренувань");
    const out = [], errors = []; for (let i = 0; i < L.length; i++) { try { out.push(await blob(L[i].name, await z.stream(L[i]))); } catch (e) { errors.push(`${L[i].name}: ${e.message}`); } tick?.(i + 1, L.length); }
    if (!out.length) throw new Error(errors[0]); return { ...join(out), errors };
  }

  // силові з Hevy / Strong → план і записи журналу сайту (текст + відмічені підходи)
  function toJournal(list) {
    const workouts = [], logs = {}, now = new Date().toISOString();
    for (const w of list) {
      let id = "imp-" + w.date.replace(/[^\d]/g, ""); while (logs[id]) id += "b";
      const clean = s => s.replace(/[@/#=|]/g, " ").replace(/\s+(\d+)\s*[xх×]\s*\d+/g, " ").replace(/\s{2,}/g, " ").trim();
      const text = w.ex.map(e => { const s = e.sets[0], kg = Math.max(...e.sets.map(x => x.w || 0)); return `- ${clean(e.name)} ${e.sets.length}x${s.r || (s.t || 30) + "с"}${kg ? ` @${kg}кг` : ""}`; }).join("\n");
      const plan = { id, date: w.date.slice(0, 10), time: w.date.slice(11, 16), sport: "strength", title: w.title, text, mins: Math.round(w.secs / 60), src: "import" }, x = WK.session(plan), sets = {};
      x.exercises.forEach((e, i) => { const src = w.ex[i]; if (src) sets[e.key] = [...(sets[e.key] || []), ...src.sets.map(s => ({ w: s.w || "", r: s.r || s.t, done: true }))]; });
      const st = new Date(w.date), rp = w.ex.flatMap(e => e.sets.map(s => s.rpe)).filter(Boolean);
      workouts.push(plan); logs[id] = { sets, status: "done", ...(rp.length ? { rpe: Math.round(rp.reduce((a, b) => a + b, 0) / rp.length) } : {}), startedAt: st.toISOString(), finishedAt: new Date(st.getTime() + w.secs * 1000).toISOString(), updatedAt: now };
    }
    return { workouts, logs };
  }
  return { parse, fit, gpx, tcx, table, csv, parts, toJournal };
})();
