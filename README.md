Yahya Broast & Bar B.Q website (frontend + backend)

How to run
1. Install Node.js (version 18 or newer) from nodejs.org
2. Open a terminal in this folder
3. Run:  node server.js
4. Open http://localhost:3000 in your browser

No packages to install. The backend uses only what comes with Node.js.

Admin page
- Open http://localhost:3000/admin
- Default password: Yahya@Broast#2026
- Change it before going live.
  Windows (cmd):  set ADMIN_PASSWORD=yourpassword
                  node server.js
  Mac/Linux:      ADMIN_PASSWORD=yourpassword node server.js
- See orders, mark them new / preparing / delivered / cancelled, read customer
  messages, and edit any price (menu and deals).

Getting customer messages and new orders on your email (hashiruddin86@gmail.com)
1. Google Account > Security > turn on 2-Step Verification
2. Search "App passwords" in your Google Account, create one (name: Yahya Website)
3. Google shows a 16 letter password. Copy it without spaces.
4. Start the server with it:
   Windows (cmd):  set SMTP_PASS=your16letterpassword
                   node server.js
   Mac/Linux:      SMTP_PASS=your16letterpassword node server.js
Messages are always saved in the admin page (Messages tab) even if email is off.

Where things are
- public/index.html, style.css, app.js  : the website
- public/admin.html, admin.js           : the admin page
- public/logo.png, stall.jpg            : your logo and stall photo
- server.js                             : the backend
- data/menu.json, deals.json, info.json : menu, deals, address, phone
- data/orders.json, messages.json       : saved orders and customer messages
