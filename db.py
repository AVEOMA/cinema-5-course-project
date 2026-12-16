"""Подключение к базе SQLite. Вся база хранится в одном файле database/cinema5.db"""
import os
import sqlite3
from contextlib import contextmanager

from flask import g

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE, "database", "cinema5.db"))
SCHEMA_PATH = os.path.join(BASE, "database", "cinema5.sql")


def connect():
    # isolation_level=None: каждый запрос сохраняется сразу,
    # транзакции открываются явно через BEGIN
    conn = sqlite3.connect(DB_PATH, timeout=10, isolation_level=None)
    conn.row_factory = lambda cur, row: {c[0]: v for c, v in zip(cur.description, row)}
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Создаёт файл базы из database/cinema5.sql, если его ещё нет"""
    if os.path.exists(DB_PATH):
        return False
    conn = connect()
    try:
        conn.executescript(open(SCHEMA_PATH, encoding="utf8").read())
    except Exception:
        conn.close()
        os.remove(DB_PATH)
        raise
    conn.close()
    return True


def db():
    """Одно подключение на запрос, закрывается в close_db()"""
    if "db" not in g:
        g.db = connect()
    return g.db


def close_db(_exc=None):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


@contextmanager
def transaction():
    """Всё внутри блока сохраняется целиком или не сохраняется совсем.
    BEGIN IMMEDIATE сразу занимает базу на запись, поэтому два заказа
    записываются строго по очереди"""
    conn = db()
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")


def query(sql, params=()):
    """SELECT: список строк-словарей"""
    return db().execute(sql, params).fetchall()


def query_one(sql, params=()):
    return db().execute(sql, params).fetchone()
