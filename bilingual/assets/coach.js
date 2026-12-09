/* Speaking coach for the communication tracks (English and French).
   C.speakLab(id, { lang: "en-GB" | "fr-FR" }) -> countdown timer, live transcript (browser speech recognition),
   words per minute, filler and hedge counts, optional audio recording to play back, history kept in this browser. */
(function () {
  "use strict";
  var PACK = {
    en: {
      fillers: ["um", "uh", "er", "erm", "ah", "like", "you know", "basically", "actually", "literally", "sort of", "kind of", "i mean", "so yeah"],
      hedges: ["i think", "maybe", "perhaps", "just", "probably", "i guess", "i feel like", "a bit", "a little", "i'm not sure"],
      t: { start: "Start", stop: "Stop", rec: "record audio", srOn: "Live transcript: on (Edge/Chrome, needs microphone permission). Privacy: your browser sends the audio to its maker (Google or Microsoft) to turn it into text. The optional recording stays on this device.",
        srOff: "No speech recognition in this browser: timer and recording only. Use Edge for the transcript.", here: "Your words will appear here.",
        listening: "Listening…", none: "No transcript.", spoken: "spoken", words: "words", wpm: "words / minute", fil: "fillers", hed: "hedges",
        slow: "Slow: good for weight, but add energy between key points.", good: "Good conversational range (about 130–170).",
        fast: "Fast: add pauses, especially before and after your main point.", fl: "Fillers", hl: "Hedges",
        note: "Note: recognisers often drop “um/uh” — listen back to count them honestly.", last: "Last sessions",
        blocked: "Microphone blocked: allow it in the address bar, then retry.", nomic: "No microphone access: recording off.", review: "Self-review checklist (after listening back)",
        checks: ["My first sentence was my main point", "I used a structure, and said it out loud (“three things…”)", "I paused instead of filling",
          "Statements ended with a falling tone", "Final consonants (t, d, k) were clear", "I stopped cleanly — no “so… yeah”"] }
    },
    fr: {
      fillers: ["euh", "heu", "ben", "bah", "bon ben", "du coup", "en fait", "genre", "voilà", "quoi", "tu vois", "vous voyez", "bref", "en gros", "carrément"],
      checksUi: ["My first sentence held my main point", "I announced my plan (« deux points… »)", "I paused instead of saying « euh »",
        "My voice went down at the end of statements", "I pronounced the ends of words clearly", "I finished cleanly, without « voilà, quoi »"],
      hedges: ["je pense", "je crois", "peut-être", "un peu", "juste", "il me semble", "j'ai l'impression", "un petit peu", "plus ou moins", "je ne sais pas"],
      t: { start: "Démarrer", stop: "Arrêter", rec: "enregistrer l'audio", srOn: "Transcription en direct : activée (Edge/Chrome, autorisez le micro). Confidentialité : votre navigateur envoie l'audio à son éditeur (Google ou Microsoft) pour le transcrire. L'enregistrement facultatif reste sur cet appareil.",
        srOff: "Pas de reconnaissance vocale dans ce navigateur : minuteur et enregistrement seulement. Utilisez Edge.", here: "Vos mots s'afficheront ici.",
        listening: "J'écoute…", none: "Pas de transcription.", spoken: "de parole", words: "mots", wpm: "mots / minute", fil: "mots de remplissage", hed: "précautions",
        slow: "Lent : bien pour insister, mais mettez plus d'énergie entre les points clés.", good: "Bon rythme de conversation.",
        fast: "Rapide : ajoutez des pauses, surtout avant et après votre idée principale.", fl: "Remplissage", hl: "Précautions",
        note: "Attention : la reconnaissance vocale oublie souvent les « euh » — réécoutez pour les compter honnêtement.", last: "Dernières séances",
        blocked: "Micro bloqué : autorisez-le dans la barre d'adresse, puis recommencez.", nomic: "Pas d'accès au micro : enregistrement désactivé.", review: "Auto-évaluation (après réécoute)",
        checks: ["Ma première phrase contenait mon idée principale", "J'ai annoncé mon plan (« deux points… »)", "J'ai fait des pauses au lieu de « euh »",
          "Ma voix descendait à la fin des phrases affirmatives", "J'ai articulé les fins de mots", "J'ai conclu proprement, sans « voilà, quoi »"] }
    }
  };
  // Word boundaries that understand accented letters (\b does not).
  var LET = "\\p{L}";
  function wordRe(w, guard) { return new RegExp("(?<![" + LET + "])(" + w + ")(?![" + LET + "])" + (guard ? "(?![^<]*</span>)" : ""), "giu"); }
  function norm(t) { return " " + t.toLowerCase().replace(/[^\p{L}' -]/gu, " ").replace(/\s+/g, " ").trim() + " "; }
  function count(text, list) {
    var t = norm(text), out = {}, total = 0;
    list.forEach(function (f) {
      var m = t.match(wordRe(f, false));
      if (m) { out[f] = m.length; total += m.length; }
    });
    return { by: out, total: total };
  }
  function mark(text, P) {
    var h = L.esc(text).replace(/&#39;/g, "'");
    P.fillers.forEach(function (f) { h = h.replace(wordRe(f, true), '<span class="hl-filler">$1</span>'); });
    P.hedges.forEach(function (f) { h = h.replace(wordRe(f, true), '<span class="hl-hedge">$1</span>'); });
    return h;
  }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

  function speakLab(id, opts) {
    opts = opts || {};
    var lang = opts.lang || "en-GB", P = PACK[lang.slice(0, 2)] || PACK.en, T = P.t;
    // ui: "en" on the French pages = English interface, French recognition and French filler words.
    if (opts.ui && opts.ui !== lang.slice(0, 2) && PACK[opts.ui]) T = Object.assign({}, PACK[opts.ui].t, { checks: P.checksUi || PACK[opts.ui].t.checks });
    var key = lang.indexOf("en") === 0 ? "speak-history" : "speak-history-" + lang.slice(0, 2);
    var host = document.getElementById(id);
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    host.className = "quiz";
    host.innerHTML =
      '<div class="row"><span class="bigtimer" data-t>1:00</span>' +
      '<select class="field" style="width:auto" data-sec><option value="30">30 s</option><option value="60" selected>60 s</option><option value="90">90 s</option><option value="120">2 min</option></select>' +
      '<button class="btn" data-go>&#9679; ' + T.start + '</button><button class="btn ghost" data-stop disabled>&#9632; ' + T.stop + "</button>" +
      '<label class="small"><input type="checkbox" data-rec checked> ' + T.rec + "</label></div>" +
      '<div class="small" data-status style="margin:8px 0">' + (SR ? T.srOn : T.srOff) + "</div>" +
      '<div class="transcript" data-tr><span class="small">' + T.here + "</span></div>" +
      '<div data-out></div><audio controls data-audio style="display:none;width:100%;margin-top:10px"></audio>' +
      '<details style="margin-top:12px"><summary class="small">' + T.review + '</summary><div class="small">' +
      T.checks.map(function (c) { return '<label style="display:block"><input type="checkbox"> ' + c + "</label>"; }).join("") + "</div></details>" +
      '<div class="small" data-hist style="margin-top:10px"></div>';
    var $ = function (s) { return host.querySelector(s); };
    var running = false, t0 = 0, tick = null, rec = null, mr = null, stream = null, chunks = [], finalText = "", interim = "";

    function showHist() {
      var h = store.get(key, []);
      $("[data-hist]").innerHTML = h.length ? "<b>" + T.last + " :</b> " + h.slice(-6).reverse().map(function (x) {
        return x.d + " · " + x.wpm + " " + T.wpm + " · " + x.f + " " + T.fil;
      }).join(" &nbsp;|&nbsp; ") : "";
    }
    showHist();

    function start() {
      if (running) return;
      running = true; finalText = ""; interim = ""; chunks = [];
      var sec = +$("[data-sec]").value;
      $("[data-out]").innerHTML = ""; $("[data-audio]").style.display = "none";
      $("[data-tr]").innerHTML = '<span class="small">' + T.listening + "</span>";
      $("[data-go]").disabled = true; $("[data-stop]").disabled = false;
      t0 = Date.now();
      $("[data-t]").textContent = fmt(sec);
      tick = setInterval(function () {
        var left = sec - (Date.now() - t0) / 1000;
        $("[data-t]").textContent = fmt(left);
        if (left <= 0) stop();
      }, 250);
      if (SR) {
        rec = new SR(); rec.lang = lang; rec.continuous = true; rec.interimResults = true;
        rec.onresult = function (e) {
          interim = "";
          for (var i = e.resultIndex; i < e.results.length; i++) {
            if (e.results[i].isFinal) finalText += e.results[i][0].transcript + " ";
            else interim += e.results[i][0].transcript;
          }
          $("[data-tr]").innerHTML = mark(finalText, P) + '<span class="small">' + L.esc(interim) + "</span>";
        };
        rec.onerror = function (e) { if (e.error === "not-allowed") $("[data-status]").textContent = T.blocked; };
        rec.onend = function () { if (running) { try { rec.start(); } catch (x) { /* already started */ } } };
        try { rec.start(); } catch (x) { /* ignore */ }
      }
      if ($("[data-rec]").checked && navigator.mediaDevices && window.MediaRecorder) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
          stream = s; mr = new MediaRecorder(s);
          mr.ondataavailable = function (e) { chunks.push(e.data); };
          mr.onstop = function () {
            var a = $("[data-audio]");
            a.src = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || "audio/webm" }));
            a.style.display = "block";
            stream.getTracks().forEach(function (t) { t.stop(); });
          };
          if (running) mr.start(); else s.getTracks().forEach(function (t) { t.stop(); });
        }).catch(function () { $("[data-status]").textContent = T.nomic; });
      }
    }

    function stop() {
      if (!running) return;
      running = false;
      clearInterval(tick);
      $("[data-go]").disabled = false; $("[data-stop]").disabled = true;
      if (rec) { try { rec.stop(); } catch (x) { /* ignore */ } }
      if (mr && mr.state === "recording") mr.stop();
      var secs = (Date.now() - t0) / 1000;
      // Give the recogniser a moment to deliver its last final result.
      setTimeout(function () {
        var text = (finalText + " " + interim).trim();
        $("[data-tr]").innerHTML = text ? mark(text, P) : '<span class="small">' + T.none + "</span>";
        if (!text) return;
        var words = text.split(/\s+/).length, wpm = Math.round(words / (secs / 60));
        var f = count(text, P.fillers), h = count(text, P.hedges);
        var pace = wpm < 115 ? T.slow : wpm <= 170 ? T.good : T.fast;
        var list = function (o) { return Object.keys(o).map(function (k) { return k + " ×" + o[k]; }).join(", "); };
        $("[data-out]").innerHTML = '<div class="stats">' +
          '<div class="stat"><div class="v">' + fmt(secs) + '</div><div class="k">' + T.spoken + "</div></div>" +
          '<div class="stat"><div class="v">' + words + '</div><div class="k">' + T.words + "</div></div>" +
          '<div class="stat"><div class="v">' + wpm + '</div><div class="k">' + T.wpm + "</div></div>" +
          '<div class="stat"><div class="v">' + f.total + '</div><div class="k">' + T.fil + "</div></div>" +
          '<div class="stat"><div class="v">' + h.total + '</div><div class="k">' + T.hed + "</div></div></div>" +
          '<div class="small">' + pace + (f.total ? " " + T.fl + " : " + L.esc(list(f.by)) + "." : "") +
          (h.total ? " " + T.hl + " : " + L.esc(list(h.by)) + "." : "") + " <i>" + T.note + "</i></div>";
        var hist = store.get(key, []);
        hist.push({ d: new Date().toISOString().slice(5, 10), wpm: wpm, f: f.total });
        store.set(key, hist.slice(-50));
        showHist();
      }, 900);
    }

    $("[data-go]").onclick = start;
    $("[data-stop]").onclick = stop;
    return { start: start, stop: stop };
  }

  window.C = { speakLab: speakLab, count: count, PACK: PACK };
})();
