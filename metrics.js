"use strict";
// Нові показники для нового дизайну (картки .v2only в index.html). Рахуються в браузері з уже наявних даних:
//  • mxPeak  — коли настане пік форми, якщо зменшити навантаження (підведення під гонку, модель Банистера 42/7);
//  • mxCmp   — останні 28 днів проти попередніх 28;
//  • mxYear  — рік тренувань по днях і серія тижнів;
//  • mxCv    — стабільність HRV (коефіцієнт варіації за 7 ночей);
//  • mxInf   — як змінюється твоя HRV після різних днів і різного сну;
//  • mxRec   — за скільки ночей HRV повертається після найважчих днів;
//  • mxDow   — звичайний тиждень: навантаження, сон і HRV за днями тижня, 12 тижнів;
//  • mxHold  — скільки часу можна тримати задану потужність (модель критичної потужності);
//  • mxMat   — години на килимі, темп і наступна кругла позначка;
//  • mxTop   — яку частку рекордної потужності показано за останні 42 дні.
// Функції в MX.calc — чисті, без DOM: їх можна перевірити окремо.
window.MX = (() => {
  const mean = a => a.length ? a.reduce((p, c) => p + c, 0) / a.length : null;
  const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((p, c) => p + (c - m) ** 2, 0) / (a.length - 1)); };
  const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 : null; };
  const add = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const diff = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);

  const calc = {
    // середні за днями тижня (0 — понеділок) за останні n днів, без сьогодні; сон і HRV — ніч, що закінчилася цього ранку
    dow(wr, load, t, n = 84) {
      const from = add(t, -n), D = Array.from({ length: 7 }, () => ({ l: [], s: [], h: [] }));
      const R = wr.filter(r => r.date >= from && r.date < t), hm = mean(R.map(r => r.hrv).filter(Boolean)), sm = mean(R.map(r => r.sleepSecs).filter(Boolean));
      R.forEach(r => { const d = D[(new Date(r.date + "T12:00:00Z").getUTCDay() + 6) % 7]; d.l.push(load[r.date] || 0); if (r.sleepSecs) d.s.push(r.sleepSecs); if (r.hrv) d.h.push((r.hrv / hm - 1) * 100); });
      return { sleep: sm, days: D.map(d => ({ n: d.l.length, load: mean(d.l), sleep: mean(d.s), ns: d.s.length, hrv: mean(d.h), nh: d.h.length, se: d.h.length > 1 ? sd(d.h) / Math.sqrt(d.h.length) : null })) };
    },
    // hold днів звичного навантаження, далі cut (0…1) менше; tsb дня — після його тренування
    taper({ ctl, atl, base, cut, hold = 0, days = 35 }) {
      const out = [{ n: 0, ctl, atl, tsb: ctl - atl }];
      for (let n = 1; n <= days; n++) { const l = n <= hold ? base : base * (1 - cut); ctl += (l - ctl) / 42; atl += (l - atl) / 7; out.push({ n, ctl, atl, tsb: ctl - atl }); }
      return out;
    },
    // вікно гонкової форми: TSB від +5 до +20
    window(c, lo = 5, hi = 20) { const s = c.findIndex(x => x.tsb >= lo); if (s < 0) return null; let e = s; while (e + 1 < c.length && c[e + 1].tsb >= lo && c[e + 1].tsb <= hi) e++; return [s, e]; },
    // за скільки днів до старту почати зменшувати, щоб у день старту форма була ≥ lo
    startFor(o, race, lo = 5) { for (let n = 0; n <= Math.min(race, 28); n++) { const c = calc.taper({ ...o, hold: race - n, days: race }); if (c.at(-1).tsb >= lo) return { n, at: c.at(-1) }; } return null; },
    cv(rows, win = 7, min = 5) { return rows.map((r, i) => { const v = rows.slice(Math.max(0, i - win + 1), i + 1).map(x => x.hrv).filter(Boolean); return { date: r.date, cv: v.length >= min ? sd(v) / mean(v) * 100 : null }; }); },
    // відхилення нічної HRV від середнього 30 попередніх ночей, %, за тим, що було вдень
    influence(wr, acts) {
      const sp = {}; acts.forEach(a => (sp[a.day] ??= new Set()).add(a.sport));
      const g = { bjj: [], bike: [], run: [], swim: [], str: [], rest: [], long: [], short: [] };
      wr.forEach((r, i) => {
        if (!r.hrv) return;
        const b = wr.slice(Math.max(0, i - 30), i).map(x => x.hrv).filter(Boolean); if (b.length < 14) return;
        const d = (r.hrv / mean(b) - 1) * 100, s = sp[add(r.date, -1)];   // дата HRV — ранок після ночі, тож дивимось на вчорашній день
        if (!s) g.rest.push(d); else if (s.size === 1) { const k = [...s][0]; if (g[k] && k !== "rest") g[k].push(d); }
        const h = r.sleepSecs / 3600; if (h >= 7.5) g.long.push(d); else if (h && h < 6.5) g.short.push(d);
      });
      return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, { n: v.length, d: mean(v), se: v.length > 1 ? sd(v) / Math.sqrt(v.length) : null }]));
    },
    period(wr, acts, to, n = 28) {
      const from = add(to, -n + 1), W = wr.filter(r => r.date >= from && r.date <= to), A = acts.filter(a => a.day >= from && a.day <= to), c = s => A.filter(a => a.sport === s).length;
      const m = k => { const v = W.map(r => r[k]).filter(x => x != null && x > 0); return v.length >= n / 3 ? mean(v) : null; };
      return { hours: A.reduce((s, a) => s + (a.moving || 0), 0) / 3600, load: A.reduce((s, a) => s + (a.load || 0), 0), bjj: c("bjj"), bike: c("bike"), run: c("run"), swim: c("swim"), str: c("str"), sleep: m("sleepSecs") && m("sleepSecs") / 3600, hrv: m("hrv"), rhr: m("rhr") };
    },
    // серія тижнів поспіль із min+ тренуваннями; незавершений поточний тиждень серію не рве
    streak(days, monday, today, min = 3) {
      const c = {}; days.forEach(d => { const w = monday(d); c[w] = (c[w] || 0) + 1; });
      let w = monday(today), n = 0; if ((c[w] || 0) < min) w = add(w, -7);
      while ((c[w] || 0) >= min) { n++; w = add(w, -7); } return n;
    },
    // відхилення HRV у 1-й, 2-й і 3-й ранок після днів із найбільшим навантаженням (верхні 20% днів із тренуваннями)
    recovery(wr, load, share = .2) {
      const at = Object.fromEntries(wr.map((r, i) => [r.date, i])), L = wr.map(r => load[r.date] || 0).filter(Boolean).sort((a, b) => b - a); if (L.length < 20) return null;
      const cut = L[Math.floor(L.length * share)], out = [[], [], []];
      wr.forEach(r => { if ((load[r.date] || 0) < cut) return; for (let n = 1; n <= 3; n++) { const i = at[add(r.date, n)], h = i != null && wr[i].hrv; if (!h) continue; const b = wr.slice(Math.max(0, i - 30), i).map(x => x.hrv).filter(Boolean); if (b.length >= 14) out[n - 1].push((h / mean(b) - 1) * 100); } });
      return { cut, days: out.map(v => ({ n: v.length, d: mean(v), se: v.length > 1 ? sd(v) / Math.sqrt(v.length) : null })) };
    },
    // час до відмови, с: W′ / (P − CP); нижче CP модель часу не дає
    hold(p, cp, w) { return p > cp ? w / (p - cp) : null; },
    // модель кривої → медіани CP і W′ (без моделей, де W′ не вказано)
    cp(models) { const m = (models || []).filter(x => x[1] && x[2]); return m.length ? { cp: med(m.map(x => x[1])), w: med(m.map(x => x[2])) } : null; },
    // години з накопиченням по тижнях, темп за 12 тижнів і дата наступної позначки
    mat(acts, monday, today, step = 100) {
      const A = acts.filter(a => a.sport === "bjj" && a.moving).sort((a, b) => a.day < b.day ? -1 : 1); if (!A.length) return null;
      const pts = []; let s = 0; const by = {}; A.forEach(a => { const w = monday(a.day); by[w] = (by[w] || 0) + a.moving / 3600; });
      for (let w = monday(A[0].day); w <= today; w = add(w, 7)) { s += by[w] || 0; pts.push([w, s]); }
      const from = add(today, -83), pace = A.filter(a => a.day >= from).reduce((x, a) => x + a.moving / 3600, 0) / 12, next = (Math.floor(s / step) + 1) * step;
      return { n: A.length, from: A[0].day, total: s, pts, pace, next, date: pace > .25 ? add(today, Math.ceil((next - s) / pace * 7)) : null };
    },
    top(curve, all) { const m = Object.fromEntries((curve || []).map(c => [c[0], c[1]])); return (all || []).filter(a => a[1] && m[a[0]]).map(a => ({ s: a[0], now: m[a[0]], best: a[1], p: Math.min(100, m[a[0]] / a[1] * 100) })); },
  };
  if (window.DESIGN?.design !== 2) return { calc };

  const $ = id => document.getElementById(id), { fx, sg, SC, NAME } = window.V2;
  const MON = ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"], MONG = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
  // ширина картки: графіки малюються в реальних пікселях, щоб підписи були однакові на телефоні й комп'ютері
  const wid = id => { const w = $(id)?.clientWidth; return w > 120 ? w : Math.max(260, Math.min(innerWidth - 72, 560)); };
  const dG = d => `${+d.slice(8)} ${MONG[+d.slice(5, 7) - 1]}`, dS = d => `${+d.slice(8)}.${d.slice(5, 7)}`;
  const pl = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 11 && n % 100 <= 14) ? b : c;
  const put = (id, h) => { const e = $(id); if (e) e.innerHTML = h; };
  // докладний вигляд для SVG-графіків: ті самі числа, але на весь екран (charts.js)
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), DCH = id => `data-ch="${id}" role="button" tabindex="0"`;
  const ser = (label, data, c, x = {}) => ({ type: "line", label, data, borderColor: css(c), backgroundColor: css(c), borderWidth: 2.5, pointRadius: 0, tension: .25, spanGaps: true, ...x });
  const rnd = (v, d = 1) => v == null ? null : +(+v).toFixed(d);
  const none = t => `<p class="note">${t}</p>`;
  const CUTS = [[.25, "25%"], [.4, "40%"], [.55, "55%"], [.7, "70%"]];
  let cut = .4, race = null; try { race = localStorage.getItem("td_race") || null; } catch { }

  function peak(O) {
    const T = O.today, t = T.date, L = O.wr.slice(-28); if (T.ctl == null || !L.length) return put("mxPeak", none("Немає даних навантаження."));
    const base = L.reduce((s, r) => s + (O.loadByDay[r.date] || 0), 0) / L.length, o = { ctl: T.ctl, atl: T.atl, base, cut };
    const dr = race && diff(t, race), hasR = dr > 0 && dr <= 365, st = hasR ? calc.startFor(o, dr) : null;
    const hold = st ? dr - st.n : 0, c = calc.taper({ ...o, hold, days: hasR ? Math.max(14, Math.min(dr + 5, 60)) : 35 });
    const w = calc.window(c), at = w && c[w[0]], loss = x => Math.round((x / T.ctl - 1) * 100);
    let say;
    if (hasR && dr > 55) say = `До старту ${dr} ${pl(dr, "день", "дні", "днів")}. Поки нарощуй фітнес; підведення почни ${st ? `за <b>${st.n} ${pl(st.n, "день", "дні", "днів")}</b>, з ${dG(add(race, -st.n))}` : "за 2–3 тижні"}.`;
    else if (hasR && st) say = st.n === 0 ? `На ${dG(race)} форма вже буде свіжою: <b>${sg(st.at.tsb)}</b>. Окреме підведення не потрібне.` : `Щоб бути свіжим ${dG(race)}, зменш навантаження на ${Math.round(cut * 100)}% <b>з ${dG(add(race, -st.n))}</b>. На старті: форма ${sg(st.at.tsb)}, фітнес ${fx(st.at.ctl)} (${sg(loss(st.at.ctl))}%).`;
    else if (hasR) say = `До ${dG(race)} замало часу, щоб вийти у свіжу форму з цим зменшенням. Спробуй зменшити сильніше.`;
    else if (w) say = w[0] === 0 ? `Ти вже свіжий: форма <b>${sg(T.tsb)}</b>. Якби гонка була сьогодні, підведення не потрібне.` : `Якби почав підведення сьогодні, гонкова форма була б <b>з ${dG(add(t, w[0]))}${w[1] < c.length - 1 ? ` до ${dG(add(t, w[1]))}` : ""}</b>. Фітнес на цей час: ${fx(at.ctl)} із ${fx(T.ctl)} (${sg(loss(at.ctl))}%).`;
    else say = "З таким зменшенням форма за 5 тижнів не піднімається до +5. Спробуй зменшити сильніше.";
    // графік
    const W = wid("mxPeak"), R = W - 4, N = Math.min(c.length - 1, 60), X = i => 34 + i / N * (R - 34), vals = c.slice(0, N + 1), lo = Math.min(-15, ...vals.map(x => x.tsb)) - 2, hi = Math.max(24, ...vals.map(x => x.tsb)) + 2, Y = v => 150 - (v - lo) / (hi - lo) * 138;
    const cl = Math.min(...vals.map(x => x.ctl)) * .8, ch = Math.max(...vals.map(x => x.ctl)) * 1.04, YC = v => 150 - (v - cl) / (ch - cl) * 138, path = (f, k) => vals.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + f(x[k]).toFixed(1)).join("");
    const step = N > 40 ? W < 420 ? 21 : 14 : W < 420 ? 14 : 7; let ax = ""; for (let i = 0; i <= N; i += step) ax += `<text x="${X(i)}" y="170" text-anchor="${i ? i + step > N && X(i) > R - 20 ? "end" : "middle" : "start"}">${i ? dS(add(t, i)) : "сьогодні"}</text>`;
    const svg = `<svg viewBox="0 0 ${W} 176" ${DCH("mxPeak")} aria-label="Форма і фітнес під час підведення"><rect x="34" width="${R - 34}" y="${Y(20)}" height="${Y(5) - Y(20)}" fill="var(--good)" opacity=".15" rx="6"/><text x="${R - 10}" y="${Y(20) + 16}" text-anchor="end">гонкова форма</text>${[-10, 0, 10, 20].map(v => `<text x="26" y="${Y(v) + 4}" text-anchor="end">${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}</text>`).join("")}<path d="M34 ${Y(0)}H${R}" stroke="var(--line)"/>${hasR && dr <= N ? `<path d="M${X(dr)} 8V150" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 4"/><text x="${X(dr) - 6}" y="146" text-anchor="end">старт</text>` : ""}<path d="${path(YC, "ctl")}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 5"/><path d="${path(Y, "tsb")}" fill="none" stroke="var(--accent-2)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${ax}</svg>`;
    window.CH?.def("mxPeak", () => ({ dates: vals.map((_, i) => add(t, i)), data: { labels: vals.map((_, i) => i ? dS(add(t, i)) : "сьогодні"), datasets: [ser("Форма (TSB)", vals.map(x => rnd(x.tsb)), "--accent-2"), ser("Фітнес (CTL)", vals.map(x => rnd(x.ctl)), "--accent", { yAxisID: "f", borderDash: [6, 5] })] },
      options: { scales: { x: { grid: { display: false } }, y: { title: { display: true, text: "форма" } }, f: { position: "right", grid: { display: false }, title: { display: true, text: "фітнес" } } } } }), { title: "Пік форми під гонку" });
    put("mxPeak", `<p class="mx-big">${say}</p><div class="mx-ctl"><label>Зменшити навантаження на <span class="per" role="group" aria-label="Зменшення навантаження">${CUTS.map(([v, n]) => `<button type="button" data-cut="${v}" aria-pressed="${v === cut}">${n}</button>`).join("")}</span></label><label>Дата гонки, якщо є <input type="date" id="mxRace" min="${add(t, 1)}" value="${race || ""}"></label></div>${svg}<div class="mx-leg"><span><i style="--c:var(--accent-2)"></i>Форма (TSB)</span><span><i style="--c:var(--accent)"></i>Фітнес (CTL), пунктир, своя шкала</span></div><p class="note">Модель: звичне навантаження за 4 тижні (${fx(base)} на день) мінус вибраний відсоток. Свіжою для гонки зазвичай вважають форму від +5 до +20. Модель не бачить сну, стресу і хвороб, тож це орієнтир.</p>`);
  }

  const ALLON = k => !["bjj", "bike", "run", "swim", "str"].includes(k) || PROF.on(k);
  function cmp(O) {
    const t = O.today.date, a = calc.period(O.wr, O.acts, t), b = calc.period(O.wr, O.acts, add(t, -28));
    const rows = [["Години тренувань", "hours", 1, " год"], ["Навантаження", "load", 0, ""], ["БЖЖ", "bjj", 0, ""], ["Велосипед", "bike", 0, ""], ["Біг", "run", 0, ""], ["Плавання", "swim", 0, ""], ["Сила", "str", 0, ""], ["Сон за ніч", "sleep", 1, " год", 1, .15], ["HRV уночі", "hrv", 0, " мс", 1, 1], ["Пульс спокою", "rhr", 1, "", -1, .5]].filter(r => ALLON(r[1]));
    put("mxCmp", `<table class="mx-tbl"><thead><tr><th class="l">Показник</th><th>Раніше</th><th>Зараз</th><th>Зміна</th></tr></thead><tbody>${rows.map(([n, k, d, u, dir, eps]) => { const x = a[k], y = b[k], df = x != null && y != null ? x - y : null; const c = !dir || df == null || Math.abs(df) < eps ? "var(--ink)" : df * dir > 0 ? "var(--good)" : "var(--bad)"; return `<tr><td class="l">${n}</td><td class="muted">${fx(y, d)}${y != null ? u : ""}</td><td><b>${fx(x, d)}</b>${x != null ? u : ""}</td><td class="d" style="color:${c}">${df == null ? "—" : sg(df, d)}</td></tr>`; }).join("")}</tbody></table>`);
  }

  function year(O) {
    const t = O.today.date, wk = matchMedia("(max-width:560px)").matches ? 53 : 53, m0 = add(WK.monday(t), -7 * (wk - 1)), by = {};
    O.acts.forEach(a => { if (a.day < m0) return; const d = by[a.day] ??= { l: 0, s: {} }; d.l += a.load || 0; d.s[a.sport] = (d.s[a.sport] || 0) + (a.moving || 0); });
    const ls = Object.values(by).map(d => d.l).sort((x, y) => x - y), hi = ls[Math.floor(ls.length * .9)] || 80, S = 16;
    let s = "", pm = null;
    for (let i = 0; i < wk; i++) {
      const w = add(m0, i * 7), mo = w.slice(5, 7); if (mo !== pm && i < wk - 1) { if (pm !== null || +w.slice(8) < 15) s += `<text x="${28 + i * S}" y="10">${MON[+mo - 1]}</text>`; pm = mo; }
      for (let j = 0; j < 7; j++) { const d = add(w, j); if (d > t) continue; const x = by[d], k = x && Object.entries(x.s).sort((p, q) => q[1] - p[1])[0][0]; s += `<rect x="${28 + i * S}" y="${17 + j * S}" width="13" height="13" rx="4" fill="${x ? `var(${SC[k]})` : "var(--soft)"}" ${x ? `opacity="${(.4 + .6 * Math.min(1, x.l / hi)).toFixed(2)}"` : ""}><title>${dG(d)}: ${x ? Object.keys(x.s).map(q => NAME[q]).join(" + ") + (x.l ? `, навантаження ${Math.round(x.l)}` : "") : "без тренувань"}</title></rect>`; }
    }
    s += ["Пн", "", "Ср", "", "Пт", "", "Нд"].map((n, j) => n && `<text x="0" y="${28 + j * S}">${n}</text>`).join("");
    const A = O.acts.filter(a => a.day >= m0), n = k => A.filter(a => a.sport === k).length, h = A.reduce((x, a) => x + a.moving, 0) / 3600, z = calc.streak(O.acts.map(a => a.day), WK.monday, t), nd = Object.keys(by).length;
    put("mxYear", `<p class="mx-big">${nd} ${pl(nd, "день", "дні", "днів")} з тренуваннями і ${fx(h)} ${pl(Math.round(h), "година", "години", "годин")} роботи.${z > 1 ? ` Серія: <b>${z} ${pl(z, "тиждень", "тижні", "тижнів")} поспіль</b> з трьома і більше тренуваннями.` : ""}</p><div class="mx-year" tabindex="0" aria-label="Рік тренувань, прокручується"><svg viewBox="0 0 ${28 + wk * S} 130" role="img" aria-label="Карта тренувань за рік">${s}</svg></div><div class="mx-leg">${["bjj", "bike", "run", "swim", "str", "other", "rest"].filter(n).map(k => `<span><i style="--c:var(${SC[k]})"></i>${NAME[k]} <b>${n(k)}</b></span>`).join("")}<span>Насиченість: навантаження дня</span></div>`);
    const e = $("mxYear").querySelector(".mx-year"); e.scrollLeft = e.scrollWidth;
  }

  function cv(O) {
    // «звичне» — завжди за 90 днів; період змінює лише те, що намальовано
    const all = calc.cv(O.wr).filter(x => x.cv != null), c90 = all.slice(-90), from = add(O.today.date, -perDays("cv") + 1), c = all.filter(x => x.date >= from); if (c90.length < 21 || c.length < 2) return put("mxCv", none("Замало ночей з HRV: потрібно щонайменше три тижні."));
    const now = c90.at(-1).cv, m = med(c90.map(x => x.cv)), r = now / m, hi = Math.max(...c.map(x => x.cv)) * 1.1, W = wid("mxCv"), X = i => i / (c.length - 1) * W, Y = v => 112 - v / hi * 104;
    const say = r > 1.35 ? `HRV стрибає більше, ніж зазвичай: <b>${fx(now, 1)}%</b> проти звичних ${fx(m, 1)}%. Організм ще підлаштовується до навантаження або режиму.` : r < .7 ? `HRV дуже рівна: <b>${fx(now, 1)}%</b> проти звичних ${fx(m, 1)}%.` : `HRV коливається як зазвичай: <b>${fx(now, 1)}%</b>, твоя звична — ${fx(m, 1)}%.`;
    window.CH?.def("mxCv", () => { const f = add(O.today.date, -perDays("cv") + 1), q = all.filter(x => x.date >= f); return { dates: q.map(x => x.date), data: { labels: q.map(x => dS(x.date)), datasets: [ser("Розкид за 7 ночей, %", q.map(x => rnd(x.cv)), "--accent-3"), ser("Твоє звичне, %", q.map(() => rnd(m)), "--grey", { borderDash: [4, 5], borderWidth: 1.5 })] }, options: { scales: { x: { grid: { display: false } }, y: { min: 0, title: { display: true, text: "%" } } } } }; }, { title: "Стабільність HRV", chips: () => perChips("cv") });
    put("mxCv", `<p class="mx-big">${say}</p><svg viewBox="0 0 ${W} 132" ${DCH("mxCv")} aria-label="Коливання HRV за період"><path d="M0 ${Y(m)}H${W}" stroke="var(--grey)" stroke-dasharray="4 5"/><path d="${c.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(x.cv).toFixed(1)).join("")}" fill="none" stroke="var(--accent-3)" stroke-width="2.5" stroke-linejoin="round"/><text x="0" y="129">${dS(c[0].date)}</text><text x="${W}" y="129" text-anchor="end">${dS(c.at(-1).date)}</text></svg><div class="mx-leg"><span><i style="--c:var(--accent-3)"></i>Розкид за 7 ночей</span><span><i style="--c:var(--grey)"></i>Твоє звичне, ${fx(m, 1)}%</span></div><p class="note">Розкид нічної HRV за 7 ночей відносно її середнього. Показує не рівень, а стабільність: ріст часто видно раніше, ніж падіння самої HRV.</p>`);
  }

  function inf(O) {
    const g = calc.influence(O.wr, O.acts), R = [["Після БЖЖ", "bjj"], ["Після велосипеда", "bike"], ["Після бігу", "run"], ["Після плавання", "swim"], ["Після силового", "str"], ["Після дня відпочинку", "rest"], ["Сон від 7,5 год", "long"], ["Сон до 6,5 год", "short"]].filter(r => ALLON(r[1]));
    const ok = R.filter(([, k]) => g[k].n >= 5); if (!ok.length) return put("mxInf", none("Замало ночей з HRV для порівняння."));
    const mx = Math.max(6, ...ok.map(([, k]) => Math.abs(g[k].d))), sure = x => x.se != null && Math.abs(x.d) > 2 * x.se;
    const s = ok.filter(([, k]) => sure(g[k])).sort((a, b) => Math.abs(g[b[1]].d) - Math.abs(g[a[1]].d))[0];
    put("mxInf", `<p class="mx-big">${s ? `Найпомітніше на твою HRV впливає «${s[0].toLowerCase().replace("бжж", "БЖЖ")}»: <b>${sg(g[s[1]].d, 1)}%</b> до звичної.` : "Чіткого впливу поки не видно: різниця в межах звичайних коливань."}</p><div class="mx-rows">${R.map(([n, k]) => { const x = g[k], few = x.n < 5, w = few ? 0 : Math.abs(x.d) / mx * 50; return `<span>${n}<br><small>${x.n} ${pl(x.n, "ніч", "ночі", "ночей")}</small></span><div class="mx-div"><i style="--c:var(${x.d >= 0 ? "--good" : "--bad"});${sure(x) ? "" : "opacity:.4;"}width:${w}%;${x.d >= 0 ? "left:50%" : `right:50%`}"></i></div><span class="n">${few ? "мало даних" : sg(x.d, 1) + "%"}</span>`; }).join("")}</div><p class="note">Середнє відхилення нічної HRV від попередніх 30 ночей. Враховано дні з одним видом тренування. Бліді смужки — різниця може бути випадковою. Це збіг у часі, а не доказ причини.</p>`);
  }

  function top(O) {
    const P = O.P, r = calc.top(P.curve, P.curveAll), wt = P.weight || O.today.weight; if (!r.length) return put("mxTop", none("Немає кривої потужності за весь час."));
    const L = s => s < 60 ? `${s} с` : s < 3600 ? `${s / 60} хв` : `${fx(s / 3600, s % 3600 ? 1 : 0)} год`, lo = [...r].sort((a, b) => a.p - b.p)[0], hi = [...r].sort((a, b) => b.p - a.p)[0];
    put("mxTop", `<p class="mx-big">Найближче до рекорду — <b>${L(hi.s)}</b> (${fx(hi.p)}%), найдалі — <b>${L(lo.s)}</b> (${fx(lo.p)}%).</p><div class="mx-rows">${r.map(x => `<span>${L(x.s)}</span><div class="mx-bar"><i style="width:${x.p}%;--c:${x.p >= 97 ? "var(--good)" : "var(--z2)"}"></i></div><span class="n"><b>${x.now}</b> <small>із ${x.best} Вт${wt ? ` · ${fx(x.now / wt, 1)} Вт/кг` : ""}</small></span>`).join("")}</div><p class="note">Найкраща потужність за 42 дні проти рекорду за весь час. Низький відсоток може означати не втрату форми, а те, що такої тривалості давно не було на максимум.</p>`);
  }

  function rec(O) {
    const r = calc.recovery(O.wr, O.loadByDay); if (!r || r.days.some(x => x.n < 5)) return put("mxRec", none("Замало важких днів із виміряною HRV після них."));
    const D = r.days, mx = Math.max(6, ...D.map(x => Math.abs(x.d))), low = x => x.d < 0 && x.se != null && -x.d > 2 * x.se, k = D.findIndex(x => !low(x));
    const say = k === 0 ? "Після найважчих днів твоя HRV <b>помітно не падає</b>." : k < 0 ? "Після найважчих днів HRV нижча <b>щонайменше три ночі</b>." : `Після важкого дня HRV повертається до звичної на <b>${k + 1}-у ніч</b>.`;
    put("mxRec", `<p class="mx-big">${say}</p><div class="mx-rows">${D.map((x, i) => `<span>${i + 1}-а ніч<br><small>${x.n} ${pl(x.n, "ніч", "ночі", "ночей")}</small></span><div class="mx-div"><i style="left:${x.d < 0 ? 50 + x.d / mx * 48 : 50}%;width:${Math.abs(x.d) / mx * 48}%;--c:${x.d < 0 ? "var(--bad)" : "var(--good)"};opacity:${x.se != null && Math.abs(x.d) > 2 * x.se ? 1 : .45}"></i></div><span class="n">${sg(x.d, 1)}%</span>`).join("")}</div><p class="note">Важкий день тут — навантаження від ${fx(r.cut)}, це верхні 20% твоїх днів із тренуваннями. Бліді смужки — різниця може бути випадковою. Наступні дні теж бувають із тренуваннями, тож це картина твого звичного графіка.</p>`);
  }

  function dow(O) {
    const r = calc.dow(O.wr, O.loadByDay, O.today.date), D = r.days; if (D.some(x => x.ns < 4)) return put("mxDow", none("Потрібно щонайменше чотири повні тижні з даними про сон."));
    const N = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"], G = ["понеділок", "вівторок", "середу", "четвер", "п'ятницю", "суботу", "неділю"], ml = Math.max(1, ...D.map(x => x.load)), i = D.reduce((k, x, j) => x.sleep < D[k].sleep ? j : k, 0), gap = Math.round((r.sleep - D[i].sleep) / 60), hs = s => WK.fmtMin(Math.round(s / 60));
    const say = gap >= 15 ? `Найменше спиш у ніч на <b>${G[i]}</b>: ${hs(D[i].sleep)}, на ${gap} хв менше за своє середнє.` : `Спиш рівно весь тиждень: у середньому <b>${hs(r.sleep)}</b>.`;
    put("mxDow", `<p class="mx-big">${say}</p><div class="mx-dow" role="table" aria-label="Середнє за днями тижня"><div role="row"><span role="columnheader">День</span><span role="columnheader">Навантаження</span><span role="columnheader">Сон</span><span role="columnheader">HRV</span></div>${D.map((x, j) => `<div role="row"><b role="rowheader">${N[j]}</b><span role="cell"><i style="width:calc((100% - 34px)*${(x.load / ml).toFixed(3)})"></i><em>${fx(x.load)}</em></span><span role="cell"${j === i && gap >= 15 ? ' class="lo"' : ""}>${hs(x.sleep)}</span><span role="cell"${x.nh > 3 && -x.hrv > 2 * x.se ? ' class="lo"' : ""}>${x.nh > 3 ? sg(x.hrv) + "%" : "—"}</span></div>`).join("")}</div><p class="note">Середнє за 12 тижнів. Сон і HRV — ніч, що закінчилася цього ранку: вплив тренування понеділка видно в рядку вівторка. HRV — відхилення від середньої за ці тижні; червоне — навряд чи випадкове.</p>`);
  }

  const dur = s => s < 60 ? `${Math.round(s)} с` : s < 3600 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60) % 60).padStart(2, "0")} хв` : `${fx(s / 3600, 1)} год`;
  let holdP = null;
  function hold(O) {
    const m = calc.cp(O.P.models); if (!m) return put("mxHold", none("Немає моделей критичної потужності."));
    const W = wid("mxHold"), H = 130, X = s => 30 + Math.log(s / 90) / Math.log(1800 / 90) * (W - 34), pw = s => m.cp + m.w / s, y0 = m.cp * .95, y1 = pw(90) * 1.02, Y = p => H - (p - y0) / (y1 - y0) * (H - 8);
    const lo = Math.ceil(m.cp / 5) * 5 + 5, hi = Math.floor((m.cp + m.w / 90) / 5) * 5; holdP ??= Math.round(m.cp * 1.15 / 5) * 5; holdP = Math.min(hi, Math.max(lo, holdP));
    window.CH?.def("mxHold", () => { const S = [...Array(59)].map((_, i) => 90 + i * 30).filter(s => s <= 1800); return { data: { labels: S.map(dur), datasets: [ser("Потужність, Вт", S.map(s => Math.round(pw(s))), "--z2"), ser("Критична потужність, Вт", S.map(() => Math.round(m.cp)), "--grey", { borderDash: [4, 5], borderWidth: 1.5 })] }, options: { scales: { x: { grid: { display: false } }, y: { title: { display: true, text: "Вт" } } } } }; }, { title: "Скільки втримаєш" });
    put("mxHold", `<p class="mx-big" id="mxHoldT" aria-live="polite"></p><label class="mx-sl"><span>Потужність</span><input type="range" id="mxHoldP" min="${lo}" max="${hi}" step="5" value="${holdP}"></label>
      <svg viewBox="0 0 ${W} ${H + 18}" ${DCH("mxHold")} aria-label="Скільки втримаєш потужність"><path d="M30 ${Y(m.cp)}H${W - 4}" stroke="var(--grey)" stroke-dasharray="4 5"/><text x="0" y="${Y(m.cp) + 4}">${fx(m.cp)}</text><path d="${[...Array(41)].map((_, i) => 90 * (1800 / 90) ** (i / 40)).map((s, i) => (i ? "L" : "M") + X(s).toFixed(1) + " " + Y(pw(s)).toFixed(1)).join("")}" fill="none" stroke="var(--z2)" stroke-width="2.5"/>${[2, 5, 10, 30].map(x => `<text x="${X(x * 60)}" y="${H + 15}" text-anchor="${x === 30 ? "end" : "middle"}">${x} хв</text>`).join("")}<g id="mxHoldG"><path d="M0 0V${H}" stroke="var(--ink)" opacity=".35"/><circle r="6" fill="var(--ink)"/></g></svg>
      <div class="mx-chips">${[3, 5, 8, 12, 20].map(x => [x, m.cp + m.w / (x * 60)]).map(([x, w]) => `<span><b>${fx(w)}</b> Вт<small>${x} хв</small></span>`).join("")}</div>
      <p class="note">Модель критичної потужності: ${fx(m.cp)} Вт можна тримати довго, а запас понад неї — ${fx(m.w / 1000, 1)} кДж. Це медіана моделей intervals.icu за 42 дні. Найточніше між 3 і 20 хвилинами; втома й спека час скорочують.</p>`);
    const say = () => { const e = $("mxHoldT"); if (e) e.innerHTML = `<b>${holdP} Вт</b> втримаєш приблизно <b>${dur(calc.hold(holdP, m.cp, m.w))}</b>.`; const s = Math.min(1800, calc.hold(holdP, m.cp, m.w)), g = $("mxHoldG"); g.children[0].setAttribute("d", `M${X(s)} ${Y(holdP)}V${H}`); g.children[1].setAttribute("cx", X(s)); g.children[1].setAttribute("cy", Y(holdP)); $("mxHoldP").setAttribute("aria-valuetext", `${holdP} Вт`); };
    $("mxHoldP").oninput = e => { holdP = +e.target.value; say(); }; say();
  }

  function mat(O) {
    const t = O.today.date, r = calc.mat(O.acts, WK.monday, t); if (!r) return put("mxMat", none("Тренувань БЖЖ у записах ще немає."));
    const W = wid("mxMat"), H = 150, n = Math.max(1, r.pts.length - 1), top = r.next * 1.04, X = i => i / n * (W - 40), Y = v => H - v / top * (H - 14), line = r.pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("");
    let g = ""; const st = r.next > 400 ? 200 : 100; for (let v = st; v < r.next; v += st) g += `<path d="M0 ${Y(v)}H${W - 34}" stroke="var(--line)"/><text x="${W}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
    window.CH?.def("mxMat", () => ({ dates: r.pts.map(p => p[0]), data: { labels: r.pts.map(p => dS(p[0])), datasets: [ser("Накопичено, год", r.pts.map(p => rnd(p[1])), "--accent-3", { fill: "origin", backgroundColor: css("--accent-3") + "22" }), { type: "bar", label: "За тиждень, год", data: r.pts.map((p, i) => rnd(p[1] - (i ? r.pts[i - 1][1] : 0))), backgroundColor: css("--z2"), yAxisID: "w" }] }, options: { scales: { x: { grid: { display: false } }, y: { min: 0, title: { display: true, text: "разом, год" } }, w: { position: "right", min: 0, grid: { display: false }, title: { display: true, text: "за тиждень, год" } } } } }), { title: "Шлях на килимі" });
    put("mxMat", `<p class="mx-big"><b>${fx(r.total)} ${pl(Math.round(r.total), "година", "години", "годин")}</b> на килимі.${r.date ? ` За теперішнього темпу ${r.next} буде <b>${dG(r.date)}${r.date.slice(0, 4) !== t.slice(0, 4) ? ` ${r.date.slice(0, 4)}` : ""}</b>.` : ""}</p>
      <svg viewBox="0 0 ${W} ${H + 20}" ${DCH("mxMat")} aria-label="Накопичені години БЖЖ: ${fx(r.total)}">${g}<path d="M0 ${Y(r.next)}H${W - 34}" stroke="var(--accent-3)" stroke-dasharray="4 5"/><text x="${W}" y="${Y(r.next) + 4}" text-anchor="end">${r.next}</text><path d="${line}L${X(n)} ${H}L0 ${H}Z" fill="var(--accent-3)" opacity=".14"/><path d="${line}" fill="none" stroke="var(--accent-3)" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${X(n)}" cy="${Y(r.total)}" r="4.5" fill="var(--accent-3)"/><text x="0" y="${H + 16}">${dS(r.from)}.${r.from.slice(0, 4)}</text><text x="${X(n)}" y="${H + 16}" text-anchor="end">сьогодні</text></svg>
      <div class="mx-chips"><span><b>${r.n}</b><small>${pl(r.n, "тренування", "тренування", "тренувань")}</small></span><span><b>${fx(r.pace, 1)}</b> год<small>на тиждень, 12 тижнів</small></span><span><b>${fx(r.total / r.n * 60)}</b> хв<small>середнє тренування</small></span></div>
      <p class="note">Рахуються лише записані тренування, з ${dG(r.from)} ${r.from.slice(0, 4)}. Усе, що було до того, сюди не входить.</p>`);
  }

  // «Що видно з даних»: спершу те, що потребує уваги; решта — за кнопкою
  function insights() {
    const box = $("insights"); if (!box) return; const rank = s => /--bad/.test(s) ? 0 : /--warn/.test(s) ? 1 : /--accent/.test(s) ? 2 : /--good/.test(s) ? 3 : 4;
    const l = [...box.children].sort((a, b) => rank(a.getAttribute("style")) - rank(b.getAttribute("style"))); box.append(...l);
    const keep = matchMedia("(max-width:640px)").matches ? 3 : 4; if (l.length <= keep) return;
    l.slice(keep).forEach(x => x.hidden = true);
    const b = document.createElement("button"); b.type = "button"; b.className = "btn-link ghost"; b.style.alignSelf = "center"; b.textContent = `Показати ще ${l.length - keep}`; b.onclick = () => { l.forEach(x => x.hidden = false); b.remove(); }; box.after(b);
  }

  AUTH.ready.then(() => { const f = () => {
    if (!window.OV?.ready || !$("insights").children.length) return setTimeout(f, 80);
    // помилка в одній картці не зупиняє інші
    for (const g of [insights, peak, cmp, year, cv, inf, dow, rec, top, hold, mat]) try { g(OV); } catch (e) { console.warn("metrics", g.name, e); }
    PER.on.cv = () => cv(OV); perMount();
  }; f(); });
  // карта року: на телефоні немає підказок при наведенні, тому день показуємо рядком під картою
  document.addEventListener("click", e => { const r = e.target.closest?.("#mxYear rect"); if (!r) return; const b = $("mxYear"); let p = b.querySelector(".mx-say"); if (!p) { p = document.createElement("p"); p.className = "mx-say"; p.setAttribute("aria-live", "polite"); b.querySelector(".mx-year").after(p); } b.querySelector("rect.on")?.classList.remove("on"); r.classList.add("on"); p.textContent = r.querySelector("title")?.textContent || ""; });
  document.addEventListener("click", e => { const b = e.target.closest?.("[data-cut]"); if (b) { cut = +b.dataset.cut; peak(OV); document.querySelector(`[data-cut="${cut}"]`)?.focus(); } });
  document.addEventListener("change", e => { if (e.target.id !== "mxRace") return; race = e.target.value || null; try { race ? localStorage.setItem("td_race", race) : localStorage.removeItem("td_race"); } catch { } peak(OV); });
  let lw = 0;
  addEventListener("resize", () => { if (!window.OV?.ready || innerWidth === lw) return; lw = innerWidth; peak(OV); cv(OV); mat(OV); hold(OV); });
  addEventListener("v2:tab", () => { if (!window.OV?.ready) return; peak(OV); cv(OV); mat(OV); hold(OV); const e = $("mxYear")?.querySelector(".mx-year"); if (e) e.scrollLeft = e.scrollWidth; });
  return { calc };
})();
