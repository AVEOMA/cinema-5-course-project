/* ==========================================================================
   Синема 5 — общая логика: загрузка данных из API, корзина, шапка/подвал, модальные окна
   ========================================================================== */

/* ---------- Хранилище (localStorage с защитой от ошибок) ---------- */
const Store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* хранилище недоступно */ }
  }
};

/* ---------- Утилиты ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rub = (n) => n.toLocaleString("ru-RU") + " ₽";
const pad = (n) => String(n).padStart(2, "0");
const fmtTime = (min) => pad(Math.floor(min / 60) % 24) + ":" + pad(min % 60);
const fmtDuration = (min) => `${Math.floor(min / 60)} ч ${pad(min % 60)} мин`;
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
};
const filmById = (id) => FILMS.find((f) => f.id === id);
const img = (id, name) => `assets/img/${id}/${name}.jpg`;

const WEEKDAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const WEEKDAYS_FULL = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function dateKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseKey(k) { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); }
function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function nowMinutes() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }

/** Подпись дня: «Сегодня», «Завтра» или день недели */
function dayLabel(key) {
  const d = parseKey(key), t = today();
  const diff = Math.round((d - t) / 86400000);
  if (diff === 0) return "Сегодня";
  if (diff === 1) return "Завтра";
  return WEEKDAYS_FULL[d.getDay()][0].toUpperCase() + WEEKDAYS_FULL[d.getDay()].slice(1);
}
function dayShort(key) { const d = parseKey(key); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; }
function dayHuman(key) {
  const d = parseKey(key), l = dayLabel(key);
  return (l === "Сегодня" || l === "Завтра" ? l : WEEKDAYS[d.getDay()]) + ", " + dayShort(key);
}

/** Дни, на которые открыта продажа билетов */
const SALE_DAYS = 7;
function saleDays() { const t = today(); return Array.from({ length: SALE_DAYS }, (_, i) => dateKey(addDays(t, i))); }

/** Дата начала проката фильма */
function premiereKey(film) { return dateKey(addDays(today(), film.premiereOffset || 0)); }
function isSoon(film) { return (film.premiereOffset || 0) > 0; }

/* ---------- Данные из базы (Flask + SQLite) ---------- */
let FILMS = [], HALLS = [], PRICE = {};
const SESSIONS = {};      // сеанс по id
const _byDay = {};        // сеансы по дате

const Api = {
  async request(url, opts) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({ error: "Сервер вернул некорректный ответ" }));
    if (!res.ok) throw Object.assign(new Error(data.error || "Ошибка сервера"), { status: res.status, data });
    return data;
  },
  get(url) { return this.request(url); },
  post(url, body) {
    return this.request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }
};

/** Загружает фильмы, залы, тарифы и сеансы на 7 дней одним запросом */
async function loadCatalog() {
  const d = await Api.get("api/catalog");
  FILMS = d.films;
  HALLS = d.halls;
  PRICE = d.prices;
  d.sessions.forEach((s) => {
    SESSIONS[s.id] = s;
    (_byDay[s.date] = _byDay[s.date] || []).push(s);
  });
}

const hallById = (id) => HALLS.find((h) => h.id === id);
function daySchedule(key) { return _byDay[key] || []; }
function sessionById(id) { return SESSIONS[id] || null; }
function filmSessions(filmId, key) { return daySchedule(key).filter((s) => s.filmId === filmId); }
function isPast(s) { return s.date < dateKey(today()) || (s.date === dateKey(today()) && s.start <= nowMinutes()); }

/** Занятые места берутся из таблицы tickets */
async function takenSeats(s) {
  const d = await Api.get(`api/seats?session=${encodeURIComponent(s.id)}`);
  return new Set(d.taken);
}

/* ---------- Корзина ---------- */
const Cart = {
  items() { return Store.get("c5_cart", []); },
  save(items) { Store.set("c5_cart", items); renderCartBadge(true); },
  /** Позиция корзины = один сеанс со списком мест */
  setSeats(sessionId, seats) {
    let items = this.items().filter((i) => i.sessionId !== sessionId);
    if (seats.length) items.push({ sessionId, seats, addedAt: Date.now() });
    this.save(items);
  },
  seatsFor(sessionId) { const it = this.items().find((i) => i.sessionId === sessionId); return it ? it.seats : []; },
  removeSeat(sessionId, seatKey) {
    const items = this.items().map((i) => i.sessionId === sessionId ? { ...i, seats: i.seats.filter((k) => k !== seatKey) } : i).filter((i) => i.seats.length);
    this.save(items);
  },
  removeSession(sessionId) { this.save(this.items().filter((i) => i.sessionId !== sessionId)); },
  clear() { this.save([]); },
  count() { return this.items().reduce((n, i) => { const s = sessionById(i.sessionId); return n + (s && !isPast(s) ? i.seats.length : 0); }, 0); }
};

/* ---------- Тема ---------- */
function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); }
(function initTheme() { applyTheme(Store.get("c5_theme", "dark")); })();
function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
  applyTheme(next); Store.set("c5_theme", next);
  const i = $("#themeBtn i"); if (i) i.className = next === "light" ? "ph ph-moon" : "ph ph-sun";
}

/* ---------- Шапка и подвал ---------- */
const NAV = [
  { href: "index.html", label: "Афиша", key: "home" },
  { href: "schedule.html", label: "Расписание", key: "schedule" },
  { href: "about.html", label: "Кинотеатр", key: "about" }
];

function renderHeader(active) {
  const links = NAV.map((n) => `<a href="${n.href}" class="${n.key === active ? "is-active" : ""}">${n.label}</a>`).join("");
  const theme = document.documentElement.getAttribute("data-theme");
  const html = `
  <header class="header">
    <div class="wrap header-in">
      <a href="index.html" class="logo" aria-label="Синема 5, на главную"><span class="logo-mark">5</span>Синема</a>
      <nav class="nav" aria-label="Основное меню">${links}</nav>
      <div class="header-tools">
        <span class="header-city"><i class="ph ph-map-pin"></i>Саранск</span>
        <button class="icon-btn" id="themeBtn" aria-label="Сменить тему"><i class="ph ${theme === "light" ? "ph-moon" : "ph-sun"}"></i></button>
        <a href="cart.html" class="icon-btn" aria-label="Корзина"><i class="ph ph-shopping-bag"></i><span class="cart-badge" id="cartBadge">0</span></a>
        <button class="icon-btn burger" id="burger" aria-label="Меню" aria-expanded="false"><i class="ph ph-list"></i></button>
      </div>
    </div>
  </header>
  <nav class="mobile-nav" id="mobileNav" aria-label="Мобильное меню">${links}<a href="cart.html" class="${active === "cart" ? "is-active" : ""}">Корзина</a></nav>`;
  document.body.insertAdjacentHTML("afterbegin", html);
  $("#themeBtn").addEventListener("click", toggleTheme);
  $("#burger").addEventListener("click", (e) => {
    const open = $("#mobileNav").classList.toggle("is-open");
    e.currentTarget.setAttribute("aria-expanded", open);
    e.currentTarget.querySelector("i").className = open ? "ph ph-x" : "ph ph-list";
  });
  renderCartBadge(false);
}

function renderCartBadge(bump) {
  const b = $("#cartBadge"); if (!b) return;
  const n = Cart.count();
  b.textContent = n;
  b.classList.toggle("is-on", n > 0);
  if (bump && n > 0) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
}

function renderFooter() {
  const html = `
  <footer class="footer">
    <div class="wrap">
      <div class="footer-in">
        <div>
          <a href="index.html" class="logo"><span class="logo-mark">5</span>Синема</a>
          <p>Кинотеатр на пять залов в Саранске.<br>Билеты онлайн без очередей.</p>
        </div>
        <div>
          <h4>Зрителям</h4>
          <ul>
            <li><a href="index.html">Афиша</a></li>
            <li><a href="schedule.html">Расписание</a></li>
            <li><a href="cart.html">Корзина</a></li>
          </ul>
        </div>
        <div>
          <h4>Кинотеатр</h4>
          <ul>
            <li><a href="about.html#halls">Залы</a></li>
            <li><a href="about.html#prices">Цены</a></li>
            <li><a href="about.html#contacts">Контакты</a></li>
            <li><a href="db.html">База данных</a></li>
          </ul>
        </div>
        <div>
          <h4>Контакты</h4>
          <ul>
            <li>г. Саранск</li>
            <li>Ежедневно 09:30 - 01:00</li>
            <li><a href="tel:+78342000000">+7 (8342) 00-00-00</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${new Date().getFullYear()} Кинотеатр «Синема 5»</span>
        <span>Данные о фильмах: TMDB</span>
      </div>
    </div>
  </footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  document.body.insertAdjacentHTML("beforeend", html);
}

/* ---------- Тост ---------- */
let _toastTimer;
function toast(text, link) {
  const t = $("#toast"); if (!t) return;
  t.innerHTML = `<span>${esc(text)}</span>${link ? `<a href="${link.href}">${esc(link.label)}</a>` : ""}`;
  t.classList.add("is-on");
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.remove("is-on"), 3600);
}

/* ---------- Модальные окна ---------- */
function openModal(cls, inner, onClose) {
  const m = document.createElement("div");
  m.className = "modal " + cls;
  m.setAttribute("role", "dialog");
  m.setAttribute("aria-modal", "true");
  m.innerHTML = `<div class="modal-box">${inner}<button class="icon-btn modal-close" aria-label="Закрыть"><i class="ph ph-x"></i></button></div>`;
  document.body.appendChild(m);
  document.body.style.overflow = "hidden";
  const prevFocus = document.activeElement;
  requestAnimationFrame(() => m.classList.add("is-open"));
  function close() {
    m.classList.remove("is-open");
    document.removeEventListener("keydown", onKey);
    document.body.style.overflow = "";
    if (onClose) onClose();
    setTimeout(() => m.remove(), 250);
    if (prevFocus && prevFocus.focus) prevFocus.focus();
  }
  function onKey(e) { if (e.key === "Escape") close(); }
  document.addEventListener("keydown", onKey);
  m.addEventListener("click", (e) => { if (e.target === m) close(); });
  m.querySelector(".modal-close").addEventListener("click", close);
  setTimeout(() => m.querySelector(".modal-close").focus(), 50);
  return { el: m, close };
}

/** Видеоплеер трейлера: локальный mp4, при ошибке — YouTube */
function trailerPlayer(film, autoplay) {
  return `<video controls ${autoplay ? "autoplay" : ""} playsinline preload="metadata" poster="${img(film.id, "hero")}"
    src="assets/video/${film.id}.mp4" data-yt="${film.youtube}"></video>`;
}
function bindTrailerFallback(root) {
  $$("video[data-yt]", root).forEach((v) => {
    v.addEventListener("error", () => {
      const f = document.createElement("iframe");
      f.src = `https://www.youtube.com/embed/${v.dataset.yt}?autoplay=1&rel=0`;
      f.allow = "autoplay; encrypted-media; fullscreen";
      f.allowFullscreen = true;
      v.replaceWith(f);
    }, { once: true });
  });
}
function openTrailer(film) {
  const m = openModal("modal-video", `<div class="trailer">${trailerPlayer(film, true)}</div>`);
  bindTrailerFallback(m.el);
}

/* ---------- Выбор мест ---------- */
const MAX_SEATS = 8;
async function openSeatPicker(sessionId) {
  const s = sessionById(sessionId);
  if (!s) return;
  if (isPast(s)) { toast("Этот сеанс уже начался"); return; }
  const film = filmById(s.filmId), hall = hallById(s.hallId);
  let taken;
  try { taken = await takenSeats(s); } catch (e) { toast("Не удалось загрузить схему зала: " + e.message); return; }
  let picked = new Set(Cart.seatsFor(s.id));
  const half = Math.ceil(hall.seats / 2);

  let rows = "";
  for (let r = 1; r <= hall.rows; r++) {
    let seats = "";
    for (let n = 1; n <= hall.seats; n++) {
      const k = `${r}-${n}`;
      if (!hall.vip && hall.seats > 12 && n === half + 1) seats += `<span class="seat-gap"></span>`;
      const isTaken = taken.has(k) && !picked.has(k);
      seats += `<button class="seat${hall.vip ? " is-vip" : ""}${isTaken ? " is-taken" : ""}${picked.has(k) ? " is-selected" : ""}"
        data-k="${k}" ${isTaken ? 'disabled aria-disabled="true"' : ""} aria-label="Ряд ${r}, место ${n}${isTaken ? ", занято" : ""}">${n}</button>`;
    }
    rows += `<div class="hall-row"><span class="row-num">${r}</span>${seats}<span class="row-num">${r}</span></div>`;
  }

  const inner = `
    <div class="seat-head">
      <img src="${img(film.id, "poster")}" alt="">
      <div>
        <h3>${esc(film.title)}</h3>
        <p>${dayHuman(s.date)}, ${fmtTime(s.start)}<br>${hall.name}, ${s.format}</p>
      </div>
    </div>
    <div class="seat-body">
      <div class="screen">Экран</div>
      <div class="hall">${rows}</div>
      <div class="legend">
        <span><i class="seat"></i>Свободно</span>
        <span><i class="seat is-selected"></i>Выбрано</span>
        <span><i class="seat is-taken"></i>Занято</span>
        <span>Цена места: <b>${rub(s.price)}</b></span>
      </div>
    </div>
    <div class="seat-foot">
      <div class="seat-picked" id="pickedList"></div>
      <div class="seat-total">
        <b id="pickedSum">0 ₽</b>
        <button class="btn btn-primary" id="toCart"><i class="ph ph-shopping-bag"></i>В корзину</button>
      </div>
    </div>`;
  const m = openModal("modal-seats", inner);
  const initial = new Set(picked);

  function sync() {
    const list = [...picked].sort((a, b) => { const [ar, as] = a.split("-").map(Number), [br, bs] = b.split("-").map(Number); return ar - br || as - bs; });
    $("#pickedList", m.el).innerHTML = list.length
      ? list.map((k) => { const [r, n] = k.split("-"); return `<span class="tag">${r} ряд, ${n} место</span>`; }).join("")
      : "Выберите места на схеме зала";
    $("#pickedSum", m.el).textContent = rub(list.length * s.price);
    const btn = $("#toCart", m.el);
    const changed = list.length !== initial.size || list.some((k) => !initial.has(k));
    btn.disabled = !changed && !list.length;
    btn.innerHTML = initial.size && !list.length ? `<i class="ph ph-trash"></i>Убрать из корзины` : `<i class="ph ph-shopping-bag"></i>${initial.size ? "Обновить корзину" : "В корзину"}`;
  }
  $$(".hall .seat", m.el).forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.k;
    if (picked.has(k)) picked.delete(k);
    else {
      if (picked.size >= MAX_SEATS) { toast(`Можно выбрать не больше ${MAX_SEATS} мест за раз`); return; }
      picked.add(k);
    }
    b.classList.toggle("is-selected");
    sync();
  }));
  $("#toCart", m.el).addEventListener("click", () => {
    Cart.setSeats(s.id, [...picked]);
    m.close();
    if (picked.size) toast(`${picked.size} ${plural(picked.size, "билет", "билета", "билетов")} в корзине`, { href: "cart.html", label: "Перейти" });
    else toast("Билеты убраны из корзины");
    document.dispatchEvent(new CustomEvent("cart:change"));
  });
  sync();
}

/* ---------- Общие фрагменты разметки ---------- */
function dateTabs(active, opts = {}) {
  return saleDays().map((k) => {
    const d = parseKey(k);
    const disabled = opts.from && k < opts.from;
    const we = d.getDay() === 0 || d.getDay() === 6;
    return `<button class="date-btn${k === active ? " is-active" : ""}${we ? " is-weekend" : ""}" data-date="${k}" ${disabled ? "disabled style=\"opacity:.35\"" : ""}>
      <span class="d1">${dayLabel(k) === "Сегодня" || dayLabel(k) === "Завтра" ? dayLabel(k) : d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3)}</span>
      <span class="d2">${dayLabel(k) === "Сегодня" || dayLabel(k) === "Завтра" ? d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3) : WEEKDAYS[d.getDay()]}</span>
    </button>`;
  }).join("");
}

function filmMeta(f) { return `${f.genres.slice(0, 2).join(", ")} · ${fmtDuration(f.duration)}`; }

/** Карточка-слот сеанса */
function slotHtml(s, opts = {}) {
  const hall = hallById(s.hallId);
  const cls = hall.vip ? " is-vip" : s.format === "3D" ? " is-3d" : "";
  return `<button class="slot${cls}" data-session="${s.id}" ${isPast(s) ? "disabled" : ""} aria-label="Сеанс в ${fmtTime(s.start)}, ${hall.name}, ${s.price} рублей">
    <b>${fmtTime(s.start)}</b>
    ${opts.hideHall ? "" : `<span>${hall.name.replace(" VIP", "")}</span>`}
    <span class="slot-price">${rub(s.price)}</span>
  </button>`;
}

/** Делегирование кликов по сеансам */
function bindSessionClicks(root) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-session]");
    if (b) { e.preventDefault(); openSeatPicker(b.dataset.session); }
  });
}

/* ---------- Появление при прокрутке ---------- */
function initReveal(root = document) {
  const els = $$(".reveal:not(.is-in)", root);
  if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("is-in")); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
  }, { rootMargin: "0px 0px -8% 0px" });
  els.forEach((e) => io.observe(e));
}

/* ---------- Запуск страницы ----------
   Сначала загружаем данные из базы, потом подключаем скрипт страницы */
function boot(pageScript) {
  loadCatalog().then(() => {
    const sc = document.createElement("script");
    sc.src = pageScript;
    document.body.appendChild(sc);
  }).catch((e) => {
    renderHeader("");
    renderFooter();
    const main = $("main");
    main.innerHTML = `<div class="wrap section"><div class="empty">
      <i class="ph ph-database"></i>
      <h3>Нет связи с базой данных</h3>
      <p>${esc(e.message === "Failed to fetch" ? "Сайт нужно открывать через сервер: выполните python app.py и перейдите на http://localhost:8000" : e.message)}</p>
      <button class="btn btn-primary" onclick="location.reload()">Обновить страницу</button>
    </div></div>`;
  });
}

/* Синхронизация бейджа корзины между вкладками */
window.addEventListener("storage", (e) => { if (e.key === "c5_cart") renderCartBadge(false); });
