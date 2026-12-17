/*
 * The Voice Manual library: lists every manual in manuals/manuals.json and opens the one
 * the technician picks, with Manuel ready to answer questions about that manual only.
 *
 * To add a manual, see "Adding a manual" in the README. Nothing in this file needs to change.
 */
(function () {
  "use strict";

  const CATALOG_URL = "manuals/manuals.json";
  const RECENT_KEY = "voice_manual_recent"; // written by Manuel each time a manual is opened
  const $ = (id) => document.getElementById(id);
  let manuals = [];

  // Where a manual lives. "?listen=1" asks Manuel to start listening as soon as it opens.
  function urlFor(m, { listen = false } = {}) {
    const path = m.path || `manuals/${m.id}/index.html`;
    return listen ? `${path}?listen=1` : path;
  }

  // ---------------------------------------------------------------------------
  // Finding a manual by what was typed or said ("SL 3500", "the radio manual")
  // ---------------------------------------------------------------------------
  const STOP = new Set("a an the and or of to for open show me manual manuals service basic please go switch start i want need".split(" "));
  const compact = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const words = (t) => String(t || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  const haystack = (m) => [m.id, m.title, m.product, m.category, m.description, ...(m.keywords || [])].join(" ");

  function score(m, query) {
    const q = words(query);
    if (!q.length) return 0;
    const hay = haystack(m);
    const hayWords = words(hay);
    const hayCompact = compact(hay);
    let s = 0;
    q.forEach((w) => {
      if (hayWords.includes(w)) s += 2;
      else if (hayWords.some((h) => h.startsWith(w) || (w.length > 3 && w.startsWith(h)))) s += 1;
    });
    // Speech often splits model numbers apart ("sl 3500 e"), so also compare without spaces.
    const qc = compact(q.join(""));
    if (qc.length >= 3 && hayCompact.includes(qc)) s += 3;
    return s / q.length;
  }

  function search(query) {
    if (!query.trim()) return manuals.slice();
    return manuals
      .map((m) => ({ m, s: score(m, query) }))
      .filter((x) => x.s >= 0.5)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.m);
  }

  // ---------------------------------------------------------------------------
  // Drawing the list
  // ---------------------------------------------------------------------------
  function card(m) {
    const el = document.createElement("article");
    el.className = "lib-card";
    const add = (tag, cls, text) => {
      if (!text) return;
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      n.textContent = text;
      el.appendChild(n);
    };
    add("div", "cat", m.category);
    add("h3", "", m.title);
    add("div", "product", m.product);
    add("p", "", m.description);

    const actions = document.createElement("div");
    actions.className = "actions";
    const talk = document.createElement("a");
    talk.className = "lib-btn primary";
    talk.href = urlFor(m, { listen: true });
    talk.textContent = "Start voice assistant";
    talk.setAttribute("aria-label", `Open ${m.title} and start the voice assistant`);
    const read = document.createElement("a");
    read.className = "lib-btn secondary";
    read.href = urlFor(m);
    read.textContent = "Read manual";
    read.setAttribute("aria-label", `Open ${m.title} without the voice assistant`);
    actions.append(talk, read);
    el.appendChild(actions);
    return el;
  }

  function render() {
    const query = $("lib-search").value;
    const found = search(query);
    const list = $("lib-list");
    list.replaceChildren(...found.map(card));
    $("lib-count").textContent = query.trim()
      ? `${found.length} of ${manuals.length} manuals`
      : `All manuals (${manuals.length})`;
    if (!found.length) {
      const p = document.createElement("p");
      p.className = "lib-empty";
      p.textContent = `No manual matches "${query}".`;
      list.appendChild(p);
    }
    renderRecent(query);
  }

  function renderRecent(query) {
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (_) {}
    const recent = ids.map((id) => manuals.find((m) => m.id === id)).filter(Boolean).slice(0, 1);
    const box = $("lib-recent");
    // Only worth a shortcut when the list is long enough to scroll.
    box.hidden = !recent.length || !!query.trim() || manuals.length < 3;
    $("lib-recent-list").replaceChildren(...recent.map(card));
    if (!box.hidden) $("lib-recent-list").className = "lib-list";
  }

  // ---------------------------------------------------------------------------
  // Picking a manual by voice
  // ---------------------------------------------------------------------------
  function setupVoice() {
    const btn = $("lib-voice");
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) { btn.hidden = true; return; }
    let rec = null;
    const status = (t) => { $("lib-status").textContent = t; };

    btn.onclick = () => {
      if (rec) { rec.abort(); return; }
      rec = new SpeechRec();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      btn.dataset.on = "1";
      status("Listening. Say the name or model of a manual.");
      rec.onresult = (e) => {
        const options = [...e.results[0]].map((a) => a.transcript);
        for (const said of options) {
          const best = search(said)[0];
          if (best) {
            status(`Opening ${best.title}…`);
            location.href = urlFor(best, { listen: true });
            return;
          }
        }
        $("lib-search").value = options[0];
        render();
        status(`I couldn't find a manual for "${options[0]}". Tap the mic to try again.`);
      };
      rec.onerror = (e) => {
        status(e.error === "not-allowed" ? "Microphone access is blocked. Allow it in the browser to pick a manual by voice." :
          e.error === "no-speech" ? "I didn't hear anything. Tap the mic to try again." : "");
      };
      rec.onend = () => { rec = null; btn.dataset.on = "0"; };
      try { rec.start(); } catch (_) { rec = null; btn.dataset.on = "0"; }
    };
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------
  async function init() {
    $("lib-search").addEventListener("input", render);
    setupVoice();
    try {
      const res = await fetch(CATALOG_URL, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      manuals = ((await res.json()).manuals || []).filter((m) => m && m.id && m.title);
    } catch (e) {
      console.error("[Voice Manual] Could not read the list of manuals:", e);
      $("lib-status").textContent = location.protocol === "file:"
        ? "The list of manuals can't load from a file. Serve this folder (for example: python3 -m http.server) and open http://localhost:8000."
        : "The list of manuals couldn't be loaded. Check your connection and reload.";
      return;
    }
    render();
    window.VoiceManualLibrary = { manuals: () => manuals, search };
  }

  init();
})();
