(function () {
  var $ = function (s) { return document.querySelector(s); };
  var money = function (n) { return "Rs " + Number(n).toLocaleString("en-PK"); };
  var password = "";
  var tab = "orders";
  var timer = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) { node.className = cls; }
    if (text !== undefined) { node.textContent = text; }
    return node;
  }

  function api(method, url, body) {
    var opts = { method: method, headers: { "x-admin-password": password } };
    if (body) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    return fetch(url, opts).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) { var err = new Error(d.error || "Request failed"); err.status = r.status; throw err; }
        return d;
      });
    });
  }

  function say(text, kind) {
    var m = $("#appMsg");
    m.textContent = text;
    m.className = "msg" + (kind ? " " + kind : "");
    if (kind === "ok") { setTimeout(function () { if (m.textContent === text) { m.textContent = ""; } }, 2500); }
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  }

  /* ---------- login ---------- */
  function enter() {
    $("#loginView").hidden = true;
    $("#appView").hidden = false;
    show("orders");
  }

  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    password = $("#pw").value;
    $("#loginMsg").textContent = "";
    api("GET", "/api/admin/orders").then(function () {
      try { sessionStorage.setItem("yb_admin", password); } catch (x) {}
      enter();
    }).catch(function (err) {
      $("#loginMsg").textContent = err.message;
    });
  });

  $("#logout").onclick = function () {
    try { sessionStorage.removeItem("yb_admin"); } catch (x) {}
    clearInterval(timer);
    location.reload();
  };

  /* ---------- tabs ---------- */
  $("#tabs").addEventListener("click", function (e) {
    var t = e.target.getAttribute && e.target.getAttribute("data-tab");
    if (t) { show(t); }
  });

  function show(name) {
    tab = name;
    document.querySelectorAll("#tabs button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-tab") === name);
    });
    clearInterval(timer);
    say("", "");
    if (name === "orders") { loadOrders(); timer = setInterval(loadOrders, 30000); }
    if (name === "messages") { loadMessages(); }
    if (name === "prices") { loadPrices(); }
  }

  function handleError(err) {
    if (err.status === 401) { location.reload(); return; }
    say(err.message, "err");
  }

  /* ---------- orders ---------- */
  function loadOrders() {
    api("GET", "/api/admin/orders").then(function (orders) {
      if (tab !== "orders") { return; }
      var panel = $("#panel");
      panel.textContent = "";
      if (orders.length === 0) { panel.appendChild(el("p", "muted", "No orders yet. New orders appear here automatically.")); return; }
      orders.forEach(function (o) {
        var card = el("article", "card order");
        var head = el("header");
        head.appendChild(el("h3", "", "Order #" + o.id + "  -  " + money(o.total)));
        var right = el("div");
        right.appendChild(el("span", "tag " + o.status, o.status));
        head.appendChild(right);
        card.appendChild(head);
        card.appendChild(el("p", "meta", fmtDate(o.createdAt)));
        var who = el("p", "meta");
        who.appendChild(document.createTextNode(o.name + "  |  "));
        var call = el("a", "", o.phone);
        call.href = "tel:" + o.phone;
        who.appendChild(call);
        card.appendChild(who);
        card.appendChild(el("p", "meta", "Address: " + o.address));
        if (o.notes) { card.appendChild(el("p", "meta", "Notes: " + o.notes)); }
        var ul = el("ul");
        o.items.forEach(function (l) { ul.appendChild(el("li", "", l.qty + " x " + l.name + "  (" + money(l.price * l.qty) + ")")); });
        card.appendChild(ul);

        var sel = el("select");
        sel.setAttribute("aria-label", "Status of order " + o.id);
        ["new", "preparing", "delivered", "cancelled"].forEach(function (s) {
          var opt = el("option", "", s);
          opt.value = s;
          if (s === o.status) { opt.selected = true; }
          sel.appendChild(opt);
        });
        sel.onchange = function () {
          api("POST", "/api/admin/orders/" + o.id + "/status", { status: sel.value })
            .then(function () { say("Order #" + o.id + " updated.", "ok"); loadOrders(); })
            .catch(handleError);
        };
        card.appendChild(sel);
        panel.appendChild(card);
      });
    }).catch(handleError);
  }

  /* ---------- messages ---------- */
  function loadMessages() {
    api("GET", "/api/admin/messages").then(function (list) {
      var panel = $("#panel");
      panel.textContent = "";
      if (list.length === 0) { panel.appendChild(el("p", "muted", "No messages yet.")); return; }
      list.forEach(function (m) {
        var card = el("article", "card order");
        var head = el("header");
        head.appendChild(el("h3", "", m.name));
        head.appendChild(el("span", "meta", fmtDate(m.createdAt)));
        card.appendChild(head);
        card.appendChild(el("p", "meta", "Contact: " + m.contact));
        var body = el("p", "", m.message);
        body.style.whiteSpace = "pre-wrap";
        card.appendChild(body);
        panel.appendChild(card);
      });
    }).catch(handleError);
  }

  /* ---------- prices ---------- */
  function priceRow(label, id, price) {
    var row = el("div", "prow");
    row.appendChild(el("span", "", label));
    var right = el("div");
    right.style.display = "flex";
    right.style.gap = "8px";
    var input = el("input");
    input.type = "number";
    input.min = "1";
    input.max = "100000";
    input.value = price;
    input.setAttribute("aria-label", "Price for " + label);
    var save = el("button", "btn btn-gold save", "Save");
    save.type = "button";
    save.onclick = function () {
      api("POST", "/api/admin/price/" + id, { price: input.value })
        .then(function () { say(label + " is now " + money(input.value) + ".", "ok"); })
        .catch(handleError);
    };
    right.appendChild(input);
    right.appendChild(save);
    row.appendChild(right);
    return row;
  }

  function loadPrices() {
    Promise.all([fetch("/api/menu").then(function (r) { return r.json(); }), fetch("/api/deals").then(function (r) { return r.json(); })])
      .then(function (res) {
        var panel = $("#panel");
        panel.textContent = "";
        var deals = el("section");
        deals.appendChild(el("h3", "pcat", "Family Deals"));
        res[1].forEach(function (d) { deals.appendChild(priceRow(d.name, d.id, d.price)); });
        panel.appendChild(deals);
        res[0].forEach(function (cat) {
          var s = el("section");
          s.appendChild(el("h3", "pcat", cat.name));
          cat.items.forEach(function (item) {
            if (item.sizes) {
              item.sizes.forEach(function (z) { s.appendChild(priceRow(item.name + " (" + z.label + ")", z.id, z.price)); });
            } else {
              s.appendChild(priceRow(item.name, item.id, item.price));
            }
          });
          panel.appendChild(s);
        });
      }).catch(handleError);
  }

  /* ---------- auto login within the same browser tab ---------- */
  try {
    var saved = sessionStorage.getItem("yb_admin");
    if (saved) {
      password = saved;
      api("GET", "/api/admin/orders").then(enter).catch(function () { password = ""; });
    }
  } catch (x) {}
})();
