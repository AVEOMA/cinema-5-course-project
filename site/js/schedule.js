/* Страница расписания: фильтры по дню, времени, формату; вид «по фильмам» и «по времени» */
renderHeader("schedule");
renderFooter();

const st = { date: saleDays()[0], time: "all", format: "all", view: Store.get("c5_view", "films") };

function matches(s) {
  const h = hallById(s.hallId);
  if (st.time === "morning" && s.start >= 12 * 60) return false;
  if (st.time === "day" && (s.start < 12 * 60 || s.start >= 17 * 60)) return false;
  if (st.time === "evening" && s.start < 17 * 60) return false;
  if (st.format === "VIP" && !h.vip) return false;
  if ((st.format === "2D" || st.format === "3D") && (s.format !== st.format || h.vip)) return false;
  return true;
}

function emptyState() {
  return `<div class="empty" style="margin-top:28px">
    <i class="ph ph-calendar-x"></i>
    <h3>Сеансов не найдено</h3>
    <p>Под выбранные условия ничего не подходит. Попробуйте другое время или формат.</p>
    <button class="btn btn-ghost btn-sm" id="reset">Сбросить фильтры</button>
  </div>`;
}

function render() {
  $("#dates").innerHTML = dateTabs(st.date);
  $$("#timeFilter .chip").forEach((b) => b.classList.toggle("is-active", b.dataset.t === st.time));
  $$("#formatFilter button").forEach((b) => b.classList.toggle("is-active", b.dataset.f === st.format));
  $$("#viewToggle button").forEach((b) => b.classList.toggle("is-active", b.dataset.v === st.view));

  const sessions = daySchedule(st.date).filter(matches);
  const list = $("#list");
  if (!sessions.length) {
    list.innerHTML = emptyState();
    $("#reset").addEventListener("click", () => { st.time = "all"; st.format = "all"; render(); });
    return;
  }

  if (st.view === "time") {
    list.innerHTML = `<div class="timeline">${sessions.map((s) => {
      const f = filmById(s.filmId), h = hallById(s.hallId);
      return `<div class="tl-row${isPast(s) ? " is-past" : ""}">
        <span class="tl-time">${fmtTime(s.start)}</span>
        <a class="tl-poster" href="film.html?id=${f.id}"><img src="${img(f.id, "poster")}" alt="" loading="lazy"></a>
        <div>
          <div class="tl-title"><a href="film.html?id=${f.id}">${esc(f.title)}</a></div>
          <div class="tl-sub">${h.name}, ${s.format}, ${f.age}, до ${fmtTime(s.start + f.duration)}</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-session="${s.id}" ${isPast(s) ? "disabled" : ""}>${rub(s.price)}</button>
      </div>`;
    }).join("")}</div>`;
    return;
  }

  // По фильмам
  const byFilm = {};
  sessions.forEach((s) => (byFilm[s.filmId] = byFilm[s.filmId] || []).push(s));
  const ids = Object.keys(byFilm).sort((a, b) => {
    // Сначала фильмы, у которых остались сеансы, затем по ближайшему сеансу
    const na = byFilm[a].find((s) => !isPast(s)), nb = byFilm[b].find((s) => !isPast(s));
    if (!!na !== !!nb) return na ? -1 : 1;
    return (na || byFilm[a][0]).start - (nb || byFilm[b][0]).start;
  });
  list.innerHTML = `<div class="sched-list">${ids.map((id, i) => {
    const f = filmById(id);
    return `<article class="sched-row reveal" style="--i:${i % 4}">
      <a class="sched-poster" href="film.html?id=${f.id}"><img src="${img(f.id, "poster")}" alt="Постер фильма «${esc(f.title)}»" loading="lazy"></a>
      <div class="sched-info">
        <h2 class="sched-title"><a href="film.html?id=${f.id}">${esc(f.title)}</a><span class="tag">${f.age}</span>${premiereKey(f) === st.date && isSoon(f) ? `<span class="tag" style="color:var(--accent-text)">Премьера</span>` : ""}</h2>
        <p class="sched-meta">${filmMeta(f)}</p>
        <div class="slots">${byFilm[id].map((s) => slotHtml(s)).join("")}</div>
      </div>
    </article>`;
  }).join("")}</div>`;
  initReveal(list);
}

$("#dates").addEventListener("click", (e) => { const b = e.target.closest(".date-btn"); if (b) { st.date = b.dataset.date; render(); } });
$("#timeFilter").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) { st.time = b.dataset.t; render(); } });
$("#formatFilter").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { st.format = b.dataset.f; render(); } });
$("#viewToggle").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { st.view = b.dataset.v; Store.set("c5_view", st.view); render(); } });
bindSessionClicks($("#list"));
render();
