"""Веб-приложение кинотеатра «Синема 5»: сервер на Flask.

Отдаёт страницы сайта из папки site и обрабатывает запросы к API:
  GET  /api/catalog          фильмы, залы, тарифы и сеансы на 7 дней
  GET  /api/seats?session=ID занятые места на сеансе
  GET  /api/promo?code=...   проверка промокода
  POST /api/order            оформление заказа
  GET  /api/db[/таблица]     просмотр содержимого базы (страница db.html)

Данные хранятся в базе SQLite: файл database/cinema5.db.
Запуск: python app.py, сайт откроется в браузере на http://localhost:8000
"""
import os
import re
import sqlite3
import sys
import threading
import webbrowser
from datetime import date, datetime, timedelta

# Flask лежит и в папке vendor, поэтому сайт запускается даже там, где не выполняли pip install
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), "vendor"))

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

from db import DB_PATH, close_db, db, init_db, query, query_one, transaction
from schedule import DAY_SHIFT, SALE_DAYS, TIME_FMT, ensure_schedule, session_view

MAX_SEATS = 8

app = Flask(__name__, static_folder="site", static_url_path="")
app.json.ensure_ascii = False
app.teardown_appcontext(close_db)


class ApiError(Exception):
    """Ошибка, о которой нужно сообщить пользователю"""
    def __init__(self, message, status=400, **extra):
        super().__init__(message)
        self.status, self.extra = status, extra


@app.errorhandler(ApiError)
def on_api_error(e):
    return jsonify(error=str(e), **e.extra), e.status


@app.errorhandler(sqlite3.OperationalError)
def on_db_error(e):
    app.logger.error("SQLite: %s", e)
    return jsonify(error="База данных недоступна"), 500


@app.errorhandler(Exception)
def on_unexpected(e):
    if isinstance(e, HTTPException):
        return e
    app.logger.exception(e)
    return jsonify(error="Внутренняя ошибка сервера"), 500


@app.after_request
def no_cache(resp):
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.get("/")
def index():
    return app.send_static_file("index.html")


# ---------------------------------------------------------------- каталог
@app.get("/api/catalog")
def catalog():
    days = ensure_schedule()
    films = query("SELECT * FROM films ORDER BY sort_order")
    genres = {}
    for r in query("SELECT fg.film_id, g.name FROM film_genres fg JOIN genres g ON g.id = fg.genre_id "
                   "ORDER BY fg.film_id, fg.position"):
        genres.setdefault(r["film_id"], []).append(r["name"])
    halls = query("SELECT * FROM halls ORDER BY id")
    prices = {r["code"]: r["amount"] for r in query("SELECT code, amount FROM tariffs")}
    first = datetime.combine(days[0], datetime.min.time()) + DAY_SHIFT
    sessions = query(
        "SELECT id, film_id, hall_id, starts_at, format, price FROM sessions "
        "WHERE starts_at >= ? AND starts_at < ? ORDER BY starts_at, hall_id",
        (first.strftime(TIME_FMT), (first + timedelta(days=SALE_DAYS)).strftime(TIME_FMT)))

    return jsonify(
        films=[{
            "id": f["id"], "title": f["title"], "original": f["original_title"], "year": f["year"],
            "country": f["country"], "age": f["age_rating"], "genres": genres.get(f["id"], []),
            "duration": f["duration"], "director": f["director"].split(", "), "cast": f["cast_list"].split(", "),
            "tagline": f["tagline"], "description": f["description"], "youtube": f["youtube_id"],
            "stills": f["stills_count"],
            "premiereOffset": max((date.fromisoformat(f["premiere_date"]) - days[0]).days, 0),
        } for f in films],
        halls=[{
            "id": h["id"], "name": h["name"], "rows": h["rows_count"], "seats": h["seats_per_row"],
            "threeD": bool(h["is_3d"]), "vip": bool(h["is_vip"]), "note": h["note"],
        } for h in halls],
        prices=prices,
        sessions=[session_view(s) for s in sessions],
    )


# ---------------------------------------------------------------- места
@app.get("/api/seats")
def seats():
    sid = request.args.get("session", type=int)
    if not sid:
        raise ApiError("Не указан сеанс")
    rows = query("SELECT row_num, seat_num FROM tickets WHERE session_id = ?", (sid,))
    return jsonify(taken=[f"{r['row_num']}-{r['seat_num']}" for r in rows])


# ---------------------------------------------------------------- промокод
def find_promo(code):
    """Процент скидки по действующему промокоду или None"""
    row = query_one("SELECT discount_percent FROM promo_codes WHERE code = ? AND is_active = 1 "
                    "AND (valid_until IS NULL OR valid_until >= ?)", (code, date.today().isoformat()))
    return row["discount_percent"] if row else None


@app.get("/api/promo")
def promo():
    code = request.args.get("code", "").strip().upper()
    if not code:
        raise ApiError("Введите промокод")
    discount = find_promo(code)
    if discount is None:
        raise ApiError("Такого промокода нет или срок его действия истёк", 404)
    return jsonify(code=code, discount=discount)


# ---------------------------------------------------------------- заказ
@app.post("/api/order")
def order():
    data = request.get_json(silent=True) or {}

    # Проверка покупателя
    c = data.get("customer") or {}
    name = str(c.get("name", "")).strip()
    phone = re.sub(r"\D", "", str(c.get("phone", "")))
    email = str(c.get("email", "")).strip()
    if not 2 <= len(name) <= 100:
        raise ApiError("Укажите имя")
    if len(phone) != 11:
        raise ApiError("Введите номер телефона полностью")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]{2,}", email):
        raise ApiError("Проверьте адрес почты")

    # Проверка сеансов и мест
    items = data.get("items")
    if not isinstance(items, list) or not items:
        raise ApiError("Корзина пуста")
    wanted = []  # (session_id, ряд, место, цена)
    now = datetime.now().strftime(TIME_FMT)
    for it in items:
        if not isinstance(it, dict):
            raise ApiError("Неверный формат корзины")
        try:
            sid = int(it.get("sessionId") or 0)
        except (TypeError, ValueError):
            raise ApiError("Сеанс не найден")
        s = query_one("SELECT s.id, s.price, s.starts_at > ? AS is_open, h.rows_count, h.seats_per_row "
                      "FROM sessions s JOIN halls h ON h.id = s.hall_id WHERE s.id = ?",
                      (now, sid))
        if not s:
            raise ApiError("Сеанс не найден")
        if not s["is_open"]:
            raise ApiError("Сеанс уже начался, продажа закрыта")
        seat_keys = list(dict.fromkeys(it.get("seats") or []))
        if not 1 <= len(seat_keys) <= MAX_SEATS:
            raise ApiError(f"На один сеанс можно купить от 1 до {MAX_SEATS} мест")
        for k in seat_keys:
            m = re.fullmatch(r"(\d{1,2})-(\d{1,2})", str(k))
            if not m:
                raise ApiError("Неверный формат места")
            row, seat = int(m[1]), int(m[2])
            if not (1 <= row <= s["rows_count"] and 1 <= seat <= s["seats_per_row"]):
                raise ApiError("Такого места нет в зале")
            # Цена берётся из базы, а не из запроса браузера
            wanted.append((s["id"], row, seat, s["price"]))

    # Сумма и скидка
    promo_code, percent = None, 0
    if data.get("promo"):
        promo_code = str(data["promo"]).strip().upper()
        percent = find_promo(promo_code)
        if percent is None:
            raise ApiError("Промокод больше не действует")
    amount = sum(w[3] for w in wanted)
    discount = round(amount * percent / 100)
    total = amount - discount

    # Запись в базу одной транзакцией
    try:
        with transaction() as conn:
            order_id = conn.execute(
                "INSERT INTO orders (channel, customer_name, phone, email, promo_code, amount, discount, total) "
                "VALUES ('online', ?, ?, ?, ?, ?, ?, ?)",
                (name, phone, email, promo_code, amount, discount, total)).lastrowid
            order_no = f"{order_id:06d}"
            tickets = []
            for i, (sid, row, seat, price) in enumerate(wanted, 1):
                code = f"{order_no}{i:02d}"
                # Уникальный ключ (session_id, row_num, seat_num) не даст продать место дважды
                conn.execute("INSERT INTO tickets (order_id, session_id, row_num, seat_num, price, code) "
                             "VALUES (?, ?, ?, ?, ?, ?)", (order_id, sid, row, seat, price, code))
                tickets.append({"code": code, "sessionId": str(sid), "seat": f"{row}-{seat}", "price": price})
    except sqlite3.IntegrityError as e:
        if "UNIQUE" not in str(e):
            raise
        raise ApiError("Некоторые места уже купили, выберите другие", 409, taken=taken_of(wanted))

    return jsonify(orderNo=order_no, amount=amount, discount=discount, total=total, tickets=tickets)


def taken_of(wanted):
    """Какие из запрошенных мест уже заняты"""
    return [{"sessionId": str(sid), "seat": f"{row}-{seat}"}
            for sid, row, seat, _ in wanted
            if query_one("SELECT 1 AS x FROM tickets WHERE session_id = ? AND row_num = ? AND seat_num = ?",
                         (sid, row, seat))]


# ---------------------------------------------------------------- просмотр базы
# Онлайн-заказы и их билеты показываются отдельно от продаж в кассе
ONLINE_ONLY = {"orders": "channel = 'online'", "tickets": "code IS NOT NULL"}


def table_names():
    return [r["name"] for r in query("SELECT name FROM sqlite_master WHERE type = 'table' "
                                     "AND name NOT LIKE 'sqlite_%' ORDER BY rowid")]


@app.get("/api/db")
def db_tables():
    tables = []
    for name in table_names():
        t = {"name": name, "rows": query_one(f"SELECT COUNT(*) AS n FROM {name}")["n"]}
        if name in ONLINE_ONLY:
            t["online"] = query_one(f"SELECT COUNT(*) AS n FROM {name} WHERE {ONLINE_ONLY[name]}")["n"]
        tables.append(t)
    return jsonify(file=DB_PATH, tables=tables)


@app.get("/api/db/<name>")
def db_rows(name):
    if name not in table_names():
        raise ApiError("Нет такой таблицы", 404)
    where = f"WHERE {ONLINE_ONLY[name]}" if request.args.get("online") == "1" and name in ONLINE_ONLY else ""
    limit = min(request.args.get("limit", 100, type=int), 500)
    cur = db().execute(f"SELECT * FROM {name} {where} ORDER BY rowid DESC LIMIT ?", (limit,))
    return jsonify(columns=[c[0] for c in cur.description], rows=[list(r.values()) for r in cur.fetchall()])


if __name__ == "__main__":
    # Файл базы создаётся при первом запуске, расписание на неделю готовится сразу,
    # чтобы первая страница открылась без задержки
    if init_db():
        print("Создана база данных", DB_PATH)
    with app.app_context():
        ensure_schedule()
    url = "http://localhost:8000"
    print(f"Синема 5: {url}  (база: {DB_PATH})")
    threading.Timer(1, webbrowser.open, (url,)).start()
    app.run(host="127.0.0.1", port=8000, debug=False, threaded=True)
