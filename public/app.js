(function () {
  var $ = function (s) { return document.querySelector(s); };
  var money = function (n) { return "Rs " + Number(n).toLocaleString("en-PK"); };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  /* ---------- cart ---------- */
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem("yb_cart") || "[]"); } catch (e) { cart = []; }
  if (!Array.isArray(cart)) { cart = []; }

  function saveCart() {
    try { localStorage.setItem("yb_cart", JSON.stringify(cart)); } catch (e) {}
  }

  function addToCart(id, name, price) {
    var found = cart.filter(function (l) { return l.id === id; })[0];
    if (found) { found.qty = Math.min(50, found.qty + 1); found.price = price; }
    else { cart.push({ id: id, name: name, price: price, qty: 1 }); }
    saveCart();
    renderCart();
    var btn = $("#openCart");
    btn.animate([{ transform: "scale(1.12)" }, { transform: "scale(1)" }], { duration: 200 });
  }

  function renderCart() {
    var body = $("#cartBody");
    body.textContent = "";
    var total = 0, count = 0;
    if (cart.length === 0) {
      body.appendChild(el("p", "empty", "Your cart is empty. Add something tasty from the menu."));
    }
    cart.forEach(function (line, index) {
      total += line.price * line.qty;
      count += line.qty;
      var row = el("div", "line");
      row.appendChild(el("span", "ln", line.name));
      row.appendChild(el("span", "lp", money(line.price * line.qty)));
      var q = el("div", "qty");
      var minus = el("button", "", "\u2212");
      minus.type = "button";
      minus.setAttribute("aria-label", "Remove one " + line.name);
      var plus = el("button", "", "+");
      plus.type = "button";
      plus.setAttribute("aria-label", "Add one " + line.name);
      minus.onclick = function () {
        line.qty -= 1;
        if (line.qty < 1) { cart.splice(index, 1); }
        saveCart(); renderCart();
      };
      plus.onclick = function () { line.qty = Math.min(50, line.qty + 1); saveCart(); renderCart(); };
      q.appendChild(minus); q.appendChild(el("span", "", String(line.qty))); q.appendChild(plus);
      row.appendChild(q);
      body.appendChild(row);
    });
    $("#cartTotal").textContent = money(total);
    $("#cartCount").textContent = count;
    $("#placeBtn").disabled = cart.length === 0;
  }

  function openCart() {
    $("#scrim").hidden = false;
    $("#drawer").classList.add("open");
    $("#drawer").setAttribute("aria-hidden", "false");
  }
  function closeCart() {
    $("#scrim").hidden = true;
    $("#drawer").classList.remove("open");
    $("#drawer").setAttribute("aria-hidden", "true");
  }
  $("#openCart").onclick = openCart;
  $("#closeCart").onclick = closeCart;
  $("#scrim").onclick = closeCart;
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeCart(); } });

  /* ---------- deals and menu ---------- */
  function addButton(label, sub, id, name, price, extra) {
    var b = el("button", "add" + (extra ? " " + extra : ""));
    b.type = "button";
    b.textContent = label;
    if (sub) { var s = el("small", "", sub); b.appendChild(s); }
    b.setAttribute("aria-label", "Add " + name + " for " + money(price));
    b.onclick = function () { addToCart(id, name, price); };
    return b;
  }

  function renderDeals(deals) {
    var grid = $("#dealsGrid");
    grid.textContent = "";
    deals.forEach(function (deal) {
      var card = el("article", "deal");
      card.appendChild(el("h3", "", deal.name));
      var ul = el("ul");
      (deal.items || []).forEach(function (t) { ul.appendChild(el("li", "", t)); });
      card.appendChild(ul);
      var row = el("div", "row");
      row.appendChild(el("span", "price", money(deal.price)));
      row.appendChild(addButton("Add", "", deal.id, deal.name, deal.price, "pop"));
      card.appendChild(row);
      grid.appendChild(card);
    });
  }

  function renderMenu(menu) {
    var chips = $("#chips"), list = $("#menuList");
    chips.textContent = "";

    function showCat(cat) {
      Array.prototype.forEach.call(chips.children, function (b) {
        var on = b.getAttribute("data-id") === cat.id;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      list.textContent = "";
      var section = el("section", "cat");
      section.id = "cat-" + cat.id;
      section.appendChild(el("h3", "", cat.name));
      var box = el("div", "cat-box");
      var hasSizes = cat.items.some(function (i) { return i.sizes; });
      if (hasSizes) {
        var head = el("div", "size-head");
        head.appendChild(el("span", "", "Regular"));
        head.appendChild(el("span", "", "Jumbo"));
        box.appendChild(head);
      }
      cat.items.forEach(function (item) {
        var row = el("div", "item");
        row.appendChild(el("span", "item-name", item.name));
        var buy = el("div", "buy");
        if (item.sizes) {
          ["Regular", "Jumbo"].forEach(function (label) {
            var size = item.sizes.filter(function (s) { return s.label === label; })[0];
            if (size) {
              buy.appendChild(addButton(String(size.price), "", size.id, item.name + " (" + label + ")", size.price));
            } else {
              var gap = el("span");
              gap.style.minWidth = "76px";
              buy.appendChild(gap);
            }
          });
        } else {
          buy.appendChild(addButton(String(item.price), "", item.id, item.name, item.price));
        }
        row.appendChild(buy);
        box.appendChild(row);
      });
      section.appendChild(box);
      list.appendChild(section);
    }

    menu.forEach(function (cat) {
      var b = el("button", "", cat.name);
      b.type = "button";
      b.setAttribute("data-id", cat.id);
      b.onclick = function () { showCat(cat); };
      chips.appendChild(b);
    });
    if (menu.length) { showCat(menu[0]); }
  }

  /* ---------- order ---------- */
  function showMsg(node, text, kind) {
    node.textContent = text;
    node.className = "msg" + (kind ? " " + kind : "");
  }

  $("#orderForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var form = e.target, msg = $("#orderMsg"), btn = $("#placeBtn");
    var payload = {
      name: form.name.value, phone: form.phone.value, address: form.address.value, notes: form.notes.value,
      items: cart.map(function (l) { return { id: l.id, qty: l.qty }; })
    };
    btn.disabled = true;
    showMsg(msg, "Sending your order...", "");
    fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) { showMsg(msg, res.d.error || "Could not place order.", "err"); btn.disabled = false; return; }
        $("#doneText").textContent = "Order #" + res.d.id + " - total " + money(res.d.total) + ". We will call you shortly to confirm.";
        $("#done").hidden = false;
        cart = []; saveCart(); renderCart();
        form.notes.value = "";
        showMsg(msg, "", "");
      })
      .catch(function () { showMsg(msg, "No connection. Please try again or call us.", "err"); btn.disabled = cart.length === 0; });
  });
  $("#doneBtn").onclick = function () { $("#done").hidden = true; closeCart(); };

  /* ---------- contact ---------- */
  $("#contactForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var form = e.target, msg = $("#contactMsg");
    var payload = { name: form.name.value, contact: form.contact.value, message: form.message.value };
    showMsg(msg, "Sending...", "");
    fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) { showMsg(msg, res.d.error || "Could not send message.", "err"); return; }
        form.reset();
        showMsg(msg, "Thank you! Your message has been sent.", "ok");
      })
      .catch(function () { showMsg(msg, "No connection. Please try again.", "err"); });
  });

  /* ---------- start ---------- */
  renderCart();
  function getJson(url) { return fetch(url).then(function (r) { return r.json(); }); }
  getJson("/api/deals").then(renderDeals).catch(function () {});
  getJson("/api/menu").then(function (m) { renderMenu(m); }).catch(function () {
    $("#menuList").textContent = "Menu could not load. Please refresh or call us.";
  });
  getJson("/api/info").then(function (info) {
    document.querySelectorAll("[data-info]").forEach(function (n) {
      if (info[n.getAttribute("data-info")]) { n.textContent = info[n.getAttribute("data-info")]; }
    });
    var digits = String(info.phone || "").replace(/[^0-9]/g, "");
    if (digits) {
      var tel = "tel:+92" + digits.replace(/^0/, "");
      document.querySelectorAll("[data-tel]").forEach(function (n) { n.href = tel; });
    }
  }).catch(function () {});
})();
