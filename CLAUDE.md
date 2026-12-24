# Форма Назара — тренувальний дашборд

Персональний сайт тренувального стану Назара: навантаження, відновлення, потужність, силовий журнал, БЖЖ, планер і календар. GitHub Pages з `main`. Мова роботи — українська. Повний опис функцій — `README.md`.

**Репозиторій публічний.** Жодних особистих даних про здоров'я, сон, вагу, пульс чи медичні обмеження в код, коміти, PR чи `docs/` не писати. Особистий контекст спортсмена живе в бібліотеці й пам'яті проєкту Claude, не тут.

## Що де лежить

| Шлях | Що це |
| --- | --- |
| `index.html`, `app.js` | Огляд стану |
| `strength.html`, `strength*.js`, `exercises.js`, `exercises-editor.js` | Силовий журнал, словник вправ, прогрес і об'єм |
| `planner.html`, `calendar.html`, `calendar-beta.js`, `workout.js`, `workout.css` | Планер, календар, розбір тексту силових, злиття плану з intervals.icu |
| `records.html`, `bjj.js`, `weight.js`, `forecast.js`, `ftp-check.js`, `health-watch.js` | Рекорди, БЖЖ, вага, прогноз, перевірка FTP, сигнали здоров'я |
| `settings.html`, `auth.js`, `datax.js`, `export.js` | Налаштування, вхід і розшифрування, експорт тексту для ШІ |
| `design.js`, `v2.css`, `v2.js`, `metrics.js`, `fonts/` | Новий дизайн (друга версія) і його показники; стилі лише під `html[data-design="2"]`, класичний вигляд не чіпати |
| `site.config.js`, `profile.js` | Профіль: чий сайт, види спорту, пояс, слоти. Нові сторінки беруть назву, репозиторій і види лише з `PROF` |
| `charts.js` | Усі графіки: `CH.draw` / `CH.def`, докладне вікно на весь екран |
| `mode.js`, `demo.js`, `layer.js` | Демо й локальний режим; шар даних (імпорт, злиття, дорахунок) |
| `connect.html`, `connect.js`, `files.js`, `start.html`, `start.js`, `endurance.js` | Підключення й імпорт файлів, майстер нового сайту, біг і плавання |
| `sw.js` | Service worker: офлайн-копія, черги записів |
| `scripts/fetch.py` | Збір даних intervals.icu + Garmin Personal API, шифрування |
| `scripts/siteconf.py`, `scripts/sources.py`, `scripts/connect.py` | Профіль для Python; Strava, Oura, WHOOP, Polar, Withings, Hevy, таблиця; завершення входу (`connect.yml`) |
| `scripts/gate.py` | Рішення, чи запускати збір у слоті (23:00 / 10:00 / повтор 12:00) |
| `scripts/ics.py`, `scripts/plan_events.py` | Календар-підписка `data/calendar.ics`, події плану |
| `scripts/apps_script.gs` | Apps Script: точний запуск workflow і синхронізація Google Calendar |
| `scripts/bump.py` | Додає `?v=` до локальних js/css у HTML (скидає кеш) |
| `scripts/new_keys.py` | Нова пара ключів, якщо втрачено пароль |
| `.github/workflows/update.yml` | Оновлення даних і коміт у `data/` |
| `data/` | Дані: `*.enc` зашифровані; `status.json`, `events.json`, `rankings_ride.json`, `calendar.ics` відкриті |
| Гілка `journal` | `planned.json` (план) і `logs.json` (силовий журнал, зашифрований) — пише сайт |
| `ROLLBACK.md` | Реєстр змін і гілок відкату `revert/NN-…` |
| `docs/project-context.md` | Ухвалені рішення, розклад, обмеження хмари, звітність — **прочитай першим** |

## Правила роботи

1. **Одна зміна — один коміт + гілка відкату.** Кожен пункт змін: окремий коміт і гілка `revert/NN-назва`, що його відкочує, перевірена на всіх сторінках; рядок у таблиці `ROLLBACK.md`. Гілки відкату містять лише код.
2. Робота ведеться в гілці. **У `main` (= публікація сайту) — лише на команду Назара «пуш».** Перед пушем: `git fetch --depth=50 origin main` і rebase, бо workflow щодня комітить у `data/`.
3. **Перед кожним комітом із кодом сайту:** `python scripts/bump.py`; якщо змінився перелік файлів чи логіка кешу — оновити `VERSION` у `sw.js`.
4. `data/` і гілку `journal` руками не редагувати: їх пишуть workflow і сайт.
5. Не ламати: шифрування (AES-256-GCM + RSA-OAEP, `pubkey.json`/`keyring.json`), офлайн-черги (`td_pending_logs`, `td_planned_queue`), назви ефектів у `workout.js`, `id` у `exercises.js` (не міняти після першого запису).
6. Верстка — для iPhone (ширина 390 px) у першу чергу.
7. Секрети (`INTERVALS_API_KEY`, `INTERVALS_ATHLETE_ID`, `GARMIN_PERSONAL_API_KEY`, `GCAL_SECRET`) лише в GitHub Secrets; нікуди їх не виводити.
8. Перед комітом — сабагент `reviewer`; після змін у `scripts/` — ще `pipeline-checker`.
9. Код пише Claude; Назар ухвалює рішення й перевіряє. Пояснюй зміни коротко й по суті.

## Особисті дані в хмарі

Хмарні треди не можуть розшифрувати `data/*.enc` (ключ відкривається лише паролем у браузері). Для аналізу тренувань Назар вставляє текст експорту для ШІ з сайту (Налаштування / Планер → експорт) — див. скіл `weekly-training-review`.
