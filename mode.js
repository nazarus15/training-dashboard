"use strict";
// Режими без облікових записів. Підключається першим (після site.config.js), до будь-якого звернення до сховища.
//  • демо    — ?demo=1: сайт з вигаданими даними (demo.js), діє до закриття вкладки;
//  • локальний — ?local=1: справжній щоденник лише на цьому пристрої, дані — з файлів (сторінка «Підключення»).
// В обох режимах сховище сторінок підмінене окремим простором імен, а звернення до GitHub — файлами на пристрої,
// тож журнал, Планер і Налаштування працюють як звичайно й не торкаються справжніх даних цього браузера. Вихід: ?exit=1.
window.MODE = (() => {
  const LS = window.localStorage, SS = window.sessionStorage, q = new URLSearchParams(location.search);
  try {
    if (q.has("demo")) SS.setItem("forma-mode", "demo");
    if (q.has("local")) { LS.setItem("forma-mode", "local"); SS.removeItem("forma-mode"); }
    if (q.has("exit")) { SS.removeItem("forma-mode"); LS.removeItem("forma-mode"); }
    if (q.has("demo") || q.has("local") || q.has("exit")) { ["demo", "local", "exit"].forEach(k => q.delete(k)); history.replaceState(null, "", location.pathname + (q.size ? "?" + q : "") + location.hash); }
  } catch { return { kind: null }; }
  const kind = SS.getItem("forma-mode") || LS.getItem("forma-mode") || null;
  if (kind !== "demo" && kind !== "local") return { kind: null };

  // чужі назви й розклад з site.config.js тут ні до чого
  self.SITE = { ...self.SITE, name: "Моя форма", short: "Форма", aiContext: "", weekAlt: { on: false }, sports: ["bike", "run", ...(kind === "local" ? ["swim"] : []), "str", ...(kind === "demo" ? ["bjj"] : [])] };

  // ---------- окремий простір сховища ----------
  const real = kind === "demo" ? SS : LS, pre = `forma-${kind}:`;
  const keys = () => Object.keys(real).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length));
  const box = {
    getItem: k => k === "td_gh_token" ? JSON.stringify(kind) : real.getItem(pre + k) ?? (/^td_(design|theme)$/.test(k) ? LS.getItem(k) : null),
    setItem: (k, v) => { if (k !== "td_gh_token") real.setItem(pre + k, String(v)); }, removeItem: k => real.removeItem(pre + k),
    key: i => keys()[i] ?? null, clear: () => keys().forEach(k => real.removeItem(pre + k)), get length() { return keys().length; },
  };
  Object.defineProperty(window, "localStorage", { value: box, configurable: true });

  // ---------- «репозиторій» на пристрої ----------
  let demo = null;
  const seed = () => kind !== "demo" ? Promise.resolve(null) : demo ??= new Promise((ok, no) => { const s = document.createElement("script"); s.src = "demo.js"; s.onload = () => ok(window.DEMO); s.onerror = no; document.head.append(s); });
  const b64 = s => { const u = new TextEncoder().encode(s); let r = ""; for (let i = 0; i < u.length; i += 0x8000) r += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(r); };
  const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0)));
  const file = async p => box.getItem("file:" + p) ?? (await seed())?.file(p) ?? null;
  const J = (o, status = 200) => new Response(o == null ? null : typeof o === "string" ? o : JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
  const status = async () => (await seed())?.status() || { generatedAt: JSON.parse(box.getItem("td_import_at") || "null") || new Date().toISOString(), history: [] };
  const net = window.fetch.bind(window);
  window.fetch = async (input, o = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href), m = (o.method || "GET").toUpperCase();
    if (url.host === "raw.githubusercontent.com") { const f = await file(url.pathname.split("/").slice(4).join("/")); return f == null ? J("404", 404) : J(f); }
    if (url.host === "api.github.com") {
      const p = url.pathname.match(/\/contents\/(.+)$/)?.[1];
      if (!p) return /dispatches$/.test(url.pathname) ? J(null, 204) : J({});
      if (m === "PUT") { const b = JSON.parse(o.body); box.setItem("file:" + p, unb64(b.content)); return J({ content: { sha: "local" } }); }
      if (m === "DELETE") return J({}, 404);
      const f = await file(p); return f == null ? J({}, 404) : J({ sha: "local", content: b64(f) });
    }
    if (url.host === "script.google.com") return J({ ok: false });
    if (url.origin === location.origin && /\/data\/status\.json$/.test(url.pathname)) return J(await status());
    if (url.origin === location.origin && /\/data\/events\.json$/.test(url.pathname)) return J((await seed())?.events() || { events: [] });
    return net(input, o);
  };
  const load = async name => name === "status" ? status() : (await seed())?.data(name) ?? null;

  // ---------- плашка режиму ----------
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = `#modeBar{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;justify-content:center;padding:8px 16px;font:500 14px/1.35 var(--f-body,system-ui,sans-serif);background:var(--ink,#15202b);color:var(--panel,#fff);text-align:center}#modeBar a{color:inherit;text-decoration:underline;text-underline-offset:3px;padding:4px 0}@media (max-width:820px){#modeBar{padding-right:64px}}`;
    const b = document.createElement("div"); b.id = "modeBar"; b.setAttribute("role", "status");
    b.innerHTML = kind === "demo" ? `<span>Демо: усі дані вигадані.</span><a href="start.html">Зробити свій сайт</a><a href="./?exit=1">Вийти з демо</a>`
      : `<span>Локальний режим: дані лише на цьому пристрої.</span><a href="connect.html">Додати дані</a>`;
    document.head.append(st); document.body.prepend(b);
  });
  return { kind, load, status, file };
})();
