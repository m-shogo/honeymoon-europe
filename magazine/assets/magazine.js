// チェックリストとメモを、この端末のブラウザにだけ保存する。
(function () {
  var page = document.body.getAttribute("data-page") || "page";
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境でも表示は続ける */ } }
  };
  document.querySelectorAll("input[type=checkbox][data-k]").forEach(function (box) {
    var key = "techo:" + page + ":" + box.getAttribute("data-k");
    box.checked = store.get(key) === "1";
    box.addEventListener("change", function () { store.set(key, box.checked ? "1" : "0"); });
  });
  document.querySelectorAll("textarea[data-memo]").forEach(function (area) {
    var key = "techo:" + page + ":memo:" + area.getAttribute("data-memo");
    area.value = store.get(key) || "";
    var t;
    area.addEventListener("input", function () {
      clearTimeout(t);
      t = setTimeout(function () { store.set(key, area.value); }, 300);
    });
    if (area.id === "field-bookings") area.addEventListener("change", function () {
      clearTimeout(t);
      store.set(key, area.value);
    });
  });

  // 写真の帯・ページ内メニューから、その場所／欄を開いて移動
  function openTarget(id) {
    var el = document.getElementById(id);
    if (!el) return;
    var d = el.tagName === "DETAILS" ? el : el.querySelector("details");
    if (d) d.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    if (history.replaceState) history.replaceState(null, "", "#" + id);
  }
  document.querySelectorAll("[data-open]").forEach(function (a) {
    a.addEventListener("click", function (ev) { ev.preventDefault(); openTarget(a.getAttribute("data-open")); });
  });
  if (location.hash.length > 1) { var h = location.hash.slice(1); if (document.getElementById(h)) setTimeout(function () { openTarget(h); }, 50); }

  // 詳細の最後の「閉じる」：閉じて、その項目の位置に戻る
  document.querySelectorAll("[data-close]").forEach(function (b) {
    b.addEventListener("click", function () {
      var d = b.closest("details"); if (!d) return;
      d.open = false;
      var li = d.parentElement; if (li && li.scrollIntoView) li.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });


  // ひとことフレーズ：場面で絞り込み
  document.querySelectorAll(".pr-tabs").forEach(function (box) {
    box.addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b) return;
      box.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
      var cat = b.getAttribute("data-cat");
      box.parentElement.querySelectorAll(".pr").forEach(function (r) {
        r.hidden = cat === "today" ? r.getAttribute("data-focus") !== "1" : (cat !== "all" && r.getAttribute("data-cat") !== cat);
      });
    });
  });

  // 読み上げ：やわらかい自然な声を優先。低い声・効果音的な声（Whisper, Bad News など）は使わない
  var PREFER = {
    it: ["Alice", "Federica", "Emma", "Elsa", "Isabella", "Google italiano", "Microsoft Elsa"],
    es: ["Mónica", "Monica", "Marisol", "Paulina", "Helena", "Google español", "Microsoft Helena", "Microsoft Elvira"],
    fr: ["Audrey", "Amélie", "Amelie", "Marie", "Aurélie", "Google français", "Microsoft Denise", "Microsoft Julie"],
    en: ["Samantha", "Ava", "Allison", "Susan", "Karen", "Google US English", "Microsoft Aria", "Microsoft Jenny", "Microsoft Zira"]
  };
  var AVOID = /(Whisper|Bad News|Good News|Bahh|Bells|Boing|Bubbles|Cellos|Jester|Organ|Superstar|Trinoids|Wobble|Zarvox|Albert|Fred|Junior|Ralph|Kathy|Grandpa|Grandma|Rocko|Shelley|Eddy|Reed|Sandy|Flo|Deranged|Hysterical|Pipe Organ|Luca|Jorge|Diego|Thomas|Jacques|Daniel|Alex|Aaron|Arthur|Nicolas|Diego)/i;
  var voices = [];
  function loadVoices() { try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; } }
  function pickVoice(lang) {
    var base = lang.slice(0, 2);
    var cand = voices.filter(function (v) { return v.lang && v.lang.replace("_", "-").toLowerCase().indexOf(base) === 0 && !AVOID.test(v.name); });
    if (!cand.length) return null;
    function score(v) {
      var s = 0, pref = PREFER[base] || [];
      for (var i = 0; i < pref.length; i++) if (v.name.indexOf(pref[i]) >= 0) { s += 100 - i; break; }
      if (/premium|enhanced|natural|neural/i.test(v.name)) s += 30;
      if (v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase()) s += 10;
      if (v.localService) s += 2;
      return s;
    }
    cand.sort(function (a, b) { return score(b) - score(a); });
    return cand[0];
  }
  if ("speechSynthesis" in window) {
    loadVoices();
    if (window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
  } else {
    document.body.classList.add("no-tts");
  }
  document.querySelectorAll(".say").forEach(function (b) {
    b.addEventListener("click", function () {
      try {
        if (!voices.length) loadVoices();
        var lang = b.getAttribute("data-lang");
        var text = b.getAttribute("data-say").replace(/\s*\/\s*/g, ", ").replace(/…/g, "");
        var u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        var v = pickVoice(lang); if (v) u.voice = v;
        u.rate = 0.95; u.pitch = 1.1;
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
        b.classList.add("on"); u.onend = function () { b.classList.remove("on"); };
      } catch (e) { /* 読み上げに対応しない端末では何もしない */ }
    });
  });

  // すべて開く／閉じる
  var allBtn = document.querySelector("[data-toggle-all]");
  if (allBtn) allBtn.addEventListener("click", function () {
    var items = document.querySelectorAll(".tl2 details");
    var open = allBtn.textContent.indexOf("開く") >= 0;
    items.forEach(function (d) { d.open = open; });
    allBtn.textContent = open ? "すべて閉じる" : "すべて開く";
  });

  // 上へボタン
  var top = document.querySelector(".totop");
  if (top) {
    var onScroll = function () { top.classList.toggle("show", window.scrollY > 700); };
    window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
    top.addEventListener("click", function (ev) { ev.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  }

  // 今いる欄をメニューで強調
  var links = Array.prototype.slice.call(document.querySelectorAll(".subnav a"));
  if (links.length && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (l) { l.classList.toggle("on", l.getAttribute("data-open") === en.target.id); });
      });
    }, { rootMargin: "-130px 0px -60% 0px" });
    links.forEach(function (l) { var t = document.getElementById(l.getAttribute("data-open")); if (t) io.observe(t); });
  }
  // ← → キーで前後の日へ
  document.addEventListener("keydown", function (ev) {
    if (/input|textarea/i.test((ev.target || {}).tagName || "")) return;
    var sel = ev.key === "ArrowLeft" ? ".next a:first-child" : ev.key === "ArrowRight" ? ".next a.r" : null;
    var a = sel && document.querySelector(sel);
    if (a) location.href = a.getAttribute("href");
  });


  // ---------- 版（出発日）の切り替えを覚える
  document.querySelectorAll("[data-edition-switch]").forEach(function (a) {
    a.addEventListener("click", function () { store.set("techo:g:edition", a.getAttribute("data-edition-switch")); });
  });
  if (document.body.getAttribute("data-page") === "index" && !location.hash && store.get("techo:g:edition") === "0201") {
    location.replace("feb01/index.html");
  }

  // ---------- 今日（旅行中は今日のページへ、出発前はカウントダウン）
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function tripInfo(el) {
    var st = (el.getAttribute("data-start") || "").split("-"), days = +el.getAttribute("data-days");
    var start = new Date(+st[0], +st[1] - 1, +st[2]);
    var now = new Date(); var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((today - start) / 86400000);
    return { diff: diff, days: days, n: diff + 1 };
  }
  var tl = document.querySelector("[data-today]");
  if (tl) {
    var ti = tripInfo(tl);
    if (ti.diff >= 0 && ti.diff < ti.days) {
      tl.href = "day" + pad(ti.n) + ".html#now"; tl.textContent = "今日 DAY" + pad(ti.n); tl.hidden = false;
    } else if (ti.diff < 0 && ti.diff > -120) {
      tl.href = "day01.html"; tl.textContent = "出発まで" + (-ti.diff) + "日"; tl.hidden = false;
    }
  }
  var tb = document.querySelector("[data-todaybar]");
  if (tb) {
    var t2 = tripInfo(tb), html;
    if (t2.diff >= 0 && t2.diff < t2.days) {
      html = '<a class="todaybar__go" href="day' + pad(t2.n) + '.html#now"><small>Today</small><b>今日は DAY ' + pad(t2.n) + '</b><span>今日のページを開く →</span></a>';
    } else if (t2.diff < 0) {
      html = '<a class="todaybar__go" href="day01.html"><small>Countdown</small><b>出発まで あと ' + (-t2.diff) + ' 日</b><span>' + (tb.getAttribute("data-depart") || "") + ' ／ DAY01を開く →</span></a>';
    } else {
      html = '<a class="todaybar__go" href="day13.html"><small>Welcome home</small><b>おかえりなさい</b><span>13日間のアルバムへ →</span></a>';
    }
    tb.innerHTML = html;
  }

  // ---------- 予約済みの印（スポットIDごと。表紙・各日で連動）
  function bookKey(id) { return "techo:booked:" + id; }
  function paintBooked() {
    document.querySelectorAll("[data-book]").forEach(function (el) {
      el.classList.toggle("booked", store.get(bookKey(el.getAttribute("data-book"))) === "1");
    });
    document.querySelectorAll("[data-book-toggle]").forEach(function (b) {
      b.checked = store.get(bookKey(b.getAttribute("data-book-toggle"))) === "1";
    });
    var sum = document.querySelector("[data-book-sum]");
    if (sum) {
      var all = document.querySelectorAll(".bk"), done = document.querySelectorAll(".bk.booked").length;
      sum.innerHTML = "<b>" + done + " / " + all.length + "</b> 予約済み";
    }
  }
  document.querySelectorAll("[data-book-toggle]").forEach(function (b) {
    b.addEventListener("click", function (ev) { ev.stopPropagation(); });
    b.addEventListener("change", function () {
      store.set(bookKey(b.getAttribute("data-book-toggle")), b.checked ? "1" : "0");
      paintBooked();
    });
  });
  // 発売日まで何日か
  document.querySelectorAll("[data-open-date]").forEach(function (el) {
    var p = el.getAttribute("data-open-date").split("-");
    var d = new Date(+p[0], +p[1] - 1, +p[2]), now = new Date();
    var days = Math.ceil((d - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    el.textContent += days <= 0 ? "（発売中のはず・早めに）" : "（あと" + days + "日）";
    el.classList.toggle("now", days <= 7);
  });
  paintBooked();

  // ---------- ホテル住所カード
  var dlg = document.getElementById("hotel-dlg");
  function hotelKey(c) { return "techo:hotel:" + c; }
  function readHotel(c) {
    var raw = store.get(hotelKey(c));
    if (raw) {
      try { return JSON.parse(raw) || {}; } catch (e) { /* Use the edition default. */ }
    }
    var chip = document.querySelector("[data-hotel='" + c + "'][data-default-name]");
    return chip ? { name: chip.dataset.defaultName, addr: chip.dataset.defaultAddr, tel: "" } : {};
  }
  function labelHotels() {
    document.querySelectorAll("[data-hotel]").forEach(function (chip) {
      var h = readHotel(chip.getAttribute("data-hotel"));
      var lab = chip.querySelector("[data-hotel-label]");
      if (lab) lab.textContent = h.name ? h.name : "ホテルを登録する";
      chip.classList.toggle("set", !!h.name);
    });
    var fieldHotel = document.querySelector("[data-field-hotel]");
    var hotelChip = document.querySelector("[data-hotel]");
    if (fieldHotel && hotelChip) {
      var hotel = readHotel(hotelChip.dataset.hotel);
      var address = [hotel.name, hotel.addr].filter(Boolean).join(" · ");
      var route = fieldHotel.querySelector("[data-field-hotel-route]");
      fieldHotel.querySelector("[data-field-hotel-address]").textContent = address || "ホテル住所を登録できます。";
      route.hidden = !address;
      if (address) route.href = "https://www.google.com/maps/dir/?" + new URLSearchParams({
        api: "1", destination: [hotel.name, hotel.addr, hotelChip.dataset.cityName].filter(Boolean).join(", ")
      });
      else route.removeAttribute("href");
    }
  }
  labelHotels();
  if (dlg) {
    var curChip = null;
    var form = dlg.querySelector("form");
    var v = function (k) { return dlg.querySelector('[data-v="' + k + '"]'); };
    var fieldHotelOpen = document.querySelector("[data-field-hotel-open]");
    if (fieldHotelOpen) fieldHotelOpen.addEventListener("click", function () {
      document.querySelector("[data-hotel]").click();
    });
    function showView() {
      var c = curChip.getAttribute("data-hotel"), h = readHotel(c);
      v("city").textContent = curChip.getAttribute("data-city-name") + "のホテル";
      v("phrase").textContent = curChip.getAttribute("data-phrase");
      v("phrase-en").textContent = curChip.getAttribute("data-phrase-en");
      v("name").textContent = h.name || ""; v("addr").textContent = h.addr || ""; v("tel").textContent = h.tel || "";
      v("map").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((h.name || "") + " " + (h.addr || ""));
      dlg.classList.remove("editing");
    }
    function showEdit() {
      var c = curChip.getAttribute("data-hotel"), h = readHotel(c);
      v("city2").textContent = curChip.getAttribute("data-city-name");
      form.name.value = h.name || ""; form.addr.value = h.addr || ""; form.tel.value = h.tel || "";
      dlg.classList.add("editing");
    }
    function openDlg() {
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    }
    function closeDlg() { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); }
    document.querySelectorAll("[data-hotel]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        curChip = chip;
        if (readHotel(chip.getAttribute("data-hotel")).name) showView(); else showEdit();
        openDlg();
      });
    });
    dlg.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-hd]"); if (!b) { if (ev.target === dlg) closeDlg(); return; }
      var act = b.getAttribute("data-hd");
      if (act === "close") closeDlg();
      if (act === "edit") showEdit();
      if (act === "save") {
        var h = { name: form.name.value.trim(), addr: form.addr.value.trim(), tel: form.tel.value.trim() };
        store.set(hotelKey(curChip.getAttribute("data-hotel")), JSON.stringify(h));
        labelHotels(); showView();
      }
    });
  }

  // ---------- オフライン保存
  var offState = document.querySelector("[data-offline-state]");
  function say(msg) { if (offState) offState.textContent = msg; }
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register((document.body.getAttribute("data-root") || "") + "sw.js").then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      if (document.querySelector('[data-offline="day"]')) countSaved();
    }).catch(function () { say("このブラウザでは電波なしで見るための保存が使えません。"); });
  } else {
    say("このブラウザでは電波なしで見るための保存が使えません。");
  }
  function pageImages(doc) {
    return Array.prototype.map.call((doc || document).querySelectorAll("img[src^='https://upload.wikimedia.org']"), function (i) { return i.getAttribute("src"); })
      .filter(function (u, i, a) { return a.indexOf(u) === i; });
  }
  function countSaved() {
    if (!window.caches) return;
    var urls = pageImages();
    caches.open("techo-media").then(function (c) {
      return Promise.all(urls.map(function (u) { return c.match(u).then(function (r) { return !!r; }); }));
    }).then(function (r) {
      var n = r.filter(Boolean).length;
      say(n >= urls.length ? "✓ この日の写真はすべて保存済み。電波がなくても見られます（地図は通信が必要）。"
                           : "文字とデザインは保存済み。写真は " + n + " / " + urls.length + " 枚を保存済み。");
    });
  }
  function saveUrls(urls, btn, bar) {
    if (!window.caches) { say("このブラウザでは保存できません。"); return Promise.resolve(); }
    btn.disabled = true; var done = 0, fail = 0;
    if (bar) { bar.hidden = false; bar.max = urls.length; bar.value = 0; }
    return caches.open("techo-media").then(function (c) {
      var i = 0;
      function next() {
        if (i >= urls.length) return Promise.resolve();
        var u = urls[i++];
        return c.match(u).then(function (hit) {
          if (hit) return;
          return fetch(u, { mode: "cors", credentials: "omit" }).then(function (r) { if (r.ok) return c.put(u, r); fail++; }).catch(function () { fail++; });
        }).then(function () {
          done++; if (bar) bar.value = done;
          say("写真を保存中… " + done + " / " + urls.length);
          return new Promise(function (res) { setTimeout(res, 120); }).then(next);
        });
      }
      return Promise.all([next(), next(), next()]);
    }).then(function () {
      btn.disabled = false;
      say(fail ? "保存しました（" + fail + " 枚は失敗。Wi‑Fiでもう一度押すと続きから保存します）。" : "✓ 写真の保存が終わりました。電波がなくても見られます（地図は通信が必要）。");
    });
  }
  var sd = document.querySelector("[data-save-day]");
  if (sd) sd.addEventListener("click", function () { saveUrls(pageImages(), sd, null); });
  var sa = document.querySelector("[data-save-all]");
  if (sa) sa.addEventListener("click", function () {
    sa.disabled = true; say("ページを確認中…");
    var pages = ["index.html", "flights.html"]; for (var i = 1; i <= 13; i++) pages.push("day" + pad(i) + ".html");
    Promise.all(pages.map(function (p) { return fetch(p).then(function (r) { return r.text(); }); })).then(function (texts) {
      var urls = [];
      texts.forEach(function (tx) {
        var doc = new DOMParser().parseFromString(tx, "text/html");
        pageImages(doc).forEach(function (u) { if (urls.indexOf(u) < 0) urls.push(u); });
      });
      return saveUrls(urls, sa, document.querySelector("[data-offline-progress]"));
    }).catch(function () { sa.disabled = false; say("保存に失敗しました。通信を確認してもう一度。"); });
  });


  // ---------- 全ページ共通のメモ（緊急連絡先など）
  document.querySelectorAll("textarea[data-gmemo]").forEach(function (area) {
    var key = "techo:g:" + area.getAttribute("data-gmemo"), tm;
    area.value = store.get(key) || "";
    area.addEventListener("input", function () { clearTimeout(tm); tm = setTimeout(function () { store.set(key, area.value); }, 300); });
  });

  // ---------- お金：円換算とふたりの割り勘
  function readJSON(k, d) { try { return JSON.parse(store.get(k) || "") || d; } catch (e) { return d; } }
  function yen(n) { return Math.round(n).toLocaleString("ja-JP") + " 円"; }
  function eur(n) { return "€" + (Math.round(n * 100) / 100).toLocaleString("ja-JP", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  document.querySelectorAll("[data-money]").forEach(function (box) {
    var day = +box.getAttribute("data-day");
    var rateIn = box.querySelector("[data-fx-rate]"), eurIn = box.querySelector("[data-fx-eur]"), out = box.querySelector("[data-fx-yen]");
    var saved = store.get("techo:g:fx"); if (saved) rateIn.value = saved;
    function rate() { return parseFloat(rateIn.value) || 0; }
    function conv() { var v = parseFloat(eurIn.value); out.textContent = isNaN(v) ? "— 円" : yen(v * rate()); }
    eurIn.addEventListener("input", conv);
    rateIn.addEventListener("input", function () { store.set("techo:g:fx", rateIn.value); conv(); render(); });
    var names = readJSON("techo:g:names", { a: "", b: "" });
    box.querySelectorAll("[data-name]").forEach(function (inp) {
      var w = inp.getAttribute("data-name"); inp.value = names[w] || "";
      inp.addEventListener("input", function () { names[w] = inp.value.trim(); store.set("techo:g:names", JSON.stringify(names)); render(); });
    });
    function nm(w) { return names[w] || w.toUpperCase(); }
    var list = box.querySelector("[data-exp-list]"), sum = box.querySelector("[data-exp-sum]");
    function render() {
      box.querySelector("[data-name-a]").textContent = nm("a"); box.querySelector("[data-name-b]").textContent = nm("b");
      var all = readJSON("techo:g:expenses", []);
      var rows = day ? all.filter(function (x) { return x.day === day; }) : all;
      list.innerHTML = rows.map(function (x) {
        return '<li><span>' + (day ? "" : "DAY" + ("0" + x.day).slice(-2) + " ") + x.what.replace(/[<>&]/g, "") + '</span><b>' + eur(x.eur) + '</b><small>' + nm(x.who) + '</small><button type="button" data-del="' + x.id + '" aria-label="削除">×</button></li>';
      }).join("") || '<li class="empty">まだありません</li>';
      var ta = 0, tb = 0; rows.forEach(function (x) { if (x.who === "a") ta += x.eur; else tb += x.eur; });
      var total = ta + tb, diff = (ta - tb) / 2;
      sum.innerHTML = (day ? "この日" : "全日") + "の合計 <b>" + eur(total) + "</b>（約" + yen(total * rate()) + "）<br>" +
        nm("a") + " " + eur(ta) + "／" + nm("b") + " " + eur(tb) +
        (Math.abs(diff) >= 0.01 ? "<br>半分ずつにするなら：<b>" + (diff > 0 ? nm("b") + " → " + nm("a") : nm("a") + " → " + nm("b")) + " " + eur(Math.abs(diff)) + "（約" + yen(Math.abs(diff) * rate()) + "）</b>" : "");
    }
    box.querySelector("[data-exp-form]").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = ev.target, v = parseFloat(f.eur.value);
      if (!f.what.value.trim() || isNaN(v)) return;
      var all = readJSON("techo:g:expenses", []);
      all.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), day: day || 0, what: f.what.value.trim(), eur: v, who: f.who.value });
      store.set("techo:g:expenses", JSON.stringify(all));
      f.what.value = ""; f.eur.value = ""; render();
    });
    list.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-del]"); if (!b) return;
      var all = readJSON("techo:g:expenses", []).filter(function (x) { return x.id !== b.getAttribute("data-del"); });
      store.set("techo:g:expenses", JSON.stringify(all)); render();
    });
    render();
  });

  // ---------- ふたりで共有（リンクで送って取り込む）
  function allData() {
    var o = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf("techo:") === 0) o[k] = localStorage.getItem(k); } } catch (e) {}
    return o;
  }
  function b64url(bytes) { var s = ""; bytes.forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64url(str) { var s = atob(str.replace(/-/g, "+").replace(/_/g, "/")); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function pack(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) {
      var cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return new Response(cs).arrayBuffer().then(function (buf) { return "z" + b64url(new Uint8Array(buf)); });
    }
    return Promise.resolve("p" + b64url(bytes));
  }
  function unpack(str) {
    var bytes = unb64url(str.slice(1));
    if (str[0] === "z") {
      var ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Response(ds).text().then(JSON.parse);
    }
    return Promise.resolve(JSON.parse(new TextDecoder().decode(bytes)));
  }
  var mk = document.querySelector("[data-share-make]");
  if (mk) mk.addEventListener("click", function () {
    var data = allData(), n = Object.keys(data).length, st = document.querySelector("[data-share-state]"), ta = document.querySelector("[data-share-url]");
    if (!n) { st.textContent = "まだ共有する記録がありません。"; return; }
    pack(data).then(function (code) {
      var url = location.href.split("#")[0].replace(/[^/]*$/, "") + "index.html#share=" + code;
      ta.value = url; ta.hidden = false;
      st.textContent = n + "件の記録をリンクにしました（" + url.length + "文字）。";
      if (navigator.share) { navigator.share({ title: "ふたりの欧州手帖の記録", url: url }).catch(function () {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(url).then(function () { st.textContent += " コピーしました。LINEなどに貼って送ってください。"; }); }
    });
  });
  function merge(incoming) {
    var res = { added: 0, merged: 0, kept: 0 };
    Object.keys(incoming).forEach(function (k) {
      if (k.indexOf("techo:") !== 0) return;
      var v = incoming[k], cur = store.get(k);
      if (cur === null || cur === "" || cur === "0" && v === "1") { store.set(k, v); res.added++; return; }
      if (cur === v) return;
      if (k === "techo:g:expenses") {
        var a = readJSON(k, []), ids = {}; a.forEach(function (x) { ids[x.id] = 1; });
        var b = []; try { b = JSON.parse(v); } catch (e) {}
        b.forEach(function (x) { if (!ids[x.id]) a.push(x); }); store.set(k, JSON.stringify(a)); res.merged++; return;
      }
      if (/:memo:|^techo:g:em-/.test(k)) {
        if (cur.indexOf(v) < 0 && v.indexOf(cur) < 0) { store.set(k, cur + "\n──（相手のメモ）──\n" + v); res.merged++; }
        else if (v.length > cur.length) { store.set(k, v); res.merged++; }
        return;
      }
      if (/^techo:hotel:/.test(k)) { try { if (!JSON.parse(cur).name) { store.set(k, v); res.added++; return; } } catch (e) {} }
      res.kept++;  // チェック（1/0）は付いている方、それ以外は自分の内容を残す
    });
    return res;
  }
  var idlg = document.getElementById("import-dlg"), pending = null;
  if (idlg) idlg.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-import]"); if (!b || !pending) return;
    if (b.getAttribute("data-import") === "ok") {
      var r = merge(pending);
      alertBox("取り込みました：新しく " + r.added + "件、合わせた " + r.merged + "件、自分の内容を残した " + r.kept + "件。");
      paintBooked(); labelHotels();
    }
    pending = null;
    if (idlg.close) idlg.close(); else idlg.removeAttribute("open");
    history.replaceState(null, "", location.pathname);
  });
  function checkImport() {
    var m = location.hash.match(/^#share=([A-Za-z0-9_-]+)$/);
    if (!m || !idlg) return;
    unpack(m[1]).then(function (data) {
      var keys = Object.keys(data).filter(function (k) { return k.indexOf("techo:") === 0; });
      idlg.querySelector("[data-import-summary]").textContent = keys.length + "件の記録（ホテル・予約済み・メモ・チェック・支出）を、この端末の記録と合わせます。この端末の内容は消えません。";
      pending = data;
      if (!idlg.open) { if (idlg.showModal) idlg.showModal(); else idlg.setAttribute("open", ""); }
    }).catch(function () { alertBox("共有リンクを読み取れませんでした。リンクが途中で切れていないか確認してください。"); });
  }
  checkImport();
  window.addEventListener("hashchange", checkImport);
  function alertBox(msg) {
    var st = document.querySelector("[data-share-state]");
    if (st) { st.textContent = msg; var p = document.getElementById("sec-share"); if (p) { p.open = true; p.scrollIntoView({ block: "start" }); } }
  }


  // ---------- いまの時刻（現地と日本）
  var ck = document.querySelector("[data-clock]");
  if (ck) {
    var tz = ck.getAttribute("data-tz"), city = ck.getAttribute("data-city"), out = ck.querySelector("[data-clock-text]");
    var fmt = function (zone) { try { return new Intl.DateTimeFormat("ja-JP", { timeZone: zone, hour: "2-digit", minute: "2-digit", weekday: "short" }).format(new Date()); } catch (e) { return "—"; } };
    var tick = function () { out.textContent = (city === "東京" ? "パリ" : city) + " " + fmt(tz) + "　／　日本 " + fmt("Asia/Tokyo"); };
    tick(); setInterval(tick, 30000);
  }

  // ---------- ふたりの写真（この端末のIndexedDBに保存）
  function albumDB() {
    return new Promise(function (ok, ng) {
      if (!window.indexedDB) return ng(new Error("no idb"));
      var rq = indexedDB.open("techo-album", 1);
      rq.onupgradeneeded = function () { var os = rq.result.createObjectStore("photos", { keyPath: "id" }); os.createIndex("day", "day"); };
      rq.onsuccess = function () { ok(rq.result); }; rq.onerror = function () { ng(rq.error); };
    });
  }
  function shrink(file) {
    return new Promise(function (ok, ng) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
        var c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : ng(new Error("blob")); }, "image/jpeg", 0.85);
      };
      im.onerror = function () { URL.revokeObjectURL(url); ng(new Error("img")); };
      im.src = url;
    });
  }
  document.querySelectorAll("[data-album]").forEach(function (box) {
    var day = +box.getAttribute("data-album"), grid = box.querySelector("[data-album-grid]"), inp = box.querySelector("[data-album-input]");
    var urls = [];
    function render() {
      albumDB().then(function (db) {
        var rq = db.transaction("photos").objectStore("photos").index("day").getAll(day);
        rq.onsuccess = function () {
          urls.forEach(URL.revokeObjectURL); urls = [];
          grid.innerHTML = rq.result.sort(function (a, b) { return a.ts - b.ts; }).map(function (p) {
            var u = URL.createObjectURL(p.blob); urls.push(u);
            return '<figure><a href="' + u + '" target="_blank" rel="noopener"><img src="' + u + '" alt=""></a><button type="button" data-ph-del="' + p.id + '" aria-label="この写真を削除">×</button></figure>';
          }).join("") || '<p class="empty">まだ写真がありません。旅行中に撮った写真を追加すると、ここに並びます。</p>';
        };
      }).catch(function () { grid.innerHTML = '<p class="empty">このブラウザでは写真を保存できません。</p>'; });
    }
    inp.addEventListener("change", function () {
      var files = Array.prototype.slice.call(inp.files || []);
      albumDB().then(function (db) {
        return files.reduce(function (pr, f, i) {
          return pr.then(function () { return shrink(f); }).then(function (blob) {
            return new Promise(function (ok) {
              var tx = db.transaction("photos", "readwrite");
              tx.objectStore("photos").put({ id: day + "-" + Date.now() + "-" + i, day: day, ts: Date.now() + i, blob: blob });
              tx.oncomplete = ok; tx.onerror = ok;
            });
          }).catch(function () {});
        }, Promise.resolve());
      }).then(function () { inp.value = ""; render(); });
    });
    grid.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-ph-del]"); if (!b) return;
      if (!window.confirm("この写真を手帖から削除しますか？（写真アプリの元の写真は消えません）")) return;
      albumDB().then(function (db) { var tx = db.transaction("photos", "readwrite"); tx.objectStore("photos").delete(b.getAttribute("data-ph-del")); tx.oncomplete = render; });
    });
    render();
  });

  // ---------- 現地の日付と時刻（?now=2027-02-04T16:00 で試せる）
  var qs = (function () { var o = {}; location.search.replace(/^\?/, "").split("&").forEach(function (kv) { if (!kv) return; var p = kv.split("="); o[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ""); }); return o; })();
  function localNow(tz, real) {
    if (!real && qs.now && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(qs.now)) return { date: qs.now.slice(0, 10), mins: +qs.now.slice(11, 13) * 60 + +qs.now.slice(14, 16), test: true };
    try {
      var parts = {};
      new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date()).forEach(function (x) { parts[x.type] = x.value; });
      return { date: parts.year + "-" + parts.month + "-" + parts.day, mins: +parts.hour * 60 + +parts.minute };
    } catch (e) { var d = new Date(); return { date: d.toISOString().slice(0, 10), mins: d.getHours() * 60 + d.getMinutes() }; }
  }
  function dayDiff(a, b) { return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000); }

  // ---------- 天気予報（Open-Meteo・16日先まで）
  var WMO = [[0, "☀", "晴れ"], [2, "🌤", "晴れ時々くもり"], [3, "☁", "くもり"], [48, "🌫", "霧"], [57, "🌦", "霧雨"], [67, "🌧", "雨"], [77, "❄", "雪"], [82, "🌧", "にわか雨"], [86, "🌨", "にわか雪"], [99, "⛈", "雷雨"]];
  function wmo(c) { for (var i = 0; i < WMO.length; i++) if (c <= WMO[i][0]) return WMO[i]; return ["", "", ""]; }
  document.querySelectorAll("[data-wx]").forEach(function (el) {
    var tz = el.getAttribute("data-tz"), date = qs.wxdate || el.getAttribute("data-date");
    var out = el.querySelector("[data-wx-text]"), note = el.querySelector("[data-wx-note]");
    var diff = dayDiff(localNow(tz, true).date, date);
    if (!qs.wxdate && (diff > 15 || diff < 0)) { if (diff < 0) { out.textContent = "この日は終わりました"; } return; }
    var key = "techo:wx:" + date + ":" + el.getAttribute("data-lat");
    function show(d, when) {
      var w = wmo(d.weather_code[0]);
      out.textContent = w[1] + " " + w[2] + "　" + Math.round(d.temperature_2m_max[0]) + "° / " + Math.round(d.temperature_2m_min[0]) + "°　☔ " + (d.precipitation_probability_max[0] == null ? "—" : d.precipitation_probability_max[0] + "%");
      var t = new Date(when);
      note.innerHTML = "予報 " + (t.getMonth() + 1) + "/" + t.getDate() + " " + pad(t.getHours()) + ":" + pad(t.getMinutes()) + "更新・<a href=\"https://open-meteo.com/\" target=\"_blank\" rel=\"noopener\">Open-Meteo</a>（CC BY 4.0）";
      if ((d.precipitation_probability_max[0] || 0) >= 50) el.classList.add("wet");
    }
    var cached = null; try { cached = JSON.parse(store.get(key) || "null"); } catch (e) {}
    if (cached) show(cached.d, cached.t);
    if (cached && Date.now() - cached.t < 3 * 3600 * 1000) return;
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + el.getAttribute("data-lat") + "&longitude=" + el.getAttribute("data-lon") +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=" + encodeURIComponent(tz) + "&start_date=" + date + "&end_date=" + date;
    out.textContent = cached ? out.textContent : "予報を取得中…";
    fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      if (!j.daily || !j.daily.time || !j.daily.time.length) throw new Error("no data");
      var rec = { d: j.daily, t: Date.now() }; store.set(key, JSON.stringify(rec)); show(rec.d, rec.t);
    }).catch(function () { if (!cached) out.textContent = "予報を取得できませんでした（電波を確認）"; });
  });

  // ---------- いま・次（旅行中、その日のページで）
  var plan = document.querySelector("[data-now-date]"), nowbar = document.querySelector("[data-nowbar]");
  var fieldStop = document.querySelector("[data-field-stop]");
  var fieldDirections = document.querySelector("[data-field-directions]");
  var fieldDetail = document.querySelector("[data-field-detail]");
  var fieldNearby = document.querySelectorAll("[data-nearby]");
  var fieldButtons = document.querySelectorAll("[data-field-status]");
  var fieldFeedback = document.querySelector("[data-field-feedback]");
  var fieldWalk = document.querySelector("[data-field-walk]");
  var fieldKey = "techo:" + page + ":field-progress";
  var fieldChosen = false, progress = {};
  if (fieldStop) {
    try {
      var savedProgress = JSON.parse(store.get(fieldKey) || "{}");
      Array.from(fieldStop.options).forEach(function (option) {
        var saved = savedProgress && savedProgress[option.value];
        if (["next", "done", "skip"].includes(saved)) progress[option.value] = saved;
      });
    } catch (e) { /* An unreadable record can be recreated. */ }
  }
  function chooseFieldStop(mins) {
    if (!fieldStop || fieldChosen) return;
    var options = Array.from(fieldStop.options);
    var pending = options.filter(function (option) { return !progress[option.value]; });
    var next = options.find(function (option) { return progress[option.value] === "next"; });
    if (!next && mins !== undefined) next = pending.find(function (option) {
      var time = option.dataset.time.split(":");
      return +time[0] * 60 + +time[1] > mins;
    });
    next = next || pending[0];
    if (next) fieldStop.value = next.value;
    updateFieldLinks();
  }
  function updateFieldLinks() {
    var option = fieldStop.selectedOptions[0];
    if (!option) return;
    fieldDirections.href = option.dataset.directions;
    fieldDetail.href = "#" + option.value;
    fieldDetail.dataset.open = option.value;
    fieldNearby.forEach(function (link) {
      var params = new URLSearchParams({ api: "1", query: link.dataset.nearby + " near " + option.dataset.waypoint });
      link.href = "https://www.google.com/maps/search/?" + params;
    });
    fieldButtons.forEach(function (button) {
      button.setAttribute("aria-pressed", String(progress[option.value] === button.dataset.fieldStatus));
    });
  }
  if (fieldStop) fieldStop.addEventListener("change", function () {
    fieldChosen = true;
    fieldFeedback.textContent = "";
    updateFieldLinks();
  });
  function updateDayWalk() {
    if (!fieldWalk) return;
    var groups = [];
    Array.from(fieldStop.options).forEach(function (option) {
      var city = option.dataset.walkCity;
      if (!city || progress[option.value] === "skip") return;
      var group = groups[groups.length - 1];
      if (!group || group.city !== city) {
        group = { city: city, stops: [] };
        groups.push(group);
      }
      var previous = group.stops[group.stops.length - 1];
      if (!previous || previous.dataset.waypoint !== option.dataset.waypoint) group.stops.push(option);
    });
    var routes = [];
    groups.forEach(function (group) {
      // スマホブラウザでは出発地・目的地の間に最大3地点。
      for (var start = 0; start < group.stops.length - 1; start += 4) {
        routes.push(group.stops.slice(start, start + 5));
      }
    });
    fieldWalk.replaceChildren();
    fieldWalk.hidden = routes.length === 0;
    if (!routes.length) return;
    var heading = document.createElement("h3");
    heading.textContent = "今日の徒歩ルート";
    fieldWalk.appendChild(heading);
    routes.forEach(function (stops, index) {
      var origin = stops[0].dataset, destination = stops[stops.length - 1].dataset;
      var params = new URLSearchParams({
        api: "1", travelmode: "walking", origin: origin.waypoint, destination: destination.waypoint
      });
      var waypoints = stops.slice(1, -1).map(function (stop) { return stop.dataset.waypoint; });
      if (waypoints.length) params.set("waypoints", waypoints.join("|"));
      var row = document.createElement("div");
      row.className = "field-nav__actions";
      var link = document.createElement("a");
      link.className = "btn";
      link.href = "https://www.google.com/maps/dir/?" + params;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = routes.length === 1 ? "観光地をこの順番でGoogleマップに開く ↗"
        : "ルート " + (index + 1) + " · " + origin.walkName + " → " + destination.walkName + " ↗";
      row.appendChild(link);
      fieldWalk.appendChild(row);
    });
    var note = document.createElement("p");
    note.textContent = routes.length === 1
      ? "最初の観光地から最後の観光地までの徒歩時間を、Googleマップで確認できます。"
      : "市内の徒歩ルートを分けて表示しています。各ルートの徒歩時間はGoogleマップで確認できます。";
    fieldWalk.appendChild(note);
  }
  updateDayWalk();
  fieldButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      var id = fieldStop.value, status = button.dataset.fieldStatus;
      var title = fieldStop.selectedOptions[0].textContent;
      var clear = progress[id] === status;
      if (status === "next") {
        Object.keys(progress).forEach(function (key) { if (progress[key] === "next") delete progress[key]; });
      }
      if (clear) delete progress[id];
      else progress[id] = status;
      store.set(fieldKey, JSON.stringify(progress));
      fieldChosen = false;
      updateDayWalk();
      paintNow();
      fieldFeedback.textContent = title + (clear ? " の記録を取り消しました。" : " を「" + button.textContent + "」にしました。");
    });
  });
  function paintNow() {
    if (!plan || !nowbar) return;
    var tz = plan.getAttribute("data-now-tz"), n = localNow(tz);
    var items = [].slice.call(plan.querySelectorAll("li.it")).map(function (li) {
      var tm = li.querySelector("time"), m = tm && /^(\d{2}):(\d{2})$/.exec(tm.textContent.trim());
      return m ? { li: li, mins: +m[1] * 60 + +m[2], t: tm.textContent.trim(), title: (li.querySelector(".ttl") || {}).textContent || "" } : null;
    }).filter(Boolean);
    items.forEach(function (x) { x.li.classList.remove("is-now", "is-next", "is-done"); });
    var isToday = n.date === plan.getAttribute("data-now-date");
    chooseFieldStop(isToday ? n.mins : undefined);
    if (!isToday || !items.length) { nowbar.hidden = true; return; }
    var cur = null, nxt = null;
    items.forEach(function (x) {
      if (x.mins <= n.mins) cur = x;
      else if (!nxt && !progress[x.li.id]) nxt = x;
    });
    nxt = items.find(function (x) { return progress[x.li.id] === "next"; }) || nxt;
    items.forEach(function (x) { if (cur && x.mins < cur.mins) x.li.classList.add("is-done"); });
    var html = "";
    if (cur) { cur.li.classList.add("is-now"); html += '<a href="#' + cur.li.id + '"><small>いま</small><span>' + cur.t + " " + cur.title + "</span></a>"; }
    if (nxt) { nxt.li.classList.add("is-next"); var left = nxt.mins - n.mins; html += '<a class="nb-next" href="#' + nxt.li.id + '"><small>つぎ</small><span>' + nxt.t + " " + nxt.title + "</span>" + (left > 0 ? "<em>あと" + (left >= 60 ? Math.floor(left / 60) + "時間" : "") + (left % 60) + "分</em>" : "") + "</a>"; }
    else html += '<a class="nb-next" href="#sec-memo"><small>つぎ</small><span>今日の予定はおしまい。おつかれさま！</span></a>';
    nowbar.innerHTML = html + (n.test ? '<a><small>試験</small><span>?now= で表示中</span></a>' : "");
    var directions = nxt && nxt.li.dataset.directions;
    if (!directions && nxt && fieldStop) {
      var option = Array.from(fieldStop.options).find(function (item) { return item.value === nxt.li.id; });
      if (option) directions = option.dataset.directions;
    }
    if (directions) {
      var link = document.createElement("a");
      link.className = "nb-directions";
      link.href = directions;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "現在地から「" + nxt.title + "」へ ↗";
      nowbar.appendChild(link);
    }
    nowbar.hidden = false;
    return (cur || nxt || {}).li || null;
  }
  var nowCur = paintNow();
  // 旅行の当日にページを開いたら「いま」の項目へ飛んで開く。
  // 場所を指すリンク（#sec-hotels など）で開いたときと、同じ項目へ30分以内に飛んだときは飛ばない。
  (function () {
    if (!nowCur) return;
    if (location.hash.length > 1 && location.hash !== "#now") return;
    var key = "techo:nowjump:" + (document.body.getAttribute("data-page") || ""), last = null;
    try { last = JSON.parse(store.get(key) || "null"); } catch (e) {}
    if (last && last.id === nowCur.id && Date.now() - last.t < 30 * 60 * 1000) {
      if (location.hash === "#now" && history.replaceState) history.replaceState(null, "", location.pathname + location.search);
      return;
    }
    store.set(key, JSON.stringify({ id: nowCur.id, t: Date.now() }));
    setTimeout(function () { openTarget(nowCur.id); }, 80);
  })();
  if (plan) setInterval(paintNow, 60000);
  window.addEventListener("hashchange", function () {
    if (location.hash !== "#now") return;
    var li = paintNow(); if (li) openTarget(li.id);
  });
  if (nowbar) nowbar.addEventListener("click", function (ev) {
    var a = ev.target.closest("a[href^='#t']"); if (!a) return;
    var li = document.getElementById(a.getAttribute("href").slice(1)); var dd = li && li.querySelector("details");
    if (dd) dd.open = true;
  });

  // 現在の日を帯の中で見える位置に
  var cur = document.querySelector('.days a[aria-current="page"]');
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest", inline: "center" });
})();
