"use strict";
// Силовий журнал → «Словник вправ»: перегляд і зміна словника (exercises.js) — назви, синоніми, категорії, м'язи.
// Зміни зберігаються у відкритій частині settings.json (гілка journal) → exercises { edit, custom } і діють на всіх
// пристроях: «минулого разу», рекорди, прогрес, об'єм на групи м'язів, підказки Планера.
// Окремий файл: щоб прибрати — видалити його, рядок <script> і секцію #exWrap у strength.html (зміни в settings.json лишаться).
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cacheGet = () => { try { return JSON.parse(localStorage.getItem("td_settings_cache") || "null") || {}; } catch { return {}; } };
  const cacheSet = v => { try { localStorage.setItem("td_settings_cache", JSON.stringify(v)); } catch { } };
  let q = "", editing = null; // editing: { id, builtin: bool, isNew: bool, name? }

  const sessList = () => Object.values(typeof sessions === "object" ? sessions : {});
  // скільки тренувань з вправою (за канонічним id) і які назви вправ з тренувань не впізнані
  function usage() {
    const n = {}, unk = {};
    for (const s of sessList()) for (const ex of s.exercises || []) {
      const e = EX.canon(ex.name);
      if (e.known) n[e.id] = (n[e.id] || 0) + 1; else (unk[ex.name] ??= 0, unk[ex.name]++);
    }
    return { n, unk };
  }
  const chips = ids => ids.map(k => `<span class="exm">${esc(EX.MUSCLES[k] || k)}</span>`).join("");

  function render() {
    const wrap = $("exWrap"); if (!wrap || !window.EX) return;
    const { n, unk } = usage(), ql = q.toLowerCase().trim();
    const match = e => !ql || e.name.toLowerCase().includes(ql) || (e.syn || []).some(s => s.toLowerCase().includes(ql)) || e.m.flat().some(k => (EX.MUSCLES[k] || "").toLowerCase().includes(ql));
    const groups = EX.CATS.map(([id, nm]) => [nm, EX.LIST.filter(e => e.cat === id && match(e))]).filter(g => g[1].length);
    const unkL = Object.entries(unk).sort((a, b) => b[1] - a[1]);
    $("exUnk").innerHTML = unkL.length ? `<div class="exunk"><b>Не в словнику</b> — історія й м'язи для них не рахуються:${unkL.map(([nm, c]) => `<span><button type="button" class="btn-link" data-add="${esc(nm)}">+ ${esc(nm)}</button> <small class="muted">${c}×</small></span>`).join("")}</div>` : "";
    $("exList").innerHTML = groups.map(([nm, xs]) => `<details class="exg"${ql ? " open" : ""}><summary>${esc(nm)} <small class="muted">${xs.length}</small></summary><ul>${xs.map(e => `<li>
        <div class="exl-h"><b>${esc(e.name)}</b>${e.custom ? `<span class="extag">своя</span>` : e.edited ? `<span class="extag">змінена</span>` : ""}<small class="muted">${n[e.id] ? `${n[e.id]} трен.` : "ще не було"}</small><button type="button" class="btn-link" data-edit="${esc(e.id)}">Змінити</button></div>
        <div class="exl-m">${chips(e.m[0] || [])}${(e.m[1] || []).length ? `<span class="muted">+ 0,5:</span>${chips(e.m[1])}` : ""}${!e.m.flat().length ? `<span class="muted">м'язи не задані</span>` : ""}</div>
        ${(e.syn || []).length ? `<div class="muted exl-s">Синоніми: ${esc(e.syn.join(", "))}</div>` : ""}
      </li>`).join("")}</ul></details>`).join("") || `<p class="muted">Нічого не знайдено.</p>`;
    renderForm();
  }

  function renderForm() {
    const f = $("exForm"); if (!f) return;
    if (!editing) { f.hidden = true; return; }
    const e = editing.isNew ? { name: editing.name || "", syn: [], cat: EX.canon(editing.name || "").cat || "other", m: [[], []] } : EX.BY[editing.id];
    const box = (k, list, cls) => `<label class="exc"><input type="checkbox" name="${cls}" value="${k}"${list.includes(k) ? " checked" : ""}>${esc(EX.MUSCLES[k])}</label>`;
    f.hidden = false;
    f.innerHTML = `<h3>${editing.isNew ? "Нова вправа" : "Вправа: " + esc(e.name)}</h3>
      <label class="f2">Назва (так її писатиме Планер)<input name="name" required value="${esc(e.name)}"></label>
      <label class="f2">Синоніми — через кому; збіг, якщо назва в тренуванні містить такий текст<input name="syn" value="${esc((e.syn || []).join(", "))}" placeholder="жим гантелей, db press"></label>
      ${editing.builtin ? `<p class="muted" style="margin:0;font-size:12px">Вбудовані варіанти написання теж лишаються.</p>` : ""}
      <label class="f2">Категорія (для рекордів)<select name="cat">${EX.CATS.map(([id, nm]) => `<option value="${id}"${id === e.cat ? " selected" : ""}>${esc(nm)}</option>`).join("")}</select></label>
      <fieldset><legend>Основні м'язи — 1 підхід</legend><div class="excs">${Object.keys(EX.MUSCLES).map(k => box(k, e.m[0] || [], "m0")).join("")}</div></fieldset>
      <fieldset><legend>Допоміжні — 0,5 підходу</legend><div class="excs">${Object.keys(EX.MUSCLES).map(k => box(k, e.m[1] || [], "m1")).join("")}</div></fieldset>
      <div class="actions"><button class="btn" type="submit">Зберегти</button><button class="btn ghost" type="button" data-cancel>Скасувати</button>${!editing.isNew && (EX.BY[editing.id]?.edited) ? `<button class="btn ghost" type="button" data-reset>Повернути стандартне</button>` : ""}${!editing.isNew && EX.BY[editing.id]?.custom ? `<button class="btn ghost" type="button" data-del>Видалити</button>` : ""}<span class="muted" id="exMsg" role="status" style="font-size:13px"></span></div>`;
    f.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  async function store(mutate, label) {
    const msg = t => { const m = $("exMsg"); if (m) m.textContent = t; };
    const now = new Date().toISOString();
    const c = cacheGet(); const ex = mutate(JSON.parse(JSON.stringify(c.exercises || { edit: {}, custom: [] })));
    cacheSet({ ...c, exercises: ex, updatedAt: now });
    EX.reload(ex);
    msg("Збережено на пристрої…");
    try {
      const d = await WK.ghPut("settings.json", "journal", cur => { const e = mutate(JSON.parse(JSON.stringify(cur?.exercises || { edit: {}, custom: [] }))); return { ...(cur || {}), exercises: e, updatedAt: now }; }, "Словник вправ: " + label);
      cacheSet(d); msg("Збережено. Оновлюю сторінку…");
    } catch (err) {
      msg(err.status === 0 ? "Немає токена GitHub: зміна діє лише на цьому пристрої. Оновлюю сторінку…" : "Не вдалося зберегти на GitHub — зміна лише на цьому пристрої. Оновлюю сторінку…");
    }
    // журнал і графіки зібрані зі старим словником — перечитуємо сторінку
    setTimeout(() => location.reload(), 900);
  }

  function submit(ev) {
    ev.preventDefault();
    const f = $("exForm"), fd = new FormData(f);
    const name = String(fd.get("name") || "").trim(); if (!name) return;
    const syn = String(fd.get("syn") || "").split(",").map(s => s.trim()).filter(Boolean);
    const m0 = fd.getAll("m0"), m1 = fd.getAll("m1").filter(k => !m0.includes(k));
    const rec = { name, syn, cat: String(fd.get("cat")), m: [m0, m1] };
    if (editing.isNew) {
      let id = "c:" + EX.slug(name); while (EX.BY[id]) id += "_";
      store(ex => { ex.custom = [{ id, ...rec }, ...(ex.custom || [])]; return ex; }, "нова «" + name + "»");
    } else if (EX.BY[editing.id]?.custom) {
      store(ex => { ex.custom = (ex.custom || []).map(c => c.id === editing.id ? { ...c, ...rec } : c); return ex; }, "«" + name + "»");
    } else {
      const b = EX.builtin(editing.id), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const patch = { ...(name !== b.name ? { name } : {}), ...(syn.length ? { syn } : {}), ...(rec.cat !== b.cat ? { cat: rec.cat } : {}), ...(!same(rec.m, b.m) ? { m: rec.m } : {}) };
      store(ex => { ex.edit = { ...(ex.edit || {}) }; if (Object.keys(patch).length) ex.edit[editing.id] = patch; else delete ex.edit[editing.id]; return ex; }, "«" + name + "»");
    }
  }

  function bind() {
    const wrap = $("exWrap"); if (!wrap || wrap.dataset.bound) return; wrap.dataset.bound = 1;
    $("exQ").addEventListener("input", e => { q = e.target.value; render(); });
    $("exNew").addEventListener("click", () => { editing = { isNew: true, name: q }; renderForm(); });
    $("exForm").addEventListener("submit", submit);
    wrap.addEventListener("click", e => {
      const t = e.target.closest("[data-edit],[data-add],[data-cancel],[data-reset],[data-del]"); if (!t) return;
      if (t.dataset.edit) { const x = EX.BY[t.dataset.edit]; editing = { id: x.id, builtin: !x.custom }; renderForm(); }
      else if (t.dataset.add != null) { editing = { isNew: true, name: t.dataset.add }; renderForm(); }
      else if (t.hasAttribute("data-cancel")) { editing = null; renderForm(); }
      else if (t.hasAttribute("data-reset")) { const id = editing.id; store(ex => { ex.edit = { ...(ex.edit || {}) }; delete ex.edit[id]; return ex; }, "скинуто"); }
      else if (t.hasAttribute("data-del")) { const id = editing.id; if (t.dataset.armed) store(ex => { ex.custom = (ex.custom || []).filter(c => c.id !== id); return ex; }, "видалено"); else { t.dataset.armed = 1; t.textContent = "Точно видалити?"; } }
    });
  }
  // свіжий словник з GitHub (могли змінити на іншому пристрої): оновлює кеш, діє з наступного відкриття
  fetch(`https://raw.githubusercontent.com/nazarus15/training-dashboard/journal/settings.json?t=${Date.now()}`, { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(s => {
    const c = cacheGet();
    if (s && (!c.updatedAt || (s.updatedAt || "") >= c.updatedAt) && JSON.stringify(s.exercises || null) !== JSON.stringify(c.exercises || null)) { cacheSet({ ...c, ...s }); EX.reload(s.exercises || null); render(); }
  }).catch(() => { });
  addEventListener("strength:render", () => { bind(); render(); });
  window.EXED = { render };
})();
