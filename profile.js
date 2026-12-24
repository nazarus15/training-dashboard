"use strict";
// Профіль: чий це сайт і що на ньому показувати. Підключається одразу після site.config.js і mode.js.
// Значення: site.config.js → поверх нього «profile» із settings.json (картка «Профіль» у Налаштуваннях, кеш на пристрої).
// Тут же: адреса репозиторію (копія сайту сама знає свій), види спорту, часовий пояс і заміна назв у готових текстах.
window.PROF = (() => {
  const S = self.SITE || {};
  const ls = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
  // nazva.github.io/repo/ → nazva/repo; nazva.github.io/ → nazva/nazva.github.io; інші адреси — з site.config.js
  function repoOf(host, path, dflt) {
    const m = String(host).toLowerCase().match(/^([a-z0-9-]+)\.github\.io$/); if (!m) return dflt;
    const seg = String(path).split("/").filter(Boolean)[0];
    return `${m[1]}/${seg && !/\.html?$/.test(seg) ? seg : m[1] + ".github.io"}`;
  }
  const repo = repoOf(location.hostname, location.pathname, S.repo);
  // копія чужого сайту, яку ще не налаштували під себе
  const foreign = !window.MODE?.kind && !!S.repo && repo.toLowerCase() !== S.repo.toLowerCase();
  const own = ls("td_settings_cache")?.profile || {};
  const P = { ...S, ...own, mat: { ...S.mat, ...own.mat }, slots: { ...S.slots, ...own.slots }, weekAlt: { ...S.weekAlt, ...own.weekAlt } };
  const plain = s => String(s || "").replace(/[<>&"]/g, "").trim(); // назви йдуть у розмітку багатьох сторінок
  P.mat.name = plain(P.mat.name).slice(0, 20); P.name = plain(P.name || "Форма").slice(0, 40); P.short = plain(own.short || (own.name ? own.name : S.short) || P.name).slice(0, 16);
  try { new Intl.DateTimeFormat("en", { timeZone: P.tz }); } catch { P.tz = "Europe/Kyiv"; }

  // ---------- види спорту ----------
  // id однакові в усьому сайті; «bjj» — слот для занять у залі єдиноборств чи групових (БЖЖ, бокс, йога, теніс…): назву й слова для
  // розпізнавання задає профіль. «other» і «rest» є завжди.
  const ALL = {
    bike: { name: "Велосипед", short: "Вело", color: "--z2" }, run: { name: "Біг", short: "Біг", color: "--z4" }, swim: { name: "Плавання", short: "Плавання", color: "--z6" },
    str: { name: "Сила", short: "Силове", color: "--accent-2" }, bjj: { name: P.mat.name || "БЖЖ", short: P.mat.name || "БЖЖ", color: "--accent-3" },
    other: { name: "Інше", short: "Інше", color: "--z1" }, rest: { name: "Похід / SUP", short: "Похід", color: "--z3" },
  };
  const sports = (Array.isArray(P.sports) ? P.sports : []).filter(k => ALL[k] && k !== "other" && k !== "rest");
  const on = k => k === "other" || k === "rest" || sports.includes(k === "strength" ? "str" : k);
  let matRx; try { matRx = new RegExp(P.mat.match || "(?!)", "i"); } catch { matRx = new RegExp(String(P.mat.match).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); }
  const isMat = a => on("bjj") && (a.type === "BJJ" || matRx.test(a.name || "") || matRx.test(a.type || ""));
  // точний вид активності, незалежно від того, чи ввімкнено його в профілі
  function kind(a) {
    const t = a.type || "", n = a.name || "";
    if (/Ride$|Cyclocross/.test(t)) return "bike";
    if (isMat(a)) return "bjj";
    if (t === "Strength" || t === "WeightTraining" || t === "Crossfit" || /strength|силов/i.test(n)) return "str";
    if (/Run/.test(t)) return "run";
    if (/Swim/.test(t)) return "swim";
    if (/Hike|SUP|StandUpPaddling|Kayak|Rowing|Ski/.test(t)) return "rest";
    return "other";
  }
  // вид для Огляду: вимкнені в профілі збираються в «Інше» (плавання — в «Похід / SUP», як було)
  const sportOf = a => { const k = kind(a); return on(k) ? k : k === "swim" ? "rest" : "other"; };
  const order = ["bike", "run", "swim", "bjj", "str", "other", "rest"].filter(on);

  // ---------- блоки, яких без цього виду спорту немає ----------
  const NEED = { "s:велосипед-потужність-і-пульс": "bike", "c:інтенсивність-за-потужністю": "bike", "s:журнал-бжж": "bjj", "s:біг-і-плавання": ["run", "swim"], "t:ftp": "bike" };
  const blkOff = b => NEED[b] != null && ![].concat(NEED[b]).some(on);
  const cl = document.documentElement.classList;
  Object.keys(ALL).forEach(k => { if (!on(k)) cl.add("no-" + k); });
  if (!P.weekAlt.on) cl.add("no-alt");
  const st = document.createElement("style");
  st.textContent = Object.keys(ALL).map(k => `html.no-${k} [data-sport="${k}"]`).join(",") + `,html.no-str nav.tabs a[href="strength.html"],html.no-alt [data-alt]{display:none!important}`;
  document.head.append(st);

  // ---------- назви в готових текстах ----------
  // Тексти сторінок написані для «Форма Назара» і БЖЖ. Якщо профіль інший, назви замінюються там, де їх показано;
  // поля вводу й тексти користувача не чіпаються.
  const T = [];
  if (P.name !== "Форма Назара") T.push(["Форма Назара", P.name], ["Тренування · Форма", "Тренування · " + P.short]);
  if (P.mat.name && P.mat.name !== "БЖЖ") T.push(["Журнал БЖЖ", "Журнал: " + P.mat.name], ["журнал БЖЖ", "журнал: " + P.mat.name], ["Шлях на килимі", "Накопичені години"], ["годин на килимі", "годин"], ["на килимі", "на тренуванні"], ["БЖЖ", P.mat.name]);
  // уже замінене не чіпаємо: нова назва може містити стару («БЖЖ дітей»), і без цього заміна йшла б по колу
  const term = s => T.reduce((x, [a, b]) => x.includes(a) ? x.split(b).map(p => p.split(a).join(b)).join(b) : x, String(s));
  function swap(root) {
    if (root.nodeType === 3) { if (!root.parentElement?.closest("textarea,script,style,[data-raw]")) { const v = term(root.data); if (v !== root.data) root.data = v; } return; }
    if (root.nodeType !== 1 || root.matches("script,style,textarea,[data-raw]")) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const L = []; while (w.nextNode()) L.push(w.currentNode); L.forEach(swap);
    [root, ...root.querySelectorAll("[aria-label],[title]")].forEach(e => ["aria-label", "title"].forEach(k => { const v = e.getAttribute?.(k); if (v) { const n = term(v); if (n !== v) e.setAttribute(k, n); } }));
  }
  if (T.length) {
    new MutationObserver(ms => ms.forEach(m => { if (m.type === "characterData") swap(m.target); else m.addedNodes.forEach(swap); })).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    document.addEventListener("DOMContentLoaded", () => { document.title = term(document.title); swap(document.body); document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", P.short); });
  }

  return { ...P, repo, foreign, base: S, ALL, sports, order, on, kind, sportOf, isMat, blkOff, term, repoOf, site: `https://${repo.split("/")[0]}.github.io/${/\.github\.io$/i.test(repo) ? "" : repo.split("/")[1] + "/"}` };
})();
