"use strict";
// Огляд → «Біг і плавання»: обсяг за тиждень, темп, довгі тренування. Показується лише тим, у кого біг або плавання є в профілі.
window.ENDUR = (() => {
  if (!PROF.on("run") && !PROF.on("swim")) return null;
  const f = (v, n = 0) => v == null || isNaN(v) ? "—" : (+v).toFixed(n).replace(".", ",");
  // темп: біг — хвилини на кілометр, плавання — на 100 м
  const pace = (sec, km, sport) => { if (!km || !sec) return null; return sport === "swim" ? sec / (km * 10) : sec / km; };
  const paceT = s => s == null ? "—" : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
  const unit = sp => sp === "swim" ? "/100 м" : "/км", med = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
  function stats(acts, sport, today, monday, add) {
    const A = acts.filter(a => a.sport === sport && a.moving), w0 = monday(today), D = a => a.distKm || 0;
    const weeks = Array.from({ length: 12 }, (_, i) => { const w = add(w0, -7 * (11 - i)), x = A.filter(a => a.day >= w && a.day <= add(w, 6)); return { w, km: x.reduce((s, a) => s + D(a), 0), sec: x.reduce((s, a) => s + a.moving, 0), n: x.length }; });
    const win = (from, to) => A.filter(a => a.day > add(today, -from) && a.day <= add(today, -to)), now = win(28, 0), prev = win(56, 28);
    // темп порівнюємо за однаковий пульс: швидкість, поділена на пульс, показує форму краще за сам темп
    const eff = l => med(l.filter(a => a.distKm && a.avgHr && a.moving >= 1200).map(a => a.distKm * 1000 / (a.moving / 60) / a.avgHr));
    const e1 = eff(now), e0 = eff(prev), long = A.filter(a => a.day > add(today, -84)).reduce((b, a) => D(a) > D(b || {}) ? a : b, null);
    return { n: A.length, weeks, km28: now.reduce((s, a) => s + D(a), 0), kmPrev: prev.reduce((s, a) => s + D(a), 0), pace: med(now.map(a => pace(a.moving, a.distKm, sport))), long, eff: e1 && e0 ? (e1 / e0 - 1) * 100 : null };
  }
  function card(O, sport) {
    const S = stats(O.acts, sport, O.today.date, WK.monday, WK.addDays), N = PROF.ALL[sport].name, c = `var(${PROF.ALL[sport].color})`;
    if (!S.n) return `<div class="card"><h3>${N}</h3><p class="note">Тренувань ще немає. Вони з'являться тут після синхронізації або імпорту файла.</p></div>`;
    const mx = Math.max(1, ...S.weeks.map(w => w.km || w.sec / 3600)), km = S.weeks.some(w => w.km), v = w => km ? w.km : w.sec / 3600, dd = w => `${+w.slice(8)}.${w.slice(5, 7)}`;
    const cur = S.weeks.at(-1), avg4 = S.weeks.slice(-5, -1).reduce((s, w) => s + v(w), 0) / 4;
    const kv = [["За 4 тижні", km ? `${f(S.km28, 1)} км${S.kmPrev ? ` (${S.km28 >= S.kmPrev ? "+" : "−"}${f(Math.abs(S.km28 / S.kmPrev - 1) * 100)}% до попередніх)` : ""}` : "—"], ["Звичний темп", S.pace ? paceT(S.pace) + unit(sport) : "—"], ["Найдовше за 12 тижнів", S.long?.distKm ? `${f(S.long.distKm, 1)} км, ${dd(S.long.day)}` : "—"], ["Швидкість на той самий пульс", S.eff == null ? "замало даних" : `${S.eff >= 0 ? "+" : "−"}${f(Math.abs(S.eff), 1)}% до попередніх 4 тижнів`]];
    return `<div class="card en" style="--sc:${c}"><h3>${N}: ${km ? "кілометри" : "години"} за тиждень</h3><p class="en-big"><b>${f(v(cur), 1)}</b> ${km ? "км" : "год"} цього тижня, звичайно ${f(avg4, 1)}</p>
      <div class="en-bars" role="img" aria-label="${S.weeks.map(w => `${dd(w.w)}: ${f(v(w), 1)}`).join("; ")}">${S.weeks.map((w, i) => `<span${i === 11 ? ' class="now"' : ""} title="Тиждень з ${dd(w.w)}: ${f(v(w), 1)} ${km ? "км" : "год"}, тренувань ${w.n}"><i style="height:${(v(w) / mx * 100).toFixed(1)}%"></i><small>${i % 3 === 2 ? dd(w.w) : ""}</small></span>`).join("")}</div>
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
    st.textContent = `.en-big{margin:0;font-size:15px}.en-big b{font-size:28px;font-variant-numeric:tabular-nums}.en-bars{display:flex;gap:6px;height:150px;align-items:stretch}.en-bars span{flex:1;display:flex;flex-direction:column;justify-content:flex-end;min-width:0}.en-bars i{display:block;background:var(--sc);opacity:.5;border-radius:4px 4px 0 0;min-height:2px;margin-top:auto}.en-bars .now i{opacity:1}.en-bars small{height:18px;font-size:11px;color:var(--muted);white-space:nowrap;overflow:visible;text-align:center;line-height:20px;align-self:center}`;
    document.head.append(st);
    AUTH.ready.then(() => { const go = () => window.OV?.ready ? el.innerHTML = ["run", "swim"].filter(PROF.on).map(s => card(OV, s)).join("") : setTimeout(go, 80); go(); });
  }
  return { stats, records, pace, paceT };
})();
