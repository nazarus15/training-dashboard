"use strict";
// Огляд → «Біг і плавання»: обсяг за тиждень, темп, довгі тренування. Показується лише тим, у кого біг або плавання є в профілі.
window.ENDUR = (() => {
  if (!PROF.on("run") && !PROF.on("swim")) return null;
  const f = (v, n = 0) => v == null || isNaN(v) ? "—" : (+v).toFixed(n).replace(".", ",");
  // темп: біг — хвилини на кілометр, плавання — на 100 м
  const pace = (sec, km, sport) => { if (!km || !sec) return null; return sport === "swim" ? sec / (km * 10) : sec / km; };
  const paceT = s => s == null ? "—" : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
  const unit = sp => sp === "swim" ? "/100 м" : "/км", med = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
  function stats(acts, sport, today, monday, add, N = 12) {
    const A = acts.filter(a => a.sport === sport && a.moving), w0 = monday(today), D = a => a.distKm || 0;
    const weeks = Array.from({ length: N }, (_, i) => { const w = add(w0, -7 * (N - 1 - i)), x = A.filter(a => a.day >= w && a.day <= add(w, 6)); return { w, km: x.reduce((s, a) => s + D(a), 0), sec: x.reduce((s, a) => s + a.moving, 0), n: x.length }; });
    const win = (from, to) => A.filter(a => a.day > add(today, -from) && a.day <= add(today, -to)), now = win(28, 0), prev = win(56, 28);
    // темп порівнюємо за однаковий пульс: швидкість, поділена на пульс, показує форму краще за сам темп
    const eff = l => med(l.filter(a => a.distKm && a.avgHr && a.moving >= 1200).map(a => a.distKm * 1000 / (a.moving / 60) / a.avgHr));
    const e1 = eff(now), e0 = eff(prev), long = A.filter(a => a.day > add(today, -84)).reduce((b, a) => D(a) > D(b || {}) ? a : b, null);
    return { n: A.length, weeks, km28: now.reduce((s, a) => s + D(a), 0), kmPrev: prev.reduce((s, a) => s + D(a), 0), pace: med(now.map(a => pace(a.moving, a.distKm, sport))), long, eff: e1 && e0 ? (e1 / e0 - 1) * 100 : null };
  }
  function card(O, sport) {
    const wn = () => Math.max(4, Math.ceil(perDays("endur") / 7)), get = n => stats(O.acts, sport, O.today.date, WK.monday, WK.addDays, n);
    const S = get(wn()), k3 = Math.ceil(S.weeks.length / 4), N = PROF.ALL[sport].name, c = `var(${PROF.ALL[sport].color})`;
    if (!O.acts.some(a => a.sport === sport && a.moving)) return `<div class="card"><h3>${N}</h3><p class="note">Тренувань ще немає. Вони з'являться тут після синхронізації або імпорту файла.</p></div>`;
    const mx = Math.max(1, ...S.weeks.map(w => w.km || w.sec / 3600)), km = S.weeks.some(w => w.km), v = w => km ? w.km : w.sec / 3600, dd = w => `${+w.slice(8)}.${w.slice(5, 7)}`;
    window.CH?.def("en_" + sport, () => { const W = get(Math.max(12, wn())).weeks, cs = x => getComputedStyle(document.documentElement).getPropertyValue(x).trim(), pc = W.map(w => w.km ? pace(w.sec, w.km, sport) : null); return { dates: W.map(w => w.w), data: { labels: W.map(w => dd(w.w)), datasets: [{ type: "bar", label: km ? "Кілометри" : "Години", data: W.map(w => +v(w).toFixed(1)), backgroundColor: cs(PROF.ALL[sport].color), order: 2 }, ...(km ? [{ type: "line", label: "Темп " + unit(sport), data: pc, borderColor: cs("--ink"), backgroundColor: cs("--ink"), borderWidth: 2, pointRadius: 3, spanGaps: true, yAxisID: "p", order: 1 }] : [])] },
      options: { plugins: { tooltip: { callbacks: { title: i => i.length ? "Тиждень з " + i[0].label : "", label: c => c.dataset.yAxisID === "p" ? `${c.dataset.label}: ${paceT(c.raw)}` : `${c.dataset.label}: ${f(c.raw, 1)}` } } }, scales: { x: { grid: { display: false } }, y: { min: 0, title: { display: true, text: km ? "км" : "год" } }, ...(km ? { p: { position: "right", reverse: true, grid: { display: false }, ticks: { callback: paceT }, title: { display: true, text: "темп" } } } : {}) } } }; }, { title: `${N} за тижнями`, chips: () => perChips("endur") });
    const cur = S.weeks.at(-1), avg4 = S.weeks.slice(-5, -1).reduce((s, w) => s + v(w), 0) / 4;
    const kv = [["За 4 тижні", km ? `${f(S.km28, 1)} км${S.kmPrev ? ` (${S.km28 >= S.kmPrev ? "+" : "−"}${f(Math.abs(S.km28 / S.kmPrev - 1) * 100)}% до попередніх)` : ""}` : "—"], ["Звичний темп", S.pace ? paceT(S.pace) + unit(sport) : "—"], ["Найдовше за 12 тижнів", S.long?.distKm ? `${f(S.long.distKm, 1)} км, ${dd(S.long.day)}` : "—"], ["Швидкість на той самий пульс", S.eff == null ? "замало даних" : `${S.eff >= 0 ? "+" : "−"}${f(Math.abs(S.eff), 1)}% до попередніх 4 тижнів`]];
    return `<div class="card en" style="--sc:${c}"><h3>${N}: ${km ? "кілометри" : "години"} за тиждень</h3><p class="en-big"><b>${f(v(cur), 1)}</b> ${km ? "км" : "год"} цього тижня, звичайно ${f(avg4, 1)}</p>
      <div class="en-bars" data-ch="en_${sport}" role="button" tabindex="0" aria-label="${S.weeks.map(w => `${dd(w.w)}: ${f(v(w), 1)}`).join("; ")}">${S.weeks.map((w, i) => `<span${i === S.weeks.length - 1 ? ' class="now"' : ""} title="Тиждень з ${dd(w.w)}: ${f(v(w), 1)} ${km ? "км" : "год"}, тренувань ${w.n}"><i style="height:${(v(w) / mx * 100).toFixed(1)}%"></i><small>${(S.weeks.length - 1 - i) % k3 === 0 ? dd(w.w) : ""}</small></span>`).join("")}</div>
      <dl class="kv">${kv.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join("")}</dl></div>`;
  }
  // рекорди для сторінки «Рекорди»: [id, підпис, значення, одиниця, дата]
  function records(acts, sport) {
    const A = acts.filter(a => a.sport === sport && a.moving), best = (l, g) => l.reduce((b, a) => g(a) > (b ? g(b) : -Infinity) ? a : b, null), out = [];
    const D = best(A.filter(a => a.distKm), a => a.distKm), L = best(A, a => a.moving);
    out.push(["longest", "Найдовше за часом", L && `${Math.floor(L.moving / 3600)}:${String(Math.round(L.moving % 3600 / 60)).padStart(2, "0")}`, "год", L?.date], ["dist", "Найбільша відстань", D && f(D.distKm, 1), "км", D?.date]);
    for (const k of sport === "run" ? [5, 10, 21.1] : [1, 2]) { const x = best(A.filter(a => a.distKm >= k * .995), a => a.distKm / a.moving); out.push(["pace" + k, `Найшвидший середній темп, від ${f(k, k % 1 ? 1 : 0)} км`, x && paceT(pace(x.moving, x.distKm, sport)), unit(sport), x?.date]); }
    const sum = (key) => { const m = {}; A.forEach(a => { const k = key(a); m[k] = (m[k] || 0) + (a.distKm || 0); }); return Object.entries(m).sort((x, y) => y[1] - x[1])[0]; };
    const w = sum(a => WK.monday(a.day)), m = sum(a => a.day.slice(0, 7));
    out.push(["week", "Найбільше кілометрів за тиждень", w?.[1] ? f(w[1], 1) : null, "км", w?.[0]], ["month", "Найбільше кілометрів за місяць", m?.[1] ? f(m[1]) : null, "км", m && m[0] + "-01"]);
    return out;
  }
  const el = document.getElementById("endBody");
  if (el) {
    const st = document.createElement("style");
    st.textContent = `.en-big{margin:0;font-size:15px}.en-big b{font-size:28px;font-variant-numeric:tabular-nums}.en-bars{display:flex;gap:clamp(1px,1%,6px);height:170px;align-items:stretch}.en-bars span{flex:1;display:flex;flex-direction:column;justify-content:flex-end;min-width:0}.en-bars i{display:block;background:var(--sc);opacity:.5;border-radius:4px 4px 0 0;min-height:2px;margin-top:auto}.en-bars .now i{opacity:1}.en-bars small{height:18px;font-size:11px;color:var(--muted);white-space:nowrap;overflow:visible;text-align:center;line-height:20px;align-self:center}`;
    document.head.append(st);
    AUTH.ready.then(() => { const go = () => window.OV?.ready ? (el.innerHTML = `<div class="per" data-for="endur" role="group" aria-label="Період"></div>` + ["run", "swim"].filter(PROF.on).map(s => card(OV, s)).join(""), PER.on.endur = go, perMount()) : setTimeout(go, 80); go(); });
  }
  return { stats, records, pace, paceT };
})();
