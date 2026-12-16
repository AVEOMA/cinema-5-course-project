/* Корзина: список билетов, промокод, форма покупателя, оформление заказа через API */
renderHeader("cart");
renderFooter();

// Промокоды хранятся в базе, здесь только применённый: { code, discount }
let promo = Store.get("c5_promo", null);
if (!promo || typeof promo !== "object") promo = null;
const root = $("#cartRoot");
const buyer = Store.get("c5_buyer", { name: "", phone: "", email: "" });

function cartLines() {
  return Cart.items().map((it) => {
    const s = sessionById(it.sessionId);
    if (!s) return null;
    const film = filmById(s.filmId), hall = hallById(s.hallId);
    const seats = [...it.seats].sort((a, b) => { const [ar, as] = a.split("-").map(Number), [br, bs] = b.split("-").map(Number); return ar - br || as - bs; });
    return { it, s, film, hall, seats, expired: isPast(s), sum: seats.length * s.price };
  }).filter(Boolean).sort((a, b) => a.s.date.localeCompare(b.s.date) || a.s.start - b.s.start);
}

function totals(lines) {
  const live = lines.filter((l) => !l.expired);
  const count = live.reduce((n, l) => n + l.seats.length, 0);
  const sum = live.reduce((n, l) => n + l.sum, 0);
  const discount = promo ? Math.round(sum * promo.discount / 100) : 0;
  return { count, sum, discount, total: sum - discount };
}

function render() {
  const lines = cartLines();
  $("#cartHead").innerHTML = `<h1>Корзина</h1>`;
  if (!lines.length) {
    root.innerHTML = `<div class="empty" style="margin-bottom:40px">
      <i class="ph ph-shopping-bag"></i>
      <h3>В корзине пока пусто</h3>
      <p>Выберите фильм и сеанс, отметьте места на схеме зала, и билеты появятся здесь.</p>
      <a href="index.html" class="btn btn-primary">Открыть афишу</a>
    </div>`;
    return;
  }
  const t = totals(lines);
  root.innerHTML = `
  <div class="cart-layout">
    <div class="cart-list">
      ${lines.map((l) => `
      <article class="cart-item${l.expired ? " is-expired" : ""}">
        <a href="film.html?id=${l.film.id}"><img src="${img(l.film.id, "poster")}" alt=""></a>
        <div>
          <h2 class="ci-title"><a href="film.html?id=${l.film.id}">${esc(l.film.title)}</a></h2>
          <div class="ci-meta">
            <span><i class="ph ph-calendar-blank"></i>${dayHuman(l.s.date)}</span>
            <span><i class="ph ph-clock"></i>${fmtTime(l.s.start)}</span>
            <span><i class="ph ph-door"></i>${l.hall.name}, ${l.s.format}</span>
          </div>
          <div class="ci-seats">${l.seats.map((k) => { const [r, n] = k.split("-"); return `<span class="ci-seat">${r} ряд, ${n} место<button data-rm="${l.s.id}|${k}" aria-label="Убрать место ${n} в ряду ${r}"><i class="ph ph-x"></i></button></span>`; }).join("")}</div>
          ${l.expired ? `<p class="ci-expired">Сеанс уже начался, эти билеты не будут оплачены</p>` : ""}
        </div>
        <div class="ci-side">
          <span class="ci-sum">${rub(l.sum)}</span>
          <div class="ci-actions">
            ${l.expired ? "" : `<button class="icon-btn" data-edit="${l.s.id}" aria-label="Изменить места"><i class="ph ph-pencil-simple"></i></button>`}
            <button class="icon-btn" data-del="${l.s.id}" aria-label="Удалить сеанс из корзины"><i class="ph ph-trash"></i></button>
          </div>
        </div>
      </article>`).join("")}
      <button class="btn btn-ghost btn-sm" id="clearCart" style="align-self:flex-start"><i class="ph ph-trash"></i>Очистить корзину</button>
    </div>

    <aside class="summary">
      <h2>Ваш заказ</h2>
      <div class="sum-lines">
        <div class="sum-line"><span>${t.count} ${plural(t.count, "билет", "билета", "билетов")}</span><span class="tnum">${rub(t.sum)}</span></div>
        ${promo ? `<div class="sum-line is-discount"><span>Промокод ${esc(promo.code)}</span><span class="tnum">-${rub(t.discount)}</span></div>` : ""}
        <div class="sum-line"><span>Сервисный сбор</span><span>0 ₽</span></div>
        <div class="sum-line is-total"><span>Итого</span><span class="tnum">${rub(t.total)}</span></div>
      </div>

      <div class="field">
        <label for="promo">Промокод</label>
        <div class="promo">
          <input id="promo" value="${promo ? esc(promo.code) : ""}" autocomplete="off" ${promo ? "disabled" : ""}>
          <button class="btn btn-ghost btn-sm" id="promoBtn" style="height:46px">${promo ? "Убрать" : "Применить"}</button>
        </div>
        <span class="field-error" id="promoErr"></span>
        <span class="field-hint">Для демонстрации: CINEMA5 даёт скидку 10%</span>
      </div>

      <form class="form-stack" id="payForm" novalidate>
        <div class="field">
          <label for="name">Имя</label>
          <input id="name" name="name" autocomplete="name" value="${esc(buyer.name)}">
          <span class="field-error"></span>
        </div>
        <div class="field">
          <label for="phone">Телефон</label>
          <input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="+7 (900) 000-00-00" value="${esc(buyer.phone)}">
          <span class="field-error"></span>
        </div>
        <div class="field">
          <label for="email">Электронная почта</label>
          <input id="email" name="email" type="email" autocomplete="email" placeholder="name@mail.ru" value="${esc(buyer.email)}">
          <span class="field-error"></span>
          <span class="field-hint">Пришлём сюда электронные билеты</span>
        </div>
        <label class="check"><input type="checkbox" id="agree"> <span>Согласен с правилами посещения кинотеатра и обработкой персональных данных</span></label>
        <span class="field-error" id="agreeErr"></span>
        <button class="btn btn-primary btn-block" id="payBtn" type="submit" ${t.count ? "" : "disabled"}><i class="ph ph-credit-card"></i>Оплатить ${rub(t.total)}</button>
      </form>
    </aside>
  </div>`;
  bind();
}

function bind() {
  root.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { const [sid, k] = b.dataset.rm.split("|"); Cart.removeSeat(sid, k); render(); }));
  root.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { Cart.removeSession(b.dataset.del); render(); toast("Сеанс удалён из корзины"); }));
  root.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openSeatPicker(b.dataset.edit)));
  $("#clearCart").addEventListener("click", () => { Cart.clear(); promo = null; Store.set("c5_promo", null); render(); });

  $("#promoBtn").addEventListener("click", async () => {
    if (promo) { promo = null; Store.set("c5_promo", null); render(); return; }
    const code = $("#promo").value.trim();
    if (!code) { $("#promoErr").textContent = "Введите промокод"; return; }
    try {
      promo = await Api.get(`api/promo?code=${encodeURIComponent(code)}`);
    } catch (e) { $("#promoErr").textContent = e.message; return; }
    Store.set("c5_promo", promo); render(); toast(`Скидка ${promo.discount}% применена`);
  });

  // Сохраняем черновик формы, чтобы он не терялся при изменении корзины
  $("#payForm").addEventListener("input", (e) => {
    const f = e.currentTarget;
    Store.set("c5_buyer", { name: f.elements.name.value, phone: f.elements.phone.value, email: f.elements.email.value });
  });

  // Маска телефона
  const phone = $("#phone");
  phone.addEventListener("input", () => {
    let d = phone.value.replace(/\D/g, "");
    if (d.startsWith("8")) d = "7" + d.slice(1);
    if (!d.startsWith("7")) d = "7" + d;
    d = d.slice(0, 11);
    const p = d.slice(1);
    let out = "+7";
    if (p.length) out += " (" + p.slice(0, 3);
    if (p.length >= 3) out += ")";
    if (p.length > 3) out += " " + p.slice(3, 6);
    if (p.length > 6) out += "-" + p.slice(6, 8);
    if (p.length > 8) out += "-" + p.slice(8, 10);
    phone.value = out;
  });

  $("#payForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const checks = {
      name: (v) => v.trim().length >= 2 ? "" : "Укажите имя",
      phone: (v) => v.replace(/\D/g, "").length === 11 ? "" : "Введите номер полностью",
      email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "" : "Проверьте адрес почты"
    };
    let ok = true;
    Object.entries(checks).forEach(([name, fn]) => {
      const input = f.elements[name], err = fn(input.value);
      input.closest(".field").classList.toggle("has-error", !!err);
      input.closest(".field").querySelector(".field-error").textContent = err;
      if (err && ok) { input.focus(); ok = false; }
    });
    const agree = $("#agree").checked;
    $("#agreeErr").textContent = agree ? "" : "Нужно согласие с правилами";
    if (!ok || !agree) return;

    Store.set("c5_buyer", { name: f.elements.name.value.trim(), phone: f.elements.phone.value, email: f.elements.email.value.trim() });
    const btn = $("#payBtn");
    btn.classList.add("is-loading");
    btn.innerHTML = `<span class="spin"></span>Проводим оплату`;
    pay({ name: f.elements.name.value.trim(), phone: f.elements.phone.value, email: f.elements.email.value.trim() });
  });
}

async function pay(customer) {
  const lines = cartLines().filter((l) => !l.expired);
  const items = lines.map((l) => ({ sessionId: l.s.id, seats: l.seats }));
  let order;
  try {
    order = await Api.post("api/order", { customer, promo: promo && promo.code, items });
  } catch (e) {
    // Места успели купить: убираем их из корзины и показываем причину
    (e.data && e.data.taken || []).forEach((t) => Cart.removeSeat(t.sessionId, t.seat));
    if (e.data && e.data.error && /промокод/i.test(e.data.error)) { promo = null; Store.set("c5_promo", null); }
    render();
    toast(e.message);
    return;
  }
  Cart.clear(); promo = null; Store.set("c5_promo", null);

  const byId = Object.fromEntries(lines.map((l) => [l.s.id, l]));
  const tickets = order.tickets.map((t) => ({ l: byId[t.sessionId], k: t.seat, code: t.code }));
  const email = customer.email;
  $("#cartHead").innerHTML = "";
  root.innerHTML = `
  <div class="success">
    <div class="success-icon"><i class="ph ph-check"></i></div>
    <h1>Заказ № ${order.orderNo} оплачен</h1>
    <p>Билеты отправлены на ${esc(email)}. Покажите код билета на входе в зал.</p>
    <div class="tickets">${tickets.map(({ l, k, code }, i) => { const [r, n] = k.split("-"); return `
      <div class="ticket reveal" style="--i:${i % 6}">
        <div class="ticket-main">
          <img src="${img(l.film.id, "poster")}" alt="">
          <div>
            <h3>${esc(l.film.title)}</h3>
            <div class="ticket-grid">
              <div><small>Дата</small><b>${dayShort(l.s.date)}</b></div>
              <div><small>Начало</small><b>${fmtTime(l.s.start)}</b></div>
              <div><small>Зал</small><b>${l.hall.name.replace("Зал ", "")}</b></div>
              <div><small>Ряд, место</small><b>${r}, ${n}</b></div>
            </div>
          </div>
        </div>
        <div class="ticket-stub">
          <small>Код билета</small>
          <span class="ticket-code">${code}</span>
          <small>${rub(l.s.price)}</small>
        </div>
      </div>`; }).join("")}
    </div>
    <p style="margin-bottom:12px">Итого оплачено: <b>${rub(order.total)}</b></p>
    <a href="index.html" class="btn btn-primary">Вернуться к афише</a>
  </div>`;
  initReveal(root);
  window.scrollTo({ top: 0 });
}

document.addEventListener("cart:change", render);
render();
