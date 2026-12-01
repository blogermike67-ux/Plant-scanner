require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

// ======================================================================
//  auth.js IS BUILT INTO THIS FILE.
//  The server sends it at /auth.js by itself, so there is no auth.js file to
//  put anywhere and an old copy in the public folder can never be used by mistake.
// ======================================================================
const AUTH_JS = "// public/auth.js\n// - shows a \"Sign in\" button in the top menu, right after \"Help\" (or \"Hi, Name\" + \"Log out\" when logged in)\n// - when a visitor who is NOT logged in tries to use anything (scan, identify, chat, send, check...)\n//   the sign in / sign up pop-up appears\n// - the server added this file automatically to the feature pages\n// - on a public page (home, about) add:  <script src=\"auth.js\" data-button-only></script>\n//   to get only the button, with no pop-up on clicks\n(function () {\n  const BUTTON_ONLY = !!(document.currentScript && document.currentScript.hasAttribute(\"data-button-only\"));\n  const KEYS = [\"scans\", \"open\", \"doctorChat\", \"doctorPlant\", \"uid\"];   // per-user data kept in localStorage\n  const _fetch = window.fetch.bind(window);\n  let loggedIn = null;   // null = still checking, true / false afterwards\n\n  const css = `\n  #authGate{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:16px;background:rgba(11,33,24,.8);backdrop-filter:blur(6px);font-family:Poppins,system-ui,sans-serif}\n  #authGate .card{position:relative;width:100%;max-width:400px;background:#fff;border-radius:18px;padding:28px 26px;color:#14231b;box-shadow:0 20px 60px rgba(0,0,0,.35)}\n  #authGate .x{position:absolute;top:10px;right:12px;width:32px;height:32px;border:0;border-radius:50%;background:#eef4f0;color:#33443a;font-size:18px;line-height:1;cursor:pointer}\n  #authGate h2{font-size:22px;color:#0b2118;margin-bottom:4px}\n  #authGate .s{font-size:13px;line-height:1.5;color:#5d6b63;margin-bottom:16px}\n  #authGate .tabs{display:flex;gap:8px;margin-bottom:16px}\n  #authGate .tabs button{flex:1;height:38px;border-radius:999px;border:1.5px solid #146c3c;background:#fff;color:#146c3c;font:500 14px Poppins,system-ui,sans-serif;cursor:pointer}\n  #authGate .tabs button.on{background:#146c3c;color:#fff}\n  #authGate input{width:100%;height:44px;margin-bottom:10px;padding:0 14px;border:1.5px solid #cfe3d6;border-radius:10px;font:14px Poppins,system-ui,sans-serif;outline:none;color:#14231b;background:#fff}\n  #authGate input:focus{border-color:#22a65a}\n  #authGate .go{width:100%;height:46px;border:0;border-radius:999px;background:#146c3c;color:#fff;font:500 15px Poppins,system-ui,sans-serif;cursor:pointer}\n  #authGate .go:disabled{opacity:.6;cursor:wait}\n  #authGate .err{min-height:20px;margin:2px 0 10px;font-size:13px;color:#b3341f}\n  #authGate.login .reg{display:none}\n  .authNav{display:flex;align-items:center;gap:10px;font-size:13px;list-style:none}\n  .authNav button{border:1.5px solid #146c3c;background:#146c3c;color:#fff;border-radius:999px;padding:6px 16px;font:500 13px Poppins,system-ui,sans-serif;cursor:pointer;white-space:nowrap}\n  .authNav button.out{background:none;color:inherit;border:1px solid #d9e3dd;padding:4px 12px;font-size:12px}\n  `;\n  const st = document.createElement(\"style\");\n  st.textContent = css;\n  document.head.appendChild(st);\n\n  const wipe = () => KEYS.forEach(k => localStorage.removeItem(k));\n\n  // ---------- THE POP-UP ----------\n  let gate;\n  function hideGate() {\n    if (!gate) return;\n    gate.remove();\n    gate = null;\n    document.body.style.overflow = \"\";\n  }\n\n  function showGate(message) {\n    if (gate) return;\n    gate = document.createElement(\"div\");\n    gate.id = \"authGate\";\n    gate.className = \"login\";\n    gate.innerHTML = `\n      <div class=\"card\">\n        <button class=\"x\" type=\"button\" aria-label=\"Close\">&times;</button>\n        <h2>Sign in to continue</h2>\n        <p class=\"s\">${message || \"Log in or create a free account to scan plants and use the tools. Your scans are saved to your account and you stay logged in next time.\"}</p>\n        <div class=\"tabs\">\n          <button type=\"button\" data-m=\"login\" class=\"on\">Log in</button>\n          <button type=\"button\" data-m=\"register\">Sign up</button>\n        </div>\n        <div class=\"reg\">\n          <input id=\"agName\" placeholder=\"First name\" autocomplete=\"given-name\">\n          <input id=\"agSurname\" placeholder=\"Surname\" autocomplete=\"family-name\">\n        </div>\n        <input id=\"agEmail\" type=\"email\" placeholder=\"Email\" autocomplete=\"email\">\n        <input id=\"agPass\" type=\"password\" placeholder=\"Password (min 6 characters)\" autocomplete=\"current-password\">\n        <div class=\"err\" id=\"agErr\"></div>\n        <button class=\"go\" id=\"agGo\" type=\"button\">Log in</button>\n      </div>`;\n    document.body.appendChild(gate);\n    document.body.style.overflow = \"hidden\";\n\n    const $ = id => gate.querySelector(\"#\" + id);\n    const go = $(\"agGo\"), err = $(\"agErr\");\n\n    gate.querySelector(\".x\").addEventListener(\"click\", hideGate);\n    gate.addEventListener(\"mousedown\", e => { if (e.target === gate) hideGate(); });\n    document.addEventListener(\"keydown\", function esc(e) {\n      if (e.key === \"Escape\") { hideGate(); document.removeEventListener(\"keydown\", esc); }\n    });\n\n    gate.querySelectorAll(\".tabs button\").forEach(b => b.addEventListener(\"click\", () => {\n      const m = b.dataset.m;\n      gate.className = m === \"login\" ? \"login\" : \"register\";\n      gate.querySelectorAll(\".tabs button\").forEach(x => x.classList.toggle(\"on\", x === b));\n      go.textContent = m === \"login\" ? \"Log in\" : \"Create account\";\n      $(\"agPass\").autocomplete = m === \"login\" ? \"current-password\" : \"new-password\";\n      err.textContent = \"\";\n    }));\n\n    async function submit() {\n      const mode = gate.classList.contains(\"login\") ? \"login\" : \"register\";\n      const body = { femail: $(\"agEmail\").value.trim(), fpassword: $(\"agPass\").value };\n      if (mode === \"register\") {\n        body.fname = $(\"agName\").value.trim();\n        body.fsurname = $(\"agSurname\").value.trim();\n      }\n      go.disabled = true;\n      err.textContent = \"\";\n      try {\n        const r = await _fetch(\"/auth/\" + mode, {\n          method: \"POST\",\n          headers: { \"Content-Type\": \"application/json\" },\n          body: JSON.stringify(body)\n        });\n        const d = await r.json();\n        if (!r.ok) { err.textContent = d.error || \"Something went wrong.\"; return; }\n        wipe();                                   // never show the previous person's data\n        localStorage.setItem(\"uid\", d.user.id);\n        location.reload();                        // page restarts as a logged-in user\n      } catch {\n        err.textContent = \"Could not reach the server. Is it running?\";\n      } finally {\n        go.disabled = false;\n      }\n    }\n    go.addEventListener(\"click\", submit);\n    gate.addEventListener(\"keydown\", e => { if (e.key === \"Enter\") submit(); });\n    setTimeout(() => { const f = $(\"agEmail\"); if (f) f.focus(); }, 50);\n  }\n\n  window.openSignIn = () => showGate();   // used by the Sign in button that is written in each page\n\n  // ---------- MENU BUTTON (right after \"Help\") ----------\n  function menuSlot() {\n    const ul = document.querySelector(\"nav ul\");\n    if (!ul) return null;\n    const help = [...ul.querySelectorAll(\"li\")].find(li => li.textContent.trim().toLowerCase() === \"help\");\n    return { ul, after: help || null };\n  }\n\n  function putInMenu(li) {\n    const old = document.querySelector(\"nav .authNav\");\n    if (old) old.remove();\n    const slot = menuSlot();\n    if (!slot) return;\n    if (slot.after) slot.after.insertAdjacentElement(\"afterend\", li);\n    else slot.ul.appendChild(li);\n  }\n\n  function showSignInButton() {\n    const li = document.createElement(\"li\");\n    li.className = \"authNav\";\n    const b = document.createElement(\"button\");\n    b.type = \"button\";\n    b.textContent = \"Sign in\";\n    b.addEventListener(\"click\", () => showGate());\n    li.appendChild(b);\n    putInMenu(li);\n  }\n\n  function showUserButtons(user) {\n    const li = document.createElement(\"li\");\n    li.className = \"authNav\";\n    const hi = document.createElement(\"span\");\n    hi.textContent = \"Hi, \" + user.fname;\n    const out = document.createElement(\"button\");\n    out.type = \"button\";\n    out.className = \"out\";\n    out.textContent = \"Log out\";\n    out.addEventListener(\"click\", async () => {\n      await _fetch(\"/auth/logout\", { method: \"POST\" });\n      wipe();\n      location.href = \"index.html\";\n    });\n    li.append(hi, out);\n    putInMenu(li);\n  }\n\n  // ---------- ASK TO SIGN IN WHEN A VISITOR TRIES TO USE SOMETHING ----------\n  function guardActions() {\n    if (BUTTON_ONLY) return;\n    const inGate = el => el.closest(\"#authGate\");\n    const keep = el => el.closest(\"nav, a, .authNav\");\n\n    // clicks on buttons, the upload box, chips, labels...\n    document.addEventListener(\"click\", e => {\n      if (loggedIn !== false) return;\n      const t = e.target;\n      if (inGate(t) || keep(t)) return;\n      if (t.closest(\"button, input, textarea, select, label, #dropBox, [data-q]\")) {\n        e.preventDefault();\n        e.stopPropagation();\n        showGate();\n      }\n    }, true);\n\n    // typing into a box (chat, plant names) or pressing Enter\n    document.addEventListener(\"focusin\", e => {\n      if (loggedIn !== false) return;\n      const t = e.target;\n      if (inGate(t) || keep(t)) return;\n      if (t.matches(\"input, textarea, select\")) {\n        t.blur();\n        showGate();\n      }\n    });\n  }\n\n  // ---------- START ----------\n  async function init() {\n    guardActions();\n    try {\n      const r = await _fetch(\"/auth/me\");\n      if (!r.ok) {\n        loggedIn = false;\n        showSignInButton();\n        return;\n      }\n      const { user } = await r.json();\n      if (localStorage.getItem(\"uid\") !== String(user.id)) {   // a different person used this browser before\n        wipe();\n        localStorage.setItem(\"uid\", user.id);\n        location.reload();\n        return;\n      }\n      loggedIn = true;\n      showUserButtons(user);\n    } catch {\n      loggedIn = null;   // server offline: the pages show their own error\n    }\n  }\n\n  // if the login ends while the page is open, any /api call that answers 401 brings the pop-up back\n  window.fetch = async (...args) => {\n    const r = await _fetch(...args);\n    if (r.status === 401 && String(args[0]).startsWith(\"/api\")) {\n      loggedIn = false;\n      showSignInButton();\n      showGate();\n    }\n    return r;\n  };\n\n  if (document.readyState === \"loading\") document.addEventListener(\"DOMContentLoaded\", init);\n  else init();\n})();\n";

// ======================================================================
//  .env LOADER (reads .env from the SAME folder as server.js, also handles
//  files saved as UTF-16 by Notepad). Runs BEFORE mongodb / smtp are created.
// ======================================================================
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  const raw = fs.readFileSync(envPath);
  let text = (raw[0] === 0xFF && raw[1] === 0xFE) ? raw.toString("utf16le") : raw.toString("utf8");
  text = text.replace(/^\uFEFF/, "");

  const names = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith("#")) return;
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      names.push(m[1]);
    } else {
      console.log(`.env line ${i + 1} is not NAME=value (it must start with GEMINI_API_KEY=)`);
    }
  });
  console.log(".env variable names found:", names.length ? names.join(", ") : "none");
}
console.log(".env file found:", fs.existsSync(envPath), "| key loaded:", !!process.env.GEMINI_API_KEY);

// ======================================================================
//  MONGODB + EMAIL (Brevo)
// ======================================================================
if (!process.env.MONGO_URI) {
  console.error("MONGO_URI is missing in .env, sign in and scan history will not work");
} else {
  mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 })
    .then(() => console.log("mongodb connected"))
    .catch(error => console.error("failed to connect to mongodb:", error.message));
}

// ---------- MONGODB MODELS ----------
const User = mongoose.model("User", new mongoose.Schema({
  fname:     { type: String, required: true, trim: true, maxlength: 80 },
  fsurname:  { type: String, required: true, trim: true, maxlength: 80 },
  femail:    { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 190 },
  fpassword: { type: String, required: true }          // always the bcrypt hash, never the real password
}, { timestamps: true }));

const Scan = mongoose.model("Scan", new mongoose.Schema({
  user:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  plantName: { type: String, maxlength: 150 },
  thumb:     String,                                   // small photo for the history
  result:    mongoose.Schema.Types.Mixed               // the full AI answer
}, { timestamps: true }));

const transport = nodemailer.createTransport({
  host: "smtp-relay.brevo.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.BREVO_USER,
    pass: process.env.BREVO_PASS
  }
});
// Many hosts (Render free plan, for example) BLOCK the SMTP ports 25/465/587, so email works on your
// computer but not live. Brevo's web API uses normal https (port 443), which is never blocked.
//   BREVO_API_KEY set  -> email is sent through the Brevo web API (works everywhere)
//   BREVO_API_KEY empty -> email is sent through SMTP like before (fine on localhost)
if (process.env.BREVO_API_KEY) {
  console.log("Email: using the Brevo web API");
} else {
  transport.verify()
    .then(() => console.log("SMTP is ready"))
    .catch(error => console.error("SMTP failed (if this is a live host, it probably blocks SMTP; set BREVO_API_KEY):", error.message));
}

// one function for every email; never throws
async function sendEmail({ to, subject, text }) {
  const fromEmail = process.env.EMAIL_FROM;
  if (!fromEmail) { console.error("email not sent: EMAIL_FROM is missing"); return false; }
  try {
    if (process.env.BREVO_API_KEY) {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": process.env.BREVO_API_KEY,
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          sender: { name: "Luvplant", email: fromEmail },   // must be a sender verified in Brevo
          to: [{ email: to }],
          subject,
          textContent: text
        })
      });
      if (!r.ok) {
        console.error("Brevo API email failed:", r.status, (await r.text()).slice(0, 200));
        return false;
      }
      return true;
    }
    await transport.sendMail({ from: fromEmail, to, subject, text });
    return true;
  } catch (e) {
    console.error("email failed:", e.message);
    return false;
  }
}

// ======================================================================
//  APP SETUP
// ======================================================================
const app = express();

app.use(express.json({ limit: "15mb" }));            // photos arrive as base64, so allow big bodies
app.use(cookieParser());
const publicDir = path.join(__dirname, "public");

// ----------------------------------------------------------------------
//  PAGES THAT NEED LOGIN. The server adds the login pop-up (auth.js) to
//  each of them automatically, so you cannot forget it on a page.
//  Add any new page name here (lowercase).
// ----------------------------------------------------------------------
const PROTECTED_PAGES = [
  "plantai.html", "scan.html", "doctor.html", "pests.html", "pets.html",
  "combat.html", "compat.html", "scans.html", "results.html"
];
// always send the built-in, current auth.js (beats any old file in public/)
app.get("/auth.js", (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.type("application/javascript").send(AUTH_JS);
});

app.get("/:page", (req, res, next) => {
  if (!PROTECTED_PAGES.includes(req.params.page.toLowerCase())) return next();
  fs.readFile(path.join(publicDir, req.params.page), "utf8", (err, html) => {
    if (err) return next();
    if (!html.includes("auth.js")) {
      html = html.includes("</body>")
        ? html.replace("</body>", '<script src="auth.js"></script></body>')
        : html + '<script src="auth.js"></script>';
    }
    res.set("Cache-Control", "no-cache");
    res.type("html").send(html);
  });
});

// html and js are never cached, so a new version always shows up right away
app.use(express.static(publicDir, {
  setHeaders: (res, filePath) => {
    if (/\.(js|html)$/i.test(filePath)) res.set("Cache-Control", "no-cache");
  }
})); // only the public folder is served, so .env and server.js stay private

// open the home page at http://localhost:3000/
app.get("/", (req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

// ======================================================================
//  AUTH: register, login, logout, who am I
// ======================================================================
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) console.error("JWT_SECRET is missing in .env, login will not work");

function setLogin(res, user) {
  const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "30d" });
  res.cookie("token", token, {
    httpOnly: true,                                   // JavaScript on the page cannot read it
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",    // https only when deployed
    maxAge: 30 * 24 * 60 * 60 * 1000                  // stays logged in for 30 days
  });
}

const cleanText = (v, max) => String(v || "").trim().slice(0, max);

// ---------- REGISTER ----------
app.post("/auth/register", async (req, res) => {
  try {
    const fname = cleanText(req.body.fname, 80);
    const fsurname = cleanText(req.body.fsurname, 80);
    const femail = cleanText(req.body.femail, 190).toLowerCase();
    const fpassword = String(req.body.fpassword || "");

    if (!fname || !fsurname || !femail || !fpassword) {
      return res.status(400).json({ error: "Please fill in every box." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(femail)) {
      return res.status(400).json({ error: "That email does not look right." });
    }
    if (fpassword.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    if (await User.findOne({ femail })) {
      return res.status(409).json({ error: "This email is already registered. Please log in." });
    }

    const hash = await bcrypt.hash(fpassword, 10);     // never store the plain password
    const u = await User.create({ fname, fsurname, femail, fpassword: hash });
    const user = { id: u._id.toString(), fname, fsurname, femail };
    setLogin(res, user);
    res.status(201).json({ user });

    // welcome email: runs after the answer, so a mail problem never blocks sign up
    sendEmail({
      to: femail,
      subject: "Welcome to Luvplant",
      text: `Hi ${fname}, your Luvplant account is ready. Your scans are now saved to your account.`
    });
  } catch (err) {
    if (err && err.code === 11000) {                   // two people registered the same email at the same moment
      return res.status(409).json({ error: "This email is already registered. Please log in." });
    }
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------- LOGIN ----------
app.post("/auth/login", async (req, res) => {
  try {
    const femail = cleanText(req.body.femail, 190).toLowerCase();
    const fpassword = String(req.body.fpassword || "");
    if (!femail || !fpassword) return res.status(400).json({ error: "Enter your email and password." });

    const u = await User.findOne({ femail });
    const ok = u && await bcrypt.compare(fpassword, u.fpassword);
    if (!ok) return res.status(401).json({ error: "Wrong email or password." });   // same message for both cases

    const user = { id: u._id.toString(), fname: u.fname, fsurname: u.fsurname, femail: u.femail };
    setLogin(res, user);
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------- LOGOUT / WHO AM I ----------
app.post("/auth/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});

async function requireAuth(req, res, next) {
  try {
    const { id } = jwt.verify(req.cookies.token || "", JWT_SECRET);
    const u = await User.findById(id).select("fname fsurname femail");
    if (!u) return res.status(401).json({ error: "Please log in." });
    req.user = { id: u._id.toString(), fname: u.fname, fsurname: u.fsurname, femail: u.femail };
    next();
  } catch {
    res.status(401).json({ error: "Please log in." });
  }
}

// every visit renews the 30 days, so active users stay logged in (auto login)
app.get("/auth/me", requireAuth, (req, res) => {
  setLogin(res, req.user);
  res.json({ user: req.user });
});

// ======================================================================
//  EVERY /api route below this line needs a logged-in user
//  (scans, identify, chat, pest, compat)
// ======================================================================
app.use("/api", requireAuth);

// ======================================================================
//  SCAN HISTORY (per user)
// ======================================================================
app.get("/api/scans", async (req, res) => {
  try {
    const rows = await Scan.find({ user: req.user.id }).sort({ _id: -1 }).limit(20).lean();
    const scans = rows.map(r => ({
      id: r._id.toString(),
      image: r.thumb,
      result: r.result,
      date: new Date(r.createdAt).toLocaleString()
    }));
    res.json({ scans });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load your scans." });
  }
});

app.post("/api/scans", async (req, res) => {
  try {
    const { image, result } = req.body;
    if (typeof image !== "string" || !image.startsWith("data:image/") || image.length > 600000) {
      return res.status(400).json({ error: "Bad image." });
    }
    if (!result || typeof result !== "object") return res.status(400).json({ error: "Bad result." });

    const plantName = String(result.plant?.name || "Unknown plant").slice(0, 150);
    const doc = await Scan.create({ user: req.user.id, plantName, thumb: image, result });

    // keep only the newest 20 scans per user
    const old = await Scan.find({ user: req.user.id }).sort({ _id: -1 }).skip(20).select("_id").lean();
    if (old.length) await Scan.deleteMany({ _id: { $in: old.map(o => o._id) } });

    res.status(201).json({ id: doc._id.toString() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save the scan." });
  }
});

app.delete("/api/scans/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Bad id." });
    await Scan.deleteOne({ _id: req.params.id, user: req.user.id });   // a user can only delete their own scans
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not delete the scan." });
  }
});

// ======================================================================
//  SHARED GEMINI HELPERS (used by every route below)
// ======================================================================

// models to try in order (names change often: see the Models page in the Gemini docs)
const MODELS = [process.env.GEMINI_MODEL, "gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite"].filter(Boolean);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Tries each model. If one is busy (500/503) it waits a little and retries, then moves to the next model.
// Never throws: returns { ok:true, text } or { ok:false, status, error }
//
// SPEED:
//  - the same request (same photo / same two plants) is answered from memory instantly
//  - "thinking" is switched off, which makes Gemini answer much faster
//    (if a model refuses that setting, it is switched off automatically)
let thinkingOff = true;
const answerCache = new Map();
const CACHE_MAX = 200;

async function callGemini(body) {
  const key = body.systemInstruction
    ? null                                          // chat answers are never cached
    : crypto.createHash("sha1").update(JSON.stringify(body)).digest("hex");
  if (key && answerCache.has(key)) return { ok: true, text: answerCache.get(key) };

  let lastStatus = 500, lastMessage = "", busy = false;
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = { ...body, generationConfig: { ...(body.generationConfig || {}) } };
      if (thinkingOff) payload.generationConfig.thinkingConfig = { thinkingBudget: 0 };

      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY
          },
          body: JSON.stringify(payload)
        }
      );
      const d = await r.json();
      if (r.ok) {
        const text = d.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
        if (key && text) {
          if (answerCache.size >= CACHE_MAX) answerCache.delete(answerCache.keys().next().value);
          answerCache.set(key, text);
        }
        return { ok: true, text };
      }
      lastStatus = r.status;
      lastMessage = d.error?.message || "";
      console.log(`Gemini ${model} attempt ${attempt + 1}: ${r.status} ${lastMessage.slice(0, 80)}`);

      if (r.status === 400 && thinkingOff && /think/i.test(lastMessage)) {   // model does not accept the speed setting
        thinkingOff = false;
        attempt--;                                   // retry the same model without it
        continue;
      }
      if ([500, 503, 429].includes(r.status)) busy = true;
      if (r.status === 503 || r.status === 500) {   // busy: wait a little, then retry the same model
        await sleep(800 * (attempt + 1));
        continue;
      }
      if (r.status === 404 || r.status === 429) break;   // unknown model or its quota is used: next model
      return { ok: false, status: r.status, error: lastMessage || "Gemini request failed" };
    }
  }
  return {
    ok: false,
    status: busy ? 503 : lastStatus,
    error: busy
      ? "The AI is very busy right now. Please wait a minute and try again."
      : (lastMessage || "Gemini request failed")
  };
}

const parseJSON = (t) => JSON.parse((t || "").replace(/^```(?:json)?|```$/g, "").trim());

// returns true (and answers the request) when the key is missing
function missingKey(res) {
  if (process.env.GEMINI_API_KEY) return false;
  res.status(500).json({ error: "GEMINI_API_KEY is missing. Check your .env file." });
  return true;
}

// the page sends "data:image/jpeg;base64,XXXX"; Gemini wants the type and the data separately
function splitImage(dataUrl) {
  const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(dataUrl || "");
  return m ? { mimeType: m[1], base64: m[2] } : null;
}

// ======================================================================
//  1. SCAN: identify plant + disease        (plantAi.html -> results.html)
// ======================================================================
const PROMPT = `You are a plant pathologist and a friendly gardening teacher. Look at this photo and reply with ONLY a JSON object (no other text) in exactly this shape:
{
  "is_plant": true,
  "plant": {
    "name": "common name",
    "scientific_name": "Genus species",
    "description": "2 sentences about this plant",
    "family": "plant family",
    "growth_type": "Annual, Perennial, Shrub, Tree...",
    "ideal_temperature": "e.g. 20-30°C"
  },
  "plain_english": {
    "plant_summary": "2-3 very simple sentences: what this plant is and why people grow it. No jargon.",
    "health_summary": "2-3 very simple sentences: is the plant OK or sick, and what is going on, like explaining to a friend who knows nothing about plants.",
    "do_this_today": ["2 to 4 super simple actions the person can do today"],
    "jargon_buster": [{"term": "a hard word you used or that is common for this plant", "meaning": "what it means in plain English"}]
  },
  "health": {
    "status": "healthy or diseased",
    "disease": "disease name, or null if healthy",
    "disease_scientific_name": "pathogen name, or null",
    "severity": "Low, Moderate or High, or null if healthy",
    "confidence": 85,
    "symptoms": ["3 to 5 short symptoms you can see or that match this disease"],
    "treatment": ["3 to 5 short, practical treatment steps (or care steps if healthy)"],
    "prevention": ["2 to 4 short prevention tips"],
    "when_to_call_expert": "one sentence: when the person should ask a local expert or agriculture office"
  },
  "care": {
    "water": "how much and how often",
    "sunlight": "sun needs",
    "soil": "best soil type and pH",
    "humidity": "humidity needs",
    "fertilizer": "what and when to feed",
    "best_time_to_plant": "season or months",
    "harvest_or_bloom": "when it flowers or can be harvested, or null"
  },
  "quick_facts": {
    "origin": "where it is originally from",
    "lifespan": "how long it lives",
    "height": "typical size when grown",
    "toxicity": "safe or harmful to pets and humans, in one short sentence",
    "edible": "yes / no / partly, with one short note"
  },
  "uses": ["3 to 5 short real-life uses or benefits (food, medicine, decoration, air, income...)"],
  "common_diseases": ["4 diseases this plant often gets"],
  "common_pests": ["3 to 4 pests that often attack this plant"],
  "fun_facts": ["3 surprising, true, short facts"]
}
"confidence" is a number from 0 to 100 for how sure you are. Use simple words everywhere and keep every item short (one line each). Never invent facts: if you do not know something, use null. If the photo is not a plant, reply {"is_plant": false}.`;

app.post("/api/identify", async (req, res) => {
  try {
    if (missingKey(res)) return;
    const img = splitImage(req.body.image);
    if (!img) return res.status(400).json({ error: "No valid image sent" });

    const out = await callGemini({
      contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: img.mimeType, data: img.base64 } }] }],
      generationConfig: { responseMimeType: "application/json" } // forces JSON back
    });
    if (!out.ok) return res.status(out.status).json({ error: out.error });

    try {
      res.json({ result: parseJSON(out.text) });
    } catch {
      res.status(502).json({ error: "The AI answer could not be read. Please try again." });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ======================================================================
//  2. PLANT DOCTOR CHAT                                   (doctor.html)
// ======================================================================
const DOCTOR_PROMPT = `You are Plant Doctor, a friendly plant pathologist chatting with a home gardener or small farmer.
Use simple words and short paragraphs. Ask ONE short follow-up question when you need more detail (plant, symptoms, watering, sunlight, when it started).
When you have enough detail, give the most likely cause, then 2 to 4 clear steps to fix it. Never invent facts; say when you are unsure.
Only answer questions about plants, gardening, pests and growing. For anything else, politely steer back to plants.
For serious or spreading problems, suggest a local agriculture office. Keep replies under 150 words and do not use markdown symbols like ** or #.`;

app.post("/api/chat", async (req, res) => {
  try {
    if (missingKey(res)) return;
    const { messages = [], plant = "" } = req.body;
    const contents = messages.slice(-20).map(m => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: String(m.text || "").slice(0, 2000) }]
    }));
    while (contents.length && contents[0].role === "model") contents.shift();   // Gemini wants the first turn from the user
    if (!contents.length || contents[contents.length - 1].role !== "user") {
      return res.status(400).json({ error: "No question sent" });
    }
    const system = DOCTOR_PROMPT + (plant ? ` The person is asking about this plant: ${String(plant).slice(0, 80)}.` : "");
    const out = await callGemini({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: 500 } });
    if (!out.ok) return res.status(out.status).json({ error: out.error });
    res.json({ reply: out.text.trim() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ======================================================================
//  3. PEST IDENTIFICATION                                  (pests.html)
// ======================================================================
const PEST_PROMPT = `You are an entomologist who helps gardeners. Look at this photo and reply with ONLY a JSON object in exactly this shape:
{
  "is_insect": true,
  "name": "common name",
  "scientific_name": "Genus species or null",
  "verdict": "Harmful, Beneficial or Neutral",
  "confidence": 85,
  "summary": "2 simple sentences: what it is and whether the gardener should worry",
  "what_it_does": ["2 to 3 short points on what it does to plants or to other insects"],
  "signs": ["2 to 4 signs of its presence on a plant (or what it looks like if it is beneficial)"],
  "do_this": ["2 to 4 simple actions to take today"],
  "natural_control": ["2 to 3 safe, natural ways to control it (for a beneficial insect, how to attract and keep it)"],
  "protect_note": "one sentence, e.g. which beneficial insects to avoid harming, or null"
}
"confidence" is 0 to 100. Use simple words. Never invent facts. If you cannot tell the species, give the closest group and lower the confidence.
If the photo has no insect or similar creature (spider, beetle, caterpillar, snail all count), reply {"is_insect": false}.`;

app.post("/api/pest", async (req, res) => {
  try {
    if (missingKey(res)) return;
    const img = splitImage(req.body.image);
    if (!img) return res.status(400).json({ error: "No valid image sent" });

    const out = await callGemini({
      contents: [{ parts: [{ text: PEST_PROMPT }, { inline_data: { mime_type: img.mimeType, data: img.base64 } }] }],
      generationConfig: { responseMimeType: "application/json" }
    });
    if (!out.ok) return res.status(out.status).json({ error: out.error });

    try {
      res.json({ result: parseJSON(out.text) });
    } catch {
      res.status(502).json({ error: "The AI answer could not be read. Please try again." });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ======================================================================
//  4. PLANT COMPATIBILITY                                   (compat.html)
// ======================================================================
const COMPAT_PROMPT = (a, b) => `You are a companion-planting expert. Decide whether these two plants grow well together in the same garden bed or pot:
Plant 1: ${a}
Plant 2: ${b}
Reply with ONLY a JSON object in exactly this shape:
{
  "is_valid": true,
  "score": 80,
  "verdict": "Great match, Good match, Risky or Bad match",
  "summary": "2 to 3 simple sentences explaining the verdict",
  "benefits": ["2 to 4 short ways they help each other (pests, shade, nutrients, pollination, space)"],
  "risks": ["2 to 4 short problems (competition, shared diseases, allelopathy, different water needs), or an empty list if none"],
  "tips": {
    "spacing": "short advice",
    "sunlight": "short advice",
    "water": "short advice",
    "soil": "short advice"
  },
  "alternatives": ["2 to 4 plants that grow better next to Plant 1 when the score is below 70, or an empty list"]
}
"score" is 0 to 100 (70+ good, 40-69 risky, below 40 bad). Use simple words. Never invent facts.
If either name is not a real plant, reply {"is_valid": false}.`;

app.post("/api/compat", async (req, res) => {
  try {
    if (missingKey(res)) return;
    const a = String(req.body.plant1 || "").trim().slice(0, 60);
    const b = String(req.body.plant2 || "").trim().slice(0, 60);
    if (!a || !b) return res.status(400).json({ error: "Send two plant names" });

    const out = await callGemini({
      contents: [{ parts: [{ text: COMPAT_PROMPT(a, b) }] }],
      generationConfig: { responseMimeType: "application/json" }
    });
    if (!out.ok) return res.status(out.status).json({ error: out.error });

    try {
      res.json({ result: parseJSON(out.text) });
    } catch {
      res.status(502).json({ error: "The AI answer could not be read. Please try again." });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));