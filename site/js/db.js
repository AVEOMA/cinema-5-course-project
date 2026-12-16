/* Страница «База данных»: просмотр таблиц файла cinema5.db */
renderHeader("");
renderFooter();

const TITLES = {
  halls: "Залы", films: "Фильмы", genres: "Жанры", film_genres: "Жанры фильмов", tariffs: "Тарифы",
  sessions: "Сеансы", promo_codes: "Промокоды", orders: "Заказы", tickets: "Билеты"
};
let tables = [], current = "orders";

async function loadTables() {
  const d = await Api.get("api/db");
  tables = d.tables;
  $("#dbFile").textContent = "Файл: " + d.file;
  $("#dbTabs").innerHTML = tables.map((t) =>
    `<button class="chip${t.name === current ? " is-active" : ""}" role="tab" aria-selected="${t.name === current}" data-t="${t.name}">${TITLES[t.name] || t.name}<span class="db-count">${t.online ?? t.rows}</span></button>`
  ).join("");
}

async function loadRows() {
  const t = tables.find((x) => x.name === current);
  const filtered = "online" in t;
  $("#dbOnlineWrap").hidden = !filtered;
  const online = filtered && $("#dbOnline").checked;
  const d = await Api.get(`api/db/${current}?online=${online ? 1 : 0}`);
  const total = online ? t.online : t.rows;
  $("#dbInfo").textContent = `${current}: ${total} ${plural(total, "запись", "записи", "записей")}` +
    (d.rows.length < total ? `, показаны последние ${d.rows.length}` : "");
  $("#dbTable").innerHTML = `<thead><tr>${d.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${d.rows.length ? d.rows.map((r) => `<tr>${r.map((v) =>
      `<td${v === null ? ' class="is-null"' : ""}>${v === null ? "NULL" : esc(String(v).length > 80 ? String(v).slice(0, 80) + "…" : v)}</td>`).join("")}</tr>`).join("")
    : `<tr><td colspan="${d.columns.length}" class="is-null">Записей пока нет. Оформите заказ в корзине, и он появится здесь.</td></tr>`}</tbody>`;
}

async function refresh() {
  try { await loadTables(); await loadRows(); }
  catch (e) { toast(e.message); }
}

$("#dbTabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-t]"); if (!b) return;
  current = b.dataset.t;
  $$("#dbTabs .chip").forEach((c) => { c.classList.toggle("is-active", c === b); c.setAttribute("aria-selected", c === b); });
  loadRows().catch((err) => toast(err.message));
});
$("#dbOnline").addEventListener("change", () => loadRows().catch((err) => toast(err.message)));
$("#dbReload").addEventListener("click", refresh);
refresh();
