/* Главная страница: hero-слайдер, афиша на выбранный день, «Скоро в кино» */
renderHeader("home");
renderFooter();

/* ---------- Hero ---------- */
const HERO_IDS = ["dune2", "master", "bladerunner", "interstellar"];
const heroFilms = HERO_IDS.map(filmById);
let heroIndex = 0, heroTimer;

function shortText(f) {
  const words = f.description.split(/\s+/);
  return words.length > 20 ? words.slice(0, 18).join(" ").replace(/[,.;:]$/, "") + "…" : f.description;
}

function renderHeroCopy(f) {
  $("#heroCopy").innerHTML = `
    <div class="hero-meta"><span class="tag">${f.age}</span><span>${f.genres.slice(0, 2).join(", ")}</span><span>${fmtDuration(f.duration)}</span></div>
    <h1 class="hero-title">${esc(f.title)}</h1>
    <p class="hero-text">${esc(shortText(f))}</p>
    <div class="hero-actions">
      <a href="film.html?id=${f.id}#sessions" class="btn btn-primary"><i class="ph ph-ticket"></i>Купить билет</a>
      <button class="btn btn-glass" data-trailer="${f.id}"><i class="ph-fill ph-play"></i>Трейлер</button>
    </div>`;
}

function setHero(i, user) {
  heroIndex = (i + heroFilms.length) % heroFilms.length;
  $$(".hero-slide").forEach((s, k) => s.classList.toggle("is-active", k === heroIndex));
  $$(".hero-thumb").forEach((t, k) => { t.classList.toggle("is-active", k === heroIndex); t.setAttribute("aria-selected", k === heroIndex); });
  const copy = $("#heroCopy");
  copy.classList.add("is-swapping");
  setTimeout(() => { renderHeroCopy(heroFilms[heroIndex]); copy.classList.remove("is-swapping"); }, user ? 180 : 350);
  restartHero();
}
function restartHero() {
  clearTimeout(heroTimer);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  heroTimer = setTimeout(() => setHero(heroIndex + 1), 8000);
}

$("#heroSlides").innerHTML = heroFilms.map((f, i) =>
  `<div class="hero-slide${i === 0 ? " is-active" : ""}">
    <img class="img-blur" src="${img(f.id, "hero")}" alt="" ${i === 0 ? "" : 'loading="lazy"'}>
    <img class="img-sharp" src="${img(f.id, "hero")}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
  </div>`).join("");
$("#heroThumbs").innerHTML = heroFilms.map((f, i) =>
  `<button class="hero-thumb${i === 0 ? " is-active" : ""}" role="tab" aria-selected="${i === 0}" aria-label="${esc(f.title)}" data-i="${i}"><img src="${img(f.id, "poster")}" alt=""></button>`).join("");
renderHeroCopy(heroFilms[0]);
restartHero();
$("#heroThumbs").addEventListener("click", (e) => { const b = e.target.closest(".hero-thumb"); if (b) setHero(+b.dataset.i, true); });
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-trailer]");
  if (t) { clearTimeout(heroTimer); openTrailer(filmById(t.dataset.trailer)); }
});

/* ---------- Афиша ---------- */
const state = { date: saleDays()[0], genre: "Все", q: "" };

function renderDates() {
  $("#dates").innerHTML = dateTabs(state.date);
  const l = dayLabel(state.date);
  $("#afishaTitle").textContent = l === "Сегодня" ? "Сегодня в кино" : l === "Завтра" ? "Завтра в кино" : `В кино ${dayShort(state.date)}`;
}

function renderGenres() {
  const all = new Set();
  FILMS.forEach((f) => f.genres.forEach((g) => all.add(g)));
  const top = ["Все", "фантастика", "драма", "боевик", "приключения", "мультфильм", "комедия", "фэнтези"].filter((g) => g === "Все" || all.has(g));
  $("#genres").innerHTML = top.map((g) => `<button class="chip${g === state.genre ? " is-active" : ""}" data-genre="${g}">${g[0].toUpperCase() + g.slice(1)}</button>`).join("");
}

let upcomingNote = "";
function cardHtml(f, i) {
  const ss = filmSessions(f.id, state.date);
  const upcoming = ss.filter((s) => !isPast(s));
  const shown = upcoming.slice(0, 5);
  const more = upcoming.length - shown.length;
  if (!upcoming.length) {
    // Сеансы на выбранный день закончились: предлагаем ближайший следующий день
    const next = saleDays().find((k) => k > state.date && filmSessions(f.id, k).length);
    const ns = next && filmSessions(f.id, next)[0];
    upcomingNote = ns ? `<a class="time-more" href="film.html?id=${f.id}&date=${next}#sessions">${dayLabel(next) === "Завтра" ? "Завтра" : dayShort(next)} с ${fmtTime(ns.start)}</a>` : "";
  } else upcomingNote = "";
  const times = shown.map((s) => `<button class="time" data-session="${s.id}" aria-label="Сеанс в ${fmtTime(s.start)}">${fmtTime(s.start)}${s.format === "3D" ? "<small>3D</small>" : ""}</button>`).join("");
  return `
    <article class="card reveal" style="--i:${i % 5}">
      <a class="card-poster" href="film.html?id=${f.id}">
        <img src="${img(f.id, "poster")}" alt="Постер фильма «${esc(f.title)}»" loading="lazy">
        <span class="card-age">${f.age}</span>
      </a>
      <div>
        <h3 class="card-title"><a href="film.html?id=${f.id}">${esc(f.title)}</a></h3>
        <p class="card-sub">${filmMeta(f)}</p>
      </div>
      <div class="times">${times || `<span class="card-sub" style="margin:0">Сеансы закончились</span>${upcomingNote}`}${more > 0 ? `<a class="time-more" href="film.html?id=${f.id}&date=${state.date}#sessions">ещё ${more}</a>` : ""}</div>
    </article>`;
}

function renderGrid() {
  const q = state.q.trim().toLowerCase();
  const films = FILMS
    .filter((f) => filmSessions(f.id, state.date).length)
    .filter((f) => state.genre === "Все" || f.genres.includes(state.genre))
    .filter((f) => !q || f.title.toLowerCase().includes(q) || (f.original || "").toLowerCase().includes(q))
    // Фильмы с оставшимися сеансами показываем первыми
    .sort((a, b) => (filmSessions(b.id, state.date).some((s) => !isPast(s)) ? 1 : 0) - (filmSessions(a.id, state.date).some((s) => !isPast(s)) ? 1 : 0));
  const grid = $("#grid");
  if (!films.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1">
      <i class="ph ph-film-slate"></i>
      <h3>Ничего не нашлось</h3>
      <p>Попробуйте другой жанр, день или измените запрос.</p>
      <button class="btn btn-ghost btn-sm" id="resetFilters">Сбросить фильтры</button>
    </div>`;
    $("#resetFilters").addEventListener("click", () => { state.genre = "Все"; state.q = ""; $("#search").value = ""; renderGenres(); renderGrid(); });
    return;
  }
  grid.innerHTML = films.map(cardHtml).join("");
  initReveal(grid);
}

$("#dates").addEventListener("click", (e) => {
  const b = e.target.closest(".date-btn"); if (!b) return;
  state.date = b.dataset.date; renderDates(); renderGrid();
});
$("#genres").addEventListener("click", (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  state.genre = b.dataset.genre; renderGenres(); renderGrid();
});
$("#search").addEventListener("input", (e) => { state.q = e.target.value; renderGrid(); });
bindSessionClicks($("#grid"));

renderDates();
renderGenres();
renderGrid();

/* ---------- Скоро в кино ---------- */
const soon = FILMS.filter(isSoon).sort((a, b) => a.premiereOffset - b.premiereOffset);
if (!soon.length) $("#soon").remove();
else {
  $("#soonRow").classList.toggle("is-pair", soon.length === 2);
  $("#soonRow").innerHTML = soon.map((f, i) => `
    <a class="soon-card reveal" style="--i:${i}" href="film.html?id=${f.id}">
      <img src="${img(f.id, i === 0 ? "hero" : "still1")}" alt="" loading="lazy">
      <div class="soon-body">
        <p class="soon-date">В кино с ${dayShort(premiereKey(f))}, предпродажа открыта</p>
        <h3 class="soon-title">${esc(f.title)}</h3>
      </div>
    </a>`).join("");
}

initReveal();
