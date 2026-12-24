"use strict";
// Огляд: кожен розділ і кожна картка — модуль, який можна згорнути (клік по заголовку або кнопка ▾).
// Стан запам'ятовується на пристрої (localStorage td_fold), окремо на телефоні й комп'ютері.
// Кнопки «Згорнути все / Розгорнути все» — у панелі періоду. Приховування блоків (Налаштування → Огляд) — окремо:
// там блок зникає зовсім, тут лишається заголовок.
// Окремий файл: щоб прибрати — видалити його і рядок <script> в index.html.
window.FOLD = (() => {
  // у новому дизайні розділи — вкладки: згортаються лише картки, і стан там свій
  const V2 = window.DESIGN?.design === 2, KEY = V2 ? "td_fold2" : "td_fold";
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
  const put = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } };
  const mods = () => [...document.querySelectorAll(V2 ? ".card[data-blk]" : "section[data-blk], .card[data-blk]")];
  const head = el => el.matches("section") ? el.querySelector(":scope > .sec-head h2") : el.querySelector(":scope > h3");

  function apply() {
    const s = get();
    for (const el of mods()) {
      const h = head(el); if (!h) continue;
      const f = !!s[el.dataset.blk];
      el.classList.toggle("folded", f);
      h.classList.add("fold-h"); h.tabIndex = 0; h.setAttribute("role", "button"); h.setAttribute("aria-expanded", String(!f));
      h.title = f ? "Розгорнути" : "Згорнути";
    }
  }
  function toggle(el, force) {
    const s = get(), k = el.dataset.blk, f = force ?? !s[k];
    if (f) s[k] = 1; else delete s[k];
    put(s); apply();
    // графіки в розгорнутому модулі перемальовуються під новий розмір
    if (!f) requestAnimationFrame(() => dispatchEvent(new Event("resize")));
  }
  function all(f) {
    if (V2) { // лише картки відкритої вкладки
      const s = get(); document.querySelectorAll("section[data-blk]:not(.v2off) .card[data-blk]").forEach(c => { if (f) s[c.dataset.blk] = 1; else delete s[c.dataset.blk]; });
      put(s); apply(); if (!f) requestAnimationFrame(() => dispatchEvent(new Event("resize"))); return;
    }
    const s = f ? Object.fromEntries(document.querySelectorAll("section[data-blk]").length ? [...document.querySelectorAll("section[data-blk]")].map(el => [el.dataset.blk, 1]) : []) : {};
    put(s); apply(); if (!f) requestAnimationFrame(() => dispatchEvent(new Event("resize")));
  }
  document.addEventListener("click", e => {
    const h = e.target.closest(".fold-h"); if (!h || e.target.closest("a,button,select,input")) return;
    toggle(h.closest("section[data-blk], .card[data-blk]"));
  });
  document.addEventListener("keydown", e => {
    const h = e.target.closest?.(".fold-h"); if (!h || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault(); toggle(h.closest("section[data-blk], .card[data-blk]"));
  });
  function controls() {
    const bar = document.getElementById("perGlobal"); if (!bar || bar.querySelector(".foldall")) return;
    const w = document.createElement("div"); w.className = "foldall";
    w.innerHTML = `<button type="button" data-fold="1">Згорнути все</button><button type="button" data-fold="0">Розгорнути все</button>`;
    w.addEventListener("click", e => { const b = e.target.closest("[data-fold]"); if (b) all(b.dataset.fold === "1"); });
    bar.appendChild(w);
  }
  const st = document.createElement("style");
  st.textContent = `.fold-h{cursor:pointer;user-select:none;-webkit-user-select:none;display:flex;align-items:baseline;gap:8px}
.fold-h::after{content:"";flex:none;width:7px;height:7px;margin-left:auto;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:translateY(-2px) rotate(45deg);transition:transform .15s}
.folded .fold-h::after{transform:translateY(1px) rotate(-45deg)}
.fold-h:hover::after{border-color:var(--ink)}
.fold-h:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:3px}
.sec-head h2.fold-h{flex:1 1 100%}
section.folded > :not(.sec-head){display:none!important}
section.folded > .sec-head p{display:none}
.card.folded > :not(h3:first-child){display:none!important}
.card.folded{gap:0;align-self:start}
.foldall{display:flex;gap:4px;margin-left:auto}
.foldall button{font-family:var(--f-data);font-size:11px;padding:5px 10px;border-radius:99px;border:1px solid var(--line);background:var(--panel);color:var(--muted);cursor:pointer}
.foldall button:hover{color:var(--ink);border-color:var(--ink)}
@media (max-width:640px){.foldall{margin-left:0;flex-basis:100%}}`;
  document.head.appendChild(st);
  // картки, які малюються пізніше (FTP, ранні сигнали, вага), отримують заголовок після даних
  const mo = new MutationObserver(() => { mo.disconnect(); apply(); watch(); });
  const watch = () => document.querySelectorAll(".card[data-blk]").forEach(c => mo.observe(c, { childList: true }));
  const init = () => { apply(); controls(); watch(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { apply, toggle, all };
})();
