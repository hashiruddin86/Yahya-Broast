require('dotenv').config();

const http = require("http");
const fs = require("fs");
const nodemailer = require('nodemailer');
const path = require("path");
const crypto = require("crypto");
const tls = require("tls");

const PORT = process.env.PORT || 3000;

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

const DATA = path.join(__dirname, "data");
const PUBLIC = path.join(__dirname, "public");

// --------------------------------------------------
// FIX 1: OWNER_EMAIL ka fallback
// Tumne Vercel me SMTP_EMAIL dala tha,
// lekin code OWNER_EMAIL dhoond raha tha,
// isliye mail undefined pe ja rahi thi.
// --------------------------------------------------
const OWNER_EMAIL =
  process.env.OWNER_EMAIL ||
  process.env.SMTP_EMAIL ||
  process.env.SMTP_USER ||
  process.env.EMAIL_USER ||
  "hashiruddin86@gmail.com";

const SMTP_USER =
  process.env.SMTP_USER ||
  process.env.EMAIL_USER ||
  "hashiruddin86@gmail.com";

const SMTP_PASS =
  process.env.SMTP_PASS ||
  process.env.EMAIL_PASS ||
  "";

// --------------------------------------------------
// FIX 2: HOST ka default
// --------------------------------------------------
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS
  }
});

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

const STATUSES = [
  "new",
  "preparing",
  "delivered",
  "cancelled"
];

// --------------------------------------------------
// FIX 3: Vercel pe file system read-only hai.
// orders.json aur messages.json hamesha /tmp me likhenge.
// menu.json / deals.json / info.json sirf parhne hain,
// wo DATA se hi parhenge.
// --------------------------------------------------
function getFile(name) {
  const mutable = [
    "orders.json",
    "messages.json"
  ];

  if (process.env.VERCEL && mutable.includes(name)) {
    return path.join('/tmp', name);
  }

  return path.join(DATA, name);
}

function readJson(name) {
  const file = getFile(name);

  if (!fs.existsSync(file)) {
    const fallback = path.join(DATA, name);

    if (fs.existsSync(fallback)) {
      try {
        return JSON.parse(
          fs.readFileSync(fallback, "utf8")
        );
      } catch (e) {
        return [];
      }
    }

    return [];
  }

  try {
    return JSON.parse(
      fs.readFileSync(file, "utf8")
    );
  } catch (e) {
    return [];
  }
}

function writeJson(name, value) {
  const file = getFile(name);

  try {
    const dir = path.dirname(file);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const temp = file + ".tmp";

    fs.writeFileSync(
      temp,
      JSON.stringify(value, null, 2)
    );

    fs.renameSync(temp, file);
  } catch (e) {
    console.log(
      "Write skipped (Vercel read-only): " + e.message
    );
  }
}

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8"
  });

  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    let size = 0;
    const chunks = [];

    req.on("data", function (chunk) {
      size += chunk.length;

      if (size > 20000) {
        reject(new Error("Request too large"));
        req.destroy();
        return;
      }

      chunks.push(chunk);
    });

    req.on("end", function () {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (error) {
        reject(new Error("Invalid JSON"));
      }
    });

    req.on("error", reject);
  });
}

/* ---------- Email ---------- */

function b64(text) {
  return Buffer.from(text, "utf8").toString("base64");
}

function sendMail(subject, text, replyTo) {
  return new Promise(function (resolve) {

    if (!SMTP_PASS) {
      console.log(
        "Email not sent (SMTP_PASS not set): " + subject
      );
      return resolve(false);
    }

    if (!OWNER_EMAIL) {
      console.log(
        "Email not sent (OWNER_EMAIL not set): " + subject
      );
      return resolve(false);
    }

    let buffer = "";
    let waiting = null;
    let done = false;

    const socket = tls.connect(465, SMTP_HOST, {
      servername: SMTP_HOST
    });

    socket.setTimeout(15000);

    function finish(ok) {
      if (done) {
        return;
      }

      done = true;
      socket.destroy();
      resolve(ok);
    }

    function expect(code) {
      return new Promise(function (ok, fail) {
        waiting = {
          code: code,
          ok: ok,
          fail: fail
        };

        check();
      });
    }

    function check() {
      if (!waiting) {
        return;
      }

      const lines = buffer.split("\r\n");

      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i])) {
          const line = lines[i];
          buffer = lines.slice(i + 1).join("\r\n");

          const w = waiting;
          waiting = null;

          if (line.indexOf(w.code) === 0) {
            w.ok(line);
          } else {
            w.fail(new Error(line));
          }

          return;
        }
      }
    }

    socket.on("data", function (chunk) {
      buffer += chunk.toString("utf8");
      check();
    });

    socket.on("error", function (error) {
      console.log("Email error: " + error.message);
      finish(false);
    });

    socket.on("timeout", function () {
      console.log("Email error: timeout");
      finish(false);
    });

    function cmd(line, code) {
      socket.write(line + "\r\n");
      return expect(code);
    }

    (async function () {
      try {
        await expect("220");

        await cmd("EHLO yahyabroast.local", "250");

        await cmd("AUTH LOGIN", "334");

        await cmd(b64(SMTP_USER), "334");

        await cmd(b64(SMTP_PASS), "235");

        await cmd(
          "MAIL FROM:<" + SMTP_USER + ">",
          "250"
        );

        await cmd(
          "RCPT TO:<" + OWNER_EMAIL + ">",
          "250"
        );

        await cmd("DATA", "354");

        const headers = [
          "From: Yahya Broast Website <" + SMTP_USER + ">",
          "To: " + OWNER_EMAIL,
          "Subject: =?UTF-8?B?" + b64(subject) + "?=",
          "MIME-Version: 1.0",
          "Content-Type: text/plain; charset=UTF-8",
          "Content-Transfer-Encoding: base64"
        ];

        if (
          replyTo &&
          /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(replyTo)
        ) {
          headers.push("Reply-To: " + replyTo);
        }

        const body = b64(text).replace(
          /(.{76})/g,
          "$1\r\n"
        );

        await cmd(
          headers.join("\r\n") + "\r\n\r\n" + body + "\r\n.",
          "250"
        );

        socket.write("QUIT\r\n");

        console.log(
          "Email sent: " + subject + " to " + OWNER_EMAIL
        );

        finish(true);
      } catch (error) {
        console.log("Email error: " + error.message);
        finish(false);
      }
    })();
  });
}

/* ---------- Rate limiting ---------- */

const hits = {};

function tooMany(req, bucket, limit, windowMs) {
  const ip = req.socket.remoteAddress || "x";
  const key = bucket + ip;
  const now = Date.now();

  hits[key] = (hits[key] || []).filter(function (t) {
    return now - t < windowMs;
  });

  if (hits[key].length >= limit) {
    return true;
  }

  hits[key].push(now);
  return false;
}

function isAdmin(req) {
  if (!ADMIN_PASSWORD) {
    return false;
  }

  const given = Buffer.from(
    String(req.headers["x-admin-password"] || "")
  );

  const real = Buffer.from(ADMIN_PASSWORD);

  if (given.length !== real.length) {
    return false;
  }

  return crypto.timingSafeEqual(given, real);
}

/* ---------- Menu helpers ---------- */

function priceLookup() {
  const lookup = {};

  readJson("menu.json").forEach(function (category) {
    category.items.forEach(function (item) {
      if (item.sizes) {
        item.sizes.forEach(function (size) {
          lookup[size.id] = {
            name: item.name + " (" + size.label + ")",
            price: size.price
          };
        });
      } else {
        lookup[item.id] = {
          name: item.name,
          price: item.price
        };
      }
    });
  });

  readJson("deals.json").forEach(function (deal) {
    lookup[deal.id] = {
      name: deal.name,
      price: deal.price
    };
  });

  return lookup;
}

function createOrder(body) {
  const name = String(body.name || "").trim().slice(0, 60);
  const phone = String(body.phone || "").replace(/[^0-9+]/g, "");
  const address = String(body.address || "").trim().slice(0, 200);
  const notes = String(body.notes || "").trim().slice(0, 300);

  if (!name) {
    return { error: "Please enter your name." };
  }

  if (phone.length < 10 || phone.length > 15) {
    return { error: "Please enter a valid phone number." };
  }

  if (!address) {
    return { error: "Please enter your delivery address." };
  }

  const list = Array.isArray(body.items)
    ? body.items.slice(0, 40)
    : [];

  if (list.length === 0) {
    return { error: "Your cart is empty." };
  }

  const lookup = priceLookup();
  const lines = [];
  let total = 0;

  for (let i = 0; i < list.length; i++) {
    const id = String(list[i].id);
    const qty = parseInt(list[i].qty, 10);
    const found = lookup[id];

    if (!found || !qty || qty < 1 || qty > 50) {
      return { error: "Some items in your cart are not valid." };
    }

    lines.push({
      id: id,
      name: found.name,
      price: found.price,
      qty: qty
    });

    total += found.price * qty;
  }

  const orders = readJson("orders.json");

  let nextId = 1;

  orders.forEach(function (order) {
    if (order.id >= nextId) {
      nextId = order.id + 1;
    }
  });

  const order = {
    id: nextId,
    createdAt: new Date().toISOString(),
    name: name,
    phone: phone,
    address: address,
    notes: notes,
    items: lines,
    total: total,
    status: "new"
  };

  orders.push(order);
  writeJson("orders.json", orders);

  return { order: order };
}

function orderEmailText(order) {
  const lines = order.items.map(function (line) {
    return (
      line.qty +
      " x " +
      line.name +
      " = Rs " +
      line.price * line.qty
    );
  });

  return [
    "New order #" + order.id,
    "",
    "Name: " + order.name,
    "Phone: " + order.phone,
    "Address: " + order.address,
    "Notes: " + (order.notes || "-"),
    "",
    lines.join("\n"),
    "",
    "TOTAL: Rs " + order.total
  ].join("\n");
}

function createMessage(body) {
  const name = String(body.name || "").trim().slice(0, 60);
  const contact = String(body.contact || "").trim().slice(0, 80);
  const message = String(body.message || "").trim().slice(0, 1000);

  if (!name) {
    return { error: "Please enter your name." };
  }

  if (contact.length < 5) {
    return { error: "Please enter your phone number or email." };
  }

  if (message.length < 2) {
    return { error: "Please write your message." };
  }

  const messages = readJson("messages.json");

  let nextId = 1;

  messages.forEach(function (item) {
    if (item.id >= nextId) {
      nextId = item.id + 1;
    }
  });

  const item = {
    id: nextId,
    createdAt: new Date().toISOString(),
    name: name,
    contact: contact,
    message: message
  };

  messages.push(item);
  writeJson("messages.json", messages);

  return { message: item };
}

function updatePrice(id, price) {
  const value = parseInt(price, 10);

  if (!value || value < 1 || value > 100000) {
    return false;
  }

  let found = false;

  const menu = readJson("menu.json");

  menu.forEach(function (category) {
    category.items.forEach(function (item) {
      if (item.sizes) {
        item.sizes.forEach(function (size) {
          if (size.id === id) {
            size.price = value;
            found = true;
          }
        });
      } else if (item.id === id) {
        item.price = value;
        found = true;
      }
    });
  });

  if (found) {
    writeJson("menu.json", menu);
    return true;
  }

  const deals = readJson("deals.json");

  deals.forEach(function (deal) {
    if (deal.id === id) {
      deal.price = value;
      found = true;
    }
  });

  if (found) {
    writeJson("deals.json", deals);
  }

  return found;
}

/* ---------- API ---------- */

async function handleApi(req, res, pathname) {
  if (req.method === "GET" && pathname === "/api/menu") {
    return send(res, 200, readJson("menu.json"));
  }

  if (req.method === "GET" && pathname === "/api/deals") {
    return send(res, 200, readJson("deals.json"));
  }

  if (req.method === "GET" && pathname === "/api/info") {
    return send(res, 200, readJson("info.json"));
  }

  if (req.method === "POST" && pathname === "/api/orders") {
    if (tooMany(req, "order", 10, 10 * 60 * 1000)) {
      return send(res, 429, {
        error: "Too many orders. Please call us on the number above."
      });
    }

    const body = await readBody(req);
    const result = createOrder(body);

    if (result.error) {
      return send(res, 400, { error: result.error });
    }

    sendMail(
      "New order #" + result.order.id + " - Rs " + result.order.total,
      orderEmailText(result.order)
    );

    return send(res, 201, {
      id: result.order.id,
      total: result.order.total
    });
  }

  if (req.method === "POST" && pathname === "/api/contact") {
    if (tooMany(req, "contact", 5, 10 * 60 * 1000)) {
      return send(res, 429, {
        error: "Too many messages. Please try again later."
      });
    }

    const body = await readBody(req);
    const result = createMessage(body);

    if (result.error) {
      return send(res, 400, { error: result.error });
    }

    const m = result.message;

    sendMail(
      "Website message from " + m.name,
      "Name: " + m.name + "\nContact: " + m.contact + "\n\n" + m.message,
      m.contact
    );

    return send(res, 201, { ok: true });
  }

  if (pathname.indexOf("/api/admin/") === 0) {
    if (
      tooMany(req, "admin", 60, 5 * 60 * 1000) ||
      (!isAdmin(req) && tooMany(req, "adminfail", 8, 15 * 60 * 1000))
    ) {
      return send(res, 429, {
        error: "Too many attempts. Wait a few minutes."
      });
    }

    if (!isAdmin(req)) {
      return send(res, 401, { error: "Wrong password." });
    }

    if (req.method === "GET" && pathname === "/api/admin/orders") {
      const orders = readJson("orders.json");
      return send(res, 200, orders.slice().reverse());
    }

    if (req.method === "GET" && pathname === "/api/admin/messages") {
      return send(res, 200, readJson("messages.json").slice().reverse());
    }

    const statusMatch = pathname.match(
      /^\/api\/admin\/orders\/(\d+)\/status$/
    );

    if (req.method === "POST" && statusMatch) {
      const body = await readBody(req);

      if (STATUSES.indexOf(body.status) === -1) {
        return send(res, 400, { error: "Invalid status." });
      }

      const orders = readJson("orders.json");

      const order = orders.find(function (item) {
        return item.id === parseInt(statusMatch[1], 10);
      });

      if (!order) {
        return send(res, 404, { error: "Order not found." });
      }

      order.status = body.status;
      writeJson("orders.json", orders);

      return send(res, 200, { ok: true });
    }

    const priceMatch = pathname.match(
      /^\/api\/admin\/price\/([a-z0-9]+)$/
    );

    if (req.method === "POST" && priceMatch) {
      const body = await readBody(req);

      if (!updatePrice(priceMatch[1], body.price)) {
        return send(res, 400, {
          error: "Could not update that price."
        });
      }

      return send(res, 200, { ok: true });
    }
  }

  console.log(
    "API not found: " + req.method + " " + pathname
  );

  return send(res, 404, { error: "Not found." });
}

function serveFile(req, res, pathname) {
  let name = pathname === "/" ? "/index.html" : pathname;

  if (name === "/admin") {
    name = "/admin.html";
  }

  const file = path.normalize(path.join(PUBLIC, name));

  if (file.indexOf(PUBLIC + path.sep) !== 0) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(file, function (error, content) {
    if (error) {
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8"
      });

      return res.end("Page not found");
    }

    const type = TYPES[path.extname(file)] || "application/octet-stream";

    res.writeHead(200, { "Content-Type": type });
    res.end(content);
  });
}

const server = http.createServer(async function (req, res) {
  try {
    let pathname = new URL(req.url, "http://localhost").pathname;

    if (pathname.length > 1) {
      pathname = pathname.replace(/\/+$/, "") || "/";
    }

    if (pathname.indexOf("/api/") === 0) {
      await handleApi(req, res, pathname);
    } else if (req.method === "GET") {
      serveFile(req, res, pathname);
    } else {
      res.writeHead(405);
      res.end("Method not allowed");
    }
  } catch (error) {
    if (!res.headersSent) {
      send(res, 400, {
        error: error.message || "Something went wrong."
      });
    }
  }
});

server.on("error", function (error) {
  if (error.code === "EADDRINUSE") {
    console.log(
      "ERROR: Port " + PORT + " is already used by another server (probably the OLD website)."
    );

    console.log(
      "Close the old terminal window (or press Ctrl+C there) and run again."
    );
  } else {
    console.log("ERROR: " + error.message);
  }

  process.exit(1);
});

server.listen(PORT, function () {
  console.log(
    "Yahya Broast website running at http://localhost:" + PORT
  );

  console.log(
    "Admin page: http://localhost:" + PORT + "/admin"
  );

  if (!SMTP_PASS) {
    console.log(
      "NOTE: Email is OFF. Set SMTP_PASS (Gmail App Password) to get messages on " + OWNER_EMAIL
    );
  }
});