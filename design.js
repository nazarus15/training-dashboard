"use strict";
// Два дизайни сайту: «1» — класичний, «2» — новий (v2.css, на Огляді ще v2.js і metrics.js).
// Підключається в <head> першим, щоб сторінка одразу малювалась у вибраному вигляді, без миготіння.
// Вибір і тема (авто / світла / темна) — на пристрої: localStorage td_design, td_theme.
// Класичний дизайн не змінюється: усі правила v2.css діють лише під html[data-design="2"].
// Щоб прибрати новий дизайн зовсім: видалити design.js, v2.css, v2.js, metrics.js, fonts/, їхні рядки в HTML і картки .v2only.
window.DESIGN = (() => {
  const H = document.documentElement;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return localStorage.getItem(k) ?? d; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  // ?design=2 в адресі — відкрити одразу в новому вигляді (посилання для іншого пристрою)
  try { const q = new URLSearchParams(location.search).get("design"); if (q === "1" || q === "2") put("td_design", +q); } catch { }
  const design = String(get("td_design", 1)) === "2" ? 2 : 1;
  const theme = () => { const t = get("td_theme", "auto"); return t === "light" || t === "dark" ? t : "auto"; };
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => theme() === "dark" || (theme() === "auto" && mq.matches);

  function paint() {
    H.dataset.design = design;
    // новий дизайн завжди має явну тему: так у v2.css один набір темних токенів, без дублювання в @media
    if (theme() !== "auto") H.dataset.theme = theme(); else if (design === 2) H.dataset.theme = mq.matches ? "dark" : "light"; else delete H.dataset.theme;
    const m = document.querySelector('meta[name="theme-color"]');
    if (m && design === 2) m.content = isDark() ? "#141118" : "#eceaf0";
    else if (m && theme() === "dark") m.content = "#0e1419";
  }
  paint();
  mq.addEventListener?.("change", paint);

  function setDesign(d) { put("td_design", d === 2 ? 2 : null); const u = new URL(location.href); u.searchParams.delete("design"); history.replaceState(null, "", u.href); location.reload(); }
  function setTheme(t) { put("td_theme", t === "auto" ? null : t); paint(); sync(); }

  // ---------- навігація: іконки й короткі назви для нижньої панелі на телефоні ----------
  const I = {
    "./": ["Огляд", '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/>'],
    "calendar.html": ["Календар", '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3v4M15.5 3v4"/>'],
    "planner.html": ["Планер", '<path d="M5 19h14M6.5 15.5l9.8-9.8a1.9 1.9 0 0 1 2.7 2.7l-9.8 9.8-3.7 1z" transform="translate(-.6 -2)"/>'],
    "strength.html": ["Сила", '<path d="M8 12h8M4 9.5v5M7.5 7v10M16.5 7v10M20 9.5v5"/>'],
    "records.html": ["Рекорди", '<path d="M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0zM12 14v5M8.5 19.5h7M7.5 6H4.8c0 3 .9 4.6 3 5M16.5 6h2.7c0 3-.9 4.6-3 5"/>'],
    "settings.html": ["Опції", '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>'],
  };
  function shell() {
    document.querySelectorAll("header.site nav.tabs a").forEach(a => {
      const x = I[a.getAttribute("href")]; if (!x) return;
      const long = a.textContent; a.setAttribute("aria-label", long);
      a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${x[1]}</svg><span class="lg">${long}</span><span class="sh">${x[0]}</span>`;
    });
  }
  // кнопка в шапці: інший дизайн одним дотиком
  function button() {
    const h = document.querySelector("header.site .brand"); if (!h) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "dsw";
    b.textContent = design === 2 ? "Класичний вигляд" : "Новий вигляд";
    b.onclick = () => setDesign(design === 2 ? 1 : 2);
    if (design === 1) b.style.cssText = "font:600 12px/1.2 var(--f-body);padding:5px 10px;border-radius:99px;border:1px solid var(--line);background:none;color:var(--muted);cursor:pointer;margin-right:auto";
    h.after(b);
  }
  // картка «Вигляд сайту» в Налаштуваннях
  function sync() {
    document.querySelectorAll("[data-design-set]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.designSet === design)));
    document.querySelectorAll("[data-theme-set]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.themeSet === theme())));
  }
  const init = () => { if (design === 2) shell(); button(); sync(); };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
  document.addEventListener("click", e => {
    const d = e.target.closest?.("[data-design-set]"), t = e.target.closest?.("[data-theme-set]");
    if (d && +d.dataset.designSet !== design) setDesign(+d.dataset.designSet);
    if (t) setTheme(t.dataset.themeSet);
  });
  return { design, isDark, setDesign, setTheme };
})();
