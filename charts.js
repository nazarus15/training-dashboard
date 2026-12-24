"use strict";
// Спільне для всіх графіків сайту: малювання в картці та докладний перегляд на весь екран.
//  • CH.draw(id, fn, opt) — графік Chart.js у canvas#id; fn() повертає налаштування, викликається щоразу заново;
//  • CH.def(id, fn, opt)  — лише докладний вигляд для SVG чи смужок з атрибутом data-ch="id";
//  • натискання на графік або «Відкрити докладно» — вікно: значення обраного дня, масштаб, вимикання ліній.
// opt: title, chips() — кнопки періоду (html). У налаштуваннях можна дати dates: ["2026-12-24", …] для повної дати.
window.CH = (() => {
  const REG = {}, $ = id => document.getElementById(id), esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const narrow = () => matchMedia("(max-width:700px)").matches;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const cfgOf = (r, big) => { const c = r.fn(big); if (!c) return null; const { dates, note, ...cfg } = c; r.dates = dates; r.note = note; return cfg; };
  const empty = cfg => !cfg?.data?.datasets?.some(d => d.data?.some(v => v != null && (typeof v !== "object" || Array.isArray(v) || v.y != null)));

  function base(cfg) {
    Chart.defaults.font.family = css("--f-body"); Chart.defaults.color = css("--muted"); Chart.defaults.borderColor = css("--line");
    const o = cfg.options ??= {}; o.responsive = true; o.maintainAspectRatio = false; o.animation = false; o.plugins ??= {}; o.plugins.legend = { display: false };
    return cfg;
  }
  const isX = (k, s, o) => o.indexAxis === "y" ? k === "y" : k === "x" || s.axis === "x";
  // у картці на телефоні поле графіка важливіше за підписи осей: назви осей лишаються в докладному вигляді
  function slim(cfg) {
    const o = cfg.options, sc = o.scales ||= {}, n = narrow();
    for (const [k, s] of Object.entries(sc)) {
      const t = s.ticks = { ...s.ticks }; if (isX(k, s, o)) { if (o.indexAxis !== "y") Object.assign(t, { maxRotation: 0, autoSkipPadding: 14, ...(n ? { maxTicksLimit: 6 } : {}) }); continue; }
      if (!n) continue;
      if (s.title) s.title = { ...s.title, display: false };
      Object.assign(t, { font: { size: 10 }, padding: 2, maxTicksLimit: 6, includeBounds: false }); s.border = { display: false }; s.grid = { ...s.grid, drawTicks: false };
    }
    if (n) o.layout = { padding: 0 };
    return cfg;
  }

  function more(el, id) {
    const box = el.closest(".chart,.prog-chart") || el; if (box.nextElementSibling?.classList.contains("ch-more")) return;
    box.classList.add("ch-box"); box.dataset.ch = id;
    const b = document.createElement("button"); b.type = "button"; b.className = "ch-more"; b.dataset.ch = id; b.textContent = "Відкрити докладно"; box.after(b);
  }
  const say = (id, t) => { const el = $(id), box = el?.closest(".ch-box"); if (!box) return; let p = box.querySelector(".ch-none"); if (!t) { p?.remove(); return; } if (!p) { p = document.createElement("p"); p.className = "ch-none"; box.append(p); } p.textContent = t; };

  function draw(id, fn, opt = {}) {
    const el = $(id); if (!el || el.tagName !== "CANVAS" || typeof Chart === "undefined") return;
    const r = REG[id] ??= {}; Object.assign(r, { fn, opt }); more(el, id);
    // невидимі (інша вкладка, згорнута картка, далеко внизу) малюємо, коли до них дійде: так перемикання миттєве
    const b = (el.closest(".ch-box") || el).getBoundingClientRect();
    if (io && (!b.width || b.top > innerHeight + 500 || b.bottom < -500)) { r.late = true; io.observe(el.closest(".ch-box")); } else paint(id);
    if (cur === id) refresh();
  }
  const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => { const id = e.target.dataset.ch; if (!e.isIntersecting || !REG[id]?.late) return; io.unobserve(e.target); paint(id); }), { rootMargin: "500px 0px" }) : null;
  function paint(id) {
    const el = $(id), r = REG[id]; if (!el) return; r.late = false;
    // помилка чи порожній період в одному графіку не зачіпає інші
    try {
      const cfg = cfgOf(r); r.chart?.destroy(); r.chart = null;
      if (empty(cfg)) say(id, "За цей період даних немає. Обери довший.");
      else { say(id, ""); r.chart = new Chart(el, slim(base(cfg))); }
    } catch (e) { console.warn("chart", id, e); say(id, "Графік не намалювався. Онови сторінку."); }
  }
  const def = (id, fn, opt = {}) => { REG[id] = { ...REG[id], fn, opt }; if (cur === id) refresh(); };

  // ---------- докладний вигляд ----------
  let dlg, big = null, cur = null, sel = null, win = null, hid = new Set(), back = null;
  const W = ["неділя", "понеділок", "вівторок", "середа", "четвер", "пʼятниця", "субота"], M = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
  const full = d => { const x = new Date(d + "T12:00:00"); return `${W[x.getDay()]}, ${x.getDate()} ${M[x.getMonth()]} ${x.getFullYear()}`; };
  const cross = { id: "chCross", afterDraw(c) { const p = c.tooltip?.dataPoints?.[0]; if (!p || c.options.indexAxis === "y") return; const { ctx, chartArea: a } = c, x = p.element.x; if (x < a.left - 1 || x > a.right + 1) return; ctx.save(); ctx.strokeStyle = css("--ink"); ctx.globalAlpha = .45; ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke(); ctx.restore(); } };

  function mount() {
    if (dlg) return;
    dlg = document.createElement("dialog"); dlg.className = "chd"; dlg.setAttribute("aria-labelledby", "chdT");
    dlg.innerHTML = `<div class="chd-h"><h2 id="chdT"></h2><button type="button" class="chd-x" aria-label="Закрити">✕</button></div><div class="chd-p"></div>
      <div class="chd-r" aria-live="polite"></div><div class="chd-c"><canvas tabindex="0" aria-label="Графік. Стрілки ліворуч і праворуч міняють точку"></canvas></div>
      <div class="chd-z"><button type="button" data-z="prev" aria-label="Попередня точка">‹</button><button type="button" data-z="next" aria-label="Наступна точка">›</button><input type="range" min="0" max="1000" aria-label="Перемістити вікно графіка"><button type="button" data-z="out" aria-label="Зменшити">−</button><button type="button" data-z="in" aria-label="Збільшити">+</button><button type="button" data-z="all">Усе</button></div>`;
    document.body.append(dlg);
    dlg.querySelector(".chd-x").onclick = () => dlg.close();
    dlg.addEventListener("close", () => { if (dlg.open) return; big?.destroy(); big = null; cur = null; document.documentElement.style.overflow = ""; if (back?.isConnected) back.focus({ preventScroll: true }); });
    dlg.addEventListener("click", e => {
      const l = e.target.closest("[data-ds]"); if (l && big) { const n = l.dataset.ds; hid.has(n) ? hid.delete(n) : hid.add(n); big.data.datasets.forEach((d, i) => big.setDatasetVisibility(i, !hid.has(d.label))); big.update(); point(sel); return; }
      const z = e.target.closest("[data-z]")?.dataset.z; if (!z || !big) return;
      if (z === "prev" || z === "next") return step(z === "next" ? 1 : -1);
      if (z === "all") return zoom(null);
      const [a, b] = win, c = sel != null && sel >= a && sel <= b ? sel : (a + b) / 2, k = z === "in" ? .5 : 2; scale(c, k);
    });
    dlg.querySelector("input").oninput = e => { const n = len(), s = win[1] - win[0], a = Math.round(e.target.value / 1000 * (n - 1 - s)); zoom([a, a + s], true); };
    dlg.querySelector("canvas").addEventListener("keydown", e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowRight" ? 1 : -1); } });
    gestures(dlg.querySelector(".chd-c"));
  }
  const len = () => big?.data.labels?.length || 0, canZoom = () => len() > 8 && big.options.indexAxis !== "y" && big.options.scales.x?.type !== "logarithmic";
  function zoom(w, keep) {
    if (!canZoom()) return; const n = len(); if (w) { const s = Math.min(n - 1, Math.max(6, Math.round(w[1] - w[0]))), a = Math.max(0, Math.min(n - 1 - s, Math.round(w[0]))); w = [a, a + s]; } win = w || [0, n - 1];
    big.options.scales.x.min = win[0]; big.options.scales.x.max = win[1]; big.update("none");
    if (sel != null && (sel < win[0] || sel > win[1])) sel = sel < win[0] ? win[0] : win[1];
    point(sel); bar(keep);
  }
  const scale = (c, k) => { const [a, b] = win; zoom([c - (c - a) * k, c + (b - c) * k]); };
  function bar(keep) {
    const z = dlg.querySelector(".chd-z"), r = z.querySelector("input"), n = len(), on = canZoom(), all = !on || win[1] - win[0] >= n - 1;
    z.querySelectorAll('[data-z="in"],[data-z="out"],[data-z="all"]').forEach(b => b.hidden = !on);
    r.style.visibility = all ? "hidden" : ""; z.querySelector('[data-z="all"]').disabled = z.querySelector('[data-z="out"]').disabled = all; z.querySelector('[data-z="in"]').disabled = on && win[1] - win[0] <= 6;
    if (!keep && !all) r.value = win[0] / (n - 1 - (win[1] - win[0])) * 1000;
  }
  const count = () => len() || Math.max(0, ...(big?.data.datasets || []).map(d => d.data.length));
  function step(d) { const n = count(); let i = (sel ?? n) + d; i = Math.max(0, Math.min(n - 1, i)); if (canZoom() && (i < win[0] || i > win[1])) { const s = win[1] - win[0]; sel = i; zoom(i < win[0] ? [i, i + s] : [i - s, i]); return; } point(i); }

  // показати значення точки i: ті самі підписи, що й у підказці графіка
  function point(i) {
    if (!big) return; sel = i; const els = [];
    if (i != null) big.data.datasets.forEach((d, k) => { const m = big.getDatasetMeta(k); if (big.isDatasetVisible(k) && m.data[i] && !m.data[i].skip && d.data[i] != null) els.push({ datasetIndex: k, index: i }); });
    big.setActiveElements(els); big.tooltip.setActiveElements(els, { x: 0, y: 0 }); big.draw(); read(i);
  }
  function read(i) {
    const t = big.tooltip, r = REG[cur], ds = big.data.datasets, by = {};
    (t.dataPoints || []).forEach((p, k) => by[p.datasetIndex] ??= String([].concat(t.body?.[k]?.lines || []).join(" ")).replace(new RegExp("^\\s*" + String(ds[p.datasetIndex].label ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*:?\\s*"), ""));
    const col = d => { const c = [d.borderColor, d.backgroundColor].map(x => Array.isArray(x) ? x[0] : x); return d.type === "bar" || big.config.type === "bar" ? c[1] || c[0] : c[0] || c[1]; };
    const title = i == null ? "" : r.dates?.[i] ? full(r.dates[i]) : [].concat(t.title || []).join(" ") || big.data.labels?.[i] || "";
    // минуле — рядки факту, майбутнє — рядки прогнозу: разом вони займали пів екрана телефона
    const isF = d => /^(Прогноз|План) /.test(d.label || ""), ahead = ds.some((d, k) => isF(d) && d.data[i] != null) && !ds.some((d, k) => !isF(d) && d.data[i] != null);
    const skip = d => /коридор/i.test(d.label || "") || (ds.some(isF) && isF(d) !== ahead), after = [].concat(t.afterBody || []).filter(Boolean).join(" ");
    dlg.querySelector(".chd-r").innerHTML = `<b class="chd-d">${esc(title) || "Проведи по графіку, щоб побачити значення"}</b><div>${ds.map((d, k) => skip(d) ? "" : `<button type="button" data-ds="${esc(d.label)}" aria-pressed="${!hid.has(d.label)}" title="Показати або сховати"><i style="background:${esc(col(d))}"></i>${esc(d.label)} <b>${esc(by[k] ?? (hid.has(d.label) ? "" : "—"))}</b></button>`).join("")}${after ? `<span>${esc(after)}</span>` : ""}</div>`;
  }
  function refresh() {
    const r = REG[cur], P = dlg.querySelector(".chd-p"), c = dlg.querySelector("canvas"); big?.destroy(); big = null;
    const old = P.querySelector(".per")?.scrollLeft; P.innerHTML = r.opt.chips ? `<div class="per" role="group" aria-label="Період">${r.opt.chips()}</div>` : ""; if (old && P.firstChild) P.firstChild.scrollLeft = old;
    const cfg = cfgOf(r, true), bad = empty(cfg); dlg.querySelector(".chd-c").classList.toggle("off", bad); dlg.querySelector(".chd-z").style.visibility = bad ? "hidden" : "";
    if (bad) { dlg.querySelector(".chd-r").innerHTML = `<b class="chd-d">За цей період даних немає.</b>`; return; }
    base(cfg); const o = cfg.options, n = cfg.data.labels?.length || 0;
    o.events = []; o.plugins.tooltip = { ...o.plugins.tooltip, enabled: false }; o.interaction = { mode: "index", intersect: false };
    for (const [k, s] of Object.entries(o.scales || {})) s.ticks = { ...s.ticks, ...(isX(k, s, o) ? { maxRotation: 0, autoSkipPadding: 18, maxTicksLimit: innerWidth < 700 ? 7 : 16 } : { font: { size: narrow() ? 10 : 12 }, ...(narrow() ? { padding: 3 } : {}) }) }, narrow() && !isX(k, s, o) && s.title && (s.title = { ...s.title, display: false });
    big = new Chart(c, { ...cfg, plugins: [...(cfg.plugins || []), cross] });
    big.data.datasets.forEach((d, i) => { if (hid.has(d.label)) big.setDatasetVisibility(i, false); }); if (hid.size) big.update();
    win = [0, Math.max(0, n - 1)]; bar();
    // спершу — сьогодні, а не кінець прогнозу
    const t = new Date(), iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`, k = r.dates ? r.dates.findLastIndex?.(d => d <= iso) ?? n - 1 : n - 1; point(o.indexAxis === "y" ? 0 : k >= 0 ? k : count() - 1);
  }
  function open(id, from) {
    const r = REG[id]; if (!r || typeof Chart === "undefined") return; mount(); if (typeof dlg.showModal !== "function") return;
    back = from || null; cur = id; sel = null; hid = new Set();
    const card = from?.closest?.(".card"), h = card?.querySelector("h3")?.cloneNode(true); h?.querySelectorAll(".src,button").forEach(x => x.remove());
    $("chdT").textContent = r.opt.title || h?.textContent.trim() || $(id)?.getAttribute("aria-label") || "Графік";
    if (!dlg.open) dlg.showModal(); document.documentElement.style.overflow = "hidden"; refresh(); dlg.querySelector('.per [aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  // палець або миша: одна точка — вибір дня, дві — масштаб і зсув; коліщатко — масштаб
  function gestures(box) {
    const P = new Map(); let g = null;
    const idx = x => { const c = big, r = box.querySelector("canvas").getBoundingClientRect(), px = x - r.left; if (len() && c.options.indexAxis !== "y") return Math.max(win[0], Math.min(win[1], Math.round(c.scales.x.getValueForPixel(px)))); let b = 0, bd = 1e9; c.getDatasetMeta(0).data.forEach((e, i) => { const d = Math.abs(e.x - px); if (d < bd) { bd = d; b = i; } }); return b; };
    const pick = e => { if (!big) return; if (big.options.indexAxis === "y") { const r = box.querySelector("canvas").getBoundingClientRect(); return point(Math.max(0, Math.min(len() - 1, Math.round(big.scales.y.getValueForPixel(e.clientY - r.top))))); } point(idx(e.clientX)); };
    box.addEventListener("pointerdown", e => { P.set(e.pointerId, e.clientX); box.setPointerCapture?.(e.pointerId); if (P.size === 2 && big && canZoom()) { const [a, b] = [...P.values()]; g = { d: Math.max(20, Math.abs(a - b)), c: idx((a + b) / 2), w: [...win], m: (a + b) / 2 }; } else if (P.size === 1) pick(e); });
    box.addEventListener("pointermove", e => {
      if (!P.has(e.pointerId)) { if (e.pointerType === "mouse") pick(e); return; } P.set(e.pointerId, e.clientX);
      if (P.size === 2 && g) { const [a, b] = [...P.values()], k = g.d / Math.max(20, Math.abs(a - b)), s = (g.w[1] - g.w[0]) * k, ar = big.chartArea, m = (a + b) / 2 - box.getBoundingClientRect().left, f = Math.max(0, Math.min(1, (m - ar.left) / (ar.right - ar.left))); zoom([g.c - f * s, g.c + (1 - f) * s]); } else if (P.size === 1 && !g) pick(e);
    });
    const up = e => { P.delete(e.pointerId); if (!P.size) g = null; }; box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    box.addEventListener("wheel", e => { if (!big || !canZoom()) return; e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const s = win[1] - win[0], d = Math.sign(e.deltaX) * Math.max(1, Math.round(s / 20)); zoom([win[0] + d, win[1] + d]); } else scale(idx(e.clientX), e.deltaY > 0 ? 1.2 : 1 / 1.2); }, { passive: false });
  }

  document.addEventListener("click", e => { const b = e.target.closest?.("[data-ch]"); if (!b || dlg?.contains(b) || (!b.matches("[data-ch-in]") && e.target.closest("a,input,select"))) return; if (REG[b.dataset.ch]) open(b.dataset.ch, b); });
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('[data-ch][role="button"]')) { e.preventDefault(); open(e.target.dataset.ch, e.target); } });
  let nw = narrow(); addEventListener("resize", () => { if (nw === narrow()) return; nw = narrow(); for (const id in REG) if (REG[id].chart || REG[id].late) draw(id, REG[id].fn, REG[id].opt); });

  const st = document.createElement("style"); st.textContent = `
[data-ch]{cursor:zoom-in}.ch-box{position:relative}
.ch-more{align-self:flex-end;display:block;margin:0 0 0 auto;border:0;background:none;color:var(--accent);font:600 13px/1.2 var(--f-body);padding:8px 0;min-height:34px;cursor:pointer}
.ch-more:hover{text-decoration:underline}.ch-more:focus-visible,.chd button:focus-visible,[data-ch]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ch-none{position:absolute;inset:0;display:grid;place-items:center;margin:0;text-align:center;color:var(--muted);font-size:14px}
@media (max-width:700px){.card>.chart.ch-box{width:calc(100% + 20px);margin-inline:-10px}}
.chd{border:0;padding:0;margin:0;width:100%;max-width:none;height:100vh;height:100dvh;max-height:none;background:var(--panel);color:var(--ink);font-family:var(--f-body);overflow:hidden}
.chd[open]{display:flex;flex-direction:column;gap:8px;box-sizing:border-box;padding:max(12px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}
.chd::backdrop{background:rgb(0 0 0/.5)}
.chd-h{display:flex;align-items:center;gap:12px}.chd-h h2{flex:1;margin:0;font-size:18px;line-height:1.25;min-width:0}
.chd-x,.chd-z button{flex:none;min-width:44px;height:44px;border:1px solid var(--line);border-radius:12px;background:none;color:var(--ink);font:600 17px/1 var(--f-body);cursor:pointer;padding:0 10px}
.chd-z button:disabled{opacity:.35;cursor:default}.chd-z [data-z="all"]{font-size:14px}
.chd-p:empty{display:none}.chd-p .per{display:flex;flex-wrap:nowrap;overflow-x:auto;max-width:100%;scrollbar-width:none}.chd-p .per button{min-height:38px;flex:none;font-size:13px;padding:6px 11px}
.chd-r{min-height:66px;font-size:13px}.chd-d{display:block;font-size:15px;margin-bottom:4px}.chd-r>div{display:flex;flex-wrap:wrap;gap:2px 14px;align-items:center}
.chd-r button{display:inline-flex;align-items:center;gap:6px;min-height:32px;border:0;background:none;color:var(--ink);font:inherit;padding:0;cursor:pointer;text-align:left}
.chd-r button b{font-variant-numeric:tabular-nums;font-size:15px}.chd-r button[aria-pressed="false"]{opacity:.45;text-decoration:line-through}.chd-r i{flex:none;width:11px;height:11px;border-radius:3px}
.chd-c{position:relative;flex:1;min-height:120px;touch-action:none;cursor:crosshair}.chd-c.off canvas{visibility:hidden}.chd-c canvas{outline:0}
.chd-z{display:flex;gap:6px;align-items:center}.chd-z input{flex:1;min-width:0;height:36px;accent-color:var(--accent)}
@media (max-height:480px){.chd[open]{gap:4px;padding-block:6px}.chd-h h2{font-size:15px}.chd-r{min-height:0}.chd-d{display:inline;margin-right:14px}.chd-r>div{display:inline-flex}.chd-x,.chd-z button{height:34px}.chd-r button{min-height:24px}}
@media (min-width:900px){.chd{margin:auto;width:min(1280px,94vw);height:min(820px,90vh);border-radius:18px}.chd[open]{padding:20px 24px}}`;
  document.head.append(st);
  return { draw, def, open, REG };
})();
