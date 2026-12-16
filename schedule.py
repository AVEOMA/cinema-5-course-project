"""Расписание сеансов.

Продажа открыта на 7 дней вперёд. Если на какой-то из этих дней в таблице
sessions ещё нет записей, сервер составляет расписание сам и сохраняет его,
а заодно заполняет часть мест «продажами в кассе», чтобы залы не были пустыми.
"""
import math
import random
import threading
from datetime import date, datetime, timedelta

from db import query, transaction

SALE_DAYS = 7
DAY_SHIFT = timedelta(hours=4)    # сеанс в 00:10 относится к предыдущему дню
OPEN_MIN = 9 * 60 + 30
OPEN_MIN_VIP = 11 * 60
LAST_START = 24 * 60 + 10
BREAK_MIN = 20                    # реклама и уборка зала
TIME_FMT = "%Y-%m-%d %H:%M:%S"     # так время хранится в базе

_lock = threading.Lock()


def sale_days():
    """Дни продажи начиная с сегодняшнего"""
    today = date.today()
    return [today + timedelta(days=i) for i in range(SALE_DAYS)]


def ensure_schedule():
    """Создаёт расписание на те дни продажи, для которых его ещё нет"""
    days = sale_days()
    with _lock:
        rows = query(
            "SELECT DISTINCT date(starts_at, '-4 hours') AS d FROM sessions "
            "WHERE starts_at >= ? AND starts_at < ?",
            (days[0].isoformat(), (days[0] + timedelta(days=SALE_DAYS)).isoformat()),
        )
        have = {r["d"] for r in rows}
        for day in days:
            if day.isoformat() not in have:
                generate_day(day)
    return days


def session_price(tariff, start, day, fmt, hall):
    """Цена билета по тарифам: время суток, выходной, 3D, VIP-зал"""
    p = tariff["morning"] if start < 12 * 60 else tariff["day"] if start < 17 * 60 else tariff["evening"]
    if day.weekday() >= 5:
        p += tariff["weekend"]
    if fmt == "3D":
        p += tariff["threeD"]
    if hall["is_vip"]:
        p += tariff["vip"]
    return p


def generate_day(day: date):
    rnd = random.Random(f"cinema5-{day.isoformat()}")
    films = query("SELECT id, year, duration, has_3d, premiere_date FROM films "
                  "WHERE premiere_date <= ? ORDER BY sort_order", (day.isoformat(),))
    if not films:
        return
    halls = query("SELECT * FROM halls ORDER BY id")
    tariff = {r["code"]: r["amount"] for r in query("SELECT code, amount FROM tariffs")}

    # Очередь фильмов: премьеры дня и новинки получают больше сеансов
    pool = []
    for f in films:
        weight = 3 if f["premiere_date"] == day.isoformat() else 2 if f["year"] >= 2024 else 1
        pool += [f] * weight
    rnd.shuffle(pool)

    # Каждый зал заполняется сеансами с утра до ночи
    free = [{"hall": h, "t": (OPEN_MIN_VIP if h["is_vip"] else OPEN_MIN) + rnd.randint(0, 6) * 5, "last": None}
            for h in halls]
    sessions, qi = [], 0
    for _ in range(200):
        free.sort(key=lambda s: s["t"])
        slot = free[0]
        if slot["t"] > LAST_START:
            break
        # Не ставим один и тот же фильм два раза подряд в одном зале
        film = pool[qi % len(pool)]
        tries = 0
        while film["id"] == slot["last"] and tries < len(pool):
            qi += 1
            tries += 1
            film = pool[qi % len(pool)]
        qi += 1
        fmt = "3D" if slot["hall"]["is_3d"] and film["has_3d"] and rnd.random() < 0.6 else "2D"
        sessions.append({"film": film["id"], "hall": slot["hall"], "start": slot["t"], "format": fmt,
                         "price": session_price(tariff, slot["t"], day, fmt, slot["hall"])})
        slot["last"] = film["id"]
        slot["t"] = math.ceil((slot["t"] + film["duration"] + BREAK_MIN) / 5) * 5

    base = datetime.combine(day, datetime.min.time())
    with transaction() as conn:
        sold = []
        for s in sessions:
            starts_at = (base + timedelta(minutes=s["start"])).strftime(TIME_FMT)
            cur = conn.execute("INSERT OR IGNORE INTO sessions (film_id, hall_id, starts_at, format, price) "
                               "VALUES (?, ?, ?, ?, ?)",
                               (s["film"], s["hall"]["id"], starts_at, s["format"], s["price"]))
            if cur.rowcount:
                sold += box_office_seats(rnd, cur.lastrowid, s)
        save_box_office(conn, sold)


def box_office_seats(rnd, session_id, s):
    """Места, проданные в кассе: вечером и в центральных рядах занято больше"""
    hall = s["hall"]
    rate = (0.35 if s["start"] >= 18 * 60 else 0.2 if s["start"] >= 13 * 60 else 0.1) + rnd.random() * 0.25
    seats = []
    for row in range(1, hall["rows_count"] + 1):
        centre = 1 - abs(row - hall["rows_count"] * 0.6) / hall["rows_count"]
        for n in range(1, hall["seats_per_row"] + 1):
            if rnd.random() < rate * (0.6 + centre):
                seats.append((session_id, row, n, s["price"]))
    return seats


def save_box_office(conn, seats):
    if not seats:
        return
    total = sum(t[3] for t in seats)
    order_id = conn.execute("INSERT INTO orders (channel, amount, total) VALUES ('box_office', ?, ?)",
                            (total, total)).lastrowid
    conn.executemany("INSERT OR IGNORE INTO tickets (order_id, session_id, row_num, seat_num, price) "
                     "VALUES (?, ?, ?, ?, ?)", [(order_id, *t) for t in seats])


def session_view(s):
    """Сеанс для браузера: «киношный» день и минуты от его начала (00:10 = 1450)"""
    t = datetime.strptime(s["starts_at"], TIME_FMT)
    day = (t - DAY_SHIFT).date()
    start = t.hour * 60 + t.minute + (1440 if t.date() != day else 0)
    return {"id": str(s["id"]), "date": day.isoformat(), "start": start, "filmId": s["film_id"],
            "hallId": s["hall_id"], "format": s["format"], "price": s["price"]}
