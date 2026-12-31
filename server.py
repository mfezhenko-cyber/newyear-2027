#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
2026 WRAPPED — игра-сопровождение новогоднего вечера.

Запуск:  python3 server.py
Большой экран (на ноутбуке):  http://localhost:8766/host
Гости (с телефонов):          http://<IP ноутбука>:8766   — QR-код на экране

Работает на стандартной библиотеке Python 3.8+, без интернета.
Если установлен пакет `anthropic` и есть доступ к Claude API, финальные тексты
напишет Claude; иначе — встроенные заготовки.
"""
import functools
import json
import mimetypes
import os
import random
import re
import socket
import statistics
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

try:  # необязательно: только для текстов финала
    import anthropic  # type: ignore
except Exception:  # noqa: BLE001
    anthropic = None

PORT = int(os.environ.get("PORT", "8766"))
ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(ROOT, "static")
MEDIA_DIR = os.path.join(ROOT, "media")
CONTENT_FILE = os.path.join(ROOT, "content.json")
STATE_FILE = os.path.join(ROOT, "state.json")
GUEST_DIR = os.path.join(ROOT, "фото гостей")  # снимки, которые гости прислали с телефонов: остаются только на этом ноутбуке
PHOTO_MAX = 12 * 1024 * 1024
AI_MODEL = os.environ.get("WRAPPED_MODEL", "claude-opus-5-5")

mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("application/javascript", ".js")

LOCK = threading.Condition()
FINALE_ID = "wrapped"
QUESTION_TYPES = {"majority", "quiz", "vote", "scale", "text", "month", "number", "task", "duo", "allocate", "choice", "recap",
                  "truth", "guess"}
SCORED = ("quiz", "truth", "guess")  # вопросы с правильным ответом: по ним считаются баллы раунда
MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август",
          "сентябрь", "октябрь", "ноябрь", "декабрь"]

FINALE_DEFAULTS = {
    "title": "Our Friendship Wrapped 2026",
    "tagline": "Six adults. Still kids at heart.",
    "outro": "The year we lived. The people we became. The memories we made. And everything that comes next.",
    "archetypes": {
        "nostalgia": {"title": "Хранители традиций",
                      "text": "Компания, у которой детство до сих пор лежит в кармане: оливье, мишура и «а помните…» — ваш общий язык."},
        "knowledge": {"title": "Клуб знатоков",
                      "text": "Вы знаете, какая фирма поздравляет с Новым годом и где делают селёдку для шубы. С такой компанией не страшна ни одна викторина."},
        "digital": {"title": "Цифровые археологи",
                    "text": "Ваши телефоны помнят всё, а вы умеете это найти. Галереи, скриншоты, переписки — ваша общая летопись."},
        "telepathy": {"title": "Телепаты",
                      "text": "Вы угадываете друг друга с полуслова: прогнозы большинства у вас сбываются подозрительно часто."},
        "hearts": {"title": "Большие сердца",
                   "text": "Вы пришли не за победой, а друг за другом. Слов, сказанных за вечер, хватит на целую книгу."},
        "surprise": {"title": "Шесть сюрпризов",
                     "text": "Вы очень разные — и именно поэтому с вами никогда не скучно. Никто не угадал, чем закончится этот вечер."},
    },
    "coupleTitles": {
        "high": {"title": "Одна волна", "text": "Совпадаете так часто, что впору подозревать общий мозг."},
        "mid": {"title": "Два полюса одного магнита", "text": "Где-то совпадаете, где-то спорите — и это делает вас интересными."},
        "low": {"title": "Противоположности притягиваются", "text": "Отвечаете по-разному почти на всё. Зато вместе знаете ответы на все вопросы."},
        "none": {"title": "История только начинается", "text": "Самые интересные совпадения у вас ещё впереди."},
    },
    "titles": {
        "archaeologist": "Главный цифровой археолог",
        "sumerian": "Почётный шумер",
        "expert2026": "Лучший знаток 2026 года",
        "prophet": "Самый точный прогнозист большинства",
        "voice": "Голос компании",
        "surprise": "Человек-сюрприз",
        "storyteller": "Хранитель историй",
        "quick": "Самый быстрый палец вечера",
        "quizzer": "Ходячая энциклопедия",
        "heart": "Душа компании",
    },
}

# ----------------------------------------------------------------- helpers


def plural(n, one, few, many):
    n = abs(int(n))
    if n % 10 == 1 and n % 100 != 11:
        return one
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return few
    return many


def gw(g, m, f):
    return f if g == "f" else m


def norm_text(v):
    return re.sub(r"\s+", " ", str(v).strip().lower()).strip(".!?")


def words(s):
    return len(re.findall(r"\w+", str(s)))


# ----------------------------------------------------------------- content

_content = {"data": None, "mtime": 0, "error": None}


def normalize(data):
    data.setdefault("title", "2026 WRAPPED")
    data.setdefault("subtitle", "The year we lived")
    data.setdefault("guests", [])
    data.setdefault("couples", [])
    data.setdefault("boxes", [])
    fin = dict(FINALE_DEFAULTS)
    for k, v in (data.get("finale") or {}).items():
        if isinstance(v, dict) and isinstance(fin.get(k), dict):
            merged = dict(fin[k])
            merged.update(v)
            fin[k] = merged
        else:
            fin[k] = v
    data["finale"] = fin
    for g in data["guests"]:
        g.setdefault("monogram", (g.get("name") or "?")[:1])
        g.setdefault("symbol", "✦")
        g.setdefault("avatar", "media/avatars/%s.jpg" % g["id"])
    for box in data["boxes"]:
        box.setdefault("steps", [])
        box.setdefault("kind", "game")
        for i, st in enumerate(box["steps"]):
            if st.get("type") in QUESTION_TYPES and not st.get("id"):
                st["id"] = "%s-%d" % (box["id"], i + 1)
            if st.get("type") == "truth":  # в файле true/false, внутри — номер варианта
                st["options"] = ["Правда", "Ложь"]
                st["answer"] = 0 if st.get("answer") else 1
    data["_guest"] = {g["id"]: g for g in data["guests"]}
    data["_couple"] = {c["id"]: c for c in data["couples"]}
    data["_box"] = {b["id"]: b for b in data["boxes"]}
    data["_partner"] = {}
    for c in data["couples"]:
        m = c.get("members") or []
        if len(m) == 2:
            data["_partner"][m[0]] = m[1]
            data["_partner"][m[1]] = m[0]
    q = {}
    for box in data["boxes"]:
        for st in box["steps"]:
            if st.get("type") in QUESTION_TYPES:
                q[st["id"]] = (box, st)
    data["_q"] = q
    return data


def load_content(force=False):
    try:
        mtime = os.path.getmtime(CONTENT_FILE)
    except OSError:
        _content["error"] = "Не найден content.json"
        if _content["data"] is None:
            _content["data"] = normalize({})
        return _content["data"]
    if force or mtime != _content["mtime"] or _content["data"] is None:
        try:
            with open(CONTENT_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            _content.update(data=normalize(data), mtime=mtime, error=None)
        except Exception as e:  # noqa: BLE001
            _content["mtime"] = mtime
            _content["error"] = "Ошибка в content.json: %s" % e
            if _content["data"] is None:
                _content["data"] = normalize({})
    return _content["data"]


def score_levels(box):
    conf = box.get("summary")
    return (conf.get("levels") if isinstance(conf, dict) else None) or []


def round_hosts(box):
    """Кто ведёт раунд и поэтому в нём не отвечает (поле without у коробки)."""
    return (box or {}).get("without") or []


def box_steps(box, data):
    """Шаги коробки: экран распаковки + шаги, personal/awards раскрываются по гостям."""
    out = [{"type": "intro"}]
    for st in box.get("steps", []):
        t = st.get("type")
        if t in ("personal", "awards"):
            for g in data["guests"]:
                s = dict(st)
                s["guest"] = g["id"]
                out.append(s)
        else:
            out.append(st)
    if score_levels(box):
        out.append({"type": "summary", "part": "score"})  # раунд на баллы: кто сколько набрал и какое звание
    elif box.get("summary"):  # в конце коробки: стена фото с результатами, потом титулы
        out += [{"type": "summary", "part": "wall"}, {"type": "summary", "part": "people"}]
    if box.get("cards"):  # личные карточки «2026 Margo’s Wrapped»: по экрану на каждого, кто хоть что-то ответил
        out += [{"type": "summary", "part": "card", "guest": g["id"]} for g in data["guests"] if card_answers(box, g["id"])]
    return out


def card_answers(box, gid):
    """Ответы гостя, из которых складывается его карточка: [(шаг, ответ)]."""
    out = []
    for st in box.get("steps", []):
        a = state["answers"].get(st.get("id"), {}).get(gid) if st.get("type") in ("recap", "scale") else None
        if a is not None:
            out.append((st, a))
    return out


def card_tabs(box):
    """Рубрики раунда с карточками: [[kicker, подпись на язычке папки]] — по ним красятся и экраны вопросов."""
    if not box.get("cards"):
        return []
    kinds = []
    for st in box.get("steps", []):
        if st.get("type") in ("recap", "scale") and st.get("kicker") not in kinds:
            kinds.append(st.get("kicker"))
    names = (box["cards"].get("tabs") if isinstance(box["cards"], dict) else None) or kinds
    return [[k, n] for k, n in zip(kinds, names)][:4]


def box_card(box, gid, data):
    """Личная карточка: три папки по рубрикам (kicker), в четвёртой — три слова, оценка и ожидание от нового года."""
    conf = box["cards"] if isinstance(box.get("cards"), dict) else {}
    kinds = []
    for st in box.get("steps", []):
        if st.get("type") in ("recap", "scale") and st.get("kicker") not in kinds:
            kinds.append(st.get("kicker"))
    out = {"guest": gid, "name": data["_guest"][gid].get("nameEn") or gid.capitalize(),
           "tabs": conf.get("tabs") or kinds[:4], "folders": [[], [], []]}
    for st, a in card_answers(box, gid):
        i, label = kinds.index(st.get("kicker")), st.get("short") or st.get("q", "")
        if st["type"] == "scale":
            out["score"] = {"v": a, "min": st.get("min", 0), "max": st.get("max", 10), "label": label}
        elif st.get("words"):
            out["words"] = {"label": label, "items": a.get("words") or []}
        else:
            x = {"label": label, "text": a.get("text", ""), "main": st.get("photo") == "main"}
            if photo_file(a.get("photo"), st["id"], gid):  # снимок могли убрать из папки руками
                x.update(photo=a["photo"], r=a.get("r") or 1)
            if x["text"] or x.get("photo"):
                if i < 3:
                    out["folders"][i].append(x)
                else:
                    out["wait"] = x
    return out


# ------------------------------------------------------------------- state

def fresh_state():
    return {"v": 1, "session": uuid.uuid4().hex[:8], "box": None, "step": 0, "phase": "ask",
            "players": {}, "answers": {}, "times": {}, "started": {}, "opened": [],
            "overlay": None, "gift": {"on": False, "open": []}, "ai": {"status": "idle"}}


state = fresh_state()
seen = {}


def load_state():
    global state
    if not os.path.exists(STATE_FILE):
        return
    try:
        with open(STATE_FILE, "r", encoding="utf-8") as f:
            s = json.load(f)
        base = fresh_state()
        base.update({k: s[k] for k in base if k in s})
        if base["ai"].get("status") == "pending":
            base["ai"] = {"status": "idle"}
        base["overlay"] = None
        state = base
        print("  ✓ Восстановлен прошлый прогресс (state.json). Начать с нуля: python3 server.py --reset")
    except Exception as e:  # noqa: BLE001
        print("  ⚠ Не удалось прочитать state.json: %s" % e)


def save_state():
    tmp = STATE_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False)
    os.replace(tmp, STATE_FILE)


def bump():
    state["v"] += 1
    try:
        save_state()
    except Exception as e:  # noqa: BLE001
        print("  ⚠ Не удалось сохранить state.json: %s" % e)
    LOCK.notify_all()


def cur_steps(data):
    if state["box"] == FINALE_ID:
        return finale_slides(data)
    box = data["_box"].get(state["box"])
    return box_steps(box, data) if box else []


def cur_step(data):
    steps = cur_steps(data)
    if not steps:
        return None, steps
    i = max(0, min(state["step"], len(steps) - 1))
    return steps[i], steps


# ----------------------------------------------------------------- results

def res_majority(st, ans, data):
    yes = [g for g, v in ans.items() if isinstance(v, dict) and v.get("self") is True]
    no = [g for g, v in ans.items() if isinstance(v, dict) and v.get("self") is False]
    n, y = len(yes) + len(no), len(yes)
    if st.get("exact"):
        correct = y
    else:
        correct = "more" if y * 2 > n else ("half" if y * 2 == n else "less")
    preds = {}
    for g, v in ans.items():
        if isinstance(v, dict) and v.get("pred") is not None:
            preds.setdefault(str(v.get("pred")), []).append(g)
    right = preds.get(str(correct), [])
    return {"yes": yes, "no": no, "n": n, "y": y, "pct": round(100 * y / n) if n else 0,
            "correct": correct, "right": right, "preds": preds}


def res_quiz(st, ans, data):
    opts = st.get("options") or []
    by = [[] for _ in opts]
    for g, v in ans.items():
        if isinstance(v, int) and 0 <= v < len(opts):
            by[v].append(g)
    a = st.get("answer")
    right = by[a] if isinstance(a, int) and 0 <= a < len(by) else []
    return {"by": by, "answer": a, "right": right, "n": sum(len(x) for x in by)}


def plain(s):
    """«Дзед-Барадзед» = «дзед барадзед» = «ДЗЕД БАРАДЗЕД»: сравниваем только буквы и цифры."""
    return re.sub(r"[\W_]+", "", str(s).lower().replace("ё", "е"))


def res_guess(st, ans, data):
    ok = {plain(x) for x in [st.get("answer", "")] + (st.get("accept") or [])}
    said = {g: v for g, v in ans.items() if isinstance(v, str)}
    return {"said": said, "answer": st.get("answer"), "right": [g for g, v in said.items() if plain(v) in ok], "n": len(said)}


def res_vote(st, ans, data):
    tally = {}
    for g, v in ans.items():
        if isinstance(v, str):
            tally.setdefault(v, []).append(g)
    order = sorted(tally.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    top = [k for k, v in order if order and len(v) == len(order[0][1])] if order else []
    return {"order": [{"id": k, "voters": v} for k, v in order], "top": top, "n": len(ans)}


def res_scale(st, ans, data):
    vals = [(g, v) for g, v in ans.items() if isinstance(v, (int, float))]
    avg = round(sum(v for _, v in vals) / len(vals), 1) if vals else None
    return {"vals": [{"g": g, "v": v} for g, v in sorted(vals, key=lambda x: x[1])], "avg": avg, "n": len(vals)}


def res_text(st, ans, data):
    items = [(g, v) for g, v in ans.items() if isinstance(v, str) and v.strip()]
    show = st.get("show", "anon")
    if show == "named":
        return {"show": show, "items": [{"g": g, "text": t} for g, t in items], "n": len(items)}
    if show == "hidden":
        return {"show": show, "items": [], "n": len(items)}
    texts = [t for _, t in items]
    random.Random(st.get("id", "")).shuffle(texts)
    return {"show": "anon", "items": [{"text": t} for t in texts], "n": len(items)}


def res_month(st, ans, data):
    by = {m: [] for m in range(1, 13)}
    for g, v in ans.items():
        if isinstance(v, int) and 1 <= v <= 12:
            by[v].append(g)
    a = st.get("answer")
    right, closest = [], []
    if isinstance(a, int):
        right = by.get(a, [])
        best = None
        for g, v in ans.items():
            if isinstance(v, int):
                d = abs(v - a)
                if best is None or d < best:
                    best, closest = d, [g]
                elif d == best:
                    closest.append(g)
    return {"by": {str(k): v for k, v in by.items()}, "answer": a, "right": right, "closest": closest, "n": len(ans)}


def res_number(st, ans, data):
    vals = [(g, float(v)) for g, v in ans.items() if isinstance(v, (int, float))]
    vals.sort(key=lambda x: -x[1])
    total = sum(v for _, v in vals)
    a = st.get("answer")
    closest = []
    if isinstance(a, (int, float)) and vals:
        best = min(abs(v - a) for _, v in vals)
        closest = [g for g, v in vals if abs(v - a) == best]
    return {"vals": [{"g": g, "v": v} for g, v in vals], "total": total,
            "avg": round(total / len(vals), 1) if vals else None, "answer": a, "closest": closest, "n": len(vals)}


def res_task(st, ans, data):
    fin = [(g, v) for g, v in ans.items() if isinstance(v, dict) and v.get("done")]
    fin.sort(key=lambda x: x[1].get("t", 1e9))
    return {"finishers": [{"g": g, "t": v.get("t"), "note": v.get("note", "")} for g, v in fin], "n": len(fin)}


def res_duo(st, ans, data):
    out = []
    for c in data["couples"]:
        m = c.get("members") or []
        if len(m) != 2:
            continue
        a, b = ans.get(m[0]), ans.get(m[1])
        match = a is not None and b is not None and norm_text(a) == norm_text(b)
        out.append({"couple": c["id"], "a": a, "b": b, "match": match})
    return {"pairs": out, "n": len(ans)}


def res_allocate(st, ans, data):
    opts = st.get("options") or []
    totals = [0] * len(opts)
    for g, v in ans.items():
        if isinstance(v, list):
            for i, x in enumerate(v[:len(opts)]):
                if isinstance(x, (int, float)):
                    totals[i] += x
    order = sorted(range(len(opts)), key=lambda i: -totals[i])
    return {"totals": totals, "order": order, "n": len(ans)}


def res_choice(st, ans, data):
    """Выбор из вариантов без правильного ответа: кто за что и что победило."""
    opts = st.get("options") or []
    by = [[] for _ in opts]
    for g, v in ans.items():
        if isinstance(v, int) and 0 <= v < len(opts):
            by[v].append(g)
    top = max([len(x) for x in by] or [0])
    return {"by": by, "n": sum(len(x) for x in by),
            "win": [i for i, x in enumerate(by) if top and len(x) == top]}


def res_recap(st, ans, data):
    """Итоги года: у каждого текст, фото или и то и другое. Порядок — как в списке гостей."""
    items = [dict(ans[g["id"]], g=g["id"]) for g in data["guests"] if isinstance(ans.get(g["id"]), dict)]
    return {"items": items, "n": len(items), "photos": sum(bool(x.get("photo")) for x in items)}


RESULTS = {"recap": res_recap, "majority": res_majority, "choice": res_choice, "quiz": res_quiz, "truth": res_quiz, "guess": res_guess, "vote": res_vote, "scale": res_scale, "text": res_text,
           "month": res_month, "number": res_number, "task": res_task, "duo": res_duo, "allocate": res_allocate}


def results_for(st, data):
    fn = RESULTS.get(st.get("type"))
    if not fn:
        return None
    return fn(st, state["answers"].get(st["id"], {}), data)


# ----------------------------------------------------------------- answers

def photo_file(name, qid, gid):
    """Путь к присланному фото, если это правда снимок этого гостя к этому вопросу."""
    m = re.match(r"^guests/(%s-%s-[0-9a-f]{8}-\d{2,3}\.jpg)$" % (re.escape(qid), re.escape(gid)), str(name or ""))
    p = os.path.join(GUEST_DIR, m.group(1)) if m else None
    return p if p and os.path.isfile(p) else None


def save_photo(qid, gid, ratio, blob):
    os.makedirs(GUEST_DIR, exist_ok=True)
    name = "%s-%s-%s-%d.jpg" % (qid, gid, uuid.uuid4().hex[:8], round(max(0.3, min(4.0, ratio)) * 100))
    with open(os.path.join(GUEST_DIR, name), "wb") as f:
        f.write(blob)
    return "guests/" + name


def drop_old_photos(qid, gid, keep):
    """Гость заменил или убрал снимок: прежние к этому вопросу больше не нужны."""
    rx = re.compile(r"^%s-%s-[0-9a-f]{8}-\d{2,3}\.jpg$" % (re.escape(qid), re.escape(gid)))
    for f in os.listdir(GUEST_DIR) if os.path.isdir(GUEST_DIR) else []:
        if rx.match(f) and "guests/" + f != keep:
            os.remove(os.path.join(GUEST_DIR, f))


def shelve_photos():
    """Игру начали с нуля: снимки не удаляем, а убираем в подпапку, чтобы пробные не смешались с праздничными."""
    old = [f for f in os.listdir(GUEST_DIR) if f.endswith(".jpg")] if os.path.isdir(GUEST_DIR) else []
    if old:
        to = os.path.join(GUEST_DIR, time.strftime("до сброса %Y-%m-%d %H-%M-%S"))
        os.makedirs(to, exist_ok=True)
        for f in old:
            os.replace(os.path.join(GUEST_DIR, f), os.path.join(to, f))


def clean_answer(st, val, data, gid=None):
    t = st.get("type")
    if t == "recap":
        if not isinstance(val, dict):
            return None
        out = {}
        if st.get("words"):
            ws = [re.sub(r"\s+", " ", str(x or "")).strip()[:24] for x in (val.get("words") or [])[:int(st["words"])]]
            out["words"] = [w for w in ws if w]
        else:
            out["text"] = re.sub(r"\s+", " ", str(val.get("text") or "")).strip()[: int(st.get("max", 160))]
        if st.get("photo") and photo_file(val.get("photo"), st["id"], gid or ""):
            out["photo"] = val["photo"]
            out["r"] = int(val["photo"].rsplit("-", 1)[1][:-4]) / 100.0
        return {k: v for k, v in out.items() if v} or None
    gids = data["_guest"]
    if t == "majority":
        if not isinstance(val, dict):
            return None
        out = {}
        if isinstance(val.get("self"), bool):
            out["self"] = val["self"]
        p = val.get("pred")
        if st.get("exact"):
            if isinstance(p, int) and 0 <= p <= 20:
                out["pred"] = p
        elif p in ("more", "half", "less"):
            out["pred"] = p
        return out or None
    if t in ("quiz", "duo", "choice", "truth") and st.get("options"):
        return val if isinstance(val, int) and 0 <= val < len(st["options"]) else None
    if t == "duo":
        return str(val)[:120].strip() or None
    if t == "guess":
        return re.sub(r"\s+", " ", str(val or "")).strip()[:40] or None
    if t == "vote":
        if st.get("target") == "couple":
            return val if val in data["_couple"] else None
        return val if val in gids else None
    if t in ("scale", "number"):
        try:
            x = float(val)
        except (TypeError, ValueError):
            return None
        if t == "scale":
            lo, hi = st.get("min", 0), st.get("max", 10)
            x = max(lo, min(hi, x))
        return int(x) if x == int(x) else round(x, 2)
    if t == "text":
        s = str(val or "").strip()[: int(st.get("max", 400))]
        return s or None
    if t == "month":
        return val if isinstance(val, int) and 1 <= val <= 12 else None
    if t == "task":
        if not isinstance(val, dict):
            return None
        return {"done": True, "note": str(val.get("note", ""))[:160]}
    if t == "allocate":
        if not isinstance(val, list):
            return None
        budget = st.get("budget", 100)
        nums = [max(0, int(x)) if isinstance(x, (int, float)) else 0 for x in val[:len(st.get("options") or [])]]
        return nums if sum(nums) <= budget else None
    return None


# ----------------------------------------------------------------- итоги коробки

SUMMARY_TITLES = {"child": "Главный ребёнок", "seer": "Новогодняя Ванга", "rare": "Редкая снежинка",
                  "crowd": "Душа компании", "fast": "Быстрее курантов", "quiet": "Загадка вечера",
                  "slow": "Мудрая сова", "full": "Звезда вечера", "extra": "Новогодний сюрприз"}


def summary_titles(P, total, names):
    """Каждому свой титул: перебираем раздачу целиком, чтобы он подходил человеку лучше всего."""
    ids = list(P)
    med = {g: statistics.median(p["speed"]) if p["speed"] else None for g, p in P.items()}
    times = "раз", "раза", "раз"

    def sec(g):
        s = max(1, round(med[g] or 0))
        return "обычно %d %s на ответ" % (s, plural(s, "секунда", "секунды", "секунд"))

    # ключ: (вес, показатель, подходит ли вообще, подпись)
    M = {
        "child": (1, lambda g, p: p["yes"], lambda g, p: p["yes"], lambda g, p: "%d «да» из %d" % (p["yes"], p["self"])),
        "seer": (1, lambda g, p: p["right"], lambda g, p: p["right"], lambda g, p: "%d %s" % (
            p["right"], plural(p["right"], "верный прогноз", "верных прогноза", "верных прогнозов"))),
        "rare": (1, lambda g, p: p["rare"], lambda g, p: p["rare"], lambda g, p: "%d %s не как все" % (p["rare"], plural(p["rare"], *times))),
        "crowd": (.9, lambda g, p: p["crowd"], lambda g, p: p["crowd"], lambda g, p: "%d %s как большинство" % (p["crowd"], plural(p["crowd"], *times))),
        "fast": (.9, lambda g, p: -(med[g] or 0), lambda g, p: med[g] is not None, lambda g, p: sec(g)),
        "quiet": (.8, lambda g, p: -p["yes"], lambda g, p: p["self"] > p["yes"], lambda g, p: "всего %d «да» из %d" % (p["yes"], p["self"])),
        "slow": (.5, lambda g, p: med[g] or 0, lambda g, p: med[g] is not None, lambda g, p: sec(g)),
        "full": (.3, lambda g, p: p["n"], lambda g, p: p["n"], lambda g, p: "%d %s из %d" % (p["n"], plural(p["n"], "ответ", "ответа", "ответов"), total)),
    }
    keys = list(M)
    score = {}
    for k, (w, val, ok, _) in M.items():
        vs = {g: val(g, P[g]) for g in ids}
        lo, hi = min(vs.values()), max(vs.values())
        for g in ids:
            x = (vs[g] - lo) / (hi - lo) if hi > lo else .4
            score[g, k] = w * (x + (1 if hi > lo and vs[g] == hi else 0)) if ok(g, P[g]) else -10

    @functools.lru_cache(None)
    def best(i, used):
        if i == len(ids):
            return 0, ()
        out = None
        for j in range(len(keys)):
            if not used >> j & 1:
                s, rest = best(i + 1, used | 1 << j)
                s += score[ids[i], keys[j]]
                if out is None or s > out[0]:
                    out = s, (j,) + rest
        if out is None:  # гостей больше, чем титулов
            s, rest = best(i + 1, used)
            out = s, (None,) + rest
        return out

    for g, j in zip(ids, best(0, 0)[1]):
        k = keys[j] if j is not None and score[g, keys[j]] > -10 else "extra"  # extra — если титулов не хватило
        P[g]["title"] = names.get(k) or SUMMARY_TITLES[k]
        P[g]["why"] = M["full" if k == "extra" else k][3](g, P[g])


def score_summary(box, data):
    """Итоги раунда на баллы: балл за верный ответ, звание — по шкале levels из content.json."""
    levels = score_levels(box)
    P = {}
    qs = [st for st in box.get("steps", []) if st.get("type") in SCORED]
    played = [st for st in qs if state["answers"].get(st["id"])]
    for st in played:
        ans, right = state["answers"][st["id"]], results_for(st, data)["right"]
        for g in ans:
            if g in data["_guest"] and g not in round_hosts(box):
                P.setdefault(g, {"score": 0, "items": []})["score"] += g in right
    for g, p in P.items():
        p["items"] = [{"src": st.get("image"), "focus": st.get("focus"),
                       "ok": g in results_for(st, data)["right"]} for st in played]
        # если часть вопросов пропустили, шкалу сжимаем вместе с ними
        full = p["score"] * len(qs) / len(played)
        p["level"] = max([i for i, lv in enumerate(levels) if full >= lv.get("from", 0)] or [0])
        p["title"] = levels[p["level"]].get("title", "")
    return {"score": True, "total": len(played), "max": len(qs), "levels": levels,
            "people": {g["id"]: P[g["id"]] for g in data["guests"] if g["id"] in P}}


def box_summary(box, data):
    return score_summary(box, data) if score_levels(box) else round_summary(box, data)


def round_summary(box, data):
    """Итоги одной коробки: карточка на каждый вопрос «да/нет» и «выбор» + титул и цифры каждому гостю."""
    cards, picks = [], {}
    P = {}
    for st in box.get("steps", []):
        t = st.get("type")
        ans = state["answers"].get(st.get("id"), {})
        if t not in ("majority", "choice") or not ans:
            continue
        r = results_for(st, data)
        if not r["n"]:
            continue
        short, n = st.get("short"), r["n"]
        if t == "majority":
            groups = [r["yes"], r["no"]]
            card = {"label": short or st.get("stat") or st.get("q", ""), "y": r["y"], "who": [r["yes"]],
                    "pics": [st.get("image")], "focus": [st.get("focus")]}
        else:
            groups, win = r["by"], r["win"]
            pics, focus = st.get("images") or [], st.get("focus") or []
            lab = short if isinstance(short, list) else st.get("options") or []
            at = lambda a, i: a[i] if isinstance(a, list) and i < len(a) else None  # noqa: E731
            card = {"label": "Ничья" if len(win) > 1 else at(lab, win[0]) or "", "y": len(groups[win[0]]), "tie": len(win) > 1,
                    "who": [groups[i] for i in win],
                    "pics": [at(pics, i) for i in win] if pics else [st.get("image")],
                    "focus": [at(focus, i) for i in win] if pics else [st.get("focus")]}
        cards.append(dict(card, id=st["id"], n=n))
        for i, grp in enumerate(groups):
            for g in grp:
                if g not in data["_guest"]:
                    continue
                p = P.setdefault(g, {"yes": 0, "self": 0, "right": 0, "pred": 0, "rare": 0, "crowd": 0, "n": 0,
                                     "speed": [], "pics": []})
                picks.setdefault(g, {})[st["id"]] = i
                p["n"] += 1
                if n >= 3:
                    p["rare"] += len(grp) * 2 < n
                    p["crowd"] += len(grp) * 2 > n
                sec = state["times"].get(st["id"], {}).get(g)
                if isinstance(sec, (int, float)):
                    p["speed"].append(sec)
                if t == "majority":
                    p["self"] += 1
                    p["yes"] += i == 0
                    if ans[g].get("pred") is not None:
                        p["pred"] += 1
                        p["right"] += g in r["right"]
                    if i == 0 and st.get("image"):
                        p["pics"].append({"src": st["image"], "focus": st.get("focus")})
    P = {g["id"]: P[g["id"]] for g in data["guests"] if g["id"] in P}
    if P:
        conf = box.get("summary")
        summary_titles(P, len(cards), (conf.get("titles") if isinstance(conf, dict) else None) or {})
    for g, p in P.items():
        near = []
        for h in P:
            common = [q for q in picks[g] if q in picks[h]]
            if h != g and len(common) >= 3:
                near.append((sum(picks[g][q] == picks[h][q] for q in common), len(common), h))
        top = max(near)[0] if near else 0
        twins = [x for x in near if x[0] == top]
        p["twin"] = {"ids": [x[2] for x in twins], "same": top, "n": twins[0][1]} if top and len(twins) <= 2 else None
        del p["speed"]
    return {"cards": cards, "people": P}


# ----------------------------------------------------------------- finale

def answered_by(gid):
    return sum(1 for qid, a in state["answers"].items() if gid in a)


def active_guests(data):
    ids = [g["id"] for g in data["guests"] if answered_by(g["id"]) or g["id"] in state["players"]]
    return ids or [g["id"] for g in data["guests"]]


def stat_line(st, fallback):
    return st.get("stat") or fallback


def placeholder_options(st):
    """Вопрос-заготовка: в вариантах ещё есть [квадратные скобки] — в счёт не идёт."""
    return any("[" in str(o) for o in (st.get("options") or [])) or "[" in str(st.get("q", ""))


def build_wrapped(data):
    """Все цифры финала: компания, пары, каждый гость, прогнозы. Только из ответов вечера."""
    G = data["_guest"]
    people = active_guests(data)
    P = {g: {"answers": answered_by(g), "quiz": [0, 0], "box_quiz": {}, "maj": [0, 0], "minority": 0,
             "first": 0, "tasks": 0, "votes": 0, "won": [], "pred": [], "words": 0, "speed": [],
             "scales": [], "numbers": [], "top_value": None, "texts": [], "recap": {}} for g in people}
    company = {"answers": 0, "words": 0, "majority": [], "votes": [], "preds": [], "couple_preds": [],
               "numbers": [], "values": None, "anon": [], "photos": 0, "year": None, "pred_texts": [], "quiz": [0, 0], "maj": [0, 0],
               "tasks": [0, 0], "yesrate": [], "boxes": sum(b["id"] in state["opened"] for b in data["boxes"])}
    couples = {c["id"]: {"duo": [0, 0], "maj": [0, 0], "for_each_other": 0, "preds": [], "duo_items": []}
               for c in data["couples"]}

    for qid, (box, st) in data["_q"].items():
        ans = state["answers"].get(qid, {})
        if not ans:
            continue
        t = st["type"]
        company["answers"] += len(ans)
        r = results_for(st, data)
        times = state["times"].get(qid, {})
        for g, sec in times.items():
            if g in P and isinstance(sec, (int, float)) and t != "task":
                P[g]["speed"].append(sec)
        if t == "majority":
            n, y = r["n"], r["y"]
            if n:
                company["majority"].append({"stat": stat_line(st, st.get("q", "")), "y": y, "n": n, "pct": r["pct"],
                                            "box": box["id"]})
                if box.get("dir") == "PAST" or box.get("kind") == "nostalgia":
                    company["yesrate"].append(y / n)
            for g, v in ans.items():
                if g not in P or not isinstance(v, dict):
                    continue
                if v.get("pred") is not None:
                    P[g]["maj"][1] += 1
                    company["maj"][1] += 1
                    if g in r["right"]:
                        P[g]["maj"][0] += 1
                        company["maj"][0] += 1
                if isinstance(v.get("self"), bool) and n >= 3:
                    mine = v["self"]
                    if (mine and y * 2 < n) or ((not mine) and (n - y) * 2 < n):
                        P[g]["minority"] += 1
            for cid, c in couples.items():
                m = data["_couple"][cid]["members"]
                a, b = ans.get(m[0]), ans.get(m[1])
                if isinstance(a, dict) and isinstance(b, dict) and "self" in a and "self" in b:
                    c["maj"][1] += 1
                    if a["self"] == b["self"]:
                        c["maj"][0] += 1
        elif t == "choice":
            stats = st.get("stats") or []
            if r["n"] and len(r["win"]) == 1 and r["win"][0] < len(stats):
                y = len(r["by"][r["win"][0]])
                company["majority"].append({"stat": stats[r["win"][0]], "y": y, "n": r["n"],
                                            "pct": round(100 * y / r["n"]), "box": box["id"]})
        elif t == "month" or t in SCORED:
            if st.get("answer") is None or placeholder_options(st):
                continue
            for g, v in ans.items():
                if g in P:
                    P[g]["quiz"][1] += 1
                    company["quiz"][1] += 1
                    bq = P[g]["box_quiz"].setdefault(box["id"], [0, 0])
                    bq[1] += 1
                    if g in r["right"]:
                        P[g]["quiz"][0] += 1
                        company["quiz"][0] += 1
                        bq[0] += 1
        elif t == "vote":
            target_couple = st.get("target") == "couple"
            for g, v in ans.items():
                if not target_couple and data["_partner"].get(g) == v:
                    for cid, c in couples.items():
                        if g in data["_couple"][cid]["members"]:
                            c["for_each_other"] += 1
                if not target_couple and v in P:
                    P[v]["votes"] += 1
            # «Кто это сказал?» и прочие голосования без stat/award — просто игра, не титул
            if r["top"] and (st.get("stat") or st.get("award")) and "[" not in str(st.get("q", "")):
                top = r["top"]
                cnt = len(r["order"][0]["voters"])
                item = {"stat": stat_line(st, st.get("q", "")), "top": top, "count": cnt, "n": r["n"],
                        "award": st.get("award"), "couple": target_couple}
                if st.get("prediction"):
                    (company["couple_preds"] if target_couple else company["preds"]).append(item)
                    for w in top:
                        if target_couple and w in couples:
                            couples[w]["preds"].append(item)
                        elif w in P:
                            P[w]["pred"].append(item)
                else:
                    company["votes"].append(item)
                    for w in top:
                        if w in P:
                            P[w]["won"].append(item)
        elif t == "recap":
            for x in r["items"]:
                g, txt = x["g"], x.get("text") or " ".join(x.get("words") or [])
                company["words"] += words(txt)
                company["photos"] += bool(x.get("photo"))
                if g in P:
                    P[g]["words"] += words(txt)
                    if st.get("fin") == "words" and x.get("words"):
                        P[g]["recap"]["words"] = x["words"]
                    if st.get("fin") == "photo" and x.get("photo"):
                        P[g]["recap"].update(photo=x["photo"], r=x["r"])
        elif t == "scale":
            if st.get("fin") == "year":
                company["year"] = r["avg"]
                for g, v in ans.items():
                    if g in P:
                        P[g]["recap"]["year"] = v
            for g, v in ans.items():
                if g in P:
                    P[g]["scales"].append({"stat": stat_line(st, st.get("q", "")), "v": v,
                                           "max": st.get("max", 10), "avg": r["avg"]})
        elif t == "text":
            for g, v in ans.items():
                w = words(v)
                company["words"] += w
                if g in P:
                    P[g]["words"] += w
                    P[g]["texts"].append({"q": st.get("q", ""), "text": v, "kind": st.get("kind", "other"),
                                          "show": st.get("show", "anon")})
            show = st.get("show", "anon")
            kind = st.get("kind", "other")
            if show == "anon":
                company["anon"].extend([{"q": st.get("q", ""), "text": x["text"]} for x in r["items"]])
            elif show == "hidden" and kind not in ("letter", "wish"):
                company["pred_texts"].extend(
                    [v for v in ans.values() if isinstance(v, str)])
        elif t == "number":
            if st.get("sum"):
                company["numbers"].append({"stat": stat_line(st, st.get("q", "")), "unit": st.get("unit", ""),
                                           "total": r["total"],
                                           "max": r["vals"][0] if r["vals"] else None})
            for g, v in ans.items():
                if g in P:
                    P[g]["numbers"].append({"stat": stat_line(st, st.get("q", "")), "v": v, "unit": st.get("unit", "")})
        elif t == "task":
            company["tasks"][1] += len(people)
            company["tasks"][0] += r["n"]
            for i, f in enumerate(r["finishers"]):
                if f["g"] in P:
                    P[f["g"]]["tasks"] += 1
                    if i == 0:
                        P[f["g"]]["first"] += 1
        elif t == "duo":
            for p in r["pairs"]:
                c = couples.get(p["couple"])
                if c is not None and p["a"] is not None and p["b"] is not None:
                    c["duo"][1] += 1
                    if p["match"]:
                        c["duo"][0] += 1
                    opts = st.get("options")
                    show = (lambda x: opts[x] if opts and isinstance(x, int) and x < len(opts) else x)
                    c["duo_items"].append({"q": st.get("q", ""), "a": show(p["a"]), "b": show(p["b"]),
                                           "match": p["match"]})
        elif t == "allocate":
            opts = st.get("options") or []
            if opts and r["n"]:
                company["values"] = {"q": st.get("q", ""), "stat": st.get("stat"),
                                     "ranking": [{"text": opts[i], "total": r["totals"][i]} for i in r["order"]]}
                for g, v in ans.items():
                    if g in P and isinstance(v, list) and v and max(v) > 0:
                        P[g]["top_value"] = opts[v.index(max(v))]

    # --- титулы: у каждого свой, жадно по самым сильным сторонам
    need = {"sumerian": "box05", "expert2026": "box03"}  # титул за раунд, которого нет в игре, не выдаём
    T = {k: t for k, t in data["finale"]["titles"].items() if k not in need or need[k] in data["_box"]}
    if not any(st["type"] == "task" for _, st in data["_q"].values()):
        T.pop("archaeologist", None)

    def ratio(a):
        return a[0] / a[1] if a[1] else 0

    def score(g, key):
        p = P[g]
        if key == "archaeologist":
            return p["first"] * 2 + p["tasks"] * 0.5
        if key == "sumerian":
            return ratio(p["box_quiz"].get("box05", [0, 0])) * 3 + p["box_quiz"].get("box05", [0, 0])[0] * 0.1
        if key == "expert2026":
            return ratio(p["box_quiz"].get("box03", [0, 0])) * 3 + p["box_quiz"].get("box03", [0, 0])[0] * 0.1
        if key == "prophet":
            return ratio(p["maj"]) * 3 if p["maj"][1] >= 3 else 0
        if key == "voice":
            return p["votes"] * 0.6
        if key == "surprise":
            return p["minority"] * 0.7
        if key == "storyteller":
            return p["words"] / 25.0
        if key == "quick":
            sp = p["speed"]
            return (30.0 / (sum(sp) / len(sp) + 1)) if len(sp) >= 3 else 0
        if key == "quizzer":
            return ratio(p["quiz"]) * 2.5 if p["quiz"][1] >= 3 else 0
        if key == "heart":
            return 0.3 + p["answers"] * 0.01
        return 0

    pairs = sorted(((score(g, k), g, k) for g in P for k in T), key=lambda x: -x[0])
    titles, used = {}, set()
    for sc, g, k in pairs:
        if g in titles or k in used:
            continue
        titles[g] = k
        used.add(k)
    for g in P:
        titles.setdefault(g, "heart")

    # --- архетип компании
    def avg(xs):
        return sum(xs) / len(xs) if xs else 0

    arche_scores = {
        "nostalgia": avg(company["yesrate"]) * 1.1,
        "knowledge": ratio(company["quiz"]),
        "digital": ratio(company["tasks"]) * 0.95,
        "telepathy": ratio(company["maj"]) * 1.05,
        "hearts": min(1.0, company["words"] / (60.0 * max(1, len(people)))),
        "surprise": 0.35,
    }
    arche = max(arche_scores.items(), key=lambda kv: kv[1])[0]

    # --- пары
    CT = data["finale"]["coupleTitles"]
    cout = {}
    for cid, c in couples.items():
        base = c["duo"] if c["duo"][1] else c["maj"]
        if base[1] == 0:
            key = "none"
        else:
            rr = base[0] / base[1]
            key = "high" if rr >= 0.7 else ("mid" if rr >= 0.4 else "low")
        cout[cid] = dict(c, key=key, title=CT[key]["title"], text=CT[key]["text"],
                         pct=round(100 * base[0] / base[1]) if base[1] else None)

    # --- главные моменты большинства
    maj = sorted(company["majority"], key=lambda m: (-abs(m["pct"] - 50), -m["n"]))

    people_out = {}
    for g in people:
        p = P[g]
        people_out[g] = dict(p, title_key=titles[g], title=T.get(titles[g], ""),
                             quiz_pct=round(100 * ratio(p["quiz"])) if p["quiz"][1] else None,
                             maj_pct=round(100 * ratio(p["maj"])) if p["maj"][1] else None,
                             speed=round(avg(p["speed"]), 1) if p["speed"] else None)
    return {"people": people_out, "order": people, "couples": cout, "company": company,
            "majority": maj, "archetype": arche, "archetypes": arche_scores}


def finale_slides(data):
    """Слайды финальной коробки. Пары и гости — по слайду на каждого."""
    w = build_wrapped(data)
    slides = [{"type": "fin", "kind": "intro"}, {"type": "fin", "kind": "numbers"}]
    if w["majority"]:
        slides.append({"type": "fin", "kind": "majority"})
    if w["company"]["votes"] or w["company"]["values"]:
        slides.append({"type": "fin", "kind": "decided"})
    slides.append({"type": "fin", "kind": "archetype"})
    for c in data["couples"]:
        slides.append({"type": "fin", "kind": "couple", "couple": c["id"]})
    for g in w["order"]:
        slides.append({"type": "fin", "kind": "person", "guest": g})
    if w["company"]["preds"] or w["company"]["couple_preds"] or ai_result():
        slides.append({"type": "fin", "kind": "predictions"})
    if w["company"]["pred_texts"]:
        slides.append({"type": "fin", "kind": "pred_texts"})
    slides.append({"type": "fin", "kind": "outro"})
    return slides


def ai_result():
    a = state.get("ai") or {}
    return a.get("result") if a.get("status") == "done" else None


# --------------------------------------------------------------------- AI

AI_SYSTEM = """Ты пишешь тексты для финала домашней новогодней вечеринки «2026 WRAPPED» — это как Spotify Wrapped, только про жизнь компании из шести друзей (три пары). Тексты покажут на телевизоре в полночь, все будут читать вместе.

Правила:
- Пиши по-русски, тепло, с юмором и нежностью. Подшучивать можно только по-доброму, никого не высмеивать.
- Опирайся только на данные вечера и заметки организатора. Не выдумывай фактов, которых нет в данных.
- Никогда не упоминай беременность, работу, карьеру, зарплату, вес, политику и алкоголь.
- Не сравнивай пары между собой и не оценивай крепость отношений. Пара, которая вместе несколько месяцев, так же ценна, как пара с девятилетним стажем.
- Учитывай грамматический род каждого человека (поле g: f — женский, m — мужской).
- Коротко: текст про компанию — 3–4 предложения, про пару — 2–3, про человека — 2–3. Прогноз на 2027 — одна конкретная, смешная или трогательная фраза, связанная с ответами.
- Заголовки — 2–5 слов, как названия категорий в Wrapped."""


def ai_payload(data, w):
    G = data["_guest"]
    lines = ["# Гости"]
    for g in data["guests"]:
        lines.append("- %s (id=%s, g=%s)%s" % (g["name"], g["id"], g.get("g", ""),
                                              (": " + g["notes"]) if g.get("notes") else ""))
    lines.append("\n# Пары")
    for c in data["couples"]:
        lines.append("- %s (id=%s), вместе %s" % (c["name"], c["id"], c.get("together", "")))
    lines.append("\n# Ответы вечера")
    name = lambda x: G[x]["name"] if x in G else (data["_couple"][x]["name"] if x in data["_couple"] else x)  # noqa: E731
    for qid, (box, st) in data["_q"].items():
        ans = state["answers"].get(qid, {})
        if not ans:
            continue
        t, q = st["type"], st.get("q") or st.get("title", "")
        head = "[%s · %s] %s" % (box.get("title", ""), t, q)
        if t == "majority":
            r = res_majority(st, ans, data)
            lines.append("%s — «да»: %s; «нет»: %s" % (head, ", ".join(map(name, r["yes"])) or "никто",
                                                    ", ".join(map(name, r["no"])) or "никто"))
        elif t == "choice":
            r = res_choice(st, ans, data)
            lines.append("%s — %s" % (head, "; ".join("%s: %s" % (o, ", ".join(map(name, r["by"][i])) or "никто")
                                                     for i, o in enumerate(st.get("options") or []))))
        elif t in SCORED:
            r = results_for(st, data)
            lines.append("%s — верно ответили: %s" % (head, ", ".join(map(name, r["right"])) or "никто"))
        elif t == "vote":
            r = res_vote(st, ans, data)
            lines.append("%s — голоса: %s" % (head, "; ".join("%s: %d" % (name(o["id"]), len(o["voters"]))
                                                            for o in r["order"])))
        elif t == "scale":
            lines.append("%s — %s" % (head, ", ".join("%s: %s" % (name(g), v) for g, v in ans.items())))
        elif t == "number":
            lines.append("%s — %s" % (head, ", ".join("%s: %s %s" % (name(g), v, st.get("unit", ""))
                                                     for g, v in ans.items())))
        elif t == "month":
            lines.append("%s — %s" % (head, ", ".join("%s: %s" % (name(g), MONTHS[v - 1])
                                                     for g, v in ans.items() if isinstance(v, int))))
        elif t == "text":
            show = st.get("show", "anon")
            if show == "named":
                lines.append("%s — %s" % (head, " | ".join("%s: «%s»" % (name(g), v) for g, v in ans.items())))
            elif show == "anon":
                lines.append("%s — анонимно: %s" % (head, " | ".join("«%s»" % v for v in ans.values())))
            # hidden — личное, в промпт не попадает
        elif t == "recap":
            lines.append("%s — %s" % (head, " | ".join("%s: %s" % (
                name(x["g"]), ("«%s»" % (x.get("text") or ", ".join(x["words"]))) if x.get("text") or x.get("words") else "прислано фото")
                for x in res_recap(st, ans, data)["items"])))
        elif t == "task":
            r = res_task(st, ans, data)
            lines.append("%s — порядок находок: %s" % (head, ", ".join(
                "%s%s" % (name(f["g"]), (" («%s»)" % f["note"]) if f["note"] else "") for f in r["finishers"])))
        elif t == "duo":
            r = res_duo(st, ans, data)
            opts = st.get("options")
            sh = (lambda x: opts[x] if opts and isinstance(x, int) and x < len(opts) else x)  # noqa: E731
            lines.append("%s — %s" % (head, "; ".join("%s: %s / %s%s" % (
                name(p["couple"]), sh(p["a"]), sh(p["b"]), " (совпали)" if p["match"] else "")
                for p in r["pairs"] if p["a"] is not None or p["b"] is not None)))
        elif t == "allocate":
            r = res_allocate(st, ans, data)
            opts = st.get("options") or []
            lines.append("%s — итог: %s" % (head, ", ".join("%s %d" % (opts[i], r["totals"][i]) for i in r["order"])))
    lines.append("\n# Посчитанные титулы (можно опираться)")
    for g, p in w["people"].items():
        lines.append("- %s: %s" % (name(g), p["title"]))
    lines.append("\nАрхетип компании по расчёту: %s" % data["finale"]["archetypes"][w["archetype"]]["title"])
    lines.append("\nНапиши тексты финала по схеме ответа.")
    return "\n".join(lines)


def ai_schema(data, w):
    card = {"type": "object", "properties": {"title": {"type": "string"}, "text": {"type": "string"},
                                             "prediction": {"type": "string"}},
            "required": ["title", "text", "prediction"], "additionalProperties": False}
    return {
        "type": "object",
        "properties": {
            "company": {"type": "object", "properties": {
                "title": {"type": "string"}, "text": {"type": "string"},
                "predictions": {"type": "array", "items": {"type": "string"}}},
                "required": ["title", "text", "predictions"], "additionalProperties": False},
            "couples": {"type": "object", "properties": {c["id"]: card for c in data["couples"]},
                        "required": [c["id"] for c in data["couples"]], "additionalProperties": False},
            "people": {"type": "object", "properties": {g: card for g in w["order"]},
                       "required": list(w["order"]), "additionalProperties": False},
        },
        "required": ["company", "couples", "people"],
        "additionalProperties": False,
    }


def ai_call(payload, schema):
    client = anthropic.Anthropic(timeout=240.0, max_retries=2)
    output_config = {"effort": "medium", "format": {"type": "json_schema", "schema": schema}}
    messages = [{"role": "user", "content": payload}]
    try:
        resp = client.beta.messages.create(
            model=AI_MODEL, max_tokens=16000, system=AI_SYSTEM, messages=messages,
            output_config=output_config,
            betas=["server-side-fallback-2026-07-01"], fallbacks="default")
    except TypeError:  # старая версия SDK без этих параметров
        resp = client.messages.create(model=AI_MODEL, max_tokens=16000, system=AI_SYSTEM, messages=messages,
                                      extra_body={"output_config": output_config})
    if resp.stop_reason == "refusal":
        raise RuntimeError("модель отказалась писать тексты")
    if resp.stop_reason == "max_tokens":
        raise RuntimeError("ответ не поместился")
    text = next(b.text for b in resp.content if getattr(b, "type", "") == "text")
    return json.loads(text)


def run_ai(payload, schema, token):
    err = None
    result = None
    try:
        result = ai_call(payload, schema)
    except Exception as e:  # noqa: BLE001
        err = describe_ai_error(e)
    with LOCK:
        if state["ai"].get("token") != token:
            return
        state["ai"] = {"status": "done", "result": result, "at": time.time()} if result else \
            {"status": "error", "error": err or "неизвестная ошибка"}
        print("  ✓ Claude написал тексты финала" if result else "  ⚠ Тексты финала: " + (err or ""))
        bump()


def describe_ai_error(e):
    if anthropic is not None:
        if isinstance(e, anthropic.AuthenticationError):
            return "нет доступа к Claude API: выполните `ant auth login` или задайте ANTHROPIC_API_KEY"
        if isinstance(e, anthropic.PermissionDeniedError):
            return "у ключа нет прав на эту модель"
        if isinstance(e, anthropic.RateLimitError):
            return "Claude API занят, попробуйте ещё раз через минуту"
        if isinstance(e, anthropic.APIStatusError):
            return "ошибка Claude API (%s)" % e.status_code
        if isinstance(e, anthropic.APIConnectionError):
            return "нет интернета — работают заготовки"
    return str(e)[:200]


def start_ai(data, force=False):
    if anthropic is None:
        state["ai"] = {"status": "off"}
        return
    if not force and state["ai"].get("status") in ("pending", "done"):
        return
    w = build_wrapped(data)
    token = uuid.uuid4().hex[:6]
    state["ai"] = {"status": "pending", "started": time.time(), "token": token}
    threading.Thread(target=run_ai, args=(ai_payload(data, w), ai_schema(data, w), token), daemon=True).start()


# ------------------------------------------------------------------- views

def guest_public(g):
    return {k: g.get(k) for k in ("id", "name", "g", "monogram", "symbol", "avatar")}


def box_photos(b):
    """Все фото вопросов коробки — телевизор загружает их заранее, пока открыт экран распаковки."""
    out = [p["src"] for p in (b.get("poster") or {}).get("photos", []) if p.get("src")]
    for st in b.get("steps", []):
        out += [st["image"]] if st.get("image") else []
        out += st.get("images") or []
        out += [st[k] for k in ("answerImage", "answerDoc") if st.get(k)]
    return out


def box_public(b, data):
    return {"id": b["id"], "num": b.get("num", ""), "title": b.get("title", ""), "subtitle": b.get("subtitle", ""),
            "kind": b.get("kind", "game"), "dir": b.get("dir", ""), "duration": b.get("duration", ""),
            "tag": b.get("tag", ""), "intro": b.get("intro", ""), "rules": b.get("rules", ""),
            "props": b.get("props", ""), "image": b.get("image", ""), "core": bool(b.get("core")),
            "lang": b.get("lang", ""), "images": b.get("images") or [],
            "focus": b.get("focus") or [], "photos": box_photos(b), "poster": b.get("poster"),
            "cards": bool(b.get("cards")), "asks": sum(st.get("type") in QUESTION_TYPES for st in b.get("steps", [])),
            "color": b.get("color", ""), "tabs": card_tabs(b),
            "opened": b["id"] in state["opened"], "steps": len(box_steps(b, data)) - 1}


def finale_box(data):
    f = data["finale"]
    return {"id": FINALE_ID, "num": "★", "title": "WRAPPED", "subtitle": f.get("title", ""), "kind": "finale",
            "dir": "FUTURE", "duration": "", "tag": f.get("tagline", ""), "intro": "", "rules": "", "props": "",
            "image": "", "core": True, "opened": FINALE_ID in state["opened"], "steps": 0}


def online():
    now = time.time()
    return {k: (now - t) < 40 for k, t in seen.items()}


def _norm(s):
    return str(s or "").strip().lower().replace("ё", "е")


def letters_to(gid, data):
    """Послания «каждому за столом» (text, kind=letter): фразы, которые начинаются с имени гостя, уходят ему
    на телефон анонимно. Имя ищем по первым трём буквам первого слова (Кате, Антону, Лёш… тоже подходят)."""
    pref = {}
    for g in data["guests"]:
        for n in [g.get("name", "")] + list(g.get("aliases") or []):
            if len(n) >= 3:
                pref.setdefault(_norm(n)[:3], (g["id"], len(n)))
    out = []
    for qid, (box, st) in data["_q"].items():
        if st.get("type") != "text" or st.get("kind") != "letter":
            continue
        for author, text in state["answers"].get(qid, {}).items():
            if author == gid or not isinstance(text, str):
                continue
            cur, segs = None, []
            for part in re.split(r"\n+|(?<=[.!?…])\s+", text):
                part = part.strip()
                if not part:
                    continue
                first = re.split(r"[\s,:;—–-]+", part, maxsplit=1)[0]
                hit = pref.get(_norm(first)[:3])
                if hit and len(first) <= hit[1] + 3:
                    cur = hit[0]
                    segs.append([cur, part])
                elif cur and segs:
                    segs[-1][1] += " " + part
            for who, txt in segs:
                if who == gid:
                    body = re.sub(r"^\S+?[\s,:;—–-]+", "", txt, count=1).strip()
                    out.append(body[:1].upper() + body[1:] if body else txt)
    return out


# до открытия ответов телефонам не отдаём
HIDDEN = ("answer", "explain", "accept", "answerImage", "answerLabel", "answerDoc", "answerVideo")


def build_view(role, key):
    data = load_content()
    st, steps = cur_step(data)
    i = max(0, min(state["step"], len(steps) - 1)) if steps else 0
    is_q = bool(st and st.get("type") in QUESTION_TYPES)
    phase = state["phase"] if is_q else "show"
    qid = st.get("id") if is_q else None
    ans = state["answers"].get(qid, {}) if qid else {}
    view = {"v": state["v"], "now": time.time(), "session": state["session"], "role": role,
            "title": data.get("title"), "subtitle": data.get("subtitle"), "date": data.get("date", ""),
            "guests": [guest_public(g) for g in data["guests"]], "couples": data["couples"],
            "box": state["box"], "step": i, "total": len(steps), "phase": phase, "overlay": state["overlay"],
            "answered": list(ans.keys()), "started": state["started"].get(qid) if qid else None,
            "players": list(state["players"].keys()), "online": online(),
            "out": round_hosts(data["_box"].get(state["box"])), "gift": state["gift"]}
    if state["box"] == FINALE_ID:
        view["boxMeta"] = finale_box(data)
    elif state["box"] in data["_box"]:
        view["boxMeta"] = box_public(data["_box"][state["box"]], data)

    if role == "host":
        view["error"] = _content["error"]
        view["fortunes"] = {g["id"]: g.get("fortune", "") for g in data["guests"]}
        view["boxes"] = [box_public(b, data) for b in data["boxes"]] + ([] if data["finale"].get("off") else [finale_box(data)])
        view["join"] = JOIN
        view["ai"] = {k: v for k, v in state["ai"].items() if k in ("status", "error")}
        view["aiAvailable"] = anthropic is not None
        view["cur"] = st
        if is_q and phase == "reveal":
            view["results"] = results_for(st, data)
        if st and st.get("part") == "card":
            view["card"] = box_card(data["_box"][state["box"]], st["guest"], data)
        elif st and st.get("type") == "summary":
            view["summary"] = box_summary(data["_box"][state["box"]], data)
        if st and st.get("type") == "text" and phase == "ask":
            view["textCount"] = len(ans)
        if state["box"] == FINALE_ID:
            view["wrapped"] = build_wrapped(data)
            view["finale"] = data["finale"]
            view["aiResult"] = ai_result()
            view["guestsWrapped"] = {g["id"]: g.get("wrapped") or {} for g in data["guests"]}
        if st and st.get("type") in ("personal", "awards"):
            view["guestFull"] = data["_guest"].get(st.get("guest"), {})
        return view

    # ---- телефон
    me = key if key in data["_guest"] else None
    view["me"] = me
    if me:
        view["partner"] = data["_partner"].get(me)
        if me in state["gift"]["open"]:  # карточку уже открыли на телевизоре — она появляется и в телефоне
            view["fortune"] = data["_guest"][me].get("fortune", "")
    if st:
        pub = {k: v for k, v in st.items() if k not in HIDDEN}
        if phase == "reveal":
            pub["answer"] = st.get("answer")
            pub.update({k: st[k] for k in ("explain", "answerImage", "answerLabel") if k in st})
        if st.get("type") in ("personal", "awards"):
            pub["isMe"] = st.get("guest") == me
            g = data["_guest"].get(st.get("guest"), {})
            pub["guestName"] = g.get("name", "")
        if st.get("type") == "fin":
            pub["isMe"] = st.get("guest") == me
        view["cur"] = pub
    if me and qid:
        view["mine"] = ans.get(me)
        if phase == "reveal":
            r = results_for(st, data)
            right = None
            if st["type"] in ("majority", "month") + SCORED and r:
                right = me in (r.get("right") or []) if me in ans else None
            view["myResult"] = {"right": right}
            if st["type"] == "vote" and r:
                view["myResult"]["votesForMe"] = sum(len(o["voters"]) for o in r["order"] if o["id"] == me)
    if me and st and st.get("part") == "card":
        if card_answers(data["_box"][state["box"]], me):
            view["myCard"] = box_card(data["_box"][state["box"]], me, data)
    elif me and st and st.get("type") == "summary":
        s = box_summary(data["_box"][state["box"]], data)
        view["mySummary"] = s["people"].get(me)
        if s.get("score") and view["mySummary"]:
            view["mySummary"]["total"] = s["total"]
    view["answeredCount"] = len(ans)
    if me and state["box"] == FINALE_ID:
        w = build_wrapped(data)
        p = w["people"].get(me)
        ai = ai_result() or {}
        view["myWrapped"] = {"stats": p, "ai": (ai.get("people") or {}).get(me),
                             "guest": data["_guest"].get(me, {}).get("wrapped"),
                             "private": [t for t in (p or {}).get("texts", []) if t["show"] == "hidden"],
                             "toMe": letters_to(me, data)}
    return view


# ----------------------------------------------------------------- network

def lan_ips():
    ips = []
    if sys.platform == "darwin":
        for iface in ("en0", "en1", "en2", "bridge100"):
            try:
                out = subprocess.run(["ipconfig", "getifaddr", iface], capture_output=True, text=True,
                                     timeout=2).stdout.strip()
                if out and out not in ips:
                    ips.append(out)
            except Exception:  # noqa: BLE001
                pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        if ip and not ip.startswith("127.") and ip not in ips:
            ips.append(ip)
    except Exception:  # noqa: BLE001
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except Exception:  # noqa: BLE001
        pass

    def rank(ip):
        if ip.startswith("192.168.") or ip.startswith("172.20.10."):
            return 0
        if ip.startswith("10.") or re.match(r"^172\.(1[6-9]|2\d|3[01])\.", ip):
            return 1
        return 2
    ips.sort(key=rank)
    return ips


def compute_join():
    ips = lan_ips()
    ip = ips[0] if ips else "127.0.0.1"
    return {"url": "http://%s:%d/" % (ip, PORT), "ips": ips}


JOIN = {"url": "http://127.0.0.1:%d/" % PORT, "ips": []}


class Handler(BaseHTTPRequestHandler):
    server_version = "Wrapped2026/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def is_local(self):
        return self.client_address[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > 100000:
            return {}
        try:
            return json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:  # noqa: BLE001
            return {}

    def send_file(self, path, cache=False):
        if not path or not os.path.isfile(path):
            self.send_error(404)
            return
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if ctype.startswith("video/"):
            return self.send_video(path, ctype)
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        with open(path, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, max-age=3600" if cache else "no-cache")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def send_video(self, path, ctype):
        """Видео отдаём по частям (Range): так его можно перематывать, и оно стартует сразу."""
        size = os.path.getsize(path)
        m = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range") or "")
        a, b = 0, size - 1
        part = bool(m and (m.group(1) or m.group(2)))
        if part:
            if m.group(1):
                a, b = int(m.group(1)), min(int(m.group(2) or size - 1), size - 1)
            else:
                a = max(0, size - int(m.group(2)))
            if a > b:
                self.send_response(416)
                self.send_header("Content-Range", "bytes */%d" % size)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
        self.send_response(206 if part else 200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(b - a + 1))
        if part:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (a, b, size))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        try:
            with open(path, "rb") as f:
                f.seek(a)
                left = b - a + 1
                while left > 0:
                    chunk = f.read(min(left, 262144))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def safe_join(self, base, rel):
        p = os.path.normpath(os.path.join(base, unquote(rel)))
        if not (p == base or p.startswith(base + os.sep)):
            return None
        return p

    def do_GET(self):
        u = urlparse(self.path)
        path, q = u.path, parse_qs(u.query)
        if path in ("/", "/play", "/play.html"):
            return self.send_file(os.path.join(STATIC_DIR, "play.html"))
        if path in ("/host", "/host.html"):
            return self.send_file(os.path.join(STATIC_DIR, "host.html"))
        if path.startswith("/static/"):
            p = self.safe_join(STATIC_DIR, path[len("/static/"):])
            return self.send_file(p, cache=path.endswith(".woff2") or path.startswith("/static/card/"))
        if path.startswith("/media/"):
            p = self.safe_join(MEDIA_DIR, path[len("/media/"):])
            return self.send_file(p, cache=False)
        if path.startswith("/guests/"):
            p = self.safe_join(GUEST_DIR, path[len("/guests/"):])
            return self.send_file(p if p and p.endswith(".jpg") else None, cache=True)
        if path == "/api/state":
            role = (q.get("role") or ["phone"])[0]
            if role == "host" and not self.is_local():
                role = "phone"
            key = (q.get("key") or [None])[0]
            try:
                since = int((q.get("since") or ["0"])[0] or 0)
                wait = min(float((q.get("wait") or ["25"])[0] or 25), 30)
            except ValueError:
                since, wait = 0, 25
            if key:
                seen[key] = time.time()
            deadline = time.time() + wait
            with LOCK:
                load_content()
                while state["v"] <= since:
                    left = deadline - time.time()
                    if left <= 0:
                        break
                    LOCK.wait(timeout=min(left, 5))
                    load_content()
                view = build_view(role, key)
            return self.send_json(view)
        self.send_error(404)

    def take_photo(self):
        """Снимок с телефона: приходит уже уменьшенным, JPEG. Принимаем, только пока открыт этот вопрос."""
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > PHOTO_MAX:
            self.close_connection = True
            return self.send_json({"error": "Фото слишком большое"}, 413)
        blob = self.rfile.read(n)
        q = parse_qs(urlparse(self.path).query)
        gid, qid = (q.get("key") or [""])[0], (q.get("qid") or [""])[0]
        try:
            ratio = float((q.get("r") or ["1"])[0])
        except ValueError:
            ratio = 1.0
        if len(blob) != n or not blob.startswith(b"\xff\xd8\xff") or not ratio > 0:
            return self.send_json({"error": "Не получилось прочитать фото"}, 400)
        with LOCK:
            data = load_content()
            st, _ = cur_step(data)
            if gid not in data["_guest"]:
                return self.send_json({"error": "join first"}, 400)
            if not st or st.get("type") != "recap" or not st.get("photo") or st.get("id") != qid or state["phase"] != "ask":
                return self.send_json({"error": "этот вопрос уже закрыт"}, 409)
        return self.send_json({"ok": True, "photo": save_photo(qid, gid, ratio, blob)})

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/photo":
            return self.take_photo()
        body = self.read_json()
        if path == "/api/join":
            with LOCK:
                data = load_content()
                gid = body.get("guest")
                if gid not in data["_guest"]:
                    return self.send_json({"error": "unknown guest"}, 400)
                state["players"][gid] = {"joined": time.time()}
                seen[gid] = time.time()
                bump()
            return self.send_json({"ok": True, "key": gid})
        if path == "/api/answer":
            with LOCK:
                data = load_content()
                gid = body.get("key")
                if gid not in data["_guest"]:
                    return self.send_json({"error": "join first"}, 400)
                st, _ = cur_step(data)
                if not st or st.get("type") not in QUESTION_TYPES or st.get("id") != body.get("qid"):
                    return self.send_json({"error": "этот вопрос уже закрыт"}, 409)
                if state["phase"] != "ask":
                    return self.send_json({"error": "ответы уже открыты"}, 409)
                if gid in round_hosts(data["_box"].get(state["box"])):
                    return self.send_json({"error": "этот раунд ведёшь ты"}, 409)
                val = clean_answer(st, body.get("value"), data, gid)
                if val is None:
                    return self.send_json({"error": "bad value"}, 400)
                qid = st["id"]
                prev = state["answers"].setdefault(qid, {}).get(gid)
                if st["type"] == "majority" and isinstance(prev, dict):
                    merged = dict(prev)
                    merged.update(val)
                    val = merged
                state["answers"][qid][gid] = val
                if st["type"] == "recap" and st.get("photo"):
                    drop_old_photos(qid, gid, val.get("photo"))
                started = state["started"].get(qid) or time.time()
                if gid not in state["times"].setdefault(qid, {}):
                    state["times"][qid][gid] = round(time.time() - started, 2)
                if st["type"] == "task":
                    val["t"] = state["times"][qid][gid]
                state["players"].setdefault(gid, {"joined": time.time()})
                seen[gid] = time.time()
                bump()
            return self.send_json({"ok": True, "value": val})
        if path == "/api/control":
            if not self.is_local():
                return self.send_json({"error": "только с ноутбука"}, 403)
            with LOCK:
                data = load_content()
                err = control(body, data)
                if err:
                    return self.send_json({"error": err}, 400)
                bump()
                return self.send_json({"ok": True})
        self.send_error(404)


def mark_started(data):
    st, _ = cur_step(data)
    if st and st.get("type") in QUESTION_TYPES:
        qid = st["id"]
        if not state["answers"].get(qid):
            state["started"][qid] = time.time()


def control(body, data):
    global state
    a = body.get("action")
    st, steps = cur_step(data)
    is_q = bool(st and st.get("type") in QUESTION_TYPES)
    if a == "open":
        bid = body.get("box")
        if (data["finale"].get("off") if bid == FINALE_ID else bid not in data["_box"]):
            return "нет такой коробки"
        state.update(box=bid, step=0, phase="ask", overlay=None)
        if bid == FINALE_ID:
            start_ai(data)
        return None
    if a == "home":
        if state["box"] and (state["step"] > 0 or state["box"] == FINALE_ID) and state["box"] not in state["opened"]:
            state["opened"].append(state["box"])
        state.update(box=None, step=0, phase="ask")
        return None
    if a == "next":
        if not state["box"]:
            return None
        if is_q and state["phase"] == "ask":
            state["phase"] = "reveal"
        elif state["step"] < len(steps) - 1:
            state["step"] += 1
            state["phase"] = "ask"
            mark_started(data)
        else:
            if state["box"] not in state["opened"]:
                state["opened"].append(state["box"])
            state.update(box=None, step=0, phase="ask")
        return None
    if a == "prev":
        if not state["box"]:
            return None
        if is_q and state["phase"] == "reveal":
            state["phase"] = "ask"
        elif state["step"] > 0:
            state["step"] -= 1
            nst = steps[state["step"]]
            has = nst.get("type") in QUESTION_TYPES and state["answers"].get(nst.get("id"))
            state["phase"] = "reveal" if has else "ask"
        else:
            state.update(box=None, step=0, phase="ask")
        return None
    if a == "goto":
        try:
            state["step"] = max(0, min(int(body.get("step", 0)), len(steps) - 1))
        except (TypeError, ValueError):
            return "bad step"
        state["phase"] = "ask"
        mark_started(data)
        return None
    if a == "reset_q":
        if is_q:
            for k in ("answers", "times", "started"):
                state[k].pop(st["id"], None)
            state["phase"] = "ask"
            mark_started(data)
        return None
    if a == "unopen":
        bid = body.get("box")
        if bid in state["opened"]:
            state["opened"].remove(bid)
        return None
    if a == "overlay":
        o = body.get("overlay")
        state["overlay"] = None if state["overlay"] == o or o not in ("qr", "midnight") else o
        return None
    if a == "gift":  # полночь: карточки с предсказаниями (static/midnight.js)
        g = {"on": False, "open": []} if body.get("reset") else {"on": state["gift"]["on"], "open": list(state["gift"]["open"])}
        if "on" in body:
            g["on"] = bool(body["on"])
        if body.get("guest") in data["_guest"] and body["guest"] not in g["open"]:
            g["open"].append(body["guest"])
        state["gift"] = g
        return None
    if a == "regen_ai":
        start_ai(data, force=True)
        return None
    if a == "reset_all":
        v = state["v"]
        shelve_photos()
        state = fresh_state()
        state["v"] = v + 1
        seen.clear()
        return None
    return "unknown action"


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128  # телефоны и экран держат длинные запросы, очередь по умолчанию (5) мала

    def handle_error(self, request, client_address):
        # телефон заблокировали или закрыли вкладку посреди запроса — это нормально, не пугаем трейсбеком
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, BrokenPipeError, ConnectionAbortedError, TimeoutError)):
            return
        super().handle_error(request, client_address)


def main():
    global JOIN
    if "--reset" in sys.argv:
        try:
            os.remove(STATE_FILE)
            print("  ✓ Прогресс сброшен")
        except FileNotFoundError:
            pass
        shelve_photos()
    data = load_content(force=True)
    load_state()
    gone = data["finale"].get("off") if state["box"] == FINALE_ID else state["box"] and state["box"] not in data["_box"]
    if gone:
        state.update(box=None, step=0, phase="ask")  # раунд, на котором остановились, из игры убрали — начинаем с ёлки
    try:
        httpd = Server(("0.0.0.0", PORT), Handler)
    except OSError as e:
        print("\n  ✗ Порт %d занят — игра уже запущена в другом окне? (%s)\n" % (PORT, e))
        sys.exit(1)
    httpd.daemon_threads = True
    JOIN = compute_join()
    line = "─" * 60
    print("\n" + line)
    print("  2026 WRAPPED — игра запущена")
    print(line)
    print("  Телевизор:  http://localhost:%d/host" % PORT)
    print("  Гости:      %s   (QR на экране)" % JOIN["url"])
    if len(JOIN["ips"]) > 1:
        print("  Другие адреса: " + ", ".join(JOIN["ips"][1:]))
    print("  Тексты финала: " + ("Claude (если есть доступ к API)" if anthropic else "встроенные заготовки"))
    if _content["error"]:
        print("  ⚠ " + _content["error"])
    print("  Остановить: закрыть это окно или Ctrl+C")
    print(line + "\n")
    if "--no-open" not in sys.argv:
        try:
            if sys.platform == "darwin":
                subprocess.Popen(["open", "http://localhost:%d/host" % PORT])
            else:
                webbrowser.open("http://localhost:%d/host" % PORT)
        except Exception:  # noqa: BLE001
            pass
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Игра остановлена. Прогресс сохранён.")


if __name__ == "__main__":
    main()
