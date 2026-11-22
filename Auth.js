// public/auth.js
// - shows a "Sign in" button in the top menu, right after "Help" (or "Hi, Name" + "Log out" when logged in)
// - when a visitor who is NOT logged in tries to use anything (scan, identify, chat, send, check...)
//   the sign in / sign up pop-up appears
// - the server added this file automatically to the feature pages
// - on a public page (home, about) add:  <script src="auth.js" data-button-only></script>
//   to get only the button, with no pop-up on clicks
(function () {
  const BUTTON_ONLY = !!(document.currentScript && document.currentScript.hasAttribute("data-button-only"));
  const KEYS = ["scans", "open", "doctorChat", "doctorPlant", "uid"];   // per-user data kept in localStorage
  const _fetch = window.fetch.bind(window);
  let loggedIn = null;   // null = still checking, true / false afterwards

  const css = `
  #authGate{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:16px;background:rgba(11,33,24,.8);backdrop-filter:blur(6px);font-family:Poppins,system-ui,sans-serif}
  #authGate .card{position:relative;width:100%;max-width:400px;background:#fff;border-radius:18px;padding:28px 26px;color:#14231b;box-shadow:0 20px 60px rgba(0,0,0,.35)}
  #authGate .x{position:absolute;top:10px;right:12px;width:32px;height:32px;border:0;border-radius:50%;background:#eef4f0;color:#33443a;font-size:18px;line-height:1;cursor:pointer}
  #authGate h2{font-size:22px;color:#0b2118;margin-bottom:4px}
  #authGate .s{font-size:13px;line-height:1.5;color:#5d6b63;margin-bottom:16px}
  #authGate .tabs{display:flex;gap:8px;margin-bottom:16px}
  #authGate .tabs button{flex:1;height:38px;border-radius:999px;border:1.5px solid #146c3c;background:#fff;color:#146c3c;font:500 14px Poppins,system-ui,sans-serif;cursor:pointer}
  #authGate .tabs button.on{background:#146c3c;color:#fff}
  #authGate input{width:100%;height:44px;margin-bottom:10px;padding:0 14px;border:1.5px solid #cfe3d6;border-radius:10px;font:14px Poppins,system-ui,sans-serif;outline:none;color:#14231b;background:#fff}
  #authGate input:focus{border-color:#22a65a}
  #authGate .go{width:100%;height:46px;border:0;border-radius:999px;background:#146c3c;color:#fff;font:500 15px Poppins,system-ui,sans-serif;cursor:pointer}
  #authGate .go:disabled{opacity:.6;cursor:wait}
  #authGate .err{min-height:20px;margin:2px 0 10px;font-size:13px;color:#b3341f}
  #authGate.login .reg{display:none}
  .authNav{display:flex;align-items:center;gap:10px;font-size:13px;list-style:none}
  .authNav button{border:1.5px solid #146c3c;background:#146c3c;color:#fff;border-radius:999px;padding:6px 16px;font:500 13px Poppins,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
  .authNav button.out{background:none;color:inherit;border:1px solid #d9e3dd;padding:4px 12px;font-size:12px}
  `;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  const wipe = () => KEYS.forEach(k => localStorage.removeItem(k));

  // ---------- THE POP-UP ----------
  let gate;
  function hideGate() {
    if (!gate) return;
    gate.remove();
    gate = null;
    document.body.style.overflow = "";
  }

  function showGate(message) {
    if (gate) return;
    gate = document.createElement("div");
    gate.id = "authGate";
    gate.className = "login";
    gate.innerHTML = `
      <div class="card">
        <button class="x" type="button" aria-label="Close">&times;</button>
        <h2>Sign in to continue</h2>
        <p class="s">${message || "Log in or create a free account to scan plants and use the tools. Your scans are saved to your account and you stay logged in next time."}</p>
        <div class="tabs">
          <button type="button" data-m="login" class="on">Log in</button>
          <button type="button" data-m="register">Sign up</button>
        </div>
        <div class="reg">
          <input id="agName" placeholder="First name" autocomplete="given-name">
          <input id="agSurname" placeholder="Surname" autocomplete="family-name">
        </div>
        <input id="agEmail" type="email" placeholder="Email" autocomplete="email">
        <input id="agPass" type="password" placeholder="Password (min 6 characters)" autocomplete="current-password">
        <div class="err" id="agErr"></div>
        <button class="go" id="agGo" type="button">Log in</button>
      </div>`;
    document.body.appendChild(gate);
    document.body.style.overflow = "hidden";

    const $ = id => gate.querySelector("#" + id);
    const go = $("agGo"), err = $("agErr");

    gate.querySelector(".x").addEventListener("click", hideGate);
    gate.addEventListener("mousedown", e => { if (e.target === gate) hideGate(); });
    document.addEventListener("keydown", function esc(e) {
      if (e.key === "Escape") { hideGate(); document.removeEventListener("keydown", esc); }
    });

    gate.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => {
      const m = b.dataset.m;
      gate.className = m === "login" ? "login" : "register";
      gate.querySelectorAll(".tabs button").forEach(x => x.classList.toggle("on", x === b));
      go.textContent = m === "login" ? "Log in" : "Create account";
      $("agPass").autocomplete = m === "login" ? "current-password" : "new-password";
      err.textContent = "";
    }));

    async function submit() {
      const mode = gate.classList.contains("login") ? "login" : "register";
      const body = { femail: $("agEmail").value.trim(), fpassword: $("agPass").value };
      if (mode === "register") {
        body.fname = $("agName").value.trim();
        body.fsurname = $("agSurname").value.trim();
      }
      go.disabled = true;
      err.textContent = "";
      try {
        const r = await _fetch("/auth/" + mode, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        const d = await r.json();
        if (!r.ok) { err.textContent = d.error || "Something went wrong."; return; }
        wipe();                                   // never show the previous person's data
        localStorage.setItem("uid", d.user.id);
        location.reload();                        // page restarts as a logged-in user
      } catch {
        err.textContent = "Could not reach the server. Is it running?";
      } finally {
        go.disabled = false;
      }
    }
    go.addEventListener("click", submit);
    gate.addEventListener("keydown", e => { if (e.key === "Enter") submit(); });
    setTimeout(() => { const f = $("agEmail"); if (f) f.focus(); }, 50);
  }

  window.openSignIn = () => showGate();   // used by the Sign in button that is written in each page

  // ---------- MENU BUTTON (right after "Help") ----------
  function menuSlot() {
    const ul = document.querySelector("nav ul");
    if (!ul) return null;
    const help = [...ul.querySelectorAll("li")].find(li => li.textContent.trim().toLowerCase() === "help");
    return { ul, after: help || null };
  }

  function putInMenu(li) {
    const old = document.querySelector("nav .authNav");
    if (old) old.remove();
    const slot = menuSlot();
    if (!slot) return;
    if (slot.after) slot.after.insertAdjacentElement("afterend", li);
    else slot.ul.appendChild(li);
  }

  function showSignInButton() {
    const li = document.createElement("li");
    li.className = "authNav";
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "Sign in";
    b.addEventListener("click", () => showGate());
    li.appendChild(b);
    putInMenu(li);
  }

  function showUserButtons(user) {
    const li = document.createElement("li");
    li.className = "authNav";
    const hi = document.createElement("span");
    hi.textContent = "Hi, " + user.fname;
    const out = document.createElement("button");
    out.type = "button";
    out.className = "out";
    out.textContent = "Log out";
    out.addEventListener("click", async () => {
      await _fetch("/auth/logout", { method: "POST" });
      wipe();
      location.href = "index.html";
    });
    li.append(hi, out);
    putInMenu(li);
  }

  // ---------- ASK TO SIGN IN WHEN A VISITOR TRIES TO USE SOMETHING ----------
  function guardActions() {
    if (BUTTON_ONLY) return;
    const inGate = el => el.closest("#authGate");
    const keep = el => el.closest("nav, a, .authNav");

    // clicks on buttons, the upload box, chips, labels...
    document.addEventListener("click", e => {
      if (loggedIn !== false) return;
      const t = e.target;
      if (inGate(t) || keep(t)) return;
      if (t.closest("button, input, textarea, select, label, #dropBox, [data-q]")) {
        e.preventDefault();
        e.stopPropagation();
        showGate();
      }
    }, true);

    // typing into a box (chat, plant names) or pressing Enter
    document.addEventListener("focusin", e => {
      if (loggedIn !== false) return;
      const t = e.target;
      if (inGate(t) || keep(t)) return;
      if (t.matches("input, textarea, select")) {
        t.blur();
        showGate();
      }
    });
  }

  // ---------- START ----------
  async function init() {
    guardActions();
    try {
      const r = await _fetch("/auth/me");
      if (!r.ok) {
        loggedIn = false;
        showSignInButton();
        return;
      }
      const { user } = await r.json();
      if (localStorage.getItem("uid") !== String(user.id)) {   // a different person used this browser before
        wipe();
        localStorage.setItem("uid", user.id);
        location.reload();
        return;
      }
      loggedIn = true;
      showUserButtons(user);
    } catch {
      loggedIn = null;   // server offline: the pages show their own error
    }
  }

  // if the login ends while the page is open, any /api call that answers 401 brings the pop-up back
  window.fetch = async (...args) => {
    const r = await _fetch(...args);
    if (r.status === 401 && String(args[0]).startsWith("/api")) {
      loggedIn = false;
      showSignInButton();
      showGate();
    }
    return r;
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();