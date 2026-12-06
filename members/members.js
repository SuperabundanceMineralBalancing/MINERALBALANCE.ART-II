/* Members area – login with Supabase, plain JavaScript, no libraries.
   Only the public "publishable" key is here; it is meant to be public.
   Who may see what is decided by Supabase on the server, never by this file. */
(function () {
  "use strict";
  var SB = "https://xelejxnldbblbliewynm.supabase.co";
  var KEY = "sb_publishable_c4-BpLzR7B-zP4eud7Mw4w_yOqlub90";
  var STORE = "sa-members-session";
  var HOME = "/members/";
  var WELCOME = "/members/welcome/";

  function api(path, opts) {
    opts = opts || {};
    var headers = { "apikey": KEY, "Content-Type": "application/json" };
    if (opts.token) headers["Authorization"] = "Bearer " + opts.token;
    return fetch(SB + path, { method: opts.method || "GET", headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) { return r.text().then(function (t) { var d = {}; try { d = t ? JSON.parse(t) : {}; } catch (e) {} return { ok: r.ok, status: r.status, data: d }; }); });
  }
  function save(s) { try { localStorage.setItem(STORE, JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || (Math.floor(Date.now() / 1000) + (s.expires_in || 3600)) })); } catch (e) {} }
  function load() { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { return null; } }
  function clear() { try { localStorage.removeItem(STORE); } catch (e) {} }

  // a valid session (refreshed if it ran out), or null
  function session() {
    var s = load();
    if (!s || !s.refresh_token) return Promise.resolve(null);
    if (s.expires_at && s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s);
    return api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } })
      .then(function (r) { if (r.ok) { save(r.data); return load(); } clear(); return null; })
      .catch(function () { return null; });
  }

  function $(id) { return document.getElementById(id); }
  function show(el, text, kind) { el.textContent = text; el.className = "msg " + (kind || "err"); el.hidden = false; }
  function busy(btn, on) { btn.disabled = on; }
  function niceError(r) {
    var m = (r.data && (r.data.error_description || r.data.msg || r.data.message)) || "";
    if (r.status === 400 && /invalid/i.test(m)) return "Email or password is not correct.";
    if (r.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
    return m || "Something went wrong. Please try again.";
  }

  // ---------- login page ----------
  function loginPage() {
    var views = { login: $("v-login"), forgot: $("v-forgot"), newpw: $("v-newpw") };
    function view(name) { Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; }); }

    // coming back from an email link (password reset or invitation)
    var hash = new URLSearchParams(location.hash.slice(1));
    if (hash.get("access_token") && /recovery|invite|signup/.test(hash.get("type") || "")) {
      save({ access_token: hash.get("access_token"), refresh_token: hash.get("refresh_token"), expires_in: Number(hash.get("expires_in") || 3600) });
      history.replaceState(null, "", HOME);
      view("newpw");
    } else if (hash.get("error_description")) {
      history.replaceState(null, "", HOME);
      view("login");
      show($("m-login"), "This link is no longer valid. Please ask for a new one.");
    } else {
      session().then(function (s) { if (s) location.replace(WELCOME); });
      view("login");
    }

    $("f-login").addEventListener("submit", function (e) {
      e.preventDefault();
      var b = $("b-login"); busy(b, true); $("m-login").hidden = true;
      api("/auth/v1/token?grant_type=password", { method: "POST", body: { email: $("i-email").value.trim(), password: $("i-pw").value } })
        .then(function (r) { if (r.ok) { save(r.data); location.replace(WELCOME); } else { show($("m-login"), niceError(r)); busy(b, false); } })
        .catch(function () { show($("m-login"), "No connection. Please check your internet."); busy(b, false); });
    });

    $("go-forgot").addEventListener("click", function () { $("i-femail").value = $("i-email").value; view("forgot"); });
    $("go-login").addEventListener("click", function () { view("login"); });

    $("f-forgot").addEventListener("submit", function (e) {
      e.preventDefault();
      var b = $("b-forgot"); busy(b, true);
      api("/auth/v1/recover?redirect_to=" + encodeURIComponent(location.origin + HOME), { method: "POST", body: { email: $("i-femail").value.trim() } })
        .then(function () { show($("m-forgot"), "If this email has an account, a link to set a new password is on its way.", "ok"); busy(b, false); })
        .catch(function () { show($("m-forgot"), "No connection. Please check your internet."); busy(b, false); });
    });

    $("f-newpw").addEventListener("submit", function (e) {
      e.preventDefault();
      var pw = $("i-new").value, b = $("b-newpw");
      if (pw.length < 10) { show($("m-newpw"), "Please use at least 10 characters."); return; }
      busy(b, true);
      session().then(function (s) {
        if (!s) { show($("m-newpw"), "This link is no longer valid. Please ask for a new one."); busy(b, false); return; }
        api("/auth/v1/user", { method: "PUT", token: s.access_token, body: { password: pw } })
          .then(function (r) { if (r.ok) location.replace(WELCOME); else { show($("m-newpw"), niceError(r)); busy(b, false); } });
      });
    });
  }

  // ---------- welcome page (only for logged-in people) ----------
  function welcomePage() {
    session().then(function (s) {
      if (!s) { location.replace(HOME); return; }
      return api("/auth/v1/user", { token: s.access_token }).then(function (r) {
        if (!r.ok) { clear(); location.replace(HOME); return; }
        $("who").textContent = r.data.email || "";
        document.body.hidden = false;
      });
    });
    $("b-logout").addEventListener("click", function () {
      var s = load();
      var done = function () { clear(); location.replace(HOME); };
      if (s) api("/auth/v1/logout", { method: "POST", token: s.access_token }).then(done, done); else done();
    });
  }

  if (document.body.dataset.page === "welcome") welcomePage(); else loginPage();
})();
