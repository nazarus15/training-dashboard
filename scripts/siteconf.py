"""Профіль сайту для скриптів: site.config.js + «profile» із settings.json (гілка journal, картка «Профіль» на сайті).

REPO береться з GITHUB_REPOSITORY, тож копія сайту в іншому акаунті працює зі своїми даними без змін коду.
"""
import json
import os
import re
from pathlib import Path
from zoneinfo import ZoneInfo

import urllib.request

ROOT = Path(__file__).resolve().parent.parent
_src = (ROOT / "site.config.js").read_text(encoding="utf-8")
SITE = json.loads(_src[_src.index("self.SITE = ") + len("self.SITE = "):].rstrip().rstrip(";"))
OWNER_REPO = SITE["repo"]
REPO = os.environ.get("GITHUB_REPOSITORY") or OWNER_REPO
RAW = f"https://raw.githubusercontent.com/{REPO}/journal/"
_u, _r = REPO.split("/", 1)
SITE_URL = f"https://{_u}.github.io/" + ("" if _r.lower() == f"{_u}.github.io".lower() else _r + "/")


def _settings() -> dict:
    try:
        with urllib.request.urlopen(RAW + "settings.json", timeout=15) as r:
            j = json.loads(r.read().decode("utf-8"))
        return j if isinstance(j, dict) else {}
    except Exception:  # гілки ще немає або немає зв'язку — вистачить site.config.js
        return {}


SETTINGS = _settings()
_p = SETTINGS.get("profile") or {}
PROFILE = {**SITE, **_p, "mat": {**SITE.get("mat", {}), **(_p.get("mat") or {})}, "slots": {**SITE.get("slots", {}), **(_p.get("slots") or {})}}
try:
    TZ = ZoneInfo(PROFILE["tz"])
except Exception:
    TZ = ZoneInfo("Europe/Kyiv")


def slots() -> tuple:
    """(вечір, ранок, повтор) — цілі години, ранок < повтор < вечір; інакше типові 23 / 10 / 12."""
    try:
        e, m, r = (int(PROFILE["slots"][k]) for k in ("evening", "morning", "retry"))
        if 0 < m < r < e <= 23:
            return e, m, r
    except Exception:
        pass
    return 23, 10, 12


MAT = PROFILE["mat"].get("name") or "БЖЖ"
try:
    MAT_RX = re.compile(PROFILE["mat"].get("match") or r"(?!)", re.I)
except re.error:
    MAT_RX = re.compile(re.escape(PROFILE["mat"]["match"]), re.I)
