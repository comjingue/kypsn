/* KYPSN 익명 방문 통계 + 뉴스레터 구독 폼
   - 쿠키 없음. 방문자 id(vid)는 localStorage, 방문 id(sid)는 sessionStorage의 무작위 값.
   - IP·이름은 이 스크립트가 보내지 않는다(구독 폼에 직접 적은 이메일·이름만 /subscribe로 간다).
   - Do Not Track / Global Privacy Control이 켜져 있으면 행동 기록을 보내지 않는다(구독 폼은 동작).
   - 기록하는 것: 페이지 보기, 스크롤 25/50/75/100%, 섹션 노출·머문 시간, 클릭 위치·대상, CTA 노출·클릭, 구독 시작·성공·실패. */
(function () {
  "use strict";
  var me = document.currentScript;
  var END = (me && me.getAttribute("data-endpoint")) || "";
  if (!END) return;
  var CLARITY = me && me.getAttribute("data-clarity");

  var dnt = navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  var bot = /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent);
  var TRACK = !dnt && !bot && location.hostname !== "localhost" && location.protocol !== "file:";

  function rid() { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 20); }
  function store(s, k) {
    try { var v = s.getItem(k); if (!v) { v = rid(); s.setItem(k, v); } return v; } catch (e) { return rid(); }
  }
  var vid = store(window.localStorage, "kypsn_vid");
  var sid = store(window.sessionStorage, "kypsn_sid");
  var page = location.pathname.replace(/index\.html$/, "") || "/";

  var q = [];
  function docH() { return Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0); }
  function push(t, k, s, v, x, y) {
    if (!TRACK) return;
    var e = { t: t };
    if (k != null) e.k = String(k).slice(0, 80);
    if (s != null) e.s = String(s).slice(0, 40);
    if (v != null) e.v = Math.round(v * 100) / 100;
    if (x != null) e.x = Math.round(x * 1000) / 1000;
    if (y != null) e.y = Math.round(y);
    q.push(e);
    if (q.length >= 40) flush();
  }
  function flush() {
    if (!TRACK || !q.length) return;
    var body = JSON.stringify({
      vid: vid, sid: sid, page: page,
      vw: window.innerWidth, vh: window.innerHeight, dh: docH(),
      ref: refDomain(), ev: q.splice(0, 60)
    });
    var url = END + "/e";
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }))) return;
    } catch (e) { /* fall through */ }
    try { fetch(url, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" }, mode: "cors" }); } catch (e) { /* 무시 */ }
  }
  function refDomain() {
    try {
      if (!document.referrer) return "direct";
      var h = new URL(document.referrer).hostname;
      return h === location.hostname ? "internal" : h;
    } catch (e) { return ""; }
  }
  setInterval(flush, 10000);

  // 섹션 이름 찾기
  function secOf(el) { var s = el && el.closest ? el.closest("[data-sec]") : null; return s ? s.getAttribute("data-sec") : null; }

  // 1) 페이지 보기
  push("pv");

  // 2) 스크롤 깊이
  var maxPct = 0, marks = [25, 50, 75, 100], hit = {};
  function onScroll() {
    var h = docH() - window.innerHeight;
    var pct = h <= 0 ? 100 : Math.min(100, Math.round((window.scrollY / h) * 100));
    if (pct > maxPct) maxPct = pct;
    for (var i = 0; i < marks.length; i++) {
      if (pct >= marks[i] && !hit[marks[i]]) { hit[marks[i]] = 1; push("scroll", null, null, marks[i]); }
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });

  // 3) 섹션 노출·머문 시간, CTA 노출
  var secs = [].slice.call(document.querySelectorAll("[data-sec]"));
  var ctas = [].slice.call(document.querySelectorAll("[data-cta]"));
  var seen = {}, since = {}, dwell = {}, ctaSeen = {};
  function stopTimer(name) {
    if (since[name]) { dwell[name] = (dwell[name] || 0) + (Date.now() - since[name]) / 1000; since[name] = 0; }
  }
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (en) {
        var name = en.target.getAttribute("data-sec");
        var visible = en.isIntersecting && (en.intersectionRatio >= 0.4 || en.intersectionRect.height >= window.innerHeight * 0.5);
        if (visible) {
          if (!seen[name]) { seen[name] = 1; push("sec", null, name); }
          if (!since[name] && !document.hidden) since[name] = Date.now();
        } else stopTimer(name);
      });
    }, { threshold: [0, 0.4, 0.6, 1] });
    secs.forEach(function (s) { io.observe(s); });

    var io2 = new IntersectionObserver(function (list) {
      list.forEach(function (en) {
        var k = en.target.getAttribute("data-cta");
        if (en.isIntersecting && en.intersectionRatio >= 0.5 && !ctaSeen[k]) { ctaSeen[k] = 1; push("cta_view", k, secOf(en.target)); }
      });
    }, { threshold: [0.5] });
    ctas.forEach(function (c) { io2.observe(c); });
  }
  function dumpDwell() {
    Object.keys(since).forEach(stopTimer);
    Object.keys(dwell).forEach(function (n) { if (dwell[n] >= 1) push("dwell", null, n, Math.min(dwell[n], 3600)); });
    dwell = {};
  }

  // 4) 클릭 (위치는 문서 폭 대비 x, 문서 위에서 y px)
  function label(el) {
    var c = el.closest("[data-cta]");
    if (c && c.tagName !== "FORM") return c.getAttribute("data-cta");
    var t = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim();
    if (!t && el.tagName === "IMG") t = "img:" + (el.getAttribute("alt") || "");
    var href = el.getAttribute && el.getAttribute("href");
    if (href && /^mailto:/i.test(href)) href = "mailto";
    return (t.slice(0, 50) || el.tagName.toLowerCase()) + (href ? " | " + href.slice(0, 26) : "");
  }
  document.addEventListener("click", function (ev) {
    var el = ev.target.closest ? ev.target.closest("a,button,[data-cta],figure,summary,input,select,label") : null;
    var x = ev.pageX / Math.max(1, document.documentElement.scrollWidth);
    var y = ev.pageY;
    if (!el) { push("click", "(빈 곳)", secOf(ev.target), null, x, y); return; }
    if (el.matches("input,select,label") && el.closest("[data-sub-form]")) return; // 폼 칸 클릭은 sub_start로 센다
    var c = el.closest("[data-cta]");
    if (c && c.tagName !== "FORM") push("cta_click", c.getAttribute("data-cta"), secOf(c));
    push("click", label(el), secOf(el), null, x, y);
  }, true);

  // 5) 떠날 때
  var left = false;
  function leave() {
    if (left) return;
    left = true;
    dumpDwell();
    push("leave", null, null, maxPct);
    flush();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { dumpDwell(); flush(); }
    else { left = false; secs.forEach(function (s) { var n = s.getAttribute("data-sec"); if (seen[n] && !since[n]) { var r = s.getBoundingClientRect(); if (r.bottom > 0 && r.top < window.innerHeight) since[n] = Date.now(); } }); }
  });
  window.addEventListener("pagehide", leave);

  // 6) Microsoft Clarity(선택): data-clarity에 프로젝트 id를 넣었을 때만 불러온다
  if (TRACK && CLARITY && /^[a-z0-9]{6,20}$/i.test(CLARITY)) {
    (function (c, l, a, r, i) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      var t = l.createElement(r); t.async = 1; t.src = "https://www.clarity.ms/tag/" + i;
      var y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, "clarity", "script", CLARITY);
  }

  // 7) 구독 폼
  var EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
  [].slice.call(document.querySelectorAll("[data-sub-form]")).forEach(function (f) {
    var src = f.getAttribute("data-source") || f.getAttribute("data-cta") || "subscribe";
    var msg = f.querySelector(".sub-msg");
    var btn = f.querySelector("button[type=submit]");
    var started = false;
    function say(text, ok) { if (!msg) return; msg.textContent = text; msg.className = "sub-msg " + (ok ? "ok" : "err"); }
    f.addEventListener("focusin", function () { if (!started) { started = true; push("sub_start", src, secOf(f)); } });
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var email = (f.elements.email.value || "").trim();
      if (!EMAIL_RE.test(email)) { say("이메일 주소를 확인해 주세요.", false); push("sub_err", src, secOf(f), 1); f.elements.email.focus(); return; }
      if (!f.elements.consent.checked) { say("개인정보 수집·이용에 동의해 주세요.", false); push("sub_err", src, secOf(f), 2); return; }
      if (btn) btn.disabled = true;
      say("보내는 중…", true);
      fetch(END + "/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email, name: (f.elements.name && f.elements.name.value || "").trim(), role: f.elements.role ? f.elements.role.value : "",
          source: src, page: page, vid: vid, consent: true, website: f.elements.website ? f.elements.website.value : ""
        })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
      }).then(function (res) {
        if (res.ok && res.j && res.j.ok) {
          say("구독 신청이 접수되었습니다. 다음 소식부터 메일로 보내 드리겠습니다.", true);
          push("sub_ok", src, secOf(f));
          f.reset();
        } else {
          say((res.j && res.j.error) || "잠시 후 다시 시도해 주세요.", false);
          push("sub_err", src, secOf(f), 3);
        }
      }).catch(function () {
        say("연결이 원활하지 않습니다. office@kypsn.org로 '소식 받기'라고 메일을 보내 주셔도 됩니다.", false);
        push("sub_err", src, secOf(f), 4);
      }).then(function () { if (btn) btn.disabled = false; flush(); });
    });
  });
})();
