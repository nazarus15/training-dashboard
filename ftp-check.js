"use strict";
// Огляд → «Перевірка FTP»: встановлений FTP проти оцінок з даних — eFTP intervals.icu, моделей кривої потужності
// і 95% найкращих 20 хв за 42 дні, а головне — останній тест FTP (за пів року; свіжий, до 90 днів, важить найбільше). Розходження понад 5% — плашка з рекомендацією: тест або нове значення.
// Від FTP рахуються зони, ватті в планах вело і відсотки інтенсивності, тож завищений FTP робить кожен заїзд важчим.
// Окремий файл: щоб прибрати — видалити його і рядок <script> в index.html.
window.FTPC = (() => {
  const med = a => { const b = a.filter(v => v > 0).sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : null; };
  const r5 = v => Math.round(v / 5) * 5;
  const pct = v => (v > 0 ? "+" : "") + Math.round(v * 100) + "%";

  const TEST_RX = /ftp|ramp|рамп|тест|test/i, DAY = 864e5;
  const ago = d => Math.round((new Date(WK.today() + "T12:00") - new Date(d + "T12:00")) / DAY);
  // останній тест FTP за пів року і що він дав: FTP, встановлений одразу після тесту (якщо змінився), інакше —
  // рамп: 75% найкращої хвилини; 20 хв: 95% середньої потужності
  function lastTest(O, P) {
    const bikes = O.acts.filter(a => a.sport === "bike");
    const test = bikes.filter(a => a.day >= WK.addDays(WK.today(), -183) && TEST_RX.test(a.name || "") && !/warm|розминк/i.test(a.name || "")).at(-1);
    if (!test) return null;
    const before = bikes.filter(a => a.date < test.date && a.ftp).at(-1)?.ftp, after = test.ftp || bikes.find(a => a.date > test.date && a.ftp)?.ftp;
    const best = s => P.curveAll?.find(x => x[0] === s && x[2] === test.id)?.[1];
    const ramp = /ramp|рамп/i.test(test.name || ""), mins = test.moving / 60;
    let val = null, how = "";
    if (after && before && after !== before) { val = after; how = `FTP змінено після тесту: ${before} → ${after} Вт`; }
    else if (ramp && best(60)) { val = Math.round(best(60) * .75); how = `рамп: 75% найкращої хвилини (${best(60)} Вт)`; }
    else if (mins >= 15 && mins <= 25 && test.avgW) { val = Math.round(test.avgW * .95); how = `${Math.round(mins)} хв у середньому ${test.avgW} Вт × 0,95`; }
    else if (after) { val = after; how = "FTP на момент тесту"; }
    return val ? { ...test, val, how, age: ago(test.day) } : null;
  }

  function evaluate() {
    const O = window.OV; if (!O?.P) return null;
    const P = O.P, ftp = P.zones?.ftp; if (!ftp) return null;
    const c = s => P.curve?.find(x => x[0] === s)?.[1];
    const b20 = c(1200), b5 = c(300), allB20 = P.curveAll?.find(x => x[0] === 1200)?.[1];
    const models = (P.models || []).map(m => m[1]).filter(Boolean);
    const test = lastTest(O, P);
    const est = [
      P.eftp?.raw && ["eFTP intervals.icu", P.eftp.raw],
      models.length && ["Моделі кривої за 42 дні (медіана)", Math.round(med(models))],
      b20 && ["95% найкращих 20 хв за 42 дні", Math.round(b20 * .95)],
    ].filter(Boolean);
    if (!est.length && !test) return null;
    const sub = est.length ? Math.round(med(est.map(e => e[1]))) : null; // оцінка з тренувань (без тесту)
    // максимальних зусиль після тесту / за 42 дні не було: найкращі 20 хв помітно нижчі за рекорд
    const noMax = allB20 && b20 && b20 < allB20 * .9;
    let level, ref;
    if (test && test.age <= 90) {
      // свіжий тест — пряме вимірювання, оцінки з тренувань лише для контексту
      ref = test.val;
      const d = (ftp - ref) / ref;
      level = Math.abs(d) > .05 ? (d > 0 ? "high" : "low") : sub && sub > ftp * 1.05 ? "low" : test.age > 42 && sub && sub < ftp * .95 ? "retest" : "ok";
      if (level === "low" && Math.abs(d) <= .05) ref = sub;
    } else {
      ref = sub;
      const d = (ftp - ref) / ref;
      level = Math.abs(d) <= .05 ? "ok" : noMax && d > 0 ? "maybe" : d > 0 ? "high" : "low";
    }
    return { ftp, ref, sub, diff: (ftp - ref) / ref, est, test, noMax, b20, allB20, b5, level, wt: P.weight };
  }

  function render() {
    const R = evaluate(), box = document.getElementById("ftpCheck"); if (!R || !box) return;
    const fd = s => { const [, m, d] = s.split("-"); return `${+d}.${m}`; };
    const T = R.test, tAgo = T ? `${fd(T.day)} (${T.age} ${T.age % 10 === 1 && T.age % 100 !== 11 ? "день" : T.age % 10 >= 2 && T.age % 10 <= 4 && !(T.age % 100 >= 12 && T.age % 100 <= 14) ? "дні" : "днів"} тому)` : "";
    const tone = { ok: "good", retest: "warn", maybe: "warn", high: "bad", low: "warn" }[R.level];
    const viaTest = T && T.age <= 90;
    const head = {
      ok: viaTest ? `FTP ${R.ftp} Вт підтверджений тестом ${tAgo}.` : `FTP ${R.ftp} Вт відповідає даним (оцінка ${R.ref} Вт, ${pct(R.diff)}).`,
      retest: `FTP ${R.ftp} Вт — за тестом ${tAgo}. Час перевірити: минуло понад 6 тижнів.`,
      maybe: `FTP ${R.ftp} Вт на ${pct(R.diff)} вищий за оцінку з тренувань ${R.ref} Вт, але максимальних зусиль за 42 дні не було — оцінка, ймовірно, занижена.`,
      high: viaTest ? `FTP ${R.ftp} Вт вищий за результат тесту ${tAgo}: ${R.ref} Вт (${pct(R.diff)}).` : `FTP ${R.ftp} Вт, ймовірно, завищений: дані дають ${R.ref} Вт (${pct(R.diff)}).`,
      low: `FTP ${R.ftp} Вт, ймовірно, занижений: ${viaTest && R.ref === T.val ? "тест" : "тренування"} дають ${R.ref} Вт (${pct(R.diff)}).`,
    }[R.level];
    const subTxt = R.sub ? `Оцінки з тренувань (${R.sub} Вт) нижчі, бо після тесту не було максимальних зусиль — eFTP і моделі рахують лише криву за 42 дні.` : "";
    const advice = {
      ok: viaTest ? `${R.sub && R.sub < R.ftp * .95 ? subTxt + " " : ""}Повторний тест — через 6–8 тижнів після попереднього.` : "Перевір знову після 4–6 тижнів тренувань або після тесту.",
      retest: `${subTxt} Зроби тест у свіжий день (форма вище 0, готовність від 70): той самий протокол, що й минулого разу. До тесту орієнтуйся на пульс і відчуття, якщо sweet spot здається заважким.`,
      maybe: `Найкращі 20 хв за 42 дні — ${R.b20} Вт проти ${R.allB20} Вт за весь час. Зроби тест у свіжий день (форма вище 0, готовність від 70): рамп-тест або 20 хв на максимум після розминки.`,
      high: `Зони й ватті в планах рахуються від ${R.ftp} Вт, тож sweet spot і темп зараз важчі, ніж задумано. Встанови ${r5(R.ref)} Вт в intervals.icu (Settings → Cycling → FTP) або зроби тест у свіжий день.`,
      low: `Тренування на ${R.ftp} Вт зараз легші, ніж задумано. Встанови ${r5(R.ref)} Вт в intervals.icu (Settings → Cycling → FTP) або підтверди тестом.`,
    }[R.level];
    const wkg = v => R.wt ? ` · ${(v / R.wt).toFixed(2).replace(".", ",")} Вт/кг` : "";
    box.className = `card full ftpc ftpc-${tone}`;
    box.innerHTML = `<h3>Перевірка FTP</h3><div class="ftpc-g"><div class="ftpc-t"><p class="ftpc-h"><b>${head}</b></p><p class="note">${advice}</p></div>
      <dl class="kv">${T ? `<dt>Тест ${fd(T.day)}</dt><dd>${T.val} Вт${wkg(T.val)}<small class="muted">${esc(T.how)}</small></dd>` : `<dt>Тест за пів року</dt><dd>не було</dd>`}${R.est.map(([n, v]) => `<dt>${n}</dt><dd>${v} Вт${wkg(v)}</dd>`).join("")}<dt>Встановлений FTP</dt><dd><b>${R.ftp} Вт</b>${wkg(R.ftp)}</dd></dl></div>`;
    window.FTPC_STATE = R;
  }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  if (window.AUTH) AUTH.ready.then(() => { const f = () => window.OV ? render() : setTimeout(f, 200); f(); });
  return { evaluate, render };
})();
