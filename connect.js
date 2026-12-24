"use strict";
// Сторінка «Підключення»: імпорт файлів (files.js → layer.js) і щоденні джерела (секрети GitHub + workflow connect.yml).
(() => {
  const $ = id => document.getElementById(id), esc = WK.esc, MODEK = window.MODE?.kind;
  const msg = (id, t, c = "") => { $(id).textContent = t; $(id).className = "msg " + c; };
  const REDIR = PROF.site + "connect.html", ls = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }, lsS = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { } };
  const pl = (n, a, b, c) => { const d = n % 10, h = n % 100; return `${n} ${d === 1 && h !== 11 ? a : d >= 2 && d <= 4 && (h < 12 || h > 14) ? b : c}`; };

  // код входу одразу забираємо з адреси, щоб він не лишився в історії браузера
  const q = new URLSearchParams(location.search), back = q.has("code") || q.has("error") ? { code: q.get("code"), state: q.get("state") || "", error: q.get("error") } : null;
  if (back) history.replaceState(null, "", location.pathname);

  // ---------- файли ----------
  async function strength(list) {
    if (!list.length || !$("toLog").checked || !PROF.on("str")) return 0;
    const J = FILES.toJournal(list), cur = await WK.loadPlanned(), have = new Set((cur.workouts || []).filter(w => w.sport === "strength" && w.src !== "import").map(w => w.date)), old = new Set((cur.workouts || []).map(w => w.id));
    const W = J.workouts.filter(w => !have.has(w.date) && !old.has(w.id)); if (!W.length) return 0; // записане на сайті й раніше імпортоване (могли виправити вручну) не чіпаємо
    await WK.savePlanned(d => { const ids = new Set(W.map(w => w.id)); d.workouts = d.workouts.filter(w => !ids.has(w.id)).concat(W); }, `Імпорт силових: ${W.length}`);
    const P = ls("td_pending_logs") || {}; W.forEach(w => P[w.id] = J.logs[w.id]); lsS("td_pending_logs", P);
    const r = await WK.flushLogs(`Імпорт силових: ${W.length}`); if (r && !r.ok && r.kind !== "offline") throw new Error(r.msg || "журнал не зберігся на GitHub, записи чекають на пристрої");
    return W.length;
  }
  async function take(files) {
    files = [...files]; if (!files.length) return; $("res").hidden = false; $("prog").hidden = false; $("files").disabled = true; let added = 0;
    for (const f of files) {
      msg("fMsg", `Читаю ${f.name}…`); $("prog").removeAttribute("value"); const li = document.createElement("li");
      try {
        const x = await FILES.parse(f, (n, t) => { const T = t || f.size; if (T) { $("prog").max = T; $("prog").value = Math.min(n, T); } }), r = await LAYER.addImport(x, f.name), dates = [...x.activities.map(a => a.date.slice(0, 10)), ...Object.keys(x.wellness)].sort();
        added += r.acts + r.days; const out = [r.seenActs && `${pl(r.seenActs, "тренування", "тренування", "тренувань")}, нових ${r.acts}`, r.seenDays && `показники за ${pl(r.seenDays, "день", "дні", "днів")}, нових ${r.days}`].filter(Boolean);
        let extra = ""; if (x.strength.length) try { const n = await strength(x.strength); if (n) { extra = `У журнал додано силових: ${n}.`; added += n; } } catch (e) { extra = WK.token() ? "Підходи в журнал не записались: " + e.message : "Щоб записати підходи в журнал, підключи токен GitHub у Налаштуваннях."; }
        li.innerHTML = `<b>${esc(f.name)}</b><span>${esc(x.kind)}: ${out.join("; ") || "нічого не знайдено"}</span><small>${dates.length ? `${dates[0]} … ${dates.at(-1)}. ` : ""}${esc(extra)}${x.errors?.length ? ` Не прочитано файлів: ${x.errors.length}.` : ""}</small>`;
      } catch (e) { li.innerHTML = `<b>${esc(f.name)}</b><span class="err">${esc(e.message || "Не вдалося прочитати")}</span>`; }
      $("res").prepend(li);
    }
    $("prog").hidden = true; $("files").disabled = false; $("files").value = "";
    msg("fMsg", added ? "Готово. Графіки вже враховують нові дані." : "Нових даних немає.", added ? "ok" : ""); await have();
    if (added && !MODEK && WK.token()) sync();
  }
  async function have() {
    const c = await LAYER.get(), n = c?.activities?.length || 0, d = Object.keys(c?.wellness || {}).length; $("have").hidden = !(n || d);
    $("haveT").textContent = `Імпортовано: ${pl(n, "тренування", "тренування", "тренувань")}, показники за ${pl(d, "день", "дні", "днів")}.${c?.syncedAt ? " Є на інших пристроях." : ""}`; $("sync").hidden = !!MODEK || !WK.token();
  }
  async function sync() { $("sync").disabled = true; msg("hMsg", "Зберігаю зашифровану копію…"); try { await LAYER.push(); msg("hMsg", "Збережено: дані з'являться на інших пристроях.", "ok"); } catch { msg("hMsg", "Не вдалося зберегти на GitHub. На цьому пристрої дані є.", "err"); } $("sync").disabled = false; have(); }
  $("sync").onclick = sync;
  $("wipe").onclick = async () => {
    if (!confirm("Прибрати всі імпортовані з файлів дані? Дані з підключених сервісів і силовий журнал лишаться.")) return;
    try {
      if (!MODEK && ls("td_settings_cache")?.imports) { if (!WK.token()) throw new Error("Потрібен токен GitHub: копія є й для інших пристроїв."); const at = new Date().toISOString(), e = await AUTH.encrypt({ activities: [], wellness: {}, files: [], updatedAt: at }); await WK.ghPut("imports.json", "journal", () => e, "Імпорт прибрано"); lsS("td_settings_cache", await WK.ghPut("settings.json", "journal", c => { const x = { ...(c || {}), updatedAt: at }; delete x.imports; return x; }, "Імпорт прибрано")); }
      await LAYER.put(null); lsS("td_import_at", null); msg("fMsg", "Імпортоване прибрано.", "ok"); $("res").innerHTML = ""; have();
    } catch (e) { msg("hMsg", e.message || "Не вдалося", "err"); }
  };
  $("files").onchange = e => take(e.target.files);
  const D = $("drop"); ["dragover", "dragenter"].forEach(t => D.addEventListener(t, e => { e.preventDefault(); D.classList.add("over"); })); ["dragleave", "drop"].forEach(t => D.addEventListener(t, e => { e.preventDefault(); D.classList.remove("over"); }));
  D.addEventListener("drop", e => take(e.dataTransfer.files)); addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => e.preventDefault());

  // ---------- сервіси ----------
  const cp = s => `<button type="button" class="cp" data-cp="${esc(s)}">${esc(s)}</button>`, a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  const app = (link, where, up, extra = "") => [`${link}: створи застосунок. ${where}: ${cp(up)}.${extra}`];
  const KEY = `Додай секрет ${cp("STATE_KEY")} — довільний довгий рядок, яким шифруються токени. Один на всі сервіси: <button type="button" class="cp" data-gen>створити випадковий</button>`;
  const S = [
    { id: "intervals", n: "intervals.icu", g: "Тренування, навантаження, потужність, план, сон", steps: [`${a("https://intervals.icu/settings", "intervals.icu → Settings")} → Developer Settings → API key.`, `Додай секрет ${cp("INTERVALS_API_KEY")}.`] },
    { id: "garmin", n: "Garmin", g: "HRV, сон по фазах, стрес, Body Battery", steps: [`Створи особистий ключ на ${a("https://connect.garmin.com/app/settings/personalApiToken", "connect.garmin.com")}.`, `Додай секрет ${cp("GARMIN_PERSONAL_API_KEY")}.`] },
    { id: "strava", n: "Strava", g: "Тренування", beta: 1, auth: "https://www.strava.com/oauth/authorize", scope: "read,activity:read_all", more: "&approval_prompt=auto", steps: [`${a("https://www.strava.com/settings/api", "strava.com/settings/api")}: створи застосунок. Authorization Callback Domain: ${cp(new URL(PROF.site).host)}. З літа 2026 для доступу до API потрібна платна підписка Strava.`], warn: "Умови Strava забороняють передавати дані з її API моделям ШІ. Якщо користуєшся експортом для ШІ, краще підключи годинник через intervals.icu або файл." },
    { id: "oura", n: "Oura", g: "Сон, HRV, готовність, кроки", beta: 1, auth: "https://cloud.ouraring.com/oauth/authorize", scope: "daily heartrate workout", steps: app(a("https://cloud.ouraring.com/oauth/applications", "cloud.ouraring.com"), "Redirect URI", REDIR) },
    { id: "whoop", n: "WHOOP", g: "Відновлення, сон, HRV, тренування", beta: 1, auth: "https://api.prod.whoop.com/oauth/oauth2/auth", scope: "offline read:recovery read:sleep read:workout read:cycles", steps: app(a("https://developer-dashboard.whoop.com", "developer-dashboard.whoop.com"), "Redirect URL", REDIR) },
    { id: "polar", n: "Polar", g: "Тренування, сон, Nightly Recharge", beta: 1, auth: "https://flow.polar.com/oauth2/authorization", scope: "accesslink.read_all", steps: app(a("https://admin.polaraccesslink.com", "admin.polaraccesslink.com"), "Authorization callback domain", REDIR, " Polar віддає лише останні 30 днів, далі сайт накопичує сам.") },
    { id: "withings", n: "Withings", g: "Вага, сон, кроки", beta: 1, auth: "https://account.withings.com/oauth2_user/authorize2", scope: "user.metrics,user.activity", steps: app(a("https://developer.withings.com/dashboard/", "developer.withings.com"), "Callback URL", REDIR) },
    { id: "hevy", n: "Hevy", g: "Факт силових тренувань", beta: 1, steps: [`Потрібен Hevy Pro: ${a("https://hevy.com/settings?developer", "hevy.com → Settings → Developer")} → API key.`, `Додай секрет ${cp("HEVY_API_KEY")}.`], warn: "Підходи й вагу поки бере лише імпорт CSV вище." },
    { id: "custom", n: "Власна таблиця", g: "Вага, HRV, сон, кроки з Google Таблиці чи будь-якого CSV", beta: 1, steps: ["Google Таблиця: Файл → Поділитися → Опублікувати в інтернеті → аркуш → CSV. Перша колонка — «Дата».", `Додай адресу як секрет ${cp("CUSTOM_URL")}.`], warn: "Опубліковану таблицю побачить кожен, хто знає адресу." },
  ];
  const UP = { strava: "STRAVA", oura: "OURA", whoop: "WHOOP", polar: "POLAR", withings: "WITHINGS" };
  function services(st) {
    const get = s => s.id === "intervals" || s.id === "garmin" ? st?.[s.id] : st?.sources?.[s.id];
    $("svc").innerHTML = S.map(s => {
      const x = get(s), on = x?.ok != null, steps = [...s.steps]; if (s.auth) steps.push(`Додай секрети ${cp(UP[s.id] + "_CLIENT_ID")} і ${cp(UP[s.id] + "_CLIENT_SECRET")}.`, KEY, `Встав Client ID ще раз сюди й увійди в ${s.n}:<div class="acts" style="margin-top:8px"><input data-cid="${s.id}" aria-label="Client ID ${s.n}" placeholder="Client ID" autocomplete="off" spellcheck="false" style="flex:1;min-width:150px" value="${esc(ls("td_cid")?.[s.id] || "")}"><button type="button" class="btn" data-auth="${s.id}">Увійти в ${s.n}</button></div>`);
      return `<details class="sv" data-sv="${s.id}"><summary><b>${s.n}</b>${s.beta ? `<span class="muted" style="font-size:13px">бета</span>` : ""}<span class="pill ${x?.ok ? "done" : on ? "off" : "skip"}">${x?.ok ? "Працює" : on ? "Помилка" : "Не підключено"}</span><span class="gv">${s.g}</span></summary><div class="in">${x?.ok === false ? `<p style="color:var(--bad)">${esc(x.error || "Помилка оновлення")}</p>` : ""}<ol class="st">${steps.map(t => `<li>${t}</li>`).join("")}</ol>${s.warn ? `<p>${s.warn}</p>` : ""}${s.beta ? `<p>Бета: написано за документацією сервісу, на справжньому акаунті ще не перевірено.</p>` : ""}</div></details>`;
    }).join("");
  }
  document.addEventListener("click", async e => {
    const c = e.target.closest("[data-cp],[data-gen]"), l = e.target.closest("[data-auth]");
    if (c) { let t = c.dataset.cp; if (c.dataset.gen != null) { const A = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; t = Array.from(crypto.getRandomValues(new Uint8Array(40)), x => A[x % A.length]).join(""); } try { await navigator.clipboard.writeText(t); c.classList.add("done"); setTimeout(() => c.classList.remove("done"), 2500); } catch { prompt("Скопіюй:", t); } }
    if (l) {
      const s = S.find(x => x.id === l.dataset.auth), i = document.querySelector(`[data-cid="${s.id}"]`), id = i.value.trim(); if (!id) { i.focus(); return; }
      if (!WK.token()) { alert("Спершу підключи токен GitHub у Налаштуваннях: він запускає завершення входу."); return; }
      const st = s.id + "." + Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join(""); lsS("td_oauth", { st, at: Date.now() }); lsS("td_cid", { ...ls("td_cid"), [s.id]: id });
      location.href = `${s.auth}?response_type=code&client_id=${encodeURIComponent(id)}&redirect_uri=${encodeURIComponent(REDIR)}&scope=${encodeURIComponent(s.scope)}&state=${st}${s.more || ""}`;
    }
  });

  // ---------- запуск workflow ----------
  const API = `https://api.github.com/repos/${PROF.repo}/actions/workflows/`, H = () => ({ Authorization: `Bearer ${WK.token()}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" }), wait = t => new Promise(r => setTimeout(r, t));
  async function flow(file, inputs, say) {
    if (!WK.token()) throw new Error("Спершу підключи токен GitHub у Налаштуваннях.");
    const t0 = Date.now(), r = await fetch(`${API}${file}/dispatches`, { method: "POST", headers: H(), body: JSON.stringify({ ref: "main", inputs }) }).catch(() => { throw new Error("Немає зв'язку з GitHub."); });
    if (r.status === 403 || r.status === 404) throw new Error("Токену бракує права Actions: Read and write, або в репозиторії вимкнені Actions."); if (r.status === 401) throw new Error("Токен невірний або протермінований."); if (!r.ok) throw new Error("GitHub відповів помилкою " + r.status);
    for (let i = 0; i < 60; i++) {
      await wait(i < 5 ? 3000 : 6000); say(`Триває… ${Math.round((Date.now() - t0) / 1000)} с`);
      const j = await fetch(`${API}${file}/runs?event=workflow_dispatch&per_page=1&t=${Date.now()}`, { headers: H(), cache: "no-store" }).then(x => x.json()).catch(() => ({})), run = (j.workflow_runs || []).find(x => new Date(x.created_at).getTime() > t0 - 60000);
      if (run?.status === "completed") { if (run.conclusion !== "success") throw Object.assign(new Error("Завершилось з помилкою."), { url: run.html_url }); return; }
    }
    throw new Error("Ще виконується. Онови сторінку за кілька хвилин.");
  }
  $("run").onclick = async () => { $("run").disabled = true; try { await flow("update.yml", {}, t => msg("rMsg", t)); msg("rMsg", "Дані зібрано. На сайті вони з'являться за 1–2 хвилини.", "ok"); await wait(60000); services(await status()); } catch (e) { msg("rMsg", e.message, "err"); } $("run").disabled = false; };
  const status = () => fetch(`data/status.json?t=${Date.now()}`, { cache: "no-store" }).then(r => r.json()).catch(() => null);

  async function finish() {
    const saved = ls("td_oauth"), s = S.find(x => x.id === back.state.split(".")[0]); lsS("td_oauth", null); $("ret").hidden = false;
    const say = (h, p) => { $("retH").textContent = h; $("retP").textContent = p; };
    if (back.error) return say("Вхід скасовано", "Сервіс не дав доступу. Можна спробувати ще раз.");
    if (!s || !saved || saved.st !== back.state || Date.now() - saved.at > 9e5) return say("Вхід не підтверджено", "Запит почато не на цій сторінці або минуло понад 15 хвилин. Натисни «Увійти» ще раз.");
    say(`Підключаю ${s.n}`, "Зазвичай до хвилини. Не закривай сторінку.");
    try { await flow("connect.yml", { service: s.id, code: back.code, redirect: REDIR }, t => $("retP").textContent = t); say(`${s.n} підключено`, "Збираю перші дані."); await flow("update.yml", {}, t => $("retP").textContent = t); say(`${s.n} підключено`, "Перші дані зібрано, на сайті вони будуть за 1–2 хвилини."); }
    catch (e) { say(`${s.n} не підключено`, e.message); if (e.url) $("retP").insertAdjacentHTML("beforeend", ` <a href="${esc(e.url)}" target="_blank" rel="noopener">Причина в журналі запуску</a>`); }
  }

  AUTH.ready.then(async () => {
    $("secLink").href = `https://github.com/${PROF.repo}/settings/secrets/actions/new`; have();
    if (MODEK) { $("svcNote").textContent = MODEK === "demo" ? "У демо сервіси не підключаються. Так виглядає перелік на справжньому сайті." : "Щоденне оновлення працює лише на власному сайті: йому потрібен GitHub."; $("run").hidden = $("keyHow").hidden = true; $("svc").innerHTML = `<div class="acts"><a class="btn ghost" href="start.html#own">Створити свій сайт</a></div>`; if (MODEK === "demo") { services(await status()); $("svc").querySelectorAll("button,input").forEach(b => b.disabled = true); } return; }
    services(await status()); if (back) finish();
  });
})();
