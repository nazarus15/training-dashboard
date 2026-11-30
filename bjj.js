"use strict";
// Огляд → «Журнал БЖЖ»: після тренування — оцінка зусилля (RPE сесії 1–10), кількість спарингів і нотатки по техніці.
// Пульс на БЖЖ погано відображає зусилля (ізометрія, утримання), тому навантаження рахується як sRPE = RPE × хвилини
// (метод Фостера) — поруч із навантаженням intervals.icu. Записи — у тому ж зашифрованому logs.json, що й силові
// (ключ «bjj:<id активності>»), через ту саму чергу td_pending_logs: працює і без інтернету.
// Сьогоднішнє тренування можна оцінити ще до того, як запис Garmin потрапить на сайт: ключ «bjj:d:<дата>»,
// після оновлення даних він сам прив'язується до активності того дня.
// Компактно: зверху — одне актуальне тренування для вводу і графік за тижні, історія — згорнута таблиця.
// Окремий файл: щоб прибрати — видалити його і рядок <script> в index.html (записи в logs.json лишаться).
window.BJJ = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const lw = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  const MON = ["січ", "лют", "бер", "квіт", "трав", "черв", "лип", "серп", "вер", "жовт", "лист", "груд"];
  const DOW = ["нд", "пн", "вт", "ср", "чт", "пт", "сб"];
  const fd = s => { const d = new Date(s + "T12:00"); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`; };
  const fs = s => { const d = new Date(s + "T12:00"); return `${DOW[d.getDay()]} ${d.getDate()}.${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const dkey = day => "bjj:d:" + day;
  let remote = {}, active = null, shown = 10, timer = null;

  // записи: збережене з GitHub → кеш → ще не відправлене (перемагає)
  const all = () => ({ ...(ls("td_logs_cache", {})?.logs || {}), ...remote, ...(ls("td_pending_logs", {}) || {}) });
  const live = r => r && !r.deleted ? r : null;
  function save(k, patch) {
    const pend = ls("td_pending_logs", {}) || {};
    const cur = { ...(all()[k] || { kind: "bjj" }), ...patch, kind: "bjj", updatedAt: new Date().toISOString() };
    pend[k] = cur; lw("td_pending_logs", pend);
    clearTimeout(timer); timer = setTimeout(() => WK.flushLogs("БЖЖ: оцінка тренування").then(r => { if (r?.body) remote = r.body.logs || remote; status(r); }), 1500);
    status({ kind: "pending" });
  }
  function status(r) {
    const el = $("bjjSync"); if (!el) return;
    el.textContent = r?.kind === "pending" ? "Збережено на пристрої…" : r?.ok ? "Збережено на GitHub." : r?.kind === "offline" ? "Без зв'язку: збережено на пристрої, відправлю пізніше." : r?.kind === "local" ? "Немає токена GitHub: запис лише на цьому пристрої." : r?.msg || "";
  }

  // тренування: активності БЖЖ + ручні записи дня без активності (ще не підтягнулась)
  function sessions() {
    const O = window.OV, L = all();
    const acts = O.acts.filter(a => a.sport === "bjj" && a.moving >= 900).map(a => {
      const k = "bjj:" + (a.id || a.date), byDay = live(L[dkey(a.day)]);
      return { k, day: a.day, time: a.date.slice(11), min: Math.round(a.moving / 60), a, rec: live(L[k]) || byDay, fromDay: !live(L[k]) && byDay ? dkey(a.day) : null };
    });
    const days = new Set(acts.map(s => s.day));
    const manual = Object.entries(L).filter(([k, v]) => k.startsWith("bjj:d:") && live(v) && !days.has(k.slice(6)))
      .map(([k, v]) => ({ k, day: k.slice(6), time: "", min: +v.min || null, a: null, rec: v, manual: true }));
    return [...acts, ...manual].sort((x, y) => x.day === y.day ? (x.time < y.time ? 1 : -1) : x.day < y.day ? 1 : -1);
  }
  const srpe = s => s.rec?.rpe && s.min ? s.rec.rpe * s.min : null;
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? b : c;

  function render() {
    const O = window.OV, box = $("bjjBody"); if (!O || !box) return;
    const t = WK.today(), ss = sessions();
    const todayVirtual = !ss.some(s => s.day === t) ? { k: dkey(t), day: t, time: "", min: null, a: null, rec: null, manual: true, draft: true } : null;
    if (!ss.length && !todayVirtual) { box.innerHTML = `<p class="note">Тренувань БЖЖ ще немає.</p>`; return; }
    const unrated = ss.filter(s => !s.rec?.rpe && s.day >= WK.addDays(t, -14));
    // актуальне: обране вручну → сьогоднішнє → найсвіжіше неоцінене (2 тижні) → запис на сьогодні
    let cur = ss.find(s => s.k === active) || (active === todayVirtual?.k ? todayVirtual : null)
      || ss.find(s => s.day === t) || unrated[0] || todayVirtual || ss[0];
    const r = cur.rec || {};
    const chips = [...(todayVirtual ? [todayVirtual] : []), ...ss.filter(s => s.day >= WK.addDays(t, -14)).slice(0, 5)]
      .map(s => `<button type="button" class="bj-chip${s.k === cur.k ? " on" : ""}${!s.rec?.rpe && !s.draft ? " need" : ""}" data-pick="${esc(s.k)}">${s.draft ? "Сьогодні" : fs(s.day)}${!s.rec?.rpe && !s.draft ? " •" : ""}</button>`).join("");
    const meta = cur.a ? `${cur.time} · ${cur.min} хв${cur.a.avgHr ? ` · пульс ${cur.a.avgHr}/${cur.a.maxHr ?? "—"}` : ""}${cur.a.load ? ` · навант. ${cur.a.load}` : ""}` : "запису Garmin ще немає — прив'яжеться після оновлення даних";

    // тижні: sRPE, кількість, середній RPE, спаринги — 8 тижнів
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const w = WK.addDays(WK.monday(t), -7 * i), ws = ss.filter(s => s.day >= w && s.day < WK.addDays(w, 7)), rated = ws.filter(s => s.rec?.rpe);
      weeks.push({ w, n: ws.length, min: ws.reduce((a, s) => a + (s.min || 0), 0), srpe: rated.reduce((a, s) => a + (srpe(s) || 0), 0), rpe: rated.length ? rated.reduce((a, s) => a + s.rec.rpe, 0) / rated.length : null, rounds: ws.reduce((a, s) => a + (+s.rec?.rounds || 0), 0) });
    }
    // поки оцінок немає — висота стовпця за хвилинами на килимі
    const byMin = !weeks.some(w => w.srpe), val = w => byMin ? w.min : w.srpe;
    const maxS = Math.max(1, ...weeks.map(val));
    const c = weeks.at(-1), p = weeks.slice(3, 7).filter(w => w.n), avg = p.length ? p.reduce((a, w) => a + w.srpe, 0) / p.length : 0;

    const open = box.querySelector(".bj-hist")?.open || false;
    box.innerHTML = `<div class="bj-top">
      <div class="bj-ed" data-k="${esc(cur.k)}">
        <div class="bj-chips" role="group" aria-label="Тренування">${chips}</div>
        <div class="bj-h"><b>${fd(cur.day)}</b><span class="muted num">${meta}${r.rpe && cur.min ? ` · sRPE ${r.rpe * cur.min}` : ""}</span></div>
        <div class="bj-rpe" role="group" aria-label="Наскільки важко (RPE сесії)">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-rpe="${i + 1}" aria-pressed="${r.rpe === i + 1}" title="${["дуже легко", "легко", "легко", "помірно", "помірно", "важко", "важко", "дуже важко", "дуже важко", "на максимум"][i]}">${i + 1}</button>`).join("")}</div>
        <div class="bj-f">${cur.a ? "" : `<label>Хвилин<input type="number" min="10" max="300" inputmode="numeric" data-f="min" value="${r.min ?? ""}" placeholder="90"></label>`}<label>Спарингів<input type="number" min="0" max="30" inputmode="numeric" data-f="rounds" value="${r.rounds ?? ""}"></label><label class="bj-note">Нотатки<input type="text" data-f="note" value="${esc(r.note || "")}" placeholder="Техніка, позиції, що не виходило"></label></div>
      </div>
      <div class="bj-sum">
        <div class="bj-weeks" aria-label="Навантаження БЖЖ за тижнями (sRPE)">${weeks.map(w => `<div class="bj-w" title="${w.n} трен. · ${Math.round(w.min / 6) / 10} год${w.srpe ? ` · sRPE ${w.srpe}` : ""}${w.rpe ? ` · середній RPE ${w.rpe.toFixed(1).replace(".", ",")}` : ""}${w.rounds ? ` · спарингів ${w.rounds}` : ""}"><i style="height:${Math.max(w.n ? 4 : 0, val(w) / maxS * 100)}%"></i><span>${w.n || ""}</span><small>${+w.w.slice(8)}.${w.w.slice(5, 7)}</small></div>`).join("")}</div>
        <p class="note">${byMin ? "Години на килимі за тиждень (оцінок ще немає)" : "sRPE за тиждень (важкість × хвилини)"}, число — тренувань.${avg && c.srpe ? ` Цей тиждень — ${Math.round(c.srpe / avg * 100)}% від середнього за попередні 4.` : ""}${unrated.length ? ` Без оцінки: ${unrated.length} ${plural(unrated.length, "тренування", "тренування", "тренувань")} (•).` : ""}</p>
      </div>
    </div>
    <details class="bj-hist"${open ? " open" : ""}><summary>Історія · ${ss.length} ${plural(ss.length, "тренування", "тренування", "тренувань")}</summary>
      <div class="tbl-wrap"><table class="bj-tbl"><thead><tr><th>Дата</th><th class="r">Хв</th><th class="r">RPE</th><th class="r">sRPE</th><th class="r">Спар.</th><th>Нотатки</th></tr></thead><tbody>${ss.slice(0, shown).map(s => `<tr data-pick="${esc(s.k)}"${s.k === cur.k ? ' class="on"' : ""}><td class="num">${fs(s.day)}</td><td class="r num">${s.min ?? "—"}</td><td class="r num">${s.rec?.rpe ?? "—"}</td><td class="r num">${srpe(s) ?? "—"}</td><td class="r num">${s.rec?.rounds ?? "—"}</td><td class="bj-n">${esc(s.rec?.note || "")}</td></tr>`).join("")}</tbody></table></div>
      ${ss.length > shown ? `<button type="button" class="btn-link ghost" id="bjjMore">Показати ще</button>` : ""}
    </details>
    <p class="muted" id="bjjSync" role="status" style="margin:0;font-size:12px"></p>`;
  }

  // ручний запис дня, до якого вже з'явилась активність, переноситься на ключ активності
  function target(k) {
    const s = sessions().find(x => x.k === k);
    if (s?.fromDay) { const old = all()[s.fromDay]; save(s.fromDay, { deleted: true }); save(k, { rpe: old.rpe, rounds: old.rounds, note: old.note }); }
    return k;
  }
  function bind() {
    const box = $("bjjBody"); if (!box || box.dataset.bound) return; box.dataset.bound = 1;
    box.addEventListener("click", e => {
      const pick = e.target.closest("[data-pick]");
      if (pick) { active = pick.dataset.pick; render(); if (pick.tagName === "TR") box.querySelector(".bj-ed")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
      const b = e.target.closest("[data-rpe]");
      if (b) { const k = target(b.closest(".bj-ed").dataset.k); active = k; save(k, { rpe: +b.dataset.rpe }); render(); return; }
      if (e.target.id === "bjjMore") { shown += 10; render(); }
    });
    box.addEventListener("change", e => {
      const f = e.target.dataset.f; if (!f) return;
      const k = target(e.target.closest(".bj-ed").dataset.k); active = k;
      const v = e.target.value.trim();
      save(k, { [f]: f === "note" ? v : v === "" ? null : +v });
      if (f !== "note") render();
    });
  }
  async function init() {
    const f = () => window.OV ? go() : setTimeout(f, 200);
    async function go() {
      bind(); render();
      try { const x = await WK.ghGet("logs.json", "journal"); const d = x.data ? await AUTH.decrypt(x.data) : null; if (d?.logs) { remote = d.logs; render(); } } catch { }
    }
    f();
  }
  if (window.AUTH) AUTH.ready.then(init);
  return { render };
})();
