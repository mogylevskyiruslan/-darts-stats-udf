#!/usr/bin/env python3
"""
Синхронізатор статистики ВФД.

Читає дві опубліковані Google-таблиці (CSV, без авторизації) і збирає
єдиний data.json для сайту:
  1. "UA darts stat (учасники)" — турніри, учасники, посилання (Nakka/протоколи)
  2. "Призери етапів кубків ВФД" — призери по роках/етапах + підсумковий залік

Запускається щодня через GitHub Actions (.github/workflows/sync.yml).
"""

import csv
import io
import json
import os
import re
import time
import urllib.request
from datetime import datetime, timezone

TOURNAMENTS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTZxNlB-yHQDjWX3Y_n4GCUL_4sY5oLcLeW9rR_MI5zlm2p0YqZmHUUXw07bLw1YTiUg4Ar6bRbn_Dd/pub?output=csv&gid=0"
CHAMPIONS_CSV_URL = "https://docs.google.com/spreadsheets/d/1QWz4s3O0hfLZ5ko8V8fn8Xuy59sa2zfglqyDixnFLNk/export?format=csv&gid=1583448563"
BIO_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSSKkG1BP7xihgTkLgBg6Xju_iUDyNeG65Zn20v8hR6g8WS8m2Rf-DhUHgZueHZVD3FKhmjhJ1OpnsN/pub?output=csv"
PRIZES_MEN_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vR5IoUV8U550qzdDKkLxenpx2LUYMQ8Uccqf9ZdkyP7ruIqdoPt_tX-hQWKhQOnTGc6HG6jiPQmQEuA/pub?output=csv&gid=0"
PRIZES_WOMEN_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vR5IoUV8U550qzdDKkLxenpx2LUYMQ8Uccqf9ZdkyP7ruIqdoPt_tX-hQWKhQOnTGc6HG6jiPQmQEuA/pub?output=csv&gid=109502045"
RATINGS_SOURCES_PATH = "ratings_sources.json"
RATING_HISTORY_PATH = "rating_history.json"
CURRENT_RATING_MEN_URL = "https://docs.google.com/spreadsheets/d/13BTy_ZDFgS1sz5iZ7dKHr1FXnVsbS5hzAS08R91n3as/export?format=csv&gid=583085584"
CURRENT_RATING_WOMEN_URL = "https://docs.google.com/spreadsheets/d/13BTy_ZDFgS1sz5iZ7dKHr1FXnVsbS5hzAS08R91n3as/export?format=csv&gid=964362865"
NAKKA_API_BASE = "https://push.n01darts.com/api/v1"
YOUTUBE_CHANNEL_ID = "UClyHuQB21ETTD7Q6V0cKmXQ"  # Ukrainian Darts Federation
TELEGRAM_CHANNEL = "fullbull"  # інформаційний партнер ВФД

# tdid турнірів, дані Nakka по яких явно биті (незрозумілі символи, аномальна
# кількість 180-ок тощо) — призерів з них показуємо як завжди, але в жодну
# статистику (Рекорди, середні, H2H) ці турніри не потрапляють.
EXCLUDED_STATS_TDIDS = {
    "t_tjq4_1053",  # UDL STAGE 3, Ужгород, 13.04.2024 — биті дані 180-ок
}

OUTPUT_PATH = "data.json"

# Ручні правки персональної статистики (помилки в грі / дані Nakka).
# Ім'я -> максимальний «найкращий checkout», що вважаємо дійсним (більший — скидаємо).
HIGHOUT_CAP_FIX = {
    "Гайсан Марʼяна": 169,   # 16.12.2026: 170 було помилкою в грі
}


def fix_stat(name, stat):
    cap = HIGHOUT_CAP_FIX.get(name)
    if cap is not None and isinstance(stat, dict) and (stat.get("highOut") or 0) > cap:
        stat = dict(stat)
        stat["highOut"] = 0
        stat["highOutCount"] = max(0, (stat.get("highOutCount") or 0) - 1)
    return stat


# Англійські варіанти імен (де автотранслітерація КМУ-2010 не влучила).
# Ключ — ім'я гравця в базі (як в curatedPlayerNames), значення — англійське написання.
# Усі інші імена сайт транслітерує автоматично. Приклад:
#   "Могилевський Руслан": "Mogylevskyi Ruslan",
NAME_EN_OVERRIDES = {
    "Подгурський Анджей": "Podgórski Andrzej",
    "Могилевський Руслан": "Mogylevskyi Ruslan",
}


def fetch_csv(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (vfd-darts-sync)"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode("utf-8-sig")
    return list(csv.reader(io.StringIO(raw)))


def parse_num(s):
    s = (s or "").strip()
    if s in ("", "-"):
        return None
    if "," in s and "." in s:
        # Обидва символи присутні — кома це роздільник ТИСЯЧ (напр. "1,049.60"),
        # а крапка — десятковий роздільник. Просто прибираємо коми.
        s = s.replace(",", "")
    else:
        # Лише кома — це десятковий роздільник (європейський запис, напр. "49,60").
        s = s.replace(",", ".")
    try:
        return float(s) if "." in s else int(s)
    except ValueError:
        return None


def classify_link(url):
    if not url:
        return None
    if "n01darts.com" in url:
        return "nakka"
    if "docs.google.com/document" in url:
        return "protocol_doc"
    if "docs.google.com/spreadsheets" in url:
        return "protocol_sheet"
    if "open.udf.in.ua" in url:
        return "udf_online"
    return "other"


# ---------------------------------------------------------------------------
# 1) "UA darts stat (учасники)"
#    Колонки: A total, B men, C menAvg, D women, E womenAvg, F name, G org,
#    H format, I date, J city, (K пусто), L..P — посилання (додані Apps Script)
# ---------------------------------------------------------------------------
def parse_tournaments(rows):
    tournaments = []
    for row in rows:
        if not row or len(row) < 10:
            continue
        row = row + [""] * (16 - len(row))
        total, men, men_avg, women, women_avg, name, org, fmt, date, city = row[:10]
        chu_category = row[10].strip() if len(row) > 10 else ""
        link_men, link_menavg, link_women, link_womenavg, link_tour = row[11:16]

        name = name.strip()
        date = date.strip()
        # skip header / blank rows: a real row always has a name and a dd.mm.yyyy date
        if not name or not re.match(r"^\d{2}\.\d{2}\.\d{4}$", date):
            continue

        org = org.strip()
        is_udl = org in ("УДЛ", "ЗУДЛ")
        org_norm = "УДЛ/ЗУДЛ" if is_udl else org

        def link_obj(u):
            u = (u or "").strip()
            return {"url": u, "type": classify_link(u)} if u else None

        tournaments.append({
            "total": parse_num(total), "men": parse_num(men), "menAvg": parse_num(men_avg),
            "women": parse_num(women), "womenAvg": parse_num(women_avg),
            "name": name, "org": org_norm, "format": fmt.strip(),
            "date": date, "city": city.strip(), "isUDL": is_udl,
            "chuCategory": chu_category,
            "links": {
                "men": link_obj(link_men),
                "menAvg": link_obj(link_menavg),
                "women": link_obj(link_women),
                "womenAvg": link_obj(link_womenavg),
                "tournament": link_obj(link_tour),
            },
            "medals": None,
        })
    return tournaments


# Посилання на протоколи, які не підтягнулись з таблиці "UA darts stat".
# Ключ: (дата, назва) -> {слот: url}. Підставляється лише якщо слот порожній.
MANUAL_LINK_ADDS = {
    ("15.11.2025", "UDL LVIV CUP"): {
        "women": "https://docs.google.com/document/d/1nXgkNxaXmqZpoXtnouDaPmeKAlytTvcI7F5zcqETFRw/edit?tab=t.0#heading=h.xwcm0395wsjh",
    },
}


def apply_manual_links(tournaments):
    n = 0
    for t in tournaments:
        add = MANUAL_LINK_ADDS.get((t.get("date"), t.get("name")))
        if not add:
            continue
        links = t.setdefault("links", {})
        for slot, url in add.items():
            if not links.get(slot):
                links[slot] = {"url": url, "type": classify_link(url)}
                n += 1
    if n:
        print(f"  Додано {n} посилань на протоколи (ручні джерела)")


# ---------------------------------------------------------------------------
# 2) "Призери етапів кубків ВФД"
#    Рядок 1 (індекс 0): глобальні підписи колонок B..M = "1".."11","ЧУ"
#    Далі йдуть блоки по роках: рядок з роком у колонці A + містами по
#    колонках, потім 3-4 рядки призерів (1-ше, 2-ге, 3-тє... місце).
#    Внизу — підсумкова таблиця медального заліку (шапка "Гравець").
# ---------------------------------------------------------------------------
def parse_prizes(rows):
    if not rows:
        return {}, []

    header = rows[0]
    stage_labels = {}
    for idx, label in enumerate(header):
        if idx == 0:
            continue
        label = label.strip()
        if label:
            stage_labels[idx] = label  # "1".."11" or "ЧУ"

    year_data = {}
    aggregate = []
    in_aggregate = False

    i = 1
    n = len(rows)
    while i < n:
        row = rows[i]
        if not row or not any(c.strip() for c in row):
            i += 1
            continue

        col_a = row[0].strip() if len(row) > 0 else ""
        col_b = row[1].strip() if len(row) > 1 else ""

        if col_b == "Гравець":
            in_aggregate = True
            i += 1
            continue

        if in_aggregate:
            if col_a and len(row) > 6:
                try:
                    rank = int(col_a)
                except ValueError:
                    rank = None
                name = row[1].strip()

                def gi(x):
                    x = (x or "").strip()
                    return int(x) if x.isdigit() else 0

                if name:
                    aggregate.append({
                        "rank": rank, "name": name,
                        "gold": gi(row[2]), "silver": gi(row[3]), "bronze": gi(row[4]),
                        "champUA": gi(row[5]), "total": gi(row[6]),
                    })
            i += 1
            continue

        if re.match(r"^\d{4}$", col_a):
            year = int(col_a)
            year_data.setdefault(year, {})
            city_row = row

            podium_rows = []
            j = i + 1
            while j < n:
                nrow = rows[j]
                if not nrow or not any(c.strip() for c in nrow):
                    break
                ncol_a = nrow[0].strip() if len(nrow) > 0 else ""
                ncol_b = nrow[1].strip() if len(nrow) > 1 else ""
                if re.match(r"^\d{4}$", ncol_a) or ncol_b == "Гравець":
                    break
                podium_rows.append(nrow)
                j += 1

            for col_idx, stage_label in stage_labels.items():
                city = city_row[col_idx].strip() if col_idx < len(city_row) else ""
                if not city:
                    continue
                names = []
                for prow in podium_rows:
                    val = prow[col_idx].strip() if col_idx < len(prow) else ""
                    names.append(val or None)
                while names and names[-1] is None:
                    names.pop()
                if names:
                    year_data[year][stage_label] = {"city": city, "podium": names}
            i = j
            continue

        i += 1

    return year_data, aggregate


def parse_champion_category_header(text):
    """'ЧУ Команди Чоловіки' -> ('команди', 'men'); 'ЧУ мікст' -> ('мікст', None).
    Написано гнучко (регексами), щоб нові категорії, додані в майбутньому в
    таблицю, розпізнавались автоматично без зміни коду."""
    t = text.strip()
    gender = None
    low = t.lower()
    if "чоловіки" in low:
        gender = "men"
        t = re.sub(r"чоловіки", "", t, flags=re.IGNORECASE).strip()
    elif "жінки" in low:
        gender = "women"
        t = re.sub(r"жінки", "", t, flags=re.IGNORECASE).strip()
    t = re.sub(r"^чу\s*", "", t, flags=re.IGNORECASE).strip()
    category_key = t.lower().replace(" ", "")
    return category_key, gender


def parse_champions_sheet(rows, name_index, canonical_names):
    """Парсить таблицю 'Чемпіони України та призери'.
    Формат: рядок-заголовок року (колонка A = рік, B.. = назви категорій), далі
    рядки призерів: у колонці A стоїть місце (1/2/3) на першому рядку місця,
    наступні рядки з порожньою колонкою A належать тому ж місцю (партнери
    пари / склад команди). Блок року триває до наступного заголовка року.
    Розбір НЕ залежить від фіксованої кількості рядків (у старих роках їх
    менше, ніж 12) і ніколи не читає назви категорій ('ЧУ 501DO Чоловіки') як
    імена гравців. Повертає плаский список записів."""
    records = []
    n = len(rows)

    def cell(row, idx):
        return row[idx].strip() if idx < len(row) and row[idx] is not None else ""

    def is_year(row):
        # заголовок блоку: у колонці A рік (допускаємо '2012', '2012.0', '2012 р.') і
        # щось у B, АБО (рік без позначки) >=2 клітинки з назвами категорій 'ЧУ ...'
        a = cell(row, 0)
        if re.match(r"^\d{4}(?:\.0)?\s*(?:р\.?|рік)?$", a, re.IGNORECASE) and cell(row, 1):
            return True
        labels = sum(1 for c in range(1, len(row)) if re.match(r"^чу\s", cell(row, c).lower()))
        return labels >= 2 and place_of(a) is None

    def place_of(text):
        m = re.match(r"^\s*([123])(?:[.,]0+)?\s*(?:м|місце|місц|place|st|nd|rd)?\.?\s*$", text, re.IGNORECASE)
        return int(m.group(1)) if m else None

    def looks_like_label(text):
        low = text.lower()
        return bool(re.match(r"^чу(\s|$)", low)) or bool(re.match(r"^\d{4}(?:\.0)?$", low))

    i = 0
    last_year = None
    while i < n:
        if not is_year(rows[i]):
            i += 1
            continue
        header = rows[i]
        _ym = re.match(r"^(\d{4})", cell(header, 0))
        year = int(_ym.group(1)) if _ym else (last_year if last_year else 0)
        last_year = year
        categories = {}
        for col_idx in range(1, len(header)):
            label = cell(header, col_idx)
            if label:
                categories[col_idx] = parse_champion_category_header(label)
        end = i + 1
        while end < n and not is_year(rows[end]):
            end += 1
        # (place, col) -> імена
        acc = {}
        order = []
        place = None
        for r in rows[i + 1:end]:
            p = place_of(cell(r, 0))
            if p is not None:
                place = p
            if place is None:
                continue
            for col_idx in categories:
                val = cell(r, col_idx)
                if not val or looks_like_label(val):
                    continue
                key = (place, col_idx)
                if key not in acc:
                    acc[key] = []
                    order.append(key)
                nm = resolve_name(val, name_index, canonical_names)
                if nm not in acc[key]:
                    acc[key].append(nm)
        for key in sorted(order, key=lambda k: (k[0], k[1])):
            cat_key, gender = categories[key[1]]
            records.append({"year": year, "category": cat_key, "gender": gender,
                            "place": key[0], "names": acc[key]})
        i = end

    # Стать для категорій без неї (мікст): беремо з цієї ж таблиці - хто з'являється
    # в категоріях "... Чоловіки" / "... Жінки". Так новий призер не пропадає з фільтра.
    seen = {}
    for r in records:
        if r["gender"]:
            for nm in r["names"]:
                seen.setdefault(nm, set()).add(r["gender"])
    for r in records:
        if not r["gender"]:
            gm = {nm: next(iter(seen[nm])) for nm in r["names"] if nm in seen and len(seen[nm]) == 1}
            if gm:
                r["genders"] = gm
    return records


def parse_bio_sheet(rows, name_index, canonical_names):
    """Парсить таблицю 'BIO Гравців' (окрема вкладка, наповнюється самими
    гравцями). Формат: рядок 0 — груповий заголовок ('Дроти' над трьома
    колонками), рядок 1 — реальні заголовки колонок, рядок 2 — рядок
    фільтра (порожній), дані з рядка 3. Повертає {ім'я: {...біо-поля...}},
    включаючи лише НЕПОРОЖНІ поля для кожного гравця."""
    bios = {}
    for row in rows[3:]:
        if len(row) < 2 or not row[1].strip():
            continue
        raw_name = row[1].strip()
        name = resolve_name(raw_name, name_index, canonical_names)

        def cell(idx):
            return row[idx].strip() if idx < len(row) else ""

        bio = {}
        if cell(2):
            bio["nickname"] = cell(2)
        if cell(3):
            bio["profession"] = cell(3)
        if cell(4):
            bio["birthDate"] = cell(4)
        if cell(5):
            bio["region"] = cell(5)
        if cell(6):
            bio["startYear"] = cell(6)
        if cell(7):
            bio["dartsManufacturer"] = cell(7)
        if cell(8):
            bio["dartsModel"] = cell(8)
        if cell(9):
            bio["dartsWeight"] = cell(9)

        if bio:
            bios[name] = bio

    return bios


def build_leaderboard_from_podiums(year_data):
    """Рахує медальний залік самостійно з даних подіумів (а не з таблиці,
    яку користувач вручну підбивав в Excel і де можливі помилки).
    Бронза рахується для КОЖНОГО імені в podium[2:] — тобто за 2013–2024,
    де обидва півфіналісти вважались призерами, це дає по 2 бронзи за етап."""
    from collections import defaultdict

    totals = defaultdict(lambda: {"gold": 0, "silver": 0, "bronze": 0, "champUA": 0})
    for stages in year_data.values():
        for key, entry in stages.items():
            podium = entry.get("podium", [])
            is_chu = key == "ЧУ"
            if len(podium) > 0 and podium[0]:
                totals[podium[0]]["gold"] += 1
                if is_chu:
                    totals[podium[0]]["champUA"] += 1
            if len(podium) > 1 and podium[1]:
                totals[podium[1]]["silver"] += 1
            for name in podium[2:]:
                if name:
                    totals[name]["bronze"] += 1
            for name in entry.get("extraGold") or []:     # друге перше місце (спільне золото)
                if name:
                    totals[name]["gold"] += 1

    rows = []
    for name, t in totals.items():
        total = t["gold"] + t["silver"] + t["bronze"]
        rows.append({
            "name": name, "gold": t["gold"], "silver": t["silver"],
            "bronze": t["bronze"], "champUA": t["champUA"], "total": total,
        })
    rows.sort(key=lambda r: (-r["gold"], -r["silver"], -r["bronze"], r["name"]))
    for i, r in enumerate(rows):
        r["rank"] = i + 1
    return rows


# У таблиці "Призери" міста часто скорочені інакше, ніж у таблиці турнірів
# ("КР" замість "Кривий Ріг" тощо) — без цього зіставлення по місту не
# спрацьовує, і турнір лишається без призерів, хоча дані насправді є.
CITY_ALIASES = {
    "КР": "Кривий Ріг",
    "Волинь": "Луцьк",
    "Київ опен": "Київ",
    "Kyiv Masters": "Київ",
    "Київ Мастерз": "Київ",
    "Київ мастерз": "Київ",
    "UA Open": "Одеса",
}


def normalize_city(city):
    return CITY_ALIASES.get(city, city)


def extract_stage(fmt):
    m = re.search(r"(\d+)\s*етап", fmt)
    if m:
        return m.group(1)
    if "Фінал" in fmt:
        return "FINAL"
    return None


# ---------------------------------------------------------------------------
# "Кубок України" — рейтинги за сезон (15+ вкладок, одна на рік+стать).
# Структура колонок різна з року в рік (інколи є "Місто"/"Регіон", інколи
# немає; кількість етапів різна) — тому визначаємо колонки-з-очками
# автоматично: якщо більшість заповнених клітинок колонки — числа, це
# етап/рейтинг, інакше — описова колонка (Місто, Регіон), яку пропускаємо.
# ---------------------------------------------------------------------------
NAME_SUFFIX_RE = re.compile(r"\s+[+\-=]\d*\s*$")


def clean_player_name(raw):
    """Деякі роки мають доклеєний до імені індикатор зміни місця
    ('Залевський Володимир =', 'Мелашенко Владислав +2') — прибираємо його."""
    return NAME_SUFFIX_RE.sub("", raw.strip()).strip()


def is_mostly_numeric(values):
    # "-" означає "не брав участі в цьому етапі" — це так само "порожньо",
    # як і справжня порожня клітинка, а не текстове значення.
    non_empty = [v for v in values if v.strip() and v.strip() != "-"]
    if not non_empty:
        return False
    numeric = sum(1 for v in non_empty if parse_num(v) is not None)
    return numeric / len(non_empty) >= 0.6


# ---------- Нормалізація підписів колонок рейтингу (русизми → українська) ----------
RATING_COLUMN_WORD_FIXES = {
    "Донбасса": "Донбасу", "Донбаса": "Донбасу",
    "Руданы": "Рудани",
    "Черкассы": "Черкаси",
    "Волыни": "Волині",
    "Киев": "Київ", "Київа": "Києва",
    "ФИНАЛ": "ФІНАЛ", "Финал": "Фінал", "финал": "фінал",
    "Славянск": "Слов'янськ",
    "Мелекино": "Мелекіне",
    "Харьков": "Харків",
    "Хрустальный": "Кришталевий",
    "Этап": "Етап", "этап": "етап",
}


def normalize_rating_column(label):
    """Виправляє російські написання в підписах колонок (Финал → Фінал, Донбасс → Донбас)
    і змішані латиниця/кирилиця в римських цифрах («IІІ етап» → «ІІІ етап»)."""
    if not label:
        return label

    def fix_word(m):
        w = m.group(0)
        return RATING_COLUMN_WORD_FIXES.get(w, w)

    out = re.sub(r"[A-Za-zА-Яа-яІіЇїЄєҐґЁёЫыЭэЪъ'’]+", fix_word, label)
    # римські цифри перед «етап»: якщо в префіксі немає латинської V/X — робимо всі І кириличними
    m = re.match(r"^([IІ]+)( етап.*)$", out)
    if m:
        out = "І" * len(m.group(1)) + m.group(2)
    return out


def parse_ratings_sheet(rows):
    """Розбирає одну вкладку рейтингу. Повертає {"columns": [...], "rows": [...]}
    або None, якщо структура не розпізнана (наприклад, порожня вкладка)."""
    header_idx = None
    for i, row in enumerate(rows):
        if len(row) > 1 and row[1].strip() in ("Гравець", "Name"):
            header_idx = i
            break
    if header_idx is None:
        return None

    header = rows[header_idx]
    data_rows = rows[header_idx + 1:]

    ncols = len(header)
    score_cols = []
    total_col = None
    for c in range(2, ncols):
        col_values = [r[c] if c < len(r) else "" for r in data_rows]
        if not is_mostly_numeric(col_values):
            continue
        label = header[c].split("\n")[0].strip() if header[c].strip() else f"Колонка {c}"
        label = normalize_rating_column(label)
        is_total = bool(re.search(r"рейтинг|сума", header[c], re.IGNORECASE))
        if is_total and total_col is None:
            total_col = c
        else:
            score_cols.append((c, label))

    if total_col is None and score_cols:
        # немає явного підпису "рейтинг"/"сума" — беремо останню числову колонку
        total_col = score_cols[-1][0]
        score_cols = score_cols[:-1]

    if total_col is None:
        return None

    out_rows = []
    for r in data_rows:
        if len(r) < 2 or not r[1].strip():
            continue
        rank_raw = r[0].strip() if len(r) > 0 else ""
        name_raw = r[1].strip()
        if not name_raw:
            continue
        name = clean_player_name(name_raw)
        scores = [parse_num(r[c] if c < len(r) else "") for c, _ in score_cols]
        total = parse_num(r[total_col] if total_col < len(r) else "")
        out_rows.append({"rank": rank_raw, "name": name, "scores": scores, "total": total})

    # сортуємо за рейтингом на випадок, якщо вихідні рядки йшли не по порядку
    out_rows.sort(key=lambda x: -(x["total"] or 0))

    # Перераховуємо саме число місця за фінальною позицією (1,2,3,...), а не
    # довіряємо "сирому" значенню з таблиці — інакше, якщо в джерелі для
    # лідера стояло щось інше за "1" (порожньо, значок тощо), після сортування
    # за сумою перше місце просто "губилось" би з таблиці на сайті.
    for i, row in enumerate(out_rows, start=1):
        row["rank"] = str(i)

    return {"columns": [label for _, label in score_cols], "rows": out_rows}


def build_ratings(sources_path, name_index=None, canonical_names=None):
    try:
        with open(sources_path, encoding="utf-8") as f:
            config = json.load(f)
    except FileNotFoundError:
        print(f"  WARNING: {sources_path} not found, skipping ratings")
        return {}

    ratings = {}
    for sheet in config["sheets"]:
        gid, label = sheet["gid"], sheet["label"]
        year_match = re.search(r"\d{4}", label)
        year = year_match.group(0) if year_match else "0000"
        gender = "women" if "Жін" in label else "men"
        key = f"{gender}_{year}"

        csv_url = f"https://docs.google.com/spreadsheets/d/{config['spreadsheetId']}/export?format=csv&gid={gid}"
        try:
            rows = fetch_csv(csv_url)
            parsed = parse_ratings_sheet(rows)
            if parsed:
                if name_index is not None:
                    for row in parsed["rows"]:
                        row["name"] = resolve_name(row["name"], name_index, canonical_names)
                parsed["label"] = label
                parsed["year"] = year
                parsed["gender"] = gender
                ratings[key] = parsed
                print(f"  {label}: {len(parsed['rows'])} players, {len(parsed['columns'])} stages")
            else:
                print(f"  {label}: could not parse (unrecognised structure), skipping")
        except Exception as e:
            print(f"  {label}: fetch failed ({e}), skipping")
    return ratings


# ---------------------------------------------------------------------------
# Nakka (n01darts.com) — реальна статистика й призери напряму з офіційного
# публічного API (без авторизації, без оплати — тільки читання):
# https://push.n01darts.com/api/v1/n01_api_manual_en.html
# ---------------------------------------------------------------------------
NAKKA_TDID_RE = re.compile(r"[?&]id=([a-zA-Z0-9_]+)")


def extract_tdid(url):
    """Дістає tdid (наприклад 't_NtXd_3172') з посилання на n01darts.com."""
    if not url or "n01darts.com" not in url:
        return None
    m = NAKKA_TDID_RE.search(url)
    return m.group(1) if m else None


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (vfd-darts-sync)"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


# ---- Checkout % (estimated): порт n01_checkout_est.js (Ohno Tomoaki) ----
_CE_BOARD = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
_CE_BOGEY = {159, 162, 163, 165, 166, 168, 169}
_CE_LEAVE_RANK = {32: 0, 40: 1, 16: 2, 24: 3, 36: 4, 20: 5, 8: 6, 12: 7, 4: 8, 18: 9, 28: 10, 38: 11, 2: 12, 10: 13, 6: 14, 14: 15, 22: 16, 26: 17, 30: 18, 34: 19, 50: 20}
_CE_SPECIAL = {99: 19, 101: 17, 104: 18, 107: 19, 110: 20}
_CE_NEIGH = {_CE_BOARD[i]: (_CE_BOARD[i - 1], _CE_BOARD[(i + 1) % 20]) for i in range(20)}


def _ce_is_double(r):
    return r == 50 or (2 <= r <= 40 and r % 2 == 0)


def _ce_setup_single(r):
    for lv in (32, 16, 8, 4, 2):
        if lv < r:
            return ("S", r - lv)
    return ("S", 1)


def _ce_setup_treble(r):
    best, best_cost = None, 0
    for x in range(20, 0, -1):
        leave = r - 3 * x
        if not _ce_is_double(leave):
            continue
        cost = _CE_LEAVE_RANK[leave]
        if x < 15:
            cost += 10
        if x < 10:
            cost += 10
        if best is None or cost < best_cost:
            best, best_cost = ("T", x), cost
    return best


_CE_TARGETS = {}


def _ce_target(r):
    t = _CE_TARGETS.get(r)
    if t is not None:
        return t
    if r <= 1 or r > 170 or r in _CE_BOGEY:
        t = ("T", 20)
    elif r == 50:
        t = ("B", 25)
    elif r <= 40 and r % 2 == 0:
        t = ("D", r // 2)
    elif r < 40:
        t = _ce_setup_single(r)
    elif r <= 52:
        t = ("S", r - 32)
    elif r <= 60:
        t = ("S", r - 40)
    elif r <= 98:
        t = _ce_setup_treble(r) or ("T", 20)
    elif r in _CE_SPECIAL:
        t = ("T", _CE_SPECIAL[r])
    else:
        t = ("T", 20)
    _CE_TARGETS[r] = t
    return t


def _ce_clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def _ce_params(avg3):
    a = avg3 if avg3 > 0 else 50
    pd = _ce_clamp(0.004 * a + 0.01, 0.08, 0.5)
    return {"pt": _ce_clamp(0.0055 * a - 0.14, 0.03, 0.6),
            "ps": _ce_clamp(0.5 + 0.0035 * a, 0.5, 0.9),
            "pd": pd, "pb": _ce_clamp(pd * 0.7, 0.05, 0.4)}


def _ce_outcomes(target, p):
    k, n = target
    nb = _CE_NEIGH.get(n, (1, 5))
    if k == "T":
        m = 1 - p["pt"]
        return [(3 * n, p["pt"], 0), (n, m * .55, 0), (nb[0], m * .15, 0), (nb[1], m * .15, 0),
                (3 * nb[0], m * .04, 0), (3 * nb[1], m * .04, 0), (0, m * .07, 0)]
    if k == "S":
        m = 1 - p["ps"]
        return [(n, p["ps"], 0), (nb[0], m * .35, 0), (nb[1], m * .35, 0), (3 * n, m * .15, 0), (0, m * .15, 0)]
    if k == "D":
        m = 1 - p["pd"]
        return [(2 * n, p["pd"], 1), (n, m * .5, 0), (0, m * .5, 0)]
    m = 1 - p["pb"]
    lst = [(50, p["pb"], 1), (25, m * .55, 0)]
    lst += [(i, m * .45 / 20, 0) for i in range(1, 21)]
    return lst


def _ce_aggregate(s, p):
    w = [0.0] * 175
    wa = [0.0] * 175
    level = [(s, 0, 1.0)]
    for dart in (1, 2, 3):
        nxt = {}
        order = []
        for r, att, pr in level:
            target = _ce_target(r)
            a = att + (1 if (target[0] in ("D", "B") and _ce_is_double(r)) else 0)
            for dec, pp, fin in _ce_outcomes(target, p):
                prob = pr * pp
                if prob <= 0:
                    continue
                left = r - dec
                o = -1
                if left < 0 or left == 1 or (left == 0 and fin != 1):
                    o = 0
                elif left == 0:
                    o = dart
                elif dart >= 3:
                    o = 4 + left
                if o >= 0:
                    w[o] += prob
                    wa[o] += prob * a
                else:
                    key = (left, a)
                    if key not in nxt:
                        nxt[key] = [left, a, 0.0]
                        order.append(key)
                    nxt[key][2] += prob
        level = [tuple(nxt[k]) for k in order]
    return w, wa


def _ce_heuristic(left, old, finish):
    def setup_ok(o):
        return o < 99 or o in (100, 101, 104, 107, 110)
    if left == 0:
        if old > 50:
            if setup_ok(old):
                return 1 if finish == 1 else finish - 1
            return 1
        if old == 50 or (old <= 40 and old % 2 == 0):
            return finish
        return 1 if finish == 1 else finish - 1
    if left == old or left < 50:
        if old > 50:
            if setup_ok(old):
                return 2 if (left == old or left <= 40) else 1
            if old <= 158 or old in (160, 161, 164, 167, 170):
                return 1
            return 0
        if old == 50 or (old <= 40 and old % 2 == 0):
            return 3 if (left == old or left <= 40) else 1
        return 2 if (left == old or left <= 40) else 0
    return 0


def _ce_expect(s, e, n, p):
    if s > 170 or s < 2 or s in _CE_BOGEY:
        return 0
    key = (s, e, n)
    memo = p["_memo"]
    if key in memo:
        return memo[key]
    obs = p["_obs"].get(s)
    if obs is None:
        obs = p["_obs"][s] = _ce_aggregate(s, p)
    idx = [n] if e == 0 else ([0, 4 + s] if e == s else [4 + e])
    wsum = sum(obs[0][i] for i in idx)
    asum = sum(obs[1][i] for i in idx)
    res = asum / wsum if wsum > 0 else _ce_heuristic(e, s, n if e == 0 else 0)
    memo[key] = res
    return res


def _ce_calc_avg3(stat):
    darts = stat.get("darts") or 0
    a = stat.get("a") or 0
    if darts > 0:
        v = (stat.get("score") or 0) / darts * 3
        if a > 0:
            v = (v + a) / ((stat.get("acnt") or 0) + 1)
        return v
    if a > 0:
        return a / (stat.get("acnt") or 1)
    return None


def nakka_checkout_est(stat):
    """Повертає (finishes, attempts) як Checkout % (estimated) на Nakka, або None."""
    co = stat.get("co")
    if not co:
        return None
    counts = {}
    finishes = 0
    for key, c in co.items():
        try:
            s, e, n = (int(x) for x in key.split(","))
        except ValueError:
            continue
        if s > 170 or s < 2 or s in _CE_BOGEY:
            continue
        counts[(s, e, n)] = counts.get((s, e, n), 0) + c
        if e == 0:
            finishes += c
    a3 = _ce_calc_avg3(stat)
    base = _ce_params(a3 if a3 is not None else 0)
    pd = base["pd"]
    attempts = 0.0
    for _ in range(20):
        p = {"pt": base["pt"], "ps": base["ps"], "pd": pd,
             "pb": max(0.05, min(0.4, pd * 0.7)), "_memo": {}, "_obs": {}}
        attempts = sum(c * _ce_expect(s, e, n, p) for (s, e, n), c in counts.items())
        if attempts <= 0 or finishes == 0:
            break
        nxt = _ce_clamp(finishes / attempts, 0.03, 0.7)
        if abs(nxt - pd) < 0.0005:
            pd = nxt
            break
        pd = nxt
    return (finishes, attempts) if attempts > 0 else None


def nakka_checkout_pct(stat):
    """Checkout % (estimated), точно як на сторінці турніру Nakka (0–100, 2 знаки)."""
    r = nakka_checkout_est(stat)
    if not r:
        return None
    return round(r[0] / r[1] * 100, 2)


def player_avg(stat):
    darts = stat.get("darts") or 0
    score = stat.get("score") or 0
    if darts <= 0:
        return None
    return round(score / darts * 3, 2)


def fetch_nakka_tournament(tdid, cache):
    """Тягне список учасників (tpid->ім'я) і статистику для одного tdid.
    Кешується, бо той самий tdid іноді трапляється в кількох колонках."""
    if tdid in cache:
        return cache[tdid]

    result = None
    try:
        get_resp = fetch_json(f"{NAKKA_API_BASE}/tournament/get?tdid={tdid}&entry=1")
        time.sleep(0.05)
        stats_resp = fetch_json(f"{NAKKA_API_BASE}/tournament/stats?tdid={tdid}&kind=stats_list")
        time.sleep(0.05)

        if get_resp.get("result") == 0 and stats_resp.get("result") == 0:
            entries = {
                e["tpid"]: e["name"]
                for e in get_resp.get("tournament", {}).get("entry_list", [])
                if "tpid" in e and "name" in e
            }
            result = {"entries": entries, "stats": stats_resp.get("stats", {})}
    except Exception as e:
        print(f"    Nakka API fetch failed for {tdid}: {e}")

    cache[tdid] = result
    return result


def build_name_index(*name_lists):
    """Будує словник 'Прізвище' -> 'Прізвище Ім'я', але ТІЛЬКИ для прізвищ,
    де в нашій базі є РІВНО ОДНА людина. Якщо прізвище носять кілька різних
    гравців (напр. і "Гринів Олександр", і "Гринів Юрій") — беремо його
    заднім числом, оскільки автоматично вгадати, кого мали на увазі,
    неможливо, і це раніше призводило до помилкового злиття різних людей."""
    by_surname = {}
    for names in name_lists:
        for name in names:
            if not name:
                continue
            parts = name.strip().split()
            if len(parts) < 2:
                continue
            surname = parts[0]
            by_surname.setdefault(surname, set()).add(name.strip())
    return {surname: next(iter(variants)) for surname, variants in by_surname.items() if len(variants) == 1}


def build_canonical_names(*name_lists):
    """Повний список канонічних імен (для нечіткого зіставлення ЦІЛОГО
    імені) — беремо з найнадійнішого джерела: самостійно порахований
    медальний залік (він завжди українською, завжди "Прізвище Ім'я")."""
    from collections import Counter
    counter = Counter()
    for names in name_lists:
        for name in names:
            if name and len(name.strip().split()) >= 2:
                counter[name.strip()] += 1
    # найчастіші написання йдуть першими — при однаковій схожості обирається популярніший варіант
    return [name for name, _ in counter.most_common()]


# Пари імен, які насправді позначають ОДНУ Й ТУ Ж людину (підтверджено
# вручну) — прізвище там настільки різне, що жоден автоматичний алгоритм
# зіставлення не може (і не повинен) вгадати це сам. Ключ -> буде замінено
# на значення.
# Єдине, вручну перевірене джерело правди для глобального пошуку гравця на
# сайті ("Знайти гравця"). НЕ збирається динамічно з живих даних (Nakka,
# рейтинги тощо) — саме динамічний збір і спричиняв постійні дублікати та
# витік пар/команд у пошук. Це статичний список, вручну звірений і виправлений
# у Excel-файлі; оновлюється лише коли власник сайту надсилає новий
# перевірений список.
CURATED_PLAYER_NAMES = [
    "Подгурський Анджей",   # 31.12.2026: повернуто (Podgórski Andrzej, грав в УДЛ)
    "Абчугський Олександр",
    "Аванесов Артур",
    "Аверін Сергій",
    "Агневщиков Олег",
    "Агневщиков Юрій",
    "Агневщиков Анатолій",
    "Адамко Тарас",
    "Акользін Дмитро",
    "Алексеєнко Олександр",
    "Алхімов Андрій",
    "Ананенко Альона",
    "Ананенко Сергій",
    "Андоськін Олександр",
    "Андрощук Олександр",
    "Андрєєв Антон",
    "Антіпов Денис",
    "Антіпов Іван",
    "Анісімов Денис",
    "Анісімов Іван",
    "Анісімова Світлана",
    "Аніщик Денис",
    "Арійчук Наталія",
    "Арійчук Олександр",
    "Арійчук Святослав",
    "Аспербаккен Кай",
    "Афонін Генадій",
    "Ахтирский Євген",
    "Ашколуненко Михайло",
    "Бабанін Дмитро",
    "Багрянцев Іван",
    "Бадира Олександр",
    "Байдоха Анатолій",
    "Балаж Людвик",
    "Баранов Олександр",
    "Барсуков Віталій",
    "Баширов Ярослав",
    "Баштаннік Дмитро",
    "Бейреш Ласло",
    "Белянін Андрій",
    "Беляєв Сергій",
    "Бендрик Олег",
    "Березін Руслан",
    "Береш Карол",
    "Берніков Олексій",
    "Бершак Єлизавета",
    "Бистров Володимир",
    "Богдан Віталій",
    "Богданова Діна",
    "Бойчук Людмила",
    "Бондаренко Валерій",
    "Бондарєв Євген",
    "Борисенко Сергій",
    "Борисова Марина",
    "Боровик Олександр",
    "Бородулін Дмитро",
    "Бородуліна Ганна",
    "Боцюн Костянтин",
    "Боярчук Ірина",
    "Боєв Віктор",
    "Братченко Вадим",
    "Брежнєв Олександр",
    "Брежнєв Сергій",
    "Бреус Неля",
    "Бублик В'ячеслав",
    "Бублик Лідія",
    "Бугаєнко Олександр",
    "Будик Борис",
    "Будик Зоя",
    "Букетова Ірина",
    "Бульбах Вадим",
    "Буравльов Костянтин",
    "Бургелов Олег",
    "Бустебакке Роар",
    "Бутов Олександр",
    "Бутрій Володимир",
    "Буханцов Тарас",
    "Бушуй Олексій",
    "Бушуй Сергій",
    "Бєлов Артем",
    "Білаш Вікторія",
    "Білодід Христина",
    "Білоус Данило",
    "Білоус Жанна",
    "Білоус Іван",
    "Бінат Ігор",
    "Валуце Олексій",
    "Ванда Євген",
    "Варварук Євген",
    "Варивода Володимир",
    "Варивода Сергій",
    "Василевський Володимир",
    "Васильков Владислав",
    "Васюра Андрій",
    "Ватт Денніс",
    "Вахнюк Дмитро",
    "Вацлавскі Лукаш",
    "Ващенко Євген",
    "Ващук Павло",
    "Ведмідь Андрій",
    "Веремєєв Богдан",
    "Верхоляк Богдан",
    "Верхоляк Любомир",
    "Верхоляк Роман",
    "Виговський Антон",
    "Вільданов Ігор",
    "Вісковатова Ганна",
    "Витковський Анатолій",
    "Вишневецький Олег",
    "Вишневський Олег",
    "Владика Юрій",
    "Власенко Віталій",
    "Волков Владислав",
    "Воловод Ростислав",
    "Волчук Руслан",
    "Вонхольський Олександр",
    "Воронюк Михайло",
    "Воронін Олександр",
    "Вінничук Микола",
    "Вінцюк Тарас",
    "Вісковатова Ганна",
    "Гавриленко Владислав",
    "Гавриленко Роман",
    "Гавриш Ольга",
    "Гайсан Ангеліна",
    "Гайсан Марʼяна",
    "Гакман Степан",
    "Галичанський Артур",
    "Галичанський Тімур",
    "Галуба Ярек",
    "Ганечко Арина",
    "Ганечко Марина",
    "Гарапко Інна",
    "Гарасимчук Игор",
    "Генерал Андрій",
    "Герасименко Юлія",
    "Герман Олег",
    "Гетманцев Олександр",
    "Глаголева Тетяна",
    "Гладка Ірина",
    "Глущенко Віталій",
    "Гниденко Валентин",
    "Гнилосир Сергій",
    "Гой Оксана",
    "Гойколов Олександр",
    "Головень Юрій",
    "Гончаренко Мар'яна",
    "Гончаренко Олександр",
    "Гончаренко Інна",
    "Гончаров Едуард",
    "Гончарова Марина",
    "Гордієнко Христина",
    "Горняк Іштван",
    "Городецький Ілля",
    "Горяйнова Марія",
    "Гоян Дмитро",
    "Градовий Сергій",
    "Гриб Олександр",
    "Григоренко Андрій",
    "Григоренко Віктор",
    "Григоренко Денис",
    "Григоренко Костянтин",
    "Гринько Віталій",
    "Гринів Олександр",
    "Гринів Юрій",
    "Грицай Іван",
    "Гросов Олексій",
    "Грушовець Ольга",
    "Грєков Юрій",
    "Губа Дмитро",
    "Губіна Наталія",
    "Гудзь Ліна",
    "Гулякевич Олексей",
    "Гурський Борис",
    "Гутнік Анатолій",
    "Данилюк Олександр",
    "Дегтярьов Михайло",
    "Денисьєв Олександр",
    "Денисьєв Ілля",
    "Денов Микола",
    "Деркач Дмитро",
    "Десинський Максим",
    "Дещенко Юрій",
    "Дзебань Дмитро",
    "Дзюбій Юлія",
    "Дмитров Дмитро",
    "Добровольський Жолудь",
    "Доган Ісмаіл",
    "Долганенко Денис",
    "Доманін Євген",
    "Дорошенко Ігор",
    "Дроздов Євген",
    "Дрєєв Олександр",
    "Діденко Оксана",
    "Дідов Василь",
    "Еріксон Хенінг",
    "Жадан Олександр",
    "Жигура Віталій",
    "Жук Валерій",
    "Жуковський Микола",
    "Журавель Алла",
    "Заборний Андрій",
    "Заволокін Дмитро",
    "Зайцева Інна",
    "Закіров Марат",
    "Залевський Володимир",
    "Зарайський Володимир",
    "Захарова Зоя",
    "Зварич Віктор",
    "Зволякевич Олена",
    "Звягін Юрій",
    "Звягіна Анастасія",
    "Звєздін Євген",
    "Зеленько Віталій",
    "Зелюкіна Світлана",
    "Зелінська Катерина",
    "Зеркаль Сергій",
    "Зиков Андрій",
    "Зольдін Фелікс",
    "Зольдіна Євгенія",
    "Зотов Іван",
    "Зотова Анна",
    "Зубаль Василь",
    "Зубков Юрій",
    "Зуєв Олег",
    "Зязюля Андрій",
    "Кабанова Світлана",
    "Казинський Олег",
    "Калаур Інна",
    "Каліберда Володимир",
    "Калінін Роман",
    "Калініченко Едуард",
    "Калініченко Сергій",
    "Камельков Євген",
    "Камелькова Валерія",
    "Камелькова Людмила",
    "Каменицки Тибор",
    "Кандяк Павло",
    "Каньшин Олександр",
    "Капран Анастасія",
    "Капран Олександр",
    "Кара Євген",
    "Карабан Юрій",
    "Караман Михайло",
    "Карнаух Валентина",
    "Карпевич Олександр",
    "Карпенко Юрій",
    "Касапчук Анастасія",
    "Касьянов Вадим",
    "Катишев Олександр",
    "Качура Катерина",
    "Квасков Павло",
    "Квиклене Рената",
    "Кенес Василій",
    "Кива Дмитро",
    "Кива Ірина",
    "Кисельов Дмитро",
    "Клочек Ксенія",
    "Клочков Володимир",
    "Клочко Марина",
    "Клюйков Роман",
    "Князь Каріна",
    "Кобзар Ігор",
    "Коваленко Віктор",
    "Коваль Анастасія",
    "Коваль Олександр",
    "Ковальов Андрій",
    "Ковальов Дмитро",
    "Ковач Золтан",
    "Козирєв Олександр",
    "Козловський Богдан",
    "Козлюк Дмитро",
    "Колесніков Юрій",
    "Колодяжний Костянтин",
    "Коломієць Андрій",
    "Коломієць Ганна",
    "Коломієць Олена",
    "Кондарюк Микола",
    "Коновалов Олег",
    "Конопченко Віктор",
    "Конопченко Данило",
    "Корб'як Ігор",
    "Кордівський Арсен",
    "Король Василь",
    "Корольова Еліна",
    "Коропкін Євген",
    "Коростельов Дмитро",
    "Корпусов Андрій",
    "Корчак Вікторія",
    "Корчак Сергій",
    "Косигіна Ольга",
    "Косолапов Олег",
    "Костильов Євгеній",
    "Костів Валерія",
    "Костів Оксана",
    "Котенко Олег",
    "Котляр Юрій",
    "Котнюк Богдан",
    "Котузяк Олег",
    "Котулек Еркут",
    "Крамський Кирило",
    "Крамський Сергій",
    "Краплін Игор",
    "Кременецький Іван",
    "Крестніков Юрій",
    "Криницький Юрій",
    "Крутій Володимир",
    "Кубчинський Микола",
    "Кудрявцев Руслан",
    "Кудрявцев Євген",
    "Кудінов Павло",
    "Кузнєцов Павло",
    "Кузнєцова Вікторія",
    "Кузовкін Сергій",
    "Кузьменко Роман",
    "Кулаков Володимир",
    "Кульбаченко Олег",
    "Кулік Віталій",
    "Кулінчик Дмитро",
    "Кумовицький Павло",
    "Кунченко Євген",
    "Кураш Богдан",
    "Кургузов Олег",
    "Курочка Євген",
    "Куча Валерій",
    "Куча Леонід",
    "Кучеренко Наталя",
    "Кучмій Андрій",
    "Кідиба Антон",
    "Кільчицький Олександр",
    "Кіфор Ярослав",
    "Лабик Ілля",
    "Лавренюк Сергій",
    "Лавринчук Катерина",
    "Лагутін Андрій",
    "Ланда Володимир",
    "Ландин Ілля",
    "Лановенко Ксенія",
    "Ларіна Тетяна",
    "Ледєньов Вадим",
    "Ледєньова Наталія",
    "Лемещук Олександр",
    "Леонова Єлізавета",
    "Лепень Олександр",
    "Лец Дмитро",
    "Лещенко Юрій",
    "Липчевский Артур",
    "Лисаков Олексій",
    "Лобода Валерій",
    "Логоша Євген",
    "Лопиш Норбер",
    "Лопухова Ганна",
    "Лосєва Марія",
    "Луговська Людмила",
    "Лужанков Дмитро",
    "Лузан Юлія",
    "Лук'янов Євген",
    "Луков Олександр",
    "Лукова Вікторія",
    "Львов Роман",
    "Льохарт Олег",
    "Льянов Олег",
    "Любих Сергій",
    "Лясота Наталія",
    "Лях Світлана",
    "Лізенер Леон",
    "Мажан Костянтин",
    "Макагон Сергій",
    "Макаєв Віктор",
    "Малюхович Євген",
    "Мамика Олександр",
    "Марет Лійрі",
    "Марига Руслан",
    "Марков Сергій",
    "Мартов Володимир",
    "Марфола Оксана",
    "Марченко Денис",
    "Масловський Михайло",
    "Маслянок Вікторія",
    "Маслій Євген",
    "Матвиєнков Дмитро",
    "Матвіїшин Михайло",
    "Матейчук Юрій",
    "Матус Олег",
    "Матюшенко Володимир",
    "Матійцов Ростислав",
    "Махневич Валерій",
    "Мегера Олександра",
    "Медведєв Олександр",
    "Медведєв Максим",
    "Медведєв Олександр",
    "Медведєв Єгор",
    "Медвєдська Людмила",
    "Мелах Костянтин",
    "Мелашенко Владислав",
    "Мельник Вікторія",
    "Мельниченко Оксана",
    "Мельтєва Ірина",
    "Мигалюк Родіон",
    "Микитин Ярослав",
    "Миколюк Яна",
    "Мильо Тарас",
    "Миндра Євген",
    "Митчик Тетяна",
    "Могилевський Руслан",
    "Мойсеєнков Дмитро",
    "Мойсюк Віталій",
    "Мокан Денис",
    "Мокан Микола",
    "Молдован Вероніка",
    "Молдован Емілія",
    "Молдован Сергій",
    "Молодецкий Ростислав",
    "Молчанов Михайло",
    "Момот Сергій",
    "Мороз Артем",
    "Мороз Владислав",
    "Мороз Сергій",
    "Мороз Ігор",
    "Морозов Андрій",
    "Морозов Сергій",
    "Мороко Максим",
    "Мотуз Едуард",
    "Мотуз Єгор",
    "Моісеєнко Віталіна",
    "Мустафаєв Ільмій",
    "Мутило Максим",
    "Мінченок Юрій",
    "Набільський Сергій",
    "Навойчик Віталій",
    "Навроцький Дмитро",
    "Надводнюк Ганна",
    "Назаренко Владислав",
    "Назаренко Олександр",
    "Назаренко Олексій",
    "Назаренко Ольга",
    "Науменко Віталій",
    "Невінчаний Едуард",
    "Некрістов Станіслав",
    "Некрістова Наталія",
    "Нестеренко Олена",
    "Нечипуренко Артем",
    "Ниценко Ольга",
    "Новак Андрій",
    "Новак Едуард",
    "Новосад Богдан",
    "Новікова Зоя",
    "Носовський Дмитро",
    "Носівець Сергій",
    "Нужнова Тетяна",
    "Нємцов Віталій",
    "Ніколаєнко Євген",
    "Ніколенко Ігор",
    "Нікітіч Сергій",
    "Ніщик Володимир",
    "Ніщик Юліана",
    "Овелько Антон",
    "Овсієнко Євген",
    "Овчаренко Антон",
    "Овчаренко Сергій",
    "Огурцов Дмитро",
    "Озджан Мустафа",
    "Окуліцький Євген",
    "Олег Волощук",
    "Олексенко Олександр",
    "Олійник Надія",
    "Омельченко Владислав",
    "Омельченко Володимир",
    "Омелянченко Олександр",
    "Омесь Ілля",
    "Онуфраш Іван",
    "Оніщенко Тетяна",
    "Опоченко Олег",
    "Осадча Юлія",
    "Острадчук Вадим",
    "Орєшкін Олександр",
    "Пунцуле Аніта",
    "Стрільченя Христина",
    "Остромецький Влад",
    "Оттерлей Ендре",
    "Павзюк Олег",
    "Павленко Сергій",
    "Павлов Олександр",
    "Павлюк Анастасія",
    "Павлюченко Марина",
    "Пайзак Синтія",
    "Пайзак Томаш",
    "Паламар Оксана",
    "Палахіна Альона",
    "Пальонний Ігор",
    "Панасюк Лілія",
    "Панасюк Сергій",
    "Панченко Олексій",
    "Пасічніченко Артем",
    "Паскару Габріель",
    "Пекарук Олексій",
    "Пекарук Ілля",
    "Пенчук Василь",
    "Перес Володимир",
    "Перетятько Тетяна",
    "Пермякова Ольга",
    "Петрик Наталія",
    "Петрик Олександр",
    "Петухов Валерій",
    "Пивошенко Максим",
    "Пивошенко Олена",
    "Пирсіков Олександр",
    "Писаревський Віталій",
    "Плакса Андрій",
    "Плакса Володимир",
    "Пламада Денис",
    "Плуталов Андрій",
    "Поденко Олена",
    "Подкопаєв Андрій",
    "Подольський Святослав",
    "Подольчук Антон",
    "Покладок Олег",
    "Полтавець Світлана",
    "Полторацький Олександр",
    "Полторацький Сергій",
    "Полунін Максим",
    "Поляков-Лагода Артур",
    "Пометун Руслан",
    "Пономаренко Денис",
    "Понтус Андрій",
    "Попков Андрій",
    "Попов Юрій",
    "Попова Наталія",
    "Попович Андрій",
    "Попович Карл",
    "Потан Лілія",
    "Почапський Василь",
    "Почепко Сергій",
    "Почкай Андрій",
    "Почкай Маріанна",
    "Приходько Сергій",
    "Приходько Євген",
    "Пєлєнов Сергій",
    "Пістружак Дарія",
    "Пішта Людмила",
    "Пішта Іван",
    "Радіонов Олександр",
    "Радіонова Дарʼя",
    "Разінков Олександр",
    "Рашоянц Ігор",
    "Редзюк Евгений",
    "Редзюк Тетяна",
    "Решат Нурі Аслан",
    "Рижиков Сергій",
    "Рихлюк Олександр",
    "Ровенчук Влада",
    "Ровенчук Володимир",
    "Рогаля Марк",
    "Рогов Віталій",
    "Роговий Ігор",
    "Роземберський Іосіф",
    "Розловський Андрій",
    "Романенко Кирило",
    "Романов Олександр",
    "Ромашко Віталій",
    "Руденко Анна",
    "Рукавишников Микола",
    "Русанов Андрій",
    "Рутенберг Дмитро",
    "Сабунджуоглу Алі Енвер",
    "Савенков Антон",
    "Савчук Володимир",
    "Сагайдачный Роман",
    "Садохін Олег",
    "Сальніков Павло",
    "Самодій Петро",
    "Сапронов Петро",
    "Сарапін Олександр",
    "Сарія Олександр",
    "Сас Олег",
    "Сафаров Олександр",
    "Сахаров Сергій",
    "Саїнчук Тетяна",
    "Свирид Марія",
    "Свіда Олексій",
    "Свіда Юрій",
    "Севостьянов Юрій",
    "Секелі Пал",
    "Селєзньов Олександр",
    "Селіхова Тетяна",
    "Семейко Віталій",
    "Сень Микола",
    "Сергеєв Андрій",
    "Сергєєв Кирило",
    "Сергєєв Олексій",
    "Сидельникова Ганна",
    "Сидоренко Дмитро",
    "Сидоренко Олександр",
    "Силюк Володимир",
    "Сиром'ятников Олександр",
    "Скакун Ірина",
    "Скарлат Дмитро",
    "Скарлат Олександр",
    "Скиданчук Віктор",
    "Скрипай Дмитро",
    "Скуртов Дмитро",
    "Скуртова Анастасія",
    "Смик Володимир",
    "Смищенко Артем",
    "Смірнова Світлана",
    "Снурніков Артем",
    "Соколов Володимир",
    "Соколов Роман",
    "Соколова Вікторія",
    "Соловйова Наталія",
    "Соловьова Юлія",
    "Солтис Андрій",
    "Солтис Ганна",
    "Солтис Микита",
    "Сорокотяга Олег",
    "Софлюк Юлія",
    "Спекторенко Катерина",
    "Старіков Володимир",
    "Сташевський Валентин",
    "Стебелько Ігор",
    "Стейер Себастьян",
    "Степаненко Віталій",
    "Степанець Віталіна",
    "Степанець Ольга",
    "Стецишин Віталій",
    "Стецюк Володимир",
    "Стецюра Олена",
    "Стомаченко Ксенія",
    "Сторожук Дмитро",
    "Стребиж Тетяна",
    "Субаши Алпер",
    "Сулім Роман",
    "Суслова Євгенія",
    "Сіташ Габор",
    "Тараненко Лілія",
    "Тарасенко Андрій",
    "Тарасюк Юрій",
    "Теличко Антон",
    "Телятник Максим",
    "Терещенко Любов",
    "Терновий Олександр",
    "Тесленко Кирило",
    "Тимонова Діана",
    "Тимченко Михайло",
    "Титков Олег",
    "Тиханов Юрій",
    "Тихобаєва Вікторія",
    "Тихоненко Віктор",
    "Тихонченко Віталій",
    "Ткаченко Сергій",
    "Ткачук Сергій",
    "Товт Золтан",
    "Томків Ірина",
    "Томчук Олег",
    "Топко Андрій",
    "Топко Олександр",
    "Топчу Владислав",
    "Топчук Анатолій",
    "Торський Тарас",
    "Торський Євген",
    "Точка Петро",
    "Трофімов Дмитро",
    "Троценко Артем",
    "Трубецькой Петро",
    "Тужикова Світлана",
    "Тямолов Роман",
    "Тямолов Ростислав",
    "Тіщенко Богдан",
    "Удовиченко Едуард",
    "Улезко Анатолій",
    "Усетс Терьєр",
    "Усик Артем",
    "Усик Сергій",
    "Утембаєв Андрій",
    "Фатех Дін",
    "Федоришина Алла",
    "Федотова Ірина",
    "Федуна Віктор",
    "Федуна Ігор",
    "Ферар Крістіна",
    "Ферар Максим",
    "Фехтел Анатолій",
    "Фирсиков Виктор",
    "Форманюк Андрій",
    "Франчук Андрій",
    "Філіпець Дмитро",
    "Фісяк Павло",
    "Халеєв Костянтин",
    "Харченко Тетяна",
    "Ходяков Володимир",
    "Ходєєв Микола",
    "Холліуелл Вейн",
    "Хоменко Андрій",
    "Хоменко Владислав",
    "Хоменко Володимир",
    "Хоміч Володимир",
    "Худяшов Станіслав",
    "Хуренко Сергій",
    "Хусаінов Сергій",
    "Хімко Олександр",
    "Хімчак Сергій",
    "Царолунга Дмитро",
    "Цебратенко Андрій",
    "Цибух Антон",
    "Циганков Павло",
    "Цитович Андрій",
    "Цілуйко Владислав",
    "Чабанова Анна",
    "Чайковський Руслан",
    "Чебаненко Олексій",
    "Чекановський Арсеній",
    "Чепак Василь",
    "Чепак Сергій",
    "Чепель Ігор",
    "Чепурний Едуард",
    "Черватюк Ірина",
    "Червинська Ніна",
    "Черевко Світлана",
    "Чередниченко Сергій",
    "Черкас Павло",
    "Черкасов Костянтин",
    "Чорноброва Олександра",
    "Черченко Михайло",
    "Чижмадія Томаш",
    "Чік Едуард",
    "Чорба Золтан",
    "Чорний Віталій",
    "Чорний Іван",
    "Чорняк Михай",
    "Чубат Андрій",
    "Чумак Ганна",
    "Чумак Дмитро",
    "Чіголя Артур",
    "Чікало Костянтин",
    "Шаблій Ігор",
    "Шапка Євген",
    "Швець Андрій",
    "Шевченко Сергій",
    "Шевчик Анастасія",
    "Шевчук Дмитро",
    "Шемет Наталія",
    "Шепута Володимир",
    "Шийка Артур",
    "Шикирюк Євген",
    "Шильцин Юрій",
    "Шинкаренко Василь",
    "Шипулін Олексей",
    "Шипулін Сергій",
    "Шипіцин Олег",
    "Ширяєв Дмитро",
    "Шклярук Наталія",
    "Шклярук Юлія",
    "Шкуров Артем",
    "Шляхов Андрій",
    "Шляхов Сергій",
    "Шмідтке Анджей",
    "Шпак Максим",
    "Шпигун Володимир",
    "Шпитко Вікторія",
    "Штанько Василь",
    "Штанько Катерина",
    "Штувбейна Альона",
    "Штурко Дмитро",
    "Шум Олександр",
    "Шумко Олександр",
    "Шумілов Дмитро",
    "Шумілова Ірина",
    "Шуплецов Станіслав",
    "Шуплєцова Зоя",
    "Щолок Володимир",
    "Юджель Сінан",
    "Юкнаїт Альгіна",
    "Юрченко Володимир",
    "Юша Олексій",
    "Ющик Сергій",
    "Яворський Костянтин",
    "Язган Котулек Меліке",
    "Якименко Віталій",
    "Якименко Дмитро",
    "Якименко Катерина",
    "Якімов Павло",
    "Янгу Панайотіс",
    "Яненко Сергій",
    "Ясинський Владислав",
    "Яскевич Олена",
    "Яцюра Тетяна",
    "Євмєнєнков Максим",
    "Ємельянов Олександр",
    "Єрашов Віталій",
    "Єрашов Дмитро",
    "Єрмаков Сергій",
    "Єрол Умут",
    "Єрчик Маргарита",
    "Єрєменко Василій",
    "Єськов Олег",
    "Іванов Олександр",
    "Іванов Сергій",
    "Іванщишин Орест",
    "Івасюк Віталій",
    "Іващенко Ірина",
    "Івлєв Олександр",
    "Ігнатюк Наталія",
    "Ізосімов Анатолій",
    "Ільясова Альбіна",
    "Іргізова Нелля",
    "Іфтоде Мірела",
    "Ішутін Ігор",
    "Іщенко Сергій",
    "Білецька Олена",
    "Ліра Світлана",
    "Толкачов В'ячеслав",
    "Устименко Вікторія",
    "Ткачук Вікторія",
]

# Правки 26.10.2026: додаємо гравців, які мають командні медалі ЧУ, але не мали власного рядка
CURATED_PLAYER_NAMES += ["Гайдукова Наталія", "Углєв Олександр", "Вальченко Максим", "Шушкова Олександра", "Берцик Артур", "Мєрний Євген", "Плясуля Станіслав", "Молнар Неллі", "Пугіна Єлизавета"]
CURATED_PLAYER_NAMES += ["Шинкаренко Микола", "Чеголя Сергій", "Шнір Ганнес", "Шауер Жасмін", "Габєліч Ясміна", "Марабуоглу Мурат"]

# Правки 16.11.2026: нові гравці (+ Рошко, Головатенко - призери пар 2006)
CURATED_PLAYER_NAMES += [
    "Бєліков Володимир",
    "Куранова Христина",
    "Тидир Василь",
    "Блащак Роман",
    "Андрушек Олександр",
    "Степанов Ігор",
    "Масляник Андрій",
    "Баранов Євген",
    "Боровик Валерій",
    "Скіро Роман",
    "Ляхович Лев",
    "Войтошевський Павло",
    "Ігнатов Сергій",
    "Шуптар Віталій",
    "Твердохліб Дмитро",
    "Маламуж Олег",
    "Неплицький",
    "Колпакова",
    "Лубенніков Сергій",
    "Лимонов Олег",
    "Онуфрійчук",
    "Шаповалов",
    "Гейчик Віктор",
    "Боєва А.",
    "Юр'єва М.",
    "Поляков",
    "Бурдук",
    "Гочар Є.",
    "Куріцин В.",
    "Скалеух Д.",
    "Сурков І.",
    "Ткаченко Р.",
    "Чеграхчи А.",
    "Юрченко Р.",
    "Тиханов Юрій",
    "Молодой",
    "Платіцин Руслан",
    "Можила Євген",
    "Кондратюк Юлія",
    "Токаж Даніель",
    "Шинкарук Захар",
    "Скарбовийчук Володимир",
    "Цуркан Андрій",
    "Кондратюк Сергій",
    "Круцей Мирослав",
    "Білевич Олександр",
    "Кабатій Олександр",
    "Ковальська Тетяна",
    "Ковальчук Вікторія",
    "Пасинкова Оксана",
    "Князєв Віктор",
    "Стохін",
    "Крістіан",
    "Войтановський",
    "Писаренко",
    "Кабаций",
    "Владиченко Михайло",
    "Асторчук",
    "Карлов",
    "Рудич",
    "Шенкарук",
    "Дуфинець",
    "Завадський",
    "Чепах",
    "Петрович",
    "Арсенюк О.",
    "Наконечников Віктор",
    "Рошко Дмитро",
    "Головатенко Олександр",
]
# Правки 16.12.2026: усі учасники 6 турнірів у Вижниці (11–13.12.2026) мають бути в базі
CURATED_PLAYER_NAMES += ["Костащук Ілля", "Мокан Павло", "Білоус Артем", "Гоменюк Дмитро", "Кобець Тарас", "Максимюк Максим", "Томюк Матвій", "Гоменюк Максим", "Івасюк Тимофій", "Найдиш Іван", "Макарець Денис", "Побігушко Вадим", "Боштога Артур", "Мельник Артем", "Костащук Анастасія", "Гунда Марія", "Гончарь Вероніка", "Гаврилиця Вікторія", "Герман Ілля", "Вакарюк Дмитро", "Главацький Юрій", "Соколюк Максим", "Буфтяк Юрій", "Бринзила Ельдар", "Костащук Вадим", "Боштога Юрій", "Боблей Єва", "Майданська Юліанна", "Мегера Дарина", "Паращук Катерина", "Балахтар Ангеліна", "Фарбатюк Христина", "Лучко Каріна", "Буфтяк Крістіна", "Побігушко Даніела", "Одовичен Анна"]
_old_names = {"Черноброва Олександра", "Медведев Олександр", "Агневщіков Анатолій", "Вильданов Игор", "Висковатова Ганна",
              "Ігор Мороз", "Андрій Попович", "Антон Подольчук", "Мєльтєва"}
CURATED_PLAYER_NAMES = list(dict.fromkeys(n for n in CURATED_PLAYER_NAMES if n not in _old_names))


def is_pair_or_team_name(name):
    """Той самий евристичний фільтр, що й на фронтенді (isIndividualPlayerName):
    пари/дуети (через "/" чи "\\") та назви команд (ВЕЛИКИМИ ЛІТЕРАМИ) — це
    НЕ окремі гравці, тому їх не можна автоматично додавати до списку пошуку."""
    if not name:
        return True
    if "/" in name or "\\" in name or "," in name:
        return True
    if len(name) > 3 and name.upper() == name and any(c.isalpha() for c in name):
        return True
    return False


MANUAL_NAME_ALIASES = {
    "Andrzej Podgórski": "Подгурський Анджей", "Podgórski Andrzej": "Подгурський Анджей",
    "Andrzej Podgorski": "Подгурський Анджей", "Podgorski Andrzej": "Подгурський Анджей",
    "Анджей Подгурський": "Подгурський Анджей", "Анджей Подгурский": "Подгурський Анджей",
    "Віталій Івасюк": "Івасюк Віталій",
    "Івасюк Виталий": "Івасюк Віталій",
    "Ивасюк Виталий": "Івасюк Віталій",
    "Sol Deen": "Фатех Дін",
    "Мєльтєва Ірина": "Мельтєва Ірина",
    "Зарайский Володимир": "Зарайський Володимир",
    "Кулик Віталій": "Кулік Віталій",
    "Онищенко Тетяна": "Оніщенко Тетяна",
    "Сєргєєв Андрій": "Сергеєв Андрій",
    "Ізосімом Анатолій": "Ізосімов Анатолій",
    # --- Виправлення з третього раунду перевірки Excel (уся база, включно з архівом рейтингів) ---
    "Ємельянов Олесандр": "Ємельянов Олександр",
    "Ігнатюк Наталя": "Ігнатюк Наталія",
    "Іргізова Неля": "Іргізова Нелля",
    "Агневщиков Анатолий": "Агневщиков Анатолій",
    "Алексеенко Александр": "Алексеєнко Олександр",
    "Алхимов Андрей": "Алхімов Андрій",
    "Андоськин Александр": "Андоськін Олександр",
    "Андрощук Александр": "Андрощук Олександр",
    "Анисимов Денис": "Анісімов Денис",
    "Анисимов Иван": "Анісімов Іван",
    "Анисимова Светлана": "Анісімова Світлана",
    "Антипов Денис": "Антіпов Денис",
    "Арийчук Александр": "Арійчук Олександр",
    "Арійчук Наталя": "Арійчук Наталія",
    "Афонин Геннадий": "Афонін Генадій",
    "Афонин Геннадий А.": "Афонін Генадій",
    "Афонин Геннадий Г.": "Афонін Генадій",
    "Ахтырский Евгений": "Ахтирский Євген",
    "Ашкауленко Михаил": "Ашколуненко Михайло",
    "Багрянцев Иван": "Багрянцев Іван",
    "Бадыра Александр": "Бадира Олександр",
    "Байдоха Анатолий": "Байдоха Анатолій",
    "Баранов Александр": "Баранов Олександр",
    "Барсуков Виталий": "Барсуков Віталій",
    "Барсуков Віталий": "Барсуков Віталій",
    "Белодед Кристина": "Білодід Христина",
    "Белянин Андрей": "Белянін Андрій",
    "Березин Руслан": "Березін Руслан",
    "Богданова Дина": "Богданова Діна",
    "Боев Виктор": "Боєв Віктор",
    "Бондаренко Валерий": "Бондаренко Валерій",
    "Борисенко Сергей": "Борисенко Сергій",
    "Борисова Марія": "Борисова Марина",
    "Бородулин Дмитрий": "Бородулін Дмитро",
    "Бородулина Анна": "Бородуліна Ганна",
    "Боцюн Константин": "Боцюн Костянтин",
    "Боярчук Ирина": "Боярчук Ірина",
    "Брежнев Александр": "Брежнєв Олександр",
    "Брежнев Сергей": "Брежнєв Сергій",
    "Бублік ?": "Бублик В'ячеслав",
    "Бублік Лідія": "Бублик Лідія",
    "Буравлёв Константин": "Буравльов Костянтин",
    "Буравьов Костянтин": "Буравльов Костянтин",
    "Бурмака Павел": "Кумовицький Павло",
    "Бутов Александр": "Бутов Олександр",
    "Бутрий Владимир": "Бутрій Володимир",
    "Бушуй Алексей": "Бушуй Олексій",
    "Быстров Владимир": "Бистров Володимир",
    "Білодід Кристіна": "Білодід Христина",
    "Білодід Крістіна": "Білодід Христина",
    "Валуце Алексей": "Валуце Олексій",
    "Варварук Евгений": "Варварук Євген",
    "Варивода": "Варивода Володимир",
    "Варивода Владимир": "Варивода Володимир",
    "Васюра Андрей": "Васюра Андрій",
    "Вахнюк Дмитрий": "Вахнюк Дмитро",
    "Веремеев Богдан": "Веремєєв Богдан",
    "Вильданов Игорь": "Вільданов Ігор",
    "Витковский Анатолий": "Витковський Анатолій",
    "Власенко Виталий": "Власенко Віталій",
    "Выговский Антон": "Виговський Антон",
    "Гарапко Инна": "Гарапко Інна",
    "Гарасимчук Игорь": "Гарасимчук Игор",
    "Генерал Андрей": "Генерал Андрій",
    "Гетманцев Александр": "Гетманцев Олександр",
    "Гладка Ирина": "Гладка Ірина",
    "Гойколов Александр": "Гойколов Олександр",
    "Гончаров Эдуард": "Гончаров Едуард",
    "Гордиенко Кристина": "Гордієнко Христина",
    "Горняк Иштван": "Горняк Іштван",
    "Городецкий Илья": "Городецький Ілля",
    "Гоян Дмитрий": "Гоян Дмитро",
    "Гросов Алексей": "Гросов Олексій",
    "Губа Дмитрий": "Губа Дмитро",
    "Губина Наталья": "Губіна Наталія",
    "Гудзь Лина": "Гудзь Ліна",
    "Гулякевич Алексей": "Гулякевич Олексей",
    "Гурский Борис": "Гурський Борис",
    "Дегтярев Михаил": "Дегтярьов Михайло",
    "Денисьев Александр": "Денисьєв Олександр",
    "Денисьев Илья": "Денисьєв Ілля",
    "Деркач Дмитрий": "Деркач Дмитро",
    "Десинський": "Десинський Максим",
    "Дещенко Юрий": "Дещенко Юрій",
    "Дзебань Дмитрий": "Дзебань Дмитро",
    "Дзюбий Юлия": "Дзюбій Юлія",
    "Дзюбий Юлія": "Дзюбій Юлія",
    "Доманін Евген": "Доманін Євген",
    "Дорошенко Игорь": "Дорошенко Ігор",
    "Дроздов Евгений": "Дроздов Євген",
    "Евмененков Максим": "Євмєнєнков Максим",
    "Емельянов Александр": "Ємельянов Олександр",
    "Ерашов Виталий": "Єрашов Віталій",
    "Ерашов Дмитрий": "Єрашов Дмитро",
    "Еременко Василий": "Єрєменко Василій",
    "Ерол Умут": "Єрол Умут",
    "Еськов Олег": "Єськов Олег",
    "Жук Валерий": "Жук Валерій",
    "Заборный Андрей": "Заборний Андрій",
    "Закиров Марат": "Закіров Марат",
    "Зарайский Владимир": "Зарайський Володимир",
    "Звездин Евгений": "Звєздін Євген",
    "Зеленко Виталий": "Зеленько Віталій",
    "Зелінська": "Зелінська Катерина",
    "Зольдин Феликс": "Зольдін Фелікс",
    "Зотов Иван": "Зотов Іван",
    "Зуев": "Зуєв Олег",
    "Зыков Андрей": "Зиков Андрій",
    "Иващенко Ирина": "Іващенко Ірина",
    "Ивлев Александр": "Івлєв Олександр",
    "Ищенко Сергей": "Іщенко Сергій",
    "Калаур Инна Кривой": "Калаур Інна",
    "Камельков Евгений": "Камельков Євген",
    "Камелькова Валерия": "Камелькова Валерія",
    "Каньшин Александр": "Каньшин Олександр",
    "Караман Михаил": "Караман Михайло",
    "Карпенко Юрий": "Карпенко Юрій",
    "Катышев Александр": "Катишев Олександр",
    "Квасков Павел": "Квасков Павло",
    "Кенес Василий": "Кенес Василій",
    "Киселёв Дмитрий": "Кисельов Дмитро",
    "Клочков Владимир": "Клочков Володимир",
    "Кобзарь Игорь": "Кобзар Ігор",
    "Ковалев Дмитрий": "Ковальов Дмитро",
    "Коваль Александр": "Коваль Олександр",
    "Козлюк Дмитрий": "Козлюк Дмитро",
    "Козырев Александр": "Козирєв Олександр",
    "Колесников Юрий": "Колесніков Юрій",
    "Колодяжный Константин": "Колодяжний Костянтин",
    "Конопченко Виктор": "Конопченко Віктор",
    "Конопченко Даниил": "Конопченко Данило",
    "Королёва Элина": "Корольова Еліна",
    "Коропкин Евгений": "Коропкін Євген",
    "Коропкін Євгеній": "Коропкін Євген",
    "Костылёв Евгений": "Костильов Євгеній",
    "Косыгина Ольга": "Косигіна Ольга",
    "Крамской Сергей": "Крамський Сергій",
    "Краплин Игорь": "Краплін Игор",
    "Кресников Юрій": "Крестніков Юрій",
    "Крестников Юрий": "Крестніков Юрій",
    "Кубчинский Николай": "Кубчинський Микола",
    "Кулаков Владимир": "Кулаков Володимир",
    "Кулинчик Дмитрий": "Кулінчик Дмитро",
    "Лавринчук Екатерина": "Лавринчук Катерина",
    "Лагутін Анрій": "Лагутін Андрій",
    "Ландин Илья": "Ландин Ілля",
    "Леденёв Вадим": "Ледєньов Вадим",
    "Леденёва Наталья": "Ледєньова Наталія",
    "Ледєньова Наталя": "Ледєньова Наталія",
    "Леонова Елизавета": "Леонова Єлізавета",
    "Лец Дмитрий": "Лец Дмитро",
    "Лещенко Юрий": "Лещенко Юрій",
    "Логоша Евгений": "Логоша Євген",
    "Лопухова Анна": "Лопухова Ганна",
    "Луговская Людмила": "Луговська Людмила",
    "Лузан Юлiя": "Лузан Юлія",
    "Луков Александр": "Луков Олександр",
    "Любых Сергей": "Любих Сергій",
    "Лях": "Лях Світлана",
    "Мажан Константин": "Мажан Костянтин",
    "Макагон Сергей": "Макагон Сергій",
    "Макаев Виктор": "Макаєв Віктор",
    "Мамыка Александр": "Мамика Олександр",
    "Мартов Владимир": "Мартов Володимир",
    "Марыга Руслан": "Марига Руслан",
    "Маслий Евгений": "Маслій Євген",
    "Масловский Михаил": "Масловський Михайло",
    "Матвиенков Дмитрий": "Матвиєнков Дмитро",
    "Матейчук": "Матейчук Юрій",
    "Матюшенко Владимир": "Матюшенко Володимир",
    "Махневич Валерий": "Махневич Валерій",
    "Медведев Александр": "Медведєв Олександр",
    "Медведская Людмила": "Медвєдська Людмила",
    "Моисеенко Виталина": "Моісеєнко Віталіна",
    "Молчанов Михаил": "Молчанов Михайло",
    "Мороз Игорь": "Мороз Ігор",
    "Мороз Сергей": "Мороз Сергій",
    "Морозов Андрей": "Морозов Андрій",
    "Морозов Сергей": "Морозов Сергій",
    "Моісеєнко": "Моісеєнко Віталіна",
    "Моісеєнко Вiталiна": "Моісеєнко Віталіна",
    "Набильский Сергей": "Набільський Сергій",
    "Навойчик Виталий": "Навойчик Віталій",
    "Навроцкий Дмитрий": "Навроцький Дмитро",
    "Назаренко Алексей": "Назаренко Олексій",
    "Невенчаний Едуард": "Невінчаний Едуард",
    "Невенчаный Эдуард": "Невінчаний Едуард",
    "Некристов Станислав": "Некрістов Станіслав",
    "Некристова Наталья": "Некрістова Наталія",
    "Некристова Наталя": "Некрістова Наталія",
    "Манькова Наталія": "Некрістова Наталія",
    "Манькова Наталя": "Некрістова Наталія",
    "Манькова Наталья": "Некрістова Наталія",
    "Никитич Сергей": "Нікітіч Сергій",
    "Николаенко Евгений": "Ніколаєнко Євген",
    "Новак Эдуард": "Новак Едуард",
    "Новикова Зоя": "Новікова Зоя",
    "Носивец Сергей": "Носівець Сергій",
    "Носовский Дмитрий": "Носовський Дмитро",
    "Нямцов Віталій": "Нємцов Віталій",
    "Олексенко Александр": "Олексенко Олександр",
    "Павлов Александр": "Павлов Олександр",
    "Пайзак Синтия": "Пайзак Синтія",
    "Палённый Игорь": "Пальонний Ігор",
    "Панченко Алексей": "Панченко Олексій",
    "Пасичниченко Артём": "Пасічніченко Артем",
    "Пасичніченко Артрем": "Пасічніченко Артем",
    "Пекарук Алексій": "Пекарук Олексій",
    "Перес Владимир": "Перес Володимир",
    "Перетятько Татьяна": "Перетятько Тетяна",
    "Петрик Наталья": "Петрик Наталія",
    "Плуталов Андрей": "Плуталов Андрій",
    "Подкопаев Андрей": "Подкопаєв Андрій",
    "Полторацкий Александр": "Полторацький Олександр",
    "Полторацкий Сергей": "Полторацький Сергій",
    "Полунин Максим": "Полунін Максим",
    "Попов Юрий": "Попов Юрій",
    "Попова Наталiя": "Попова Наталія",
    "Попович Андрей": "Попович Андрій",
    "Потан Лилия": "Потан Лілія",
    "Почапский Василий": "Почапський Василь",
    "Почепко Сергей": "Почепко Сергій",
    "Пырсиков Александр": "Пирсіков Олександр",
    "Радіонова Дар'я": "Радіонова Дарʼя",
    "Редзюк Татьяна": "Редзюк Тетяна",
    "Ровенчук Владимир": "Ровенчук Володимир",
    "Роговой Игорь": "Роговий Ігор",
    "Роземберский Иосиф": "Роземберський Іосіф",
    "Романенко Кирилл": "Романенко Кирило",
    "Ромашко Виталий": "Ромашко Віталій",
    "Рудковский Василий": "Дідов Василь",
    "Русаков Андрей": "Русанов Андрій",
    "Русанов Андрей": "Русанов Андрій",
    "Сальников Павел": "Сальніков Павло",
    "Сафаров Александр": "Сафаров Олександр",
    "Свида Юрий": "Свіда Юрій",
    "Сергеев Андрей": "Сергеєв Андрій",
    "Сидельникова Анна": "Сидельникова Ганна",
    "Сидоренко Дмитрий": "Сидоренко Дмитро",
    "Скарлат Александр": "Скарлат Олександр",
    "Скарлат Дмитрий": "Скарлат Дмитро",
    "Скуртов Дмитрий": "Скуртов Дмитро",
    "Смищенко Артём": "Смищенко Артем",
    "Снурников Артём": "Снурніков Артем",
    "Соловьёва Юлия": "Соловьова Юлія",
    "Сохаіл Соул": "Фатех Дін",
    "Спекторенко Екатерина": "Спекторенко Катерина",
    "Стариков Владимир": "Старіков Володимир",
    "Стецишин Віталий": "Стецишин Віталій",
    "Стребиж Татьяна": "Стребиж Тетяна",
    "Стребиж Татяна": "Стребиж Тетяна",
    "Сулим Роман": "Сулім Роман",
    "Суслова Евгения": "Суслова Євгенія",
    "Сыромятников Александр": "Сиром'ятников Олександр",
    "Тарасенко Андрей": "Тарасенко Андрій",
    "Тесленко Кирилл": "Тесленко Кирило",
    "Тимченко Михаил": "Тимченко Михайло",
    "Тихонченко Виталий": "Тихонченко Віталій",
    "Ткаченко Сергей": "Ткаченко Сергій",
    "Ткачук Сергей": "Ткачук Сергій",
    "Топко Александр": "Топко Олександр",
    "Топко Андрей": "Топко Андрій",
    "Торский Тарас": "Торський Тарас",
    "Трубецкой Пётр": "Трубецькой Петро",
    "Улезко Анатолий": "Улезко Анатолій",
    "Усетс Терьер": "Усетс Терьєр",
    "Усик Артём": "Усик Артем",
    "Утембаев Андрей": "Утембаєв Андрій",
    "Федотова Ирина": "Федотова Ірина",
    "Федуна Виктор": "Федуна Віктор",
    "Федуна Игорь": "Федуна Ігор",
    "Франчук Андрей": "Франчук Андрій",
    "Харченко Татьяна": "Харченко Тетяна",
    "Химко Александр": "Хімко Олександр",
    "Химчак Сергей": "Хімчак Сергій",
    "Ходеев Николай": "Ходєєв Микола",
    "Ходяков Владимир": "Ходяков Володимир",
    "Хоменко Владимир": "Хоменко Володимир",
    "Худяшов Станислав": "Худяшов Станіслав",
    "Хусаинов Сергей": "Хусаінов Сергій",
    "Царолунга Дмитрий": "Царолунга Дмитро",
    "Чабанова": "Чабанова Анна",
    "Черватюк Ирина": "Черватюк Ірина",
    "Червинская Нина": "Червинська Ніна",
    "Черноброва Александра": "Чорноброва Олександра",
    "Чижмадия Томаш": "Чижмадія Томаш",
    "Чик Эдуард": "Чік Едуард",
    "Чумак Анна": "Чумак Ганна",
    "Чумак Дмитрий": "Чумак Дмитро",
    "Чёрный Виталий": "Чорний Віталій",   # правка 07.12.2026: це Віталій (Жовті Води), а не Іван (Луцьк)
    "Швец Андрей": "Швець Андрій",
    "Шевченко Сергей": "Шевченко Сергій",
    "Шемет Наталя": "Шемет Наталія",
    "Шинкаренко Василий": "Шинкаренко Василь",
    "Шипицин Олег": "Шипіцин Олег",
    "Шипулин Алексей": "Шипулін Олексей",
    "Шипулин Сергей": "Шипулін Сергій",
    "Ширяев Дмитрий": "Ширяєв Дмитро",
    "Шкуров Артём": "Шкуров Артем",
    "Шмидтке Анджей": "Шмідтке Анджей",
    "Штурко Дмитрий": "Штурко Дмитро",
    "Шумилов Дмитрий": "Шумілов Дмитро",
    "Шумилова Ирина": "Шумілова Ірина",
    "Шуплецов Станислав": "Шуплецов Станіслав",
    "Шуплецова Зоя": "Шуплєцова Зоя",
    "Эриксон Хенинг": "Еріксон Хенінг",
    "Юша Алексей": "Юша Олексій",
    "Якименко Дмитрий": "Якименко Дмитро",
    "Якименко Екатерина": "Якименко Катерина",
    "Якимов Павел": "Якімов Павло",
    "Яненко Сергей": "Яненко Сергій",
    "Яскевич Алёна": "Яскевич Олена",
    "Бурмака Павло": "Кумовицький Павло",
    "Гончаренко Вадим": "Братченко Вадим",
    "Рудковський Василь": "Дідов Василь",
    "Тфмолов Роман": "Тямолов Роман",
    "Бабанин Дмитрий": "Бабанін Дмитро",
    "Агневщиков Юрий": "Агневщиков Юрій",
    # --- Виправлення з другого раунду перевірки Excel (602 імена) ---
    "Букетова Іра": "Букетова Ірина",
    "Гончаренко": "Братченко Вадим",
    "Кара Евген": "Кара Євген",
    "МорозовСергій": "Морозов Сергій",
    "Мєльтєва Iрина": "Мельтєва Ірина",
    "Полтавец Свiтлана": "Полтавець Світлана",
    "Соколова Вiкторiя": "Соколова Вікторія",
    "Стецишин Виталий": "Стецишин Віталій",
    "Тарас Мильо": "Мильо Тарас",
    "Цебратенко": "Цебратенко Андрій",
    "Цебратенко Андрей": "Цебратенко Андрій",
    "Шаблій Іґор": "Шаблій Ігор",
    # --- Виправлення з ручної перевірки Excel-таблиці (911 імен) ---
    "SOL Deen": "Фатех Дін",
    "Євген Каропкін": "Коропкін Євген",
    "Євген Коропкін": "Коропкін Євген",
    "Євген Шапка": "Шапка Євген",
    "Іван Білоус": "Білоус Іван",
    "Іван Пішта": "Пішта Іван",
    "Ігнатюк": "Ігнатюк Наталія",
    "Ігор Шаблій": "Шаблій Ігор",
    "Ірина Букетова": "Букетова Ірина",
    "Ірина Кива": "Кива Ірина",
    "Ірина Мєльтєва": "Мельтєва Ірина",
    "Ірина Томків": "Томків Ірина",
    "Акользин Дмитро": "Акользін Дмитро",
    "Акользин": "Акользін Дмитро",
    "Чик Едуард": "Чік Едуард",
    "Клочко Володимир": "Клочков Володимир",
    "Чабанова Ганна": "Чабанова Анна",
    "Анна Чабанова": "Чабанова Анна",
    "Ганна Чабанова": "Чабанова Анна",
    "Альона Ананенко": "Ананенко Альона",
    "Альона Штувбейна": "Штувбейна Альона",
    "Анастасія Капран": "Капран Анастасія",
    "Анастасія Скуртова": "Скуртова Анастасія",
    "Анатолій Ізосімом": "Ізосімом Анатолій",
    "Андрій Зиков": "Зиков Андрій",
    "Андрій Плакса": "Плакса Андрій",
    "Андрій Подкопаєв": "Подкопаєв Андрій",
    "Андрій Сєргєєв": "Сєргєєв Андрій",
    "Андрій Цебратенко": "Цебратенко Андрій",
    "Антон Овелько": "Овелько Антон",
    "Антон Цибух": "Цибух Антон",
    "Артем Мороз": "Мороз Артем",
    "Артем Нечипуренко": "Нечипуренко Артем",
    "Арійчук": "Арійчук Олександр",
    "Бабанiн Дмитро": "Бабанін Дмитро",
    "Барсуков": "Барсуков Віталій",
    "Бейреш Ласлов": "Бейреш Ласло",
    "Березин": "Березін Руслан",
    "Бублик": "Бублик В'ячеслав",
    "Бублик Вячеслав": "Бублик В'ячеслав",
    "Бублік Вячеслав": "Бублик В'ячеслав",
    "Бурмака": "Кумовицький Павло",
    "Білоус": "Білоус Іван",
    "В'ячеслав Бублик": "Бублик В'ячеслав",
    "Вадим Гончаренко": "Братченко Вадим",
    "Вадім Гончаренко": "Братченко Вадим",
    "Валерій Бондаренко": "Бондаренко Валерій",
    "Валерій Куча": "Куча Валерій",
    "Ванда Євгеній": "Ванда Євген",
    "Василь Чепак": "Чепак Василь",
    "Владислав Ясинський": "Ясинський Владислав",
    "Володимир Варивода": "Варивода Володимир",
    "Володимир Василевський": "Василевський Володимир",
    "Володимир Мартов": "Мартов Володимир",
    "Володимир Плакса": "Плакса Володимир",
    "Володимир Соколов": "Соколов Володимир",
    "Волощук Олег": "Олег Волощук",
    "Вячеслав Бублик": "Бублик В'ячеслав",
    "Віталій Богдан": "Богдан Віталій",
    "Віталій Кулик": "Кулик Віталій",
    "Віталій Чорний": "Чорний Віталій",
    "Гавриленко Влад": "Гавриленко Владислав",
    "Григоренко": "Григоренко Віктор",
    "Гринів": "Гринів Олександр",
    "Гринів Ю": "Гринів Юрій",
    "Дарʼя Радіонова": "Радіонова Дарʼя",
    "Денис Антіпов": "Антіпов Денис",
    "Денис Пламада": "Пламада Денис",
    "Десинский": "Десинський Максим",
    "Дмитро Акользин": "Акользін Дмитро",
    "Дмитро Акользін": "Акользін Дмитро",
    "Дмитро Бабанін": "Бабанін Дмитро",
    "Дмитро Баштаннік": "Баштаннік Дмитро",
    "Дмитро Кива": "Кива Дмитро",
    "Дмитро Скуртов": "Скуртов Дмитро",
    "Дін": "Фатех Дін",
    "Едуард Калініченко": "Калініченко Едуард",
    "Едуард Чепурний": "Чепурний Едуард",
    "Зарайский": "Зарайский Володимир",
    "Зуев Олег": "Зуєв Олег",
    "Ковальов": "Ковальов Андрій",
    "Коломієць": "Коломієць Андрій",
    "Констянтин Халєєв": "Халеєв Костянтин",
    "КорпусовАндрій": "Корпусов Андрій",
    "Костянтин Буравльов": "Буравльов Костянтин",
    "Костянтин Мелах": "Мелах Костянтин",
    "Кузовкин": "Кузовкін Сергій",
    "Кумовіцький Павло": "Кумовицький Павло",
    "Кільчицький Олксандр": "Кільчицький Олександр",
    "Лагутін": "Лагутін Андрій",
    "ЛюдмилаПішта": "Пішта Людмила",
    "Лілія Панасюк": "Панасюк Лілія",
    "Максим Мутило": "Мутило Максим",
    "Максим Пивошенко": "Пивошенко Максим",
    "Максим Телятник": "Телятник Максим",
    "Максим Ферар": "Ферар Максим",
    "Матвіішин Михайло": "Матвіїшин Михайло",
    "Микита Солтис": "Солтис Микита",
    "Микола Кондарюк": "Кондарюк Микола",
    "Мойсеєнков Дмитрій": "Мойсеєнков Дмитро",
    "Молдаван Емілія": "Молдован Емілія",
    "Молдован": "Молдован Емілія",
    "Молдован В": "Молдован Вероніка",
    "Молдован Е": "Молдован Емілія",
    "Мороз": "Мороз Артем",
    "Морозов": "Морозов Сергій",
    "Наталія Ігнатюк": "Ігнатюк Наталія",
    "Наталія Попова": "Попова Наталія",
    "Нелля Іргізова": "Іргізова Нелля",
    "Окуліцький Євгеній": "Окуліцький Євген",
    "Олег Зуєв": "Зуєв Олег",
    "Олег Матус": "Матус Олег",
    "Олександр Арійчук": "Арійчук Олександр",
    "Олександр Вонхольський": "Вонхольський Олександр",
    "Олександр Дрєєв": "Дрєєв Олександр",
    "Олександр Капран": "Капран Олександр",
    "Олександр Сарія": "Сарія Олександр",
    "Олександр Сидоренко": "Сидоренко Олександр",
    "Олександр Сєлєзньов": "Селєзньов Олександр",
    "Олександр Шум": "Шум Олександр",
    "ОлексійПанченко": "Панченко Олексій",
    "Олена Зволякевич": "Зволякевич Олена",
    "Олена Коломієць": "Коломієць Олена",
    "Ольга Пермякова": "Пермякова Ольга",
    "Омельченко": "Омельченко Владислав",
    "Павленко": "Павленко Сергій",
    "Павленко СЕргій": "Павленко Сергій",
    "Павло Бурмака": "Кумовицький Павло",
    "Павло Кумовицкий": "Кумовицький Павло",
    "Павло Кумовицький": "Кумовицький Павло",
    "Пекарук": "Пекарук Ілля",
    "Петро Самодій": "Самодій Петро",
    "Пивошенко": "Пивошенко Олена",
    "Попова": "Попова Наталія",
    "Попова Наталі": "Попова Наталія",
    "Пішта": "Пішта Іван",
    "Роман Верхоляк": "Верхоляк Роман",
    "Роман Кузьменко": "Кузьменко Роман",
    "Роман Соколов": "Соколов Роман",
    "Ростислав Матійцов": "Матійцов Ростислав",
    "Святослав Подольський": "Подольський Святослав",
    "Сергій Калініченко": "Калініченко Сергій",
    "Сергій Любих": "Любих Сергій",
    "Сергій Морозов": "Морозов Сергій",
    "Сергій Овчаренко": "Овчаренко Сергій",
    "Сергій Павленко": "Павленко Сергій",
    "Сергій Сахаров": "Сахаров Сергій",
    "Сергій Усик": "Усик Сергій",
    "Сергій Шевченко": "Шевченко Сергій",
    "Сокол Роман": "Соколов Роман",
    "Солтис": "Солтис Микита",
    "Солтис Анна": "Солтис Ганна",
    "Софюк Юлія": "Софлюк Юлія",
    "Сташевский": "Сташевський Валентин",
    "Сєргєєв": "Сергєєв Олексій",
    "Тетяна Онищенко": "Онищенко Тетяна",
    "Тетяна Селіхова": "Селіхова Тетяна",
    "Топчук Анатолiй": "Топчук Анатолій",
    "Трубецький Петро": "Трубецькой Петро",
    "Фатех Дин": "Фатех Дін",
        "Ферар": "Ферар Максим",
    "Халєєв Костянтин": "Халеєв Костянтин",
    "Чепак": "Чепак Василь",
    "Чорний": "Чорний Іван",
    "Шикирюк": "Шикирюк Євген",
    "Шикирюк Евгеній": "Шикирюк Євген",
    "Шклярук": "Шклярук Наталія",
    "Шклярук Наталя": "Шклярук Наталія",
    "Юлія Герасименко": "Герасименко Юлія",
    "Юлія Шклярук": "Шклярук Юлія",
    "Юрій Агневщиков": "Агневщиков Юрій",
    "Юрій Гринів": "Гринів Юрій",
    "Юрій Звягін": "Звягін Юрій",
    "Юрій Севостьянов": "Севостьянов Юрій",
    "Юрій Тарасюк": "Тарасюк Юрій",
    "Юрій Шильцин": "Шильцин Юрій",
    "Ярослав Баширов": "Баширов Ярослав",
    "Ярослав Микитин": "Микитин Ярослав",
}

# --- Правки від 26.10.2026: уніфікація написання (перший варіант - правильний) ---
MANUAL_NAME_ALIASES.update({"Наконечників Віктор": "Наконечников Віктор"})   # правка 16.11.2026: правильне написання - Наконечников
MANUAL_NAME_ALIASES.update({"Владиченко": "Владиченко Михайло", "Лубенніков": "Лубенніков Сергій"})   # правка 25.11.2026: повні імена
MANUAL_NAME_ALIASES.update({"Бєліков": "Бєліков Володимир"})   # правка 23.11.2026: це один гравець - Бєліков Володимир
MANUAL_NAME_ALIASES.update({
    "Чеголь Сергій": "Чеголя Сергій",
    "Черноброва Олександра": "Чорноброва Олександра",
    "Медведев Олександр": "Медведєв Олександр",
    "Агневщіков Анатолій": "Агневщиков Анатолій",
    "Агневщіков Анатолий": "Агневщиков Анатолій",
    "Шуплєцов Станислав": "Шуплецов Станіслав",
    "Шуплєцов Станіслав": "Шуплецов Станіслав",
    "Андрій Попович": "Попович Андрій",
    "Висковатова Ганна": "Вісковатова Ганна",
    "Вильданов Игор": "Вільданов Ігор",
    "Ігор Мороз": "Мороз Ігор",
    "Мєльтєва": "Мельтєва Ірина",
    "Мельтєва": "Мельтєва Ірина",
    "Антон Подольчук": "Подольчук Антон",
})
# правка 23.11.2026: у базі були імена з латинськими i/I замість кириличних; канонічні назви виправлено, а сирі написання з латиницею лишаються аліасами
MANUAL_NAME_ALIASES.update({
    "Букетова \u0049рина": "Букетова Ірина",
    "Лях Св\u0069тлана": "Лях Світлана",
    "Писаревський В\u0069тал\u0069й": "Писаревський Віталій",
    "Черевко Св\u0069тлана": "Черевко Світлана",
})
# правка 23.11.2026: зведені дублі написання (за підтвердженням)
MANUAL_NAME_ALIASES.update({
    "Мігалюк Родіон": "Мигалюк Родіон",
    "Ендре Оттерлей": "Оттерлей Ендре",
    "Сєлєзньов Олександр": "Селєзньов Олександр",
    "Гайдукова Наталья": "Гайдукова Наталія",
    "Мажан Констянтин": "Мажан Костянтин",
    "Каропкін Євген": "Коропкін Євген",
    "Узелко Анатолій": "Улезко Анатолій",
    "Червинська Ніні": "Червинська Ніна",
    "Белаш Вікторія": "Білаш Вікторія",
    "Моісюк Віталій": "Мойсюк Віталій",
    "Келіберда Володимир": "Каліберда Володимир",
    "Кулик": "Кулік Віталій",
})
# прибираємо самопосилання та ланцюжки (ключ -> значення, яке саме є ключем)
for _k in [k for k, v in MANUAL_NAME_ALIASES.items() if k == v]:
    del MANUAL_NAME_ALIASES[_k]
for _k, _v in list(MANUAL_NAME_ALIASES.items()):
    _seen = 0
    while _v in MANUAL_NAME_ALIASES and _seen < 5:
        _v = MANUAL_NAME_ALIASES[_v]
        _seen += 1
    MANUAL_NAME_ALIASES[_k] = _v


EXCLUDED_FROM_STATS_NAMES = {
    # Пари/дуети/команди — призерів показуємо (медалі лишаються),
    # але в жодну персональну статистику (Рекорди, середні, H2H) не рахуємо.
    # --- Другий раунд перевірки (602 імена) ---
    "\"rus-нi Реасe-да\"",
    "PDC",
    "Ільясова Альбіна\\Лановенко Ксенія",
    "Абчугський Олександр\\Гончаров Едуард",
    "Бурмака/Бублик",
    "Білоус Іван\\Телятник Максим",
    "Білоус Жанна\\Пішта Людмила",
    "Дін Фатех\\Пішта Іван",
    "Заборний Андрій\\Панченко Олексій",
    "Мелашенко Владислав\\Залевський Володимир",
    "Микитин Ярослав\\Стецишин Віталій",
    "Могилевський Руслан\\Пекарук Ілля",
    "Омельченко Владислав\\Гакман Степан",
    "Павленко Сергій\\Чепак Василь",
    "Паламар Оксана\\Ледєньова Наталія",
    "Плакса Володимир\\Плакса Андрій",
    "ПоповаНаталі\\Селіхова Тетяна",
    "Рудковський Василь\\Троценко Артем",
    "Спекторенко Катерина\\Карнаух Валентина",
    "Усик Артем\\Сташевський Валентин",
    "Халєєв Констянтин\\Кондарюк Микола",
    "Харченко Тетяна\\Гончаренко Інна",
    "Царолунга Дмитро\\Царолунга Марк",
    "Цебратенко Андрій\\Лагутін Андрій",
    "Цілуйко Владислав\\Мильо Тарас",
    "Чабанова Анна\\Анна Калмурзаєва",
    "Чепурний Едуард\\Гончаренко Вадим",
    "Шклярук Наталія\\Терещенко Любов",
    "BANDERSHTAT",
    "DartsUnited- Volyn Аrrows",
    "DartsUnited-Volyn&Odesa",
    "Fateh Deen/Селіхова Т.",
    "Friends",
    "GL DARTS LEAGUE",
    "Lemberg 1",
    "MISH-MASH",
    "MVB (The Most Valuable of Bukovina)",
    "No doubt",
    "ODESA SHARKS",
    "PDC (Porter Darts Club)",
    "PDC (PorterDartsClub)",
    "PONINKA",
    "Persistent Arrows",
    "Sol Deen/Карнаух Валентина",
    "Sol/Шикирюк",
    "TRI ARKANA",
    "UBK",
    "UBK - United Bukovina & Kryvbas",
    "UKR dumpling",
    "Wild Wild WEST",
    "rus-нi Реасe-да",
    "Ігнатюк Наталія,  Молдован Вероніка",
    "Ігнатюк Наталія/Пішта Людмила",
    "Ігнатюк/Паламар",
    "Ільясова Альбіна, Білоус Жанна",
    "Ільясова Альбіна\\Лановенко Ксенія",
    "Ільясова/Арійчук",
    "Ільясова/Кондарюк",
    "Ільясова/Лановенко",
    "Абчугський О./Букетова І.",
    "Абчугський Олександр, Кіфор Ярослав",
    "Абчугський Олександр/Головень Юрій",
    "Абчугський Олександр/Ледєньова Наталія",
    "Абчугський Олександр\\Гончаров Едуард",
    "Абчугський/Букетова",
    "Абчугський/Рудковский",
    "Аверін / Лагутін",
    "Аверін Сергій/Троценко Артем",
    "Аверін/Агневщиков",
    "Аверін/Лагутін",
    "Агневщиков Юрій/Зайцева Інна",
    "Агневщиков Юрій/Федуна Ігор",
    "Агневщиков/Абчугський",
    "Ананенко/Ананенко",
    "Арійчук Олександр/Воронюк Михайло",
    "Арійчук Олександр/Лановенко Ксенія",
    "Арійчук Святослав/Аверін Сергій",
    "Арійчук/Григоренко",
    "БАТЯРИ",
    "БФД",
    "Бабанін / Полтавець",
    "Бабанін/Полтавець",
    "Бабанін\\Гончаров",
    "Балаж/Ніщик",
    "Баранов Олександр/Паламар Оксана",
    "Баширов/Шклярук Ю.",
    "Бублик/Стецишин",
    "Буковина",
    "Бурмака Павло/Бублик В'ячеслав",
    "Бурмака/Бублик Л.",
    "Білоус / Білоус",
    "Білоус Іван/Мокан Микола",
    "Білоус Іван\\Телятник Максим",
    "Білоус Данило, Білоус Іван",
    "Білоус Жанна/Ільясова Альбіна",
    "Білоус Жанна\\Пішта Людмила",
    "Білоус.І/Халеєв",
    "Білоус.Ж/Мильо",
    "Білоус/Білоус",
    "Білоус/Пішта",
    "Білоус\\Ільясова",
    "Василь/Гой",
    "Вовки",
    "Воронюк Михайло, Момот Сергій",
    "ГІЛЬДІЯ",
    "ГАБЕЛІ",
    "ГАЛИЦЬКО-ВОЛИНСЬКІ ЛЕВИ",
    "Габелі",
    "Гакман С./Ігнатюк Н.",
    "Гакман Степан/Ігнатюк Наталія",
    "Гакман Степан/Чабанова Анна",
    "Гарбузи",
    "Головень Юрій, Плакса Андрій",
    "Гончаренко Інна, Харченко Тетяна",
    "Гончаренко В./Гончаренко І.",
    "Гончаренко/Гончаренко",
    "Гончаренко/Чепурний",
    "Гончаров Е./Пивошенко О.",
    "Гончаров Едуард/Пивошенко Олена",
    "Гончаров Едуард/Солтис Микита",
    "Гончаров/Агневщиков",
    "Гончаров/Пивошенко",
    "Гоян/Яненко",
    "Григоренко/Ігнатюк",
    "Гринів Олександр/Гринів Юрій",
    "Гринів Олександр/Молдован Вероніка",
    "Данилюк Олександр, Овчаренко Сергій",
    "Данилюк Олександр/Ніщик Володимир",
    "Долганенко Денис, Трубецькой Петро",
    "Долганенко/Долганенко",
    "Долганенко/Попова",
    "Діденко Оксана/Ананенко Альона",
    "Дін Фатех\\Пішта Іван",
    "Заборний Андрій, Панченко Олексій",
    "Заборний Андрій\\Панченко Олексій",
    "Заборний Д/Царолунга М",
    "Заборний/Панченко",
    "Залевський / Мелашенко",
    "Залевський В./Білоус Ж.",
    "Залевський Володимир, Гринів Олександр",
    "Залевський Володимир/Білоус Жанна",
    "Залевський Володимир/Воронюк Михайло",
    "Залевський Володимир/Гринів Олександр",
    "Залевський Володимир/Моісеєнко Віталіна",
    "Залевський/Ігнатюк",
    "Залевський/Білоус",
    "Залевський/Зубаль",
    "Залевський/Мелашенко",
    "Залевський/Чепак",
    "Зубаль Василь, Владика Юрій",
    "Зубаль Василь/Владика Юрій",
    "Зубаль Василь/Шклярук Наталія",
    "Зубаль Василь/Шклярук Юлія",
    "Капран О./Капран А.",
    "Капран/Капран",
    "Капран/Шклярук",
    "Карнаух Валентина, Спекторенко Катерина",
    "Карнаух/Зволякевич",
    "Карнаух\\Спекторенко",
    "Карпевич Олександр/Сапронов Петро",
    "Кива/Кива",
    "Кисельов\\Герман",
    "Козловський Богдан/Пекарук Ілля",
    "Козловський/Кіфор",
    "Коломієць / Шильцин",
    "Коломієць А./Коломієць О.",
    "Коломієць/Коломієць",
    "Кондарюк / Ільясова",
    "Кондарюк Микола/Ільясова Альбіна",
    "Кондарюк Микола/Мильо Тарас",
    "Кондарюк/Ільясова",
    "Кондарюк/Кулик",
    "Кондарюк/Сас",
    "Кондарюк\\Халеєв",
    "Корпусов / Чорний",
    "Корпусов Андрій, Сапронов Петро",
    "Корпусов Андрій/Спекторенко Катерина",
    "Корпусов Андрій/Томчук Олег",
    "Корпусов Андрій/Чорний Іван",
    "Корпусов/Гончаренко",
    "Корпусов/Рудковський",
    "Корпусов/Сапронов",
    "Кулик В./Шклярук Ю.",
    "Кулик Віталій, Рудковський Василь",
    "Кумовицький/Бублик",
    "Кумовіцький/Бублик",
    "Кіфор Я./Ільясова А.",
    "Кіфор Ярослав/Гончаренко Інна",
    "Кіфор/Ільясова",
    "Кіфор/Лановенко",
    "ЛЕВЕШ",
    "Лагутін А./Спекторенко К.",
    "Лагутін Андрій, Цебратенко Андрій",
    "Лагутін Андрій/Діденко Оксана",
    "Лагутін Андрій/Цебратенко Андрій",
    "Лагутін/Карнаух",
    "Лагутін/Спекторенко",
    "Лагутін/Цебратенко",
    "Лагутін\\Цебратенко",
    "Лановенко Ксенія,  Паламар Оксана",
    "Лановенко Ксенія/Терещенко Любов",
    "Лановенко\\Чабанова",
    "Ледєньова Н./Мелашенко В.",
    "Логоша Євген/Бабанін Дмитро",
    "Луков/Лукова",
    "Льохарт Олег, Мокан Микола",
    "Льохарт Олег/Терещенко Любов",
    "Любих С./Зволякевич О.",
    "Любих/Зволякевич",
    "Любих/Карнаух",
    "Любих/Ледєньова",
    "Лях Світлана, Полтавець Світлана",
    "Мартов / Могилевський",
    "Мартов Володимир/Бабанін Дмитро",
    "Мартов/Бабанін",
    "Матвіїшин Михайло/Павленко Ірина",
    "Мелашенко Влад/Павленко Сергій",
    "Мелашенко Владислав, Павленко Сергій",
    "Мелашенко Владислав/Почкай Андрій",
    "Мелашенко Владислав\\Залевський Володимир",
    "Мелашенко/Ледєньова",
    "Мелашенко/Осадча",
    "Мелашенко/Павленко",
    "Мелашенко\\Залевський",
    "Мельник\\Урсакі",
    "Микитин / Кіфор",
    "Микитин Ярослав/Ігнатюк Наталія",
    "Микитин Ярослав/Білоус Іван",
    "Микитин Ярослав/Кіфор Ярослав",
    "Микитин Ярослав/Спекторенко Катерина",
    "Микитин Ярослав\\Стецишин Віталій",
    "Микитин/Кіфор",
    "Микитин/Нечипуренко",
    "Микитин/Павленко",
    "Микитин/Стецишин",
    "Микитин/Чабанова",
    "Мильо Тарас/Білоус Жанна",
    "Мильо Тарас/Чабанова Анна",
    "Митчик/Бойчук",
    "Могилевський Р./Лановенко К.",
    "Могилевський Руслан, Сташевський Валентин",
    "Могилевський Руслан/Лановенко Ксенія",
    "Могилевський Руслан/Селіхова Тетяна",
    "Могилевський Руслан/Сташевський Валентин",
    "Могилевський Руслан\\Пекарук Ілля",
    "Могилевський/Лановенко",
    "Могилевський/Пекарук",
    "Могилевський/Солтис",
    "Могилевський/Чепурний",
    "Момот Сергій/Хоменко Владислав",
    "Момот\\Головень",
    "Мороз / Чепурний",
    "Мороз Артем/Чепурний Едуард",
    "Мороз/Чепурний",
    "Морозов/Бурмака",
    "Моісеєнко/Троценко",
    "Назаренко О./Назаренко О.",
    "Науменко Віталій, Корб'як Ігор",
    "Овелько/Паламар",
    "Овелько/Подольчук",
    "Овсієнко Євген/Абчугський Олександр",
    "Овсієнко Євген/Антіпов Іван",
    "Овсієнко Євген/Паламар Оксана",
    "Овсієнко\\Абчугський",
    "Овчаренко\\Царолунга",
    "Окуліцький Євгеній/Сапронов Петро",
    "Олександр Гринів/Хоменко Владислав",
    "Омельченко / Троценко",
    "Омельченко Баширов",
    "Омельченко В./Терещенко Л.",
    "Омельченко Владислав /Баширов Ярослав",
    "Омельченко Владислав, Гакман Степан",
    "Омельченко Владислав/Ананенко Сергій",
    "Омельченко Владислав/Гакман Степан",
    "Омельченко Владислав/Карнаух Валентина",
    "Омельченко Владислав\\Гакман Степан",
    "Омельченко/Григоренко",
    "Омельченко/Терещенко",
    "Омельченко/Троценко",
    "Омельченко\\Гакман",
    "Павленко / Чепак",
    "Павленко С./Паламар О.",
    "Павленко Сергій/Топчу Владислав",
    "Павленко Сергій\\Чепак Василь",
    "Павленко/Гончаренко",
    "Павленко\\Білоус",
    "Паламар Оксана/Зайцева Інна",
    "Паламар Оксана\\Ледєньова Наталія",
    "Паламар/Заборний",
    "Паламар/Шум",
    "Паламар\\Зайцева",
    "Панасюк Лілія/Ніщик Юліана",
    "Панасюк С./Панасюк Л.",
    "Панасюк Сергій/Балаж Людвик",
    "Панасюк/Ніщик",
    "Панасюк\\Ніщик",
    "Панченко Олексій/Бабанін Дмитро",
    "Панченко\\Заборний",
    "Пекарук І./Чабанова А.",
    "Пекарук/Сидоренко",
    "Пекарук/Соколова",
    "Пекарук/Спекторенко",
    "Пенчук Василь/Плакса Володимир",
    "Пивошенко Максим/Ганечко Марина",
    "Писаревський\\Рукавишников",
    "Плакса / Плакса",
    "Плакса Андрій/Попова Наталі",
    "Плакса Андрій/Пішта Іван",
    "Плакса В./Мильо",
    "Плакса Володимир, Крутій Володимир",
    "Плакса Володимир/Фісяк Павло",
    "Плакса Володимир\\Плакса Андрій",
    "Плакса.А/Селіхова",
    "Плакса.В/Царолунга",
    "Плакса/Гакман",
    "Плакса/Плакса",
    "Плакса\\Плакса",
    "Пламада / Григоренко",
    "Пламада/Григоренко",
    "Покладок / Ющик",
    "Покладок Олег/Бадира Олександр",
    "Покладок/Ющик",
    "Попова Наталі, Селіхова Тетяна",
    "Попова/Селіхова",
    "ПоповаНаталі\\Селіхова Тетяна",
    "Почкай Андрій/Агневщиков Юрій",
    "Почкай Андрій/Почкай Маріанна",
    "Приходько/Форманюк",
    "Пішта.І/Панченко",
    "Пішта.Л/Гакман",
    "Пішта/Панасюк",
    "Пішта/Пішта",
    "Разінков",
    "Руденко",
    "Рудковский/Шклярук",
    "Рудковський В./Шклярук Н.",
    "Рудковський Василь\\Троценко Артем",
    "Сакура",
    "Селіхова\\Попова",
    "Сидоренко/Шклярук Н.",
    "Силюк/Савчук",
    "Снайперки",
    "Солтис М./Солтис А.",
    "Солтис Микита, Бабанін Дмитро",
    "Солтис Микита/Коломієць Андрій",
    "Солтис Микита/Терещенко Любов",
    "Солтис/Солтис",
    "Спекторенко Катерина/Карнаух Валентина",
    "Спекторенко Катерина\\Карнаух Валентина",
    "Сташевський Валентин/Харченко Тетяна",
    "Сташевський/SOL",
    "Сташевський/Селіхова",
    "Сташевський\\Могилевський",
    "Стебелько",
    "Стецишин Віталій, Мильо Тарас",
    "Стецишин Віталій/Кордівський Арсен",
    "Стецишин/Носівець",
    "Телятник/Гринів О.",
    "Топчук\\Караман",
    "Трофімов",
    "Троценко Артем /Лагутін Андрій",
    "Троценко/Лагутін",
    "Троценко/Чабанова",
    "Усик А./Ільясова",
    "Усик А./Усик С.",
    "Усик Артем/Агневщиков Юрій",
    "Усик Артем\\Сташевський Валентин",
    "Усик Сергій/Мєльтєва Ірина",
    "Усик/Кисельов",
    "Усик\\Soul Deen",
    "Фатех Дін, Кондарюк Микола",
    "Фатех/Попова",
    "Ферар/Ферар",
    "Фехтел Анатолій, Мойсеєнков Дмитрій",
    "Форманюк Андрій/Головень Юрій",
    "Халеєв Костянтин, Царолунга Дмитро",
    "Халєєв Констянтин\\Кондарюк Микола",
    "Харченко Тетяна/Гончаренко Інна",
    "Харченко Тетяна\\Гончаренко Інна",
    "Харченко/Гончаренко",
    "Харченко\\Гончаренко",
    "Хуренко Сергій, Зубаль Маркіян",
    "Царолунга Дмитро/Заборний Андрій",
    "Царолунга Дмитро\\Царолунга Марк",
    "Царолунга.М/Заборний.Д",
    "Царолунга/Скуртов",
    "Цебратенко / Долганенко",
    "Цебратенко А./Карнаух В.",
    "Цебратенко Андрій/Гончаренко Інна",
    "Цебратенко Андрій/Шклярук Наталія",
    "Цебратенко Андрій\\Лагутін Андрій",
    "Цебратенко/Долганенко",
    "Цебратенко/Овчаренко",
    "Цебратенко/Терещенко",
    "Цибух",
    "Цілуйко Владислав, Яненко Сергій",
    "Цілуйко Владислав/Логоша Євген",
    "Цілуйко Владислав/Окуліцький Євгеній",
    "Цілуйко Владислав\\Мильо Тарас",
    "Цілуйко\\Микитин",
    "Чабанова Анна\\Анна Калмурзаєва",
    "Чепак Василь, Баранов Олександр",
    "Чепак Василь/Ананенко Альона",
    "Чепак Василь/Мойсеєнков Дмитро",
    "Чепак/Любих",
    "Чепак/Паламар",
    "Чепак/Яворський",
    "Чепак\\Мильо",
    "Чепурний Е./Харченко Т.",
    "Чепурний Едуард, Хоменко Владислав",
    "Чепурний Едуард/Харченко Тетяна",
    "Чепурний Едуард\\Гончаренко Вадим",
    "Чепурний/Спекторенко",
    "Чепурний/Харченко",
    "Чепурний/Чепурна",
    "Чепурний\\Хоменко",
    "Чорний/Гончаров",
    "Чорний/Корпусов",
    "Чубат",
    "Шаблій",
    "Шевчук Дмитро/Приходько Сергій",
    "Шевчук/Томчук",
    "Шильцин/Герасименко",
    "Шклярук Наталія\\Терещенко Любов",
    "Шклярук/Терещенко",
    "Шклярук\\Терещенко",
    "Штувбейна\\Мельниченко",
    "Шум Олександр/Паламар Оксана",
    "Ющик Сергій/Долганенко Денис",
    "Ющик/Яненко",
    "Яворський / Любих",
    "Яворський Костянтин/Лемещук Олександр",
    "Яворський Костянтин/Любих Сергій",
    "Яворський/Бадира",
    "Яненко Сергій/Чепурний Едуард",
}


# Латинські літери, які виглядають ідентично до кириличних — типова помилка
# набору тексту з перемкнутою не тією розкладкою клавіатури. Застосовується
# ПЕРЕД пошуком аліасів у resolve_name(), щоб такі "невидимі" різночитання
# автоматично об'єднувались із правильним кириличним варіантом.
LATIN_TO_CYRILLIC_HOMOGLYPHS = str.maketrans({
    "a": "а", "e": "е", "i": "і", "o": "о", "p": "р", "c": "с", "x": "х", "y": "у",
    "A": "А", "B": "В", "E": "Е", "K": "К", "M": "М", "H": "Н", "O": "О", "P": "Р",
    "C": "С", "T": "Т", "X": "Х", "I": "І",
})


# У кількох турнірах 2023–2024 на Nakka записані лише прізвища. Те саме прізвище
# в чоловічій і жіночій категорії — різні люди (31.12.2026, звірено з призерами).
SURNAME_BY_CATEGORY = {
    ("Гончаренко", "women"): "Гончаренко Інна",
    ("Білоус", "women"): "Білоус Жанна",
    ("Пішта", "women"): "Пішта Людмила",
    ("Пивошенко", "men"): "Пивошенко Максим",
    ("Молдован", "men"): "Молдован Сергій",
}
_CATEGORY_NOW = None    # категорія турніру, який зараз обробляється

_TRANSLIT = {"а": "a", "б": "b", "в": "v", "г": "h", "ґ": "g", "д": "d", "е": "e", "є": "ie", "ж": "zh", "з": "z",
             "и": "y", "і": "i", "ї": "i", "й": "i", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p",
             "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh",
             "щ": "shch", "ю": "iu", "я": "ia", "ь": ""}


def _person_key(name):
    """Ключ людини: НЕ залежить від порядку слів («Владислав Мелашенко» =
    «Мелашенко Владислав»), регістру, апострофів, и/і/ї/й, е/є та від того,
    кирилицею чи латиницею (Vladyslav Melashenko) записано ім'я."""
    import unicodedata
    t = (name or "").lower()
    if re.search(r"[а-яіїєґ]", t):
        t = t.translate(LATIN_TO_CYRILLIC_HOMOGLYPHS)
        t = "".join(_TRANSLIT.get(c, c) for c in t)
    t = unicodedata.normalize("NFKD", t.replace("ł", "l"))
    t = re.sub(r"[^a-z\s]", "", t)
    words = []
    for w in t.split():
        w = w.replace("y", "i").replace("j", "i").replace("g", "h")
        w = re.sub(r"i+", "i", w.replace("ie", "e").replace("iu", "u").replace("ia", "a"))
        words.append(re.sub(r"(.)\1+", r"\1", w))
    return " ".join(sorted(words))


_PERSON_INDEX = None
_PERSON_MERGED = {}     # як було записано -> до кого зведено (для звіту в лозі)


def person_from_base(name):
    """Гравець із перевіреної бази за ключем людини, або None. Лише точний збіг
    ключа, і лише якщо в базі він рівно один — схожих людей не зливаємо."""
    global _PERSON_INDEX
    if _PERSON_INDEX is None:
        tmp = {}
        for c in CURATED_PLAYER_NAMES:
            if len(c.split()) == 2 and not re.search(r"[/\\(),]", c):
                tmp.setdefault(_person_key(c), set()).add(c)
        _PERSON_INDEX = {k: next(iter(v)) for k, v in tmp.items() if len(v) == 1}
    if not name or len(name.split()) != 2 or re.search(r"[/\\(),]", name):
        return None
    hit = _PERSON_INDEX.get(_person_key(name))
    if hit and hit != name:
        _PERSON_MERGED[name] = hit
    return hit


def resolve_name(name, name_index, canonical_names=None, fuzzy_cutoff=0.88):
    """Уніфікує ім'я гравця під наш канонічний формат "Прізвище Ім'я".

    Найважливіше правило: ІМ'Я НІКОЛИ не виправляємо нечітко — тільки
    точний збіг. Короткі різні імена (напр. "Марина"/"Арина") можуть мати
    оманливо високу формальну схожість рядка, хоча це різні люди. Нечітким
    може бути тільки ПРІЗВИЩЕ (одруківки на кшталт "Мгилевський", або
    українська/російська різниця написання на кшталт "Могилевский") — і
    тільки коли ім'я збігається ТОЧНО."""
    if not name:
        return name
    # .strip() прибирає пробіли лише на краях. Деякі джерела (особливо
    # старий архів рейтингів) інколи мають ПОДВІЙНІ пробіли всередині імені —
    # без нормалізації такий рядок не співпаде з жодним аліасом точно.
    candidate = re.sub(r"\s+", " ", name.strip())
    # Латинські літери-двійники кирилиці (виглядають ідентично, але це інші
    # символи для комп'ютера — типова помилка при наборі з іншою розкладкою).
    # Застосовуємо ЛИШЕ якщо рядок уже містить кирилицю — інакше зламали б
    # справді іноземні імена (Sol Deen, Andrzej Podgórski тощо).
    if re.search(r"[а-яіїєґА-ЯІЇЄҐ]", candidate):
        candidate = candidate.translate(LATIN_TO_CYRILLIC_HOMOGLYPHS)

    if (candidate, _CATEGORY_NOW) in SURNAME_BY_CATEGORY:
        return SURNAME_BY_CATEGORY[(candidate, _CATEGORY_NOW)]

    if candidate in MANUAL_NAME_ALIASES:
        return MANUAL_NAME_ALIASES[candidate]

    parts = candidate.split()

    # Одне слово (тільки прізвище) — НЕ розгортаємо автоматично. Наша база
    # відомих імен (name_index) будується лише з медалістів таблиці
    # "Призери" — вона не знає про кожного реального гравця. Якщо в родині
    # двоє гравців з однаковим прізвищем (напр. Пивошенко Олена й Максим),
    # а медалі є тільки в одного з них — "однозначність" у НАШІЙ базі не
    # означає однозначність У РЕАЛЬНОСТІ. Це реально трапилось і помилково
    # приписало матчі Максима Олені. Краще лишити голе прізвище як є, ніж
    # ризикувати підмінити особу (і навіть стать).
    if len(parts) == 1:
        return candidate

    if len(parts) == 2:
        first_word, second_word = parts

        if candidate in _CURATED_SET_CACHE():
            return candidate
        # Та сама людина, записана інакше («Ім'я Прізвище», латиницею, и/і/й)
        hit = person_from_base(candidate)
        if hit:
            return hit

        if candidate in (canonical_names or []):
            return candidate

        if canonical_names:
            import difflib
            # Пряме зіставлення: "Прізвище Ім'я" — ім'я (second_word) має
            # збігатись ТОЧНО, прізвище (first_word) може бути одруківкою.
            for cname in canonical_names:
                cparts = cname.split()
                if len(cparts) != 2:
                    continue
                csurname, cfirst = cparts
                if cfirst == second_word:
                    if difflib.SequenceMatcher(None, first_word, csurname).ratio() >= fuzzy_cutoff:
                        return cname

            # Порядок слів переплутано ("Ім'я Прізвище") — тут ім'я вже у
            # позиції first_word, теж має збігатись ТОЧНО.
            for cname in canonical_names:
                cparts = cname.split()
                if len(cparts) != 2:
                    continue
                csurname, cfirst = cparts
                if cfirst == first_word:
                    if difflib.SequenceMatcher(None, second_word, csurname).ratio() >= fuzzy_cutoff:
                        return cname

    return candidate




def extract_podium_tpids(stats):
    """Повертає {1: tpid, 2: tpid, 3: tpid}. Спершу пробує поле rank (працює
    для турнірів на вибування). Якщо rank ніде не проставлено (типово для
    групових/round-robin турнірів — часто трапляється в командних форматах),
    інферимо місця самі: за перемогами в матчах, потім у сетах, потім у легах."""
    podium = {}
    for tpid, stat in stats.items():
        rank = stat.get("rank")
        if rank in (1, 2, 3):
            podium[rank] = tpid
    if podium:
        return podium

    ranked = sorted(
        stats.items(),
        key=lambda kv: (kv[1].get("winMatch", 0), kv[1].get("winSet", 0), kv[1].get("winLeg", 0)),
        reverse=True,
    )
    return {i + 1: tpid for i, (tpid, _) in enumerate(ranked[:3])}


def udl_bronze_from_stats(nakka_data, name_index, canonical_names):
    """УДЛ: матчу за 3 місце немає, бронзу отримують ОБИДВА півфіналісти.
    Резервний шлях, коли сітка матчів не розпізнана: беремо зі статистики Nakka
    всіх з rank==3 та всіх, хто вибув у півфіналі (rnd==-2) і не 1-2 місце.
    Повертає список із рівно двох імен або [] (якщо однозначно не вийшло)."""
    if not nakka_data:
        return []
    entries, stats = nakka_data["entries"], nakka_data["stats"]
    picked = []
    for tpid, st in stats.items():
        rank, rnd = st.get("rank"), st.get("rnd")
        if rank in (1, 2):
            continue
        if rank == 3 or rnd == -2:
            nm = resolve_name(entries.get(tpid, tpid), name_index, canonical_names)
            if nm and nm not in picked:
                picked.append(nm)
    return picked if len(picked) == 2 else []


def split_medals_by_gender(nakka_data, name_index, canonical_names, known_women, known_men, default_gender):
    """Визначає стать КОЖНОГО призера окремо за відомим списком імен, а не
    за тим, з якої колонки (Men/Women) прийшло посилання. Це критично для
    Мікст/Пар/Команд, де Nakka часто веде ОДНУ спільну сітку на обидві
    статі — раніше такі турніри показували лише "чоловічих" призерів,
    бо посилання лежало в колонці Men."""
    if not nakka_data:
        return None, None
    entries, stats = nakka_data["entries"], nakka_data["stats"]
    podium_tpids = extract_podium_tpids(stats)
    podium_men, podium_women = {}, {}
    for rank, tpid in podium_tpids.items():
        name = resolve_name(entries.get(tpid, tpid), name_index, canonical_names)
        if name in known_women:
            podium_women[rank] = name
        elif name in known_men:
            podium_men[rank] = name
        elif default_gender == "women":
            podium_women[rank] = name
        else:
            podium_men[rank] = name

    def to_medal(podium):
        if not podium:
            return None
        return {"gold": podium.get(1), "silver": podium.get(2), "bronze": [podium[3]] if podium.get(3) else []}

    return to_medal(podium_men), to_medal(podium_women)


_RE_THIRD = re.compile(r"3rd\s*place|3\s*-?\s*(?:тє|те|е|й|rd)?\s*місц|за\s*3|третє|third|bronze", re.I)
_RE_SEMI = re.compile(r"semi|півфінал|1\s*/\s*2|\bsf\b", re.I)
_RE_FINAL = re.compile(r"(?:^|[\s.\-])(?:final|фінал)\s*$", re.I)


def classify_round_title(title):
    """'third' / 'semi' / 'final' / None за назвою раунду з Nakka (match.title)."""
    t = (title or "").strip()
    if _RE_THIRD.search(t):
        return "third"
    if _RE_SEMI.search(t):
        return "semi"
    if _RE_FINAL.search(t):
        return "final"
    return None


def podium_from_matches(matches, name_index, canonical_names, allow_semi_bronze=False):
    """Призери за ФАКТИЧНИМИ матчами сітки (а не за полем rank у статистиці,
    яке завжди дає лише ОДНУ бронзу). Правило ВФД:
      * був матч за 3 місце -> одна бронза (його переможець);
      * не було (напр. УДЛ) -> бронза в ОБОХ півфіналістів (хто програв півфінал).
    Золото/срібло — переможець/програвший єдиного фіналу.
    Повертає {'gold','silver','bronze':[...]} лише з того, що надійно
    визначено; None, якщо фіналу в сітці немає або він не один."""
    sides_by_kind = {"third": [], "semi": [], "final": []}
    for m in matches or []:
        kind = classify_round_title(m.get("title"))
        if not kind:
            continue
        sd = m.get("statsData") or []
        if len(sd) != 2:
            continue
        sides = []
        for s in sd:
            nm = (s.get("name") or "").strip()
            if not nm:
                sides = []
                break
            sets, legs = s.get("winSets") or 0, s.get("winLegs") or 0
            sides.append((resolve_name(nm, name_index, canonical_names), sets, legs))
        if len(sides) != 2:
            continue
        a, b = sides
        if (a[1], a[2]) == (b[1], b[2]):
            continue  # нічия/обрив — переможця не визначити
        winner, loser = (a[0], b[0]) if (a[1], a[2]) > (b[1], b[2]) else (b[0], a[0])
        sides_by_kind[kind].append((winner, loser))
    if len(sides_by_kind["final"]) != 1:
        return None
    res = {"gold": sides_by_kind["final"][0][0], "silver": sides_by_kind["final"][0][1], "bronze": []}
    if sides_by_kind["third"]:
        if len(sides_by_kind["third"]) == 1:
            res["bronze"] = [sides_by_kind["third"][0][0]]
    elif allow_semi_bronze and len(sides_by_kind["semi"]) == 2:
        # Лише там, де точно відомо, що матчу за 3 місце не буває (УДЛ).
        # В інших турнірах відсутність матчу в Nakka НЕ доводить, що його не
        # грали (напр. Кубок 12.07.2026) — там рішення за таблицею призерів.
        res["bronze"] = sorted({l for _, l in sides_by_kind["semi"]})
    return res


def refine_medals_with_matches(t, medals_men, medals_women, podium, known_women, known_men, default_gender):
    """Накладає подіум із матчів на medals (за статтю кожного призера)."""
    def gender_of(name):
        if name in known_women:
            return "women"
        if name in known_men:
            return "men"
        return default_gender
    targets = {"men": medals_men, "women": medals_women}
    for role in ("gold", "silver"):
        nm = podium.get(role)
        g = gender_of(nm)
        if targets[g] is None:
            targets[g] = {"gold": None, "silver": None, "bronze": []}
        targets[g][role] = nm
    if podium["bronze"]:
        by_g = {"men": [], "women": []}
        for nm in podium["bronze"]:
            by_g[gender_of(nm)].append(nm)
        for g, lst in by_g.items():
            if lst:
                if targets[g] is None:
                    targets[g] = {"gold": None, "silver": None, "bronze": []}
                targets[g]["bronze"] = lst
    return targets["men"], targets["women"]



def fetch_match_averages(tdid, cache):
    """Тягне список матчів турніру (match/list вже включає statsData за
    замовчуванням — окремий запит на кожен матч не потрібен) і рахує
    середній КОЖНОГО ОКРЕМОГО МАТЧУ для кожного гравця."""
    if tdid in cache:
        return cache[tdid]

    matches = []
    skip = 0
    try:
        while True:
            url = f"{NAKKA_API_BASE}/match/list?tdid={tdid}&endMatch=1&count=100&skip={skip}"
            resp = fetch_json(url)
            time.sleep(0.05)
            if resp.get("result") != 0:
                break
            batch = resp.get("list", [])
            matches.extend(batch)
            if len(batch) < 100 or skip > 500:  # запобіжник від нескінченної пагінації
                break
            skip += 100
    except Exception as e:
        print(f"    match/list fetch failed for {tdid}: {e}")

    cache[tdid] = matches
    return matches


def normalize_medal_names(text):
    """Зводить імена всередині рядка призера (гравець / пара через "/" /
    "А, Б" / "Команда (А, Б, В)") до написання бази гравців і аліасів."""
    if not text:
        return text

    def fix(n):
        n = n.strip()
        return to_curated_name(n, {}, []) if len(n.split()) >= 2 else n

    m = re.match(r"^(.*?)\s*\((.*)\)\s*$", text)
    if m:
        return f"{m.group(1)} ({', '.join(fix(p) for p in m.group(2).split(','))})"
    if "/" in text:
        return "/".join(fix(p) for p in text.split("/"))
    if "," in text:
        return ", ".join(fix(p) for p in text.split(","))
    return fix(text)


def normalize_medal(med):
    if not med:
        return med
    res = {"gold": normalize_medal_names(med.get("gold")), "silver": normalize_medal_names(med.get("silver")),
           "bronze": [normalize_medal_names(b) for b in (med.get("bronze") or [])]}
    if med.get("gold2"):
        res["gold2"] = normalize_medal_names(med.get("gold2"))
    return res


def manual_override_for(t):
    """Ручна правка для турніру: (дата, назва) доповнює/перебиває правку за
    однією датою (щоб часткова точна правка не губила другу стать). Імена
    зводяться до бази (аліаси: Рудковський -> Дідов тощо)."""
    by_date = MANUAL_MEDAL_OVERRIDES_BY_DATE.get(t["date"])
    exact = MANUAL_MEDAL_OVERRIDES.get((t["date"], t["name"]))
    if exact is None and by_date is None:
        return None
    merged = dict(by_date or {})
    merged.update(exact or {})
    return {k: normalize_medal(v) if v else v for k, v in merged.items()}


def clear_women_medals(tournaments):
    """Правка 10.11.2026: на цих двох турнірах жінок не було - прибираємо жіночих призерів."""
    dates = {"16.10.2010"}   # ЧУ 2010 Cricket (ЧУ 2007 тепер ТАК має жінок - правка 25.11.2026)
    out = []
    for t in tournaments:
        if t["date"] not in dates:
            continue
        for k in ("medalsWomen", "nakkaMedalsWomen"):
            if t.get(k):
                t[k] = None
                out.append(f"{t['date']} {t['name']}")
    return sorted(set(out))


def apply_manual_medal_overrides_final(tournaments):
    """Застосовує ручні перевизначення призерів ОСТАННІМ кроком — вже ПІСЛЯ
    enrich_with_nakka(). Це критично: enrich_with_nakka() записує в
    nakkaMedals реальні (та часто короткі, без складу) дані прямо з Nakka,
    і фронтенд віддає перевагу саме nakkaMedals над medals, коли обидва є.
    Без цього фінального проходу ручні виправлення (напр. повний склад
    команди) залишались би "невидимими" — технічно записаними в data.json,
    але затуленими автоматичними даними Nakka."""
    updated = 0
    for t in tournaments:
        override = manual_override_for(t)
        if not override:
            continue
        if "medals" in override:
            t["medals"] = override["medals"]
            t["nakkaMedals"] = override["medals"]
        if "medalsWomen" in override:
            t["medalsWomen"] = override["medalsWomen"]
            t["nakkaMedalsWomen"] = override["medalsWomen"]
        updated += 1
    added = 0
    for t in tournaments:
        add = MANUAL_BRONZE_ADD.get((t["date"], t["name"]))
        if not add:
            continue
        for gender, mk, nk in (("men", "medals", "nakkaMedals"), ("women", "medalsWomen", "nakkaMedalsWomen")):
            names = add.get(gender)
            cur = t.get(nk) or t.get(mk)
            if not names or not cur:
                if names:
                    print(f"  УВАГА: немає базових призерів для додавання бронзи: {t['date']} {t['name']} ({gender})")
                continue
            bronze = list(cur.get("bronze") or [])
            for n in names:
                n = normalize_medal_names(n)
                if n not in bronze:
                    bronze.append(n)
            new = {"gold": cur.get("gold"), "silver": cur.get("silver"), "bronze": bronze}
            if cur.get("gold2"):
                new["gold2"] = cur["gold2"]
            t[mk] = new
            t[nk] = dict(new, bronze=list(bronze))
            added += 1
    if added:
        print(f"  Додано другі бронзи (ручні правки) для {added} заліків")
    if updated:
        print(f"  Фінально перевизначено призерів (включно з nakkaMedals) для {updated} турнірів")


# ---------------------------------------------------------------------------
# Клінінг призерів: таблиця «Призери етапів кубків ВФД» як коригувальне
# джерело + перерахунок медального заліку з уже очищених призерів.
# Пріоритет: ручні правки > Nakka > таблиця (коригує там, де Nakka
# не знає/помиляється, напр. кількість бронз). Нових гравців НЕ створюємо:
# всі імена зводяться до CURATED_PLAYER_NAMES.
# ---------------------------------------------------------------------------
_CUP_FAMILY = {"Кубок України", "UKRAINE OPEN", "KYIV MASTERS"}
_UA_FOLD = str.maketrans({"є": "е", "і": "и", "ї": "и", "й": "и", "ы": "и", "ґ": "г", "ё": "е", "ь": "", "ъ": ""})


def _name_key(n):
    k = re.sub(r"[^а-яіїєґё]", "", (n or "").lower()).translate(_UA_FOLD)
    return re.sub(r"(.)\1+", r"\1", k)


_CURATED_BY_KEY = None


def to_curated_name(name, name_index, canonical_names, unknown=None):
    """Зводить ім'я до написання з CURATED_PLAYER_NAMES (точний збіг після
    нормалізації є/і/и/й та подвоєних літер; нечітко — лише прізвище і лише
    коли ім'я збігається точно). Якщо немає в базі — повертає як є й
    записує в unknown (нового гравця не створюємо мовчки)."""
    global _CURATED_BY_KEY
    if not name:
        return name
    if _CURATED_BY_KEY is None:
        _CURATED_BY_KEY = {}
        for c in CURATED_PLAYER_NAMES:
            _CURATED_BY_KEY.setdefault(_name_key(c), c)
    n = resolve_name(name, name_index, canonical_names)

    def _clean(x):
        # у перевіреному списку трапляються латинські і/i-двійники — на сайті
        # показуємо кириличне написання
        return x.translate(LATIN_TO_CYRILLIC_HOMOGLYPHS) if re.search(r"[а-яіїєґА-ЯІЇЄҐ]", x) else x

    if n in set(CURATED_PLAYER_NAMES):
        return _clean(n)
    k = _name_key(n)
    if k in _CURATED_BY_KEY:
        return _clean(_CURATED_BY_KEY[k])
    parts = n.split()
    if len(parts) == 2:
        import difflib
        fk = _name_key(parts[1])
        cands = [c for c in CURATED_PLAYER_NAMES
                 if len(c.split()) == 2 and _name_key(c.split()[1]) == fk
                 and difflib.SequenceMatcher(None, _name_key(parts[0]), _name_key(c.split()[0])).ratio() >= 0.85]
        if len(cands) == 1:
            return _clean(cands[0])
        sk = _name_key(parts[0])
        cands = [c for c in CURATED_PLAYER_NAMES
                 if len(c.split()) == 2 and _name_key(c.split()[0]) == sk
                 and difflib.SequenceMatcher(None, fk, _name_key(c.split()[1])).ratio() >= 0.8]
        if len(cands) == 1:
            return _clean(cands[0])
    if unknown is not None:
        unknown.add(n)
    return n


def _eligible_stage_key(t):
    if t.get("isUDL"):
        return None
    name = t.get("name", "").strip()
    if re.match(r"^ЧУ \d{4}$", name):
        return "ЧУ"
    if name in _CUP_FAMILY and t.get("format", "").strip().upper().startswith("501DO"):
        m = re.search(r"(\d+)\s*етап", t.get("format", ""), re.IGNORECASE)
        return m.group(1) if m else None
    return None


def _medal_sig(m):
    if not m:
        return None
    return (_name_key(m.get("gold")), _name_key(m.get("silver")),
            tuple(sorted(_name_key(b) for b in (m.get("bronze") or []))))


def _matched_stage_tournaments(tournaments):
    """{(year, key): tournament} лише для однозначних зіставлень."""
    from collections import defaultdict
    by = defaultdict(list)
    for t in tournaments:
        key = _eligible_stage_key(t)
        if not key:
            continue
        try:
            # ЧУ рахується за роком У НАЗВІ (ЧУ 2008 відбувся 31.01.2009)
            year = int(t["name"].strip()[-4:]) if key == "ЧУ" else int(t["date"].split(".")[-1])
        except (ValueError, IndexError):
            continue
        by[(year, key)].append(t)
    return {k: v[0] for k, v in by.items() if len(v) == 1}


def apply_udl_medals_from_nakka(tournaments):
    """УДЛ/ЗУДЛ: призери ТІЛЬКИ з Nakka. Жодних підстановок з таблиці Кубка
    чи протоколів (раніше жіночі призери без Nakka-сітки тягнулись з
    однойменного етапу Кубка України). Немає в Nakka — немає призерів."""
    n = 0
    for t in tournaments:
        if not t.get("isUDL"):
            continue
        t["medals"] = t.get("nakkaMedals")
        t["medalsWomen"] = t.get("nakkaMedalsWomen")
        n += 1
    return n


def apply_sheet_corrections(tournaments, men_year_data, women_year_data, name_index, canonical_names):
    """Звіряє призерів з таблицею за РОКОМ + НОМЕРОМ ЕТАПУ. Збіг (з точністю до
    написання) — лишаємо як є; розбіжність — береться таблиця. Повертає лог."""
    unknown, changes = set(), []
    matched = _matched_stage_tournaments(tournaments)
    for (year, key), t in sorted(matched.items(), key=lambda kv: (kv[0][0], str(kv[0][1]))):
        for gender, ydata, mk, nk in (("men", men_year_data, "medals", "nakkaMedals"),
                                      ("women", women_year_data, "medalsWomen", "nakkaMedalsWomen")):
            entry = (ydata or {}).get(year, {}).get(key)
            if not entry:
                continue
            pod = [to_curated_name(n, name_index, canonical_names, unknown) if n else None for n in entry["podium"]]
            if not pod or not pod[0]:
                continue
            sheet_m = {"gold": pod[0], "silver": pod[1] if len(pod) > 1 else None,
                       "bronze": [n for n in pod[2:] if n]}
            cur = t.get(nk) or t.get(mk)
            if cur and _medal_sig(cur) == _medal_sig(sheet_m):
                continue
            changes.append({"date": t["date"], "tournament": t["name"], "format": t.get("format", ""),
                            "gender": gender, "before": cur, "after": sheet_m})
            t[mk] = sheet_m
            t[nk] = {"gold": sheet_m["gold"], "silver": sheet_m["silver"], "bronze": list(sheet_m["bronze"])}
    return changes, sorted(unknown)


def rebuild_leaderboard_from_final(year_data, tournaments, gender, name_index, canonical_names, unknown=None):
    """Медальний залік з ОЧИЩЕНИХ призерів: для етапів, які однозначно
    зіставились з турніром на сайті, беремо підсумкових призерів турніру
    (з урахуванням ручних правок); решту (старі роки без турнірів на сайті)
    лишаємо за таблицею. Усі імена зводимо до CURATED_PLAYER_NAMES."""
    import copy
    yd = copy.deepcopy(year_data)
    matched = _matched_stage_tournaments(tournaments)
    mk, nk = ("medals", "nakkaMedals") if gender == "men" else ("medalsWomen", "nakkaMedalsWomen")
    for (year, key), t in matched.items():
        m = t.get(nk) or t.get(mk)
        if m and m.get("gold") and year in yd and key in yd[year]:
            yd[year][key]["podium"] = [m["gold"], m.get("silver")] + list(m.get("bronze") or [])
            if m.get("gold2"):
                yd[year][key]["extraGold"] = [m["gold2"]]
    for stages in yd.values():
        for entry in stages.values():
            entry["podium"] = [to_curated_name(n, name_index, canonical_names, unknown) if n else None
                               for n in entry["podium"]]
            if entry.get("extraGold"):
                entry["extraGold"] = [to_curated_name(n, name_index, canonical_names, unknown) if n else None
                                      for n in entry["extraGold"]]
    return build_leaderboard_from_podiums(yd)


# ---------------------------------------------------------------------------
# Cricket (Nakka): окрема статистика MPR (Marks Per Round = мітки за раунд,
# 1 раунд = 3 дротики). Nakka віддає cMarks/cDarts на гравця за турнір та
# allMarks/allDarts на сторону в матчі. 501-середні для таких турнірів
# порожні (score=0), тому вони НЕ мають потрапляти в звичайну статистику.
# ---------------------------------------------------------------------------
CRICKET = {"players": [], "matches": [], "h2h": []}


def mpr_value(marks, darts):
    if not darts or darts <= 0:
        return None
    return round((marks or 0) / darts * 3, 2)


def is_cricket_stats(stats):
    return any((s or {}).get("cMarks") for s in (stats or {}).values())


def collect_cricket(t, tdid, data, name_index, canonical_names, known_women, known_men, default_gender, match_cache):
    def gender_of(name):
        if name in known_women:
            return "women"
        if name in known_men:
            return "men"
        return default_gender

    for tpid, stat in data["stats"].items():
        mpr = mpr_value(stat.get("cMarks"), stat.get("cDarts"))
        if mpr is None:
            continue
        name = resolve_name(data["entries"].get(tpid, tpid), name_index, canonical_names)
        if name in EXCLUDED_FROM_STATS_NAMES:
            continue
        CRICKET["players"].append({
            "name": name, "gender": gender_of(name), "isUDL": t["isUDL"],
            "date": t["date"], "tournament": t["name"], "city": t["city"],
            "mpr": mpr, "marks": stat.get("cMarks") or 0, "darts": stat.get("cDarts") or 0,
            "match": stat.get("match", 0), "winMatch": stat.get("winMatch", 0),
            "rank": stat.get("rank", 0),
        })

    for m in fetch_match_averages(tdid, match_cache):
        sd = m.get("statsData") or []
        if len(sd) != 2:
            continue
        sides = []
        for side in sd:
            mp = mpr_value(side.get("allMarks"), side.get("allDarts"))
            name = resolve_name(side.get("name") or "", name_index, canonical_names)
            if mp is None or name in EXCLUDED_FROM_STATS_NAMES:
                sides = []
                break
            sides.append({"name": name, "mpr": mp, "legs": side.get("winLegs") or 0,
                          "sets": side.get("winSets") or 0, "gender": gender_of(name)})
        if len(sides) != 2:
            continue
        a, b = sides
        sa, sb = (a["sets"], b["sets"]) if (a["sets"] or b["sets"]) else (a["legs"], b["legs"])
        if max(sa, sb) < 2:
            continue  # обрив/незавершений матч
        result = f"{sa}-{sb}"
        rnd = (m.get("title") or "").strip()
        for i, sd_ in enumerate(sides):
            CRICKET["matches"].append({
                "name": sd_["name"], "gender": sd_["gender"], "isUDL": t["isUDL"],
                "date": t["date"], "tournament": t["name"], "city": t["city"],
                "opponent": sides[1 - i]["name"], "mpr": sd_["mpr"], "result": result, "round": rnd,
            })
        CRICKET["h2h"].append({
            "name1": a["name"], "mpr1": a["mpr"], "name2": b["name"], "mpr2": b["mpr"],
            "result": result, "gender": a["gender"], "isUDL": t["isUDL"],
            "date": t["date"], "tournament": t["name"], "format": t.get("format", ""),
            "round": rnd, "city": t["city"],
        })


# ---------------------------------------------------------------------------
# Правка 07.12.2026: два різні гравці - Чорний Іван (Луцьк) і Чорний Віталій (Жовті Води).
# Їхні записи були змішані; тут розкладаємо за вказівкою власника сайту:
#  - у рейтингах Кубка України за 2012-2022 роки все належить Віталію;
#  - Кубок України, 6 етап, Кривий Ріг (12.11.2023) - Віталій;
#  - ЧУ 2023 (Львів), УДЛ та Open Cup Ukrainian Online June 2025 - Іван.
# ---------------------------------------------------------------------------
_CH_IVAN, _CH_VITALII = "Чорний Іван", "Чорний Віталій"
_CH_ROW_FIXES = {("12.11.2023", "Кубок України"): _CH_VITALII}


def apply_chornyi_namesake_fixes(ratings, nakka_player_records, nakka_match_records, nakka_h2h_records):
    fixed = {"ratings": 0, "nakka": 0}
    # рейтинги Кубка України: сезони до 2023 року - Віталій
    for key, season in (ratings or {}).items():
        try:
            year = int(str(season.get("year") or key.split("_")[-1]))
        except (ValueError, TypeError):
            continue
        if year > 2022 or season.get("gender") != "men":
            continue
        rows = season.get("rows") or []
        for row in rows:
            if row.get("name") == _CH_IVAN:
                if any(r is not row and r.get("name") == _CH_VITALII for r in rows):
                    print(f"  УВАГА: у рейтингу {key} вже є {_CH_VITALII}: рядок {_CH_IVAN} не перейменовано")
                    continue
                row["name"] = _CH_VITALII
                fixed["ratings"] += 1

    def _fix(rec, keys):
        target = _CH_ROW_FIXES.get((rec.get("date"), rec.get("tournament")))
        if not target:
            return
        for k in keys:
            if rec.get(k) == _CH_IVAN:
                rec[k] = target
                fixed["nakka"] += 1

    for rec in nakka_player_records or []:
        _fix(rec, ("name",))
    for rec in nakka_match_records or []:
        _fix(rec, ("name", "opponent"))
    for rec in nakka_h2h_records or []:
        _fix(rec, ("name1", "name2"))
    print(f"  Чорний Іван / Чорний Віталій: виправлено рядків рейтингу {fixed['ratings']}, записів Nakka {fixed['nakka']}")



def merge_stage_stats(first, final, name_index, canonical_names):
    """Турнір із двох частин на Nakka (відбір Golden Arrow + фінальна вісімка):
    статистика гравця за обидві частини складається в один запис, тож турнір
    лишається одним рядком. Місце — з фінальної частини; хто вибув раніше,
    лишається з місцем відбору (9 і нижче)."""
    entries, stats = {}, {}
    for is_final, data in ((False, first), (True, final)):
        for tpid, st in data["stats"].items():
            name = resolve_name(data["entries"].get(tpid, tpid), name_index, canonical_names)
            entries[name] = name
            best = st.get("best") or 0
            rank = st.get("rank") or 0
            if not is_final and rank <= 8:
                rank = 0        # пройшов далі: остаточне місце визначає фінал
            cur = stats.get(name)
            if cur is None:
                cur = dict(st)
                cur["co"] = dict(st.get("co") or {})
                cur["best"] = best if best > 8 else 0
                cur["rank"] = rank
                stats[name] = cur
                continue
            for k, v in st.items():
                if k in ("best", "worst", "highOut", "rank", "rnd", "rank_s2", "rnd_s2"):
                    continue
                if isinstance(v, (int, float)) and not isinstance(v, bool):
                    cur[k] = (cur.get(k) or 0) + v
            for k, c in (st.get("co") or {}).items():
                cur["co"][k] = cur["co"].get(k, 0) + c
            cur["highOut"] = max(cur.get("highOut") or 0, st.get("highOut") or 0)
            if best > 8:
                cur["best"] = min(cur["best"], best) if cur["best"] else best
            if rank:
                cur["rank"] = rank
    return {"entries": entries, "stats": stats}


def enrich_with_nakka(tournaments, name_index, canonical_names=None, known_women=None, known_men=None):
    """Проходить по всіх турнірах, тягне Nakka tdid з посилань, і додає
    t['nakkaMedals'] / t['nakkaMedalsWomen'] (надійні призери напряму з API)
    плюс повертає плаский список усіх гравець-турнір записів статистики
    (сировина для секції "Рекорди" — топ по середньому, 180-ках тощо) і
    список середніх ПО КОЖНОМУ ОКРЕМОМУ МАТЧУ (для рекорду "середній за матч")."""
    global _CATEGORY_NOW
    cache = {}
    match_cache = {}
    player_records = []
    match_records = []
    h2h_records = []
    fetched = 0
    known_women = known_women or set()
    known_men = known_men or set()
    for _k in CRICKET:
        CRICKET[_k] = []

    for t in tournaments:
        links = t.get("links", {})

        def link_tdid(*keys):
            for k in keys:
                link = links.get(k)
                if link and link.get("type") == "nakka":
                    tdid = extract_tdid(link["url"])
                    if tdid:
                        return tdid
            return None

        if t.get("isUDL"):
            # В УДЛ GOLD посилання "men" веде на кваліфікацію Golden Arrow
            # (Top 8, без півфіналів/фіналу), а справжня сітка турніру — у
            # "menAvg". Тому для УДЛ спершу беремо "...Avg".
            men_tdid = link_tdid("menAvg", "men")
            women_tdid = link_tdid("womenAvg", "women")
        else:
            men_tdid = link_tdid("men", "menAvg")
            women_tdid = link_tdid("women", "womenAvg")
        other_tdid = None
        if not men_tdid and not women_tdid:
            other_tdid = link_tdid("tournament")

        t["nakkaMedals"] = None
        t["nakkaMedalsWomen"] = None

        for tdid, default_gender in (
            (men_tdid, "men"),
            (women_tdid, "women"),
            (other_tdid, "men"),
        ):
            _CATEGORY_NOW = None
            if not tdid:
                continue
            if tdid != other_tdid:
                _CATEGORY_NOW = default_gender
            data = fetch_nakka_tournament(tdid, cache)
            fetched += 1
            if not data:
                continue

            medals_men, medals_women = split_medals_by_gender(
                data, name_index, canonical_names, known_women, known_men, default_gender
            )
            # Уточнення за реальною сіткою (матч за 3 місце / обидва
            # півфіналісти). Лише для особистих турнірів — у командних/парних
            # "гравець" у Nakka це команда, там лишаються rank + ручні правки.
            _fn = (t.get("format", "") + " " + t.get("name", "")).lower()
            if tdid not in EXCLUDED_STATS_TDIDS and not any(w in _fn for w in ("команди", "пари", "мікст", "pairs", "team", "mixed", "doubles")):
                _pod = podium_from_matches(fetch_match_averages(tdid, match_cache), name_index, canonical_names,
                                           allow_semi_bronze=bool(t.get("isUDL")))
                if _pod:
                    medals_men, medals_women = refine_medals_with_matches(
                        t, medals_men if (medals_men and not t["nakkaMedals"]) else None,
                        medals_women if (medals_women and not t["nakkaMedalsWomen"]) else None,
                        _pod, known_women, known_men, default_gender)
                    # лишаємо лише ту стать, якої стосується саме цей tdid
                    if default_gender == "men":
                        medals_women = None
                    elif default_gender == "women":
                        medals_men = None
            if t.get("isUDL") and tdid not in EXCLUDED_STATS_TDIDS:
                _tgt = medals_women if default_gender == "women" else medals_men
                if _tgt and len(_tgt.get("bronze") or []) < 2:
                    _br = udl_bronze_from_stats(data, name_index, canonical_names)
                    if _br and not (set(_br) & {_tgt.get("gold"), _tgt.get("silver")}):
                        _tgt["bronze"] = _br
            if medals_men and not t["nakkaMedals"]:
                t["nakkaMedals"] = medals_men
            if medals_women and not t["nakkaMedalsWomen"]:
                t["nakkaMedalsWomen"] = medals_women

            if tdid in EXCLUDED_STATS_TDIDS:
                # Призерів (вище) лишаємо, а от у жодну статистику (Рекорди,
                # середні, H2H тощо) цей турнір не потрапляє — дані биті.
                continue

            # "Команди" і "Пари" виключаємо повністю з БУДЬ-ЯКОЇ статистики
            # (не тільки з середнього за матч) — там "сторона"/"гравець" у
            # Nakka може бути командою чи змішаною парою ("Kyiv Bulls",
            # "Залевський/Чепак" тощо), а не однією людиною. Раніше це
            # виключалось лише для матчів, а базова турнірна статистика
            # (найкращий лег, 180-ки, checkout) досі мала биті записи.
            format_and_name = (t.get("format", "") + " " + t.get("name", "")).lower()
            is_excluded_format = "команди" in format_and_name or "пари" in format_and_name
            if is_excluded_format:
                continue

            if is_cricket_stats(data["stats"]):
                collect_cricket(t, tdid, data, name_index, canonical_names, known_women, known_men,
                                default_gender, match_cache)
                continue

            # Дві частини одного турніру (відбір + фінал): рахуємо обидві.
            stage_tdids = [tdid]
            if default_gender == "men" and tdid != other_tdid:
                _first, _final = link_tdid("men"), link_tdid("menAvg")
            elif default_gender == "women":
                _first, _final = link_tdid("women"), link_tdid("womenAvg")
            else:
                _first = _final = None
            if (_first and _final and _first != _final and tdid in (_first, _final)
                    and not ({_first, _final} & EXCLUDED_STATS_TDIDS)):
                _d1, _d2 = fetch_nakka_tournament(_first, cache), fetch_nakka_tournament(_final, cache)
                if _d1 and _d2 and not is_cricket_stats(_d1["stats"]) and not is_cricket_stats(_d2["stats"]):
                    data = merge_stage_stats(_d1, _d2, name_index, canonical_names)
                    stage_tdids = [_first, _final]
                    print(f"    {t['date']} {t['name']}: пораховано відбір + фінал "
                          f"({len(_d1['stats'])} і {len(_d2['stats'])} гравців)")

            for tpid, stat in data["stats"].items():
                avg = player_avg(stat)
                if avg is None:
                    continue  # гравець не зіграв жодного дротика — пропускаємо
                name = resolve_name(data["entries"].get(tpid, tpid), name_index, canonical_names)
                if name in EXCLUDED_FROM_STATS_NAMES:
                    continue  # пара/команда — рахуємо в призерах, але не в персональній статистиці
                stat = fix_stat(name, stat)
                if name in known_women:
                    gender = "women"
                elif name in known_men:
                    gender = "men"
                else:
                    gender = default_gender
                player_records.append({
                    "name": name,
                    "gender": gender,
                    "isUDL": t["isUDL"],
                    "date": t["date"],
                    "tournament": t["name"],
                    "city": t["city"],
                    "avg": avg,
                    "ton80": stat.get("ton80", 0),
                    "highOutCount": stat.get("highOutCount", 0),
                    "highOut": stat.get("highOut", 0),
                    "bestLeg": stat.get("best", 0),
                    "rank": stat.get("rank", 0),
                    "match": stat.get("match", 0),
                    "winMatch": stat.get("winMatch", 0),
                    # Відсоток закриття (оцінка, як у Nakka): виграні леги / підходи, з яких можна було закрити (<=170)
                    "winLeg": stat.get("winLeg", 0),
                    "coPct": nakka_checkout_pct(stat),
                })

            # Фаза 1: середній за окремий матч (match/list вже дає statsData,
            # без потреби в окремому запиті на кожен матч).
            matches = [m for _st in stage_tdids for m in fetch_match_averages(_st, match_cache)]
            for m in matches:
                stats_data = m.get("statsData") or []
                if len(stats_data) != 2:
                    continue
                match_round = (m.get("title") or "").strip()

                resolved_sides = []
                for i, side in enumerate(stats_data):
                    all_score = side.get("allScore") or 0
                    all_darts = side.get("allDarts") or 0
                    if all_darts <= 0:
                        resolved_sides = []
                        break
                    match_avg = round(all_score / all_darts * 3, 2)
                    name = resolve_name(side.get("name") or "", name_index, canonical_names)
                    if name in EXCLUDED_FROM_STATS_NAMES:
                        resolved_sides = []
                        break  # пара/команда — весь матч не рахуємо в персональну статистику
                    if name in known_women:
                        gender = "women"
                    elif name in known_men:
                        gender = "men"
                    else:
                        gender = default_gender
                    resolved_sides.append({
                        "name": name, "gender": gender, "avg": match_avg,
                        "winSets": side.get("winSets") or 0,
                        "winLegs": side.get("winLegs") or 0,
                        "score": all_score, "darts": all_darts,
                    })

                if len(resolved_sides) != 2:
                    continue  # хтось не кинув жодного дротика — не рахуємо цей матч

                p1, p2 = resolved_sides
                # Рахунок матчу: спершу сети, якщо формат безсетовий (0-0) — леги.
                if p1["winSets"] or p2["winSets"]:
                    score1, score2 = p1["winSets"], p2["winSets"]
                else:
                    score1, score2 = p1["winLegs"], p2["winLegs"]

                # ВФД завжди грає до мінімум 3 перемог — рахунок переможця
                # менше 3 означає незавершений/аномальний матч (обрив
                # зв'язку, технічна поразка тощо). Такі матчі спотворюють і
                # "середній за матч", і H2H — виключаємо їх повністю.
                if max(score1, score2) < 3:
                    continue

                result = f"{score1}-{score2}"

                for i, side in enumerate(resolved_sides):
                    opponent = resolved_sides[1 - i]
                    match_records.append({
                        "name": side["name"],
                        "gender": side["gender"],
                        "isUDL": t["isUDL"],
                        "date": t["date"],
                        "tournament": t["name"],
                        "city": t["city"],
                        "opponent": opponent["name"],
                        "avg": side["avg"],
                        "sc": side["score"], "dt": side["darts"],   # для зваженого середнього за період
                    })

                # Head-to-head: один запис на матч (обидва гравці разом) —
                # сировина для "H2H з найкращим AVG" (найвищий середній АВГ обох).
                h2h_records.append({
                    "name1": p1["name"], "avg1": p1["avg"],
                    "name2": p2["name"], "avg2": p2["avg"],
                    "avgAvg": round((p1["avg"] + p2["avg"]) / 2, 2),
                    "result": result,
                    "gender": p1["gender"],  # обидва гравці одного матчу — одна стать
                    "isUDL": t["isUDL"],
                    "date": t["date"],
                    "tournament": t["name"],
                    "format": t.get("format", ""),
                    "round": match_round,
                    "city": t["city"],
                })

    _CATEGORY_NOW = None
    print(f"  Fetched {fetched} Nakka tournament records ({len(cache)} unique tdid, "
          f"{sum(1 for v in cache.values() if v)} succeeded)")
    print(f"  Fetched match-level averages: {len(match_records)} rows from "
          f"{sum(len(v) for v in match_cache.values())} matches across {len(match_cache)} tdid")
    # Другий прохід: добудовуємо голі прізвища (без імені), яких лишилось
    # багато після того, як ми прибрали ризиковане розгортання "наосліп".
    # Тепер робимо це БЕЗПЕЧНІШЕ: збираємо повні імена не тільки з медалістів
    # (canonical_names), а з УСІХ імен, які реально зустрілись у статистиці
    # цього ж запуску — і розгортаємо голе прізвище, лише якщо серед УСІХ
    # цих джерел воно теж лишається однозначним (рівно один варіант).
    from collections import defaultdict
    surname_variants = defaultdict(set)
    for full_name in canonical_names:
        parts = full_name.split()
        if len(parts) == 2:
            surname_variants[parts[0]].add(full_name)
    for rec in player_records:
        parts = rec["name"].split()
        if len(parts) == 2:
            surname_variants[parts[0]].add(rec["name"])

    expanded_index = {s: next(iter(v)) for s, v in surname_variants.items() if len(v) == 1}

    def backfill(rec, *fields):
        for field in fields:
            val = rec.get(field)
            if val and len(val.split()) == 1 and val in expanded_index:
                rec[field] = expanded_index[val]

    backfilled = 0
    for rec in player_records:
        before = rec["name"]
        backfill(rec, "name")
        if before != rec["name"]:
            backfilled += 1
    for rec in match_records:
        backfill(rec, "name", "opponent")
    for rec in h2h_records:
        backfill(rec, "name1", "name2")

    # Той самий безпечний backfill — і для медалей у таблиці "Турніри"
    # (nakkaMedals/medals), інакше там і далі лишались би голі прізвища
    # навіть коли ми вже знаємо повне ім'я з іншого турніру цього ж запуску.
    medals_backfilled = 0
    for t in tournaments:
        for key in ("medals", "medalsWomen", "nakkaMedals", "nakkaMedalsWomen"):
            medal = t.get(key)
            if not medal:
                continue
            before_gold, before_silver = medal.get("gold"), medal.get("silver")
            if medal.get("gold"):
                backfill(medal, "gold")
            if medal.get("silver"):
                backfill(medal, "silver")
            if medal.get("bronze"):
                medal["bronze"] = [
                    expanded_index.get(n, n) if n and len(n.split()) == 1 else n
                    for n in medal["bronze"]
                ]
            if medal.get("gold") != before_gold or medal.get("silver") != before_silver:
                medals_backfilled += 1
    if backfilled:
        print(f"  Добудовано ім'я для {backfilled} записів (голе прізвище -> повне ім'я, безпечно)")
    if medals_backfilled:
        print(f"  Добудовано ім'я для {medals_backfilled} медальних заліків турнірів")

    return player_records, match_records, h2h_records


# ---------------------------------------------------------------------------
# Для турнірів до появи Nakka в Україні (немає посилання-сітки) єдине
# джерело призерів — протокол (Google Docs). Повний текст документа нам не
# потрібен: Google сам генерує короткий опис (og:description) із перших
# рядків файлу, а туди зазвичай виносять саме підсумкову таблицю місць,
# на кшталт "1 Усик Артем (Київ)2 Мамика Олександр (Кривий Ріг)3 ...".
# ---------------------------------------------------------------------------
import html as _html_module

PROTOCOL_ENTRY_RE = re.compile(r"(\d+)\s*([^\d()]+?)\s*\(([^)]+)\)")


def parse_protocol_description(desc):
    """Читає рядки "1 Ім'я (Місто)2 Ім'я (Місто)..." з опису документа.
    Зупиняється, як тільки порядок рангів переривається (наприклад "5-8") —
    це означає, що далі йде групове місце, а не персональний подіум."""
    podium = []
    expected = 1
    for rank_str, name, _city in PROTOCOL_ENTRY_RE.findall(desc):
        if rank_str != str(expected):
            break
        podium.append(name.strip())
        expected += 1
        if expected > 4:  # більше нам і не треба (золото/срібло/2×бронза)
            break
    return podium


def fetch_protocol_podium(url):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (vfd-darts-sync)"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            content = resp.read().decode("utf-8", errors="ignore")
    except Exception as e:
        print(f"    protocol fetch failed for {url}: {e}")
        return None

    m = re.search(r'<meta property="og:description" content="([^"]*)"', content)
    if not m:
        return None
    desc = _html_module.unescape(m.group(1))
    podium = parse_protocol_description(desc)
    return podium or None


MANUAL_MEDAL_OVERRIDES = {
    # УДЛ 15.05.2026: у посиланні "men" стоїть кваліфікація Golden Arrow, а не
    # сітка турніру — призерів звірено вручну зі скріншотом сітки Nakka.
    ("15.05.2026", "UDL FEST CB&V GOLD"): {
        "medals": {"gold": "Гринів Олександр", "silver": "Мелашенко Владислав",
                   "bronze": ["Омельченко Владислав", "Сташевський Валентин"]},
        "medalsWomen": None,
    },
    ("12.09.2021", "Кубок Одеси"): {
        "medals": {"gold": "Бушуй Олексій", "silver": "Омельченко Владислав",
                   "bronze": ["Усик Артем", "Рогов Віталій"]},
    },
    # Юніорські турніри в один день з основними: правку прив'язано ТОЧНО до
    # назви (раніше вона за датою перебивала й основний турнір).
    ("12.08.2018", "KYIV MASTERS YOUNG"): {
        "medals": {"gold": "Пекарук Ілля", "silver": "Торський Андрій", "bronze": ["Камельков Валерій"]},
        "medalsWomen": None,
    },
    ("11.08.2018", "UKRAINE OPEN YOUNG"): {
        "medals": {"gold": "Клочек Ксенія", "silver": "Пекарук Ілля", "bronze": ["Торський Андрій"]},
        "medalsWomen": None,
    },
    # Ключ: (дата, назва турніру) — точні перевизначення за протоколом, коли
    # автоматичне зіставлення рік+етап дало неправильний результат (напр.
    # у той рік було кілька "ЧУ"-подій і зіставилась не та).
    ("24.06.2017", "ЧУ 2017 DIDO"): {
        "medals": {
            "gold": "Григоренко Денис",
            "silver": "Чумак Дмитро",
            "bronze": ["Лагутін Андрій"],
        },
        "medalsWomen": {
            "gold": "Чумак Ганна",
            "silver": "Камелькова Людмила",
            "bronze": ["Моісеєнко Віталіна"],
        },
    },
    ("22.05.2021", "ЧУ 2021 Команди"): {
        "medals": {
            "gold": "Київ-1 (Усик Артем, Усик Сергій, Ледєньов Вадим, Морозов Сергій)",
            "silver": "Кривий Ріг (Омельченко Владислав, Солтис Андрій, Солтис Микита, Кулик Віталій)",
            "bronze": ["Черкаси-2 (Марченко Денис, Подольський Святослав, Чепурний Едуард, Мороз Артем)",
                       "Чернівці (Гоян Дмитро, Арійчук Олександр, Козловський Богдан, Залевський Володимир)"],
        },
        "medalsWomen": {
            "gold": "Черкаси (Моісеєнко В. / Соколова В.)",
            "silver": "Київ/Харків (Ледєньова Н. / Лановенко К.)",
            "bronze": ["Київ (Мєльтєва І. / Лях С.)", "Кривий Ріг (Чабанова А. / Спекторенко К.)"],
        },
    },
    ("08.12.2024", "ЧУ 2024 Мікст"): {
        "medals": {
            "gold": "Чепурний Едуард/Харченко Тетяна",
            "silver": "Залевський Володимир/Білоус Жанна",
            "bronze": ["Могилевський Руслан/Лановенко Ксенія"],
        },
        "medalsWomen": None,
    },
    ("20.07.2024", "ЧУ 2024 DIDO"): {
        "medals": {
            "gold": "Залевський Володимир",
            "silver": "Кіфор Ярослав",
            "bronze": ["Гоян Дмитро", "Григоренко Віктор"],
        },
        "medalsWomen": {
            "gold": "Харченко Тетяна",
            "silver": "Лановенко Ксенія",
            "bronze": ["Гончаренко Інна", "Білоус Жанна"],
        },
    },
    ("08.12.2018", "ЧУ 2018 Мікст"): {
        "medals": {
            "gold": "Усик Артем/Ледєньова Наталія",
            "silver": "Ледєньов Вадим/Ільясова Альбіна",
            "bronze": ["Омельченко Владислав/Марфола Оксана"],
        },
        "medalsWomen": None,
    },
    ("08.12.2018", "ЧУ 2018 Юнаки"): {
        "medals": {
            "gold": "Солтис Микита",
            "silver": "Мотуз Єгор",
            "bronze": ["Пекарук Ілля"],
        },
        "medalsWomen": None,
    },
    ("15.09.2019", "KYIV MASTERS YOUNG"): {
        "medals": {
            "gold": "Солтис Микита",
            "silver": "Пекарук Ілля",
            "bronze": ["Тямолов Ростислав"],
        },
        "medalsWomen": None,
    },
    ("14.09.2019", "UKRAINE OPEN YOUNG"): {
        "medals": {
            "gold": "Солтис Микита",
            "silver": "Пекарук Ілля",
            "bronze": ["Тямолов Ростислав"],
        },
        "medalsWomen": None,
    },
    ("15.09.2019", "KYIV MASTERS"): {
        "medals": {
            "gold": "Мамика Олександр",
            "silver": "Субаши Алпер",
            "bronze": ["Рогов Віталій", "Холліуелл Вейн"],
        },
        "medalsWomen": {
            "gold": "Клочек Ксенія",
            "silver": "Моісеєнко Віталіна",
            "bronze": ["Чумак Ганна", "Анісімова Світлана"],
        },
    },
    ("14.09.2019", "UKRAINE OPEN"): {
        "medals": {
            "gold": "Паскару Габріель",
            "silver": "Усик Артем",
            "bronze": ["Стейєр Себастьян", "Грєков Юрій"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Клочек Ксенія",
            "bronze": ["Чумак Ганна", "Солтис Ганна"],
        },
    },
}

# Правки від 11.10.2026 (ручна звірка власника сайту) — найвище джерело.
# Ключ: (дата, назва турніру). Склад команд — у дужках, пари — через "/".
def _m(g, s, *b, gold2=None):
    """gold2 - друге перше місце (коли двоє поділили золото; тоді s=None)."""
    m = {"gold": g, "silver": s, "bronze": list(b)}
    if gold2:
        m["gold2"] = gold2
    return m

MANUAL_MEDAL_OVERRIDES.update({
    ("16.08.2026", "UDL FEST 2 CB&V CUP"): {
        "medals": _m("STRONG (Ванда Євгеній, Почкай Андрій, Смик Володимир, Гавриленко Роман)",
                     "Bull Raiders (Мелашенко Владислав, Залевський Володимир, Гринів Олександр, Павленко Сергій)",
                     "Kyiv Bulls (Гончаров Едуард, Овсієнко Євген, Абчугський Олександр, Бабанін Дмитро)",
                     "від Заходу до Сходу (Гакман Степан, Сташевський Валентин, Омельченко Владислав, Кіфор Ярослав)"),
        "medalsWomen": _m("3-ko (Гончаренко Інна, Лановенко Ксенія, Харченко Тетяна)",
                          "Золоте тріо (Молдован Вероніка, Ігнатюк Наталія, Молдован Емілія)",
                          "Сила єдності (Ледєньова Наталія, Шклярук Наталія, Терещенко Любов)",
                          "Влучні Троянди і Біцуха (Зайцева Інна, Ананенко Альона, Діденко Оксана)"),
    },
    ("15.11.2025", "UDL LVIV CUP"): {
        "medals": _m("UBK - United Bukovina & Kryvbas (Омельченко Владислав, Дідов Василь, Григоренко Віктор, Гакман Степан)",
                     "Габелі (Могилевський Руслан, Чепурний Едуард, Гончаренко Вадим, Кіфор Ярослав)",
                     "Вовки (Мелашенко Владислав, Павленко Сергій, Залевський Володимир, Білоус Іван)",
                     "Lemberg 1 (Гринів Олександр, Стецишин Віталій, Микитин Ярослав, Нечипуренко Артем)"),
        "medalsWomen": _m("No doubt (Гончаренко Інна, Лановенко Ксенія, Харченко Тетяна)",
                          "Снайперки (Терещенко Любов, Зайцева Інна, Шклярук Наталія)",
                          "TRI ARKANA (Спекторенко Катерина, Карнаух Валентина, Чабанова Анна)"),
    },
    ("09.11.2024", "UDL CHERVNITSI CUP"): {
        "medals": _m("UBK (Григоренко Віктор, Омельченко Владислав, Пламада Денис, Яненко Сергій)",
                     "PDC (Аверін Сергій, Гончаров Едуард, Абчугський Олександр, Агневщиков Юрій)",
                     "ODESA SHARKS (Сташевський Валентин, Фатех Дін, Кондарюк Микола, Пішта Іван)",
                     "BANDERSHTAT (Кіфор Ярослав, Микитин Ярослав, Носівець Сергій, Нечипуренко Артем)"),
    },
    ("18.05.2024", "ЧУ 2024 Команди"): {
        "medalsWomen": _m("Черкаси (Харченко Тетяна, Гончаренко Інна)",
                          "Одеса - Кривий Ріг (Ільясова Альбіна, Терещенко Любов)",
                          "Харків – Черкаси (Соколова Вікторія, Лановенко Ксенія)",
                          "Харків – Татарів (Білоус Жанна, Пермякова Ольга)"),
    },
    ("30.04.2023", "WUDL CHERVNITSI CUP"): {
        "medals": _m("Сакура (Павленко Сергій, Соколов Роман, Залевський Володимир, Мелашенко Владислав)",
                     "Буковина (Пламада Денис, Овелько Антон, Гоян Дмитро, Подольчук Антон)",
                     "DreamTeam (Омельченко Владислав, Баширов Ярослав, Бейреш Ласло, Філіпець Дмитро)",
                     "Гарбузи (Корпусов Андрій, Покладок Олег, Ющик Сергій, Кіфор Ярослав)"),
    },
    ("13.04.2024", "UDL STAGE 3"): {
        "medals": _m("Омельченко Владислав", "Залевський Володимир", "Мелашенко Владислав", "Кіфор Ярослав"),
    },
    ("20.05.2023", "ЧУ 2023 Команди"): {
        "medalsWomen": _m("Черкаси-1 (Моісеєнко Віталіна, Соколова Вікторія)",
                          "Черкаси-2 (Харченко Тетяна, Осадча Юлія)",
                          "Кривий Ріг-3 (Спекторенко Катерина, Чабанова Анна)"),
    },
    ("21.06.2026", "UDL ODESA CUP"): {
        "medals": _m("Омельченко Владислав/Гакман Степан", "Сташевський Валентин/Могилевський Руслан",
                     "Мелашенко Владислав/Залевський Володимир", "Овсієнко Євген/Абчугський Олександр"),
        "medalsWomen": _m("Білоус Жанна/Ільясова Альбіна", "Шклярук Наталія/Терещенко Любов",
                          "Карнаух Валентина/Спекторенко Катерина", "Харченко Тетяна/Гончаренко Інна"),
    },
    ("14.09.2025", "ЧУ 2025 Пари"): {
        "medals": _m("Омельченко Владислав/Дідов Василь", "Кіфор Ярослав/Гринів Олександр", "Рогов Віталій/Троценко Артем"),
        "medalsWomen": _m("Харченко Тетяна/Гончаренко Інна", "Пивошенко Олена/Ледєньова Наталія", "Терещенко Любов/Чабанова Анна"),
    },
    ("22.06.2025", "UDL ODESA CUP"): {
        "medals": _m("Усик Артем/Сташевський Валентин", "Могилевський Руслан/Пекарук Ілля",
                     "Омельченко Владислав/Гакман Степан", "Мелашенко Владислав/Залевський Володимир"),
        "medalsWomen": _m("Харченко Тетяна/Гончаренко Інна", "Шклярук Наталія/Терещенко Любов",
                          "Ільясова Альбіна/Лановенко Ксенія", "Паламар Оксана/Ледєньова Наталія"),
    },
    ("23.03.2025", "UDL LUTSK CUP"): {
        "medals": _m("Омельченко Владислав/Григоренко Віктор", "Залевський Володимир/Білоус Іван",
                     "Могилевський Руслан/Пекарук Ілля", "Гоян Дмитро/Яненко Сергій"),
        "medalsWomen": _m("Харченко Тетяна/Гончаренко Інна", "Білоус Жанна/Пішта Людмила",
                          "Шклярук Наталія/Терещенко Любов", "Ільясова Альбіна/Лановенко Ксенія"),
    },
    ("26.01.2025", "UDL SLAVSKO CUP"): {
        "medals": _m("Залевський Володимир/Зубаль Василь", "Пішта Іван/Панченко Олексій",
                     "Пекарук Ілля/Сидоренко Олександр", "Могилевський Руслан/Солтис Микита"),
    },
    ("08.09.2024", "Кубок України"): {
        "medals": _m("Залевський Володимир", "Усик Артем", "Сташевський Валентин"),
        "medalsWomen": _m("Ільясова Альбіна", "Гончаренко Інна", "Харченко Тетяна"),
    },
    ("07.09.2024", "ЧУ 2024 Пари"): {
        "medals": _m("Залевський Володимир/Мелашенко Владислав", "Кисельов Дмитро/Усик Артем", "Сташевський Валентин/Фатех Дін"),
        "medalsWomen": _m("Харченко Тетяна/Гончаренко Інна", "Соколова Вікторія/Лановенко Ксенія", "Пішта Людмила/Білоус Жанна"),
    },
    ("23.06.2024", "UDL ODESA CUP"): {
        "medals": _m("Залевський Володимир/Мелашенко Владислав", "Усик Артем/Кисельов Дмитро",
                     "Сташевський Валентин/Фатех Дін", "Троценко Артем/Лагутін Андрій"),
    },
    ("24.03.2024", "UDL LUTSK CUP"): {
        "medals": _m("Залевський Володимир/Чепак Василь", "Аверін Сергій/Лагутін Андрій",
                     "Чорний Іван/Корпусов Андрій", "Омельченко Владислав/Троценко Артем"),
    },
    ("18.02.2024", "UDL LVIV CUP"): {
        "medals": _m("Залевський Володимир/Мелашенко Владислав", "Пламада Денис/Григоренко Віктор",
                     "Аверін Сергій/Лагутін Андрій", "Могилевський Руслан/Мартов Володимир"),
    },
    ("09.09.2023", "ЧУ 2023 Пари"): {
        "medals": _m("Залевський Володимир/Мелашенко Владислав", "Троценко Артем/Лагутін Андрій", "Сташевський Валентин/Фатех Дін"),
        "medalsWomen": _m("Ільясова Альбіна/Терещенко Любов", "Пивошенко Олена/Мєльтєва Ірина", "Соколова Вікторія/Моісеєнко Віталіна"),
    },
    ("05.02.2023", "WUDL LVIV CUP"): {
        "medals": _m("Залевський Володимир/Мелашенко Владислав", "Омельченко Владислав/Баширов Ярослав",
                     "Усик Артем/Усик Сергій", "Овелько Антон/Подольчук Антон"),
    },
    ("17.09.2022", "Independence Championship"): {
        "medals": _m("Усик Артем/Мелашенко Владислав", "Залевський Володимир/Пекарук Ілля",
                     "Микитин Ярослав/Нечипуренко Артем", "Гоян Дмитро/Івасюк Віталій"),
    },
    ("11.09.2021", "Чемпіонат Одеси Пари"): {
        "medals": _m("Бушуй Олексій/Пекарук Ілля", "Сташевський Валентин/Фатех Дін", "Омельченко Владислав/Дідов Василь"),
        "medalsWomen": _m("Моісеєнко Віталіна/Соколова Вікторія", "Чумак Ганна/Арійчук Наталія", "Лузан Юлія/Черевко Світлана"),
    },
})

MANUAL_MEDAL_OVERRIDES.update({
    ("15.09.2019", "KYIV MASTERS YOUNG"): {
        "medals": _m("Пекарук Ілля", "Солтис Микита", "Тямолов Ростислав"),
    },
    ("11.08.2018", "UKRAINE OPEN YOUNG"): {
        "medals": _m("Пекарук Ілля", "Клочек Ксенія", "Торський Андрій"),
    },
    ("10.02.2018", "Кубок України Пари"): {
        "medals": _m("Омельченко Владислав/Васюра Андрій", "Сташевський Валентин/Фатех Дін", "Усик Артем/Ледєньов Вадим"),
        "medalsWomen": _m("Чумак Ганна/Грушовець Ольга", "Ледєньова Наталія/Свирид Марія", "Моісеєнко Віталіна/Анісімова Світлана"),
    },
    ("11.02.2017", "Кубок України Пари"): {
        "medals": _m("Мамика Олександр/Луков Олександр", "Григоренко Денис/Кисельов Дмитро", "Бушуй Олексій/Мартов Володимир"),
        "medalsWomen": _m("Чумак Ганна/Грушовець Ольга", "Анісімова Світлана/Павлюченко Марина", "Ледєньова Наталія/Єрчик Маргарита"),
    },
})

# Правки від 12.10.2026
MANUAL_MEDAL_OVERRIDES.update({
    ("29.11.2014", "ЧУ 2014 Мікст"): {
        "medals": _m("Невінчаний Едуард/Моісеєнко Віталіна", "Усик Артем/Черноброва Олександра", "Гросов Олексій/Лопухова Ганна"),
        "medalsWomen": None,
    },
    ("06.08.2016", "Кубок України"): {
        "medals": _m("Григоренко Денис", "Бушуй Олексій", "Васюра Андрій"),
        "medalsWomen": _m("Редзюк Тетяна", "Моісеєнко Віталіна", "Чумак Ганна"),
    },
    ("25.06.2016", "Кубок України"): {
        "medals": _m("Усик Артем", "Григоренко Денис", "Ледєньов Вадим"),
        "medalsWomen": _m("Редзюк Тетяна", "Моісеєнко Віталіна", "Чумак Ганна"),
    },
    ("19.03.2016", "Кубок України"): {
        "medals": _m("Шинкаренко Василь", "Невінчаний Едуард", "Омельченко Владислав"),
        "medalsWomen": _m("Моісеєнко Віталіна", "Ледєньова Наталія", "Анісімова Світлана"),
    },
    ("31.05.2015", "ЧУ 2015 Команди"): {
        "medals": _m("Черкаси-2 (Марченко Денис, Зольдін Фелікс, Зарайський Володимир, Бублик В'ячеслав)",
                     "Кривий Ріг-1 (Омельченко Владислав, Шинкаренко Василь, Васюра Андрій, Луков Олександр)",
                     "Волинь (Шмідке Анджей, Швець Андрій, Бадира Олександр, Волчук Руслан)"),
        "medalsWomen": _m("Черкаси-1 (Соколова Вікторія, Харченко Тетяна)",
                          "Дніпропетровськ (Моісеєнко Віталіна, Потан Лілія)",
                          "Маріуполь (Чумак Ганна, Анісімова Світлана)"),
    },
    ("02.08.2015", "Кубок України"): {
        "medals": _m("Усик Артем", "Мамика Олександр", "Омельченко Владислав"),
        "medalsWomen": _m("Моісеєнко Віталіна", "Чумак Ганна", "Грушовець Ольга"),
    },
    ("14.03.2015", "Кубок України"): {
        "medals": _m("Усик Артем", "Васюра Андрій", "Мамика Олександр"),
        "medalsWomen": _m("Чумак Ганна", "Чорноброва Олександра", "Анісімова Світлана"),
    },
})

# Правки від 21.10.2026 (сезон 2014)
MANUAL_MEDAL_OVERRIDES.update({
    ("01.02.2014", "Кубок України"): {
        "medals": _m("Клочков Володимир", "Новак Едуард", "Невінчаний Едуард"),
        "medalsWomen": _m("Лопухова Ганна", "Чумак Ганна", "Анісімова Світлана"),
    },
    ("02.02.2014", "Кубок України"): {     # Cricket, 1 етап: ДВА перших місця, срібла немає
        "medals": _m("Гетманцев Олександр", None, "Анісімов Денис", gold2="Гросов Олексій"),
        "medalsWomen": _m("Лопухова Ганна", "Чумак Ганна", "Анісімова Світлана"),
    },
    ("16.03.2014", "Кубок України"): {     # Cricket, 2 етап
        "medals": _m("Мамика Олександр", "Десинський Максим", "Усик Артем"),
        "medalsWomen": None,
    },
    ("15.03.2014", "Кубок України"): {
        "medals": _m("Омельченко Владислав", "Мамика Олександр", "Усик Артем"),
        "medalsWomen": None,
    },
    ("01.06.2014", "Кубок України"): {
        "medals": _m("Усик Артем", "Деркач Дмитро", "Мамика Олександр"),
        "medalsWomen": None,
    },
    ("10.08.2014", "Кубок України"): {     # Cricket, 3 етап
        "medals": _m("Омельченко Владислав", "Мамика Олександр", "Шинкаренко Василь"),
        "medalsWomen": None,
    },
    ("09.08.2014", "Кубок України"): {
        "medals": _m("Усик Артем", "Мамика Олександр", "Шинкаренко Василь"),
        "medalsWomen": None,
    },
    ("06.09.2014", "Кубок України"): {
        "medals": _m("Невінчаний Едуард", "Ледєньов Вадим", "Усик Артем"),
        "medalsWomen": _m("Редзюк Тетяна", "Чумак Ганна", "Федотова Ірина"),
    },
    ("07.09.2014", "ЧУ 2014 Пари"): {
        "medals": _m("Усик Артем/Ледєньов Вадим", "Невінчаний Едуард/Омельченко Владислав",
                     "Коваль Олександр/Луков Олександр"),
        "medalsWomen": _m("Моісеєнко Віталіна/Федотова Ірина", "Білодід Христина/Квиклене Рената",
                          "Редзюк Тетяна/Ледєньова Наталія"),
    },
    ("11.10.2014", "Кубок України"): {
        "medals": _m("Мамика Олександр", "Луков Олександр", "Усик Артем"),
        "medalsWomen": None,
    },
    ("12.10.2014", "ЧУ 2014 Cricket"): {
        "medals": _m("Усик Артем", "Омельченко Владислав", "Невінчаний Едуард"),
        "medalsWomen": _m("Чумак Ганна", None),     # поки відома лише переможниця; решту додати згодом
    },
})

# Додаткові (другі) бронзи — дописуються до результату (Nakka/таблиця), без дублів.
MANUAL_BRONZE_ADD = {
    ("17.05.2025", "ЧУ 2025 Команди"): {
        "men": ["Бумбарішка (Чепак Василь, Залевський Володимир, Павленко Сергій, Мелашенко Владислав)"],
        "women": ["Double Trouble (Соколова Вікторія, Лановенко Ксенія)"]},
    ("18.05.2024", "ЧУ 2024 Команди"): {
        "men": ["Донбас (Агневщиков Юрій, Буравльов Костянтин, Акользін Дмитро, Гончаров Едуард)"]},
    ("16.05.2026", "UDL FEST CB&V CUP"): {
        "men": ["Омельченко Владислав, Гакман Степан"], "women": ["Лановенко Ксенія, Паламар Оксана"]},
    ("24.04.2026", "UDL GOLD"): {"men": ["Омельченко Владислав"]},
    ("22.03.2026", "UDL LUTSK CUP"): {
        "men": ["Мелашенко Владислав/Павленко Сергій"], "women": ["Білоус Жанна/Ільясова Альбіна"]},
    ("25.01.2026", "UDL SLAVSKO CUP"): {"men": ["Могилевський Руслан/Селіхова Тетяна"]},
    ("23.01.2026", "UDL GOLD"): {"men": ["Сташевський Валентин"]},
    ("12.12.2025", "UDL GRAND FINAL"): {"women": ["Ільясова Альбіна"]},
    ("10.08.2025", "UDL CHIK CUP"): {"men": ["Залевський Володимир"], "women": ["Ніщик Юліана"]},
    ("14.04.2024", "UDL CHIK CUP"): {"men": ["Григоренко Віктор"]},
    ("01.12.2023", "WUDL GRAND FINAL"): {"men": ["Мелашенко Владислав"]},
    ("20.08.2023", "WUDL LUTSK CUP"): {"men": ["Мелашенко Владислав/Павленко Сергій"]},
    ("19.08.2023", "WUDL STAGE 4"): {"men": ["Мелашенко Владислав"]},
    ("11.06.2023", "WUDL CHIK CUP"): {"men": ["Мелашенко Владислав"]},
    ("10.06.2023", "WUDL STAGE 3"): {"men": ["Мелашенко Владислав"]},
    ("29.04.2023", "WUDL STAGE 2"): {"men": ["Григоренко Віктор"]},
    ("04.02.2023", "WUDL STAGE 1"): {"men": ["Нечипуренко Артем"]},
    ("18.09.2022", "Chernivtsi Open"): {"men": ["Мелашенко Владислав"]},
}


MANUAL_MEDAL_OVERRIDES.update({
    # --- Правки від 26.10.2026 (сезони 2009-2013) ---
    ("03.02.2013", "Кубок України"): {
        "medals": _m("Лец Дмитро", "Костильов Євгеній", "Медведєв Олександр"),
        "medalsWomen": _m("Лопухова Ганна", "Новікова Зоя", "Соловьова Юлія"),
    },
    ("02.02.2013", "Кубок України"): {
        "medals": _m("Медведєв Олександр", "Єрєменко Василій", "Костильов Євгеній"),
        "medalsWomen": _m("Лопухова Ганна", "Чумак Ганна", "Соловьова Юлія"),
    },
    ("21.04.2013", "Кубок України"): {
        "medals": _m("Береш Карол", "Стецишин Віталій", "Горняк Іштван"),
        "medalsWomen": None,
    },
    ("04.05.2013", "Кубок України"): {
        "medals": _m("Лец Дмитро", "Бургелов Олег", "Гросов Олексій"),
        "medalsWomen": None,
    },
    ("03.05.2013", "Кубок України"): {
        "medals": _m("Лец Дмитро", "Бургелов Олег", "Мамика Олександр"),
        "medalsWomen": _m("Лопухова Ганна", "Чумак Ганна", "Марфола Оксана"),
    },
    ("26.05.2013", "Кубок України"): {
        "medals": _m("Ємельянов Олександр", "Ледєньов Вадим", "Барсуков Віталій"),
    },
    ("11.02.2012", "Кубок України"): {
        "medals": _m("Єрашов Віталій", "Пирсіков Олександр", "Сиром'ятников Олександр"),
        "medalsWomen": _m("Лопухова Ганна", "Марфола Оксана", "Гордієнко Христина"),
    },
    ("04.03.2012", "Кубок України"): {
        "medals": _m("Омельченко Владислав", "Новак Едуард", "Шинкаренко Василь"),
        "medalsWomen": None,
    },
    ("29.04.2012", "Кубок України"): {
        "medals": _m("Береш Карол", "Каменицки Тибор", "Чік Едуард"),
        "medalsWomen": _m("Марфола Оксана", "Молнар Неллі", "Перетятько Тетяна"),
    },
    ("18.08.2012", "Кубок України"): {
        "medals": _m("Мамика Олександр", "Лец Дмитро", "Шинкаренко Василь"),
        "medalsWomen": _m("Лопухова Ганна", "Пугіна Єлизавета", "Соловьова Юлія"),
    },
    ("16.09.2012", "Кубок України"): {
        "medals": _m("Костильов Євгеній", "Мамика Олександр", "Улезко Анатолій"),
        "medalsWomen": _m("Павлюченко Марина", "Лопухова Ганна", "Марфола Оксана"),
    },
    ("20.10.2012", "Кубок України"): {
        "medals": _m("Костильов Євгеній", "Лец Дмитро", "Омельченко Владислав"),
        "medalsWomen": _m("Новікова Зоя", "Лопухова Ганна", "Чумак Ганна"),
    },
    ("26.05.2012", "ЧУ 2012 Команди"): {
        "medals": _m("Біла ніч (Брежнєв Олександр, Лец Дмитро, Ємельянов Олександр, Котенко Олег)",
                     "Кривий Ріг-2 (Омельченко Владислав, Шинкаренко Василь, Невінчаний Едуард, Десинський Максим)",
                     "Найкращі (Скарлат Дмитро, Квасков Павло, Худяшов Станіслав, Якименко Дмитро)"),
        "medalsWomen": None,
    },
    ("22.05.2011", "ЧУ 2011 Команди"): {
        "medals": _m("Кривий Ріг (Омельченко Владислав, Шинкаренко Василь, Невінчаний Едуард, Десинський Максим)", None),
        "medalsWomen": None,
    },
    ("22.05.2009", "ЧУ 2009 Команди"): {
        "medals": _m("Київ (Ледєньов Вадим, Скарлат Дмитро, Квасков Павло, Чеголя Сергій)",
                     "Кривий Ріг (Воронін Олександр, Омельченко Владислав, Невінчаний Едуард, Крестніков Юрій)"),
        "medalsWomen": None,
    },
})

# Турніри, яких ще немає в таблиці "UA darts stat": додаються, лише якщо рядка з такою датою й назвою немає.
MANUAL_EXTRA_TOURNAMENTS = [
    {"date": "22.05.2011", "name": "ЧУ 2011 Команди", "city": "Черкаси"},
    {"date": "22.05.2009", "name": "ЧУ 2009 Команди", "city": "Черкаси"},
    # --- Правки від 24.11.2026: історичні турніри 2006-2007 (міста вказано за даними ВФД) ---
    {"date": "22.12.2007", "name": "Кубок України", "city": "Луцьк", "format": "501DO / 5 етап", "chuCategory": ""},
    {"date": "11.11.2007", "name": "Кубок України", "city": "Кривий Ріг", "format": "501DO / 4 етап", "chuCategory": ""},
    {"date": "24.05.2009", "name": "Кубок України", "city": "Черкаси", "format": "501DO / 1 етап", "chuCategory": ""},
    {"date": "08.08.2009", "name": "Кубок України", "city": "Луцьк", "format": "501DO / 2 етап", "chuCategory": ""},
    {"date": "05.09.2009", "name": "Кубок України", "city": "Мелекіне", "format": "501DO / 3 етап", "chuCategory": ""},
    {"date": "08.08.2007", "name": "Кубок України", "city": "Мелекіне", "format": "501DO / 3 етап", "chuCategory": ""},
    {"date": "07.08.2007", "name": "ЧУ 2007 Cricket", "city": "Мелекіне", "format": "Cricket", "chuCategory": "ЧУ Cricket"},
    {"date": "21.10.2012", "name": "ЧУ 2012 Cricket", "city": "Харків", "format": "Cricket", "chuCategory": "ЧУ Cricket"},
    {"date": "28.05.2005", "name": "ЧУ 2005 Пари", "city": "Черкаси", "format": "501DO", "chuCategory": "ЧУ Пари"},
    {"date": "06.08.2007", "name": "ЧУ 2007 Пари", "city": "Мелекіне", "format": "501DO", "chuCategory": "ЧУ Пари"},
    {"date": "26.08.2006", "name": "ЧУ 2006 Cricket", "city": "Мелекіне", "format": "Cricket", "chuCategory": "ЧУ Cricket"},
]


def add_manual_extra_tournaments(tournaments):
    have = {(t["date"], t["name"]) for t in tournaments}
    n = 0
    for x in MANUAL_EXTRA_TOURNAMENTS:
        if (x["date"], x["name"]) in have:
            continue
        row = {
            "total": None, "men": None, "menAvg": None, "women": None, "womenAvg": None,
            "name": x["name"], "org": "ВФД", "format": x.get("format", "501DO"), "date": x["date"], "city": x["city"],
            "isUDL": False, "chuCategory": x.get("chuCategory", "ЧУ Команди"),
            "links": {"men": None, "menAvg": None, "women": None, "womenAvg": None, "tournament": None},
            "medals": None,
        }
        key = lambda d: tuple(reversed(d.split(".")))
        pos = next((i for i, t in enumerate(tournaments) if key(t["date"]) < key(row["date"])), len(tournaments))
        tournaments.insert(pos, row)   # зберігаємо наявний порядок (нові - за спаданням дати)
        n += 1
    if n:
        print(f"  Додано {n} турнірів, яких немає в таблиці (ручні)")


MANUAL_MEDAL_OVERRIDES.update({
    # --- Правки від 27.10.2026 (сезони 2010-2011) ---
    ("14.03.2010", "Кубок України"): {
        "medals": _m("Соколов Роман", "Марабуоглу Мурат", "Верхоляк Богдан"),
    },
    ("28.11.2010", "Кубок України"): {
        "medals": _m("Ледєньов Вадим", "Сиром'ятников Олександр", "Єрєменко Василій", "Мамика Олександр"),
    },
    ("22.04.2011", "Кубок України"): {
        "medals": _m("Шнір Ганнес", "Береш Карол"),
        "medalsWomen": _m("Шауер Жасмін", "Габєліч Ясміна", "Білодід Христина"),
    },
})

# Правка 23.11.2026: жіночі призери ЧУ 2007 (501DO, 27.01.2008); чоловічі вже коректні
MANUAL_MEDAL_OVERRIDES.update({
    ("27.01.2008", "ЧУ 2007"): {
        "medalsWomen": _m("Моісеєнко Віталіна", "Спекторенко Катерина"),
    },
})

# Правки 24.11.2026: призери історичних турнірів 2006-2010 (з протоколів, надано вручну)
MANUAL_MEDAL_OVERRIDES.update({
    ("23.05.2010", "Кубок України"): {
        "medals": _m("Чік Едуард", "Усик Артем", "Мелашенко Владислав"),
        "medalsWomen": _m("Павлюченко Марина", "Новікова Зоя", "Моісеєнко Віталіна"),
    },
    ("22.05.2010", "ЧУ 2010 Команди"): {
        "medals": _m("Ужгород (Мелашенко Владислав, Чік Едуард, Любих Сергій, Острадчук Вадим)",
                     "Київ-1 (Ледєньов Вадим, Скарлат Дмитро, Квасков Павло, Ромашко Віталій)",
                     "СК Богатир (Мамика Олександр, Дихтяр Вадим, Шинкаренко Василь, Варивода Володимир)"),
        "medalsWomen": _m("Харків (Павлюченко Марина, Новікова Зоя)",
                          "Кошки (Моісеєнко Віталіна, Устименко Вікторія)",
                          "Сонце (Луговська Людмила, Зольдіна Євгенія)"),
    },
    ("10.12.2006", "ЧУ 2006"): {
        "medals": _m("Ледєньов Вадим", "Толкачов В'ячеслав", "Кобзар Ігор"),
    },
    ("26.05.2007", "Кубок України"): {
        "medals": _m("Ледєньов Вадим", "Мелашенко Владислав", "Барсуков Віталій"),
        "medalsWomen": _m("Моісеєнко Віталіна", "Спекторенко Катерина", "Бородуліна Ганна"),
    },
    ("07.08.2007", "ЧУ 2007 Cricket"): {
        "medals": _m("Титков Олег", "Кобзар Ігор", "Мелашенко Владислав"),
        "medalsWomen": None,
    },
    ("28.05.2005", "ЧУ 2005 Пари"): {
        "medals": _m("Ледєньов Вадим/Ромашко Віталій", "Усик Артем/Гурський Борис", "Углєв Олександр/Твердохліб Дмитро"),
        "medalsWomen": None,
    },
    ("06.08.2007", "ЧУ 2007 Пари"): {
        "medals": _m("Скарлат Дмитро/Квасков Павло", "Ромашко Віталій/Єрашов Дмитро", "Лец Дмитро/Титков Олег"),
        "medalsWomen": None,
    },
    ("08.08.2007", "Кубок України"): {
        "medals": _m("Кобзар Ігор", "Титков Олег", "Сиром'ятников Олександр"),
        "medalsWomen": _m("Федулова Ольга", "Моісеєнко Віталіна", "Богданова Діна"),
    },
    ("11.11.2007", "Кубок України"): {
        "medals": _m("Кобзар Ігор", "Мелашенко Владислав", "Ледєньов Вадим"),
    },
    ("22.12.2007", "Кубок України"): {
        "medals": _m("Ледєньов Вадим", "Сирохман В'ячеслав", "Чік Едуард"),
        "medalsWomen": _m("Федулова Ольга", "Пугіна Єлизавета", "Шамаєва Олена"),
    },
    ("26.08.2006", "ЧУ 2006 Cricket"): {
        "medals": _m("Барсуков Віталій", "Рошко Дмитро", "Кобзар Ігор"),
    },
})

MANUAL_MEDAL_OVERRIDES_BY_DATE = {
    # Ключ: тільки дата — коли точна назва турніру невідома напевно, але на
    # цю дату в базі лише один такий турнір. Звірено вручну з протоколами.
    "15.06.2019": {
        "medals": {
            "gold": "Омельченко Владислав/Мамика Олександр",
            "silver": "Усик Артем/Ледєньов Вадим",
            "bronze": ["Тямолов Роман/Агневщиков Анатолій", "Солтис Андрій/Рогов Віталій"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна/Ледєньова Наталія",
            "silver": "Марфола Оксана/Харченко Тетяна",
            "bronze": ["Пивошенко Олена/Солтис Ганна", "Чумак Ганна/Грушовець Ольга"],
        },
    },
    "08.09.2018": {
        "medals": {
            "gold": "Усик Артем/Ледєньов Вадим",
            "silver": "Бушуй Олексій/Котляр Юрій",
            "bronze": ["Омельченко Владислав/Мамика Олександр"],
        },
        "medalsWomen": {
            "gold": "Редзюк Тетяна/Некрістова Наталія",
            "silver": "Моісеєнко Віталіна/Ледєньова Наталія",
            "bronze": ["Звягіна Анастасія/Ільясова Альбіна"],
        },
    },
    "09.09.2017": {
        "medals": {
            "gold": "Сташевський Валентин/Фатех Дін",
            "silver": "Усик Артем/Ледєньов Вадим",
            "bronze": ["Омельченко Владислав/Васюра Андрій"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна/Анісімова Світлана",
            "silver": "Чумак Ганна/Грушовець Ольга",
            "bronze": ["Ледєньова Наталія/Павлюченко Марина"],
        },
    },
    "10.09.2016": {
        "medals": {
            "gold": "Усик Артем/Григоренко Денис",
            "silver": "Бадира Олександр/Томчук Олег",
            "bronze": ["Омельченко Владислав/Васюра Андрій", "Агневщиков Юрій/Буханцов Тарас"],
        },
        "medalsWomen": {
            "gold": "Редзюк Тетяна/Ледєньова Наталія",
            "silver": "Моісеєнко Віталіна/Анісімова Світлана",
            "bronze": ["Чумак Ганна/Грушовець Ольга"],
        },
    },
    "12.09.2015": {
        "medals": {
            "gold": "Усик Артем/Ледєньов Вадим",
            "silver": "Савенков Антон/Бутрій Володимир",
            "bronze": ["Алхімов Андрій/Мороз Ігор"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна/Марфола Оксана",
            "silver": "Чумак Ганна/Анісімова Світлана",
            "bronze": ["Потан Лілія/Калаур Інна"],
        },
    },
    "18.05.2019": {
        "medals": {
            "gold": "Кривий Ріг-1 (Мамика Олександр, Омельченко Владислав, Рогов Віталій, Солтис Андрій)",
            "silver": "Київ-1 (Усик Артем, Ледєньов Вадим, Некрістов Станіслав, Ромашко Віталій)",
            "bronze": ["Харків-1 (Бушуй Олексій, Гетманцев Олександр, Котляр Юрій, Лещенко Юрій)"],
        },
        "medalsWomen": {
            "gold": "Маріуполь (Чумак Ганна, Грушовець Ольга)",
            "silver": "Дніпро-Київ (Моісеєнко Віталіна, Ледєньова Наталія)",
            "bronze": ["Черкаси (Харченко Тетяна, Соколова Вікторія)"],
        },
    },
    "26.05.2018": {
        "medals": {
            "gold": "Харків-1 (Бушуй Олексій, Гетманцев Олександр, Ковальов Дмитро, Котляр Юрій)",
            "silver": "Кривий Ріг-1 (Мамика Олександр, Васюра Андрій, Омельченко Владислав, Невінчаний Едуард)",
            "bronze": ["Київ-1 (Усик Артем, Ледєньов Вадим, Григоренко Денис, Ромашко Віталій)"],
        },
        "medalsWomen": {
            "gold": "Маріуполь (Чумак Ганна, Грушовець Ольга)",
            "silver": "Київ (Ледєньова Наталія, Ільясова Альбіна)",
            "bronze": ["Харків (Марфола Оксана, Борисова Марина)"],
        },
    },
    "03.06.2017": {
        "medals": {
            "gold": "Кривбас-1 (Мамика Олександр, Васюра Андрій, Омельченко Владислав, Невінчаний Едуард)",
            "silver": "Київ-1 (Усик Артем, Григоренко Денис, Ромашко Віталій, Ледєньов Вадим)",
            "bronze": ["Черкаси-1 (Марченко Денис, Зольдін Фелікс, Зарайський Володимир, Пальонний Ігор)"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна/Анісімова Світлана",
            "silver": "Чумак Ганна/Грушовець Ольга",
            "bronze": ["Ледєньова Наталія/Павлюченко Марина"],
        },
    },
    "28.05.2016": {
        "medals": {
            "gold": "Київ-1 (Усик Артем, Григоренко Денис, Ромашко Віталій, Ледєньов Вадим)",
            "silver": "Кривий Ріг-1 (Мамика Олександр, Васюра Андрій, Омельченко Владислав, Луков Олександр)",
            "bronze": ["Черкаси-2 (Марченко Денис, Зольдін Фелікс, Зарайський Володимир, Анісімов Денис)"],
        },
        "medalsWomen": {
            "gold": "Київ-1 (Ледєньова Наталія, Редзюк Тетяна)",
            "silver": "Маріуполь (Чумак Ганна, Грушовець Ольга)",
            "bronze": ["Дніпро (Моісеєнко Віталіна, Анісімова Світлана)"],
        },
    },
    "31.05.2015": {
        "medals": {
            "gold": "Черкаси-2 (Марченко, Зольдін, Зарайський, Бублик)",
            "silver": "Кривий Ріг-1 (Омельченко, Шинкаренко, Васюра, Луков)",
            "bronze": ["Волинь (Шмідке, Швець, Бадира, Волчук)"],
        },
        "medalsWomen": {
            "gold": "Черкаси-1 (Соколова, Харченко)",
            "silver": "Дніпропетровськ (Моісеєнко, Потан)",
            "bronze": ["Маріуполь (Чумак, Анісімова)"],
        },
    },
    "06.12.2019": {
        "medals": {
            "gold": "Омельченко Владислав/Марфола Оксана",
            "silver": "Усик Артем/Ледєньова Наталія",
            "bronze": ["Мамика Олександр/Харченко Тетяна"],
        },
        "medalsWomen": None,
    },
    "18.05.2024": {
        "medals": {
            "gold": "United Ukraine (Микитин Ярослав, Залевський Володимир, Ледєньов Вадим, Мелашенко Владислав)",
            "silver": "Черкаси-1 (Чепурний Едуард, Соколов Володимир, Подольський Святослав, Пальонний Ігор)",
            "bronze": ["Харків-1 (Могилевський Руслан, Бутов Олександр, Пекарук Ілля, Василевський Володимир)"],
        },
        "medalsWomen": {
            "gold": "Черкаси (Харченко Тетяна, Гончаренко Інна)",
            "silver": "Одеса - Кривий Ріг (Ільясова Альбіна, Терещенко Любов)",
            "bronze": ["Харків - Татарів (Соколова Вікторія, Лановенко Ксенія)"],
        },
    },
    "02.12.2023": {
        "medals": {
            "gold": "Омельченко Владислав/Терещенко Любов",
            "silver": "Могилевський Руслан/Лановенко Ксенія",
            "bronze": ["Луков Олександр/Лукова Вікторія", "Залевський Володимир/Ігнатюк Наталія"],
        },
        "medalsWomen": None,
    },
    "04.12.2022": {
        "medals": {
            "gold": "Омельченко Владислав/Баширов Ярослав",
            "silver": "Залевський Володимир/Бейреш Ласло",
            "bronze": ["Могилевський Руслан/Пекарук Ілля", "Аверін Сергій/Агневщиков Юрій"],
        },
        "medalsWomen": None,
    },
    "07.12.2019": {
        "medals": {
            "gold": "Бушуй Олексій",
            "silver": "Омельченко Владислав",
            "bronze": ["Мамика Олександр"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Чумак Ганна",
            "bronze": ["Харченко Тетяна"],
        },
    },
    "09.12.2018": {
        "medals": {
            "gold": "Усик Артем",
            "silver": "Омельченко Владислав",
            "bronze": ["Бушуй Олексій"],
        },
        "medalsWomen": {
            "gold": "Чумак Ганна",
            "silver": "Павлюченко Марина",
            "bronze": ["Марфола Оксана"],
        },
    },
    "25.11.2017": {
        "medals": {
            "gold": "Бушуй Олексій/Павлюченко Марина",
            "silver": "Кумовицький Павло/Моісеєнко Віталіна",
            "bronze": ["Мигалюк Родіон/Саїнчук Тетяна"],
        },
        "medalsWomen": None,
    },
    "26.11.2017": {
        "medals": {
            "gold": "Усик Артем",
            "silver": "Невінчаний Едуард",
            "bronze": ["Омельченко Владислав"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Чумак Ганна",
            "bronze": ["Ледєньова Наталія"],
        },
    },
    "27.11.2016": {
        "medals": {
            "gold": "Бушуй Олексій",
            "silver": "Григоренко Денис",
            "bronze": ["Васюра Андрій"],
        },
        "medalsWomen": {
            "gold": "Анісімова Світлана",
            "silver": "Чумак Ганна",
            "bronze": ["Редзюк Тетяна"],
        },
    },
    "29.11.2015": {
        "medals": {
            "gold": "Пасічніченко Артем",
            "silver": "Усик Артем",
            "bronze": ["Омельченко Владислав"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Марфола Оксана",
            "bronze": ["Редзюк Тетяна"],
        },
    },
    "26.11.2016": {
        "medals": {
            "gold": "Усик Артем/Ледєньова Наталія",
            "silver": "Мамика Олександр/Чумак Ганна",
            "bronze": ["Григоренко Денис/Редзюк Тетяна"],
        },
        "medalsWomen": None,
    },
    "28.11.2015": {
        "medals": {
            "gold": "Усик Артем/Ледєньова Наталія",
            "silver": "Мамика Олександр/Чумак Ганна",
            "bronze": ["Кумовицький Павло/Моісеєнко Віталіна"],
        },
        "medalsWomen": None,
    },
    "30.06.2018": {
        "medals": {
            "gold": "Мамика Олександр",
            "silver": "Залевський Володимир",
            "bronze": ["Дідов Василь"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Грушовець Ольга",
            "bronze": ["Чумак Ганна"],
        },
    },
    "16.03.2019": {
        "medals": {
            "gold": "Усик Артем",
            "silver": "Омельченко Владислав",
            "bronze": ["Мамика Олександр"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Ледєньова Наталія",
            "bronze": ["Марфола Оксана"],
        },
    },
    "17.03.2018": {
        "medals": {
            "gold": "Усик Артем",
            "silver": "Омельченко Владислав",
            "bronze": ["Бушуй Олексій"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Ледєньова Наталія",
            "bronze": ["Грушовець Ольга"],
        },
    },
    "18.03.2017": {
        "medals": {
            "gold": "Усик Артем",
            "silver": "Васюра Андрій",
            "bronze": ["Мамика Олександр"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Анісімова Світлана",
            "bronze": ["Чумак Ганна"],
        },
    },
    "15.10.2016": {
        "medals": {
            "gold": "Бушуй Олексій",
            "silver": "Мамика Олександр",
            "bronze": ["Григоренко Денис"],
        },
        "medalsWomen": {
            "gold": "Чумак Ганна",
            "silver": "Редзюк Тетяна",
            "bronze": ["Моісеєнко Віталіна"],
        },
    },
    "17.10.2015": {
        "medals": {
            "gold": "Мамика Олександр",
            "silver": "Омельченко Владислав",
            "bronze": ["Усик Артем"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Чумак Ганна",
            "bronze": ["Грушовець Ольга"],
        },
    },
    "03.09.2011": {
        "medals": {
            "gold": "Лец Дмитро/Євменєнков Максим",
            "silver": "Шинкаренко Василь/Десинський Максим",
            "bronze": ["Варивода Володимир/Новак Едуард"],
        },
        "medalsWomen": {
            "gold": "Луговська Людмила/Скакун Ірина",
            "silver": "Дзюбій Юлія/Тихобаєва Вікторія",
            "bronze": ["Перетятько Тетяна/Гавриш Ольга", "Калаур Інна/Потан Лілія"],
        },
    },
    "15.10.2011": {
        "medals": {
            "gold": "Лец Дмитро",
            "silver": "Невінчаний Едуард",
            "bronze": ["Брежнєв Олександр"],
        },
        "medalsWomen": {
            "gold": "Новікова Зоя",
            "silver": "Качура Катерина",
            "bronze": ["Перетятько Тетяна"],
        },
    },
    "30.01.2011": {
        "medals": {
            "gold": "Мелашенко Владислав",
            "silver": "Мамика Олександр",
            "bronze": ["Десинський Максим"],
        },
        "medalsWomen": {
            "gold": "Білодід Христина",
            "silver": "Калаур Інна",
            "bronze": ["Моісеєнко Віталіна"],
        },
    },
    "31.01.2009": {
        "medals": {
            "gold": "Воронін Олександр",
            "silver": "Чік Едуард",
            "bronze": ["Кобзар Ігор"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Павлюченко Марина",
            "bronze": ["Федоришина Алла"],
        },
    },
    "22.05.2010": {
        "medals": {
            "gold": "Ужгород (Мелашенко Владислав, Чік Едуард, Любих Сергій, Острадчук Вадим)",
            "silver": "Київ-1 (Ледєньов Вадим, Скарлат Дмитро, Квасков Павло, Ромашко Віталій)",
            "bronze": ["СК Богатир (Мамика Олександр, Дихтяр Вадим, Шинкаренко Василь, Варивода Володимир)"],
        },
        "medalsWomen": None,
    },
    "11.04.2021": {
        "medals": {
            "gold": "Бушуй Олексій",
            "silver": "Усик Артем",
            "bronze": ["Омельченко Владислав", "Кисельов Дмитро"],
        },
        "medalsWomen": None,
    },
    "10.04.2021": {
        "medals": {
            "gold": "Усик Артем/Усик Сергій",
            "silver": "Омельченко Владислав/Солтис Андрій",
            "bronze": ["Борисова Марина/Бушуй Олексій", "Пекарук Ілля/Троценко Артем"],
        },
        "medalsWomen": None,
    },
    "09.08.2020": {
        "medals": {
            "gold": "Бушуй Олексій",
            "silver": "Усик Артем",
            "bronze": ["Усик Сергій", "Закіров Марат"],
        },
        "medalsWomen": None,
    },
    "08.08.2020": {
        "medals": {
            "gold": "Борисова Марина/Бушуй Олексій",
            "silver": "Могилевський Руслан/Гетманцев Олександр",
            "bronze": ["Захарова Зоя/Усик Артем", "Мельтєва Ірина/Усик Сергій"],
        },
        "medalsWomen": None,
    },
    "11.08.2019": {
        "medals": {
            "gold": "Омельченко Владислав",
            "silver": "Мамика Олександр",
            "bronze": ["Бушуй Олексій", "Усик Артем"],
        },
        "medalsWomen": None,
    },
    "10.08.2019": {
        "medals": {
            "gold": "Омельченко Владислав/Мамика Олександр",
            "silver": "Гетманцев Олександр/Могилевський Руслан",
            "bronze": ["Рогов Віталій/Солтис Андрій", "Дідов Василь/Солтис Микита"],
        },
        "medalsWomen": None,
    },
    "17.03.2013": {
        "medals": {
            "gold": "Омельченко Владислав",
            "silver": "Невінчаний Едуард",
            "bronze": ["Хімчак Сергій"],
        },
        "medalsWomen": None,
    },
    "03.12.2022": {
        "medals": {
            "gold": "Омельченко Владислав",
            "silver": "Залевський Володимир",
            "bronze": ["Пекарук Ілля", "Мелашенко Владислав"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Ледєньова Наталія",
            "bronze": ["Соколова Вікторія"],
        },
    },
    "03.12.2023": {
        "medals": {
            "gold": "Омельченко Владислав",
            "silver": "Залевський Володимир",
            "bronze": ["Троценко Артем", "Пекарук Ілля"],
        },
        "medalsWomen": {
            "gold": "Терещенко Любов",
            "silver": "Шклярук Наталія",
            "bronze": ["Соколова Вікторія", "Білоус Жанна"],
        },
    },
    "11.11.2023": {
        "medals": {
            "gold": "Омельченко Владислав",
            "silver": "Аверін Сергій",
            "bronze": ["Могилевський Руслан", "Мамика Олександр"],
        },
        "medalsWomen": {
            "gold": "Моісеєнко Віталіна",
            "silver": "Терещенко Любов",
            "bronze": ["Полтавець Світлана", "Шклярук Наталія"],
        },
    },
    "29.07.2023": {
        "medals": {
            "gold": "Омельченко Владислав",
            "silver": "Залевський Володимир",
            "bronze": ["Мелашенко Владислав", "Пекарук Ілля"],
        },
        "medalsWomen": {
            "gold": "Терещенко Любов",
            "silver": "Лановенко Ксенія",
            "bronze": ["Полтавець Світлана", "Шклярук Наталія"],
        },
    },
    "20.05.2023": {
        "medals": {
            "gold": "Харків-1 (Могилевський Руслан, Пекарук Ілля, Шапка Євген, Гетманцев Олександр)",
            "silver": "United Ukraine (Микитин Ярослав, Мелашенко Владислав, Ледєньов Вадим, Залевський Володимир)",
            "bronze": ["Саксагань (Омельченко Владислав, Мамика Олександр, Баширов Ярослав, Десинський Максим)"],
        },
        "medalsWomen": {
            "gold": "Черкаси-1 (Моісеєнко Віталіна, Соколова Вікторія)",
            "silver": "Черкаси-2 (Харченко Тетяна, Осадча Юлія)",
            "bronze": ["Авдіївка-Київ (Пивошенко Олена, Білаш Вікторія)"],
        },
    },
    "11.10.2025": {
        "medals": {
            "gold": "Мамика Олександр",
            "silver": "Рогов Віталій",
            "bronze": ["Могилевський Руслан", "Омельченко Владислав"],
        },
        "medalsWomen": {
            "gold": "Харченко Тетяна",
            "silver": "Терещенко Любов",
            "bronze": ["Лановенко Ксенія", "Гончаренко Інна"],
        },
    },
    "17.05.2025": {
        "medals": {
            "gold": "United West (Микитин Ярослав, Білоус Іван, Григоренко Віктор, Гакман Степан)",
            "silver": "Кривий Ріг (Омельченко Владислав, Рогов Віталій, Дідов Василь, Солтис Микита)",
            "bronze": ["Команда «Київ» (Усик Сергій, Абчугський Олександр, Буханцов Тарас, Аверін Сергій)"],
        },
        "medalsWomen": {
            "gold": "Авдіївка-Київ (Пивошенко Олена, Ледєньова Наталія)",
            "silver": "Одеса-Татарів (Ільясова Альбіна, Білоус Жанна)",
            "bronze": ["Черкаси-1 (Харченко Тетяна, Гончаренко Інна)"],
        },
    },
    "16.02.2025": {
        "medals": {"gold": "Кіфор Ярослав/Ільясова Альбіна", "silver": "Залевський Володимир/Білоус Жанна",
                    "bronze": ["Солтис Микита/Солтис Ганна"]},
        "medalsWomen": None,
    },
    "24.05.2026": {
        "medals": {
            "gold": "Kyiv Bulls (Овсієнко Євген, Бабанін Дмитро, Абчугський Олександр, Ромашко Віталій)",
            "silver": "Кривий Ріг-1 (Омельченко Владислав, Солтис Микита, Рогов Віталій, Дідов Василь)",
            "bronze": ["Харків (Могилевський Руслан, Хімчак Сергій, Хоменко Андрій, Шапка Євген)"],
        },
        "medalsWomen": {
            "gold": "Черкаси-1 (Гончаренко Інна, Лановенко Ксенія, Харченко Тетяна)",
            "silver": "Кривий Ріг-1 (Шклярук Юлія, Терещенко Любов, Шклярук Наталія)",
            "bronze": ["Полтава-Донецьк (Зайцева Інна, Діденко Оксана, Ананенко Альона)"],
        },
    },
    "12.10.2013": {
        "medals": {"gold": "Лец Дмитро", "silver": "Мамика Олександр", "bronze": ["Усик Артем"]},
        "medalsWomen": {"gold": "Чумак Ганна", "silver": "Лопухова Ганна", "bronze": ["Новікова Зоя"]},
    },
    "07.08.2011": {
        "medals": {"gold": "Орєшкін Олександр", "silver": "Костильов Євгеній", "bronze": ["Лец Дмитро"]},
        "medalsWomen": {"gold": "Білодід Христина", "silver": "Пунцуле Аніта", "bronze": ["Стрільченя Христина"]},
    },
    "11.08.2013": {
        "medals": {"gold": "Лец Дмитро", "silver": "Бургелов Олег", "bronze": ["Усик Артем"]},
        "medalsWomen": {"gold": "Лопухова Ганна", "silver": "Чумак Ганна", "bronze": ["Бородуліна Ганна"]},
    },
    "13.10.2013": {
        "medals": {"gold": "Усик Артем", "silver": "Костильов Євгеній", "bronze": ["Титков Олег"]},
        "medalsWomen": {"gold": "Лопухова Ганна", "silver": "Новікова Зоя", "bronze": ["Чумак Ганна"]},
    },
    "14.09.2013": {
        "medals": {"gold": "Костильов Євгеній", "silver": "Мамика Олександр", "bronze": ["Гросов Олексій"]},
        "medalsWomen": {"gold": "Лопухова Ганна", "silver": "Леонова Єлізавета", "bronze": ["Соловьова Юлія"]},
    },
    "15.09.2013": {
        # Пари — переможці це пари гравців
        "medals": {
            "gold": "Лец Дмитро/Титков Олег",
            "silver": "Єрєменко Василій/Гросов Олексій",
            "bronze": ["Омельченко Владислав/Невінчаний Едуард"],
        },
        "medalsWomen": {
            "gold": "Ниценко Ольга/Леонова Єлізавета",
            "silver": "Лопухова Ганна/Гладка Ірина",
            "bronze": ["Шумілова Ірина/Чумак Ганна"],
        },
    },
}

# --- Правки від 10.11.2026 (сезони 2005-2014). Ключ - лише дата: на ці дати в базі один турнір. ---
MANUAL_MEDAL_OVERRIDES_BY_DATE.update({
    "17.10.2010": {"medals": _m("Омельченко Владислав", "Пирсіков Олександр", "Скарлат Дмитро")},          # 5 етап КУ 501DO
    "16.10.2010": {"medals": _m("Мамика Олександр", "Омельченко Владислав", "Скарлат Дмитро")},            # ЧУ 2010 Cricket (жінки - невідомо)
    "05.09.2010": {                                                                                      # 4 етап КУ 501DO
        "medals": _m("Лец Дмитро", "Омельченко Владислав", "Мамика Олександр"),
        "medalsWomen": _m("Моісеєнко Віталіна", "Калаур Інна", "Богданова Діна"),
    },
    "04.09.2010": {                                                                                      # ЧУ 501DO Пари
        "medals": _m("Мамика Олександр/Дідов Василь", "Улезко Анатолій/Єрєменко Василій",
                     "Невінчаний Едуард/Омельченко Владислав"),
        "medalsWomen": _m("Моісеєнко Віталіна/Устименко Вікторія", "Калаур Інна",
                          "Білодід Христина/Перетятько Тетяна"),
    },
    "31.05.2014": {                                                                                      # ЧУ 501DO Команди
        "medals": _m("Оплот (Мамика Олександр, Невінчаний Едуард, Луков Олександр, Омельченко Владислав)",
                     "Олень.Ко (Хімчак Сергій, Коваль Олександр, Кулаков Володимир, Антіпов Денис)",
                     "Гребля (Соколов Володимир, Пальонний Ігор, Бутов Олександр, Почапський Василь)"),
        "medalsWomen": _m("Блек (Моісеєнко Віталіна, Федотова Ірина)",
                          "Дефченки (Чорноброва Олександра, Ледєньова Наталія)",
                          "Растишишка (Харченко Тетяна, Соколова Вікторія)"),
    },
    "21.05.2011": {                                                                                      # 2 етап КУ 501DO
        "medals": _m("Пирсіков Олександр", "Усик Артем", "Новак Едуард"),
        "medalsWomen": _m("Білодід Христина", "Журавель Алла", "Сидельникова Ганна"),
    },
    "29.01.2006": {"medals": _m("Ледєньов Вадим", "Плясуля Станіслав", "Кобзар Ігор")},                    # ЧУ 2005 501DO
    "17.04.2005": {"medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Марабуоглу Мурат")},                    # 1 етап КУ
    "29.05.2005": {"medals": _m("Ледєньов Вадим", "Углєв Олександр", "Скарлат Дмитро")},                  # 2 етап КУ
    "27.08.2005": {"medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Квасков Павло")},                       # 3 етап КУ
    "26.12.2005": {"medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Берцик Артур")},                        # 4 етап КУ
    "30.03.2007": {"medals": _m("Ледєньов Вадим", "Соколов Роман", "Мелашенко Владислав")},               # 1 етап КУ
    "15.01.2005": {"medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Заволокін Дмитро")},                    # ЧУ 2004 501DO
})
# --- Правки від 16.11.2026 (чоловіки; жінок не чіпаємо). Ключ - лише дата. ---
MANUAL_MEDAL_OVERRIDES_BY_DATE.update({
    "15.04.2006": {"medals": _m("Ледєньов Вадим", "Мелашенко Владислав", "Марабуоглу Мурат")},            # 1 етап КУ 501DO
    "28.05.2006": {"medals": _m("Ледєньов Вадим", "Ємельянов Олександр", "Кобзар Ігор")},                 # 2 етап КУ 501DO
    "25.08.2006": {"medals": _m("Кобзар Ігор", "Мелашенко Владислав", "Ромашко Віталій")},                # 3 етап КУ 501DO
    "04.11.2006": {"medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Ємельянов Олександр")},                 # 4 етап КУ 501DO
    "26.05.2007": {"medals": _m("Ледєньов Вадим", "Мелашенко Владислав", "Барсуков Віталій")},            # 2 етап КУ 501DO
    "10.12.2006": {"medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Толкачов В'ячеслав")},                  # ЧУ 501DO 2006
    "09.12.2006": {"medals": _m("Кобзар Ігор/Єрашов Дмитро", "Ледєньов Вадим/Ромашко Віталій")},          # ЧУ 501DO Пари 2006
    "27.08.2006": {"medals": _m("Ромашко Віталій/Гурський Борис", "Мелашенко Владислав/Рошко Дмитро",
                                "Барсуков Віталій/Головатенко Олександр")},                                 # 1 етап КУ 501DO Пари
    "27.01.2008": {"medals": _m("Ледєньов Вадим", "Ромашко Віталій", "Соколов Роман")},                   # ЧУ 2007 501DO (жінок немає - clear_women_medals)
})
_BY_DATE_16_11 = ["15.04.2006", "28.05.2006", "25.08.2006", "04.11.2006", "26.05.2007", "10.12.2006", "09.12.2006", "27.08.2006", "27.01.2008"]
_BY_DATE_10_11 = ["17.10.2010", "16.10.2010", "05.09.2010", "04.09.2010", "31.05.2014", "21.05.2011", "29.01.2006",
                  "17.04.2005", "29.05.2005", "27.08.2005", "26.12.2005", "30.03.2007", "15.01.2005"]



def fill_medals_from_prizes_sheet(tournaments, men_year_data, women_year_data, name_index, canonical_names):
    """Заповнює t['medals']/t['medalsWomen'] з таблиці 'Призери етапів кубків
    ВФД' — критично для турнірів до 2022 року, коли Nakka ще не існувала.
    Зіставлення йде за РОКОМ + НОМЕРОМ ЕТАПУ (не за містом чи назвою — це
    показало себе ненадійним раніше через дрібні розбіжності написання).
    Фронтенд сам віддає перевагу nakkaMedals, якщо вони є, тож тут можна
    сміливо заповнювати medals для ВСІХ турнірів без ризику щось перебити."""

    def stage_key(t):
        name = t.get("name", "")
        if name.strip().upper().startswith("ЧУ") or "чемпіонат україни" in name.lower():
            return "ЧУ"
        m = re.search(r"(\d+)\s*етап", t.get("format", ""), re.IGNORECASE)
        return m.group(1) if m else None

    def podium_to_medals(podium, name_index, canonical_names):
        names = [resolve_name(n, name_index, canonical_names) if n else None for n in podium]
        if not names or not names[0]:
            return None
        return {
            "gold": names[0],
            "silver": names[1] if len(names) > 1 else None,
            "bronze": [n for n in names[2:] if n],
        }

    filled_men = filled_women = 0
    for t in tournaments:
        # Ручні перевизначення — завжди перебивають автоматичне зіставлення,
        # незалежно від того, чи вдалось визначити рік/етап. Перевіряємо їх
        # ПЕРШИМИ, щоб не втратити через "continue" нижче.
        override = manual_override_for(t)
        if override:
            t["medals"] = override.get("medals", t.get("medals"))
            t["medalsWomen"] = override.get("medalsWomen", t.get("medalsWomen"))

        try:
            year = int(t["date"].split(".")[-1])
        except (ValueError, IndexError):
            continue
        key = stage_key(t)
        if not key or t.get("isUDL"):
            # УДЛ немає в таблиці «Призери етапів кубків»: його «3 етап»
            # раніше хибно підтягував призерів 3-го етапу Кубка України.
            continue

        men_entry = men_year_data.get(year, {}).get(key)
        if men_entry and not t.get("medals"):
            medals = podium_to_medals(men_entry["podium"], name_index, canonical_names)
            if medals:
                t["medals"] = medals
                filled_men += 1

        women_entry = women_year_data.get(year, {}).get(key)
        if women_entry and not t.get("medalsWomen"):
            medals = podium_to_medals(women_entry["podium"], name_index, canonical_names)
            if medals:
                t["medalsWomen"] = medals
                filled_women += 1

    return filled_men, filled_women


def fill_protocol_medals(tournaments):
    """Для турнірів, де досі немає жодних призерів (ні з Nakka, ні з таблиці
    Google Sheets), пробує дістати їх з протоколу (Google Docs), якщо він
    прив'язаний як посилання на цей турнір."""
    filled = 0
    cache = {}
    for t in tournaments:
        if t.get("nakkaMedals") or t.get("isUDL"):
            continue  # вже є призери з Nakka (а УДЛ — лише з Nakka) — не чіпаємо

        protocol_url = None
        for key in ("tournament", "men", "menAvg", "women", "womenAvg"):
            link = t.get("links", {}).get(key)
            if link and link.get("type") == "protocol_doc":
                protocol_url = link["url"]
                break
        if not protocol_url:
            continue

        if protocol_url not in cache:
            cache[protocol_url] = fetch_protocol_podium(protocol_url)
            time.sleep(0.05)
        podium = cache[protocol_url]
        if not podium:
            continue

        t["medals"] = {
            "gold": podium[0] if len(podium) > 0 else None,
            "silver": podium[1] if len(podium) > 1 else None,
            "bronze": [n for n in podium[2:] if n],
        }
        filled += 1
    return filled


# ---------------------------------------------------------------------------
# YouTube — останні відео каналу федерації через публічну RSS-стрічку
# (не потребує API-ключа; сторінка каналу/videos блокує ботів, а цей
# фід — ні).
# ---------------------------------------------------------------------------
def fetch_latest_youtube_videos(count=4):
    import xml.etree.ElementTree as ET

    url = f"https://www.youtube.com/feeds/videos.xml?channel_id={YOUTUBE_CHANNEL_ID}"
    ns = {
        "atom": "http://www.w3.org/2005/Atom",
        "yt": "http://www.youtube.com/xml/schemas/2015",
        "media": "http://search.yahoo.com/mrss/",
    }
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (vfd-darts-sync)"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            xml_text = resp.read().decode("utf-8")
        root = ET.fromstring(xml_text)
        videos = []
        for entry in root.findall("atom:entry", ns)[:count]:
            video_id_el = entry.find("yt:videoId", ns)
            title_el = entry.find("atom:title", ns)
            published_el = entry.find("atom:published", ns)
            thumb_el = entry.find(".//media:thumbnail", ns)
            if video_id_el is None or title_el is None:
                continue
            video_id = video_id_el.text
            videos.append({
                "id": video_id,
                "title": title_el.text,
                "published": (published_el.text or "")[:10] if published_el is not None else "",
                "thumbnail": thumb_el.get("url") if thumb_el is not None
                             else f"https://i.ytimg.com/vi/{video_id}/mqdefault.jpg",
            })
        return videos
    except Exception as e:
        print(f"  YouTube RSS fetch failed: {e}")
        return []


# ---------------------------------------------------------------------------
# Telegram — новини від інформаційного партнера ВФД (Fullbull). Канал пише
# і про світовий дартс, тому фільтруємо: лишаємо тільки пости, де є явний
# український сигнал (слово "україн", ВФД/УДЛ/ЗУДЛ, наше місто-господар,
# або ім'я гравця з нашої ж бази).
# ---------------------------------------------------------------------------
UKRAINE_SIGNAL_WORDS = ["україн", "вфд", " удл", "зудл", "чемпіонат україни", "кубок україни"]


def is_ukraine_relevant(text, known_names, known_cities):
    t = text.lower()
    if any(w in t for w in UKRAINE_SIGNAL_WORDS):
        return True
    if any(city.lower() in t for city in known_cities):
        return True
    if any(name.lower() in t for name in known_names if len(name) > 3):
        return True
    return False


def strip_html_tags(fragment):
    text = re.sub(r"<br\s*/?>", "\n", fragment)
    text = re.sub(r"<[^>]+>", "", text)
    text = _html_module.unescape(text).strip()
    # Голі посилання не несуть змісту на карточці (Nakka/YouTube лінки в
    # тексті поста) — прибираємо їх, лишаючи чистий текст новини.
    text = re.sub(r"https?://\S+", "", text)
    # Прибираємо порожні рядки, що лишились після видалення посилань
    text = re.sub(r"\n\s*\n+", "\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def fetch_telegram_news(channel, known_names, known_cities, limit=6):
    url = f"https://t.me/s/{channel}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (vfd-darts-sync)"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            page = resp.read().decode("utf-8", errors="ignore")
    except Exception as e:
        print(f"  Telegram fetch failed: {e}")
        return []

    blocks = re.split(r'(?=<div class="tgme_widget_message_wrap)', page)
    posts = []
    for block in blocks:
        text_m = re.search(r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', block, re.DOTALL)
        date_m = re.search(r'<time[^>]*datetime="([^"]+)"', block)
        link_m = re.search(r'href="(https://t\.me/[a-zA-Z0-9_]+/\d+)"', block)
        photo_m = re.search(r"tgme_widget_message_photo_wrap[^\"']*[\"'][^>]*background-image:url\('([^']+)'\)", block)
        if not text_m or not date_m:
            continue
        text = strip_html_tags(text_m.group(1))
        if not text:
            continue
        posts.append({
            "text": text[:500],
            "date": date_m.group(1)[:10],
            "url": link_m.group(1) if link_m else f"https://t.me/{channel}",
            "photo": photo_m.group(1) if photo_m else None,
        })

    posts.reverse()  # t.me/s/ віддає від найстарішого до найновішого
    filtered = [p for p in posts if is_ukraine_relevant(p["text"], known_names, known_cities)]
    return filtered[:limit]


# ---------------------------------------------------------------------------
# Поточний рейтинг (живий, змінюється протягом сезону). На відміну від 15
# архівних сезонів "Кубка України", тут нам потрібна ІСТОРІЯ — як позиція
# кожного гравця змінювалась із часом. Документ сам показує лише різницю
# з попередньої версії (+2/-1/=), тому щоб намалювати графік, ми самі
# накопичуємо щоденні знімки в окремий файл, який зберігається в репозиторії
# між запусками (на відміну від data.json, який завжди перезаписується
# повністю, rating_history.json НАРОЩУЄТЬСЯ з кожним запуском).
# ---------------------------------------------------------------------------
def fetch_current_rating(url, name_index, canonical_names):
    rows = fetch_csv(url)
    parsed = parse_ratings_sheet(rows)
    if not parsed:
        return None
    for row in parsed["rows"]:
        row["name"] = resolve_name(row["name"], name_index, canonical_names)
    return parsed


def load_rating_history(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {"men": {}, "women": {}}


def append_rating_snapshot(history, gender, snapshot_rows):
    """Додає сьогоднішній знімок рейтингу. Якщо синхронізація вже
    запускалась сьогодні (напр. вручну кілька разів), сьогоднішній запис
    просто перезаписується — не множимо однакові дні."""
    today = datetime.now(timezone.utc).date().isoformat()
    history.setdefault(gender, {})[today] = [
        {"name": r["name"], "rank": r["rank"], "total": r["total"]}
        for r in snapshot_rows
        if r.get("total") is not None
    ]


# ---------- БЕЗПЕКА: санітизація та перевірка даних перед записом ----------
_BAD_CHARS = re.compile(r'[<>\\\x00-\x08\x0b\x0c\x0e-\x1f]')
_BAD_SCHEME = re.compile(r'^\s*(javascript|data|vbscript):', re.I)
MAX_STR_LEN = 2000


def sanitize_deep(x):
    """Прибирає з усіх рядків розмітку/керівні символи, небезпечні URL-схеми, обрізає довжину."""
    if isinstance(x, str):
        if _BAD_SCHEME.match(x):
            return ""
        return _BAD_CHARS.sub("", x)[:MAX_STR_LEN]
    if isinstance(x, list):
        return [sanitize_deep(i) for i in x]
    if isinstance(x, dict):
        return {sanitize_deep(k): sanitize_deep(v) for k, v in x.items()
                if k not in ("__proto__", "constructor", "prototype")}
    return x


# ---------- Розбиття даних на файли ----------
# data.json            — «ядро» (малий, вантажиться першим)
# data/nakka_matches.json, data/nakka_h2h.json — важкі набори, сайт підвантажує у фоні.
# Кожен запис — окремий рядок, тому зміни в git компактні й читабельні.
SHARD_DIR = "data"
HEAVY_SHARDS = {
    "nakkaMatchStats": "nakka_matches.json",
    "nakkaH2HStats": "nakka_h2h.json",
}


def write_list_one_per_line(path, rows):
    with open(path, "w", encoding="utf-8") as f:
        f.write("[\n")
        f.write(",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows))
        f.write("\n]\n")


def write_split_output(data, core_path):
    import os
    base = os.path.dirname(core_path) or "."
    shard_dir = os.path.join(base, SHARD_DIR)
    os.makedirs(shard_dir, exist_ok=True)
    core = dict(data)
    parts = {}
    for key, fname in HEAVY_SHARDS.items():
        rows = core.pop(key, []) or []
        write_list_one_per_line(os.path.join(shard_dir, fname), rows)
        parts[key] = {"file": f"{SHARD_DIR}/{fname}", "count": len(rows)}
    core["meta"] = dict(core.get("meta", {}), parts=parts)
    with open(core_path, "w", encoding="utf-8") as f:
        json.dump(core, f, ensure_ascii=False, indent=1)
    print(f"Wrote {core_path} + {len(parts)} файлів у {shard_dir}/")


def sanity_check_or_abort(new_data, old_path):
    """Не даємо перезаписати data.json, якщо нові дані різко «просіли»
    (збій джерела, порожня/зіпсована таблиця, зловмисне очищення)."""
    import sys
    if not os.path.exists(old_path):
        return
    try:
        with open(old_path, encoding="utf-8") as f:
            old = json.load(f)
    except Exception:
        return
    # Важкі набори тепер лежать в окремих файлах data/*.json
    for key, fname in HEAVY_SHARDS.items():
        if key not in old:
            try:
                with open(os.path.join(os.path.dirname(old_path) or ".", SHARD_DIR, fname),
                          encoding="utf-8") as f:
                    old[key] = json.load(f)
            except Exception:
                pass
    problems = []
    for key, min_ratio in (("tournaments", 0.9), ("curatedPlayerNames", 0.9),
                           ("leaderboard", 0.8), ("championsRecords", 0.8),
                           ("nakkaPlayerStats", 0.9), ("nakkaMatchStats", 0.9),
                           ("nakkaH2HStats", 0.9)):
        o, n = len(old.get(key) or []), len(new_data.get(key) or [])
        if o >= 10 and n < o * min_ratio:
            problems.append(f"{key}: було {o}, стало {n}")
    if problems:
        print("!!! ПЕРЕВІРКА НЕ ПРОЙДЕНА — data.json НЕ перезаписано:")
        for p in problems:
            print("   -", p)
        print("    Якщо зменшення навмисне — запустіть з SYNC_FORCE=1.")
        if os.environ.get("SYNC_FORCE") != "1":
            sys.exit(1)


_CANON_BY_KEY = None


def canon_player_name(n):
    """Аліас -> написання з бази; інакше, якщо ім'я відрізняється від бази лише
    є/і/и/й чи подвоєнням літер — береться написання з бази."""
    global _CANON_BY_KEY
    if _CANON_BY_KEY is None:
        _CANON_BY_KEY = {}
        for c in CURATED_PLAYER_NAMES:
            _CANON_BY_KEY.setdefault(_name_key(c), c)
    if n in MANUAL_NAME_ALIASES:
        return MANUAL_NAME_ALIASES[n]
    if n in _CURATED_SET_CACHE():
        return n
    if len(n.split()) == 2 and not re.search(r"[/(),]", n):
        return _CANON_BY_KEY.get(_name_key(n)) or person_from_base(n) or n
    return n


_CURATED_CACHE = None


def _CURATED_SET_CACHE():
    global _CURATED_CACHE
    if _CURATED_CACHE is None:
        _CURATED_CACHE = set(CURATED_PLAYER_NAMES)
    return _CURATED_CACHE


_ALIAS_NAME_KEYS = {"name", "name1", "name2", "opponent", "gold", "silver"}
_ALIAS_LIST_KEYS = {"bronze", "names"}


def apply_final_alias_pass(obj):
    """Страховка: усі точні збіги з MANUAL_NAME_ALIASES у полях імен заміняються
    на канонічне ім'я (Рудковський Василь -> Дідов Василь тощо) у ВСІХ
    розділах даних — незалежно від того, яким шляхом ім'я потрапило."""
    if isinstance(obj, dict):
        for k, v in list(obj.items()):
            if k in _ALIAS_NAME_KEYS and isinstance(v, str):
                obj[k] = canon_player_name(v)
            elif k in _ALIAS_LIST_KEYS and isinstance(v, list):
                obj[k] = [canon_player_name(x) if isinstance(x, str) else x for x in v]
            else:
                apply_final_alias_pass(v)
    elif isinstance(obj, list):
        for x in obj:
            apply_final_alias_pass(x)


def finalize_aliases():
    """Узгоджує MANUAL_NAME_ALIASES з перевіреною базою CURATED_PLAYER_NAMES:
    ланцюжки згортаються, а цілі, яких немає в базі, замінюються на
    написання з бази (Чік -> Чик тощо); аліаси, що «перекладають» ім'я з
    бази на не-базове, прибираються (ніяких нових гравців через аліаси)."""
    curated = set(CURATED_PLAYER_NAMES)
    by_key = {}
    for c in CURATED_PLAYER_NAMES:
        by_key.setdefault(_name_key(c), c)
    for k, v in list(MANUAL_NAME_ALIASES.items()):
        t, seen = v, {k}
        while t in MANUAL_NAME_ALIASES and MANUAL_NAME_ALIASES[t] != t and t not in seen:
            seen.add(t)
            t = MANUAL_NAME_ALIASES[t]
        if t not in curated:
            t = by_key.get(_name_key(t), t)
        if k in curated and t not in curated:
            del MANUAL_NAME_ALIASES[k]
        elif t == k:
            del MANUAL_NAME_ALIASES[k]
        else:
            MANUAL_NAME_ALIASES[k] = t


# Стать гравців (перевірений список, 23.11.2026): має пріоритет над визначенням зі статистики
PLAYER_GENDER_WOMEN = set([
    "Єрчик Маргарита",
    "Іващенко Ірина",
    "Ігнатюк Наталія",
    "Ільясова Альбіна",
    "Іргізова Нелля",
    "Іфтоде Мірела",
    "Ананенко Альона",
    "Анісімова Світлана",
    "Бершак Єлизавета",
    "Богданова Діна",
    "Бойчук Людмила",
    "Борисова Марина",
    "Бородуліна Ганна",
    "Боєва А.",
    "Бреус Неля",
    "Бублик Лідія",
    "Будик Зоя",
    "Букетова Ірина",
    "Буряк Валентина",
    "Білаш Вікторія",
    "Білецька Олена",
    "Білодід Христина",
    "Білоус Жанна",
    "Вісковатова Ганна",
    "Габєліч Ясміна",
    "Гавриш Ольга",
    "Гайдукова Наталія",
    "Гайсан Ангеліна",
    "Гайсан Марʼяна",
    "Ганечко Арина",
    "Ганечко Марина",
    "Гарапко Інна",
    "Герасименко Юлія",
    "Глаголева Тетяна",
    "Гладка Ірина",
    "Гой Оксана",
    "Гончаренко Інна",
    "Гончаренко Мар'яна",
    "Гончарова Марина",
    "Гордієнко Христина",
    "Горяйнова Марія",
    "Грушовець Ольга",
    "Губіна Наталія",
    "Гудзь Ліна",
    "Дзебань Дмитро",
    "Дзюбій Юлія",
    "Діденко Оксана",
    "Журавель Алла",
    "Зайцева Інна",
    "Захарова Зоя",
    "Зволякевич Олена",
    "Звягіна Анастасія",
    "Зелюкіна Світлана",
    "Зелінська Катерина",
    "Зольдіна Євгенія",
    "Зотова Анна",
    "Кабанова Світлана",
    "Калаур Інна",
    "Камелькова Валерія",
    "Камелькова Людмила",
    "Капран Анастасія",
    "Карнаух Валентина",
    "Касапчук Анастасія",
    "Качура Катерина",
    "Квиклене Рената",
    "Кива Ірина",
    "Клочек Ксенія",
    "Клочко Марина",
    "Князь Каріна",
    "Коваль Анастасія",
    "Ковальська Тетяна",
    "Ковальчук Вікторія",
    "Коломієць Ганна",
    "Коломієць Олена",
    "Колпакова",
    "Корольова Еліна",
    "Корчак Вікторія",
    "Косигіна Ольга",
    "Костів Валерія",
    "Костів Оксана",
    "Кузнєцова Вікторія",
    "Куранова Христина",
    "Кучеренко Наталя",
    "Лавринчук Катерина",
    "Лановенко Ксенія",
    "Ларіна Тетяна",
    "Ледєньова Наталія",
    "Леонова Єлізавета",
    "Лопухова Ганна",
    "Лосєва Марія",
    "Луговська Людмила",
    "Лузан Юлія",
    "Лукова Вікторія",
    "Лясота Наталія",
    "Лях Світлана",
    "Ліра Світлана",
    "Марет Лійрі",
    "Марфола Оксана",
    "Маслянок Вікторія",
    "Мегера Олександра",
    "Медвєдська Людмила",
    "Мельник Вікторія",
    "Мельниченко Оксана",
    "Мельтєва Ірина",
    "Миколюк Яна",
    "Митчик Тетяна",
    "Молдован Вероніка",
    "Молдован Емілія",
    "Молнар Неллі",
    "Моісеєнко Віталіна",
    "Надводнюк Ганна",
    "Назаренко Ольга",
    "Некрістова Наталія",
    "Нестеренко Олена",
    "Ниценко Ольга",
    "Новікова Зоя",
    "Нужнова Тетяна",
    "Ніщик Юліана",
    "Олійник Надія",
    "Оніщенко Тетяна",
    "Осадча Юлія",
    "Павлюк Анастасія",
    "Павлюченко Марина",
    "Пайзак Синтія",
    "Паламар Оксана",
    "Палахіна Альона",
    "Панасюк Лілія",
    "Пасинкова Оксана",
    "Перетятько Тетяна",
    "Пермякова Ольга",
    "Петрик Наталія",
    "Пивошенко Олена",
    "Поденко Олена",
    "Поздняк Вікторія",
    "Полтавець Світлана",
    "Попова Наталія",
    "Потан Лілія",
    "Почкай Маріанна",
    "Пугіна Єлизавета",
    "Пунцуле Аніта",
    "Пістружак Дарія",
    "Пішта Людмила",
    "Радіонова Дарʼя",
    "Редзюк Тетяна",
    "Ровенчук Влада",
    "Руденко Анна",
    "Саїнчук Тетяна",
    "Свирид Марія",
    "Селіхова Тетяна",
    "Сидельникова Ганна",
    "Скакун Ірина",
    "Скуртова Анастасія",
    "Смірнова Світлана",
    "Соколова Вікторія",
    "Соловйова Наталія",
    "Соловьова Юлія",
    "Солтис Ганна",
    "Софлюк Юлія",
    "Спекторенко Катерина",
    "Степанець Віталіна",
    "Степанець Ольга",
    "Стецюра Олена",
    "Стомаченко Ксенія",
    "Стребиж Тетяна",
    "Стрільченя Христина",
    "Суслова Євгенія",
    "Тараненко Лілія",
    "Терещенко Любов",
    "Тимонова Діана",
    "Тихобаєва Вікторія",
    "Ткачук Вікторія",
    "Томків Ірина",
    "Тужикова Світлана",
    "Устименко Вікторія",
    "Федоришина Алла",
    "Федотова Ірина",
    "Ферар Крістіна",
    "Харченко Тетяна",
    "Чабанова Анна",
    "Черватюк Ірина",
    "Червинська Ніна",
    "Черевко Світлана",
    "Чорноброва Олександра",
    "Чумак Ганна",
    "Чік Ольга",
    "Шауер Жасмін",
    "Шевчик Анастасія",
    "Шемет Наталія",
    "Шклярук Наталія",
    "Шклярук Юлія",
    "Шпитко Вікторія",
    "Штанько Катерина",
    "Штувбейна Альона",
    "Шумілова Ірина",
    "Шуплєцова Зоя",
    "Шушкова Олександра",
    "Юкнаїт Альгіна",
    "Юр'єва М.",
    "Якименко Катерина",
    "Яскевич Олена",
    "Яценко Ольга",
    "Яцюра Тетяна",
])
PLAYER_GENDER_MEN = set([
    "Євмєнєнков Максим",
    "Євтодюк Павло",
    "Ємельянов Олександр",
    "Єрашев",
    "Єрашов Віталій",
    "Єрашов Дмитро",
    "Єремєєв Дмитро",
    "Єрмаков Максим",
    "Єрмаков Сергій",
    "Єрол Умут",
    "Єрєменко Василій",
    "Єськов Олег",
    "Іванов Олександр",
    "Іванов Сергій",
    "Іванщишин Орест",
    "Івасюк Віталій",
    "Івлєв Олександр",
    "Ігнатов Сергій",
    "Ізосімов Анатолій",
    "Ішутін Ігор",
    "Іщенко Сергій",
    "Абчугський Олександр",
    "Аванесов Артур",
    "Авдєєнко Андрій",
    "Аверін Сергій",
    "Агневщиков Анатолій",
    "Агневщиков Олег",
    "Агневщиков Юрій",
    "Адамко Тарас",
    "Акользін Дмитро",
    "Алексеєнко Олександр",
    "Алхімов Андрій",
    "Ананенко Сергій",
    "Андоськін Олександр",
    "Андрощук Олександр",
    "Андрушек Олександр",
    "Андрєєв Антон",
    "Антіпов Іван",
    "Антіпов Денис",
    "Анікейців Дмитро",
    "Анісімов Іван",
    "Анісімов В'ячеслав",
    "Анісімов Денис",
    "Аніщик Денис",
    "Арійчук Олександр",
    "Арійчук Святослав",
    "Аспербаккен Кай",
    "Афонін Генадій",
    "Ахтирский Євген",
    "Ашколуненко Михайло",
    "Бабанін Дмитро",
    "Багрянцев Іван",
    "Бадира Олександр",
    "Байдоха Анатолій",
    "Бакуменко Володимир",
    "Балаж Людвик",
    "Баранов Євген",
    "Баранов Олександр",
    "Баркассі Сергій",
    "Барсуков Віталій",
    "Баширов Ярослав",
    "Баштаннік Дмитро",
    "Бейреш Ласло",
    "Белянін Андрій",
    "Беляєв Сергій",
    "Бендрик Олег",
    "Березін Руслан",
    "Береш Карол",
    "Берки Олександр",
    "Берніков Олексій",
    "Берцик Артур",
    "Биков Микола",
    "Бистров Володимир",
    "Блащак Роман",
    "Богдан Віталій",
    "Бондаренко Валерій",
    "Бондаренко Владислав",
    "Бондаренко Володимир",
    "Бондарєв Євген",
    "Борисенко Сергій",
    "Боровик Валерій",
    "Боровик Олександр",
    "Бородулін Дмитро",
    "Боцюн Костянтин",
    "Бояркін Олег",
    "Боярчук Ірина",
    "Боєв Віктор",
    "Братченко Вадим",
    "Брежнєв Дмитро",
    "Брежнєв Олександр",
    "Брежнєв Сергій",
    "Бублик В'ячеслав",
    "Бугаєнко Олександр",
    "Будик Борис",
    "Бульбах Вадим",
    "Буравльов Костянтин",
    "Бургелов Олег",
    "Бустебакке Роар",
    "Бутов Олександр",
    "Бутрій Володимир",
    "Буханцов Тарас",
    "Бушуй Олексій",
    "Бушуй Сергій",
    "Бєлов Артем",
    "Бєліков Володимир",
    "Білевич Олександр",
    "Білоус Іван",
    "Білоус Данило",
    "Бінат Ігор",
    "Валуце Олексій",
    "Вальченко Максим",
    "Валяєв Роман",
    "Ванда Євген",
    "Варварук Євген",
    "Варивода Володимир",
    "Варивода Сергій",
    "Василевський Володимир",
    "Васильков Владислав",
    "Васюра Андрій",
    "Ватащук Мирослав",
    "Ватт Денніс",
    "Вахнюк Дмитро",
    "Вацлавскі Лукаш",
    "Ващенко Євген",
    "Ващук Павло",
    "Ведмідь Андрій",
    "Веремєєв Богдан",
    "Верхоляк Богдан",
    "Верхоляк Любомир",
    "Верхоляк Роман",
    "Виговський Антон",
    "Витковський Анатолій",
    "Вишневецький Олег",
    "Вишневський Олег",
    "Владика Юрій",
    "Власенко Віталій",
    "Власов Василь",
    "Войтановський",
    "Войтошевський Павло",
    "Войтюк Сергій",
    "Волков Владислав",
    "Воловод Ростислав",
    "Волчук Руслан",
    "Вонхольський Олександр",
    "Воронюк Михайло",
    "Воронін Олександр",
    "Вільданов Ігор",
    "Вінничук Микола",
    "Вінцюк Тарас",
    "Віраг Василь",
    "Гавриленко Владислав",
    "Гавриленко Роман",
    "Гакман Степан",
    "Галицин Георгій",
    "Галичанський Артур",
    "Галичанський Тімур",
    "Галуба Ярек",
    "Гарасимчук Игор",
    "Гейчик Віктор",
    "Генерал Андрій",
    "Герман Олег",
    "Герц Євген",
    "Гетманцев Олександр",
    "Глущенко Віталій",
    "Гниденко Валентин",
    "Гнилосир Сергій",
    "Гойколов Олександр",
    "Головатенко Олександр",
    "Головень Юрій",
    "Гончаренко Олександр",
    "Гончаров Едуард",
    "Горняк Іштван",
    "Городецький Ілля",
    "Гочар Є.",
    "Гоян Дмитро",
    "Градовий Сергій",
    "Грешкулич Золтан",
    "Гриб Олександр",
    "Григоренко Андрій",
    "Григоренко Віктор",
    "Григоренко Денис",
    "Григоренко Костянтин",
    "Гринько Віталій",
    "Гринів Олександр",
    "Гринів Юрій",
    "Грицай Іван",
    "Грицюк Роман",
    "Гросов Олексій",
    "Грєков Юрій",
    "Губа Дмитро",
    "Гулякевич Олексей",
    "Гурський Борис",
    "Гутнік Анатолій",
    "Гученко Іван",
    "Данашевський Сергій",
    "Данилюк Олександр",
    "Данченко Микола",
    "Дегтярьов Михайло",
    "Денисьєв Ілля",
    "Денисьєв Олександр",
    "Денов Микола",
    "Деркач Дмитро",
    "Десинський Максим",
    "Дещенко Юрій",
    "Дихтяр Вадим",
    "Дмитров Дмитро",
    "Добровольський Жолудь",
    "Доган Ісмаіл",
    "Долганенко Денис",
    "Доманін Євген",
    "Дорошенко Ігор",
    "Дремов Платон",
    "Дроздов Євген",
    "Дрєєв Олександр",
    "Дідов Василь",
    "Ділевський Олег",
    "Еріксон Хенінг",
    "Жадан Олександр",
    "Живолович Владислав",
    "Жигура Віталій",
    "Жук Валерій",
    "Жуковський Микола",
    "Заборний Андрій",
    "Завадський",
    "Заволокін Дмитро",
    "Закіров Марат",
    "Залевський Володимир",
    "Зарайський Володимир",
    "Зварич Віктор",
    "Звягін Юрій",
    "Звєздін Євген",
    "Зеленько Віталій",
    "Зеркаль Сергій",
    "Зиков Андрій",
    "Зольдін Фелікс",
    "Зотов Іван",
    "Зубаль Василь",
    "Зубков Юрій",
    "Зуєв Олег",
    "Зуєв Олександр",
    "Зязюля Андрій",
    "Кабатій Олександр",
    "Казинський Олег",
    "Каліберда Володимир",
    "Калінін Роман",
    "Калініченко Едуард",
    "Калініченко Сергій",
    "Камельков Євген",
    "Каменицки Тибор",
    "Кандяк Павло",
    "Каньшин Олександр",
    "Капран Олександр",
    "Кара Євген",
    "Карабан Юрій",
    "Караман Михайло",
    "Карбазін Олексій",
    "Карлов",
    "Карпевич Олександр",
    "Карпенко Юрій",
    "Касьянов Вадим",
    "Касьянов Володимир",
    "Катишев Олександр",
    "Квартник Олександр",
    "Квасков Павло",
    "Кеда Вадим",
    "Кенес Василій",
    "Кива Дмитро",
    "Кисельов Дмитро",
    "Клочков Володимир",
    "Клюйков Роман",
    "Князєв Віктор",
    "Кобзар Ігор",
    "Коваленко Віктор",
    "Коваль Олександр",
    "Ковальов Андрій",
    "Ковальов Дмитро",
    "Ковач Золтан",
    "Козирєв Олександр",
    "Козловський Богдан",
    "Козлюк Дмитро",
    "Колесніков Юрій",
    "Колодяжний Костянтин",
    "Коломієць Андрій",
    "Колпаков В'ячеслав",
    "Кондарюк Микола",
    "Кондратюк Сергій",
    "Кондратюк Юлія",
    "Коновалов Олег",
    "Конопченко Віктор",
    "Конопченко Данило",
    "Конохов Сергій",
    "Корб'як Ігор",
    "Кордівський Арсен",
    "Король Василь",
    "Коропкін Євген",
    "Коростельов Дмитро",
    "Корпусов Андрій",
    "Корчак Сергій",
    "Косолапов Олег",
    "Костильов Євгеній",
    "Костюшев Дмитро",
    "Котенко Олег",
    "Котляр Юрій",
    "Котнюк Богдан",
    "Котузяк Олег",
    "Котулек Еркут",
    "Кочмар Роман",
    "Кравцов Іван",
    "Крамський Кирило",
    "Крамський Сергій",
    "Краплін Игор",
    "Кременецький Іван",
    "Крестніков Юрій",
    "Криницький Юрій",
    "Крукунда Петро",
    "Крутій Володимир",
    "Круцей Мирослав",
    "Крістіан",
    "Кубчинський Микола",
    "Кудрявцев Євген",
    "Кудрявцев Руслан",
    "Кудінов Павло",
    "Кузнєцов Павло",
    "Кузовкін Сергій",
    "Кузьменко Роман",
    "Кулаков Володимир",
    "Кульбаченко Олег",
    "Кулік Віталій",
    "Кулінчик Дмитро",
    "Кумовицький Павло",
    "Кунченко Євген",
    "Кураш Богдан",
    "Кургузов Олег",
    "Курочка Євген",
    "Куріцин В.",
    "Куча Валерій",
    "Куча Леонід",
    "Кучмій Андрій",
    "Кідиба Антон",
    "Кільчицький Олександр",
    "Кіфор Ярослав",
    "Кіцанюк Сергій",
    "Кіш Аніко",
    "Лабик Ілля",
    "Лавренюк Сергій",
    "Лагутін Андрій",
    "Ланда Володимир",
    "Ландин Ілля",
    "Ледєньов Вадим",
    "Лемещук Олександр",
    "Лепень Олександр",
    "Лец Дмитро",
    "Лещенко Юрій",
    "Лимонов Олег",
    "Липчевский Артур",
    "Лисаков Олексій",
    "Лобода Валерій",
    "Логвенок Дмитро",
    "Логоша Євген",
    "Лопиш Норбер",
    "Лубенніков Сергій",
    "Лужанков Дмитро",
    "Лук'янов Євген",
    "Луков Олександр",
    "Львов Роман",
    "Льохарт Олег",
    "Льянов Олег",
    "Любих Сергій",
    "Ляхович Лев",
    "Лізенер Леон",
    "Ліщук Юрій",
    "Мажан Костянтин",
    "Макагон Сергій",
    "Макарець Денис",
    "Макаєв Віктор",
    "Маклауд",
    "Маламуж Олег",
    "Малашевський Євген",
    "Малюхович Євген",
    "Мамика Олександр",
    "Марабуоглу Мурат",
    "Марига Руслан",
    "Марков Сергій",
    "Мартов Володимир",
    "Марченко Денис",
    "Масловський Михайло",
    "Масляник Андрій",
    "Маслій Євген",
    "Матвиєнков Дмитро",
    "Матвіїшин Михайло",
    "Матейчук Юрій",
    "Матус Олег",
    "Матюшенко Володимир",
    "Матійцов Ростислав",
    "Махневич Валерій",
    "Машков Дмитро",
    "Медведєв Єгор",
    "Медведєв Максим",
    "Медведєв Олександр",
    "Медик Руслан",
    "Мелах Костянтин",
    "Мелашенко Владислав",
    "Мигалюк Родіон",
    "Микитин Ярослав",
    "Мильо Тарас",
    "Миндра Євген",
    "Митричко Томаш",
    "Михалін Микола",
    "Мовчан Микола",
    "Могилевський Руслан",
    "Можила Євген",
    "Мойсеєнков Дмитро",
    "Мойсюк Віталій",
    "Мокан Денис",
    "Мокан Микола",
    "Молдован Сергій",
    "Молодецкий Ростислав",
    "Молодой",
    "Молчанов Михайло",
    "Момот Сергій",
    "Мороз Ігор",
    "Мороз Артем",
    "Мороз Владислав",
    "Мороз Сергій",
    "Морозов Андрій",
    "Морозов Сергій",
    "Мороко Максим",
    "Мотуз Єгор",
    "Мотуз Едуард",
    "Мустафаєв Ільмій",
    "Мутило Максим",
    "Мєрний Євген",
    "Мінченок Юрій",
    "Мірошников Олександр",
    "Мірошников Олексій",
    "Набільський Сергій",
    "Навойчик Віталій",
    "Навроцький Дмитро",
    "Назаренко Владислав",
    "Назаренко Олександр",
    "Назаренко Олексій",
    "Наконечников Віктор",
    "Науменко Віталій",
    "Невінчаний Едуард",
    "Некрістов Станіслав",
    "Неплицький",
    "Нечипуренко Артем",
    "Новак Андрій",
    "Новак Едуард",
    "Новосад Богдан",
    "Ноздрачов Віктор",
    "Носовський Дмитро",
    "Носівець Сергій",
    "Нємцов Віталій",
    "Ніколаєнко Євген",
    "Ніколенко Ігор",
    "Нікітіч Сергій",
    "Ніщик Володимир",
    "Обиденкін Сергій",
    "Овелько Антон",
    "Овсянніков Станіслав",
    "Овсієнко Євген",
    "Овчаренко Антон",
    "Овчаренко Сергій",
    "Огурцов Дмитро",
    "Озджан Мустафа",
    "Окуліцький Євген",
    "Олег Волощук",
    "Олексенко Олександр",
    "Олефіренко Олександр",
    "Омельченко Владислав",
    "Омельченко Володимир",
    "Омелянченко Олександр",
    "Омесь Ілля",
    "Онуфраш Іван",
    "Онуфрійчук",
    "Опоченко Олег",
    "Орєшкін Олександр",
    "Осипов Сергій",
    "Осипчук Василь",
    "Острадчук Вадим",
    "Остромецький Влад",
    "Оттерлей Ендре",
    "Павзюк Олег",
    "Павленко Сергій",
    "Павлов Олександр",
    "Пайзак Томаш",
    "Пальонний Ігор",
    "Панасюк Сергій",
    "Панченко Олексій",
    "Панчук Сергій",
    "Пархомей Андрій",
    "Паскару Габріель",
    "Пастух Сергій",
    "Пасічніченко Артем",
    "Пекарук Ілля",
    "Пекарук Олексій",
    "Пенчук Василь",
    "Перес Володимир",
    "Петрик Олександр",
    "Петрович",
    "Петухов Валерій",
    "Пивошенко Максим",
    "Пирсіков Олександр",
    "Писаревський Віталій",
    "Плакса Андрій",
    "Плакса Володимир",
    "Пламада Денис",
    "Платіцин Руслан",
    "Плеша Володимир",
    "Плуталов Андрій",
    "Плясуля Станіслав",
    "Подкопаєв Андрій",
    "Подольський Святослав",
    "Подольчук Антон",
    "Покатилов Василь",
    "Покладок Олег",
    "Полторацький Олександр",
    "Полторацький Сергій",
    "Полунін Максим",
    "Поляков",
    "Поляков-Лагода Артур",
    "Пометун Руслан",
    "Пономаренко Денис",
    "Понтус Андрій",
    "Попков Андрій",
    "Поплавський Ян",
    "Попов Юрій",
    "Попович Андрій",
    "Попович Карл",
    "Попович Ростислав",
    "Почапський Василь",
    "Почепко Сергій",
    "Почкай Андрій",
    "Прибінський Олександр",
    "Приходько Євген",
    "Приходько Сергій",
    "Пєлєнов Сергій",
    "Пішта Іван",
    "Радіонов Олександр",
    "Разінков Олександр",
    "Раймонд",
    "Рашоянц Ігор",
    "Реблян Андрій",
    "Редзюк Евгений",
    "Ремез Олексій",
    "Решат Нурі Аслан",
    "Рижиков Сергій",
    "Рихлюк Олександр",
    "Ровенчук Володимир",
    "Рогаля Марк",
    "Рогов Віталій",
    "Роговий Ігор",
    "Роземберський Іосіф",
    "Розловський Андрій",
    "Романенко Кирило",
    "Романов Олександр",
    "Ромашко Віталій",
    "Рошко Дмитро",
    "Рукавишников Микола",
    "Русанов Андрій",
    "Рутенберг Дмитро",
    "Сабунджуоглу Алі Енвер",
    "Савенков Антон",
    "Савчук Володимир",
    "Сагайдачный Роман",
    "Садохін Олег",
    "Сальніков Павло",
    "Самодій Петро",
    "Сапронов Петро",
    "Сарапін Олександр",
    "Сарія Олександр",
    "Сас Олег",
    "Сафаров Олександр",
    "Сахаров Сергій",
    "Свіда Олексій",
    "Свіда Юрій",
    "Севостьянов Юрій",
    "Секелі Пал",
    "Селєзньов Олександр",
    "Семейко Віталій",
    "Сень Микола",
    "Сергеєв Андрій",
    "Сергєєв Кирило",
    "Сергєєв Олексій",
    "Сидоренко Дмитро",
    "Сидоренко Олександр",
    "Силюк Володимир",
    "Сиром'ятников Олександр",
    "Сиром'ятников Сергій",
    "Сирохман В'ячеслав",
    "Сичов Ігор",
    "Скакун Микола",
    "Скалеух Д.",
    "Скарбовийчук Володимир",
    "Скарлат Дмитро",
    "Скарлат Олександр",
    "Скиданчук Віктор",
    "Скребцов Микола",
    "Скрипай Дмитро",
    "Скуртов Дмитро",
    "Скіро Роман",
    "Славенко Станіслав",
    "Смик Володимир",
    "Смищенко Артем",
    "Снурніков Артем",
    "Соколов Володимир",
    "Соколов Роман",
    "Солтис Андрій",
    "Солтис Микита",
    "Сорокотяга Олег",
    "Старіков Володимир",
    "Стахів Артем",
    "Сташевський Валентин",
    "Стебелько Ігор",
    "Стейер Себастьян",
    "Степаненко Віталій",
    "Степанов Ігор",
    "Стецишин Віталій",
    "Стецюк Володимир",
    "Стогній Дмитро",
    "Сторожук Дмитро",
    "Стохін",
    "Субаши Алпер",
    "Сулім Роман",
    "Сурков І.",
    "Сіташ Габор",
    "Тарасенко Андрій",
    "Тарасенко Денис",
    "Тарасюк Юрій",
    "Твердохліб Дмитро",
    "Теличко Антон",
    "Телятник Максим",
    "Терновий Олександр",
    "Тесленко Кирило",
    "Тестешников Віктор",
    "Тидир Василь",
    "Тимченко Михайло",
    "Титков Олег",
    "Тиханов Юрій",
    "Тихоненко Віктор",
    "Тихонченко Віталій",
    "Ткаченко Р.",
    "Ткаченко Сергій",
    "Ткачук Сергій",
    "Товт Золтан",
    "Токаж Даніель",
    "Толкачов В'ячеслав",
    "Томчук Олег",
    "Топко Андрій",
    "Топко Олександр",
    "Топчу Владислав",
    "Топчук Анатолій",
    "Торський Євген",
    "Торський Тарас",
    "Точка Петро",
    "Трофімов Дмитро",
    "Троценко Артем",
    "Трубецькой Петро",
    "Туренок Микола",
    "Турко Станіслав",
    "Тямолов Роман",
    "Тямолов Ростислав",
    "Тіщенко Богдан",
    "Углєв Олександр",
    "Удовиченко Едуард",
    "Улезко Анатолій",
    "Усетс Терьєр",
    "Усик Артем",
    "Усик Сергій",
    "Утембаєв Андрій",
    "Утінков Юрій",
    "Фатех Дін",
    "Федуна Ігор",
    "Федуна Віктор",
    "Федів Олександр",
    "Ферар Максим",
    "Фесенко Олександр",
    "Фехтел Анатолій",
    "Фирсиков Виктор",
    "Фоміч Сергій",
    "Форманюк Андрій",
    "Франчук Андрій",
    "Філіпець Дмитро",
    "Фісяк Павло",
    "Халеєв Костянтин",
    "Ханін Євген",
    "Ходаков Владислав",
    "Ходяков Володимир",
    "Ходєєв Микола",
    "Холліуелл Вейн",
    "Хоменко Андрій",
    "Хоменко Владислав",
    "Хоменко Володимир",
    "Хоміч Володимир",
    "Худяшов Станіслав",
    "Хуренко Сергій",
    "Хусаінов Сергій",
    "Хімко Олександр",
    "Хімчак Сергій",
    "Цапко Микола",
    "Царолунга Дмитро",
    "Цебратенко Андрій",
    "Цибух Антон",
    "Циганков Павло",
    "Цитович Андрій",
    "Цуркан Андрій",
    "Цілуйко Владислав",
    "Чайковський Руслан",
    "Чебаненко Олексій",
    "Чеголя Сергій",
    "Чеграхчи А.",
    "Чекановський Арсеній",
    "Чепак Василь",
    "Чепак Сергій",
    "Чепах",
    "Чепель Ігор",
    "Чепурний Едуард",
    "Чередниченко Сергій",
    "Черкас Павло",
    "Черкасов Костянтин",
    "Черченко Михайло",
    "Чижмадія Томаш",
    "Чорба Золтан",
    "Чорний Іван",
    "Чорний Віталій",
    "Чорнобров Андрій",
    "Чорняк Михай",
    "Чубат Андрій",
    "Чумак Дмитро",
    "Чіголя Артур",
    "Чік Едуард",
    "Чікало Костянтин",
    "Шаблій Ігор",
    "Шапка Євген",
    "Шаповалов",
    "Шапченко Тимофій",
    "Шаєв Максим",
    "Швець Андрій",
    "Шевченко Олександр",
    "Шевченко Сергій",
    "Шевчук Дмитро",
    "Шель Олександр",
    "Шепута Володимир",
    "Шийка Артур",
    "Шикирюк Євген",
    "Шильцин Юрій",
    "Шинкаренко Василь",
    "Шинкаренко Микола",
    "Шинкарук Захар",
    "Шипулін Олексей",
    "Шипулін Сергій",
    "Шипіцин Олег",
    "Ширяєв Дмитро",
    "Шкуров Артем",
    "Шкуров Сергій",
    "Шляхов Андрій",
    "Шляхов Сергій",
    "Шмідтке Анджей",
    "Шнір Ганнес",
    "Шпак Максим",
    "Шпигун Володимир",
    "Штанько Василь",
    "Штеманн Крістоф",
    "Штурко Дмитро",
    "Шум Олександр",
    "Шумко Олександр",
    "Шумілов Дмитро",
    "Шуплецов Станіслав",
    "Шуптар Віталій",
    "Щолок Володимир",
    "Юджель Сінан",
    "Юрченко Євген",
    "Юрченко Володимир",
    "Юрченко Олександр",
    "Юша Олексій",
    "Ющик Сергій",
    "Яворський Костянтин",
    "Якименко Віталій",
    "Якименко Дмитро",
    "Якімов Павло",
    "Янгу Панайотіс",
    "Яненко Сергій",
    "Ясинський Владислав",
    "Ятло Олександр",
])


def main():
    finalize_aliases()
    print("Fetching tournaments CSV...")
    t_rows = fetch_csv(TOURNAMENTS_CSV_URL)
    print(f"  {len(t_rows)} raw rows")

    print("Fetching men's prizes CSV...")
    men_rows = fetch_csv(PRIZES_MEN_CSV_URL)
    print(f"  {len(men_rows)} raw rows")

    women_rows = []
    try:
        print("Fetching women's prizes CSV...")
        women_rows = fetch_csv(PRIZES_WOMEN_CSV_URL)
        print(f"  {len(women_rows)} raw rows")
    except Exception as e:
        print(f"  WARNING: could not fetch women's sheet ({e}); continuing without it")

    tournaments = parse_tournaments(t_rows)
    apply_manual_links(tournaments)
    add_manual_extra_tournaments(tournaments)
    print(f"Parsed {len(tournaments)} tournaments")

    men_year_data, _sheet_men_aggregate = parse_prizes(men_rows)
    print(f"Parsed men's prize data for {len(men_year_data)} years")

    women_year_data = {}
    if women_rows:
        women_year_data, _sheet_women_aggregate = parse_prizes(women_rows)
        print(f"Parsed women's prize data for {len(women_year_data)} years")

    # Рахуємо медальний залік самі з даних подіумів, а не з ручної таблиці
    # внизу аркуша (там могли закрастись помилки при ручному підбитті).
    # Це єдине призначення таблиці "Призери етапів кубків ВФД" на сайті —
    # її записи більше НЕ намагаємось зіставляти з конкретними турнірами
    # (це виявилось занадто крихким через розбіжності в нумерації/містах).
    men_aggregate = build_leaderboard_from_podiums(men_year_data)
    women_aggregate = build_leaderboard_from_podiums(women_year_data)
    print(f"Computed leaderboard ourselves: {len(men_aggregate)} men, {len(women_aggregate)} women")

    for t in tournaments:
        t["medals"] = None
        t["medalsWomen"] = None

    # Єдина база відомих імен (канонічно — "Прізвище Ім'я", українською),
    # побудована з нашого найнадійнішого джерела — самостійно порахованого
    # медального заліку. Використовується для уніфікації імен всюди далі:
    # в рейтингах сезону і в статистиці Nakka — де прізвища часто пишуть
    # по-різному (одруківки, порядок слів, українська/російська форма).
    name_sources = []
    name_sources.extend(p["name"] for p in men_aggregate)
    name_sources.extend(p["name"] for p in women_aggregate)
    name_index = build_name_index(name_sources)
    canonical_names = build_canonical_names(name_sources)
    print(f"  Built name index with {len(name_index)} known surnames, "
          f"{len(canonical_names)} canonical full names")

    filled_m, filled_w = fill_medals_from_prizes_sheet(
        tournaments, men_year_data, women_year_data, name_index, canonical_names
    )
    print(f"  Filled medals from prizes sheet: {filled_m} men, {filled_w} women "
          f"(переважно турніри до 2022 року, без Nakka)")

    print("Fetching Champions of Ukraine registry (окрема вкладка, усі категорії ЧУ)...")
    try:
        champions_rows = fetch_csv(CHAMPIONS_CSV_URL)
        champions_records = parse_champions_sheet(champions_rows, name_index, canonical_names)
        print(f"  Parsed {len(champions_records)} champions records")
        _bad_ch = [r for r in champions_records if any(re.match(r"^чу\s", x.lower()) for x in r["names"])]
        if _bad_ch:
            print(f"  УВАГА: у таблиці чемпіонів назви категорій схожі на імена: {_bad_ch[:3]}")
        _cnt = {}
        for r in champions_records:
            _cnt[r["year"]] = _cnt.get(r["year"], 0) + 1
        print(f"  Записів призерів ЧУ за роками: {dict(sorted(_cnt.items()))}")
    except Exception as e:
        print(f"  WARNING: champions sheet fetch failed ({e}), skipping")
        champions_records = []

    print("Fetching player bios (заповнюється самими гравцями)...")
    try:
        bio_rows = fetch_csv(BIO_CSV_URL)
        player_bios = parse_bio_sheet(bio_rows, name_index, canonical_names)
        print(f"  Parsed bios for {len(player_bios)} players")
    except Exception as e:
        print(f"  WARNING: bio sheet fetch failed ({e}), skipping")
        player_bios = {}

    print("Fetching season ratings (Кубок України, all tabs)...")
    ratings = build_ratings(RATINGS_SOURCES_PATH, name_index, canonical_names)
    apply_chornyi_namesake_fixes(ratings, [], [], [])
    print(f"Parsed {len(ratings)} rating seasons")

    print("Fetching real Nakka tournament stats (this may take a few minutes)...")
    known_women = {p["name"] for p in women_aggregate}
    known_men = {p["name"] for p in men_aggregate}
    known_women = (known_women | PLAYER_GENDER_WOMEN) - PLAYER_GENDER_MEN
    known_men = (known_men | PLAYER_GENDER_MEN) - PLAYER_GENDER_WOMEN
    nakka_player_records, nakka_match_records, nakka_h2h_records = enrich_with_nakka(tournaments, name_index, canonical_names, known_women, known_men)
    apply_chornyi_namesake_fixes(None, nakka_player_records, nakka_match_records, nakka_h2h_records)
    print(f"  УДЛ: призери лише з Nakka ({apply_udl_medals_from_nakka(tournaments)} турнірів)")
    for _t in tournaments:
        if _t.get("isUDL"):
            for _k, _lab in (("medals", "чол."), ("medalsWomen", "жін.")):
                _m = _t.get(_k)
                if _m and len(_m.get("bronze") or []) != 2:
                    print(f"  УВАГА УДЛ: {_t['date']} {_t['name']} ({_lab}): бронзових призерів {len(_m.get('bronze') or [])}, а має бути 2")
    sheet_changes, sheet_unknown = apply_sheet_corrections(
        tournaments, men_year_data, women_year_data, name_index, canonical_names)
    print(f"  Таблиця призерів скоригувала {len(sheet_changes)} медальних заліків")
    apply_manual_medal_overrides_final(tournaments)
    _cleared = clear_women_medals(tournaments)
    if _cleared:
        print(f"  Прибрано жіночих призерів (ручна правка) у турнірах: {_cleared}")
    _have_dates = {t["date"] for t in tournaments}
    _miss = [d for d in (_BY_DATE_10_11 + _BY_DATE_16_11) if d not in _have_dates]
    if _miss:
        print(f"  УВАГА: у таблиці турнірів немає рядків на дати (додайте їх у 'UA darts stat'): {_miss}")
    unknown_names = set(sheet_unknown)
    men_aggregate = rebuild_leaderboard_from_final(men_year_data, tournaments, "men", name_index, canonical_names, unknown_names)
    women_aggregate = rebuild_leaderboard_from_final(women_year_data, tournaments, "women", name_index, canonical_names, unknown_names)
    print(f"  Медальний залік перераховано з очищених призерів: {len(men_aggregate)} чол., {len(women_aggregate)} жін.")
    if unknown_names:
        print(f"  УВАГА: імен немає в CURATED_PLAYER_NAMES (перевірте написання): {sorted(unknown_names)}")
    try:
        with open("medals_audit.json", "w", encoding="utf-8") as f:
            json.dump({"sheetCorrections": sheet_changes, "unknownNames": sorted(unknown_names)}, f, ensure_ascii=False, indent=1)
    except OSError:
        pass
    print(f"Collected {len(nakka_player_records)} player-tournament stat rows from Nakka")

    # Протоколи (Google Docs) для турнірів до Nakka НЕ вмикаємо автоматично:
    # більшість із них — це повний розпис матчів по раундах, а не готова
    # таблиця місць, тож автопарсинг короткого опису дає ненадійні (іноді
    # просто неправильні) результати. Функції parse_protocol_description /
    # fetch_protocol_podium / fill_protocol_medals лишаються в коді нижче —
    # повернемось до цього, коли протоколи будуть уніфіковані в один формат.
    # protocol_count = fill_protocol_medals(tournaments)

    print("Fetching current-season live rating (men + women)...")
    try:
        current_rating_men = fetch_current_rating(CURRENT_RATING_MEN_URL, name_index, canonical_names)
    except Exception as e:
        print(f"  WARNING: men's current rating fetch failed ({e}), skipping")
        current_rating_men = None
    try:
        current_rating_women = fetch_current_rating(CURRENT_RATING_WOMEN_URL, name_index, canonical_names)
    except Exception as e:
        print(f"  WARNING: women's current rating fetch failed ({e}), skipping")
        current_rating_women = None
    print(f"  Men: {len(current_rating_men['rows']) if current_rating_men else 0} players, "
          f"Women: {len(current_rating_women['rows']) if current_rating_women else 0} players")

    rating_history = load_rating_history(RATING_HISTORY_PATH)
    if current_rating_men:
        append_rating_snapshot(rating_history, "men", current_rating_men["rows"])
    if current_rating_women:
        append_rating_snapshot(rating_history, "women", current_rating_women["rows"])
    with open(RATING_HISTORY_PATH, "w", encoding="utf-8") as f:
        json.dump(rating_history, f, ensure_ascii=False, indent=1)
    total_snapshots = sum(len(v) for v in rating_history.values())
    print(f"  rating_history.json now has {total_snapshots} daily snapshots total")

    print("Fetching latest YouTube videos...")
    youtube_videos = fetch_latest_youtube_videos(3)
    print(f"  Got {len(youtube_videos)} videos")

    print("Fetching Telegram news (Fullbull)...")
    ukr_cities = list({t["city"] for t in tournaments if t.get("city")})
    telegram_news = fetch_telegram_news(TELEGRAM_CHANNEL, canonical_names, ukr_cities, limit=6)
    print(f"  Got {len(telegram_news)} Ukraine-relevant posts")

    print("Comparing live data against curated player list (auto-adding genuinely new players)...")
    live_names = set()
    for r in nakka_player_records:
        live_names.add(r["name"])
    for p in men_aggregate:
        live_names.add(p["name"])
    for p in women_aggregate:
        live_names.add(p["name"])
    for season in ratings.values():
        for row in season.get("rows", []):
            if row.get("name"):
                live_names.add(row["name"])
    for r in champions_records:
        for n in r["names"]:
            live_names.add(n)
    if current_rating_men:
        for row in current_rating_men["rows"]:
            if row.get("name"):
                live_names.add(row["name"])
    if current_rating_women:
        for row in current_rating_women["rows"]:
            if row.get("name"):
                live_names.add(row["name"])

    live_names = {canon_player_name(n) for n in live_names if n}
    curated_set = set(CURATED_PLAYER_NAMES)
    genuinely_new = sorted(n for n in live_names if n and n not in curated_set and not is_pair_or_team_name(n))
    final_player_names = sorted(curated_set | set(genuinely_new), key=str.lower)
    if genuinely_new:
        print(f"  Знайдено {len(genuinely_new)} нових гравців (яких немає у перевіреному списку):")
        for n in genuinely_new[:30]:
            print(f"    + {n}")
        if len(genuinely_new) > 30:
            print(f"    ...та ще {len(genuinely_new) - 30}")
        print("  (Це не пройшло ручної перевірки — раз на якийсь час попросіть новий Excel-експорт для звірки.)")
    else:
        print("  Нових гравців не знайдено — перевірений список і далі актуальний.")

    data = {
        "meta": {
            "lastUpdated": datetime.now(timezone.utc).isoformat(),
            "tournamentsCount": len(tournaments),
        },
        "tournaments": tournaments,
        "leaderboard": men_aggregate,
        "leaderboardWomen": women_aggregate,
        "ratings": ratings,
        "nakkaPlayerStats": nakka_player_records,
        "nakkaMatchStats": nakka_match_records,
        "nakkaH2HStats": nakka_h2h_records,
        "nakkaCricket": {k: list(v) for k, v in CRICKET.items()},
        "currentRatingMen": current_rating_men,
        "currentRatingWomen": current_rating_women,
        "youtubeVideos": youtube_videos,
        "telegramNews": telegram_news,
        "championsRecords": champions_records,
        "playerBios": player_bios,
        "curatedPlayerNames": final_player_names,
        "nameEn": NAME_EN_OVERRIDES,
        "nameAliases": dict(MANUAL_NAME_ALIASES),
    }

    data = sanitize_deep(data)
    apply_final_alias_pass(data)
    if _PERSON_MERGED:
        print(f"  Зведено різних написань до одного гравця: {len(_PERSON_MERGED)}")
        for _raw, _to in sorted(_PERSON_MERGED.items()):
            print(f"    {_raw} -> {_to}")
    data["curatedPlayerNames"] = sorted({canon_player_name(n) for n in data["curatedPlayerNames"]}, key=str.lower)
    sanity_check_or_abort(data, OUTPUT_PATH)

    write_split_output(data, OUTPUT_PATH)

    try:
        build_leagues_file(name_index, canonical_names)
    except Exception as e:   # ліги не повинні ламати основну синхронізацію
        print(f"  ЛІГИ: пропущено через помилку: {e}")


# Правка 25.11.2026: додані гравці до списку (за вказівкою власника сайту)
_NEW_PLAYERS_25_11 = ['Гребскіс Гунтарс', 'Юріс Алексанс', 'Шендер Ігор', 'Баланс Сергій', 'Проданов Віталій', 'Данчик Сергій', 'Чижов Віталій', 'Федотов Артем', 'Волобуєв Роман', 'Тияра Володимир', 'Аінарс Лієпсалдс', 'Сосновський Олександр', 'Шамаєва Олена', 'Якимович Анастасія', 'Романюк Людмила', 'Осипчук Світлана', 'Алексане Віта', 'Рибнікова Наталія', 'Цвєткова Дарина', 'Гриндюк Галина', 'Синюк Юлія', 'Гуменюк', 'Вашук Олексій', 'Варивода Олександр', 'Балуха', 'Шинкаренко Валерій', 'Сливінський', 'Балевський', 'Шони', 'Слинько Броніслав', 'Колобков Максим', 'Сорокін', 'Ясюченя Дмитро', 'Шамига', 'Хіміч Микола', 'Бизонич', 'Сура', 'Строков', 'Кузьмин', 'Богданов', 'Тайполе', 'Печенін Петро', 'Коропчук Олексій', 'Бобров', 'Федулова Ольга', 'Боровенська Тетяна', 'Онофрійчук Любомир', 'Жартун Вал']
CURATED_PLAYER_NAMES = list(dict.fromkeys(CURATED_PLAYER_NAMES + _NEW_PLAYERS_25_11))

PLAYER_GENDER_WOMEN.update(["Балахтар Ангеліна", "Боблей Єва", "Буфтяк Крістіна", "Гаврилиця Вікторія", "Гончарь Вероніка", "Гунда Марія", "Костащук Анастасія", "Лучко Каріна", "Майданська Юліанна", "Мегера Дарина", "Одовичен Анна", "Паращук Катерина", "Побігушко Даніела", "Фарбатюк Христина"])  # Вижниця 12.2026
PLAYER_GENDER_MEN.update(["Костащук Ілля", "Мокан Павло", "Білоус Артем", "Гоменюк Дмитро", "Кобець Тарас", "Максимюк Максим", "Томюк Матвій", "Гоменюк Максим", "Івасюк Тимофій", "Найдиш Іван", "Макарець Денис", "Побігушко Вадим", "Боштога Артур", "Мельник Артем", "Герман Ілля", "Вакарюк Дмитро", "Главацький Юрій", "Соколюк Максим", "Буфтяк Юрій", "Бринзила Ельдар", "Костащук Вадим", "Боштога Юрій"])  # Вижниця 12.2026
PLAYER_GENDER_WOMEN.update(['Шамаєва Олена', 'Якимович Анастасія', 'Романюк Людмила', 'Осипчук Світлана', 'Алексане Віта', 'Рибнікова Наталія', 'Цвєткова Дарина', 'Гриндюк Галина', 'Синюк Юлія', 'Федулова Ольга', 'Боровенська Тетяна'])
PLAYER_GENDER_MEN.update(['Гребскіс Гунтарс', 'Юріс Алексанс', 'Шендер Ігор', 'Баланс Сергій', 'Проданов Віталій', 'Данчик Сергій', 'Чижов Віталій', 'Федотов Артем', 'Волобуєв Роман', 'Тияра Володимир', 'Аінарс Лієпсалдс', 'Сосновський Олександр', 'Вашук Олексій', 'Варивода Олександр', 'Шинкаренко Валерій', 'Слинько Броніслав', 'Колобков Максим', 'Ясюченя Дмитро', 'Хіміч Микола', 'Печенін Петро', 'Коропчук Олексій', 'Онофрійчук Любомир'])


# Правки 26.11.2026
MANUAL_MEDAL_OVERRIDES.update({
    ("21.10.2012", "ЧУ 2012 Cricket"): {
        "medals": _m("Костильов Євгеній", "Лец Дмитро", "Шинкаренко Василь"),
        "medalsWomen": _m("Лопухова Ганна", "Новікова Зоя", "Марфола Оксана"),
    },
    ("22.03.2008", "Кубок України"): {
        "medals": _m("Ледєньов Вадим", "Кобзар Ігор", "Чік Едуард"),
        "medalsWomen": _m("Моісеєнко Віталіна", None),
    },
    ("07.12.2008", "Кубок України"): {
        "medals": _m("Чік Едуард", "Омельченко Владислав", "Воронін Олександр"),
        "medalsWomen": _m("Павлюченко Марина", "Новікова Зоя", "Шкода Тетяна"),
    },
})

# Правка 27.11.2026: ще гравці у список
CURATED_PLAYER_NAMES = list(dict.fromkeys(CURATED_PLAYER_NAMES + ['Євич', 'Чеголя мол.', 'Караманець В.', 'Гочар Є.', 'Пиріг', 'Сідун', 'Дорохова Юлія', 'Москаленко Ольга', 'Шкода Тетяна', 'Рогуліна Ольга']))
PLAYER_GENDER_WOMEN.update(['Дорохова Юлія', 'Москаленко Ольга', 'Шкода Тетяна', 'Рогуліна Ольга'])

# Правки 30.11.2026
MANUAL_MEDAL_OVERRIDES.update({
    ("24.05.2009", "Кубок України"): {
        "medals": _m("Ледєньов Вадим", "Чік Едуард", "Невінчаний Едуард"),
        "medalsWomen": _m("Моісеєнко Віталіна", "Устименко Вікторія", "Новікова Зоя"),
    },
    ("08.08.2009", "Кубок України"): {
        "medals": _m("Сиром'ятников Олександр", "Усик Артем", "Ледєньов Вадим"),
        "medalsWomen": _m("Пугіна Єлизавета", "Новікова Зоя", "Ткачук Вікторія"),
    },
    ("05.09.2009", "Кубок України"): {
        "medals": _m("Скарлат Дмитро", "Невінчаний Едуард", "Воронін Олександр"),
        "medalsWomen": None,
    },
})
CURATED_PLAYER_NAMES = list(dict.fromkeys(CURATED_PLAYER_NAMES + ['Кисельов Максим', 'Кононов Юрій', 'Азизян Ірина', 'Хмара Юлія', "Рум'янцев Антон", 'Глобаж Олександр', 'Абдуллаєв Ельдар', 'Пугачов Олександр', 'Ружанський Михайло', 'Виноградов Олександр']))
PLAYER_GENDER_MEN.update(["Подгурський Анджей"])  # 31.12.2026
PLAYER_GENDER_WOMEN.update(["Азизян Ірина", "Хмара Юлія"])
PLAYER_GENDER_MEN.update(['Кисельов Максим', 'Кононов Юрій', "Рум'янцев Антон", 'Глобаж Олександр', 'Абдуллаєв Ельдар', 'Пугачов Олександр', 'Ружанський Михайло', 'Виноградов Олександр'])


# ---------------------------------------------------------------------------
# ЛІГИ Nakka (для секції «Ігри» в «Моєму просторі»)
# ---------------------------------------------------------------------------
# Список ліг лежить у файлі leagues.txt (корінь репозиторію): одне посилання або
# lgid на рядок. Дублі та формати посилань (http/https) ігноруються.
# Результат: data/leagues.json (дані для кабінету) та data/leagues_report.json
# (звіт: які ліги/етапи підтягнулись, нові імена, схожі на існуючі).
# Ліги НЕ потрапляють у data.json: ні в рейтинги, ні в рекорди, ні в «всеукраїнські».
LEAGUES_FILE = "leagues.txt"
LEAGUE_RE = re.compile(r"lg_[A-Za-z0-9_]+")


def read_league_ids(path=LEAGUES_FILE):
    ids, seen = [], set()
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.split("#", 1)[0]
                for m in LEAGUE_RE.findall(line):
                    if m not in seen:
                        seen.add(m)
                        ids.append(m)
    except OSError:
        pass
    return ids


TDID_RE = re.compile(r"(?<![A-Za-z0-9_])t_[A-Za-z0-9_]+")
STANDALONE_LGID = "lg_standalone"   # службова «ліга» для окремих турнірів (без ліги)


def read_tournament_ids(path=LEAGUES_FILE):
    """Окремі турніри Nakka (посилання comp.php?id=t_... або голий tdid) з того ж leagues.txt."""
    ids, seen = [], set()
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.split("#", 1)[0]
                line = LEAGUE_RE.sub(" ", line)   # lg_... не чіпаємо
                for m in TDID_RE.findall(line):
                    if m not in seen:
                        seen.add(m)
                        ids.append(m)
    except OSError:
        pass
    return ids


def _api(path, quiet=False):
    """GET до Nakka API з однією повторною спробою; повертає dict або None."""
    for attempt in (0, 1):
        try:
            r = fetch_json(f"{NAKKA_API_BASE}/{path}")
            time.sleep(0.05)
            return r
        except Exception as e:
            if "400" in str(e):
                return None   # напр. standings для турніру без груп — не помилка
            if attempt and not quiet:
                print(f"    API {path} не вдалося: {e}")
            time.sleep(0.5)
    return None


def _find_ranks(obj, out):
    """Шукає у відповіді standings будь-які словники з 'p' (tpid) і 'rank'."""
    if isinstance(obj, dict):
        if "rank" in obj and ("p" in obj or "tpid" in obj):
            out.setdefault(obj.get("p") or obj.get("tpid"), obj.get("rank"))
        for v in obj.values():
            _find_ranks(v, out)
    elif isinstance(obj, list):
        for v in obj:
            _find_ranks(v, out)


def _ts_to_date(ts):
    try:
        return datetime.fromtimestamp(int(ts), timezone.utc).strftime("%d.%m.%Y")
    except Exception:
        return ""


def _league_bracket_places(matches):
    """{ім'я: місце} з сітки плей-оф: фінал -> 1/2, матч за 3 -> 3/4,
    без нього півфіналісти, що програли, -> 3. Береться ОСТАННІЙ за часом фінал."""
    by = {"final": [], "third": [], "semi": []}
    for m in matches:
        k = classify_round_title(m.get("rd"))
        if k and m["sa"] != m["sb"]:
            by[k].append(m)
    out = {}
    def wl(m):
        return (m["a"], m["b"]) if m["sa"] > m["sb"] else (m["b"], m["a"])
    if by["final"]:
        f = sorted(by["final"], key=lambda m: m.get("ts") or 0)[-1]
        w, l = wl(f)
        out[w], out[l] = 1, 2
        if by["third"]:
            t = sorted(by["third"], key=lambda m: m.get("ts") or 0)[-1]
            w, l = wl(t)
            out[w], out[l] = 3, 4
        else:
            for m in by["semi"]:
                l = wl(m)[1]
                out.setdefault(l, 3)
    return out


def _league_set_places(players, matches):
    """place: 1) rank зі статистики Nakka, 2) сітка плей-оф, 3) 0 (невідомо);
    pk: r/b — звідки місце; gr — місце в групі/таблиці (довідково)."""
    br = _league_bracket_places(matches)
    for p in players:
        if p.get("rank"):
            p["place"], p["pk"] = p["rank"], "r"
        elif p["name"] in br:
            p["place"], p["pk"] = br[p["name"]], "b"
        else:
            p["place"], p["pk"] = 0, ""

# Аліаси, підтверджені власником (02.12.2026). Діють ТІЛЬКИ для ліг Nakka.
LEAGUE_NAME_ALIASES = {
    "Ігнатюк Наталья": "Ігнатюк Наталія",
    "Ананеко Альона": "Ананенко Альона",
    "Бутов Олександ": "Бутов Олександр", "Бутов Олесандр": "Бутов Олександр",
    "Білоус Жана": "Білоус Жанна",
    "Коломиць Андрей": "Коломієць Андрій", "Коломиець Андрей": "Коломієць Андрій", "Коломиєць Андрей": "Коломієць Андрій",
    "Лях Світалана": "Лях Світлана",
    "Овчаренко Сергей": "Овчаренко Сергій",
    "Омесь Илья": "Омесь Ілля",
    "Пивошенко Алёна": "Пивошенко Олена",
    "Подольський Свят": "Подольський Святослав",
    "Поляков-Лагода А": "Поляков-Лагода Артур", "Поляков - Лагода Артур": "Поляков-Лагода Артур",
    "Ращоянц Ігор": "Рашоянц Ігор",
    "Халєєв Константин": "Халеєв Костянтин",
    "Хоменко Влад": "Хоменко Владислав", "Хоменко": "Хоменко Владислав",
    "Шапка Евгений": "Шапка Євген", "Шапка Євгеній": "Шапка Євген",
    "Черевко Світлана Юріївна": "Черевко Світлана",
    "Матійцов Ростислав Ігорович": "Матійцов Ростислав",
    "Цілуйко Влад": "Цілуйко Владислав",
    "Конопляна Оля": "Конопляна Ольга",
    "Ліза Бершак": "Бершак Єлизавета",
    "Ramy Dridi": "Дриди Рами",
    "МельниченкоОксана": "Мельниченко Оксана",
    "Калмурзаєва Аня": "Калмурзаєва Ганна",
    "Десинський Максим Олександрович": "Десинський Максим",
    # 03.12.2026: порядок «Прізвище Ім'я» для записів, де було «Ім'я Прізвище»
    "Сергій Стрельчук": "Стрельчук Сергій", "Станислав Забашта": "Забашта Станіслав",
    "Максим Забуга": "Забуга Максим", "Роман Бочан": "Бочан Роман",
    "Анастасія Бессонова": "Бессонова Анастасія", "Володимир Грабінський": "Грабінський Володимир",
    "Павло Зінченко": "Зінченко Павло", "Дмитро Михалевич": "Михалевич Дмитро",
    # підтверджено власником (03.12.2026)
    "Солтис Никита": "Солтис Микита", "Рукавишников Николай": "Рукавишников Микола",
    "Влад Цілуйко": "Цілуйко Владислав",
    "Евгений Окулицкий": "Окуліцький Євген", "Евгеній Окулицкий": "Окуліцький Євген",
    "Soul Deen": "Фатех Дін", "Paladin": "Яненко Сергій", "Yanenko Serhii": "Яненко Сергій",
}
# Записи без прізвища, які неможливо прив'язати до людини (за рішенням власника) - прибираємо з ліг
LEAGUE_EXCLUDE_NAMES = {"Валерій"}


def _lg_key(name):
    """Ключ для зведення варіантів одного імені: без регістру, апострофів, ь,
    з однаковими и/і/ы/ї та е/є/ё, і з ігноруванням порядку слів («Ім'я Прізвище»)."""
    t = re.sub(r"[\u02bc'’`ʼ\-.]", "", name.lower())
    t = t.replace("ь", "").replace("ё", "е")
    t = "".join("і" if c in "иыїi" else ("е" if c in "єе" else c) for c in t)
    return " ".join(sorted(t.split()))


def _lg_postprocess(leagues_out, known):
    """1) пари (через «/») не гравці: прибираємо; 2) варіанти написання одного
    імені зводимо до відомого гравця (або до найчастішого варіанту). Тільки точний
    збіг за ключем — нічого «на око»."""
    import collections
    cnt = collections.Counter()
    for L in leagues_out:
        for e in L["events"]:
            for p in e["players"]:
                p["name"] = LEAGUE_NAME_ALIASES.get(p["name"], p["name"])
            for m in e["matches"]:
                m["a"] = LEAGUE_NAME_ALIASES.get(m["a"], m["a"]); m["b"] = LEAGUE_NAME_ALIASES.get(m["b"], m["b"])
            e["players"] = [p for p in e["players"] if "/" not in p["name"] and p["name"] not in LEAGUE_EXCLUDE_NAMES]
            e["matches"] = [m for m in e["matches"] if "/" not in m["a"] and "/" not in m["b"] and m["a"] not in LEAGUE_EXCLUDE_NAMES and m["b"] not in LEAGUE_EXCLUDE_NAMES]
            for p in e["players"]:
                cnt[p["name"]] += 1
    known_key = {}
    for n in sorted(known):
        known_key.setdefault(_lg_key(n), n)
    clusters = collections.defaultdict(list)
    for n in cnt:
        clusters[_lg_key(n)].append(n)
    remap = {}
    for k, names in clusters.items():
        target = known_key.get(k)
        if not target:
            target = max(names, key=lambda n: (cnt[n], n in known))
        for n in names:
            if n != target:
                remap[n] = target
    merged = {}
    for L in leagues_out:
        for e in L["events"]:
            seen = {}
            for p in e["players"]:
                p["name"] = remap.get(p["name"], p["name"])
                p["new"] = p["name"] not in known
                if p["name"] in seen:      # той самий гравець двічі на етапі — залишаємо кращий запис
                    continue
                seen[p["name"]] = p
            e["players"] = list(seen.values())
            for m in e["matches"]:
                m["a"] = remap.get(m["a"], m["a"]); m["b"] = remap.get(m["b"], m["b"])
    return remap


def build_leagues_file(name_index, canonical_names):
    import difflib
    ids = read_league_ids()
    tids = read_tournament_ids()
    if not ids and not tids:
        print("  Ліги: leagues.txt порожній або відсутній — пропускаємо")
        return
    print(f"  Ліги: {len(ids)} у leagues.txt; окремих турнірів: {len(tids)}")
    if tids:
        ids = ids + [STANDALONE_LGID]
    known = set(CURATED_PLAYER_NAMES)
    cache, match_cache = {}, {}
    prev_events = {}
    try:
        with open(os.path.join(SHARD_DIR, "leagues.json"), encoding="utf-8") as f:
            for L in json.load(f).get("leagues", []):
                for e in L.get("events", []):
                    prev_events[e["tdid"]] = e
    except Exception:
        pass
    leagues_out, report_leagues = [], []
    stat_keys = set()
    new_names = {}

    for lgid in ids:
        rep = {"lgid": lgid, "title": "", "events": 0, "completed": 0, "ok": False, "problems": []}
        try:
            if lgid == STANDALONE_LGID:
                title = ""
                lst, lentries = [], {}
                have = {e["tdid"] for L0 in leagues_out for e in L0["events"]}
                for tid in tids:
                    if tid in have:
                        continue      # цей турнір уже є в одній із ліг
                    tr = _api(f"tournament/get?tdid={tid}&entry=0")
                    t = (tr.get("tournament") if tr and tr.get("result") == 0 else None) or {}
                    if not t:
                        rep["problems"].append(f"{tid}: турнір не знайдено на Nakka")
                        continue
                    lst.append({"tdid": tid, "title": t.get("title") or tid, "t_date": t.get("t_date") or t.get("tdate") or 0,
                                "status": t.get("status"), "createTime": t.get("createTime"), "updateTime": t.get("updateTime")})
            else:
                g = _api(f"league/get?lgid={lgid}")
                title = ""
                if g and g.get("result") == 0:
                    lg = g.get("league") or g.get("data") or g
                    title = (lg.get("title") if isinstance(lg, dict) else "") or ""
                lst = []
                skip = 0
                while True:
                    r = _api(f"league/tournament/list?lgid={lgid}&count=100&skip={skip}")
                    if not r or r.get("result") != 0:
                        rep["problems"].append("не вдалося отримати список етапів")
                        break
                    batch = r.get("list", [])
                    lst.extend(batch)
                    if len(batch) < 100:
                        break
                    skip += 100
                lentries = {}
                er = _api(f"league/entry/list?lgid={lgid}")
                if er and er.get("result") == 0:
                    for e in er.get("list", []) or er.get("entry_list", []) or []:
                        if e.get("lpid") and e.get("name"):
                            lentries[e["lpid"]] = e["name"]
            events = []
            for ev in sorted(lst, key=lambda x: x.get("t_date") or 0):
                tdid = ev.get("tdid")
                status = ev.get("status")
                completed = status == 40
                prev = prev_events.get(tdid)
                if prev and prev.get("completed") and completed and prev.get("v") == 6:
                    # завершений етап не змінюється: беремо з попереднього запуску (швидко),
                    # лише перераховуємо імена — аліаси могли змінитись
                    for p in prev["players"]:
                        raw = p.get("raw") or p["name"]
                        p["name"] = resolve_name(raw, name_index, canonical_names)
                        p["new"] = p["name"] not in known
                        if p["new"]:
                            d = new_names.setdefault(p["name"], {"raw": set(), "events": 0, "leagues": set()})
                            d["raw"].add(raw); d["events"] += 1; d["leagues"].add(lgid)
                    for m in prev["matches"]:
                        m["a"] = resolve_name(m.get("ra") or m["a"], name_index, canonical_names)
                        m["b"] = resolve_name(m.get("rb") or m["b"], name_index, canonical_names)
                    events.append(prev)
                    rep["events"] += 1; rep["completed"] += 1; rep["reused"] = rep.get("reused", 0) + 1
                    continue
                data = fetch_nakka_tournament(tdid, cache)
                if not data or not isinstance(data.get("stats"), dict):
                    if data is not None and not data.get("stats"):
                        data = {"entries": data.get("entries", {}), "stats": {}}
                    else:
                        rep["problems"].append(f"{tdid}: немає даних (get/stats)")
                        continue
                names = dict(lentries)
                names.update(data["entries"])
                if not data["entries"]:
                    el = _api(f"tournament/entry/list?tdid={tdid}")
                    if el and el.get("result") == 0:
                        for e in el.get("list", []) or el.get("entry_list", []) or []:
                            if e.get("tpid") and e.get("name"):
                                names[e["tpid"]] = e["name"]
                ranks = {}
                st = _api(f"tournament/standings?tdid={tdid}", quiet=True)
                if st and st.get("result") == 0:
                    _find_ranks(st, ranks)
                players = []
                for _st in data["stats"].values():
                    if isinstance(_st, dict):
                        stat_keys.update(_st.keys())
                for tpid, stat in data["stats"].items():
                    avg = player_avg(stat)
                    if avg is None:
                        continue
                    raw = names.get(tpid, tpid)
                    name = resolve_name(raw, name_index, canonical_names)
                    if name in EXCLUDED_FROM_STATS_NAMES:
                        continue
                    stat = fix_stat(name, stat)
                    is_new = name not in known
                    if is_new:
                        d = new_names.setdefault(name, {"raw": set(), "events": 0, "leagues": set()})
                        d["raw"].add(raw); d["events"] += 1; d["leagues"].add(lgid)
                    players.append({
                        "tpid": tpid, "name": name, "raw": raw, "new": is_new,
                        "avg": avg, "ton80": stat.get("ton80", 0), "ton40": stat.get("ton40"), "ton00": stat.get("ton00"), "ton70": stat.get("ton70", 0), "leg": stat.get("leg"),
                        "highOut": stat.get("highOut", 0), "highOutCount": stat.get("highOutCount", 0),
                        "bestLeg": stat.get("best", 0),
                        "match": stat.get("match", 0), "winMatch": stat.get("winMatch", 0),
                        "winLeg": stat.get("winLeg", 0), "coPct": nakka_checkout_pct(stat),
                        "darts": stat.get("darts", 0), "score": stat.get("score", 0),
                        "rank": stat.get("rank") or 0, "gr": ranks.get(tpid) or 0,
                    })
                # матчі етапу (компактно)
                matches = []
                for m in fetch_match_averages(tdid, match_cache):
                    sd = m.get("statsData") or []
                    if len(sd) != 2:
                        continue
                    a, b = sd
                    if (a.get("allDarts") or 0) <= 0 or (b.get("allDarts") or 0) <= 0:
                        continue
                    na = resolve_name(a.get("name") or "", name_index, canonical_names)
                    nb = resolve_name(b.get("name") or "", name_index, canonical_names)
                    sa, sb = ((a.get("winSets") or 0), (b.get("winSets") or 0))
                    la, lb = (a.get("winLegs") or 0), (b.get("winLegs") or 0)
                    # матч в один сет (до N легів): winSets це завжди 1:0, а справжній рахунок у легах
                    if (sa + sb) <= 1 and (la or lb):
                        sa, sb = la, lb
                    if na in EXCLUDED_FROM_STATS_NAMES or nb in EXCLUDED_FROM_STATS_NAMES:
                        continue
                    matches.append({
                        "a": na, "b": nb, "ra": a.get("name") or "", "rb": b.get("name") or "", "sa": sa, "sb": sb,
                        "aa": round(a["allScore"] / a["allDarts"] * 3, 2) if a.get("allScore") is not None else None,
                        "ba": round(b["allScore"] / b["allDarts"] * 3, 2) if b.get("allScore") is not None else None,
                        "ad": a.get("allDarts"), "as": a.get("allScore"), "bd": b.get("allDarts"), "bs": b.get("allScore"),
                        "rd": (m.get("title") or "").strip(), "ts": m.get("startTime"),
                    })
                _league_set_places(players, matches)
                if status is None:       # окремий турнір без поля status: завершений, якщо є підсумкові місця
                    completed = any(p.get("place") for p in players)
                    status = 40 if completed else 0
                ets = ev.get("t_date") or 0
                if not ets:
                    mts = [m["ts"] for m in matches if m.get("ts")]
                    ets = min(mts) if mts else int((ev.get("createTime") or ev.get("updateTime") or 0) / (1000 if (ev.get("createTime") or ev.get("updateTime") or 0) > 10**11 else 1))
                events.append({
                    "v": 6, "tdid": tdid, "title": ev.get("title") or tdid, "ts": ets,
                    "date": _ts_to_date(ets), "status": status, "completed": completed,
                    "n": len(players), "players": players, "matches": matches,
                })
                rep["events"] += 1
                rep["completed"] += 1 if completed else 0
            leagues_out.append({"lgid": lgid, "title": "" if lgid == STANDALONE_LGID else (title or (events[0]["title"].split(".")[0] if events else lgid)),
                                "events": events})
            rep["title"] = title
            rep["ok"] = bool(events)
            if not lst and lgid != STANDALONE_LGID:
                rep["problems"].append("ліга без етапів (порожня або недоступна)")
        except Exception as e:
            rep["problems"].append(f"виняток: {e}")
            print(f"    Ліга {lgid}: помилка {e}")
        report_leagues.append(rep)
        print(f"    {lgid} «{rep['title']}»: етапів {rep['events']} (завершених {rep['completed']}) {'; '.join(rep['problems'])}")

    remap = _lg_postprocess(leagues_out, known)
    new_names = {}
    for L in leagues_out:
        for e in L["events"]:
            for p in e["players"]:
                if p["new"]:
                    d = new_names.setdefault(p["name"], {"raw": set(), "events": 0, "leagues": set()})
                    d["raw"].add(p.get("raw") or p["name"]); d["events"] += 1; d["leagues"].add(L["lgid"])
    new_list = []
    for name, d in sorted(new_names.items()):
        close = difflib.get_close_matches(name, list(known), n=3, cutoff=0.8)
        new_list.append({"name": name, "raw": sorted(d["raw"]), "events": d["events"],
                         "leagues": sorted(d["leagues"]), "similarTo": close})
    os.makedirs(SHARD_DIR, exist_ok=True)
    with open(os.path.join(SHARD_DIR, "leagues.json"), "w", encoding="utf-8") as f:
        json.dump({"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "leagues": leagues_out},
                  f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(SHARD_DIR, "leagues_report.json"), "w", encoding="utf-8") as f:
        json.dump({"statKeys": sorted(stat_keys), "leagues": report_leagues, "merged": remap, "newNames": new_list}, f, ensure_ascii=False, indent=1)
    print(f"  Ліги: записано data/leagues.json; нових імен: {len(new_list)}")

if __name__ == "__main__":
    main()
