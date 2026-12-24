"""Завершує вхід у сервіс (Strava, Oura, WHOOP, Polar, Withings): міняє одноразовий код на токени й кладе їх у data/state.enc.

Запускає workflow connect.yml зі сторінки «Підключення». Код читається з файла події, а не з аргументів,
і маскується, щоб не потрапити в публічний журнал запуску.
"""
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sources  # noqa: E402
import siteconf  # noqa: E402


def main() -> int:
    inp = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8")).get("inputs") or {}
    src, code, redirect = (inp.get(k) or "" for k in ("service", "code", "redirect"))
    if code:
        print(f"::add-mask::{re.sub(chr(10) + '|' + chr(13), '', code)}")
    if not (src in sources.SOURCES and sources.SOURCES[src][2]):
        print("::error::Невідомий сервіс"); return 1
    if redirect != siteconf.SITE_URL + "connect.html":
        print("::error::Адреса повернення не належить цьому сайту"); return 1
    name, need, _ = sources.SOURCES[src]
    miss = [n for n in need if not sources.env(n)]
    if miss:
        print(f"::error::{name}: немає секретів {', '.join(miss)}"); return 1
    try:
        sources.exchange(src, code, redirect)
    except sources.SourceError as e:
        print(f"::error::{name}: {e}"); return 1
    except Exception as e:
        print(f"::error::{name}: {type(e).__name__}"); return 1
    print(f"{name}: підключено"); return 0


if __name__ == "__main__":
    sys.exit(main())
