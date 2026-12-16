/* Страница «Кинотеатр»: залы и цены из базы данных */
renderHeader("about");
renderFooter();

$("#hallsGrid").innerHTML = HALLS.map((h, i) => {
  const rows = Array.from({ length: h.rows }, () => `<div class="mini-row">${"<i></i>".repeat(h.seats)}</div>`).join("");
  return `<article class="hall-card reveal" style="--i:${i}">
    <h3>${h.name}${h.threeD ? '<span class="tag">3D</span>' : ""}</h3>
    <p>${h.note}</p>
    <div class="mini-hall${h.vip ? " is-vip" : ""}" aria-hidden="true">${rows}</div>
    <div class="hall-stats">
      <div><b>${h.rows * h.seats}</b><span>мест</span></div>
      <div><b>${h.rows}</b><span>${plural(h.rows, "ряд", "ряда", "рядов")}</span></div>
    </div>
  </article>`;
}).join("");

$("#pricesGrid").innerHTML = [
  ["Утро", "до 12:00", PRICE.morning],
  ["День", "12:00 - 17:00", PRICE.day],
  ["Вечер", "после 17:00", PRICE.evening]
].map(([t, when, p], i) => `<div class="price-col reveal${i === 2 ? " is-accent" : ""}" style="--i:${i}">
  <h3>${t}, ${when}</h3>
  <div class="val">от ${p} <small>₽</small></div>
  <p>${["Лучшее время для семейного похода в кино", "Будние дни после обеда, самые свободные залы", "Премьерные вечерние сеансы"][i]}</p>
</div>`).join("") + `<p class="prices-note" style="grid-column:1/-1">Надбавки: выходные +${PRICE.weekend} ₽, 3D +${PRICE.threeD} ₽, VIP-зал +${PRICE.vip} ₽ к цене билета.</p>`;

initReveal();
