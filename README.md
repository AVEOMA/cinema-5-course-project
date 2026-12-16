<div align="center">

# 🎬 СИНЕМА 5

**Веб-приложение кинотеатра с системой заказа билетов**

![Python](https://img.shields.io/badge/Python-3.9%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-000000?style=for-the-badge&logo=flask&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

[О проекте](#-о-проекте) · [Запуск](#-быстрый-запуск) · [Структура](#-структура-проекта) · [API](#-api) · [База данных](#-база-данных)

</div>

---

## 🍿 О проекте

**Синема 5** — сайт кинотеатра с каталогом фильмов, расписанием сеансов и системой оформления заказов. Клиентская часть реализована на HTML, CSS и JavaScript, серверная — на Python с использованием Flask. Данные хранятся в SQLite.

### Возможности

- 🎞️ Каталог фильмов, постеры, кадры и трейлеры.
- 📅 Формирование расписания на 7 дней вперёд.
- 💺 Выбор мест и оформление заказов.
- 🎟️ Работа с промокодами.
- 💾 Сохранение заказов и билетов в базе данных.
- 📊 Просмотр содержимого базы данных через веб-интерфейс.

## 🛠 Технологии

| Компонент | Технологии |
| :--- | :--- |
| Frontend | HTML, CSS, JavaScript |
| Backend | Python 3.9+, Flask |
| Database | SQLite |

## 🚀 Быстрый запуск

Для запуска необходим **Python 3.9 или новее**. Flask и его зависимости уже находятся в папке `vendor/`.

1. Откройте терминал в корневой папке проекта.
2. Выполните команду:

   ```bash
   python app.py
   ```

3. Сайт автоматически откроется в браузере: **[localhost:8000](http://localhost:8000)**.

> [!TIP]
> Для остановки сервера нажмите `Ctrl+C` в терминале.

## 📁 Структура проекта

```text
.
├── app.py                 # Сервер Flask и API
├── schedule.py            # Расписание сеансов
├── db.py                  # Подключение к БД и транзакции
├── database/
│   ├── cinema5.sql        # Схема и начальные данные
│   └── cinema5.db         # Создаётся при первом запуске
├── site/                  # Страницы, стили, JS и медиаматериалы
└── vendor/                # Flask и его зависимости
```

## 🔌 API

| Эндпоинт | Назначение |
| :--- | :--- |
| `/api/catalog` | Каталог |
| `/api/seats` | Места |
| `/api/promo` | Промокоды |
| `/api/order` | Заказы |
| `/api/db` | Данные БД |

## 🗄 База данных

База данных хранится в файле `database/cinema5.db`. При первом запуске она автоматически создаётся из скрипта `database/cinema5.sql`.

Каждый заказ сразу сохраняется в таблицах `orders` и `tickets`.

### Просмотр данных

- Через страницу **[База данных](http://localhost:8000/db.html)** — ссылка также доступна в подвале сайта.
- Через [DB Browser for SQLite](https://sqlitebrowser.org/) или другую программу для работы с SQLite.

### Сброс заказов

1. Остановите сервер.
2. Удалите файл `database/cinema5.db`.
3. Запустите `python app.py` повторно — база создастся заново.

> [!WARNING]
> Удаление файла базы данных приведёт к потере сохранённых заказов и других изменений в БД.

---

<div align="center">

**🎬 Синема 5** · HTML / CSS / JS · Python / Flask · SQLite

</div>
