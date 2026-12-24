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
  const SC = { bike: "--z2", bjj: "--accent-3", str: "--accent-2", strength: "--accent-2", run: "--z3", other: "--grey", rest: "--z3" };
  const NAME = { bike: "Велосипед", bjj: "БЖЖ", str: "Сила", strength: "Сила", run: "Біг", other: "Інше", rest: "Похід" };
  const KEY = { strength: "str", run: "other" };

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
    ["bike", "Вело", ["s:велосипед-потужність-і-пульс"]], ["bjj", "БЖЖ", ["s:журнал-бжж"]], ["log", "Журнал", ["s:журнал-активностей"]]];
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
  const ON = { bike: "#7fe6f2", bjj: "#ffffff", str: "#ffb394", other: "#d9caff", rest: "#a8ecc4" };   // види спорту на фіолетовому тлі
  function dial(O, plan) {
    const G = O.G, now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), t = WK.today(), y = WK.addDays(t, -1);
    let s = `<circle cx="170" cy="170" r="128" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="16"/>`;
    for (let h = 0; h < 24; h++) s += `<path d="M${pt(h * 60, 141)}L${pt(h * 60, h % 6 ? 144 : 148)}" stroke="#fff" stroke-opacity="${h % 6 ? .35 : .8}" stroke-width="1.5"/>`;
    s += [0, 6, 12, 18].map(h => { const [x, yy] = pt(h * 60, 159).split(" "); return `<text x="${x}" y="${+yy + 4}">${h}</text>`; }).join("");
    const leg = [], W = G.sleepWindow;
    // нічні дані показуємо, лише якщо вони за цю ніч (або за попередню — з датою)
    if (W?.[0] && W?.[1]) {
      s += `<path d="${arc(mins(W[0]), mins(W[1]), 128)}" fill="none" stroke="#d9caff" stroke-width="16" stroke-linecap="round"><title>Сон ${W.join("–")}</title></path>`;
      leg.push(`сон ${W.join("–")}`);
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
    for (const a of O.acts) {
      const m = mins(a.date.slice(11, 16));
      if (!(a.day === t || (a.day === y && m > nowM))) continue;
      s += `<path d="${arc(m, m + Math.max(20, (a.moving || 0) / 60), 128)}" fill="none" stroke="${ON[a.sport]}" stroke-width="16"><title>${NAME[a.sport]} ${a.date.slice(11, 16)}</title></path>`;
    }
    for (const it of plan.filter(x => x.time && !x.done)) { const m = mins(it.time); s += `<path d="${arc(m, m + (it.mins || 60), 128)}" fill="none" stroke="${ON[it.k]}" stroke-width="16" stroke-opacity=".3"/><path d="${arc(m, m + (it.mins || 60), 128)}" fill="none" stroke="${ON[it.k]}" stroke-width="2.5" stroke-dasharray="4 4"><title>План: ${NAME[it.k]} ${it.time}</title></path>`; }
    s += `<path d="M${pt(nowM, 113)}L${pt(nowM, 143)}" stroke="#17121d" stroke-width="7" stroke-linecap="round"/><path d="M${pt(nowM, 113)}L${pt(nowM, 143)}" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
    const R = full(O.R);
    s += R ? `<text class="sc" x="170" y="190">${R.score}</text><text class="lv" x="170" y="214">${R.level[0]}</text><text x="170" y="122">готовність</text>` : `<text class="lv" x="170" y="175">мало даних</text>`;
    return { svg: `<svg class="dial" viewBox="0 0 340 340" role="img" aria-label="Доба: ${leg.join(", ") || "немає нічних даних"}${R ? `; готовність ${R.score} зі 100` : ""}">${s}</svg>`, leg, bed: b0 != null ? [b0, b1] : null };
  }

  const hm = m => { const v = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`; };
  // без нічних даних лишаються тільки навантаження й форма, і вони дали б 100: таку оцінку не показуємо
  function full(R) { return R && R.comps.reduce((s, c) => s + c[2], 0) >= .5 - 1e-9 ? R : null; }
  function hero(O, today) {
    const R = full(O.R), d = dial(O, today), miss = R ? [["сну", "Сон минулої ночі"], ["HRV", "HRV минулої ночі"], ["пульсу спокою", "Пульс спокою"]].filter(([, n]) => !R.comps.some(c => c[0] === n)).map(x => x[0]) : [];
    const say = !R ? "Мало нічних даних, щоб оцінити готовність" : R.score >= 85 ? "Тіло готове до ключового тренування" : R.score >= 70 ? "Звичайний день: план без змін" : R.score >= 50 ? "Сьогодні краще легше: Z2 або техніка" : "День відновлення";
    const low = R && [...R.comps].sort((a, b) => a[1] - b[1])[0];
    const why = [R?.dual && "HRV нижче норми, а пульс спокою вищий, тому оцінку обмежено.", R?.spike && "Навантаження за тиждень різко вище звичного, тому оцінку обмежено.", low && low[1] < 85 && `Найбільше стримує: <b>${low[0].toLowerCase().replace("hrv", "HRV").replace("(tsb)", "(TSB)")}</b>, ${low[1]} зі 100.`, miss.length && `Оцінка неповна: немає ${miss.join(" і ")}.`].filter(Boolean).join(" ");
    const li = today.map(it => `<a href="${it.k === "str" ? "strength.html" : "calendar.html"}"><i class="${it.done ? "" : "o"}" style="--sc:${ON[it.k]}"></i><span>${esc(it.title || NAME[it.k])}</span><small>${[it.done ? "виконано" : it.time, it.mins && WK.fmtMin(it.mins)].filter(Boolean).join(" · ")}</small></a>`).join("");
    return `<div class="hero">${d.svg}<div class="hero-t"><h2>${say}</h2>${why || d.leg.length ? `<p>${why}${why && d.leg.length ? "<br>" : ""}${d.leg.length ? `Минула ніч: ${d.leg.join(", ")}.` : ""}</p>` : ""}
      <div class="td">${li || `<a href="planner.html"><i class="o" style="--sc:#d9caff"></i><span>На сьогодні нічого не заплановано</span><small>Планер</small></a>`}${d.bed ? `<div><i style="--sc:#ffd98a"></i><span>Відбій сьогодні</span><small>${hm(d.bed[0])}–${hm(d.bed[1])}</small></div>` : ""}</div>
      ${R ? `<details><summary>З чого складається готовність</summary><div class="cmp">${R.comps.map(([n, v, w]) => `<span title="вага ${Math.round(w * 100)}%">${n}</span><s><i style="width:${v}%"></i></s><b>${v}</b>`).join("")}</div></details>` : ""}</div></div>`;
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
  function tiles(O) {
    let hid = []; try { hid = JSON.parse(localStorage.getItem("td_settings_cache"))?.overview?.hidden || []; } catch { }
    const { wr, today: T, G, HV, P } = O, L = wr.slice(-28), col = k => L.map(r => r[k]), ftp = P.zones?.ftp, wt = P.weight || T.weight;
    const sl = [...wr].reverse().find(r => r.sleepSecs), last = k => [...wr].reverse().find(r => r[k] != null)?.[k];
    const base = k => { const v = wr.slice(-61, -1).map(r => r[k]).filter(x => x != null); if (v.length < 15) return null; const m = v.reduce((a, b) => a + b) / v.length, s = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); return [m - s, m + s]; };
    const rb = base("rhr"), rhr = last("rhr"), t = T.tsb, bb = G.today, dl = (G.daily || []).map(r => r[(G.dailyCols || []).indexOf("bbHigh")]);
    const list = [
      ["hrv", "HRV уночі", HV?.v ?? last("hrv"), 0, "мс", HV ? (HV.z >= -1 ? ["good", `норма ${HV.lo}–${HV.hi}`] : [HV.z >= -2 ? "warn" : "bad", `нижче норми ${HV.lo}–${HV.hi}`]) : ["grey", "мало даних"], spark(col("hrv"), HV && [HV.lo, HV.hi], "var(--accent)"), "rec"],
      ["rhr", "Пульс спокою", rhr, 0, "уд/хв", rb ? (rhr > rb[1] + 2 ? ["bad", "помітно вище норми"] : rhr > rb[1] ? ["warn", "трохи вище норми"] : ["good", `норма ${fx(rb[0])}–${fx(rb[1])}`]) : ["grey", "мало даних"], spark(col("rhr"), rb, "var(--bad)"), "rec"],
      ["sleep", "Сон", sl ? sl.sleepSecs / 3600 : null, 1, "год", [(sl?.sleepScore ?? 0) >= 80 ? "good" : "warn", `оцінка ${sl?.sleepScore ?? "—"}`], spark(col("sleepSecs").map(x => x && x / 3600), [7, 9], "var(--accent-3)"), "rec"],
      ["bb", "Body Battery", bb?.bbNow, 0, "", [bb?.bbNow >= 50 ? "good" : "warn", `макс. ${bb?.bbHigh ?? "—"}`], spark(dl.slice(-28), null, "var(--good)"), "rec"],
      ["ctl", "Фітнес", T.ctl, 1, "CTL", ["grey", `${sg(T.ctl - (wr.at(-29)?.ctl ?? T.ctl), 1)} за 4 тижні`], spark(col("ctl"), null, "var(--accent)"), "load"],
      ["tsb", "Форма", t == null ? null : sg(t, 1), null, "TSB", t > 5 ? ["good", "свіжий"] : t >= -10 ? ["grey", "нейтральна"] : t >= -30 ? ["good", "робоча втома"] : ["bad", "ризик перевтоми"], spark(col("tsb"), null, "var(--accent-2)"), "load"],
      ["ftp", "FTP", ftp, 0, "Вт", ["grey", wt ? `${fx(ftp / wt, 2)} Вт/кг` : "—"], "", "bike"],
    ].filter(x => x[2] != null && !hid.includes("t:" + x[0]) && !hid.includes("strip"));
    // FTP без тренду: замість лінії — найкращі 20 хв за 42 дні відносно FTP
    const c20 = P.curve?.find(c => c[0] === 1200)?.[1];
    return list.length ? `<div class="vt">${list.map(([k, n, v, d, u, [c, s], g, tab]) => `<button type="button" data-goto="${tab}" title="Відкрити «${TABS.find(x => x[0] === tab)[1]}»"><span class="k">${n}</span><span class="v">${d == null ? v : fx(v, d)}<small>${u}</small></span><span class="s" style="--c:var(--${c})">${s}</span>${g || (k === "ftp" && c20 ? `<span class="k" style="margin-top:auto;padding-top:8px">20 хв за 42 дні: ${c20} Вт</span>` : "")}</button>`).join("")}</div>` : "";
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

  async function init() {
    const O = await new Promise(r => { const f = () => window.OV?.ready ? r(OV) : setTimeout(f, 60); f(); });
    const t = WK.today(), m = WK.monday(t);
    let P = null, E = null;
    const draw = () => {
      const items = WK.items(P || { workouts: [], recurring: [] }, E, m, WK.addDays(m, 6)), free = O.acts.filter(a => a.day === t);
      const today = items.filter(x => x.date === t).map(it => { const k = KEY[it.sport] || it.sport, j = free.findIndex(a => a.sport === k), a = j >= 0 ? free.splice(j, 1)[0] : null; return { k, title: it.title, mins: a ? a.moving / 60 : it.mins, time: it.time, done: !!a }; }).concat(free.map(a => ({ k: a.sport, title: WK.actName(a, NAME[a.sport]), mins: a.moving / 60, done: true })));
      const open = $("v2home").querySelector(".hero details")?.open;
      $("v2home").innerHTML = hero(O, today) + tiles(O) + week(O, items);
      if (open) $("v2home").querySelector(".hero details").open = true;
    };
    draw();
    $("v2home").addEventListener("click", e => { const b = e.target.closest("[data-goto]"); if (b) show(b.dataset.goto, true); });
    [P, E] = await Promise.all([WK.loadPlanned().catch(() => null), fetch(`data/events.json?t=${Date.now()}`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null)]);
    draw();
    setInterval(() => { if (!document.hidden) draw(); }, 5 * 6e4); // стрілка годинника
  }
  mount();
  AUTH.ready.then(init);
  return { show, SC, NAME, fx, sg };
})();
