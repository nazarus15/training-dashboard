"use strict";
// Новий дизайн, сторінка «Огляд» (у класичному файл нічого не робить):
//  • вкладки: Сьогодні / Навантаження / Відновлення / Вело / БЖЖ / Журнал — ті самі розділи, але по одному;
//  • «Сьогодні»: добовий циферблат (сон, нічна HRV, тренування за добу, відбій) з готовністю, план дня, показники
//    з трендом за 28 днів і тиждень (виконане + план).
// Дані вже розібрані в app.js (window.OV); план — той самий, що в Планері й Календарі.
window.V2 = (() => {
  if (window.DESIGN?.design !== 2) return null;
  const $ = id => document.getElementById(id), esc = WK.esc;
  const fx = (v, n = 0) => v == null || isNaN(v) ? "—" : (+v).toFixed(n).replace(".", ",").replace("-", "−");
  const sg = (v, n = 0) => (v > 0 ? "+" : "") + fx(v, n);
  const SC = { bike: "--z2", bjj: "--accent-3", str: "--accent-2", strength: "--accent-2", run: PROF.on("run") ? "--z4" : "--z3", swim: "--z6", other: "--grey", rest: "--z3" };
  const NAME = { bike: "Велосипед", bjj: PROF.ALL.bjj.name, str: "Сила", strength: "Сила", run: "Біг", swim: "Плавання", other: "Інше", rest: "Похід" };
  const KEY = { strength: "str", run: PROF.on("run") ? "run" : "other", swim: PROF.on("swim") ? "swim" : "rest" };

  // спільний вигляд графіків Chart.js
  if (window.Chart) {
    const D = Chart.defaults;
    D.elements.bar.borderRadius = 4; D.elements.line.borderCapStyle = "round"; D.elements.line.borderJoinStyle = "round";
    Object.assign(D.plugins.tooltip, { backgroundColor: "#17121d", cornerRadius: 12, padding: 12, boxPadding: 5, usePointStyle: true, titleFont: { weight: "600" } });
    D.locale = "uk-UA";
    D.animation = matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 350 };
  }

  // ---------- вкладки ----------
  const TABS = [["today", "Сьогодні", ["s:що-видно-з-даних"]], ["load", "Навантаження", ["s:навантаження-і-форма"]], ["rec", "Відновлення", ["s:відновлення"]],
    ["bike", "Вело", ["s:велосипед-потужність-і-пульс"]], ["run", PROF.on("run") ? "Біг" : "Плавання", ["s:біг-і-плавання"]], ["bjj", PROF.ALL.bjj.name, ["s:журнал-бжж"]], ["log", "Журнал", ["s:журнал-активностей"]]];
  let cur = "today"; try { cur = sessionStorage.getItem("td_v2tab") || "today"; } catch { }
  const secOf = k => document.querySelector(`section[data-blk="${k}"]`);
  function show(id, scroll) {
    // розділ, схований у Налаштуваннях, вкладки не має
    const avail = TABS.filter(([k, , s]) => k === "today" || s.some(x => secOf(x) && !secOf(x).hidden)).map(t => t[0]);
    if (!avail.includes(id)) id = "today";
    cur = id; try { sessionStorage.setItem("td_v2tab", id); } catch { }
    TABS.forEach(([k, , s]) => s.forEach(x => secOf(x)?.classList.toggle("v2off", k !== id)));
    $("v2home")?.classList.toggle("v2off", id !== "today");
    $("perGlobal")?.classList.toggle("v2off", !["load", "rec", "bike"].includes(id));
    document.querySelector(".wrap > footer")?.classList.toggle("v2off", id !== "today");
    const bar = $("v2tabs");
    bar.querySelectorAll("button").forEach(b => { b.hidden = !avail.includes(b.dataset.tab); b.setAttribute("aria-selected", String(b.dataset.tab === id)); b.tabIndex = b.dataset.tab === id ? 0 : -1; });
    const on = bar.querySelector('[aria-selected="true"]'); if (on) bar.scrollTo({ left: on.offsetLeft - bar.clientWidth / 2 + on.offsetWidth / 2, behavior: "smooth" });
    if (scroll) { const y = bar.offsetTop; if (scrollY > y) scrollTo({ top: y }); }
    requestAnimationFrame(() => { dispatchEvent(new Event("resize")); dispatchEvent(new CustomEvent("v2:tab", { detail: id })); });
  }
  function mount() {
    const top = document.querySelector("header.top"), bar = document.createElement("div");
    bar.id = "v2tabs"; bar.className = "v2tabs"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Розділи огляду");
    bar.innerHTML = TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}">${n}</button>`).join("");
    bar.onclick = e => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab, true); };
    bar.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const l = [...bar.querySelectorAll("button:not([hidden])")], n = l[(l.findIndex(b => b.dataset.tab === cur) + d + l.length) % l.length]; show(n.dataset.tab, true); n.focus(); };
    const home = document.createElement("div"); home.id = "v2home"; home.innerHTML = `<div class="v2skel" aria-hidden="true"></div>`;
    top.after(bar, home); home.before($("hwBanner"));
    const d = new Date(), h1 = top.querySelector("h1"), t = d.toLocaleDateString("uk-UA", { weekday: "long", day: "numeric", month: "long" });
    h1.textContent = t[0].toUpperCase() + t.slice(1);
    top.querySelector(".eyebrow").firstChild.textContent = "";
    show(cur);
    // посилання всередині сторінки (#hwCard тощо) відкривають потрібну вкладку
    document.addEventListener("click", e => {
      const a = e.target.closest?.('a[href^="#"]'); if (!a) return;
      const el = $(a.getAttribute("href").slice(1)), sec = el?.closest("section[data-blk]"), tab = sec && TABS.find(x => x[2].includes(sec.dataset.blk));
      if (tab) { e.preventDefault(); show(tab[0]); el.scrollIntoView({ block: "center" }); }
    });
    // налаштування з GitHub могли приховати розділ уже після старту
    const mo = new MutationObserver(() => show(cur));
    TABS.forEach(t => t[2].forEach(k => secOf(k) && mo.observe(secOf(k), { attributes: true, attributeFilter: ["hidden"] })));
  }

  // ---------- добовий циферблат ----------
  const mins = s => { const [h, m] = s.split(":"); return +h * 60 + +m; };
  const pt = (m, r) => { const a = m / 1440 * 2 * Math.PI - Math.PI / 2; return [170 + r * Math.cos(a), 170 + r * Math.sin(a)].map(x => x.toFixed(1)).join(" "); };
  const arc = (a, b, r) => { const len = ((b - a) % 1440 + 1440) % 1440; return `M${pt(a, r)}A${r} ${r} 0 ${len > 720 ? 1 : 0} 1 ${pt(b, r)}`; };
  const ON = { bike: "#7fe6f2", bjj: "#ffffff", str: "#ffb394", run: "#ffe08a", swim: "#ffb3b3", other: "#d9caff", rest: "#a8ecc4" };   // види спорту на фіолетовому тлі
  function dial(O, plan) {
    const G = O.G, now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), t = WK.today(), y = WK.addDays(t, -1);
    let s = `<circle cx="170" cy="170" r="128" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="16"/>`;
    for (let h = 0; h < 24; h++) s += `<path d="M${pt(h * 60, 141)}L${pt(h * 60, h % 6 ? 144 : 148)}" stroke="#fff" stroke-opacity="${h % 6 ? .35 : .8}" stroke-width="1.5"/>`;
    s += [0, 6, 12, 18].map(h => { const [x, yy] = pt(h * 60, 159).split(" "); return `<text x="${x}" y="${+yy + 4}">${h}</text>`; }).join("");
    const leg = [], key = [], W = G.sleepWindow;
    // нічні дані показуємо, лише якщо вони за цю ніч (або за попередню — з датою)
    if (W?.[0] && W?.[1]) {
      s += `<path d="${arc(mins(W[0]), mins(W[1]), 128)}" fill="none" stroke="#d9caff" stroke-width="16" stroke-linecap="round"><title>Сон ${W.join("–")}</title></path>`;
      leg.push(`сон ${W.join("–")}`); key.push(["#d9caff", `Сон ${W.join("–")}`]);
      const hn = (G.hrvNight || []).filter(x => x[0] && x[1]);
      if (hn.length > 6) {
        const v = hn.map(x => x[1]), lo = Math.min(...v), hi = Math.max(...v), sm = hn.map((x, i) => [mins(x[0]), v.slice(Math.max(0, i - 1), i + 2).reduce((a, b) => a + b, 0) / v.slice(Math.max(0, i - 1), i + 2).length]);
        const line = sm.map(([m, x], i) => (i ? "L" : "M") + pt(m, 88 + (x - lo) / (hi - lo || 1) * 26)).join("");
        s += `<path d="${arc(sm[0][0], sm.at(-1)[0], 88)}" fill="none" stroke="#fff" stroke-opacity=".25"/><path d="${line}" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"><title>HRV уночі: ${lo}–${hi} мс</title></path>`;
        leg.push(`HRV за ніч ${lo}–${hi} мс`);
      }
    }
    const b0 = G.sleepNight?.bedStartMin, b1 = G.sleepNight?.bedEndMin;
    if (b0 != null && b1 != null) { s += `<path d="${arc(b0, b1, 116)}" fill="none" stroke="#ffd98a" stroke-width="3" stroke-linecap="round"><title>Рекомендований відбій</title></path>`; }
    const seen = new Set();
    for (const a of O.acts) {
      const m = mins(a.date.slice(11, 16));
      if (!(a.day === t || (a.day === y && m > nowM))) continue;
      if (!seen.has(a.sport)) { seen.add(a.sport); key.push([ON[a.sport], `${NAME[a.sport]} ${a.day === t ? "" : "вчора "}${a.date.slice(11, 16)}`]); }
      s += `<path d="${arc(m, m + Math.max(20, (a.moving || 0) / 60), 128)}" fill="none" stroke="${ON[a.sport]}" stroke-width="16"><title>${NAME[a.sport]} ${a.date.slice(11, 16)}</title></path>`;
    }
    for (const it of plan.filter(x => x.time && !x.done)) { const m = mins(it.time); s += `<path d="${arc(m, m + (it.mins || 60), 128)}" fill="none" stroke="${ON[it.k]}" stroke-width="16" stroke-opacity=".3"/><path d="${arc(m, m + (it.mins || 60), 128)}" fill="none" stroke="${ON[it.k]}" stroke-width="2.5" stroke-dasharray="4 4"><title>План: ${NAME[it.k]} ${it.time}</title></path>`; }
    s += `<path d="M${pt(nowM, 113)}L${pt(nowM, 143)}" stroke="#17121d" stroke-width="7" stroke-linecap="round"/><path d="M${pt(nowM, 113)}L${pt(nowM, 143)}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
    if (b0 != null && b1 != null) key.push(["#ffd98a", `Відбій ${hm(b0)}–${hm(b1)}`]);
    const R = full(O.R);
    s += R ? ((D, k) => `<g fill="#fff" transform="translate(${170 - D.w * k / 2} ${170 - 3.5 * k}) scale(${k})">${D.s}</g><text x="170" y="222">зі 100</text>`)(dotG(R.score), R.score > 99 ? 7 : 9.5) : `<text class="lv" x="170" y="175">мало даних</text>`;
    return { svg: `<svg class="dial" viewBox="0 0 340 340" role="img" aria-label="Доба: ${leg.join(", ") || "немає нічних даних"}${R ? `; готовність ${R.score} зі 100` : ""}">${s}</svg>`, leg, key, bed: b0 != null ? [b0, b1] : null };
  }

  const hm = m => { const v = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`; };
  // без нічних даних лишаються тільки навантаження й форма, і вони дали б 100: таку оцінку не показуємо
  function full(R) { return R && R.comps.reduce((s, c) => s + c[2], 0) >= .5 - 1e-9 ? R : null; }
  // цифри з крапок 5×7, як на електронному табло
  const DOT = { 0: "01110100011000110001100011000101110", 1: "00100011000010000100001000010001110", 2: "01110100010000100010001000100011111", 3: "11111000100010000010000011000101110", 4: "00010001100101010010111110001000010", 5: "11111100001111000001000011000101110", 6: "00110010001000011110100011000101110", 7: "11111000010001000100010000100001000", 8: "01110100011000101110100011000101110", 9: "01110100011000101111000010001001100", "+": "00000001000010011111001000010000000", "−": "00000000000000011111000000000000000", ":": "0000100100", ",": "0000000100", "—": "00000000000000011111000000000000000" };
  function dotG(str) { let x = 0, s = ""; for (const c of String(str)) { const g = DOT[c]; if (!g) continue; if (c === ":" || c === ",") { (c === ":" ? [2, 4] : [6]).forEach(r => { s += `<circle cx="${x + .5}" cy="${r + .5}" r=".42"/>`; }); x += 2; continue; } for (let i = 0; i < 35; i++) if (g[i] === "1") s += `<circle cx="${x + i % 5 + .5}" cy="${Math.floor(i / 5) + .5}" r=".42"/>`; x += 6; } return { s, w: Math.max(1, x - 1) }; }
  const dots = (str, h = 44) => { const g = dotG(str); return `<svg class="dots" viewBox="0 0 ${g.w} 7" style="height:${h}px;aspect-ratio:${g.w}/7" role="img" aria-label="${str}"><g fill="currentColor">${g.s}</g></svg>`; };

  // дані ще не за сьогодні (вранці до оновлення або якщо воно не вдалося): готовність підписуємо датою
  const old = O => O.today.date && O.today.date < WK.today() ? O.today.date : null, dm = d => `${+d.slice(8)}.${d.slice(5, 7)}`;
  const lowc = s => s.toLowerCase().replace("hrv", "HRV").replace("(tsb)", "(TSB)");
  function lead(O, today, d) {
    const R = full(O.R), miss = R ? [["сну", "Сон минулої ночі"], ["HRV", "HRV минулої ночі"], ["пульсу спокою", "Пульс спокою"]].filter(([, n]) => !R.comps.some(c => c[0] === n)).map(x => x[0]) : [];
    const [big, it] = !R ? ["Мало нічних даних.", "Готовність поки не рахую."] : [R.score >= 85 ? "Тіло готове." : R.score >= 70 ? "План без змін." : R.score >= 50 ? "Сьогодні легше." : "Час відновитися.", `Готовність ${R.score} зі 100.`];
    const go = today.find(x => !x.done), str = go?.k === "str" && !(R && R.score < 70);   // за низької готовності не підганяємо
    const btn = `<div class="lead-a"><a class="cta" href="${go ? str ? "strength.html" : "calendar.html" : "planner.html"}">${go ? str ? "Почати силове" : "План на сьогодні" : "Запланувати тренування"}<span aria-hidden="true">→</span></a></div>`;
    const od = old(O); if (od) return `<div class="lead"><h2>Нових даних ще немає.<em>${R ? `Готовність за ${dm(od)} — ${R.score}.` : `Останні — за ${dm(od)}.`}</em></h2><p>Дані оновлюються о 10:00 і 23:00. Поки орієнтуйся на самопочуття.</p>${btn}</div>`;
    const low = R && [...R.comps].sort((a, b) => a[1] - b[1])[0];
    const why = [R && (R.score >= 85 ? "Можна робити ключове тренування." : R.score >= 70 ? "Звичайний робочий день." : R.score >= 50 ? "Краще Z2 або техніка." : "Відпочинок чи дуже легкий рух."), R?.dual && "HRV нижче норми, а пульс спокою вищий, тому оцінку обмежено.", R?.spike && "Навантаження за тиждень різко вище звичного, тому оцінку обмежено.", low && low[1] < 85 && `Найбільше стримує ${lowc(low[0])}: ${low[1]} зі 100.`, miss.length && `Оцінка неповна: немає ${miss.join(" і ")}.`].filter(Boolean).join(" ");
    return `<div class="lead"><h2>${big}<em>${it}</em></h2>${why ? `<p>${why}</p>` : ""}${btn}</div>`;
  }
  function ready(O, d) {
    const R = full(O.R);
    return `<div class="g g-belt rd"><div class="g-h"><span>Готовність і доба</span>${old(O) ? `<span class="chip">за ${dm(old(O))}</span>` : R ? `<span class="chip">${R.level[0]}</span>` : ""}</div>${d.svg}<div class="dl">${d.key.map(([c, n]) => `<span><i style="--sc:${c}"></i>${n}</span>`).join("")}</div>${R ? `<details><summary>З чого складається готовність</summary><div class="cmp">${R.comps.map(([n, v, w]) => `<span title="вага ${Math.round(w * 100)}%">${n}</span><s><i style="width:${v}%"></i></s><b>${v}</b>`).join("")}</div></details>` : ""}</div>`;
  }
  function rhythm(O, today, d, items) {
    const now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), W = O.G.sleepWindow, tm = WK.addDays(WK.today(), 1), L = [];
    if (W?.[1] && !old(O)) L.push([mins(W[1]), W[1], "Підйом", "", "var(--grey)", 1]);
    today.forEach(x => L.push([x.time ? mins(x.time) : x.done ? nm - 1 : 1439, x.time || "", esc(x.title || NAME[x.k]), x.mins ? WK.fmtMin(x.mins) : "", ON2(x.k), x.done, x.k]));
    L.sort((a, b) => a[0] - b[0]);
    const row = ([, t, n, s, c, done, k]) => `<${k ? `a href="${k === "str" ? "strength.html" : "calendar.html"}"` : "div"} class="ry"><time>${t || (done ? "" : "план")}</time><i class="${done ? "" : "o"}" style="--sc:${c}"></i><span>${n}</span><small>${s}${done && k ? " ✓" : ""}</small></${k ? "a" : "div"}>`;
    const past = L.filter(x => x[5]), next = L.filter(x => !x[5]), tom = items.filter(x => x.date === tm);
    return `<div class="card ryt"><h3>Ритм дня</h3><div>${past.map(row).join("")}<div class="now"><span>Зараз · ${hm(nm)}</span></div>${next.map(row).join("") || (today.length ? "" : `<div class="ry"><time></time><i class="o" style="--sc:var(--grey)"></i><span>Нічого не заплановано</span><small></small></div>`)}${d.bed ? `<div class="ry"><time>${hm(d.bed[0])}</time><i class="o" style="--sc:var(--warn)"></i><span>Відбій</span><small>до ${hm(d.bed[1])}</small></div>` : ""}</div>${tom.length ? `<p class="tom">Завтра: ${tom.map(x => esc(x.title || NAME[KEY[x.sport] || x.sport])).join(", ")}</p>` : ""}</div>`;
  }
  const ON2 = k => `var(${SC[k] || "--grey"})`;

  let span = 28;
  function loadCard(O) {
    const L = O.wr.slice(-span), n = L.length; if (n < 5) return "";
    const ld = L.map(r => O.loadByDay[r.date] || 0), ts = L.map(r => r.tsb), W = 340, H = 118, mx = Math.max(60, ...ld), v = ts.filter(x => x != null), lo = Math.min(-15, ...v), hi = Math.max(10, ...v), st = W / n, Y = x => 12 + (hi - x) / (hi - lo) * (H - 26);
    const p = L.map((r, i) => r.tsb == null ? null : [i * st + st / 2, Y(r.tsb)]).filter(Boolean), t = O.today.tsb, sum = ld.reduce((a, b) => a + b, 0), pr = O.wr.slice(-2 * span, -span).reduce((a, r) => a + (O.loadByDay[r.date] || 0), 0);
    const say = t == null ? "" : t > 5 ? "свіжий" : t >= -10 ? "нейтральна" : t >= -30 ? "робоча втома" : "ризик перевтоми";
    window.CH?.def("v2load", () => { const q = O.wr.slice(-90), c = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return { dates: q.map(r => r.date), data: { labels: q.map(r => dm(r.date)), datasets: [{ type: "bar", label: "Навантаження", data: q.map(r => Math.round(O.loadByDay[r.date] || 0) || null), backgroundColor: c("--z2"), yAxisID: "l", order: 2 }, { type: "line", label: "Форма", data: q.map(r => r.tsb), borderColor: c("--accent-2"), borderWidth: 2.5, pointRadius: 0, tension: .25, order: 1 }] }, options: { scales: { x: { grid: { display: false } }, y: { title: { display: true, text: "форма" } }, l: { position: "right", min: 0, grid: { display: false }, title: { display: true, text: "навантаження" } } } } }; }, { title: "Навантаження і форма, 90 днів" });
    return `<div class="g g-indigo"><div class="g-h"><button type="button" class="lnk" data-goto="load">Навантаження і форма</button><span class="seg">${[[7, "Тиждень"], [28, "Місяць"]].map(([k, l]) => `<button type="button" data-span="${k}" aria-pressed="${k === span}">${l}</button>`).join("")}</span></div>
      <svg viewBox="0 0 ${W} ${H + 16}" class="ldsvg" role="img" aria-label="Навантаження по днях і форма за ${n} днів">${ld.map((x, i) => x ? `<rect x="${(i * st + st * .18).toFixed(1)}" y="${(H - x / mx * 66).toFixed(1)}" width="${(st * .64).toFixed(1)}" height="${(x / mx * 66).toFixed(1)}" rx="${Math.min(4, st * .3).toFixed(1)}" fill="#fff" opacity="${i === n - 1 ? .75 : .26}"/>` : "").join("")}<path d="M0 ${Y(0)}H${W}" stroke="#fff" stroke-opacity=".3" stroke-dasharray="3 5"/><path d="${p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("")}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${p.length ? `<circle cx="${p.at(-1)[0]}" cy="${p.at(-1)[1]}" r="4.5" fill="#fff"/>` : ""}<path class="ldx" stroke="#fff" stroke-opacity=".7"/><text x="0" y="${H + 14}">${+L[0].date.slice(8)}.${L[0].date.slice(5, 7)}</text><text x="${W}" y="${H + 14}" text-anchor="end">${old(O) ? dm(old(O)) : "сьогодні"}</text></svg>
      <p class="ldp" aria-live="polite">Форма <b>${t == null ? "—" : sg(t, 1)}</b>, ${say}. Навантаження <b>${fx(sum)}</b> за ${n} днів${pr ? `, перед тим ${fx(pr)}` : ""}.</p><button type="button" class="ch-more" data-ch="v2load" style="color:#fff">На весь екран</button></div>`;
  }
  function body(O, hid) {
    const { G, HV, wr, today: T } = O, out = [], sl = wr.at(-1)?.sleepSecs ? wr.at(-1) : [...wr].reverse().find(r => r.sleepSecs), has = k => !hid.includes("t:" + k) && !hid.includes("strip");
    const fresh = d => !G.derived || d >= WK.addDays(WK.today(), -14); // давні дані з файлів не видаємо за сьогоднішній стан
    if (has("sleep") && sl && fresh(sl.date)) {
      const c = G.sleepCols || [], w = (G.sleepWeek || []).find(r => r[0] === sl.date), g = k => w?.[c.indexOf(k)], need = (g("needMin") || G.sleepNight?.needActual || 480) * 60, p = Math.min(1, sl.sleepSecs / need), m = Math.round(sl.sleepSecs / 60), P = 2 * Math.PI * 62;
      const ph = [["Глибокий", g("deep"), 1], ["REM", g("rem"), .66], ["Легкий", g("light"), .34]].filter(x => x[1]), q = ph.reduce((a, x) => a + x[1], 0), D = dotG(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`), k = 4.6;
      out.push(`<button type="button" class="g g-amber" data-goto="rec"><span class="g-h"><span>Сон</span>${sl.sleepScore ? `<span class="chip">оцінка ${sl.sleepScore}</span>` : ""}</span><svg class="ring" viewBox="0 0 170 150" role="img" aria-label="Сон ${WK.fmtMin(m)}, ${Math.round(p * 100)}% потреби"><circle cx="85" cy="75" r="62" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="9"/><circle cx="85" cy="75" r="62" fill="none" stroke="#ffe3bd" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(P * p).toFixed(1)} ${P.toFixed(1)}" transform="rotate(-90 85 75)"/><g fill="#fff" transform="translate(${85 - D.w * k / 2} 53) scale(${k})">${D.s}</g><text x="85" y="106" text-anchor="middle">${Math.round(p * 100)}% потреби</text></svg>${ph.length ? `<span class="ph">${ph.map(x => `<i style="flex:${x[1]};opacity:${x[2]}"></i>`).join("")}</span><span class="g3">${ph.map(x => `<span>${x[0]}<b>${WK.fmtMin(x[1] / 60)}</b></span>`).join("")}</span>` : `<span class="nt">${sl.date === WK.today() ? "Фаз сну браслет ще не передав." : `Ніч на ${+sl.date.slice(8)}.${sl.date.slice(5, 7)}.`}</span>`}</button>`);
    }
    const hv = HV?.v ?? [...wr].reverse().find(r => r.hrv)?.hrv;
    if (has("hrv") && hv && fresh([...wr].reverse().find(r => r.hrv)?.date || WK.today())) {
      const N = (G.hrvNight || []).filter(x => x[0] && x[1]), night = N.length > 6, v = night ? N.map((x, i) => { const a = N.slice(Math.max(0, i - 2), i + 3).map(y => y[1]); return a.reduce((p, q) => p + q, 0) / a.length; }) : wr.slice(-28).map(r => r.hrv).filter(Boolean);
      const lo = Math.min(...v, HV?.lo ?? 1e9) - 2, hi = Math.max(...v, HV?.hi ?? 0) + 2, X = i => i / (v.length - 1) * 340, Y = x => 112 - (x - lo) / (hi - lo) * 104, st = HV ? HV.z >= -1 ? "у нормі" : HV.z >= -2 ? "нижче норми" : "помітно нижче" : "мало даних", ln = v.length < 2 ? "M0 114" : v.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(x).toFixed(1)).join("");
      out.push(`<button type="button" class="g g-crimson" data-goto="rec"><span class="g-h"><span>HRV уночі</span><span class="chip">${st}</span></span><span class="big">${dots(fx(hv), 42)}<small>мс</small></span><svg viewBox="0 0 340 130" role="img" aria-label="${night ? "HRV протягом ночі" : "HRV за 28 днів"}">${HV ? `<rect x="0" width="340" y="${Y(HV.hi)}" height="${Math.max(2, Y(HV.lo) - Y(HV.hi))}" fill="#fff" opacity=".13"/>` : ""}<path d="${ln}L340 114L0 114Z" fill="#fff" opacity=".08"/><path d="${ln}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><text x="0" y="128">${night ? N[0][0] : "28 днів"}</text><text x="340" y="128" text-anchor="end">${night ? N.at(-1)[0] : old(O) ? dm(old(O)) : "сьогодні"}</text></svg><span class="nt">${HV ? `Світла смуга — твоя норма, ${HV.lo}–${HV.hi} мс` : "Для норми треба більше ночей"}</span></button>`);
    }
    const dc = G.dailyCols || [], dl = (G.daily || []).slice(-14), a = dc.indexOf("bbCharged"), b = dc.indexOf("bbDrained");
    if (has("bb") && dl.length > 3 && a >= 0 && b >= 0 && G.today) {
      const V = dl.map(r => [r[0], r[a] || 0, Math.abs(r[b] || 0)]), mx = Math.max(40, ...V.flatMap(r => [r[1], r[2]])), st = 340 / V.length, l = V.at(-1), K = 52;
      out.push(`<button type="button" class="g g-teal" data-goto="rec"><span class="g-h"><span>Body Battery</span>${G.today.bbNow != null ? `<span class="chip">зараз ${G.today.bbNow}</span>` : ""}</span><span class="two"><span>${dots("+" + l[1], 34)}<small>заряд</small></span><span>${dots("−" + l[2], 34)}<small>витрата</small></span></span><svg viewBox="0 0 340 130" role="img" aria-label="Заряд і витрата Body Battery за ${V.length} днів">${V.map((r, i) => { const o = i === V.length - 1 ? 1 : .62, x = (i * st + st * .14).toFixed(1), w = (st * .72).toFixed(1), h1 = r[1] / mx * K, h2 = r[2] / mx * K; return `<rect x="${x}" y="${(56 - h1).toFixed(1)}" width="${w}" height="${h1.toFixed(1)}" rx="4" fill="#ffe3bd" opacity="${o}"/><rect x="${x}" y="59" width="${w}" height="${h2.toFixed(1)}" rx="4" fill="#ff8fa0" opacity="${o}"/>`; }).join("")}<text x="0" y="128">${+V[0][0].slice(8)}.${V[0][0].slice(5, 7)}</text><text x="340" y="128" text-anchor="end">${l[0] === WK.today() ? "сьогодні" : +l[0].slice(8) + "." + l[0].slice(5, 7)}</text></svg></button>`);
    }
    return out.length ? `<div class="gs n${out.length}">${out.join("")}</div>` : "";
  }

  // ---------- показники з трендом ----------
  function spark(vals, band, col) {
    const v = vals.filter(x => x != null); if (v.length < 4) return "";
    let lo = Math.min(...v, ...(band || [])), hi = Math.max(...v, ...(band || [])); if (hi === lo) { hi++; lo--; }
    const X = i => i / (vals.length - 1) * 200, Y = x => 33 - (x - lo) / (hi - lo) * 30;
    let d = "", pen = false; vals.forEach((x, i) => { if (x == null) return; d += (pen ? "L" : "M") + X(i).toFixed(1) + " " + Y(x).toFixed(1); pen = true; });
    const li = vals.findLastIndex(x => x != null);
    return `<svg viewBox="0 0 200 36" preserveAspectRatio="none" aria-hidden="true">${band ? `<rect x="0" width="200" y="${Y(band[1])}" height="${Math.max(1, Y(band[0]) - Y(band[1]))}" fill="var(--good)" opacity=".16"/>` : ""}<path d="${d}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><path d="M${X(li)} ${Y(vals[li])}h.01" stroke="var(--ink)" stroke-width="7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  // стрес по днях — кульки: вище й тепліше, коли важче
  const bub = v => { const q = v.map((x, i) => [i, x]).filter(x => x[1] > 0); if (q.length < 4) return ""; const lo = Math.min(...q.map(x => x[1])), hi = Math.max(...q.map(x => x[1])); return `<svg viewBox="0 0 200 36" aria-hidden="true">${q.map(([i, x]) => { const p = (x - lo) / (hi - lo || 1); return `<circle cx="${8 + i / (v.length - 1) * 184}" cy="${(29 - p * 22).toFixed(1)}" r="6.5" fill="${x > 50 ? "var(--bad)" : x > 35 ? "var(--warn)" : "var(--accent)"}" opacity="${i === v.length - 1 ? 1 : .5}"/>`; }).join("")}</svg>`; };
  const hidden = () => { try { return JSON.parse(localStorage.getItem("td_settings_cache"))?.overview?.hidden || []; } catch { return []; } };
  function tiles(O, hid) {
    const { wr, today: T, G, P } = O, L = wr.slice(-28), col = k => L.map(r => r[k]), ftp = P.zones?.ftp, wt = P.weight || T.weight;
    const last = k => [...wr].reverse().find(r => r[k] != null)?.[k];
    const base = k => { const v = wr.slice(-61, -1).map(r => r[k]).filter(x => x != null); if (v.length < 15) return null; const m = v.reduce((a, b) => a + b) / v.length, s = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); return [m - s, m + s]; };
    const rb = base("rhr"), rhr = last("rhr"), t = T.tsb, stv = (G.daily || []).slice(-14).map(r => r[(G.dailyCols || []).indexOf("stress")]), stl = stv.findLast(x => x > 0);
    const list = [
      ["rhr", "Пульс спокою", rhr, 0, "уд/хв", rb ? (rhr > rb[1] + 2 ? ["bad", "помітно вище норми"] : rhr > rb[1] ? ["warn", "трохи вище норми"] : ["good", `норма ${fx(rb[0])}–${fx(rb[1])}`]) : ["grey", "мало даних"], spark(col("rhr"), rb, "var(--bad)"), "rec"],
      ["ctl", "Фітнес", T.ctl, 1, "CTL", ["grey", `${sg(T.ctl - (wr.at(-29)?.ctl ?? T.ctl), 1)} за 4 тижні`], spark(col("ctl"), null, "var(--accent)"), "load"],
      ["stress", "Стрес за день", stl, 0, "", [stl > 50 ? "bad" : stl > 35 ? "warn" : "good", stl > 50 ? "високий" : stl > 35 ? "помірний" : "низький"], bub(stv), "rec"],
      ["ftp", "FTP", ftp, 0, "Вт", ["grey", wt ? `${fx(ftp / wt, 2)} Вт/кг` : "—"], "", "bike"],
    ].filter(x => x[2] != null && !hid.includes("t:" + x[0]) && !hid.includes("strip"));
    // FTP без тренду: замість лінії — найкращі 20 хв за 42 дні відносно FTP
    const c20 = P.curve?.find(c => c[0] === 1200)?.[1];
    return list.length ? `<div class="vt">${list.map(([k, n, v, d, u, [c, s], g, tab]) => `<button type="button" data-goto="${tab}" title="Відкрити «${TABS.find(x => x[0] === tab)[1]}»"><span class="k">${n}</span><span class="v">${d == null ? v : fx(v, d)}<small>${u}</small></span><span class="s" style="--c:var(--${c})">${s}</span>${g || (k === "ftp" && c20 ? `<span class="k" style="margin-top:auto;padding-top:8px">20 хв за 42 дні: ${c20} Вт</span>` : "")}</button>`).join("")}</div>` : "";
  }

  // ---------- відмітка про тіло: лише localStorage цього пристрою, нікуди не надсилається ----------
  const PARTS = ["Шия", "Плече", "Лікоть", "Кисть, пальці", "Ребра", "Спина", "Стегно", "Коліно", "Щиколотка"];
  const bodyGet = () => { try { return JSON.parse(localStorage.getItem("td_body")) || {}; } catch { return {}; } };
  function bodyToggle(p) {
    const s = bodyGet(), t = WK.today(), cur = new Set(s[t] || []), min = WK.addDays(t, -120);
    if (p === "ok") { if (s[t] && !s[t].length) delete s[t]; else s[t] = []; } else { cur.has(p) ? cur.delete(p) : cur.add(p); if (cur.size) s[t] = [...cur]; else delete s[t]; }
    for (const d in s) if (d < min) delete s[d];
    try { localStorage.setItem("td_body", JSON.stringify(s)); } catch { }
  }
  function bodyCard() {
    const s = bodyGet(), t = WK.today(), now = s[t], from = WK.addDays(t, -13), n = {}; let days = 0;
    for (const d in s) if (d >= from && d <= t) { days++; s[d].forEach(p => n[p] = (n[p] || 0) + 1); }
    const top = Object.entries(n).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const say = top.length ? `За 14 днів: ${top.map(([p, k]) => `${p.toLowerCase()} — ${k} ${k < 5 ? "дні" : "днів"}`).join(", ")}.${top[0][1] >= 5 ? " Якщо не минає, покажи лікарю або фізіотерапевту." : ""}` : now ? now.length ? "Записано." : "Сьогодні все добре." : days ? "Сьогодні ще не відмічено." : "Познач, що турбує. За кілька днів тут буде видно, що повторюється.";
    return `<div class="card bdc"><div class="wkc-h"><h3>Як тіло сьогодні</h3><span class="muted">лише на цьому пристрої</span></div><div class="bdp"><button type="button" data-body="ok" aria-pressed="${!!now && !now.length}">Усе добре</button>${PARTS.map(p => `<button type="button" data-body="${p}" aria-pressed="${!!now?.includes(p)}">${p}</button>`).join("")}</div><p class="muted" aria-live="polite">${say}</p></div>`;
  }

  // ---------- тиждень: виконане + план ----------
  function week(O, items) {
    const t = WK.today(), m = WK.monday(t), D = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];
    let doneMin = 0, leftMin = 0, nDone = 0, nLeft = 0, bjj = 0;
    const cells = D.map((n, i) => {
      const d = WK.addDays(m, i), done = O.acts.filter(a => a.day === d), left = items.filter(x => x.date === d);
      const free = [...done]; let h = done.map(a => { doneMin += a.moving / 60; nDone++; if (a.sport === "bjj") bjj++; return `<div class="w" style="--sc:var(${SC[a.sport]})">${NAME[a.sport]}<small>${WK.fmtMin(a.moving / 60)}</small></div>`; }).join("");
      for (const it of left) { const k = KEY[it.sport] || it.sport, j = free.findIndex(a => a.sport === k); if (j >= 0) { free.splice(j, 1); continue; } const miss = d < t; if (!miss) { leftMin += it.mins || 60; nLeft++; } h += `<div class="w ${miss ? "m" : "p"}" style="--sc:var(${SC[k] || "--grey"})" title="${esc(it.title || "")}${miss ? " — пропущено" : ""}">${NAME[k] || "Тренування"}${it.mins ? `<small>${WK.fmtMin(it.mins)}</small>` : ""}</div>`; }
      return `<div class="${d === t ? "now" : ""}"><span class="dn"><span>${n}</span><span>${+d.slice(8)}</span></span>${h}</div>`;
    }).join("");
    const p = doneMin + leftMin ? doneMin / (doneMin + leftMin) : 0;
    const w = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 11 && n % 100 <= 14) ? b : c;
    return `<div class="card wkc"><div class="wkc-h"><h3>Тиждень</h3><span class="muted">${nDone} ${w(nDone, "тренування", "тренування", "тренувань")}, ${WK.fmtMin(doneMin) || "0 хв"}${nLeft ? ` · попереду ${nLeft}, ${WK.fmtMin(leftMin)}` : nDone ? " · план виконано" : ""}</span></div>
      <div class="belt" role="img" aria-label="Виконано ${Math.round(p * 100)}% тижня; БЖЖ цього тижня: ${bjj}" title="Полотно — частка виконаного часу тижня. Білі смужки — тренування БЖЖ цього тижня."><i style="width:calc((100% - 84px) * ${p.toFixed(3)})"></i><span>${"<i></i>".repeat(Math.min(5, bjj))}</span></div>
      <div class="wkd">${cells}</div></div>`;
  }

  function titles(O) {
    const T = O.today, last = k => [...O.wr].reverse().find(r => r[k] != null)?.[k], m = WK.monday(WK.today()), nb = O.acts.filter(a => a.sport === "bjj" && a.day >= m).length, f = O.P.zones?.ftp, wt = O.P.weight || T.weight, h = O.acts.reduce((s, a) => s + (a.moving || 0), 0) / 3600;
    const S = { load: T.ctl != null && `фітнес ${fx(T.ctl)}, форма ${sg(T.tsb, 1)}`, rec: [last("hrv") && `HRV ${last("hrv")} мс`, last("sleepSecs") && `сон ${WK.fmtMin(last("sleepSecs") / 60)}`].filter(Boolean).join(", "), bike: f && `FTP ${f} Вт${wt ? `, ${fx(f / wt, 2)} Вт на кілограм` : ""}`, bjj: `${nb} ${nb > 0 && nb < 5 ? "тренування" : "тренувань"} цього тижня`, log: `${O.acts.length} ${(n => n % 10 === 1 && n % 100 !== 11 ? "запис" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? "записи" : "записів")(O.acts.length)}, ${fx(h)} год` };
    TABS.forEach(([k, n, s]) => { const q = secOf(s[0])?.querySelector(".sec-head h2"); if (!q || k === "today") return; q.innerHTML = `${n}${S[k] ? ` <em>${S[k]}</em>` : ""}`; });
  }
  async function init() {
    const O = await new Promise(r => { const f = () => window.OV?.ready ? r(OV) : setTimeout(f, 60); f(); });
    const t = WK.today(), m = WK.monday(t);
    let P = null, E = null;
    const draw = () => {
      const items = WK.items(P || { workouts: [], recurring: [] }, E, m, WK.addDays(m, 6)), free = O.acts.filter(a => a.day === t);
      const today = items.filter(x => x.date === t).map(it => { const k = KEY[it.sport] || it.sport, j = free.findIndex(a => a.sport === k), a = j >= 0 ? free.splice(j, 1)[0] : null; return { k, title: it.title, mins: a ? a.moving / 60 : it.mins, time: a ? a.date.slice(11, 16) : it.time, done: !!a }; }).concat(free.map(a => ({ k: a.sport, title: WK.actName(a, NAME[a.sport]), mins: a.moving / 60, time: a.date.slice(11, 16), done: true })));
      const open = $("v2home").querySelector(".rd details")?.open;
      const d = dial(O, today), hid = hidden();
      $("v2home").innerHTML = `<div class="v2a"><div class="v2l">${lead(O, today, d)}${tiles(O, hid)}</div>${ready(O, d)}<div class="v2r">${loadCard(O)}${rhythm(O, today, d, items)}</div></div>` + body(O, hid) + week(O, items) + bodyCard();
      titles(O);
      if (open) $("v2home").querySelector(".rd details").open = true;
    };
    draw();
    $("v2home").addEventListener("click", e => { const s = e.target.closest("[data-span]"); if (s) { span = +s.dataset.span; draw(); $("v2home").querySelector(`[data-span="${span}"]`).focus(); return; } const q = e.target.closest("[data-body]"); if (q) { bodyToggle(q.dataset.body); draw(); $("v2home").querySelector(`[data-body="${q.dataset.body}"]`).focus({ preventScroll: true }); return; } const b = e.target.closest("[data-goto]"); if (b) show(b.dataset.goto, true); });
    [P, E] = await Promise.all([WK.loadPlanned().catch(() => null), fetch(`data/events.json?t=${Date.now()}`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null)]);
    draw();
    // дотик або рух по графіку навантаження: день і значення в рядку під ним
    { let down = false; const pick = e => { const v = e.target.closest?.(".ldsvg"); if (!v) return; const b = v.getBoundingClientRect(), L = O.wr.slice(-span), i = Math.max(0, Math.min(L.length - 1, Math.floor((e.clientX - b.left) / b.width * L.length))), r = L[i], x = ((i + .5) / L.length * 340).toFixed(1);
        v.querySelector(".ldx").setAttribute("d", `M${x} 6V118`); $("v2home").querySelector(".ldp").innerHTML = `<b>${dm(r.date)}</b>: навантаження <b>${fx(O.loadByDay[r.date] || 0)}</b>, форма <b>${r.tsb == null ? "—" : sg(r.tsb, 1)}</b>`; };
      const h = $("v2home"); h.addEventListener("pointerdown", e => { down = true; pick(e); }); h.addEventListener("pointermove", e => { if (down || e.pointerType === "mouse") pick(e); }); ["pointerup", "pointercancel"].forEach(n => h.addEventListener(n, () => { down = false; })); }
    setInterval(() => { if (!document.hidden && !document.querySelector("dialog[open]")) draw(); }, 5 * 6e4); // стрілка годинника
  }
  mount();
  AUTH.ready.then(init);
  return { show, SC, NAME, fx, sg };
})();
