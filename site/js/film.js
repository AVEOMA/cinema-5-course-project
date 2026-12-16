/* Страница фильма: описание, сеансы, трейлер, кадры, похожие фильмы */
renderHeader("home");
renderFooter();

const params = new URLSearchParams(location.search);
const film = filmById(params.get("id"));
const root = $("#film");

if (!film) {
  root.innerHTML = `<div class="wrap section"><div class="empty">
    <i class="ph ph-film-slash"></i>
    <h3>Фильм не найден</h3>
    <p>Возможно, он уже сошёл с экранов. Посмотрите, что идёт сейчас.</p>
    <a href="index.html" class="btn btn-primary">Открыть афишу</a>
  </div></div>`;
} else {
  renderFilm();
}

function renderFilm() {
  document.title = `${film.title} | Синема 5`;
  const days = saleDays().filter((k) => filmSessions(film.id, k).length);
  const wanted = params.get("date");
  let date = days.includes(wanted) ? wanted : (days.find((k) => filmSessions(film.id, k).some((s) => !isPast(s))) || days[0]);

  const facts = [
    ["Режиссёр", film.director.join(", ")],
    ["В ролях", film.cast.join(", ")],
    ["Жанр", film.genres.join(", ")],
    ["Страна", film.country],
    ["Год", film.year],
    ["Длительность", `${fmtDuration(film.duration)} (${film.duration} мин)`],
    ["Возраст", film.age]
  ];
  if (isSoon(film)) facts.splice(4, 0, ["Премьера", `${dayShort(premiereKey(film))}`]);

  const stills = Array.from({ length: film.stills }, (_, i) => img(film.id, "still" + (i + 1)));
  const related = FILMS.filter((f) => f.id !== film.id)
    .map((f) => ({ f, score: f.genres.filter((g) => film.genres.includes(g)).length }))
    .sort((a, b) => b.score - a.score).slice(0, 5).map((x) => x.f);

  root.innerHTML = `
  <section class="film-hero">
    <div class="film-hero-bg"><img class="img-blur" src="${img(film.id, "hero")}" alt=""><img class="img-sharp" src="${img(film.id, "hero")}" alt="" fetchpriority="high"></div>
    <div class="wrap film-hero-in">
      <div class="film-poster"><img src="${img(film.id, "poster")}" alt="Постер фильма «${esc(film.title)}»"></div>
      <div class="film-head">
        <a href="index.html" class="back-link"><i class="ph ph-arrow-left"></i>Афиша</a>
        <h1>${esc(film.title)}</h1>
        <p class="film-orig">${film.original ? esc(film.original) + ", " : ""}${film.year}</p>
        <div class="film-tags">
          <span class="tag">${film.age}</span>
          <span class="tag">${fmtDuration(film.duration)}</span>
          ${film.genres.map((g) => `<span class="tag">${g}</span>`).join("")}
          ${isSoon(film) ? `<span class="tag">В кино с ${dayShort(premiereKey(film))}</span>` : ""}
        </div>
        ${film.tagline ? `<p class="film-tagline">${esc(film.tagline)}</p>` : ""}
        <div class="film-actions">
          <a href="#sessions" class="btn btn-primary"><i class="ph ph-ticket"></i>Выбрать сеанс</a>
          <a href="#trailer" class="btn btn-glass" id="playTop"><i class="ph-fill ph-play"></i>Трейлер</a>
        </div>
      </div>
    </div>
  </section>

  <div class="wrap">
    <div class="film-body">
      <div>
        <p class="film-desc">${esc(film.description)}</p>
        <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      </div>
      <aside class="sessions-panel" id="sessions" aria-label="Сеансы">
        <h2>Сеансы</h2>
        <div class="dates" id="fDates"></div>
        <div id="fSlots"></div>
        <p class="panel-note"><i class="ph ph-info"></i>Нажмите на время, чтобы выбрать места</p>
      </aside>
    </div>

    <section class="section" id="trailer" style="padding-bottom:0">
      <div class="section-head"><h2 class="section-title">Трейлер</h2></div>
      <div class="trailer reveal" id="trailerBox">
        <button class="trailer-cover" id="trailerCover" aria-label="Смотреть трейлер">
          <img src="${img(film.id, "hero")}" alt="" loading="lazy">
          <span class="play"><i class="ph-fill ph-play"></i></span>
          <span class="trailer-label">${esc(film.title)}, официальный трейлер</span>
        </button>
      </div>
    </section>

    <section class="section" id="stills" style="padding-bottom:0">
      <div class="section-head"><h2 class="section-title">Кадры из фильма</h2></div>
      <div class="stills" data-n="${stills.length}">${stills.map((src, i) => `<button class="still reveal" style="--i:${i}" data-i="${i}" aria-label="Открыть кадр ${i + 1}"><img src="${src}" alt="Кадр из фильма «${esc(film.title)}»" loading="lazy"></button>`).join("")}</div>
    </section>

    <section class="section">
      <div class="section-head"><h2 class="section-title">Похожие фильмы</h2></div>
      <div class="related">${related.map((f, i) => `
        <article class="card reveal" style="--i:${i}">
          <a class="card-poster" href="film.html?id=${f.id}"><img src="${img(f.id, "poster")}" alt="Постер фильма «${esc(f.title)}»" loading="lazy"><span class="card-age">${f.age}</span></a>
          <div><h3 class="card-title"><a href="film.html?id=${f.id}">${esc(f.title)}</a></h3><p class="card-sub">${filmMeta(f)}</p></div>
        </article>`).join("")}
      </div>
    </section>
  </div>`;

  /* Сеансы */
  function renderSessions() {
    $("#fDates").innerHTML = dateTabs(date, { from: premiereKey(film) });
    $$("#fDates .date-btn").forEach((b) => { if (!days.includes(b.dataset.date)) { b.disabled = true; b.style.opacity = ".35"; } });
    const ss = filmSessions(film.id, date);
    if (!ss.length) {
      $("#fSlots").innerHTML = `<div class="empty" style="padding:32px 16px"><i class="ph ph-calendar-x"></i><p>На этот день сеансов нет</p></div>`;
      return;
    }
    const groups = {};
    ss.forEach((s) => {
      const h = hallById(s.hallId);
      const g = h.vip ? "VIP-зал" : s.format === "3D" ? "3D" : "2D";
      (groups[g] = groups[g] || []).push(s);
    });
    const order = ["2D", "3D", "VIP-зал"];
    $("#fSlots").innerHTML = order.filter((g) => groups[g]).map((g) => `
      <div class="panel-group">
        <h3>${g}</h3>
        <div class="slots">${groups[g].map((s) => slotHtml(s)).join("")}</div>
      </div>`).join("") + (ss.every(isPast) ? `<p class="panel-note"><i class="ph ph-clock"></i>Сеансы на сегодня закончились, выберите другой день</p>` : "");
  }
  $("#fDates").addEventListener("click", (e) => {
    const b = e.target.closest(".date-btn"); if (!b || b.disabled) return;
    date = b.dataset.date; renderSessions();
  });
  bindSessionClicks($("#fSlots"));
  renderSessions();

  /* Трейлер */
  function playInline() {
    const box = $("#trailerBox");
    if (box.querySelector("video, iframe")) return;
    box.innerHTML = trailerPlayer(film, true);
    bindTrailerFallback(box);
  }
  $("#trailerCover").addEventListener("click", playInline);
  $("#playTop").addEventListener("click", () => setTimeout(playInline, 350));

  /* Кадры: лайтбокс */
  $(".stills").addEventListener("click", (e) => {
    const b = e.target.closest(".still"); if (!b) return;
    let i = +b.dataset.i;
    const m = openModal("lightbox", `
      <img id="lbImg" src="${stills[i]}" alt="Кадр из фильма">
      <button class="icon-btn lb-nav lb-prev" aria-label="Предыдущий кадр"><i class="ph ph-caret-left"></i></button>
      <button class="icon-btn lb-nav lb-next" aria-label="Следующий кадр"><i class="ph ph-caret-right"></i></button>
      <p class="lb-count" id="lbCount"></p>`);
    const show = (n) => { i = (n + stills.length) % stills.length; $("#lbImg", m.el).src = stills[i]; $("#lbCount", m.el).textContent = `${i + 1} из ${stills.length}`; };
    $(".lb-prev", m.el).addEventListener("click", () => show(i - 1));
    $(".lb-next", m.el).addEventListener("click", () => show(i + 1));
    const onKey = (ev) => { if (ev.key === "ArrowLeft") show(i - 1); if (ev.key === "ArrowRight") show(i + 1); };
    document.addEventListener("keydown", onKey);
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { document.removeEventListener("keydown", onKey); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
    show(i);
  });

  initReveal();
  if (location.hash === "#sessions") setTimeout(() => $("#sessions").scrollIntoView({ block: "start" }), 50);
}
