"use strict";
// Вхід за паролем і розшифрування даних. Підключається першим на кожній сторінці.
// Дані (data/*.enc, журнал) зашифровані публічним ключем pubkey.json. Приватний ключ лежить у keyring.json,
// зашифрований ключем з пароля (PBKDF2-SHA256). Після входу приватний ключ зберігається на пристрої
// в IndexedDB як невитягуваний CryptoKey: сторінки читають дані без повторного пароля.
// Також тут кругла кнопка перезавантаження для телефона.
window.AUTH = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u8 => { let s = ""; const b = new Uint8Array(u8); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const RSA = { name: "RSA-OAEP", hash: "SHA-256" };
  let priv = null, pub = null;

  // ---------- IndexedDB ----------
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open("forma-auth", 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function idbGet() { try { const db = await idb(); return await new Promise(res => { const q = db.transaction("k").objectStore("k").get("priv"); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } }
  async function idbSet(v) { try { const db = await idb(); await new Promise(res => { const t = db.transaction("k", "readwrite"); v ? t.objectStore("k").put(v, "priv") : t.objectStore("k").delete("priv"); t.oncomplete = res; t.onerror = res; }); } catch { } }

  // ---------- ключі ----------
  async function keyring() { const r = await fetch(`keyring.json?t=${Date.now()}`, { cache: "no-store" }); if (!r.ok) throw new Error("keyring"); return r.json(); }
  async function kek(pw, kr, usage) {
    const base = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: unb64(kr.salt), iterations: kr.iter }, base, { name: "AES-GCM", length: 256 }, false, usage);
  }
  // Код відновлення: друга копія приватного ключа в keyring.json (поле recovery), зашифрована довгим випадковим кодом.
  const normCode = s => s.toUpperCase().replace(/[^A-Z2-9]/g, "");
  async function unwrap(secret, w) {
    const k = await kek(secret, w, ["decrypt"]);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(w.iv) }, k, unb64(w.wrapped)); // кидає помилку при невірному секреті
  }
  async function wrap(secret, raw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const w = { v: 1, kdf: "PBKDF2-SHA256", iter: 600000, salt: b64(salt), iv: b64(iv) };
    w.wrapped = b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await kek(secret, w, ["encrypt"]), raw));
    return w;
  }
  // приймає пароль або код відновлення; повертає { raw, via }
  async function pkcs8From(secret, kr) {
    try { return { raw: await unwrap(secret, kr), via: "password" }; }
    catch (e) {
      const c = normCode(secret);
      if (kr.recovery && c.length >= 16) return { raw: await unwrap(c, kr.recovery), via: "recovery" };
      throw e;
    }
  }
  async function unlock(secret) {
    const kr = await keyring();
    const { raw, via } = await pkcs8From(secret, kr);
    priv = await crypto.subtle.importKey("pkcs8", raw, RSA, false, ["decrypt"]);
    await idbSet(priv);
    return via;
  }
  // новий пароль; поле recovery у keyring.json зберігається (див. settings.html)
  async function newKeyring(cur, newPw) { const { raw } = await pkcs8From(cur, await keyring()); return wrap(newPw, raw); }
  // новий код відновлення: XXXXX-XXXXX-XXXXX-XXXXX (≈100 біт)
  async function newRecovery(cur) {
    const { raw } = await pkcs8From(cur, await keyring());
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = crypto.getRandomValues(new Uint8Array(20));
    const code = Array.from(r, x => A[x % 32]).join("").match(/.{5}/g).join("-");
    const rec = await wrap(normCode(code), raw); rec.createdAt = new Date().toISOString();
    return { code, rec };
  }
  const hasRecovery = async () => { try { return (await keyring()).recovery?.createdAt || null; } catch { return null; } };
  async function logout() { if (window.MODE?.kind) { location.href = "./?exit=1"; return new Promise(() => { }); } priv = null; await idbSet(null); }

  // ---------- шифрування об'єктів ----------
  async function pubKey() {
    if (pub) return pub;
    const j = await (await fetch("pubkey.json", { cache: "no-store" })).json();
    return pub = await crypto.subtle.importKey("spki", unb64(j.spki), RSA, false, ["encrypt"]);
  }
  async function decrypt(obj) {
    if (!obj || !obj.ct || !obj.k) return obj; // незашифроване (старі файли, планер)
    const k = await crypto.subtle.decrypt(RSA, priv, unb64(obj.k));
    const ak = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["decrypt"]);
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(obj.iv) }, ak, unb64(obj.ct))));
  }
  async function encrypt(obj) {
    if (window.MODE?.kind) return obj; // демо й локальний режим: усе лишається на пристрої, ключів немає
    const k = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ak = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt"]);
    return { v: 1, k: b64(await crypto.subtle.encrypt(RSA, await pubKey(), k)), iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, ak, enc.encode(JSON.stringify(obj)))) };
  }
  // data/<name>.enc → об'єкт; якщо зашифрованого нема — data/<name>.json
  async function keyMismatch() { try { if (sessionStorage.getItem("forma-km")) return; sessionStorage.setItem("forma-km", "1"); } catch { } await logout(); location.reload(); }
  async function load(name) { return window.LAYER ? LAYER.load(name, raw) : raw(name); }
  async function raw(name) {
    if (window.MODE?.kind) return MODE.load(name);
    let r = null; try { r = await fetch(`data/${name}.enc?t=${Date.now()}`); } catch { }
    if (r?.ok) { const j = await r.json(); try { return await decrypt(j); } catch { await keyMismatch(); return null; } }
    try { const r = await fetch(`data/${name}.json?t=${Date.now()}`); if (r.ok) return await r.json(); } catch { }
    return null;
  }


  // ---------- стан системи: що не так (для Налаштувань і підсвітки вкладки) ----------
  const lsJ = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const lsW = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  async function health({ fresh = false } = {}) {
    if (window.MODE?.kind) return { issues: [], status: await MODE.status() };
    const out = [], add = (lvl, area, text) => out.push({ lvl, area, text });
    let S = null;
    try { S = await (await fetch(`data/status.json?t=${Date.now()}`, { cache: "no-store" })).json(); } catch { }
    if (!S) add("warn", "Дані", "Не вдалося прочитати статус оновлення.");
    else {
      if (S.generatedAt) lsW("td_status_at", S.generatedAt);
      const ageH = (Date.now() - new Date(S.generatedAt).getTime()) / 36e5;
      if (ageH > 30) add("warn", "Дані", `Останнє оновлення ${Math.round(ageH)} год тому. Перевір вкладку Actions у репозиторії.`);
      if (S.intervals?.ok === false) add("bad", "intervals.icu", S.intervals?.error || "Помилка оновлення.");
      if (S.garmin?.ok === false) add(S.garmin?.dataDate && S.garmin.dataDate >= new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10) ? "warn" : "bad", "Garmin", S.garmin?.error || "Помилка оновлення.");
      for (const [k, v] of Object.entries(S.sources || {})) if (v?.ok === false) add("warn", v.name || k, v.error || "Помилка оновлення.");
    }
    const tok = lsJ("td_gh_token", null);
    if (!tok) add("warn", "GitHub", "Токен не підключено на цьому пристрої: журнал, Планер і налаштування не зберігаються.");
    else {
      let c = lsJ("td_tok_check", null);
      if (fresh || !c || c.tok !== tok.slice(-6) || Date.now() - c.at > 6 * 36e5) {
        const r = window.WK?.checkWrite ? await WK.checkWrite(tok) : "ok";
        if (r !== "offline") { c = { r, at: Date.now(), tok: tok.slice(-6) }; lsW("td_tok_check", c); }
      }
      if (c && c.r !== "ok") add("bad", "GitHub", { invalid: "Токен невірний або протермінований.", noaccess: "Токен не бачить репозиторій цього сайту.", readonly: "Токен лише читає: потрібне Contents: Read and write." }[c.r] || "Токен не працює.");
      const exp = lsJ("td_tok_exp", null);
      if (exp) { const d = (new Date(exp + "T23:59:59") - Date.now()) / 864e5; if (d < 0) add("bad", "GitHub", `Термін токена минув ${exp}.`); else if (d < 7) add("warn", "GitHub", `Токен діє лише до ${exp}. Онови його (Regenerate token).`); }
    }
    const pend = Object.keys(lsJ("td_pending_logs", {}) || {}).length, sync = lsJ("td_sync_state", null);
    if (sync?.kind === "error") add("bad", "Журнал", sync.msg || "Помилка збереження журналу.");
    else if (pend) add("warn", "Журнал", `${pend} ${pend === 1 ? "запис чекає" : "записи чекають"} відправки на GitHub.`);
    const pq = (lsJ("td_planned_queue", []) || []).length;
    if (pq) add("warn", "Планер", `${pq} ${pq === 1 ? "зміна плану чекає" : "зміни плану чекають"} відправки на GitHub (зроблені без зв'язку).`);
    try { const kr = await keyring(); if (!kr.recovery) add("warn", "Пароль", "Немає коду відновлення: якщо забудеш пароль, доступ не повернути."); } catch { }
    return { issues: out, status: S };
  }
  function markNav(issues) {
    const lvl = issues.some(i => i.lvl === "bad") ? "bad" : issues.length ? "warn" : "";
    document.querySelectorAll('nav.tabs a[href="settings.html"]').forEach(a => { a.classList.remove("attn-bad", "attn-warn"); if (lvl) { a.classList.add("attn-" + lvl); a.title = issues.map(i => `${i.area}: ${i.text}`).join("\n"); } });
  }
  // ---------- екран входу ----------
  const css = `
html.locked body>*:not(#authGate):not(.reload-fab){visibility:hidden}
#authGate{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--bg,#eef1f4);font-family:var(--f-body,system-ui,sans-serif);color:var(--ink,#15202b)}
#authGate form{width:min(360px,100%);display:flex;flex-direction:column;gap:12px;background:var(--panel,#fff);border:1px solid var(--line,#d6dde5);border-radius:8px;padding:22px 20px}
#authGate h1{font-family:var(--f-display,system-ui);font-size:34px;margin:0;line-height:1}
#authGate p{margin:0;font-size:14px;color:var(--muted,#5b6876)}
#authGate input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid var(--line,#d6dde5);border-radius:6px;background:var(--bg,#eef1f4);color:inherit;width:100%}
#authGate button{font:inherit;font-weight:600;padding:10px 14px;border-radius:6px;border:none;background:var(--ink,#15202b);color:var(--panel,#fff);cursor:pointer}
#authGate .err{color:var(--bad,#c4372f);min-height:1.2em}
.reload-fab{display:none}
@media (max-width:820px){.reload-fab{display:flex;position:fixed;z-index:60;top:calc(env(safe-area-inset-top,0px) + 10px);right:calc(env(safe-area-inset-right,0px) + 12px);width:42px;height:42px;border-radius:50%;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--ink,#15202b) 18%,transparent);background:color-mix(in srgb,var(--panel,#fff) 55%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:var(--ink,#15202b);opacity:.8;cursor:pointer;padding:0}
.reload-fab:active{opacity:1}
.reload-fab.spin svg{animation:fabspin .8s linear infinite}}
nav.tabs a.attn-warn{border-color:var(--warn,#c98a0b);color:var(--warn,#c98a0b)}
nav.tabs a.attn-bad{border-color:var(--bad,#c4372f);color:var(--bad,#c4372f);background:color-mix(in srgb,var(--bad,#c4372f) 10%,var(--panel,#fff))}
nav.tabs a.attn-warn::after,nav.tabs a.attn-bad::after{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin-left:6px;vertical-align:1px}
@keyframes fabspin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.reload-fab.spin svg{animation:none}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  document.documentElement.classList.add("locked");

  function fab() {
    const b = document.createElement("button");
    b.type = "button"; b.className = "reload-fab"; b.setAttribute("aria-label", "Оновити сторінку");
    b.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>`;
    b.onclick = () => { b.classList.add("spin"); location.reload(); };
    document.body.appendChild(b);
  }

  function gate(resolve) {
    const g = document.createElement("div"); g.id = "authGate";
    g.innerHTML = `<form><h1></h1><p>Сайт закритий паролем. На цьому пристрої його треба ввести один раз.</p><input type="password" id="authPw" autocomplete="current-password" placeholder="Пароль або код відновлення" aria-label="Пароль або код відновлення" required><button type="submit">Увійти</button><p class="err" id="authErr" role="alert"></p><p style="font-size:12px">Забув пароль — введи код відновлення з Налаштувань.</p></form>`;
    g.querySelector("h1").textContent = window.PROF?.name || "Форма";
    g.querySelector("form").insertAdjacentHTML("beforeend", window.PROF?.foreign ? `<p style="font-size:13px">Це нова копія сайту. <a href="start.html">Почати налаштування</a></p>` : `<p style="font-size:12px"><a href="./?demo=1">Подивитись демо з вигаданими даними</a></p>`);
    document.body.appendChild(g);
    const f = g.querySelector("form"), btn = f.querySelector("button");
    setTimeout(() => g.querySelector("input").focus(), 50);
    f.onsubmit = async e => {
      e.preventDefault(); btn.disabled = true; btn.textContent = "Перевіряю…"; g.querySelector("#authErr").textContent = "";
      try {
        const via = await unlock(g.querySelector("input").value);
        if (via === "recovery") { try { sessionStorage.setItem("forma-recovered", "1"); } catch { } location.href = "settings.html#pwForm"; return; }
        g.remove(); document.documentElement.classList.remove("locked"); resolve();
      }
      catch (err) { g.querySelector("#authErr").textContent = err.message === "keyring" ? "Не вдалося завантажити ключ. Перевір інтернет." : "Невірний пароль або код."; btn.disabled = false; btn.textContent = "Увійти"; }
    };
  }

  const ready = new Promise(resolve => {
    const start = async () => {
      fab();
      if (window.MODE?.kind) { document.documentElement.classList.remove("locked"); return resolve(); }
      priv = await idbGet();
      if (priv) { document.documentElement.classList.remove("locked"); resolve(); } else gate(resolve);
    };
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", start) : start();
  });

  ready.then(() => health().then(h => { markNav(h.issues); kickUpdate(h.status); })).catch(() => { });

  // Запасний запуск оновлення: розклад GitHub запізнюється на години. Якщо після останнього слоту (23:00 або 10:00 за Києвом)
  // минуло понад 20 хв, а успішного збору ще не було, сайт сам просить GitHub перевірити слот (не частіше ніж раз на 30 хв).
  function kyivNow() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: PROF.tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(x => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute };
  }
  function kickUpdate(S) {
    try {
      if (window.MODE?.kind || !S?.history || !window.WK?.token?.() || !navigator.onLine) return;
      const k = kyivNow(), mins = k.h * 60 + k.m, E = PROF.slots.evening * 60, M = PROF.slots.morning * 60, hh = m => String(m / 60).padStart(2, "0") + ":00";
      // початок поточного слоту як рядок «YYYY-MM-DDTHH:MM» за Києвом (так само записані часи в status.json)
      const prevDay = WK.addDays(k.date, -1);
      const slotStart = mins >= E ? `${k.date}T${hh(E)}` : mins >= M ? `${k.date}T${hh(M)}` : `${prevDay}T${hh(E)}`;
      const slotMins = mins >= E ? mins - E : mins >= M ? mins - M : mins + 1440 - E;
      if (slotMins < 20) return;
      const done = S.history.some(h => (h.ok ?? h.intervals) && String(h.at).slice(0, 16) >= slotStart);
      if (done) return;
      const last = +(localStorage.getItem("td_kick_at") || 0);
      if (Date.now() - last < 30 * 6e4) return;
      localStorage.setItem("td_kick_at", String(Date.now()));
      WK.triggerUpdate(true);
    } catch { }
  }
  // ---------- офлайн: service worker, плашка, відправка черг ----------
  // sw.js кешує сторінки й останні дані: без інтернету сайт відкривається з тим, що бачив цей пристрій.
  // Записи силових (td_pending_logs) і зміни плану (td_planned_queue) чекають на пристрої і йдуть на GitHub,
  // щойно з'явиться зв'язок — з будь-якої сторінки.
  const offCss = `#tdNet{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:40;max-width:min(560px,calc(100% - 24px));display:flex;gap:10px;align-items:center;background:var(--ink,#15202b);color:var(--panel,#fff);font:13px/1.35 var(--f-body,system-ui,sans-serif);padding:9px 12px;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.18)}
#tdNet[hidden]{display:none}#tdNet b{font-weight:600}#tdNet button{flex:none;background:none;border:0;color:inherit;opacity:.7;font:inherit;cursor:pointer;padding:2px 4px}#tdNet button:hover{opacity:1}`;
  let netEl = null, noteTimer = null, offline = false;
  function netBar(html, sticky) {
    if (!netEl) { const st = document.createElement("style"); st.textContent = offCss; document.head.append(st); netEl = document.createElement("div"); netEl.id = "tdNet"; netEl.setAttribute("role", "status"); netEl.setAttribute("aria-live", "polite"); document.body.append(netEl); }
    clearTimeout(noteTimer);
    if (!html) { netEl.hidden = true; return; }
    netEl.innerHTML = `<span>${html}</span><button type="button" aria-label="Сховати">✕</button>`; netEl.hidden = false;
    netEl.querySelector("button").onclick = () => { netEl.hidden = true; };
    if (!sticky) noteTimer = setTimeout(() => { netEl.hidden = true; if (offline) showOffline(); }, 6000);
  }
  function showOffline() {
    const at = lsJ("td_status_at", null), q = Object.keys(lsJ("td_pending_logs", {}) || {}).length + (lsJ("td_planned_queue", []) || []).length;
    const fmt = at ? new Date(at).toLocaleString("uk-UA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;
    netBar(`<b>Без інтернету.</b> ${fmt ? `Дані станом на ${fmt}. ` : ""}${q ? `На пристрої чекають відправки: ${q}. ` : ""}Записи силових і зміни плану збережуться тут і підуть на GitHub, щойно з'явиться зв'язок.`, true);
  }
  const note = text => { if (document.body) netBar(text, false); };
  function goOffline() { if (offline) return; offline = true; if (document.body) showOffline(); }
  async function goOnline() {
    if (!offline && !navigator.onLine) return;
    offline = false; netBar(null);
    if (!window.WK) return;
    const [lg, pl] = await Promise.all([WK.flushLogs(), WK.flushPlannedQueue()]);
    if (lg?.ok && lg.sent) note(`Зв'язок є: відправлено записи силових (${lg.sent}).`);
  }
  addEventListener("offline", goOffline);
  addEventListener("online", goOnline);
  if ("serviceWorker" in navigator && location.protocol === "https:" || location.hostname === "localhost") {
    navigator.serviceWorker?.register("sw.js", { scope: "./" }).catch(() => { });
    navigator.serviceWorker?.addEventListener("message", e => { if (e.data?.type === "td-offline") { if (navigator.onLine) { if (!netEl || netEl.hidden) note("Слабкий зв'язок: частину даних показано зі збереженої на пристрої копії."); } else goOffline(); } });
  }
  // попросити браузер не стирати кеш і чергу записів (на iPhone сховище сайтів без цього можуть чистити)
  try { navigator.storage?.persist?.(); } catch { }
  ready.then(() => {
    if (!navigator.onLine) return goOffline();
    if (window.WK) { WK.flushPlannedQueue(); if (!/strength\.html/.test(location.pathname)) WK.flushLogs().then(r => { if (r?.ok && r.sent) note(`Відправлено записи силових, збережені без зв'язку (${r.sent}).`); }); }
  }).catch(() => { });

  // свіжий експорт у Google Drive (раз на 12 год) — з будь-якої сторінки, не лише з Огляду
  ready.then(() => setTimeout(() => {
    if (!window.WK) return;
    const go = () => window.DX?.autoDrive?.();
    if (window.DX) return go();
    const s = document.createElement("script"); s.src = "datax.js?v=" + Date.now().toString().slice(0, 7); s.onload = go; document.head.append(s);
  }, 6000)).catch(() => { });
  return { note, health, markNav, ready, load, decrypt, encrypt, unlock, newKeyring, newRecovery, hasRecovery, logout, keyMismatch };
})();
