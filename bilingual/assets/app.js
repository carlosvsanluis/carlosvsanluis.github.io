/* Shared behaviour for the Communication learning pages.
   - Pronunciation: any element with data-say plays the text with the browser's speech voices.
   - L.nav(): top navigation bar (home buttons, lessons, voice picker, light/dark toggle).
   - L.flows(): etymology "data flow" diagrams.
   - L.quiz(): multiple choice / listening / dictation exercises, best score kept in this browser. */
(function () {
  "use strict";

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  /* ---------- Light / dark theme ----------
     Saved choice wins, otherwise the system setting. Applied before the page paints (this file loads in <head>). */
  var root = document.documentElement;
  var savedTheme = store.get("theme", null);
  if (savedTheme === "light" || savedTheme === "dark") root.setAttribute("data-theme", savedTheme);
  function currentTheme() {
    var t = root.getAttribute("data-theme");
    if (t) return t;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function paintThemeBtn(b) {
    var dark = currentTheme() === "dark";
    b.textContent = dark ? "☀️" : "🌙";
    b.title = dark ? "Light mode" : "Dark mode";
    b.setAttribute("aria-label", b.title);
  }
  function toggleTheme() {
    var next = currentTheme() === "dark" ? "light" : "dark";
    root.setAttribute("data-theme", next);
    store.set("theme", next);
    document.querySelectorAll(".theme-btn").forEach(paintThemeBtn);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- Speech ---------- */
  var synth = window.speechSynthesis;
  var voices = [];
  function loadVoices() { voices = synth ? synth.getVoices() : []; fillPickers(); }
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

  function voicesFor(lang) {
    var p = lang.slice(0, 2).toLowerCase();
    return voices.filter(function (v) { return v.lang.toLowerCase().indexOf(p) === 0; });
  }
  function bestVoice(lang) {
    var list = voicesFor(lang);
    var saved = store.get("voice-" + lang.slice(0, 2), null);
    var pick = list.filter(function (v) { return v.name === saved; })[0];
    if (pick) return pick;
    // Prefer natural/online voices (Edge), then the exact regional variant.
    var exact = list.filter(function (v) { return v.lang.toLowerCase() === lang.toLowerCase(); });
    var pool = exact.length ? exact : list;
    return pool.filter(function (v) { return /natural|online|neural/i.test(v.name); })[0] || pool[0] || null;
  }

  function speak(text, lang, btn) {
    if (!synth) { alert("This browser has no speech voices. Open the page in Microsoft Edge."); return; }
    synth.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    var v = bestVoice(lang);
    if (v) u.voice = v;
    u.rate = store.get("rate", 0.9);
    document.querySelectorAll("button.say.playing").forEach(function (b) { b.classList.remove("playing"); });
    if (btn) {
      btn.classList.add("playing");
      u.onend = u.onerror = function () { btn.classList.remove("playing"); };
    }
    synth.speak(u);
  }

  function sayBtn(text, lang, label) {
    return '<button class="say" type="button" title="Listen" data-say="' + esc(text) + '" data-lang="' +
      esc(lang) + '">&#128264;' + (label ? " " + esc(label) : "") + "</button>";
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-say]");
    if (!b) return;
    speak(b.getAttribute("data-say"), b.getAttribute("data-lang") || pageLang(), b);
  });

  function pageLang() { return document.body.classList.contains("en") ? "en-GB" : "fr-FR"; }

  // Turn <span data-speak>texte</span> into text + speaker button.
  function autoButtons(root) {
    (root || document).querySelectorAll("[data-speak]").forEach(function (el) {
      if (el.dataset.done) return;
      el.dataset.done = "1";
      var t = el.getAttribute("data-speak") || el.textContent;
      el.insertAdjacentHTML("beforeend", " " + sayBtn(t, el.getAttribute("data-lang") || pageLang()));
    });
  }

  /* ---------- Navigation + voice picker ---------- */
  var NAV = {
    fr: [["index.html", "Accueil"], ["prononciation.html", "Prononciation"], ["etymologie.html", "Étymologie"],
         ["expressions.html", "Expressions"], ["exercices.html", "Exercices"],
         ["penser.html", "Penser"], ["rediger.html", "Rédiger"], ["sexprimer.html", "S'exprimer"], ["psychologie.html", "Psychologie"],
         ["theorie-des-jeux.html", "Théorie des jeux"], ["entrainement.html", "Entraînement"], ["recommandations.html", "Livres, vidéos, films"]],
    en: [["index.html", "Home"], ["thinking.html", "Think"], ["composition.html", "Compose"], ["delivery.html", "Deliver"],
         ["psychology.html", "Psychology"], ["game-theory.html", "Game theory"], ["practice.html", "Practice"],
         ["words.html", "Words"], ["etymology.html", "Etymology"], ["recommendations.html", "Books, videos, films"]]
  };

  function fillPickers() {
    document.querySelectorAll("select[data-voice]").forEach(function (sel) {
      var lang = sel.getAttribute("data-voice");
      var list = voicesFor(lang);
      var cur = bestVoice(lang);
      sel.innerHTML = list.length ? list.map(function (v) {
        return '<option value="' + esc(v.name) + '"' + (cur && cur.name === v.name ? " selected" : "") + ">" +
          esc(v.name.replace(/^Microsoft /, "")) + " (" + esc(v.lang) + ")</option>";
      }).join("") : "<option>No voice - use Edge</option>";
    });
  }

  var CUR = { lang: null, here: null };
  /* lang = "fr" | "en" on lesson pages; null on the site home page (one folder up, no lessons row). */
  function nav(lang, here) {
    CUR.lang = lang; CUR.here = here;
    var el = document.getElementById("nav");
    if (!el) return;
    var up = lang ? "../" : "";
    var hub = here === "index.html";
    var main =
      '<a class="home-btn" href="' + up + 'index.html" title="Home: both languages" aria-label="Home: both languages">&#127968;</a>' +
      '<a class="lang-home' + (lang === "fr" && hub ? " here" : "") + '" href="' + up + 'Francais/index.html">&#128019; Home FR</a>' +
      '<a class="lang-home' + (lang === "en" && hub ? " here" : "") + '" href="' + up + 'English/index.html">&#129409; Home EN</a>' +
      '<span class="spacer"></span>';
    if (lang) {
      var spoken = lang === "fr" ? "fr-FR" : "en-GB";
      main += '<span class="voicebar">Voice <select data-voice="' + spoken + '" aria-label="Voice"></select>' +
        ' Speed <select id="rate" aria-label="Speed"><option value="0.7">slow</option><option value="0.9">normal</option><option value="1.05">native</option></select></span>';
    }
    main += '<button type="button" class="theme-btn"></button>';
    var links = lang ? NAV[lang].filter(function (n) { return n[0] !== "index.html"; }).map(function (n) {
      return '<a href="' + n[0] + '"' + (n[0] === here ? ' class="here" aria-current="page"' : "") + ">" + n[1] + "</a>";
    }).join("") : "";
    el.className = "top";
    el.setAttribute("aria-label", "Main");
    el.innerHTML = '<div class="nav-main">' + main + "</div>" + (links ? '<div class="nav-lessons">' + links + "</div>" : "");
    var tb = el.querySelector(".theme-btn");
    paintThemeBtn(tb);
    tb.onclick = toggleTheme;
    if (!lang) return;
    var rate = document.getElementById("rate");
    rate.value = String(store.get("rate", 0.9));
    rate.onchange = function () { store.set("rate", parseFloat(rate.value)); };
    el.querySelector("select[data-voice]").onchange = function () { store.set("voice-" + lang, this.value); };
    fillPickers();
    // On phones the lessons row scrolls sideways: bring the current lesson into view.
    var row = el.querySelector(".nav-lessons"), cur = row && row.querySelector("a.here");
    if (cur && row.scrollWidth > row.clientWidth) row.scrollLeft = cur.offsetLeft - (row.clientWidth - cur.offsetWidth) / 2;
  }

  /* ---------- Etymology flows ----------
     flow = { root, lang, meaning, rows: [ [mid, fr, en] ], note }
     each cell = { w, g } (word, gloss) or null */
  function node(cell, cls, speakLang) {
    if (!cell) return '<div class="node ' + cls + '" style="opacity:.35">&mdash;</div>';
    return '<div class="node ' + cls + '"><b>' + esc(cell.w) +
      (speakLang ? " " + sayBtn(cell.say || cell.w.replace(/\(.*?\)/g, ""), speakLang) : "") + "</b>" +
      (cell.g ? '<span class="g">' + cell.g + "</span>" : "") + "</div>"; /* gloss is trusted page HTML */
  }
  function flows(id, list, cols) {
    var host = document.getElementById(id);
    cols = cols || ["Path", "Français", "English"];
    host.innerHTML = list.map(function (f) {
      return '<div class="flow"><div class="flow-head"><span class="root">' + esc(f.root) + "</span>" +
        '<span class="tag">' + esc(f.lang) + '</span><span class="meaning">' + esc(f.meaning) + "</span></div>" +
        '<div class="flow-cols"><span>' + (f.cols || cols)[0] + "</span><span></span><span>" + (f.cols || cols)[1] +
        "</span><span></span><span>" + (f.cols || cols)[2] + "</span></div>" +
        '<div class="flow-rows">' + f.rows.map(function (r) {
          var sp = f.speak || ["fr-FR", "en-GB"];
          return '<div class="flow-row">' + node(r[0], "mid") + '<div class="arrow">&rarr;</div>' +
            node(r[1], "fr", sp[0]) + '<div class="arrow">' + (f.arrow || "&harr;") + "</div>" +
            node(r[2], sp[1].indexOf("fr") === 0 ? "fr" : "en", sp[1]) + "</div>";
        }).join("") + "</div>" +
        (f.note ? '<div class="flow-note tip">' + f.note + "</div>" : "") + "</div>";
    }).join("");
  }

  /* ---------- Quiz ----------
     cfg = { id, title, kind: "mc" | "listen" | "dictation", lang, questions: [...] }
     mc:        { q, say?, choices: [...], a: index, why }
     listen:    { audio, choices: [...], a: index, why }   (audio is spoken, not shown)
     dictation: { text, why? } */
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function norm(s, keepAccents) {
    s = s.toLowerCase().replace(/[’']/g, "'").replace(/[.,;:!?«»"()\-]/g, " ").replace(/\s+/g, " ").trim();
    return keepAccents ? s : s.normalize("NFD").replace(/\p{M}/gu, "");
  }
  function wordDiff(expected, got) {
    var a = expected.split(" "), b = got.split(" ");
    var m = a.map(function () { return new Array(b.length + 1).fill(0); });
    m.push(new Array(b.length + 1).fill(0));
    for (var i = a.length - 1; i >= 0; i--) for (var j = b.length - 1; j >= 0; j--)
      m[i][j] = a[i] === b[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
    var out = [], x = 0, y = 0;
    while (x < a.length && y < b.length) {
      if (a[x] === b[y]) { out.push(esc(a[x])); x++; y++; }
      else if (m[x + 1][y] >= m[x][y + 1]) { out.push("<ins>" + esc(a[x]) + "</ins>"); x++; }
      else { out.push("<del>" + esc(b[y]) + "</del>"); y++; }
    }
    while (x < a.length) out.push("<ins>" + esc(a[x++]) + "</ins>");
    while (y < b.length) out.push("<del>" + esc(b[y++]) + "</del>");
    return out.join(" ");
  }

  function quiz(cfg) {
    var host = document.getElementById(cfg.id);
    var lang = cfg.lang || pageLang();
    var key = "best-" + location.pathname.split("/").pop() + "-" + cfg.id;
    var qs, i, score, answered;

    function start() { qs = shuffle(cfg.questions); i = 0; score = 0; render(); }

    function top() {
      var best = store.get(key, null);
      return '<div class="quiz-top"><span>' + esc(cfg.title) + "</span><span>Question " + (i + 1) + "/" + qs.length +
        " &middot; score " + score + (best !== null ? " &middot; best " + best + "/" + qs.length : "") +
        ' <button type="button" class="refresh" data-refresh title="Shuffle and start again">&#128260; New set</button></span></div>';
    }

    function render() {
      answered = false;
      if (i >= qs.length) return finish();
      var q = qs[i], html = top();
      if (cfg.kind === "dictation") {
        html += '<div class="quiz-q">Listen and type what you hear. ' + sayBtn(q.text, lang, "play") + " " +
          '<button class="say" type="button" data-slow="1">&#128034; slow</button></div>' +
          '<input class="dict-input" type="text" autocomplete="off" spellcheck="false" placeholder="Type here, then Enter">' +
          '<div class="quiz-actions"><button class="btn" data-check>Check</button></div>';
      } else {
        var order = shuffle(q.choices.map(function (c, k) { return k; }));
        html += '<div class="quiz-q">' + (cfg.kind === "listen" ? "Which one do you hear? " + sayBtn(q.audio, lang, "play") :
          q.q + (q.say ? " " + sayBtn(q.say, lang) : "")) + "</div>" +
          '<div class="choices">' + order.map(function (k) {
            return '<button type="button" data-k="' + k + '">' + esc(q.choices[k]) + "</button>";
          }).join("") + "</div>";
      }
      html += '<div class="feedback"></div><div class="quiz-actions" data-next style="display:none">' +
        '<button class="btn" data-go>Next &rarr;</button></div>';
      host.innerHTML = html;
      var fb = host.querySelector(".feedback");

      if (cfg.kind === "listen") setTimeout(function () { speak(q.audio, lang); }, 250);

      if (cfg.kind === "dictation") {
        var inp = host.querySelector("input");
        inp.focus();
        host.querySelector("[data-slow]").onclick = function () {
          var r = store.get("rate", 0.9); store.set("rate", 0.65); speak(q.text, lang, this); store.set("rate", r);
        };
        var check = function () {
          if (answered) return;
          answered = true;
          var exact = norm(inp.value, true) === norm(q.text, true);
          var loose = norm(inp.value, false) === norm(q.text, false);
          if (exact) score++;
          fb.innerHTML = (exact ? "<b>Parfait.</b> " : loose ? "<b>Right words, check the accents.</b> " : "<b>Not quite.</b> ") +
            '<div class="diff">' + wordDiff(norm(q.text, true), norm(inp.value, true)) + "</div>" +
            '<div class="small">Expected: ' + esc(q.text) + "</div>" + (q.why ? '<div class="small">' + q.why + "</div>" : "");
          fb.classList.add("show");
          host.querySelector("[data-next]").style.display = "flex";
        };
        host.querySelector("[data-check]").onclick = check;
        inp.onkeydown = function (e) { if (e.key === "Enter") { if (answered) next(); else check(); } };
      } else {
        host.querySelectorAll(".choices button").forEach(function (b) {
          b.onclick = function () {
            if (answered) return;
            answered = true;
            var k = +b.getAttribute("data-k");
            if (k === q.a) score++; else b.classList.add("wrong");
            host.querySelectorAll(".choices button").forEach(function (x) {
              x.disabled = true;
              if (+x.getAttribute("data-k") === q.a) x.classList.add("right");
            });
            fb.innerHTML = (k === q.a ? "<b>Yes.</b> " : "<b>No &mdash;</b> ") + (q.why || "") +
              (cfg.kind === "listen" ? " " + sayBtn(q.audio, lang, "again") : "");
            fb.classList.add("show");
            host.querySelector("[data-next]").style.display = "flex";
          };
        });
      }
      host.querySelector("[data-go]").onclick = next;
    }

    function next() { i++; render(); }

    function finish() {
      var best = store.get(key, 0);
      if (score > best) store.set(key, score);
      store.set("max-" + key.slice(5), qs.length);
      var r = qs.length ? score / qs.length : 0;
      var cheer = r >= .8 ? ["&#129412;", "Brilliant!"] : r >= .5 ? ["&#128034;", "Nice and steady."] : ["&#128012;", "Slow and sure: try a new set."];
      host.innerHTML = top().replace("Question " + (i + 1) + "/" + qs.length, "Done") +
        '<div class="quiz-q"><span class="cheer">' + cheer[0] + "</span> Score: " + score + " / " + qs.length + " &middot; " + cheer[1] + "</div>" +
        '<div class="quiz-actions"><button class="btn" data-again>Again (new order)</button></div>';
      host.querySelector("[data-again]").onclick = start;
    }

    host.className = "quiz";
    host.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-refresh]")) start(); });
    start();
  }


  /* ================= Enhancement layer: mascots, progress, checklist, flip card, coach ================= */
  var ANIMALS = {
    fr: { "index.html": "🐓", "prononciation.html": "🦜", "etymologie.html": "🦉", "expressions.html": "🐙", "exercices.html": "🐝",
          "penser.html": "🦊", "rediger.html": "🦫", "sexprimer.html": "🐬", "psychologie.html": "🐈", "theorie-des-jeux.html": "🦝",
          "entrainement.html": "🐇", "recommandations.html": "🐢" },
    en: { "index.html": "🦁", "thinking.html": "🦊", "composition.html": "🦫", "delivery.html": "🐬", "psychology.html": "🐈",
          "game-theory.html": "🦝", "practice.html": "🐇", "words.html": "🦜", "etymology.html": "🦉", "recommendations.html": "🐢" }
  };
  var CHEERS = { fr: ["Allez !", "On y va !", "Courage !", "Bravo !", "C'est parti !"], en: ["Let's go!", "You've got this.", "Nice one!", "Keep going!", "Here we go!"] };
  function lessons(lang) { return NAV[lang].filter(function (n) { return n[0] !== "index.html"; }); }
  function doneKey(lang, page) { return "done-" + lang + "-" + page; }
  function isDone(lang, page) { return !!store.get(doneKey(lang, page), false); }
  function svgRing(pct, label) {
    var r = 56, c = 2 * Math.PI * r;
    return '<svg class="ring" viewBox="0 0 140 140" role="img" aria-label="' + esc(label) + '"><circle class="bg" cx="70" cy="70" r="' + r + '"/>' +
      '<circle class="fg" cx="70" cy="70" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + c.toFixed(1) + '" data-target="' + (c * (1 - pct)).toFixed(1) + '"/>' +
      '<text x="70" y="79" text-anchor="middle">' + Math.round(pct * 100) + '%</text></svg>';
  }
  function isoWeek(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day); var y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return t.getUTCFullYear() + "-W" + String(Math.ceil(((t - y) / 864e5 + 1) / 7)).padStart(2, "0");
  }

  function mascotTitle(lang, page) {
    var h1 = document.querySelector(".wrap h1"); if (!h1 || h1.closest(".hero-title")) return;
    var emo = (ANIMALS[lang] || {})[page]; if (!emo) return;
    var box = document.createElement("div"); box.className = "hero-title";
    var m = document.createElement("span"); m.className = "mascot"; m.textContent = emo; m.setAttribute("role", "button"); m.tabIndex = 0;
    m.title = lang === "fr" ? "Cliquez-moi" : "Click me";
    h1.parentNode.insertBefore(box, h1); box.appendChild(m); box.appendChild(h1);
    function poke() { m.classList.remove("wiggle"); void m.offsetWidth; m.classList.add("wiggle");
      var c = CHEERS[lang]; speak(c[Math.floor(Math.random() * c.length)], lang === "fr" ? "fr-FR" : "en-GB"); }
    m.addEventListener("click", poke); m.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); poke(); } });
  }

  function hubCards(lang) {
    document.querySelectorAll("a.card[href]").forEach(function (a) {
      var page = a.getAttribute("href"); var emo = (ANIMALS[lang] || {})[page]; if (!emo) return;
      var h3 = a.querySelector("h3");
      if (h3) h3.innerHTML = h3.innerHTML.replace(/^(\s|&#\d+;|[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]|\uFE0F)+/, "");
      var c = document.createElement("span"); c.className = "critter"; c.textContent = emo; c.setAttribute("aria-hidden", "true"); a.appendChild(c);
      if (isDone(lang, page)) { var t = document.createElement("span"); t.className = "done-tick"; t.textContent = "✓ done"; a.appendChild(t); }
    });
  }

  function dashboard(lang) {
    var lead = document.querySelector(".wrap .lead"); if (!lead) return;
    var list = lessons(lang), done = list.filter(function (n) { return isDone(lang, n[0]); }).length;
    var rows = [];
    list.forEach(function (n) {
      var best = 0, max = 0;
      for (var k = 0; k < localStorage.length; k++) {
        var key = localStorage.key(k);
        if (key && key.indexOf("best-" + n[0] + "-") === 0) { best += store.get(key, 0); max += store.get("max-" + key.slice(5), 0); }
      }
      if (max) rows.push([n[1], best / max]);
    });
    var bars = rows.length ? '<div class="bars">' + rows.map(function (r) {
      return '<div class="bar"><span>' + esc(r[0]) + '</span><span class="track"><span class="fill" data-w="' + Math.round(r[1] * 100) + '%"></span></span><span class="pct">' + Math.round(r[1] * 100) + '%</span></div>';
    }).join("") + "</div>" : '<p class="empty-note">🐝 Take a quiz and your best scores will buzz in here.</p>';
    var d = document.createElement("div"); d.className = "dash";
    d.innerHTML = '<div class="card"><b>Lessons done</b>' + svgRing(list.length ? done / list.length : 0, done + " of " + list.length + " lessons done") +
      '<span class="small" style="text-align:center">' + done + " / " + list.length + ' lessons</span></div>' +
      '<div class="card"><b>Best quiz scores</b>' + bars + "</div>";
    lead.after(d);
    requestAnimationFrame(function () { setTimeout(function () {
      d.querySelectorAll(".ring .fg").forEach(function (c) { c.style.strokeDashoffset = c.getAttribute("data-target"); });
      d.querySelectorAll(".bar .fill").forEach(function (f) { f.style.width = f.getAttribute("data-w"); });
    }, 120); });
  }

  function weeklyChecklist(lang) {
    var table = null;
    document.querySelectorAll(".wrap h2").forEach(function (h) { if (/weekly plan/i.test(h.textContent)) { var n = h.nextElementSibling; if (n && n.querySelector("table")) table = n; } });
    if (!table) return;
    var tasks = []; table.querySelectorAll("tr").forEach(function (tr) { var td = tr.querySelectorAll("td"); if (td.length >= 2) tasks.push([td[0].textContent, td[1].innerHTML]); });
    var wk = isoWeek(new Date()), key = "week-" + lang + "-" + wk, state = store.get(key, {});
    var box = document.createElement("div");
    box.innerHTML = '<div class="week-head"><span class="sticker">🗓️ Week ' + wk.split("-W")[1] + '</span><button type="button" class="btn ghost" data-reset>🔄 Fresh week</button></div><ul class="checklist"></ul>';
    var ul = box.querySelector("ul");
    tasks.forEach(function (t, i) {
      var li = document.createElement("li");
      li.innerHTML = '<label><input type="checkbox" id="wk-' + i + '"' + (state[i] ? " checked" : "") + '><span><b>' + esc(t[0]) + "</b> " + t[1] + "</span></label>";
      li.querySelector("input").addEventListener("change", function (e) { state[i] = e.target.checked; store.set(key, state); });
      ul.appendChild(li);
    });
    box.querySelector("[data-reset]").onclick = function () { state = {}; store.set(key, state); ul.querySelectorAll("input").forEach(function (c) { c.checked = false; }); };
    table.replaceWith(box);
  }

  function flipWord(lang) {
    var motd = document.getElementById("motd"); if (!motd || !window.M) return;
    var host = motd.closest(".card"); if (!host) return;
    var pool = window.M, idx = Math.floor(Date.now() / 86400000) % pool.length;
    var wrap = document.createElement("div"); wrap.style.margin = "0 0 18px";
    wrap.innerHTML = '<div class="flip" tabindex="0" role="button" aria-label="Word of the day: tap to see the meaning"><div class="flip-in">' +
      '<div class="flip-face front"><span class="small">🐓 Mot du jour</span><span class="w"></span><span class="hint">Tap to flip</span></div>' +
      '<div class="flip-face back"><span class="small">Meaning</span><span class="w" style="font-size:1.3rem"></span><span class="hint">Tap to flip back</span></div></div></div>' +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn ghost" data-new>🔄 Another word</button></div>';
    var flip = wrap.querySelector(".flip");
    function show() { var w = pool[idx]; flip.classList.remove("on");
      wrap.querySelector(".front .w").innerHTML = esc(w[0]) + " " + sayBtn(w[0], "fr-FR"); wrap.querySelector(".back .w").textContent = w[1]; }
    flip.addEventListener("click", function (e) { if (e.target.closest("button.say")) return; flip.classList.toggle("on"); });
    flip.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip.classList.toggle("on"); } });
    wrap.querySelector("[data-new]").onclick = function () { idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length; show(); };
    show(); host.replaceWith(wrap);
  }

  function finishStrip(lang, page) {
    var wrap = document.querySelector(".wrap"); if (!wrap) return;
    var emo = (ANIMALS[lang] || {})[page] || "⭐";
    var f = document.createElement("div"); f.className = "finish";
    function paint() { var d = isDone(lang, page); f.classList.toggle("is-done", d);
      f.innerHTML = "<p>" + (d ? emo + " Lesson done. Come back any time for a new set." : "Finished this lesson? Tick it off and watch your progress grow.") + "</p>" +
        '<button type="button" class="btn' + (d ? " ghost" : "") + '">' + (d ? "↺ Mark as not done" : "✓ Mark as done") + "</button>";
      f.querySelector("button").onclick = function () { store.set(doneKey(lang, page), !d); paint(); if (!d) { var c = document.createElement("span"); c.className = "cheer"; c.textContent = "🎉"; f.querySelector("p").prepend(c); } }; }
    paint(); wrap.appendChild(f);
  }

  function reveal() {
    document.documentElement.classList.add("js");
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -40px 0px" });
    document.querySelectorAll(".wrap .card, .wrap .flow, .wrap .quiz, .wrap .table-wrap, .wrap .finish, .wrap .checklist li").forEach(function (el) {
      if (el.getBoundingClientRect().top > innerHeight) { el.classList.add("reveal"); io.observe(el); }
    });
  }

  /* Coach: a scripted helper (no server, no AI): questions to pick, prepared answers. */
  function coach(lang) {
    var home = !CUR.here, base = home ? (lang === "fr" ? "Francais/" : "English/") : "";
    var QA = [
      ["Where do I start?", home ? "Pick a language: <a href=\"Francais/prononciation.html\">Prononciation</a> for French, or <a href=\"English/thinking.html\">Think</a> for English. 15 minutes a day beats 2 hours on Sunday. 🐢" : "Start with " + (lang === "fr" ? "<a href=\"prononciation.html\">Prononciation</a>" : "<a href=\"thinking.html\">Think</a>") + ", then follow the lessons in the menu bar, left to right. 15 minutes a day beats 2 hours on Sunday. 🐢"],
      ["How long each day?", "15 minutes. Use the weekly checklist on the home page: one line a day, then tick it. 🗓️"],
      ["No French or English voice?", "Open the site in Microsoft Edge and pick a voice with “Natural” in its name. On Windows: Settings → Time & language → Speech → Add voices. 🔊"],
      ["How does the speaking coach work?", "In " + (lang === "fr" ? "<a href=\"" + base + "entrainement.html\">Entraînement</a>" : "<a href=\"" + base + "practice.html\">Practice</a>") + ": press start, speak, and it shows a live transcript, your words per minute and your filler words. You can record and listen back. 🎙️"],
      ["How do I see my progress?", "Mark lessons as done at the bottom of each page. The home page shows a progress ring and your best quiz scores. 📈"],
      ["Give me a quick tip", null]
    ];
    var TIPS = lang === "fr"
      ? ["Say it out loud, twice. Your mouth learns faster than your eyes. 🦜", "Faux ami alert: « actuellement » means “currently”, not “actually”. 🙈", "« Un délai » is a time allowed, not a delay. 🐌", "Liaisons: les‿amis, but never et‿amis. 🔗"]
      : ["Lead with the answer, then the reason. 🦊", "Cut “just”, “maybe” and “I think”: you'll sound surer. 🦁", "Pause instead of saying “um”. Silence sounds confident. 🐬", "One idea per sentence. 🐝"];
    var fab = document.createElement("button"); fab.type = "button"; fab.className = "coach-fab";
    fab.innerHTML = '<span class="face">🦉</span>Ask the coach'; fab.setAttribute("aria-expanded", "false");
    var box = document.createElement("section"); box.className = "coach"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Coach");
    box.innerHTML = '<div class="coach-head"><div><b>🦉 Professeur Hibou</b><small>Quick answers about this site</small></div><button type="button" aria-label="Close">×</button></div><div class="coach-log" aria-live="polite"></div><div class="coach-chips"></div>';
    document.body.appendChild(fab); document.body.appendChild(box);
    var log = box.querySelector(".coach-log"), chips = box.querySelector(".coach-chips");
    function say(cls, html) { var m = document.createElement("div"); m.className = "msg " + cls; m.innerHTML = html; log.appendChild(m); log.scrollTop = log.scrollHeight; }
    function renderChips() { chips.innerHTML = ""; QA.forEach(function (q) { var b = document.createElement("button"); b.type = "button"; b.textContent = q[0];
      b.onclick = function () { say("me", esc(q[0])); setTimeout(function () { say("bot", q[1] || TIPS[Math.floor(Math.random() * TIPS.length)]); }, 350); }; chips.appendChild(b); }); }
    function open() { box.hidden = false; fab.setAttribute("aria-expanded", "true"); if (!log.children.length) { say("bot", "Hoo-hoo! 🦉 I'm the coach. Pick a question."); renderChips(); } }
    function close() { box.hidden = true; fab.setAttribute("aria-expanded", "false"); }
    fab.onclick = function () { box.hidden ? open() : close(); };
    box.querySelector(".coach-head button").onclick = close;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) close(); });
  }

  function enhance() {
    var lang = CUR.lang || (document.body.classList.contains("en") ? "en" : "fr");
    var page = CUR.here;
    reveal();
    if (page) {
      mascotTitle(lang, page);
      if (page === "index.html") { hubCards(lang); dashboard(lang); weeklyChecklist(lang); flipWord(lang); }
      else finishStrip(lang, page);
    }
    if (!document.querySelector(".coach-fab")) coach(lang);
  }
  document.addEventListener("DOMContentLoaded", enhance);

  window.L = { speak: speak, sayBtn: sayBtn, esc: esc, nav: nav, flows: flows, quiz: quiz, autoButtons: autoButtons, store: store, isoWeek: isoWeek, ANIMALS: ANIMALS };
  document.addEventListener("DOMContentLoaded", function () { autoButtons(); });
})();
