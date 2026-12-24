"use strict";
// порожній сайт: даних ще немає — кажемо, що робити, а не показуємо десяток порожніх графіків
function empty() {
  document.querySelectorAll("[data-blk]:not(#strip),.hw-banner,#perGlobal").forEach(e => e.hidden = true); document.documentElement.classList.add("nodata");
  $("updated").textContent = "Даних ще немає";
  $("strip").outerHTML = `<div class="card" id="emptyCard"><h3>Додай перші дані</h3><p style="margin:0">Підключи сервіс (intervals.icu, Garmin, Strava, Oura, WHOOP, Polar, Withings, Hevy) або завантаж файли з годинника. Графіки з'являться самі.</p><p style="margin:0;display:flex;gap:10px;flex-wrap:wrap"><a class="btn-link" href="connect.html">Підключити дані</a><a class="btn-link ghost" href="./?demo=1">Подивитись демо</a></p></div>`;
}
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const $ = id => document.getElementById(id);
const fmtDur = s => { if (s == null) return "—"; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}:${String(m).padStart(2, "0")}` : `${m} хв`; };
const dShort = d => { const [, m, dd] = d.split("-"); return `${+dd}.${m}`; };
const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const sd = a => { const v = a.filter(x => x != null); const m = avg(v); return v.length ? Math.sqrt(avg(v.map(x => (x - m) ** 2))) : null; };
const fx = (v, n = 0) => v == null || isNaN(v) ? "—" : (+v).toFixed(n);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function alpha(v, a) { const c = css(v); if (c.startsWith("#")) { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; } return c; }
function noData(canvasId, text) { const c = $(canvasId); if (c) c.parentElement.innerHTML = `<p class="note" style="margin:auto">${text}</p>`; }


const load = name => AUTH.load(name);

AUTH.ready.then(() => Promise.all(["wellness", "activities", "power", "garmin", "status"].map(load)).then(([W, A, P, G, S]) => {
  renderStatus(S);
  if (!W || !A) return empty();
  run(W, A, P || {}, G || {});
}));

// чергування тижнів (weeks.js): цей тиждень — станок чи зал
function renderWeekAlt() { const el = $("waNow"); if (el && window.WA) el.innerHTML = WA.type(WK.today()) ? "· " + WA.pill(WK.today()) : ""; }
renderWeekAlt(); addEventListener("wa:change", renderWeekAlt);
function renderStatus(S) {
  // перелік видів і джерел у шапці: за профілем і статусом збору
  if ([...PROF.sports].sort().join() !== "bike,bjj,str") $("sportsLine").textContent = PROF.order.filter(k => k !== "other" && k !== "rest").map((k, i) => { const n = PROF.ALL[k].name; return i && k !== "bjj" ? n.toLowerCase() : n; }).join(" + ");
  // підпис унизу — для профілю, відмінного від site.config.js власника
  const sl = PROF.slots, stock = S?.intervals?.ok != null && S?.garmin?.ok != null && PROF.tz === "Europe/Kyiv" && `${sl.evening} ${sl.morning} ${sl.retry}` === "23 10 12";
  if (S && (window.MODE?.kind || !stock)) $("howLine").textContent = window.MODE?.kind ? (MODE.kind === "demo" ? "Це демо: дані вигадані, зміни зникнуть після закриття вкладки." : "Дані беруться з файлів, які ти додав на цьому пристрої.") : `Дані оновлюються о ${sl.evening}:00 і ${sl.morning}:00 (${PROF.tz}), повтор о ${sl.retry}:00, якщо вранці ще не було сну.`;
  if (!/mixed martial/.test(PROF.mat.match || "")) $("matLine").textContent = "";
  const src = [S?.intervals?.ok != null && "intervals.icu", S?.garmin?.ok != null && "Garmin Connect", ...Object.values(S?.sources || {}).filter(x => x.ok != null).map(x => x.name)].filter(Boolean);
  if (window.MODE?.kind) $("srcLine").textContent = MODE.kind === "demo" ? "Дані: вигадані" : "Дані: файли на цьому пристрої"; else if (S) $("srcLine").textContent = src.length ? "Дані: " + src.join(", ") : "Джерела ще не підключено";
  if (S?.generatedAt) $("updated").textContent = `Оновлено: ${new Date(S.generatedAt).toLocaleString("uk-UA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
}

// Картки, яким джерела цього користувача не дають даних (немає Garmin або вимірювача потужності), не показуються порожніми.
const NODATA = new Set();
function markNoData(G, P, acts) {
  const off = (c, ids) => c && ids.forEach(x => NODATA.add("c:" + x)), sw = G.sleepWeek || [], dl = G.daily || [];
  if (G.derived) {
    off(true, ["ціна-тренувань-за-даними-браслета", "intervals-проти-garmin"]);
    off(!G.loadBalance28, ["баланс-навантаження-за-4-тижні"]); off(!G.hrvNight, ["hrv-протягом-минулої-ночі"]); off(!G.sleepNight?.needActual, ["потреба-сну-і-режим"]);
    off(!dl.some(r => r[3] != null || r[2] != null), ["body-battery-і-стрес-за-4-тижні"]); off(!sw.some(r => r[3] != null), ["фази-сну-за-останні-7-ночей"]); off(!sw.some(r => r[7] != null || r[8] != null), ["нічні-показники-дихання-і-spo"]);
  }
  off(!P.curve?.length, ["близькість-до-рекордів", "скільки-втримаєш", "крива-потужності-за-42-дні", "моделі-ftp", "перевірка-ftp"]); off(!P.curve?.length && !P.rankGroup, ["перцентиль-у-intervals-icu"]);
  off(!P.curve?.length && !acts.some(a => a.np), ["аеробна-ефективність-заїздів-зі-станка"]);
}
// ---------- конструктор огляду: приховані блоки з Налаштувань ----------
function applyLayout(s) {
  const hidden = new Set(s?.overview?.hidden || []);
  document.querySelectorAll("[data-blk]").forEach(el => { el.hidden = hidden.has(el.dataset.blk) || PROF.blkOff(el.dataset.blk) || NODATA.has(el.dataset.blk); });
  document.querySelectorAll("section[data-blk]").forEach(sec => { const cards = sec.querySelectorAll(".card[data-blk]"); if (cards.length && [...cards].every(c => c.hidden)) sec.hidden = true; });
  document.querySelectorAll("#strip .tile[data-tile]").forEach(el => { el.hidden = hidden.has("t:" + el.dataset.tile) || PROF.blkOff("t:" + el.dataset.tile); });
  if (typeof fillStrip === "function") fillStrip();
}
try { applyLayout(JSON.parse(localStorage.getItem("td_settings_cache") || "null")); } catch { }
fetch(`https://raw.githubusercontent.com/${PROF.repo}/journal/settings.json?t=${Date.now()}`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(s => { let c = null; try { c = JSON.parse(localStorage.getItem("td_settings_cache") || "null"); } catch { } if (s && (!c?.updatedAt || (s.updatedAt || "") >= c.updatedAt)) { try { localStorage.setItem("td_settings_cache", JSON.stringify(s)); } catch { } applyLayout(s); } }).catch(() => { });

// сітка показників без «дірок»: останній плитка в неповному ряду розтягується до кінця ряду
function fillStrip() {
  const st = $("strip"); if (!st) return;
  const tiles = [...st.querySelectorAll(".tile")].filter(t => !t.hidden);
  st.style.setProperty("--n", Math.max(1, tiles.length));
  tiles.forEach(t => t.style.gridColumn = "");
  const cols = getComputedStyle(st).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  const rest = tiles.length % cols;
  if (rest && tiles.length) tiles.at(-1).style.gridColumn = `span ${cols - rest + 1}`;
}
addEventListener("resize", () => fillStrip());

// ---------- перемикач періодів графіків ----------
// Кожен графік має свій період (чипи в картці); загальний перемикач над графіками ставить один період усім.
// Вибір зберігається на пристрої. Якщо даних менше за період (Garmin віддає 4–10 тижнів), показується все наявне.
const PERIODS = [[14, "2 тиж"], [28, "4 тиж"], [42, "6 тиж"], [70, "10 тиж"], [91, "3 міс"], [182, "6 міс"], [365, "рік"]];
const lsJ = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const lsW = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const PER = { cfg: {}, glob: lsJ("td_per_glob", null), own: lsJ("td_per_own", {}), on: {} };
// ефективний період у днях: свій у картці → загальний → типовий; не довший за наявні дані
function perDays(id) { const c = PER.cfg[id]; if (!c) return 90; const v = PER.own[id] ?? PER.glob ?? c.def; return Math.min(v, c.max || v); }
function perChips(id) {
  const c = PER.cfg[id]; if (!c) return "";
  const cur = PER.own[id] ?? PER.glob ?? c.def;
  let firstAbove = true;
  return PERIODS.map(([d, t]) => {
    // варіанти, довші за наявні дані, не показуємо: замість першого з них — «усе»
    const over = c.max && d > c.max + 3; if (over && !firstAbove) return ""; if (over) firstAbove = false;
    return `<button type="button" data-per="${id}" data-d="${d}" aria-pressed="${over ? cur >= d : d === cur}"${over ? ` title="Усі наявні дані: ${c.max} дн."` : ""}>${over ? "усе" : t}</button>`;
  }).join("");
}
function perMount() {
  for (const id of Object.keys(PER.cfg)) {
    const el = $(PER.cfg[id].el || id); let box = document.querySelector(`.per[data-for="${id}"]`); const card = el?.closest(".card") || box?.parentElement; if (!card) continue;
    if (!box) { box = document.createElement("div"); box.className = "per"; box.dataset.for = id; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Період"); (card.querySelector("h3") || card.firstElementChild).after(box); }
    box.innerHTML = perChips(id);
    // обрано довше, ніж є даних: кажемо прямо, інакше здається, що графік не оновився
    const c = PER.cfg[id], want = PER.own[id] ?? PER.glob ?? c.def; let s = card.querySelector(`.per-max[data-for="${id}"]`);
    if (c.max && want > c.max + 3) { if (!s) { s = document.createElement("p"); s.className = "note per-max"; s.dataset.for = id; box.after(s); } s.textContent = `Показано все, що є: ${c.max} дн.`; } else s?.remove();
  }
  const g = $("perGlobal"); if (g) { const cur = PER.glob; g.querySelector(".per").innerHTML = PERIODS.map(([d, t]) => `<button type="button" data-perg="${d}" aria-pressed="${d === cur}">${t}</button>`).join(""); g.querySelector("[data-perreset]").hidden = !Object.keys(PER.own).length && PER.glob == null; }
}
// клітинка календаря навантаження: на телефоні підказки при наведенні немає, тож показуємо день рядком під таблицею
document.addEventListener("click", e => {
  const td = e.target.closest(".heatt td[title]"); if (!td) return;
  const t = td.closest("table"); let p = t.nextElementSibling; if (!p?.classList.contains("heat-say")) { p = document.createElement("p"); p.className = "note heat-say"; p.setAttribute("aria-live", "polite"); t.after(p); }
  t.querySelector("td.on")?.classList.remove("on"); td.classList.add("on"); p.textContent = td.title;
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-per]");
  if (b) { const id = b.dataset.per; PER.own[id] = +b.dataset.d; lsW("td_per_own", PER.own); perMount(); PER.on[id]?.(); return; }
  const g = e.target.closest("[data-perg]");
  if (g) { PER.glob = +g.dataset.perg; PER.own = {}; lsW("td_per_glob", PER.glob); lsW("td_per_own", null); perMount(); new Set(Object.values(PER.on)).forEach(f => f()); return; }
  if (e.target.closest("[data-perreset]")) { PER.glob = null; PER.own = {}; lsW("td_per_glob", null); lsW("td_per_own", null); perMount(); new Set(Object.values(PER.on)).forEach(f => f()); }
});

function run(W, A, P, G) {
  // ---------- data prep ----------
  const wr = W.rows.map(r => Object.fromEntries(W.cols.map((c, i) => [c, r[i]])));
  wr.forEach(r => r.tsb = r.ctl != null && r.atl != null ? +(r.ctl - r.atl).toFixed(1) : null);
  let acts = A.rows.map(r => Object.fromEntries(A.cols.map((c, i) => [c, r[i]])));
  const seen = new Set();
  acts = acts.filter(a => { if (!a.moving || a.moving < 60) return false; const k = a.date + a.moving; if (seen.has(k)) return false; seen.add(k); return true; });
  // силові з Garmin, яких ще немає в intervals.icu
  const tmin = s => new Date(s).getTime() / 6e4;
  (G.activities || []).filter(g => /strength|fitness_equipment|hiit/i.test(g.type || "")).forEach(g => {
    if (!acts.some(a => Math.abs(tmin(a.date) - tmin(g.start)) < 6)) acts.push({ date: g.start, type: "Strength", name: g.name || "Силове", moving: g.durS, kcal: g.kcal, avgHr: g.avgHr, maxHr: g.maxHr, load: null, device: "Garmin" });
  });
  // вид спорту і перелік видів — з профілю (profile.js): вимкнені збираються в «Інше»
  const sportOf = PROF.sportOf;
  const SPORTS = Object.fromEntries(PROF.order.map(k => [k, [PROF.ALL[k].name, PROF.ALL[k].color]]));
  acts.forEach(a => { a.sport = sportOf(a); a.day = a.date.slice(0, 10); });
  acts.sort((a, b) => a.date < b.date ? -1 : 1);

  const today = wr[wr.length - 1];
  // нічна норма HRV: 60 попередніх ночей, ln(rMSSD); z — на скільки σ минула ніч відхиляється від норми
  const HV = (() => {
    const h = wr.filter(r => r.hrv).map(r => [r.date, r.hrv]);
    if (h.length < 15) return null;
    const [date, v] = h.at(-1), base = h.slice(0, -1).slice(-60).map(x => Math.log(x[1]));
    const mu = base.reduce((a, b) => a + b, 0) / base.length, sdv = Math.sqrt(base.reduce((a, b) => a + (b - mu) ** 2, 0) / (base.length - 1));
    const w = h.slice(-7).map(x => Math.log(x[1])), w7 = Math.round(Math.exp(w.reduce((a, b) => a + b, 0) / w.length));
    return { date, v, z: (Math.log(v) - mu) / sdv, lo: Math.round(Math.exp(mu - sdv)), hi: Math.round(Math.exp(mu + sdv)), n: base.length, w7 };
  })();
  const shift = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const since42 = shift(today.date, -42), since70 = shift(today.date, -70);
  const loadByDay = {}; acts.forEach(a => { if (a.load) loadByDay[a.day] = (loadByDay[a.day] || 0) + a.load; });
  // для модулів поверх Огляду (forecast.js, health-watch.js тощо): дані вже розібрані
  window.OV = { wr, acts, today, loadByDay, SPORTS, P, G };
  markNoData(G, P, acts);
  // дані з файлів застаріли: кажемо про це прямо
  const lastDay = [acts.at(-1)?.day, [...wr].reverse().find(r => r.hrv || r.rhr || r.sleepSecs || r.weight || r.steps)?.date].filter(Boolean).sort().at(-1);
  if (G.derived && lastDay && lastDay < WK.addDays(WK.today(), -7)) $("strip").insertAdjacentHTML("beforebegin", `<div class="card" id="staleCard"><p style="margin:0">Останні дані — за ${dShort(lastDay)}${lastDay.slice(0, 4) !== WK.today().slice(0, 4) ? "." + lastDay.slice(0, 4) : ""}. <a href="connect.html">Додати свіжіші</a></p></div>`);
  const mondayOf = d => { const dt = new Date(d + "T12:00:00"); const wd = (dt.getDay() + 6) % 7; dt.setDate(dt.getDate() - wd); return dt.toISOString().slice(0, 10); };
  // тижні від since до поточного, навіть без тренувань (пропуски видно нулем)
  const blankW = () => Object.fromEntries([...PROF.order, "secs"].map(k => [k, 0]));
  function weeksFrom(since) {
    const weeks = {};
    acts.forEach(a => { const w = mondayOf(a.day); if (w < mondayOf(since)) return; weeks[w] ??= blankW(); weeks[w][a.sport] += a.load || 0; weeks[w].secs += a.moving || 0; });
    for (let w = mondayOf(since), end = mondayOf(today.date); w <= end; w = shift(w, 7)) weeks[w] ??= blankW();
    return { weeks, weekKeys: Object.keys(weeks).sort() };
  }

  const days = wr.map(r => r.date);
  const mono = [];
  for (let i = 6; i < days.length; i++) { const win = days.slice(i - 6, i + 1).map(d => loadByDay[d] || 0); const m = avg(win), s = sd(win); const tot = win.reduce((x, y) => x + y, 0); mono.push({ d: days[i], mono: s ? +(m / s).toFixed(2) : null, strain: s ? Math.round(tot * m / s) : null }); }
  const lastMono = mono[mono.length - 1] || {};

  const firstHrv = wr.findIndex(r => r.hrv != null);
  const hrvRows = firstHrv < 0 ? [] : wr.slice(firstHrv);
  hrvRows.forEach((r, i) => { const v = avg(hrvRows.slice(Math.max(0, i - 6), i + 1).map(x => x.hrv)); r.hrv7 = v != null ? +v.toFixed(1) : null; });
  const last30 = hrvRows.slice(-30);
  const hrv30 = avg(last30.map(r => r.hrv)), hrvSd30 = sd(last30.map(r => r.hrv)), rhr30 = avg(last30.map(r => r.rhr));
  const lastSleep = [...wr].reverse().find(r => r.sleepSecs);

  const hrz = {}; acts.filter(a => a.day >= since42 && a.hrZones).forEach(a => { hrz[a.sport] ??= [0, 0, 0, 0, 0]; a.hrZones.slice(0, 5).forEach((s, i) => hrz[a.sport][i] += s || 0); });
  const allZ = [0, 0, 0, 0, 0]; Object.values(hrz).forEach(z => z.forEach((s, i) => allZ[i] += s));
  const totZ = allZ.reduce((a, b) => a + b, 0) || 1;
  const lowPct = Math.round((allZ[0] + allZ[1]) / totZ * 100), midPct = Math.round(allZ[2] / totZ * 100), hiPct = 100 - lowPct - midPct;
  const bikeZ = hrz.bike || [0, 0, 0, 0, 0], bikeTot = bikeZ.reduce((a, b) => a + b, 0) || 1;
  const bikeMid = Math.round(bikeZ[2] / bikeTot * 100);
  const last6 = acts.filter(a => a.day >= since42);
  const cnt = s => last6.filter(a => a.sport === s).length;
  const hrsOf = s => last6.filter(a => a.sport === s).reduce((x, a) => x + (a.moving || 0), 0) / 3600;
  const Z = P.zones || {}, ftp = Z.ftp, wt = P.weight || today.weight;
  const pRides = acts.filter(a => a.np).slice(-6);
  // Decoupling (дрейф пульсу відносно потужності) показовий лише для рівних аеробних заїздів: в інтервальних
  // пульс у другій половині росте через самі інтервали, а не через нестачу бази. Рівний = головний ефект за зонами
  // потужності «Аеробна база» чи «Відновлення» (як у Календарі), а без зон — варіабельність потужності VI ≤ 1,06.
  const steady = a => { const fx = WK.actEffects(a); return fx ? ["base", "recovery"].includes(fx.main) : a.vi != null && a.vi <= 1.06; };
  const decs = acts.filter(a => a.np && a.decoupling != null && a.moving >= 2700 && steady(a)).slice(-6);



  // наявні дані (днів) для кожного графіка: intervals.icu — до року, Garmin — 4–10 тижнів
  const spanDays = d0 => d0 ? Math.round((new Date(today.date) - new Date(d0)) / 864e5) + 1 : 0;
  const wDays = spanDays(wr[0]?.date), aDays = spanDays(acts[0]?.day), hDays = spanDays(hrvRows[0]?.date), gaDays = spanDays((G.activities || [])[0]?.start?.slice(0, 10));
  PER.cfg = {
    cPmc: { def: 182, max: wDays }, cWeek: { def: 91, max: aDays }, cAcute: { def: 42, max: G.loadHistory?.length || 0 }, cMono: { def: 91, max: wDays },
    cHrv: { def: 91, max: hDays }, cSleep: { def: 91, max: wDays }, cBB: { def: 28, max: G.daily?.length || 0 }, cHrz: { def: 42, max: aDays },
    heat: { def: 70, max: wDays, el: "heat" }, cmp: { def: 70, max: gaDays, el: "cmpLoad" }, cost: { def: 28, max: gaDays, el: "costTbl" },
    wt: { def: 91, max: wDays, el: "wtChart" }, cv: { def: 91, max: hDays, el: "mxCv" }, endur: { def: 91, max: aDays, el: "endBody" },
  };

  // ---------- readiness (власний розрахунок) ----------
  const R = (() => {
    const comps = [];
    const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
    // HRV: минула ніч проти ТВОЄЇ нічної норми (60 ночей, логарифм rMSSD, як у HRV-guided training),
    // а не проти коридору Garmin — той рахується для 7-денного середнього, не для однієї ночі.
    if (HV) {
      let s = HV.z >= 1.5 ? 90 : HV.z >= -0.5 ? 100 : Math.max(10, Math.round(100 + (HV.z + 0.5) * 40));
      const wk = G.hrvWeek?.at(-1)?.[4];
      if (wk && wk !== "Balanced") s = Math.max(10, s - (wk === "Unbalanced" ? 10 : 20));
      comps.push(["HRV минулої ночі", s, .25, `${HV.v} мс${HV.date !== today.date ? ` (ніч на ${HV.date})` : ""}, твоя норма ${HV.lo}–${HV.hi} (${HV.n} ночей), ${HV.z >= 0 ? "+" : "−"}${Math.abs(HV.z).toFixed(1).replace(".", ",")}σ · 7 днів ${HV.w7 ?? "—"} мс, ${wk === "Balanced" ? "збалансований" : wk ? wk.toLowerCase() : "—"}`]);
    }
    const dl = (G.daily || []).map(r => Object.fromEntries((G.dailyCols || []).map((c, i) => [c, r[i]])));
    const rToday = dl.at(-1)?.rhr, rBase = avg(dl.slice(0, -1).map(x => x.rhr));
    if (rToday && rBase) { const d = rToday - rBase; comps.push(["Пульс спокою", clamp(100 - Math.max(0, d) * 14), .15, `${rToday} уд/хв, норма ${fx(rBase, 1)}`]); }
    const sn = G.sleepNight;
    if (sn?.score) comps.push(["Сон минулої ночі", sn.score, .25, `оцінка ${sn.score}`]);
    const s3 = avg((G.sleepWeek || []).slice(-3).map(r => r[1]));
    if (s3) comps.push(["Сон за 3 ночі", clamp(s3), .1, `середня оцінка ${fx(s3)}`]);
    const lh = (G.loadHistory || []).at(-1);
    if (lh?.[3] != null) { const r = lh[3]; const s = r > 1.5 ? 40 : r > 1.3 ? 70 : 100; comps.push(["Гостре навантаження", s, .15, `ACWR ${r.toFixed(2)}${r > 1.5 ? ", різкий стрибок" : r < .8 ? ", нижче звичного" : ", у нормі"}`]); }
    if (today.tsb != null) { const v = today.tsb; const s = v >= -10 ? 100 : v >= -30 ? 75 : 40; comps.push(["Форма (TSB)", s, .1, `${v > 0 ? "+" : ""}${v}`]); }
    if (!comps.length) return null;
    const wsum = comps.reduce((a, c) => a + c[2], 0);
    let score = Math.round(comps.reduce((a, c) => a + c[1] * c[2], 0) / wsum);
    // HRV суттєво нижче норми разом із підвищеним пульсом спокою — класичний сигнал недовідновлення: не вище «Помірної»
    const dual = HV && HV.z < -1.5 && rToday && rBase && rToday - rBase >= 2;
    if (dual) score = Math.min(score, 69);
    // різкий стрибок навантаження (ACWR > 1,5 за Garmin): тіло ще не адаптувалось, навіть якщо сон і HRV гарні — не вище «Помірної»
    const spike = lh?.[3] != null && lh[3] > 1.5;
    if (spike) score = Math.min(score, 69);
    const level = score >= 85 ? ["Пікова", "good"] : score >= 70 ? ["Висока", "good"] : score >= 50 ? ["Помірна", "warn"] : ["Низька", "bad"];
    return { score, level, comps, dual, spike };
  })();
  if (R) {
    const col = s => s >= 80 ? "--good" : s >= 55 ? "--warn" : "--bad";
    const adv = (R.dual ? "HRV нижче норми і пульс спокою підвищений одночасно — оцінку обмежено «Помірною». " : "") + (R.spike ? "Навантаження за тиждень різко вище звичного (ACWR понад 1,5) — оцінку обмежено «Помірною». " : "") + (R.score >= 85 ? "Можна робити ключове тренування: інтервали чи важке силове." : R.score >= 70 ? "Звичайний день: план без змін." : R.score >= 50 ? "Краще легше: Z2 або техніка, без максимальних зусиль." : "Відновлення: відпочинок або дуже легка активність.");
    $("readiness").innerHTML = `<div class="big"><span class="eyebrow">Сьогодні</span><b class="${R.level[1]}">${R.score}</b><span class="pill ${R.level[1]}">${R.level[0]}</span><span class="muted" style="font-size:13px">${adv}</span></div>
      <div class="rrows">${R.comps.map(([n, s, w, d]) => `<div class="rrow"><span class="top"><span>${n}</span><b>${s}</b></span><span class="rbar"><i style="width:${s}%;background:var(${col(s)})"></i></span><small>${esc(d)} · вага ${Math.round(w * 100)}%</small></div>`).join("")}</div>`;
  } else $("readiness").innerHTML = `<p class="note">Немає даних Garmin.</p>`;

  // для нового дизайну (v2.js, metrics.js)
  Object.assign(window.OV, { R, HV, ready: true });

  // ---------- strip ----------
  const tsbZone = t => t > 5 ? ["Свіжий", "acc"] : t >= -10 ? ["Сіра зона", "grey"] : t >= -30 ? ["Оптимальна", "good"] : ["Ризик", "bad"];
  const hw = G.hrvWeek?.at(-1);
  const tiles = [
    R && ["Готовність", R.score, "/100", R.level],
    ["Форма (TSB)", today.tsb == null ? "—" : (today.tsb > 0 ? "+" : "") + today.tsb, "", tsbZone(today.tsb ?? 0)],
    ["Фітнес (CTL)", fx(today.ctl, 1), "", [`втома ${fx(today.atl, 1)}`, "grey"]],
    ["HRV минулої ночі", HV?.v ?? today.hrv ?? hw?.[2] ?? "—", "мс", HV ? (HV.z >= -1 ? [HV.z > 1.5 ? "Вище норми" : "У нормі", "good"] : [HV.z >= -2 ? "Нижче норми" : "Значно нижче", HV.z >= -2 ? "warn" : "bad"]) : hw ? [hw[4] === "Balanced" ? "Збалансований" : "Незбалансований", hw[4] === "Balanced" ? "good" : "warn"] : ["—", "grey"]],
    ["Пульс спокою", today.rhr ?? "—", "уд/хв", [`30 дн. ${fx(rhr30)}`, "good"]],
    ["Сон", lastSleep ? (lastSleep.sleepSecs / 3600).toFixed(1) : "—", "год", [`оцінка ${lastSleep?.sleepScore ?? "—"}`, (lastSleep?.sleepScore ?? 0) >= 80 ? "good" : "warn"]],
    G.today?.bbNow != null && ["Body Battery", G.today.bbNow, "/100", [`максимум ${G.today.bbHigh ?? "—"}`, G.today.bbNow >= 50 ? "good" : "warn"]],
    ftp && ["FTP", ftp, "Вт", [wt ? `${(ftp / wt).toFixed(2)} Вт/кг` : "—", "acc"]],
  ].filter(Boolean);
  $("strip").innerHTML = tiles.map(([k, v, u, [p, c]]) => `<div class="tile" data-tile="${WK.TILES.find(x => x[1] === k)?.[0] || ""}"><span class="eyebrow">${k}</span><span class="v num">${v}<small>${u}</small></span><span class="pill ${c}">${p}</span></div>`).join("");
  try { applyLayout(JSON.parse(localStorage.getItem("td_settings_cache") || "null")); } catch { }
  fillStrip();

  // ---------- insights ----------
  const ctlMin = Math.min(...wr.filter(r => r.date >= since70 && r.ctl != null).map(r => r.ctl)), ctlMax = Math.max(...wr.filter(r => r.date >= since70 && r.ctl != null).map(r => r.ctl));
  const ctl42 = wr.find(r => r.date >= since42)?.ctl;
  const ctlRate = ctl42 != null ? (today.ctl - ctl42) / 6 : null;
  const ins = [];
  ins.push([hrv30 && R?.score >= 75 ? "--good" : "--accent", "Відновлення", `HRV у середньому <b>${fx(hrv30)} мс</b> (±${fx(hrvSd30)}) за 30 днів, пульс спокою <b>${fx(rhr30)}</b>, сон у середньому <b>${fx(avg(wr.slice(-7).map(r => r.sleepSecs)) / 3600, 1)} год</b>.${R ? ` Власна оцінка готовності <b>${R.score}</b>.` : ""}`]);
  if (G.loadBalance28) { const lb = G.loadBalance28, tot = lb.low + lb.high + lb.anaerobic || 1, hp = Math.round(lb.high / tot * 100), lp = Math.round(lb.low / tot * 100), ap = Math.round(lb.anaerobic / tot * 100); const short = hp < 30; ins.push([short ? "--warn" : "--good", short ? "Бракує інтенсивної аеробної роботи" : "Баланс навантаження", `За 4 тижні навантаження Garmin <b>${tot}</b>: легке аеробне <b>${lp}%</b>, інтенсивне аеробне <b>${hp}%</b>, анаеробне <b>${ap}%</b>. ${short ? "Мало тренувань рівня темпу, порогу і VO2max, з яких складається гонка: орієнтир Garmin — 30–60%." : ""}`]); }
  ins.push(["--accent", "Динаміка фітнесу", `CTL зараз <b>${fx(today.ctl, 1)}</b>, за 10 тижнів від ${fx(ctlMin, 1)} до ${fx(ctlMax, 1)}. Зміна за 6 тижнів ≈ <b>${ctlRate > 0 ? "+" : ""}${fx(ctlRate, 1)}</b> CTL на тиждень; стійкий ріст — 3–5 на тиждень.`]);
  ins.push([midPct > 25 ? "--warn" : "--good", "Розподіл інтенсивності", `За 6 тижнів по пульсу: <b>${lowPct}%</b> легко (Z1–Z2), <b>${midPct}%</b> темп (Z3), <b>${hiPct}%</b> поріг і вище. На велосипеді темпу <b>${bikeMid}%</b>. Поляризована модель радить ≈80% легко і ≈20% важко, з мінімумом Z3.`]);
  if (decs.length) { const bad = decs.filter(a => a.decoupling > 5).length, lastD = decs.at(-1).decoupling; ins.push([lastD > 5 ? "--bad" : bad ? "--warn" : "--good", "Аеробна стійкість", `Decoupling у рівних заїздах від 45 хв: ${decs.map(a => `${dShort(a.day)} <b>${a.decoupling}%</b>`).join(", ")}. Норма до 5%. ${lastD > 5 ? "Пульс «відпливає» відносно потужності: бракує довгих рівних Z2." : bad ? "Останній рівний заїзд у нормі." : "Аеробна база тримає."} Інтервальні заїзди не враховуються.`]); }
  else if (pRides.length) ins.push(["--grey", "Аеробна стійкість", "Серед останніх заїздів немає рівних аеробних від 45 хв, тому decoupling не рахується: в інтервальних він не показовий."]);
  if (P.models?.length && ftp) { const fs = P.models.map(m => m[1]).filter(Boolean); const lo = Math.min(...fs), hi = Math.max(...fs); const c20 = P.curve?.find(c => c[0] === 1200)?.[1]; ins.push([ftp > hi * 1.03 ? "--warn" : "--accent", "FTP проти моделей", `Встановлено <b>${ftp} Вт</b>. Моделі intervals.icu за кривою 42 днів: <b>${lo}–${hi} Вт</b>${c20 ? `, найкращі 20 хв за 42 дні <b>${c20} Вт</b> (×0,95 = ${Math.round(c20 * .95)})` : ""}. Без максимальних зусиль ці оцінки занижені — порівняння з останнім тестом у картці «Перевірка FTP».`]); }
  if (Z.lthr && Z.maxHr) { const pct = Math.round(Z.lthr / Z.maxHr * 100); ins.push([pct > 93 ? "--warn" : "--good", "Зони пульсу", `Макс. пульс у налаштуваннях <b>${Z.maxHr}</b>, LTHR <b>${Z.lthr}</b>, це ${pct}% від максимуму. Зазвичай поріг ≈ 88–92%. ${pct > 93 ? "Поріг надто близько до максимуму: один із двох, імовірно, неточний. Тест на поріг з нагрудним пульсометром уточнить зони." : ""}`]); }
  ins.push(["--grey", "Структура 6 тижнів", `${PROF.sports.length === 3 && ["bjj", "bike", "str"].every(PROF.on) ? `БЖЖ <b>${cnt("bjj")}</b> разів (${fx(hrsOf("bjj"))} год), велосипед <b>${cnt("bike")}</b> (${fx(hrsOf("bike"))} год), силових <b>${cnt("str")}</b>` : PROF.order.filter(k => k !== "other" && k !== "rest").map(k => `${esc(PROF.ALL[k].name)}: <b>${cnt(k)}</b> (${fx(hrsOf(k), 1)} год)`).join(", ")}. Монотонність тижня <b>${lastMono.mono ?? "—"}</b>${(lastMono.mono ?? 0) > 2 ? ", тиждень надто одноманітний" : ""}.`]);
  // у користувача без частини джерел деякі висновки не мають підстав: показуємо лише ті, де є дані
  const some = { "Відновлення": hrv30 || rhr30, "Динаміка фітнесу": acts.some(a => a.day >= since42) && today.ctl >= 1, "Розподіл інтенсивності": lowPct + midPct + hiPct > 0 && acts.some(a => a.hrZones && a.day >= since42), "Зони пульсу": acts.some(a => a.avgHr && a.day >= since42) };
  if (G.derived) for (let i = ins.length - 1; i >= 0; i--) if (ins[i][1] in some && !some[ins[i][1]]) ins.splice(i, 1);
  $("insights").innerHTML = ins.map(([c, h, p]) => `<div class="ins" style="--c:var(${c})"><h3>${h}</h3><p>${p}</p></div>`).join("");

  // ---------- kv blocks ----------
  const sn = G.sleepNight || {};
  const hm = m => { if (m == null) return "—"; const v = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`; };
  const NEED_FB = { NO_CHANGE_NO_ADJUSTMENTS: "без коригувань", INCREASE: "збільшена" };
  const ALIGN = { ALIGNED: ["Вирівняний", "good"], BEHIND: ["Пізніше оптимального", "warn"], AHEAD: ["Раніше оптимального", "warn"] };
  const al = sn.align;
  const lastSlp = (G.sleepWeek || []).at(-1);
  const debt = (G.sleepWeek || []).slice(-7).reduce((s, r) => s + ((r[11] || 0) * 60 - (r[2] || 0)), 0);
  $("sleepKv").innerHTML = G.sleepNight ? [
    ["Заснув / прокинувся", G.sleepWindow ? G.sleepWindow.join(" – ") : "—"],
    ["Потреба сну сьогодні", `${fmtDur((sn.needActual || 0) * 60)}${sn.needBaseline && sn.needActual !== sn.needBaseline ? ` (база ${fmtDur(sn.needBaseline * 60)})` : ""}`],
    ["Потреба на наступну ніч", sn.nextNeed ? fmtDur(sn.nextNeed * 60) : "—"],
    ["Недосип за 7 ночей", debt > 0 ? fmtDur(debt) : "немає"],
    ["Рекомендований відбій", sn.bedStartMin != null ? `${hm(sn.bedStartMin)}–${hm(sn.bedEndMin)}` : "—"],
    ["Циркадне вирівнювання", al ? `<span class="pill ${(ALIGN[al.status] || ["", "grey"])[1]}">${(ALIGN[al.status] || [al.status])[0]}</span>` : "—"],
    ["Середина сну: оптимум / факт", al ? `${hm(al.optMid)} / ${hm(al.lastMid)}` : "—"],
    ["Пробудження · стрес уві сні", `${sn.awakeCount ?? "—"} · ${fx(sn.avgStress)}`],
    ["SpO₂ уночі (сер. / мін.)", sn.spo2 ? `${fx(sn.spo2[0])}% / ${sn.spo2[1] ?? "—"}%` : "—"],
    ["Дихання уночі (мін.–макс.)", sn.resp ? `${fx(sn.resp[1])}–${fx(sn.resp[2])} вд/хв` : "—"],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("") : "";
  const PH = { deepPercentage: ["Глибокий", "--accent-3"], lightPercentage: ["Легкий", "--z2"], remPercentage: ["REM", "--z3"] };
  $("phases").innerHTML = sn.phases ? `<div class="eyebrow">Фази минулої ночі відносно ідеалу Garmin</div>` + Object.entries(PH).map(([k, [n, c]]) => { const v = sn.phases[k], [lo, hi] = sn.ideal?.[k] || []; return `<div style="display:flex;flex-direction:column;gap:4px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${n}</span><span class="num">${v ?? "—"}% <span class="muted">/ ${lo ?? "?"}–${hi ?? "?"}%</span></span></div><div style="position:relative;height:12px;background:var(--line);border-radius:3px"><div style="position:absolute;left:${lo || 0}%;width:${(hi || 0) - (lo || 0)}%;top:0;bottom:0;background:color-mix(in srgb,var(--good) 35%,transparent);border-radius:3px"></div><div style="position:absolute;left:calc(${Math.min(v || 0, 100)}% - 2px);top:-3px;bottom:-3px;width:4px;background:var(${c});border-radius:2px"></div></div></div>`; }).join("") : "";
  const t = G.today || {};
  const strToday = acts.filter(a => a.sport === "str" && a.day === today.date);
  const pct = v => v == null ? "—" : Math.round(v * 100) + "%";
  $("todayKv").innerHTML = G.today ? [
    ["Body Battery зараз", `${t.bbNow ?? "—"} (за день ${t.bbLow ?? "—"}–${t.bbHigh ?? "—"})`],
    ["Заряд / витрата", `+${t.bbCharged ?? "—"} / −${t.bbDrained ?? "—"}`],
    ["Стрес середній / максимум", `${t.stress ?? "—"} / ${t.stressMax ?? "—"}`],
    ["Час у стресі: спокій · низький · середній · високий", `${pct(t.restPct)} · ${pct(t.lowPct)} · ${pct(t.medPct)} · ${pct(t.highPct)}`],
    ["Пульс за день / спокою", `${t.hrMin ?? "—"}–${t.hrMax ?? "—"} / ${t.rhr ?? "—"} уд/хв`],
    ["Кроки", t.steps?.toLocaleString("uk") ?? "—"],
    ["Інтенсивні хвилини", `${t.modMin ?? 0} помірні, ${t.vigMin ?? 0} інтенсивні`],
    ...(G.fitnessAge ? [["Фітнес-вік", `${G.fitnessAge.fitness} (паспортний ${G.fitnessAge.chrono})`]] : []),
    ...strToday.map(a => [`Силове ${a.date.slice(11)}`, `${fmtDur(a.moving)} · пульс ${a.avgHr ?? "—"} · ${a.kcal ?? "—"} ккал`])].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("") : "";

  // ---------- ціна тренувань (Garmin) ----------
  function renderCost() {
    const nd = perDays("cost"), ga = (G.activities || []).filter(a => a.start >= shift(today.date, -nd)).slice().reverse();
    if (!ga.length) { $("costTbl").innerHTML = `<tr><td>Немає даних Garmin за цей період.</td></tr>`; $("costKv").innerHTML = ""; $("costList").innerHTML = ""; return; }
    const pn = nd % 7 ? `${nd} дн.` : `${nd / 7} тиж.`;
    const TYPE = t => /martial/.test(t || "") ? PROF.ALL.bjj.name : /cycl|bik|ride/.test(t || "") ? "Велосипед" : /strength/.test(t || "") ? "Сила" : /walk|hik/.test(t || "") ? "Ходьба" : (t || "Інше");
    const LBL = { RECOVERY: "відновлення", AEROBIC_BASE: "аеробна база", TEMPO: "темп", LACTATE_THRESHOLD: "поріг", VO2MAX: "VO2max", ANAEROBIC_CAPACITY: "анаеробна ємність", SPEED: "швидкість" };
    const groups = {}; ga.forEach(a => (groups[TYPE(a.type)] ??= []).push(a));
    $("costKv").innerHTML = Object.entries(groups).map(([k, arr]) => `<dt>${k}: ${arr.length} за ${pn}, у середньому</dt><dd>навант. ${fx(avg(arr.map(a => a.load)))} · TE ${fx(avg(arr.map(a => a.aTE)), 1)} / ${fx(avg(arr.map(a => a.anTE)), 1)} · Body Battery ${fx(avg(arr.map(a => a.bb)))} · піт ${fx(avg(arr.map(a => a.water)))} мл</dd>`).join("");
    const ds = s => { const [d, tm] = s.split("T"); const [, m, dd] = d.split("-"); return `${+dd}.${m} ${tm}`; };
    $("costList").innerHTML = ga.map(a => `<div class="cost-item"><span><b>${TYPE(a.type)}</b> · ${ds(a.start)} · ${fmtDur(a.durS)}</span><span class="muted">Навант. ${fx(a.load)} · TE ${fx(a.aTE, 1)} / ${fx(a.anTE, 1)} · ${esc(LBL[a.label] || (a.label || "—").toLowerCase())}</span><span class="muted">Body Battery ${a.bb ?? "—"} · піт ${a.water ?? "—"} мл · пульс ${fx(a.avgHr)} / ${fx(a.maxHr)}</span></div>`).join("");
    $("costTbl").innerHTML = `<thead><tr><th class="l">Дата</th><th class="l">Вид</th><th>Час</th><th>Навант. Garmin</th><th>Аероб. TE</th><th>Анаероб. TE</th><th class="l">Ефект</th><th>Body Battery</th><th>Піт, мл</th><th>Інтенс. хв</th><th>Пульс</th></tr></thead><tbody>${ga.map(a => `<tr><td class="l">${a.start.replace("T", " ")}</td><td class="l name">${TYPE(a.type)}</td><td>${fmtDur(a.durS)}</td><td>${fx(a.load)}</td><td>${fx(a.aTE, 1)}</td><td>${fx(a.anTE, 1)}</td><td class="l name">${esc(LBL[a.label] || (a.label || "—").toLowerCase())}</td><td>${a.bb ?? "—"}</td><td>${a.water ?? "—"}</td><td>${(a.modMin ?? 0) + 2 * (a.vigMin ?? 0)}</td><td>${fx(a.avgHr)}/${fx(a.maxHr)}</td></tr>`).join("")}</tbody>`;
  }  renderCost();

  const MN = { MS_2P: "Monod–Scherrer", MORTON_3P: "Morton 3P", FFT_CURVES: "FFT (intervals.icu)", ECP: "ECP" };
  $("models").innerHTML = (P.models || []).map(m => `<dt>${esc(MN[m[0]] || m[0])}</dt><dd>${m[1]} Вт${m[2] ? ` · W′ ${(m[2] / 1000).toFixed(1)} кДж` : ""}${m[3] ? ` · Pmax ${m[3]}` : ""}</dd>`).join("") + (ftp ? `<dt>Встановлений FTP</dt><dd>${ftp} Вт${wt ? ` · ${(ftp / wt).toFixed(2)} Вт/кг` : ""}</dd>` : "") + (wt ? `<dt>Вага</dt><dd>${wt} кг</dd>` : "");
  if (ftp && $("lgFtp")) $("lgFtp").lastChild.textContent = `FTP ${ftp} Вт`;
  { const c20 = P.curve?.find(c => c[0] === 1200)?.[1], c60 = P.curve?.find(c => c[0] === 3600)?.[1];
    if (c20 && (!c60 || c60 < c20 * .8) && $("curveNote")) { $("curveNote").hidden = false; $("curveNote").textContent = `Після 20 хв крива падає різко${c60 ? ` (60 хв — ${c60} Вт, ${Math.round(c60 / c20 * 100)}% від 20 хв)` : ""}: довших максимальних зусиль за 42 дні не було, тож перцентилі на 60 і 90 хв занижені.`; } }
  $("ftpNote").textContent = "W′ — запас роботи вище критичної потужності. Якщо моделі сильно розходяться, коротких максимальних зусиль мало; допоможуть окремі спроби 1, 3 і 12 хв.";
  $("effKv").innerHTML = pRides.length ? pRides.map(a => `<dt>${dShort(a.day)} · ${esc(WK.actName(a, "Заїзд"))}</dt><dd>NP ${a.np} Вт · EF ${a.ef ?? "—"} · ${steady(a) ? `dec ${a.decoupling ?? "—"}%` : `<span class="muted" title="В інтервальному заїзді decoupling не показовий">інтервали</span>`}</dd>`).join("") : "<dt>Немає заїздів з потужністю</dt><dd></dd>";
  $("powerIntro").textContent = `Заїздів з потужністю за весь період: ${acts.filter(a => a.np).length}. Решта заїздів записані з пульсом, без потужності.`;
  if (P.rankGroup) $("rankTitle").textContent = `Перцентиль у групі ${P.rankGroup === "Male" ? "«усі чоловіки»" : P.rankGroup.replace("M ", "чоловіки ")} (intervals.icu)`;
  $("ranks").innerHTML = (!Object.keys(P.rank || {}).length ? `<p class="note" style="grid-column:1/-1;margin:0">Перцентилів поки немає: intervals.icu рахує їх за кривою потужності 42 днів. З'являться після наступного оновлення даних, якщо за цей час є заїзди з потужністю.</p>` : "") + Object.entries(P.rank || {}).filter(([k]) => /s$|m$|eFTP/.test(k)).map(([k, v]) => { const c = v >= 50 ? "good" : v >= 25 ? "warn" : "grey"; return `<div class="rank"><b class="${c}">${Math.round(v)}</b><span>${k === "eFTP" && P.eftp ? `eFTP ${P.eftp.used} Вт` : k}</span></div>`; }).join("") + (P.eftp?.floored ? `<p class="note" style="grid-column:1/-1;margin:4px 0 0">eFTP intervals.icu зараз ${P.eftp.raw} Вт, нижче за твій FTP ${P.eftp.used} Вт, тому ранг eFTP порахований для ${P.eftp.used} Вт (було б ${Math.round(P.eftp.rawPct)}).</p>` : "");
  if (Z.hr) $("hrzNote").textContent = `Зони intervals.icu: Z1 до ${Z.hr[0]}, Z2 ${Z.hr[0] + 1}–${Z.hr[1]}, Z3 ${Z.hr[1] + 1}–${Z.hr[2]}, Z4 ${Z.hr[2] + 1}–${Z.hr[3]}, Z5 ${Z.hr[3] + 1}+ уд/хв.`;

  // ---------- load balance ----------
  if (G.loadBalance28) {
    const lb = G.loadBalance28, tot = lb.low + lb.high + lb.anaerobic || 1;
    const lbRow = (name, v, lo, hi, c) => { const p = v / tot * 100; return `<div style="display:flex;flex-direction:column;gap:4px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${name}</span><span class="num">${Math.round(p)}% · ${v} <span class="muted">/ орієнтир ${lo}–${hi}%</span></span></div><div style="position:relative;height:14px;background:var(--line);border-radius:3px"><div style="position:absolute;left:${lo}%;width:${hi - lo}%;top:0;bottom:0;background:color-mix(in srgb,var(--good) 35%,transparent);border-radius:3px"></div><div style="position:absolute;left:calc(${Math.min(p, 100)}% - 2px);top:-3px;bottom:-3px;width:4px;background:var(${c});border-radius:2px"></div></div></div>`; };
    $("balance").innerHTML = lbRow("Анаеробне", lb.anaerobic, 5, 25, "--z6") + lbRow("Аеробне інтенсивне", lb.high, 30, 60, "--z5") + lbRow("Аеробне легке", lb.low, 25, 55, "--z2");
  } else $("balance").innerHTML = `<p class="note">Немає даних Garmin.</p>`;

  // ---------- heatmap: intervals.icu і Garmin, однаковий вигляд ----------
  const gSport = t => { const k = /martial/.test(t || "") ? "bjj" : /cycl|bik|ride/i.test(t || "") ? "bike" : /strength/i.test(t || "") ? "str" : /run/i.test(t || "") ? "run" : /swim/i.test(t || "") ? "swim" : "other"; return PROF.on(k) ? k : "other"; };
  const gActs = (G.activities || []).filter(a => a.start).map(a => ({ day: a.start.slice(0, 10), sport: gSport(a.type), load: a.load || 0, secs: a.durS || 0 }));
  const gLoadByDay = {}; gActs.forEach(a => { if (a.load) gLoadByDay[a.day] = Math.round(((gLoadByDay[a.day] || 0) + a.load) * 10) / 10; });
  function heatmap(el, loadMap, list, col) {
    const since = shift(today.date, -perDays("heat") + 1);
    const wkMap = {}; wr.filter(r => r.date >= mondayOf(since)).forEach(r => { (wkMap[mondayOf(r.date)] ??= []).push(r.date); });
    const sportsByDay = {}; list.forEach(a => { (sportsByDay[a.day] ??= new Set()).add(a.sport); });
    // насиченість — відносно «важкого дня» саме цієї платформи (90-й перцентиль), бо шкали різні
    const vals = Object.values(loadMap).filter(Boolean).sort((x, y) => x - y), top = Math.max(30, vals[Math.floor(vals.length * .9)] || 120);
    const cell = d => { const l = Math.round(loadMap[d] || 0); const s = sportsByDay[d] ? [...sportsByDay[d]].map(x => SPORTS[x][0]).join(", ") : "відпочинок"; const op = l ? 0.18 + 0.82 * Math.min(1, l / top) : 0; return `<td title="${dShort(d)}: ${s}, навантаження ${l}"><div class="hc" style="background:${l ? `color-mix(in srgb,var(${col}) ${Math.round(op * 100)}%,var(--panel))` : "var(--bg)"};color:${op > .55 ? "var(--panel)" : "var(--muted)"}">${l || (sportsByDay[d] ? "·" : "")}</div></td>`; };
    let html = `<table class="heatt"><thead><tr><th class="l">Тиждень</th>${["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"].map(x => `<th>${x}</th>`).join("")}<th class="sum">Σ</th></tr></thead><tbody>`;
    let total = 0;
    Object.keys(wkMap).sort().forEach(m => { const ds = wkMap[m]; const wd = (new Date(ds[0] + "T12:00:00").getDay() + 6) % 7; const sum = Math.round(ds.reduce((x, d) => x + (loadMap[d] || 0), 0)); html += `<tr><td class="l wk">${dShort(m)}</td>${"<td></td>".repeat(wd)}${ds.map(cell).join("")}${"<td></td>".repeat(Math.max(0, 7 - wd - ds.length))}<td class="num sum">${sum}</td></tr>`; total += sum; });
    $(el).innerHTML = html + "</tbody></table>";
    if ($(el + "Sum")) $(el + "Sum").textContent = `Σ ${Math.round(total)} за ${Object.keys(wkMap).length} тиж.`;
  }
  function renderHeat() {
    heatmap("heat", loadByDay, acts, "--accent");
    if (gActs.length) heatmap("heatG", gLoadByDay, gActs, "--accent-3"); else $("heatG").innerHTML = `<p class="note">Немає даних Garmin.</p>`;
  }
  renderHeat();

  // ---------- intervals.icu проти Garmin: ті самі тренування (день + вид) за 70 днів ----------
  function renderCmp() {
    if (!gActs.length) { $("cmpLoad").innerHTML = `<p class="note">Немає даних Garmin для порівняння.</p>`; return; }
    const sinceC = shift(today.date, -perDays("cmp"));
    const iA = acts.filter(a => a.day >= sinceC && a.load), gA = gActs.filter(a => a.day >= sinceC && a.load);
    const usedG = new Set(), pairs = [];
    for (const a of iA) { const g = gA.find(x => !usedG.has(x) && x.day === a.day && x.sport === a.sport); if (g) { usedG.add(g); pairs.push([a, g]); } }
    const rows = ["bjj", "bike", "run", "swim", "str", "other"].filter(PROF.on).map(sp => { const ps = pairs.filter(p => p[0].sport === sp); if (!ps.length) return null; const si = ps.reduce((t, p) => t + p[0].load, 0), sg = ps.reduce((t, p) => t + p[1].load, 0); return { sp, n: ps.length, ai: si / ps.length, ag: sg / ps.length, k: sg / si }; }).filter(Boolean);
    const ti = iA.reduce((t, a) => t + a.load, 0), tg = gA.reduce((t, a) => t + a.load, 0);
    const onlyI = iA.length - pairs.length, onlyG = gA.length - usedG.size;
    const n1 = v => fx(v, 1).replace(".", ",");
    $("cmpLoad").innerHTML = `<div class="tbl-wrap"><table><thead><tr><th class="l">Вид</th><th title="Спільних тренувань">Пар</th><th title="Середнє навантаження intervals.icu">intervals</th><th title="Середнє навантаження Garmin">Garmin</th><th title="Garmin / intervals.icu">×</th></tr></thead><tbody>${rows.map(r => `<tr><td class="l">${SPORTS[r.sp][0]}</td><td>${r.n}</td><td>${fx(r.ai)}</td><td>${fx(r.ag)}</td><td><b>×${n1(r.k)}</b></td></tr>`).join("")}<tr><td class="l"><b>Разом</b></td><td>${iA.length} / ${gA.length}</td><td>Σ ${Math.round(ti)}</td><td>Σ ${Math.round(tg)}</td><td><b>×${n1(tg / (ti || 1))}</b></td></tr></tbody></table></div>
      <p class="note">Як рахують: <b>intervals.icu</b> — навантаження за потужністю (як TSS: 1 год на FTP = 100), а без потужності — за пульсом відносно порогового (LTHR). <b>Garmin</b> — за EPOC, тобто «кисневим боргом» з пульсу і HRV браслета; велосипедна потужність не враховується. Тому шкали різні: порівнюй тренди всередині однієї платформи, а не числа між ними. Коефіцієнт показує, у скільки разів Garmin оцінює те саме тренування вище (більше 1) чи нижче (менше 1).${onlyI || onlyG ? ` Без пари: ${onlyI} лише в intervals.icu, ${onlyG} лише в Garmin (наприклад, заїзди без браслета).` : ""}</p>`;
  }
  renderCmp();

  // ---------- журнал активностей ----------
  // Фільтр виду + період + пошук, сторінками по 25. Порожні для поточної вибірки колонки ховаються.
  // Клік по рядку — деталі: усі показники, зони пульсу в хвилинах, ефект заїзду і пара з Garmin (TE, Body Battery, піт).
  // На телефоні замість таблиці — картки.
  function zbar(z, wide) { const tot = z.reduce((a, b) => a + (b || 0), 0) || 1; const cs = ["--z1", "--z2", "--z3", "--z4", "--z6"]; return `<span class="zbar${wide ? " wide" : ""}" title="${z.slice(0, 5).map((s, i) => `Z${i + 1}: ${Math.round((s || 0) / 60)} хв`).join(" · ")}">${z.slice(0, 5).map((s, i) => `<i style="width:${(s || 0) / tot * 100}%;background:var(${cs[i]})"></i>`).join("")}</span>`; }
  const nm = a => WK.actName(a, SPORTS[a.sport][0]);
  const kind = a => `<span class="kind" style="--k:var(${SPORTS[a.sport][1]})">${SPORTS[a.sport][0]}</span>`;
  const cols = [
    ["Дата", "date", a => a.date.replace("T", " "), "l"],
    ["Тренування", "name", a => `${kind(a)}${nm(a) !== SPORTS[a.sport][0] ? ` <span class="nm">${esc(nm(a))}</span>` : ""}`, "l name"],
    ["Час", "moving", a => fmtDur(a.moving)], ["Км", "distKm", a => a.distKm], ["Навант. intervals", "load", a => a.load],
    ["Інтенс.", "intensity", a => a.intensity != null ? a.intensity + "%" : null], ["Пульс", "avgHr", a => a.avgHr], ["Макс", "maxHr", a => a.maxHr],
    ["TRIMP", "trimp", a => a.trimp], ["Зони пульсу", "z", a => a.hrZones ? zbar(a.hrZones) : null],
    ["Вт", "avgW", a => a.avgW], ["NP", "np", a => a.np], ["EF", "ef", a => a.ef], ["Decoupl.", "decoupling", a => a.decoupling != null ? a.decoupling + "%" : null],
    ["Каденс", "cadence", a => a.cadence], ["Набір", "elev", a => a.elev != null ? a.elev + " м" : null], ["ккал", "kcal", a => a.kcal], ["HRR", "hrr", a => a.hrr], ["Пристрій", "device", a => esc(WK.devName(a.device)) || null, "l"],
  ];
  // пара з Garmin: той самий вид спорту, старт у межах 30 хв
  const gPair = a => (G.activities || []).find(g => gSport(g.type) === (a.sport === "rest" ? "other" : a.sport) && Math.abs(new Date(g.start) - new Date(a.date)) < 30 * 6e4);
  const JPER = [...PERIODS, [99999, "усе"]];
  let sortKey = "date", sortDir = -1, filt = "all", jDays = lsJ("td_jper", 99999), q = "", shown = 25, openId = null;
  const inRange = a => jDays >= 99999 || a.day >= shift(today.date, -jDays + 1);
  const match = a => !q || (nm(a) + " " + (a.name || "") + " " + SPORTS[a.sport][0] + " " + WK.devName(a.device)).toLowerCase().includes(q);
  function detail(a, noZ) {
    const g = gPair(a), fxA = a.sport === "bike" ? WK.actEffects(a) : null;
    const kv = [["Старт", a.date.replace("T", " ")], ["Тривалість", fmtDur(a.moving)], a.distKm && ["Відстань", a.distKm + " км"], a.load != null && ["Навантаження intervals.icu", a.load], a.intensity != null && ["Інтенсивність", a.intensity + "%"],
      a.avgHr && ["Пульс сер. / макс.", `${a.avgHr} / ${a.maxHr ?? "—"}`], a.trimp && ["TRIMP", a.trimp], a.np && ["Потужність сер. / NP", `${a.avgW ?? "—"} / ${a.np} Вт`], a.vi && ["VI", a.vi], a.ef && ["EF", a.ef], a.decoupling != null && ["Decoupling", a.decoupling + "%"],
      a.kj && ["Робота", a.kj + " кДж"], a.cadence && ["Каденс", a.cadence], a.elev && ["Набір", a.elev + " м"], a.kcal && ["Калорії", a.kcal], a.hrr && ["Відновлення пульсу (HRR)", a.hrr], a.device && ["Пристрій", esc(WK.devName(a.device))],
      g && ["Навантаження Garmin", fx(g.load)], g && ["Training Effect аероб. / анаероб.", `${fx(g.aTE, 1)} / ${fx(g.anTE, 1)}`], g?.bb != null && ["Body Battery", g.bb], g?.water != null && ["Піт (оцінка Garmin)", g.water + " мл"]].filter(Boolean);
    const z = a.hrZones ? `<div class="dz">${noZ ? "" : zbar(a.hrZones, true)}<div class="muted">${a.hrZones.slice(0, 5).map((s, i) => `Z${i + 1} ${Math.round((s || 0) / 60)} хв`).join(" · ")}</div></div>` : "";
    return `<div class="det">${z}<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>${fxA ? `<div><div class="eyebrow">Ефект за фактом${fxA.by === "hr" ? " (за пульсом)" : ""}</div>${WK.barsHtml(fxA)}</div>` : ""}</div>`;
  }
  function renderTable() {
    const all = acts.filter(a => (filt === "all" || a.sport === filt) && inRange(a) && match(a)).slice().sort((a, b) => { const x = a[sortKey], y = b[sortKey]; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * sortDir; });
    const rows = all.slice(0, shown);
    // колонки без жодного значення в поточній вибірці не показуємо
    const vis = cols.filter(([, k, f], i) => i < 3 || all.some(a => { const v = f(a); return v != null && v !== "" && v !== "—"; }));
    const id = a => String(a.id || a.date);
    $("tbl").tHead.innerHTML = "<tr>" + vis.map(([h, k, , cl]) => `<th tabindex="0" class="${cl || ""}" data-k="${k}" ${k === sortKey ? `aria-sort="${sortDir > 0 ? "ascending" : "descending"}"` : ""}>${h}</th>`).join("") + "</tr>";
    $("tbl").tBodies[0].innerHTML = rows.map(a => `<tr class="row${openId === id(a) ? " open" : ""}" data-id="${esc(id(a))}" tabindex="0" aria-expanded="${openId === id(a)}">` + vis.map(([, , f, cl]) => `<td class="${cl || ""}">${f(a) ?? "—"}</td>`).join("") + "</tr>" + (openId === id(a) ? `<tr class="drow"><td colspan="${vis.length}">${detail(a)}</td></tr>` : "")).join("");
    $("jCards").innerHTML = rows.map(a => `<div class="jc${openId === id(a) ? " open" : ""}" data-id="${esc(id(a))}" tabindex="0" role="button" aria-expanded="${openId === id(a)}"><div class="jc-h"><span class="num muted">${dShort(a.day)} · ${a.date.slice(11)}</span>${kind(a)}</div>${nm(a) !== SPORTS[a.sport][0] ? `<b>${esc(nm(a))}</b>` : ""}<div class="jc-m num">${[fmtDur(a.moving), a.distKm && a.distKm + " км", a.load != null && "навант. " + a.load, a.avgHr && "пульс " + a.avgHr, a.np && "NP " + a.np + " Вт"].filter(Boolean).join(" · ")}</div>${a.hrZones ? zbar(a.hrZones, true) : ""}${openId === id(a) ? detail(a, true) : ""}</div>`).join("");
    const secs = all.reduce((t, a) => t + (a.moving || 0), 0), ld = all.reduce((t, a) => t + (a.load || 0), 0);
    $("jSum").textContent = all.length ? `${all.length} ${all.length % 10 >= 1 && all.length % 10 <= 4 && !(all.length % 100 >= 11 && all.length % 100 <= 14) ? "тренування" : "тренувань"} · ${fmtDur(secs)} год · навантаження intervals ${Math.round(ld)}` : "Нічого не знайдено.";
    $("jMore").innerHTML = all.length > shown ? `<button type="button" class="btn-link ghost" data-more="25">Показати ще ${Math.min(25, all.length - shown)}</button><button type="button" class="btn-link ghost" data-more="all">Усі ${all.length}</button>` : "";
  }
  const toggleRow = el => { const k = el.dataset.id; openId = openId === k ? null : k; renderTable(); };
  $("tbl").addEventListener("click", e => {
    const th = e.target.closest("th");
    if (th) { if (th.dataset.k === "z") return; const k = th.dataset.k; if (k === sortKey) sortDir *= -1; else { sortKey = k; sortDir = -1; } renderTable(); return; }
    const tr = e.target.closest("tr.row"); if (tr) toggleRow(tr);
  });
  $("jCards").addEventListener("click", e => { const c = e.target.closest(".jc"); if (c) toggleRow(c); });
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("#tbl th, #tbl tr.row, .jc")) { e.preventDefault(); e.target.click(); } });
  const fl = [["all", "Усі"], ...Object.entries(SPORTS).map(([k, [n]]) => [k, n])];
  const renderFilters = () => { $("filters").innerHTML = fl.map(([k, n]) => { const c = acts.filter(a => (k === "all" || a.sport === k) && inRange(a)).length; return c || k === "all" || k === filt ? `<button type="button" data-f="${k}" aria-pressed="${k === filt}">${n} <span class="muted num">${c}</span></button>` : ""; }).join(""); };
  $("filters").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; filt = b.dataset.f; shown = 25; renderFilters(); renderTable(); });
  $("jPer").innerHTML = JPER.map(([d, t]) => `<button type="button" data-jd="${d}" aria-pressed="${d === jDays}">${t}</button>`).join("");
  $("jPer").addEventListener("click", e => { const b = e.target.closest("[data-jd]"); if (!b) return; jDays = +b.dataset.jd; lsW("td_jper", jDays); shown = 25; [...$("jPer").children].forEach(x => x.setAttribute("aria-pressed", +x.dataset.jd === jDays)); renderFilters(); renderTable(); });
  $("jQ").addEventListener("input", () => { q = $("jQ").value.trim().toLowerCase(); shown = 25; renderTable(); });
  $("jMore").addEventListener("click", e => { const b = e.target.closest("[data-more]"); if (!b) return; shown = b.dataset.more === "all" ? 1e9 : shown + 25; renderTable(); });
  renderFilters();
  renderTable();

  // ---------- charts ----------
  const bands = defs => ({ id: "bands", beforeDatasetsDraw(c) { const { ctx, chartArea: a, scales } = c; defs().forEach(([axis, lo, hi, col]) => { const s = scales[axis]; if (!s) return; const y1 = s.getPixelForValue(Math.min(hi, s.max)), y2 = s.getPixelForValue(Math.max(lo, s.min)); ctx.save(); ctx.fillStyle = col; ctx.fillRect(a.left, y1, a.right - a.left, y2 - y1); ctx.restore(); }); } });
  const gHas = { acute: !!G.loadHistory?.length, stages: !!G.sleepWeek?.length, hyp: !!G.hrvNight?.length, bb: !!G.daily?.length };
  if (!gHas.acute) noData("cAcute", "Немає даних Garmin.");
  if (!gHas.stages) { noData("cStages", "Немає даних Garmin."); noData("cHealth", "Немає даних Garmin."); }
  if (!gHas.hyp) noData("cHrvNight", "Немає даних Garmin.");
  if (!gHas.bb) noData("cBB", "Немає даних Garmin.");
  if (!P.curve?.length) noData("cCurve", "Немає кривої потужності.");

  // кожен графік — окрема функція: зміна періоду перемальовує лише свій, а помилка в одному не зупиняє решту
  const DEF = {}, sinceOf = id => shift(today.date, -perDays(id) + 1), gridOf = () => ({ color: alpha("--line", 0.7) });
  DEF.cPmc = big => { const grid = gridOf();
    const pm = wr.filter(r => r.date >= sinceOf("cPmc"));
    // прогноз за планом (forecast.js): дні після сьогодні пунктиром; минуле — як було.
    // У картці — не довший за третину періоду, щоб не стискав минуле; повністю — у докладному вигляді
    const fcAll = window.FC?.days?.() || [], fc = big ? fcAll : fcAll.slice(0, Math.max(7, Math.round(pm.length / 3)));
    const maxLoad = Math.max(60, ...pm.map(r => loadByDay[r.date] || 0), ...fc.map(d => d.load || 0));
    const yMax = Math.max(60, Math.ceil(Math.max(...pm.map(r => Math.max(r.ctl || 0, r.atl || 0)), ...fc.map(d => Math.max(d.ctl, d.atl))) / 10) * 10 + 10);
    const pad = arr => arr.concat(fc.map(() => null)), at = (k, i) => i === pm.length - 1 ? pm[i][k] : null;
    const fcSet = (label, key, color, axis, w) => ({ type: "line", label, data: pm.map((r, i) => at(key, i)).concat(fc.map(d => d[key])), borderColor: color, borderDash: [5, 4], borderWidth: w, pointRadius: 0, tension: .3, yAxisID: axis, order: 0, spanGaps: false });
    return { dates: pm.map(r => r.date).concat(fc.map(d => d.date)), data: { labels: pm.map(r => dShort(r.date)).concat(fc.map(d => dShort(d.date))), datasets: [
      { type: "bar", label: "Навантаження", data: pad(pm.map(r => loadByDay[r.date] || null)), backgroundColor: alpha("--z1", 0.55), yAxisID: "y", order: 3, barPercentage: 1, categoryPercentage: .9 },
      { type: "line", label: "Фітнес", data: pad(pm.map(r => r.ctl)), borderColor: css("--accent"), backgroundColor: alpha("--accent", 0.12), fill: "origin", borderWidth: 2.5, pointRadius: 0, tension: .3, yAxisID: "y2", order: 1 },
      { type: "line", label: "Втома", data: pad(pm.map(r => r.atl)), borderColor: css("--accent-3"), borderWidth: 1.5, pointRadius: 0, tension: .3, yAxisID: "y2", order: 2 },
      { type: "line", label: "Форма", data: pad(pm.map(r => r.tsb)), borderColor: css("--accent-2"), borderWidth: 2, pointRadius: 0, tension: .3, yAxisID: "y3", order: 0 },
      ...(fc.length ? [
        { type: "bar", label: "План (навантаження)", data: pm.map(() => null).concat(fc.map(d => d.load || null)), backgroundColor: alpha("--z1", 0.25), borderColor: alpha("--z1", 0.7), borderWidth: 1, yAxisID: "y", order: 3, barPercentage: 1, categoryPercentage: .9 },
        fcSet("Прогноз фітнесу", "ctl", css("--accent"), "y2", 2), fcSet("Прогноз втоми", "atl", css("--accent-3"), "y2", 1.2), fcSet("Прогноз форми", "tsb", css("--accent-2"), "y3", 1.6)] : []),
    ] }, options: { interaction: { mode: "index", intersect: false }, scales: {
      x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
      y: { position: "right", grid: { display: false }, title: { display: true, text: "навантаження" }, max: Math.ceil(maxLoad * 1.4 / 20) * 20 },
      y2: { position: "left", grid, min: 0, max: yMax, title: { display: true, text: "CTL / ATL" } },
      y3: { display: false, min: -40, max: 80 } } }, plugins: [bands(() => [["y3", -30, -10, alpha("--good", 0.10)], ["y3", -10, 5, alpha("--grey", 0.10)], ["y3", -40, -30, alpha("--bad", 0.10)]])] }; };

  DEF.cWeek = () => { const grid = gridOf();
    const order = PROF.order;
    $("lgWeek").innerHTML = order.map(s => `<span><i style="background:var(${SPORTS[s][1]})"></i>${SPORTS[s][0]}</span>`).join("") + `<span><i style="background:var(--ink)"></i>Години</span>`;
    const { weeks, weekKeys } = weeksFrom(sinceOf("cWeek"));
    return { dates: weekKeys, data: { labels: weekKeys.map(dShort), datasets: [
      ...order.map(s => ({ type: "bar", label: SPORTS[s][0], data: weekKeys.map(w => weeks[w][s] || 0), backgroundColor: css(SPORTS[s][1]), stack: "l", order: 2 })),
      // лінія годин поверх стовпчиків (менший order — малюється вище), з обвідкою, щоб її було видно на будь-якому кольорі
      { type: "line", label: "Години", data: weekKeys.map(w => +(weeks[w].secs / 3600).toFixed(1)), borderColor: css("--ink"), borderWidth: 3, pointRadius: 4.5, pointBorderWidth: 2, pointBorderColor: css("--panel"), pointBackgroundColor: css("--ink"), yAxisID: "h", order: 0, tension: .25 } ] },
      options: { interaction: { mode: "index", intersect: false }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid, title: { display: true, text: "навантаження" } }, h: { position: "right", grid: { display: false }, min: 0, ticks: { color: css("--ink") }, title: { display: true, text: "год", color: css("--ink") } } } } }; };

  if (gHas.acute) DEF.cAcute = () => { const grid = gridOf(), sh = G.loadHistory.slice(-perDays("cAcute")); return { dates: sh.map(r => r[0]), note: "Зелена смуга — безпечний коридор", type: "line", data: { labels: sh.map(r => dShort(r[0])), datasets: [
      { label: "Мін. коридор", data: sh.map(r => Math.round(r[2] * .8)), borderWidth: 0, pointRadius: 0, fill: false },
      { label: "Макс. коридор", data: sh.map(r => Math.round(r[2] * 1.5)), borderWidth: 0, pointRadius: 0, fill: "-1", backgroundColor: alpha("--good", 0.16) },
      { label: "Хронічне", data: sh.map(r => r[2]), borderColor: css("--accent"), borderWidth: 2, pointRadius: 0, tension: .3 },
      { label: "Гостре", data: sh.map(r => r[1]), borderColor: css("--accent-2"), borderWidth: 2.5, pointRadius: 2, tension: .3 } ] },
      options: { interaction: { mode: "index", intersect: false }, plugins: { tooltip: { filter: i => i.datasetIndex > 1, callbacks: { afterBody: it => `ACWR ${sh[it[0].dataIndex][3] ?? "—"}` } } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } }, y: { grid, min: 0 } } } }; };

  DEF.cMono = () => { const grid = gridOf();
    const mo = mono.filter(m => m.d >= sinceOf("cMono"));
    return { dates: mo.map(m => m.d), data: { labels: mo.map(m => dShort(m.d)), datasets: [
      { type: "line", label: "Монотонність", data: mo.map(m => m.mono), borderColor: css("--accent-3"), borderWidth: 2, pointRadius: 0, tension: .25, yAxisID: "y" },
      { type: "bar", label: "Strain", data: mo.map(m => m.strain), backgroundColor: alpha("--z1", 0.45), yAxisID: "s" } ] },
      options: { interaction: { mode: "index", intersect: false }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } }, y: { grid, min: 0, max: 2.5, title: { display: true, text: "монотонність" } }, s: { position: "right", grid: { display: false }, title: { display: true, text: "strain" } } } }, plugins: [bands(() => [["y", 2, 2.5, alpha("--bad", 0.10)]])] }; };

  DEF.cHrv = () => { const grid = gridOf();
    const hb = G.hrvBaseline;
    const hv = hrvRows.filter(r => r.date >= sinceOf("cHrv")), hp = hv.length > 120 ? 0 : hv.length > 60 ? 2 : 3;
    return { dates: hv.map(r => r.date), note: hb ? "Зелена смуга — збалансований діапазон Garmin" : "", type: "line", data: { labels: hv.map(r => dShort(r.date)), datasets: [
      { label: "HRV", data: hv.map(r => r.hrv), borderColor: alpha("--accent", 0.6), backgroundColor: css("--accent"), pointRadius: hp, borderWidth: 1, spanGaps: true },
      { label: "HRV 7 дн.", data: hv.map(r => r.hrv7), borderColor: css("--accent-3"), borderWidth: 2.5, pointRadius: 0, tension: .35, spanGaps: true },
      { label: "Пульс спокою", data: hv.map(r => r.rhr), borderColor: css("--bad"), borderWidth: 1.5, pointRadius: hp ? 2 : 0, yAxisID: "r", spanGaps: true, tension: .2 } ] },
      options: { interaction: { mode: "index", intersect: false }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } }, y: { grid, suggestedMin: 30, suggestedMax: 65, title: { display: true, text: "HRV, мс" } }, r: { position: "right", grid: { display: false }, suggestedMin: 36, suggestedMax: 56, title: { display: true, text: "уд/хв" } } } }, plugins: hb ? [bands(() => [["y", hb.balLow, hb.balUp, alpha("--good", 0.12)]])] : [] }; };

  DEF.cSleep = () => { const grid = gridOf();
    const sr = wr.filter(r => r.sleepSecs && r.date >= sinceOf("cSleep"));
    return { dates: sr.map(r => r.date), data: { labels: sr.map(r => dShort(r.date)), datasets: [
      { type: "bar", label: "Сон, год", data: sr.map(r => +(r.sleepSecs / 3600).toFixed(2)), backgroundColor: sr.map(r => r.sleepSecs < 6 * 3600 ? css("--warn") : alpha("--z2", 0.75)), yAxisID: "y" },
      { type: "line", label: "Оцінка", data: sr.map(r => r.sleepScore), borderColor: css("--accent-2"), borderWidth: 1.5, pointRadius: 0, tension: .3, yAxisID: "s" } ] },
      options: { interaction: { mode: "index", intersect: false }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 9 } }, y: { grid, min: 4, max: 10.5, title: { display: true, text: "год" } }, s: { position: "right", grid: { display: false }, min: 40, max: 100 } } } }; };

  if (gHas.stages) { const sw = G.sleepWeek;
    DEF.cStages = () => { const grid = gridOf(); return { dates: sw.map(r => r[0]), type: "bar", data: { labels: sw.map(r => dShort(r[0])), datasets: [
        { label: "Глибокий", data: sw.map(r => +((r[3] || 0) / 3600).toFixed(2)), backgroundColor: css("--accent-3") },
        { label: "Легкий", data: sw.map(r => +((r[4] || 0) / 3600).toFixed(2)), backgroundColor: alpha("--z2", 0.75) },
        { label: "REM", data: sw.map(r => +((r[5] || 0) / 3600).toFixed(2)), backgroundColor: css("--z3") },
        { label: "Пробудження", data: sw.map(r => +((r[6] || 0) / 3600).toFixed(2)), backgroundColor: css("--bad") } ] },
        options: { interaction: { mode: "index", intersect: false }, plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtDur(Math.round(c.raw * 3600))}`, afterBody: it => `Оцінка ${sw[it[0].dataIndex][1]}` } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid, title: { display: true, text: "год" } } } } }; };
    DEF.cHealth = () => { const grid = gridOf(); return { dates: sw.map(r => r[0]), type: "line", data: { labels: sw.map(r => dShort(r[0])), datasets: [
        { label: "Дихання", data: sw.map(r => r[7]), borderColor: css("--accent"), pointRadius: 3, borderWidth: 2 },
        { label: "SpO₂ середній − 90", data: sw.map(r => r[8] != null ? +(r[8] - 90).toFixed(1) : null), borderColor: css("--good"), pointRadius: 3, borderWidth: 2 },
        { label: "SpO₂ мінімальний − 90", data: sw.map((r, i) => i === sw.length - 1 && G.sleepNight?.spo2?.[1] ? G.sleepNight.spo2[1] - 90 : null), borderColor: css("--bad"), pointRadius: 4, borderWidth: 0, showLine: false },
        { label: "Стрес уві сні ÷ 2", data: sw.map(r => r[13] != null ? +(r[13] / 2).toFixed(1) : null), borderColor: css("--accent-3"), pointRadius: 3, borderWidth: 1.5, borderDash: [4, 3] } ] },
        options: { interaction: { mode: "index", intersect: false }, scales: { x: { grid: { display: false } }, y: { grid, min: 0, max: 18 } } } }; };
  }

  if (gHas.hyp) DEF.cHrvNight = () => { const grid = gridOf();
      const hn = G.hrvNight; const hb2 = G.hrvBaseline;
      return { type: "line", data: { labels: hn.map(r => r[0]), datasets: [
        { label: "HRV, мс", data: hn.map(r => r[1]), borderColor: css("--accent"), backgroundColor: alpha("--accent", 0.12), fill: "origin", pointRadius: 0, borderWidth: 2, tension: .35 } ] },
        options: { scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } }, y: { grid, min: 0 } } }, plugins: hb2 ? [bands(() => [["y", hb2.balLow, hb2.balUp, alpha("--good", 0.14)]])] : [] };
    };

  if (gHas.bb) DEF.cBB = () => { const grid = gridOf();
      const dd = G.daily.slice(-perDays("cBB")).map(r => Object.fromEntries(G.dailyCols.map((c, i) => [c, r[i]])));
      return { dates: dd.map(x => x.date), data: { labels: dd.map(x => dShort(x.date)), datasets: [
        { type: "bar", label: "Body Battery", data: dd.map(x => x.bbLow != null && x.bbHigh != null ? [x.bbLow, x.bbHigh] : null), backgroundColor: alpha("--good", 0.45), borderRadius: 3, yAxisID: "y" },
        { type: "line", label: "Середній стрес", data: dd.map(x => x.stress), borderColor: css("--accent-2"), pointRadius: 2, borderWidth: 2, tension: .3, yAxisID: "y" },
        { type: "line", label: "Пульс спокою", data: dd.map(x => x.rhr), borderColor: css("--bad"), pointRadius: 2, borderWidth: 1.5, tension: .3, yAxisID: "r" } ] },
        options: { interaction: { mode: "index", intersect: false }, plugins: { tooltip: { callbacks: { label: c => c.dataset.label === "Body Battery" && Array.isArray(c.raw) ? `Body Battery ${c.raw[0]}–${c.raw[1]}` : `${c.dataset.label}: ${c.raw}` } } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } }, y: { grid, min: 0, max: 100 }, r: { position: "right", grid: { display: false }, suggestedMin: 38, suggestedMax: 54, title: { display: true, text: "уд/хв" } } } } };
    };

  if (P.curve?.length) DEF.cCurve = () => { const grid = gridOf();
      const fmtS = s => s < 60 ? s + " с" : s < 3600 ? (s / 60) + " хв" : (s / 3600) + " год";
      return { type: "line", data: { datasets: [
        { label: "Потужність", data: P.curve.map(([s, w]) => ({ x: s, y: w })), borderColor: css("--accent"), backgroundColor: alpha("--accent", 0.12), fill: "origin", pointRadius: 3, borderWidth: 2.5, tension: .25 },
        ...(ftp ? [{ label: "FTP", data: P.curve.map(([s]) => ({ x: s, y: ftp })), borderColor: css("--accent-2"), borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 }] : []) ] },
        options: { plugins: { tooltip: { callbacks: { title: it => fmtS(it[0].raw.x), label: c => `${c.raw.y} Вт${wt ? ` · ${(c.raw.y / wt).toFixed(2)} Вт/кг` : ""}` } } }, scales: { x: { type: "logarithmic", min: 1, max: 5400, grid, ticks: { callback: v => [1, 5, 15, 60, 300, 1200, 3600].includes(v) ? fmtS(v) : "" } }, y: { grid, min: 0, title: { display: true, text: "Вт" } } } } };
    };

  DEF.cHrz = () => { const grid = gridOf();

    // зони пульсу за обраний період (у висновках — завжди 6 тижнів)
    const hzP = {}; acts.filter(a => a.day >= sinceOf("cHrz") && a.hrZones).forEach(a => { hzP[a.sport] ??= [0, 0, 0, 0, 0]; a.hrZones.slice(0, 5).forEach((x, i) => hzP[a.sport][i] += x || 0); });
    const hrz = hzP;
    const hs = Object.keys(hrz); const zc = ["--z1", "--z2", "--z3", "--z4", "--z6"];
    $("lgHrz").innerHTML = zc.map((c, i) => `<span><i style="background:var(${c})"></i>Z${i + 1}</span>`).join("");
    return { type: "bar", data: { labels: hs.map(s => SPORTS[s][0]), datasets: zc.map((c, i) => ({ label: "Z" + (i + 1), data: hs.map(s => Math.round(hrz[s][i] / 60)), backgroundColor: css(c) })) },
      options: { indexAxis: "y", interaction: { mode: "index", intersect: false }, plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${c.raw} хв` } } }, scales: { x: { stacked: true, grid, title: { display: true, text: "хвилини" } }, y: { stacked: true, grid: { display: false } } } } }; };

  const one = id => () => DEF[id] && window.CH?.draw(id, DEF[id], { chips: PER.cfg[id] ? () => perChips(id) : null });
  const build = () => Object.keys(DEF).forEach(id => one(id)());
  build();
  Object.assign(PER.on, Object.fromEntries(Object.keys(DEF).map(id => [id, one(id)])), { heat: renderHeat, cmp: renderCmp, cost: renderCost });
  perMount();
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", build);
  new MutationObserver(build).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}
