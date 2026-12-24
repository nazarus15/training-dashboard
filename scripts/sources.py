"""Прямі джерела даних, крім intervals.icu і Garmin: Strava, Oura, WHOOP, Polar, Withings, Hevy і власна таблиця за адресою.

Кожне джерело вмикається своїми секретами GitHub (таблиця SOURCES) і повертає однакову форму:
  {"activities": [{date, type, name, moving, …}], "wellness": {"РРРР-ММ-ДД": {hrv, rhr, sleepSecs, …}}}
Збій одного джерела не зупиняє інші.

data/state.enc — пам'ять між запусками: токени OAuth (у Strava, Oura, WHOOP, Withings вони одноразові) і накопичені дані
(Polar, наприклад, віддає лише 30 днів). Зашифровано AES-256-GCM ключем із секрету STATE_KEY; без нього джерела з OAuth не працюють.
Написано за публічною документацією сервісів і перевірено на вигаданих відповідях, не на справжніх акаунтах.
"""
from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
STATE = ROOT / "data" / "state.enc"
env = lambda k: (os.environ.get(k) or "").strip()

# назва, секрети, адреса обміну токена
SOURCES = {
    "strava": ("Strava", ("STRAVA_CLIENT_ID", "STRAVA_CLIENT_SECRET"), "https://www.strava.com/oauth/token"),
    "oura": ("Oura", ("OURA_CLIENT_ID", "OURA_CLIENT_SECRET"), "https://api.ouraring.com/oauth/token"),
    "whoop": ("WHOOP", ("WHOOP_CLIENT_ID", "WHOOP_CLIENT_SECRET"), "https://api.prod.whoop.com/oauth/oauth2/token"),
    "polar": ("Polar", ("POLAR_CLIENT_ID", "POLAR_CLIENT_SECRET"), "https://polarremote.com/v2/oauth2/token"),
    "withings": ("Withings", ("WITHINGS_CLIENT_ID", "WITHINGS_CLIENT_SECRET"), "https://wbsapi.withings.net/v2/oauth2"),
    "hevy": ("Hevy", ("HEVY_API_KEY",), None),
    "custom": ("Власна таблиця", ("CUSTOM_URL",), None),
}
STRAVA_API = env("STRAVA_API_BASE") or "https://www.strava.com/api/v3"


# ---------------------------------------------------------------- стан
def _key() -> bool:
    return len(env("STATE_KEY")) >= 20


def _aes(salt: bytes) -> bytes:
    # файл публічний, тому підбір секрету має бути дорогим
    return hashlib.scrypt(env("STATE_KEY").encode(), salt=salt, n=2 ** 15, r=8, p=1, maxmem=2 ** 26, dklen=32)


def load_state() -> dict:
    if not STATE.exists() or not _key():
        return {}
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    j = json.loads(STATE.read_text(encoding="utf-8"))
    try:
        return json.loads(AESGCM(_aes(base64.b64decode(j["salt"]))).decrypt(base64.b64decode(j["iv"]), base64.b64decode(j["ct"]), None))
    except Exception:
        raise RuntimeError("STATE_KEY не підходить до data/state.enc. Поверни старий секрет; якщо він втрачений, видали файл data/state.enc і підключи сервіси знову")


def save_state(st: dict) -> None:
    if not _key():
        return
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    iv, salt = os.urandom(12), os.urandom(16)
    ct = AESGCM(_aes(salt)).encrypt(iv, json.dumps(st, ensure_ascii=False, separators=(",", ":")).encode(), None)
    STATE.parent.mkdir(exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps({"v": 1, "salt": base64.b64encode(salt).decode(), "iv": base64.b64encode(iv).decode(), "ct": base64.b64encode(ct).decode()}), encoding="utf-8")
    tmp.replace(STATE)


# ---------------------------------------------------------------- OAuth
class SourceError(Exception):
    """Текст показується на сайті: без токенів, адрес з параметрами й тіла відповіді."""


def _token(src: str, grant: dict) -> dict:
    cid, sec, url = env(SOURCES[src][1][0]), env(SOURCES[src][1][1]), SOURCES[src][2]
    data, auth = {**grant, "client_id": cid, "client_secret": sec}, None
    if src == "polar":
        data, auth = dict(grant), (cid, sec)
    if src == "withings":
        data["action"] = "requesttoken"
    r = requests.post(url, data=data, auth=auth, headers={"Accept": "application/json"}, timeout=30)
    if not r.ok:
        raise SourceError(f"сервіс відмовив у токені (HTTP {r.status_code}). Перевір Client ID і Secret та підключи сервіс знову")
    j = r.json()
    if src == "withings":
        if j.get("status") != 0:
            raise SourceError(f"сервіс відмовив у токені (код {j.get('status')}). Підключи його знову")
        j = j.get("body") or {}
    if not j.get("access_token"):
        raise SourceError("сервіс не повернув токен. Підключи його знову")
    exp = j.get("expires_in")
    return {"access": j["access_token"], "refresh": j.get("refresh_token") or grant.get("refresh_token"),
            "until": int(time.time()) + int(exp) if exp else None, "user": j.get("x_user_id") or j.get("userid")}


def exchange(src: str, code: str, redirect: str) -> None:
    """Код входу → токени (scripts/connect.py)."""
    if not _key():
        raise SourceError("немає секрету STATE_KEY (щонайменше 20 символів)")
    try:
        st = load_state()
    except RuntimeError as e:  # не перезаписуємо: там токени й дані інших сервісів
        raise SourceError(str(e))
    tok = _token(src, {"grant_type": "authorization_code", "code": code, "redirect_uri": redirect})
    st.setdefault("tokens", {})[src] = tok
    save_state(st)
    if src == "polar":  # без реєстрації користувача AccessLink не віддає даних; 409 — уже зареєстрований
        r = requests.post("https://www.polaraccesslink.com/v3/users", json={"member-id": f"forma-{tok['user']}"},
                          headers={"Authorization": f"Bearer {tok['access']}", "Accept": "application/json"}, timeout=30)
        if not r.ok and r.status_code != 409:
            raise SourceError(f"Polar не зареєстрував користувача (HTTP {r.status_code})")


def access(src: str, st: dict) -> dict:
    tok = (st.get("tokens") or {}).get(src)
    if not tok:
        raise SourceError("ключі є, але вхід ще не виконано: сайт → «Підключення»")
    if tok.get("until") and tok["until"] - time.time() < 600:
        if not tok.get("refresh"):
            raise SourceError("термін доступу минув, підключи сервіс знову")
        new = _token(src, {"grant_type": "refresh_token", "refresh_token": tok["refresh"]})
        new["user"] = new.get("user") or tok.get("user")
        st["tokens"][src] = tok = new
        save_state(st)  # одразу: старий refresh-токен уже недійсний
    return tok


def _get(url: str, headers: dict, params=None):
    for i in range(3):
        r = requests.get(url, headers={"Accept": "application/json", **headers}, params=params, timeout=45)
        if r.status_code == 429 and i < 2:
            time.sleep(min(int(r.headers.get("Retry-After") or 5), 30))
            continue
        break
    if r.status_code == 204:
        return {}
    if r.status_code in (401, 403):
        raise SourceError(f"немає доступу (HTTP {r.status_code}). Перевір ключ або підключи сервіс знову")
    if not r.ok:
        raise SourceError(f"HTTP {r.status_code}")
    return r.json()


# ---------------------------------------------------------------- дрібниці
def _dt(s) -> datetime:
    d = datetime.fromtimestamp(s, tz=timezone.utc) if isinstance(s, (int, float)) else datetime.fromisoformat(re.sub(r"\.\d+", "", str(s)).replace("Z", "+00:00"))
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


_i = lambda v: None if v in (None, "") else round(float(v))
_f = lambda v, n=1: None if v in (None, "") else round(float(v), n)
_clean = lambda d: {k: v for k, v in d.items() if v is not None}


def kind(name: str) -> str:
    """Назва виду в сервісі → тип у стилі intervals.icu, який розуміє сайт."""
    s = re.sub(r"[_-]", " ", str(name or "")).lower()
    for rx, t in ((r"virtual|indoor ?(cycl|bik|ride)|spinning", "VirtualRide"), (r"cycl|bik|ride", "Ride"), (r"run|jog", "Run"), (r"swim", "Swim"),
                  (r"strength|weight|functional", "WeightTraining"), (r"martial|jiu|box|wrestl|judo|karate", "MartialArts"), (r"hik|mountaineer", "Hike"),
                  (r"walk", "Walk"), (r"paddl", "StandUpPaddling"), (r"kayak|canoe", "Kayaking"), (r"row", "Rowing"), (r"ski", "NordicSki")):
        if re.search(rx, s):
            return t
    return "Workout"


# ---------------------------------------------------------------- джерела: fn(tz, since, tok) → {"activities", "wellness"}
def strava(tz, since: date, tok):
    out, page = [], 1
    after = int(datetime(since.year, since.month, since.day, tzinfo=tz).timestamp())
    while page <= 15:
        L = _get(f"{STRAVA_API}/athlete/activities", {"Authorization": f"Bearer {tok['access']}"}, {"after": after, "per_page": 200, "page": page})
        for a in L:
            pw = bool(a.get("device_watts"))  # без вимірювача Strava показує власну оцінку ватів — її не беремо
            out.append(_clean({"id": f"s{a['id']}", "date": _dt(a["start_date"]).astimezone(tz).strftime("%Y-%m-%dT%H:%M"), "type": a.get("sport_type") or a.get("type"),
                               "name": a.get("name"), "moving": a.get("moving_time"), "distKm": _f(a["distance"] / 1000) if a.get("distance") else None,
                               "avgHr": _i(a.get("average_heartrate")), "maxHr": _i(a.get("max_heartrate")), "avgW": _i(a.get("average_watts")) if pw else None,
                               "np": _i(a.get("weighted_average_watts")) if pw else None, "cadence": _i(a.get("average_cadence")), "elev": _i(a.get("total_elevation_gain")),
                               "kj": _i(a.get("kilojoules")) if pw else None, "trainer": a.get("trainer"), "device": "Strava"}))
        if len(L) < 200:
            break
        page += 1
    return {"activities": out, "wellness": {}}


def oura(tz, since, tok):
    H, W, acts = {"Authorization": f"Bearer {tok['access']}"}, {}, []
    today = datetime.now(tz).date()

    def pages(name):
        nxt, n = None, 0
        while n < 40:
            p = {"start_date": since.isoformat(), "end_date": (today + timedelta(days=1)).isoformat(), **({"next_token": nxt} if nxt else {})}
            j = _get(f"https://api.ouraring.com/v2/usercollection/{name}", H, p)
            yield from j.get("data") or []
            nxt, n = j.get("next_token"), n + 1
            if not nxt:
                return
    for s in pages("sleep"):
        r = W.setdefault(s["day"], {})
        if s.get("type", "long_sleep") != "long_sleep" or (r.get("sleepSecs") or 0) > (s.get("total_sleep_duration") or 0):
            continue
        r.update(_clean({"sleepSecs": s.get("total_sleep_duration"), "deep": s.get("deep_sleep_duration"), "light": s.get("light_sleep_duration"), "rem": s.get("rem_sleep_duration"),
                         "awake": s.get("awake_time"), "hrv": _i(s.get("average_hrv")), "rhr": _i(s.get("lowest_heart_rate")), "resp": _f(s.get("average_breath"))}))
    for name, fld, key in (("daily_sleep", "score", "sleepScore"), ("daily_readiness", "score", "readiness"), ("daily_activity", "steps", "steps")):
        for s in pages(name):
            if s.get(fld) is not None:
                W.setdefault(s["day"], {})[key] = s[fld]
    for w in pages("workout"):
        a, b = _dt(w["start_datetime"]), _dt(w["end_datetime"])
        acts.append(_clean({"id": f"o{w['id']}", "date": a.astimezone(tz).strftime("%Y-%m-%dT%H:%M"), "type": kind(w.get("activity")), "name": w.get("label") or w.get("activity"),
                            "moving": int((b - a).total_seconds()), "distKm": _f(w["distance"] / 1000) if w.get("distance") else None, "kcal": _i(w.get("calories")), "device": "Oura"}))
    return {"activities": acts, "wellness": W}


def whoop(tz, since, tok):
    H, W, acts = {"Authorization": f"Bearer {tok['access']}"}, {}, []
    start = datetime(since.year, since.month, since.day, tzinfo=tz).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")

    def pages(path):
        nxt, n = None, 0
        while n < 60:
            j = _get(f"https://api.prod.whoop.com/developer/v2/{path}", H, {"start": start, "limit": 25, **({"nextToken": nxt} if nxt else {})})
            yield from (r for r in j.get("records") or [] if r.get("score"))
            nxt, n = j.get("next_token"), n + 1
            if not nxt:
                return
    day = {}  # id сну → день пробудження: відновлення прив'язане до сну
    ms = lambda v: None if v is None else round(v / 1000)
    for s in pages("activity/sleep"):
        d = _dt(s["end"]).astimezone(tz).date().isoformat()
        day[s.get("id")] = d
        if s.get("nap"):
            continue
        g, sc = s["score"].get("stage_summary") or {}, s["score"]
        L = [g.get(f"total_{k}_milli") for k in ("slow_wave_sleep_time", "light_sleep_time", "rem_sleep_time")]
        W.setdefault(d, {}).update(_clean({"sleepSecs": ms(sum(x or 0 for x in L)) or None, "deep": ms(L[0]), "light": ms(L[1]), "rem": ms(L[2]), "awake": ms(g.get("total_awake_time_milli")),
                                           "sleepScore": _i(sc.get("sleep_performance_percentage")), "resp": _f(sc.get("respiratory_rate"))}))
    for r in pages("recovery"):
        d = day.get(r.get("sleep_id")) or _dt(r["created_at"]).astimezone(tz).date().isoformat()
        s = r["score"]
        W.setdefault(d, {}).update(_clean({"readiness": _i(s.get("recovery_score")), "rhr": _i(s.get("resting_heart_rate")), "hrv": _i(s.get("hrv_rmssd_milli")), "spo2": _i(s.get("spo2_percentage"))}))
    for w in pages("activity/workout"):
        a, b, s = _dt(w["start"]), _dt(w["end"]), w["score"]
        acts.append(_clean({"id": f"w{w['id']}", "date": a.astimezone(tz).strftime("%Y-%m-%dT%H:%M"), "type": kind(w.get("sport_name")), "name": str(w.get("sport_name") or "Тренування").capitalize(),
                            "moving": int((b - a).total_seconds()), "avgHr": _i(s.get("average_heart_rate")), "maxHr": _i(s.get("max_heart_rate")),
                            "distKm": _f(s["distance_meter"] / 1000) if s.get("distance_meter") else None, "elev": _i(s.get("altitude_gain_meter")),
                            "kcal": _i(s["kilojoule"] / 4.184) if s.get("kilojoule") else None, "device": "WHOOP"}))
    return {"activities": acts, "wellness": W}


def polar(tz, since, tok):
    H, W, acts, B = {"Authorization": f"Bearer {tok['access']}"}, {}, [], "https://www.polaraccesslink.com/v3"
    E = _get(f"{B}/exercises", H)
    for e in E if isinstance(E, list) else []:
        m = re.match(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$", e.get("duration") or "")
        if not m or not e.get("start_time"):
            continue
        hr, sp = e.get("heart_rate") or {}, e.get("detailed_sport_info") or e.get("sport")
        acts.append(_clean({"id": f"p{e['id']}", "date": e["start_time"][:16], "type": kind(sp), "name": str(sp or "Тренування").replace("_", " ").capitalize(),
                            "moving": round(int(m[1] or 0) * 3600 + int(m[2] or 0) * 60 + float(m[3] or 0)), "distKm": _f(e["distance"] / 1000) if e.get("distance") else None,
                            "avgHr": _i(hr.get("average")), "maxHr": _i(hr.get("maximum")), "kcal": _i(e.get("calories")), "device": e.get("device") or "Polar"}))
    for n in _get(f"{B}/users/sleep", H).get("nights") or []:
        d, l, r = n.get("deep_sleep"), n.get("light_sleep"), n.get("rem_sleep")
        W.setdefault(n["date"], {}).update(_clean({"sleepSecs": (d or 0) + (l or 0) + (r or 0) or None, "deep": d, "light": l, "rem": r, "awake": n.get("total_interruption_duration"), "sleepScore": n.get("sleep_score")}))
    for n in _get(f"{B}/users/nightly-recharge", H).get("recharges") or []:
        W.setdefault(n["date"], {}).update(_clean({"hrv": _i(n.get("heart_rate_variability_avg")), "rhr": _i(n.get("heart_rate_avg")), "resp": _f(n.get("breathing_rate_avg"))}))
    return {"activities": acts, "wellness": W}


def withings(tz, since, tok):
    H, W, B = {"Authorization": f"Bearer {tok['access']}"}, {}, "https://wbsapi.withings.net"
    today = datetime.now(tz).date()

    def pages(path, key, **p):
        off, n = None, 0
        while n < 30:
            j = _get(B + path, H, {**p, **({"offset": off} if off else {})})
            if j.get("status") != 0:
                raise SourceError(f"помилка Withings, код {j.get('status')}")
            b = j.get("body") or {}
            yield from b.get(key) or []
            off, n = b.get("offset"), n + 1
            if not b.get("more"):
                return
    for g in sorted(pages("/measure", "measuregrps", action="getmeas", meastypes="1", category=1, startdate=int(datetime(since.year, since.month, since.day, tzinfo=tz).timestamp()),
                          enddate=int(time.time())), key=lambda x: -x["date"]):
        for m in g.get("measures") or []:
            if m.get("type") == 1:  # перше зважування дня має перевагу, тому йдемо від пізніших до ранніх
                W.setdefault(_dt(g["date"]).astimezone(tz).date().isoformat(), {})["weight"] = round(m["value"] * 10 ** m["unit"], 1)
    # один запит сну охоплює до пів року
    a = since
    while a <= today:
        b = min(a + timedelta(days=150), today)
        for s in pages("/v2/sleep", "series", action="getsummary", startdateymd=a.isoformat(), enddateymd=b.isoformat(),
                       data_fields="total_sleep_time,deepsleepduration,lightsleepduration,remsleepduration,wakeupduration,hr_min,rr_average,sleep_score"):
            d = s.get("data") or {}
            W.setdefault(s["date"], {}).update(_clean({"sleepSecs": d.get("total_sleep_time"), "deep": d.get("deepsleepduration"), "light": d.get("lightsleepduration"), "rem": d.get("remsleepduration"),
                                                       "awake": d.get("wakeupduration"), "rhr": _i(d.get("hr_min")), "resp": _f(d.get("rr_average")), "sleepScore": d.get("sleep_score")}))
        for s in pages("/v2/measure", "activities", action="getactivity", startdateymd=a.isoformat(), enddateymd=b.isoformat(), data_fields="steps"):
            if s.get("steps"):
                W.setdefault(s["date"], {})["steps"] = s["steps"]
        a = b + timedelta(days=1)
    return {"activities": [], "wellness": W}


def hevy(tz, since, tok):
    out, page = [], 1
    while page <= 60:
        j = _get("https://api.hevyapp.com/v1/workouts", {"api-key": env("HEVY_API_KEY")}, {"page": page, "pageSize": 10})
        L = j.get("workouts") or []
        for w in L:
            a, b = _dt(w["start_time"]), _dt(w["end_time"])
            out.append({"id": f"h{w['id']}", "date": a.astimezone(tz).strftime("%Y-%m-%dT%H:%M"), "type": "WeightTraining", "name": w.get("title") or "Силове", "moving": int((b - a).total_seconds()), "device": "Hevy"})
        if not L or page >= (j.get("page_count") or 1) or out[-1]["date"][:10] < since.isoformat():
            break
        page += 1
    return {"activities": out, "wellness": {}}


WELL_RX = (("weight", r"weight|вага|маса"), ("hrv", r".*(hrv|rmssd)"), ("rhr", r".*(rhr|resting|спокою)"), ("sleepScore", r"sleep.*score|оцінка.*сн"), ("sleepSecs", r"(total )?sleep|сон"),
           ("steps", r".*(step|крок)"), ("readiness", r"readiness|готовн"), ("resp", r".*(respirat|дихан)"), ("spo2", r".*(spo|сатурац)"), ("stress", r".*(stress|стрес)"))


def custom(tz, since, tok):
    """CSV (наприклад, опублікована Google Таблиця) або JSON-список рядків: колонка date/дата і показники."""
    r = requests.get(env("CUSTOM_URL"), timeout=45)
    if not r.ok:
        raise SourceError(f"таблиця недоступна (HTTP {r.status_code})")
    if len(r.content) > 5_000_000:
        raise SourceError("таблиця більша за 5 МБ")
    t = r.content.decode("utf-8-sig", "replace")
    if t.lstrip()[:1] in "[{":
        j = json.loads(t)
        rows = j if isinstance(j, list) else j.get("rows") or j.get("data") or []
    else:
        head = t.split("\n", 1)[0]
        rows = list(csv.DictReader(io.StringIO(t), delimiter=max(",;\t", key=head.count)))
    W = {}
    for row in rows:
        row = {str(k).strip().lower(): v for k, v in row.items() if k}
        ds = next((str(v) for k, v in row.items() if re.match(r"date|дата|day|день", k)), "")
        m, m2 = re.match(r"(\d{4})-(\d\d?)-(\d\d?)", ds), re.match(r"(\d\d?)\.(\d\d?)\.(\d{4})", ds)
        if not (m or m2):
            continue
        y, mo, d = map(int, m.groups() if m else reversed(m2.groups()))
        try:
            key = date(y, mo, d).isoformat()
        except ValueError:
            continue
        used, o = set(), {}
        for f, rx in WELL_RX:
            col = next((k for k in row if k not in used and re.match(rx, k)), None)
            if not col:
                continue
            used.add(col)
            v = str(row[col] or "").strip().replace("\u00a0", "").replace(" ", "").replace(",", ".")
            if f == "sleepSecs" and re.match(r"^\d+:\d\d(:\d\d)?$", v):
                p = [int(x) for x in v.split(":")]
                o[f] = p[0] * 3600 + p[1] * 60
                continue
            try:
                n = float(v)
            except ValueError:
                continue
            if f == "sleepSecs":  # години, хвилини або секунди
                n *= 3600 if n <= 16 else 60 if n <= 1000 else 1
            if n > 0:
                o[f] = round(n, 1) if f == "weight" else round(n)
        if o:
            W[key] = o
    if not W:
        raise SourceError("у таблиці не знайшов дати з показниками")
    return {"activities": [], "wellness": W}


FN = {"strava": strava, "oura": oura, "whoop": whoop, "polar": polar, "withings": withings, "hevy": hevy, "custom": custom}


# ---------------------------------------------------------------- запуск і злиття
def configured() -> list:
    return [k for k, (_, need, _u) in SOURCES.items() if all(env(n) for n in need)]


def collect(tz, days: int, log=print) -> tuple:
    """Опитати ввімкнені джерела. Повертає (статуси, накопичені дані {src: {...}})."""
    todo = configured()
    if not todo:
        return {}, {}
    out = {}
    try:
        st = load_state()
    except Exception as e:
        return {k: {"name": SOURCES[k][0], "ok": False, "error": str(e), "parts": {}} for k in todo}, {}
    store = st.setdefault("store", {})
    for k in todo:
        name, _, oauth = SOURCES[k]
        s = out[k] = {"name": name, "ok": False, "error": None, "parts": {}}
        had = store.get(k) or {"activities": [], "wellness": {}}
        # перший раз — уся історія, далі останні 30 днів (сервіси доуточнюють недавні записи)
        since = datetime.now(tz).date() - timedelta(days=30 if had["activities"] or had["wellness"] else days)
        try:
            if oauth and not _key():
                raise SourceError("немає секрету STATE_KEY (щонайменше 20 символів)")
            new = FN[k](tz, since, access(k, st) if oauth else None)
            ids = {a["id"]: a for a in had["activities"]}
            ids.update({a["id"]: a for a in new["activities"]})
            W = {**had["wellness"]}
            for d, r in new["wellness"].items():
                if r:
                    W[d] = {**W.get(d, {}), **r}
            store[k] = {"activities": sorted(ids.values(), key=lambda a: a["date"]), "wellness": W}
            s.update(ok=True, dataDate=max([*W, *[a["date"][:10] for a in ids.values()]], default=None))
            s["parts"] = {"activities": f"ok ({len(ids)} записів)", "wellness": f"ok ({len(W)} днів)"}
        except SourceError as e:
            s["error"] = str(e)
        except Exception as e:  # тіло винятку requests може містити адресу з токеном — показуємо лише тип
            s["error"] = f"не вдалося отримати дані ({type(e).__name__})"
        log(f"{name}: {'ok' if s['ok'] else s['error']}")
    save_state(st)
    return out, {k: store[k] for k in todo if k in store}


_MIN = lambda s: datetime.fromisoformat(s[:16]).timestamp() / 60
_SP = lambda t: "bike" if re.search(r"Ride$|Cyclocross", t or "") else "str" if re.search(r"Strength|WeightTraining|Crossfit", t or "") else next((x for x in ("Run", "Swim", "Walk", "Hike", "Row") if x in (t or "")), "?")


def same(a: dict, b: dict) -> bool:
    """Одне тренування з двох джерел (те саме правило, що й у layer.js)."""
    ka, kb = _SP(a.get("type")), _SP(b.get("type"))
    if ka != kb and "?" not in (ka, kb):
        return False
    s1, s2, d1, d2 = _MIN(a["date"]), _MIN(b["date"]), (a.get("moving") or 0) / 60, (b.get("moving") or 0) / 60
    return abs(s1 - s2) < 10 or (min(d1, d2) > 5 and min(s1 + d1, s2 + d2) - max(s1, s2) > min(d1, d2) * .5)


def merge(table: dict | None, cols: list, extra: list, key=None) -> dict:
    """Дописати рядки джерел у таблицю {cols, rows}. Наявні значення не змінюються, заповнюються лише порожні."""
    rows = [dict(zip(table["cols"], r)) for r in table["rows"]] if table else []
    allc = list(table["cols"]) if table else list(cols)
    byday = {}
    for r in rows:
        byday.setdefault(r["date"][:10], []).append(r)
    for e in extra:
        d = e["date"][:10]
        near = [d] if key else [(date.fromisoformat(d) + timedelta(days=k)).isoformat() for k in (0, -1, 1)]
        hit = next((r for x in near for r in byday.get(x, []) if key or same(r, e)), None)
        if hit:
            for k, v in e.items():
                if hit.get(k) in (None, ""):
                    hit[k] = v
        else:
            n = dict(e)
            rows.append(n)
            byday.setdefault(d, []).append(n)
        allc += [k for k in e if k not in allc]
    rows.sort(key=lambda r: r["date"])
    return {"cols": allc, "rows": [[r.get(c) for c in allc] for r in rows], "src": "merged"}
