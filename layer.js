"use strict";
// Шар даних між файлами data/* і сторінками. Сторінки, як і раніше, просять AUTH.load("wellness" | "activities" | "power" | "garmin").
//  1. Додає дані, імпортовані з файлів (FIT, GPX, TCX, CSV, Apple Health — сторінка «Підключення»), без дублів.
//  2. Дораховує те, чого джерело не дає: навантаження тренування, CTL/ATL/ramp, гостре й хронічне навантаження, таблиці сну.
// Якщо джерела вже дали все (intervals.icu + Garmin) і файлів не додавали, дані проходять без жодних змін.
window.LAYER = (() => {
  const A_COLS = ["date", "type", "name", "moving", "distKm", "load", "avgHr", "maxHr", "trimp", "intensity", "hrZones", "avgW", "np", "pZones", "ef", "decoupling", "pmFtp", "cadence", "elev", "kcal", "hrr", "polarization", "trainer", "ftp", "vi", "kj", "strain", "powerHr", "wbalDep", "device", "id"];
  const W_COLS = ["date", "ctl", "atl", "ramp", "load", "hrv", "rhr", "sleepSecs", "sleepScore", "sleepQuality", "steps", "weight", "readiness", "vo2max", "deep", "light", "rem", "awake", "resp", "spo2", "stress"];
  const add = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const objs = t => t?.rows ? t.rows.map(r => Object.fromEntries(t.cols.map((c, i) => [c, r[i]]))) : [];
  const table = (rows, cols) => { const extra = [...new Set(rows.flatMap(Object.keys))].filter(k => !cols.includes(k)), all = [...cols, ...extra]; return { cols: all, rows: rows.map(r => all.map(c => r[c] ?? null)) }; };
  const r1 = v => v == null ? null : Math.round(v * 10) / 10, has = v => v != null && v !== "";
  const med = a => { const v = a.filter(has).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
  const min = s => Date.parse(s.slice(0, 16) + ":00Z") / 6e4;

  // ---------- злиття ----------
  // Одне тренування з двох джерел: старт ближче ніж 10 хв, або проміжки перекриваються більш ніж наполовину коротшого, і вид не суперечить.
  function same(a, b) {
    const s1 = min(a.date), s2 = min(b.date), d1 = (a.moving || 0) / 60, d2 = (b.moving || 0) / 60;
    const k1 = PROF.kind(a), k2 = PROF.kind(b); if (k1 !== k2 && k1 !== "other" && k2 !== "other") return false;
    if (Math.abs(s1 - s2) < 10) return true;
    return Math.min(s1 + d1, s2 + d2) - Math.max(s1, s2) > Math.min(d1, d2) * .5 && Math.min(d1, d2) > 5;
  }
  const fill = (a, b) => { for (const k in b) if (!has(a[k]) && has(b[k])) a[k] = b[k]; return a; };
  function mergeActs(base, extra) {
    const out = base.map(x => ({ ...x })), by = {}; out.forEach(a => (by[a.date.slice(0, 10)] ??= []).push(a));
    for (const e of extra) {
      const d = e.date.slice(0, 10), hit = [d, add(d, -1), add(d, 1)].flatMap(x => by[x] || []).find(a => a.id === e.id || same(a, e));
      if (hit) fill(hit, e); else { const n = { ...e }; out.push(n); (by[d] ??= []).push(n); }
    }
    return out.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
  }
  function mergeWell(base, extra) {
    const by = {}; base.forEach(r => by[r.date] = { ...r }); Object.entries(extra || {}).forEach(([d, r]) => by[d] = fill(by[d] || { date: d }, { ...r, date: d }));
    return Object.values(by).sort((a, b) => a.date < b.date ? -1 : 1);
  }

  // ---------- навантаження одного тренування ----------
  // Шкала як у TSS: 100 = година на порозі. Потужність → NP/FTP; інакше пульс → TRIMP Баністера, поділений на TRIMP години на порозі;
  // інакше — типове навантаження години цього виду. Оцінка грубіша згори вниз, тому джерело записується в loadSrc.
  const HOUR = { bike: 50, run: 65, swim: 55, str: 40, bjj: 65, rest: 35, other: 35 };
  function loadOf(a, b) {
    const h = (a.moving || 0) / 3600; if (!h) return null;
    const f = a.ftp || b.ftp, w = a.np || (a.avgW && a.avgW * 1.03);
    if (w && f && PROF.kind(a) === "bike") return [h * (w / f) ** 2 * 100, "power"];
    if (a.avgHr && b.maxHr > b.rhr) {
      const y = b.sex === "F" ? 1.67 : 1.92, k = b.sex === "F" ? .86 : .64, x = hr => Math.max(0, Math.min(1, (hr - b.rhr) / (b.maxHr - b.rhr))), t = r => 60 * r * k * Math.exp(y * r);
      return [h * t(x(a.avgHr)) / t(x(b.lthr || b.rhr + .85 * (b.maxHr - b.rhr))) * 100, "hr"];
    }
    return [h * (HOUR[PROF.kind(a)] || 35), "time"];
  }
  function body(P, W, acts) {
    let own = {}; try { own = JSON.parse(localStorage.getItem("td_profile_body") || "{}") || {}; } catch { }
    const z = P?.zones || {}, age = own.birth ? new Date().getFullYear() - own.birth : P?.age, seen = Math.max(0, ...acts.map(a => a.maxHr || 0).filter(x => x < 215));
    const maxHr = +own.maxHr || z.maxHr || Math.max(age ? Math.round(208 - .7 * age) : 185, seen);
    return { sex: own.sex, age, maxHr, lthr: +own.lthr || z.lthr || null, rhr: med(W.slice(-60).map(r => r.rhr)) || z.rhr || 60, ftp: +own.ftp || z.ftp || null, weight: [...W].reverse().find(r => has(r.weight))?.weight || +own.weight || P?.weight || null, own };
  }

  // ---------- CTL / ATL ----------
  // Продовжує ряд джерела з останнього дня, де він є; якщо ряду немає — рахує з першого тренування (стала часу 42 і 7 днів).
  function fitness(W, acts, today) {
    const L = {}; acts.forEach(a => { if (a.load) L[a.date.slice(0, 10)] = (L[a.date.slice(0, 10)] || 0) + a.load; });
    const by = Object.fromEntries(W.map(r => [r.date, r])), last = [...W].reverse().find(r => has(r.ctl) && has(r.atl));
    const first = [W[0]?.date, acts[0]?.date.slice(0, 10)].filter(Boolean).sort()[0]; if (!first) return W;
    // надто довгу історію не малюємо по днях, але в розрахунку враховуємо
    const from = add(today, -730); let c = last?.ctl ?? 0, a = last?.atl ?? 0; const h = [];
    for (let d = last ? add(last.date, 1) : first; d <= today; d = add(d, 1)) {
      const l = L[d] || 0; c += (l - c) / 42; a += (l - a) / 7; h.push(c); if (d < from && !by[d]) continue;
      const r = by[d] ??= { date: d }; r.ctl = r1(c); r.atl = r1(a); r.load ??= Math.round(l); r.ramp = r1(c - (h.length > 7 ? h.at(-8) : last?.ctl ?? 0));
    }
    return Object.values(by).filter(r => r.date <= today).sort((x, y) => x.date < y.date ? -1 : 1);
  }

  // ---------- таблиці у формі garmin.json для тих, у кого немає Garmin ----------
  function device(W, acts, today) {
    const wr = W.filter(r => r.date <= today), G = { derived: true, date: today, source: "інші джерела", activities: [] };
    const dd = wr.slice(-28).filter(r => has(r.rhr) || has(r.steps) || has(r.stress));
    G.dailyCols = ["date", "rhr", "stress", "bbHigh", "bbLow", "bbCharged", "bbDrained", "steps", "modMin", "vigMin", "kcal", "spo2", "resp"];
    G.daily = dd.map(r => [r.date, r.rhr ?? null, r.stress ?? null, null, null, null, null, r.steps ?? null, null, null, null, r.spo2 ?? null, r.resp ?? null]);
    G.sleepCols = ["date", "score", "total", "deep", "light", "rem", "awake", "resp", "spo2", "skinTempC", "bbGain", "needMin", "restless", "stress"];
    G.sleepWeek = wr.slice(-7).filter(r => r.sleepSecs).map(r => [r.date, r.sleepScore ?? null, r.sleepSecs, r.deep ?? null, r.light ?? null, r.rem ?? null, r.awake ?? null, r.resp ?? null, r.spo2 ?? null, null, null, null, null, null]);
    const L = {}; acts.forEach(a => { if (a.load) L[a.date.slice(0, 10)] = (L[a.date.slice(0, 10)] || 0) + a.load; });
    const sum = (d, n) => { let s = 0; for (let k = 0; k < n; k++) s += L[add(d, -k)] || 0; return s; };
    if (acts.length) G.loadHistory = Array.from({ length: 42 }, (_, i) => { const d = add(today, i - 41), a = sum(d, 7), c = sum(d, 28) / 4; return [d, Math.round(a), Math.round(c), c ? Math.round(a / c * 100) / 100 : null]; });
    const l = wr.at(-1); if (l?.sleepSecs) G.sleepNight = { score: l.sleepScore ?? null };
    if (!G.daily.length) delete G.daily; if (!G.sleepWeek.length) delete G.sleepWeek;
    return G;
  }

  function compose({ W, A, P, G }, imp, today) {
    let acts = mergeActs(objs(A), imp?.activities || []), well = mergeWell(objs(W), imp?.wellness);
    const b = body(P, well, acts);
    acts.forEach(a => { if (!has(a.load)) { const l = loadOf(a, b); if (l) { a.load = Math.round(l[0]); a.loadSrc = l[1]; } } if (!a.np && a.avgW && PROF.kind(a) === "bike") a.np = a.avgW; });
    if (acts.length || well.length) well = fitness(well, acts, today);
    const pw = P || (b.ftp || b.weight || b.lthr || b.own.maxHr ? { zones: {} } : null);
    if (pw) { pw.zones = { ...pw.zones }; if (b.own.ftp || !pw.zones.ftp) pw.zones.ftp = b.ftp; pw.zones.lthr ??= b.lthr; pw.zones.maxHr ??= b.maxHr; pw.weight ??= b.weight; pw.age ??= b.age; }
    return { wellness: well.length ? table(well, W_COLS) : null, activities: acts.length || well.length ? table(acts, A_COLS) : null, power: pw, garmin: G || (well.length ? device(well, acts, today) : null) };
  }

  // ---------- імпортоване з файлів: сховище на пристрої ----------
  const DB = "forma-import" + (window.MODE?.kind ? "-" + MODE.kind : "");
  const db = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  async function get() { try { const d = await db(); return await new Promise(ok => { const q = d.transaction("k").objectStore("k").get("all"); q.onsuccess = () => { ok(q.result || null); d.close(); }; q.onerror = () => ok(null); }); } catch { return null; } }
  async function put(v) { const d = await db(); await new Promise((ok, no) => { const t = d.transaction("k", "readwrite"); v ? t.objectStore("k").put(v, "all") : t.objectStore("k").delete("all"); t.oncomplete = ok; t.onerror = () => no(t.error); }); d.close(); memo = null; }
  // додати розібране з файла до збереженого: повторний імпорт того самого файла нічого не дублює
  async function addImport(x, name) {
    const cur = await get() || { activities: [], wellness: {}, files: [] }, n0 = cur.activities.length, w0 = Object.keys(cur.wellness).length;
    cur.activities = mergeActs(cur.activities, x.activities || []);
    for (const [d, r] of Object.entries(x.wellness || {})) cur.wellness[d] = { ...cur.wellness[d], ...Object.fromEntries(Object.entries(r).filter(([, v]) => has(v))) };
    const res = { acts: cur.activities.length - n0, days: Object.keys(cur.wellness).length - w0, seenActs: (x.activities || []).length, seenDays: Object.keys(x.wellness || {}).length };
    cur.updatedAt = new Date().toISOString(); cur.files = [{ name, at: cur.updatedAt, ...res }, ...(cur.files || [])].slice(0, 30);
    await put(cur); try { localStorage.setItem("td_import_at", JSON.stringify(cur.updatedAt)); } catch { }
    return res;
  }
  // інші пристрої: зашифрована копія imports.json у гілці journal; позначка часу — у settings.json
  async function pull(cur) {
    if (window.MODE?.kind || !window.AUTH) return cur;
    let at = null; try { at = JSON.parse(localStorage.getItem("td_settings_cache") || "null")?.imports; } catch { }
    if (!at || (cur?.syncedAt || "") >= at) return cur;
    try {
      const r = await fetch(`https://raw.githubusercontent.com/${PROF.repo}/journal/imports.json?t=${Date.now()}`, { cache: "no-store" }); if (!r.ok) return cur;
      const x = await AUTH.decrypt(await r.json()), m = { activities: mergeActs(cur?.activities || [], x.activities || []), wellness: joinDays(x.wellness, cur?.wellness), files: x.files || [], updatedAt: x.updatedAt, syncedAt: at };
      await put(m); return m;
    } catch { return cur; }
  }
  const joinDays = (a, b) => { const o = { ...a }; for (const d in b || {}) o[d] = { ...o[d], ...b[d] }; return o; };
  async function push() {
    let cur = await get(); if (!cur) return;
    // завжди зливаємо з тим, що вже лежить на GitHub: інший пристрій міг додати своє, а локальна позначка часу — застаріти
    const r = await WK.ghGet("imports.json", "journal"); let enc0 = r.data, far = null;
    if (r.sha && !enc0) { const x = await fetch(`https://raw.githubusercontent.com/${PROF.repo}/journal/imports.json?t=${Date.now()}`, { cache: "no-store" }); if (!x.ok) throw new Error("imports"); enc0 = await x.json(); } // понад 1 МБ API вмісту не віддає
    if (enc0) far = await AUTH.decrypt(enc0);
    if (far) cur = { ...cur, activities: mergeActs(cur.activities, far.activities || []), wellness: joinDays(far.wellness, cur.wellness) };
    const at = new Date().toISOString(), enc = await AUTH.encrypt({ activities: cur.activities, wellness: cur.wellness, files: cur.files, updatedAt: cur.updatedAt });
    await WK.ghPut("imports.json", "journal", () => enc, "Імпорт з файлів");
    const d = await WK.ghPut("settings.json", "journal", c => ({ ...(c || {}), imports: at, updatedAt: at }), "Імпорт з файлів");
    try { localStorage.setItem("td_settings_cache", JSON.stringify(d)); } catch { }
    await put({ ...cur, syncedAt: at });
  }

  // ---------- точка входу для AUTH.load ----------
  const NAMES = ["wellness", "activities", "power", "garmin"], KEY = { wellness: "W", activities: "A", power: "P", garmin: "G" };
  let memo = null, imp = null; const raws = {};
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: PROF.tz }).format(new Date());
  async function load(name, raw) {
    if (!NAMES.includes(name)) return raw(name);
    const get1 = n => raws[n] ??= raw(n);
    imp ??= get().then(pull);
    const [v, I] = await Promise.all([get1(name), imp]);
    const some = I && (I.activities.length || Object.keys(I.wellness).length);
    const full = name === "wellness" ? !!v && objs(v).slice(-14).some(r => has(r.ctl)) : name === "activities" ? !!v : name === "power" ? !!v : !!v;
    // потужність без імпорту чіпати нічого; активності джерела без навантаження (Strava, Polar…) потребують дорахунку
    if (!some && full && !(name === "activities" && v.src === "merged") && !(name === "wellness" && v.src === "merged")) return v;
    memo ??= Promise.all(NAMES.map(get1)).then(x => compose(Object.fromEntries(NAMES.map((n, i) => [KEY[n], x[i]])), I, today()));
    return (await memo)[name] ?? v;
  }
  return { load, compose, mergeActs, loadOf, get, put, addImport, push, A_COLS, W_COLS };
})();
