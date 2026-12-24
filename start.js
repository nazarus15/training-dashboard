"use strict";
// Майстер нового сайту: ключі створюються в браузері, одним комітом записуються профіль, ключі й порожні дані.
(() => {
  const $ = id => document.getElementById(id), msg = (id, t, c = "") => { $(id).textContent = t; $(id).className = "msg " + c; };
  const O = PROF.base.repo, REPO = PROF.repo;
  $("forkLink").href = `https://github.com/${O}/fork`; document.querySelectorAll("[data-repo]").forEach(e => e.textContent = REPO.split("/")[1]);
  $("goForm").onsubmit = e => { e.preventDefault(); const u = $("ghUser").value.trim().replace(/^@/, "").toLowerCase(); if (!/^[a-z0-9-]+$/.test(u)) { $("ghUser").focus(); return; } location.href = `https://${u}.github.io/${O.split("/")[1]}/start.html#own`; };
  if (PROF.foreign) { $("ownState").textContent = `Готово: це твоя копія, ${REPO}.`; $("copyHow").hidden = $("goForm").hidden = true; $("wiz").hidden = false; }
  else { $("wiz").remove(); $("ownState").textContent = "Код сайту копіюється у твій GitHub. Далі все робиться на твоїй адресі."; }
  if (!PROF.foreign) return;

  $("wTz").value = Intl.DateTimeFormat().resolvedOptions().timeZone; try { $("tzs").innerHTML = Intl.supportedValuesOf("timeZone").map(z => `<option value="${z}">`).join(""); } catch { }
  $("wSports").onchange = () => $("wMat").hidden = !$("wSports").querySelector('[value="bjj"]').checked;

  // ---------- ключі: той самий формат, що читає auth.js ----------
  const enc = new TextEncoder(), rnd = n => crypto.getRandomValues(new Uint8Array(n)), b64 = b => { const u = new Uint8Array(b); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  async function wrap(secret, raw) {
    const salt = rnd(16), iv = rnd(12), base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
    const k = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    return { v: 1, kdf: "PBKDF2-SHA256", iter: 600000, salt: b64(salt), iv: b64(iv), wrapped: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, raw)) };
  }
  async function keys(pw) {
    const kp = await crypto.subtle.generateKey({ name: "RSA-OAEP", hash: "SHA-256", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["encrypt", "decrypt"]);
    const raw = await crypto.subtle.exportKey("pkcs8", kp.privateKey), A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", code = Array.from(rnd(20), x => A[x % 32]).join("");
    const ring = await wrap(pw, raw); ring.recovery = { ...await wrap(code, raw), createdAt: new Date().toISOString() };
    return { pub: { v: 1, alg: "RSA-OAEP-256", spki: b64(await crypto.subtle.exportKey("spki", kp.publicKey)) }, ring, code: code.match(/.{5}/g).join("-") };
  }

  // ---------- GitHub ----------
  let tok = "";
  async function gh(path, body, method) {
    let r; try { r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { method: method || (body ? "POST" : "GET"), cache: "no-store", headers: { Authorization: `Bearer ${tok}`, Accept: "application/vnd.github+json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error("Немає зв'язку з GitHub."); }
    if (r.status === 401) throw new Error("GitHub не прийняв токен. Перевір, чи скопійовано повністю.");
    if (!r.ok) throw Object.assign(new Error(r.status === 403 || r.status === 404 ? "Токен не має доступу до цього репозиторію. Потрібно: Contents — Read and write." : `GitHub відповів помилкою ${r.status}.`), { status: r.status });
    return r.status === 204 ? null : r.json();
  }
  const J = o => JSON.stringify(o, null, 1) + "\n", blob = (path, content) => ({ path, mode: "100644", type: "blob", content });

  $("wiz").onsubmit = async e => {
    e.preventDefault(); const tz = $("wTz").value.trim(), pw = $("wPw").value, sports = [...document.querySelectorAll("#wSports input:checked")].map(i => i.value);
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return msg("wMsg", "Невідомий часовий пояс. Обери зі списку.", "err"); }
    if (!sports.length) return msg("wMsg", "Обери хоча б один вид занять.", "err"); if (pw.length < 10) return msg("wMsg", "Пароль має бути від 10 символів.", "err"); if (pw !== $("wPw2").value) return msg("wMsg", "Паролі не збігаються.", "err");
    tok = $("wTok").value.trim(); $("wGo").disabled = true;
    try {
      msg("wMsg", "Перевіряю доступ…");
      const head = (await gh("/git/ref/heads/main")).object.sha, base = (await gh("/git/commits/" + head)).tree.sha, tree = (await gh(`/git/trees/${base}?recursive=1`)).tree.map(x => x.path);
      // повторний запуск на вже налаштованому сайті знищив би ключ до даних
      const raw = await gh("/contents/site.config.js?ref=main"), cfg = new TextDecoder().decode(Uint8Array.from(atob(raw.content.replace(/\s/g, "")), c => c.charCodeAt(0)));
      if ((cfg.match(/"repo":\s*"([^"]+)"/)?.[1] || "").toLowerCase() === REPO.toLowerCase()) throw new Error("Цей сайт уже налаштовано. Відкрий його й увійди паролем.");
      if ((cfg.match(/"repo":\s*"([^"/]+)\//)?.[1] || "").toLowerCase() === REPO.split("/")[0].toLowerCase()) throw new Error("Це твій уже налаштований сайт під іншою назвою репозиторію. Майстер стер би ключ до даних. Зміни поле repo у файлі site.config.js.");
      msg("wMsg", "Створюю ключі…"); const K = await keys(pw), mat = sports.includes("bjj"), name = $("wName").value.trim() || "Моя форма";
      const site = { repo: REPO, name, short: name.slice(0, 12), tz, slots: { evening: 23, morning: 10, retry: 12 }, sports, mat: { name: mat ? $("wMatName").value.trim() || "Заняття" : "Заняття", match: mat ? $("wMatRx").value.split(",").map(s => s.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).filter(Boolean).join("|") : "" }, rank: "M", weekAlt: { on: false }, aiContext: "" };
      const man = await (await fetch("manifest.webmanifest")).json(); man.name = name; man.short_name = site.short;
      const drop = ["data/wellness.enc", "data/activities.enc", "data/power.enc", "data/garmin.enc", "data/state.enc", "data/calendar.ics"].filter(p => tree.includes(p)).map(path => ({ path, mode: "100644", type: "blob", sha: null }));
      msg("wMsg", "Записую у твій репозиторій…");
      const t = await gh("/git/trees", { base_tree: base, tree: [blob("site.config.js", "// Налаштування цієї копії сайту. Між дужками має бути чистий JSON: файл читають і скрипти Python.\n// Файл публічний: вік, вагу, пульс сюди не пиши, для них є зашифрована картка «Профіль».\nself.SITE = " + JSON.stringify(site, null, 2) + ";\n"), blob("pubkey.json", J(K.pub)), blob("keyring.json", J(K.ring)), blob("manifest.webmanifest", J(man)), blob("data/status.json", J({ history: [] })), blob("data/events.json", J({ events: [] })), ...drop] });
      const c = await gh("/git/commits", { message: "Налаштування сайту", tree: t.sha, parents: [head] });
      // журнал — окрема порожня гілка; якщо разом з копією потрапив чужий, починаємо з чистого
      const jt = await gh("/git/trees", { tree: [blob("planned.json", J({ workouts: [], recurring: [] })), blob("settings.json", J({ updatedAt: new Date().toISOString() }))] }), jc = await gh("/git/commits", { message: "Порожній журнал", tree: jt.sha, parents: [] });
      let hasJ = true; try { await gh("/git/ref/heads/journal"); } catch (x) { if (x.status !== 404) throw x; hasJ = false; }
      if (hasJ) await gh("/git/refs/heads/journal", { sha: jc.sha, force: true }, "PATCH"); else await gh("/git/refs", { ref: "refs/heads/journal", sha: jc.sha });
      await gh("/git/refs/heads/main", { sha: c.sha }, "PATCH");
      try { ["td_settings_cache", "td_planned_cache", "td_profile_body"].forEach(k => localStorage.removeItem(k)); localStorage.setItem("td_gh_token", JSON.stringify(tok)); } catch { }
      $("wiz").hidden = true; $("wiz").style.display = "none"; $("own").hidden = true; $("fin").hidden = false; $("fCode").textContent = K.code; $("fin").scrollIntoView(); live(K.ring.salt);
    } catch (x) { msg("wMsg", x.message, "err"); $("wGo").disabled = false; }
  };
  let up = false; const btn = () => $("fGo").disabled = !(up && $("fOk").checked);
  // GitHub Pages перезбирає сайт 1–2 хвилини: до того вхід новим паролем не спрацює
  async function live(salt) { for (let i = 0; i < 120 && !up; i++) { msg("fMsg", "GitHub публікує сайт, зазвичай 1–2 хвилини…"); try { up = (await (await fetch(`keyring.json?t=${Date.now()}`, { cache: "no-store" })).json()).salt === salt; } catch { } if (!up) await new Promise(r => setTimeout(r, 5000)); } msg("fMsg", up ? "Сайт опубліковано. Увійди новим паролем." : "Публікація затягнулась. Перевір, чи ввімкнено Pages, і онови сторінку пізніше.", up ? "ok" : "err"); btn(); }
  $("fOk").onchange = btn; $("fCopy").onclick = async () => { try { await navigator.clipboard.writeText($("fCode").textContent); msg("fMsg", "Код скопійовано.", "ok"); } catch { msg("fMsg", "Виділи код і скопіюй вручну."); } };
  $("fGo").onclick = () => location.href = "connect.html";
})();
