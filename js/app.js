/* ============================================================
   Fifty Short Stories — static reader app
   No build step needed at runtime. Story data lives in /data
   as plain <script> files so the site also works from file://.
   ============================================================ */
(function () {
  'use strict';

  var INDEX = Array.isArray(window.LIBRARY_INDEX) ? window.LIBRARY_INDEX : [];
  var KEY_SETTINGS = 'fss:settings:v1';
  var KEY_SAVED = 'fss:saved:v1';
  var KEY_PROGRESS = 'fss:progress:v1';
  var KEY_READ = 'fss:read:v1';
  var DEFAULT_SETTINGS = { fontSize: 19, leading: 1.82, theme: 'paper', highlight: true };
  var LEADINGS = [
    { v: 1.62, label: 'Compact' },
    { v: 1.82, label: 'Cozy' },
    { v: 2.06, label: 'Airy' }
  ];
  var THEMES = [
    { v: 'paper', label: 'Paper', swatch: '#f7f2e8' },
    { v: 'sepia', label: 'Sepia', swatch: '#f1e4cf' },
    { v: 'night', label: 'Night', swatch: '#14161a' }
  ];
  var WORD_RE = /[A-Za-z0-9]+(?:[’'\-][A-Za-z0-9]+)*/g;

  /* ---------- tiny helpers ---------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s).toLowerCase().replace(/\u2019/g, "'"); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function loadJSON(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ }
  }
  function readMinutes(words) { return Math.max(1, Math.round(words / 210)); }

  /* ---------- icons ---------- */

  var ICON = {
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5c2.5-.8 5.5-.6 9 1.2 3.5-1.8 6.5-2 9-1.2v13c-2.5-.8-5.5-.6-9 1.2-3.5-1.8-6.5-2-9-1.2z"/><path d="M12 6.7v13"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M12 5l7 7-7 7"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.9z"/></svg>',
    starFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.9z"/></svg>',
    speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11"/></svg>',
    vocab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 016.5 3H20v15.5H6.5A2.5 2.5 0 004 21z"/><path d="M4 18.5A2.5 2.5 0 016.5 16H20"/><path d="M8.5 7.5h7M8.5 11h5"/></svg>',
    tip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0012 3z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    sprig: '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M50 94V24"/><path d="M50 80c-17-1-28-11-31-27 15 1 26 10 31 23"/><path d="M50 65c15-1 25-10 28-25-14 1-24 9-28 21"/><path d="M50 49c-12-1-20-9-22-22 11 1 19 8 22 18"/><path d="M50 35c10-1 17-8 19-19-10 1-16 7-19 15"/><circle cx="50" cy="15" r="5.5"/></svg>'
  };

  /* ---------- state ---------- */

  var state = {
    settings: loadSettings(),
    saved: new Set(loadJSON(KEY_SAVED, [])),
    read: loadReadSet(),
    story: null,
    lookup: null,
    activeSpan: null,
    currentKey: null,
    currentForm: '',
    modalOpen: false,
    vocabTab: 'all',
    vocabQuery: '',
    scrollRaf: 0,
    lastSave: 0
  };

  var app, overlay, scrim, sheet, sheetWord, sheetPos, sheetIpa, sheetForm, sheetZh, sheetEn, sheetEx,
      sheetCtxWrap, sheetCtx, sheetNoteWrap, sheetNote, saveBtn, speakBtn, modal, modalCard, modalHead, modalBody;

  /* ---------- settings ---------- */

  function loadSettings() {
    var s = loadJSON(KEY_SETTINGS, {});
    var out = {};
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      out[k] = (s && s[k] !== undefined) ? s[k] : DEFAULT_SETTINGS[k];
    });
    out.fontSize = Math.min(24, Math.max(16, Number(out.fontSize) || 19));
    out.leading = Number(out.leading) || 1.82;
    if (['paper', 'sepia', 'night'].indexOf(out.theme) < 0) out.theme = 'paper';
    return out;
  }

  function applySettings() {
    var s = state.settings;
    document.documentElement.setAttribute('data-theme', s.theme);
    document.documentElement.style.setProperty('--reader-size', s.fontSize + 'px');
    document.documentElement.style.setProperty('--reader-leading', String(s.leading));
    document.body.classList.toggle('no-highlight', !s.highlight);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', s.theme === 'night' ? '#14161a' : (s.theme === 'sepia' ? '#f1e4cf' : '#f7f2e8'));
  }

  function updateSettings(patch) {
    Object.keys(patch).forEach(function (k) { state.settings[k] = patch[k]; });
    saveJSON(KEY_SETTINGS, state.settings);
    applySettings();
  }

  /* ---------- progress ---------- */

  function getProgress(id) {
    var all = loadJSON(KEY_PROGRESS, {});
    return all && all[id] ? all[id] : null;
  }
  function setProgress(id, pct, y) {
    var all = loadJSON(KEY_PROGRESS, {}) || {};
    all[id] = { pct: Math.round(pct * 1000) / 1000, y: Math.round(y), at: Date.now() };
    saveJSON(KEY_PROGRESS, all);
  }

  /* ---------- read / finished books ---------- */

  function loadReadSet() {
    var raw = null;
    try { raw = localStorage.getItem(KEY_READ); } catch (e) { /* private mode */ }
    if (raw == null) {
      var set = new Set();
      var all = loadJSON(KEY_PROGRESS, {}) || {};
      Object.keys(all).forEach(function (id) {
        if (all[id] && all[id].pct >= 0.98) set.add(id);
      });
      saveJSON(KEY_READ, Array.from(set));
      return set;
    }
    return new Set(loadJSON(KEY_READ, []));
  }
  function isRead(id) { return state.read.has(id); }
  function setRead(id, on) {
    if (on) state.read.add(id); else state.read.delete(id);
    saveJSON(KEY_READ, Array.from(state.read));
  }
  function readStats() {
    var done = 0;
    INDEX.forEach(function (s) { if (isRead(s.id)) done++; });
    var total = INDEX.length;
    return { total: total, done: done, left: Math.max(0, total - done), pct: total ? Math.round(done / total * 100) : 0 };
  }

  /* ---------- saved words ---------- */

  function isSaved(key) { return state.saved.has(key); }
  function toggleSaved(key) {
    if (state.saved.has(key)) state.saved.delete(key); else state.saved.add(key);
    saveJSON(KEY_SAVED, Array.from(state.saved));
    updateSavedBadge();
  }
  function updateSavedBadge() {
    var badge = $('#savedCount');
    if (!badge) return;
    var n = state.saved.size;
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.hidden = n === 0;
  }

  /* ---------- router ---------- */

  function parseHash() {
    var h = (location.hash || '#/').replace(/^#\/?/, '');
    var parts = h.split('/').filter(Boolean);
    if (parts[0] === 'read' && parts[1]) return { view: 'reader', id: decodeURIComponent(parts[1]) };
    return { view: 'library' };
  }

  function go(hash) {
    if (location.hash === hash) router(); else location.hash = hash;
  }

  function router() {
    closeSheet();
    closeModal();
    var r = parseHash();
    if (r.view === 'reader') {
      renderReader(r.id);
    } else {
      window.scrollTo(0, 0);
      renderLibrary();
    }
  }

  /* ---------- library view ---------- */

  function getLastRead() {
    var all = loadJSON(KEY_PROGRESS, {}) || {};
    var best = null;
    var bestAt = -1;
    INDEX.forEach(function (s) {
      var p = all[s.id];
      if (p && typeof p.at === 'number' && p.at > bestAt) {
        bestAt = p.at;
        best = { story: s, progress: p };
      }
    });
    return best;
  }

  function updateMeter() {
    var st = readStats();
    var t = $('#readMeterText'), p = $('#readMeterPct'), b = $('#readMeterBar'), l = $('#readMeterLeft');
    if (t) t.textContent = st.done + ' / ' + st.total + ' read';
    if (p) p.textContent = st.pct + '%';
    if (b) b.style.width = st.pct + '%';
    if (l) l.textContent = st.left === 1 ? '1 book left' : st.left + ' books left';
  }

  function renderLibrary() {
    state.story = null;
    document.title = 'Short Stories · Read & Learn';
    var totalGloss = INDEX.reduce(function (a, s) { return a + (s.glossaryCount || 0); }, 0);
    var last = getLastRead();
    var featured = last ? last.story : INDEX[0];
    var featuredLabel = last ? ((last.progress && last.progress.pct > 1) ? 'Continue reading' : 'Last read') : 'Start here';
    if (last && ((last.progress && last.progress.pct >= 0.98) || isRead(last.story.id))) featuredLabel = 'Last read · Finished';
    var st0 = readStats();

    app.innerHTML =
      '<div class="lib">' +
        '<div class="wrap">' +
          '<header class="lib-hero">' +
            '<div class="brand">' +
              '<span class="brand-mark">' + ICON.book + '</span>' +
              '<div><div class="brand-name">Short Stories</div><div class="brand-sub">Read slowly · Learn deeply</div></div>' +
              '<div class="read-meter" role="group" aria-label="Books read">' +
                '<div class="read-meter-top"><b id="readMeterText">' + st0.done + ' / ' + st0.total + ' read</b><span id="readMeterPct">' + st0.pct + '%</span></div>' +
                '<div class="read-meter-track" aria-hidden="true"><i id="readMeterBar" style="width:' + st0.pct + '%"></i></div>' +
                '<div class="read-meter-left" id="readMeterLeft">' + st0.left + (st0.left === 1 ? ' book left' : ' books left') + '</div>' +
              '</div>' +
            '</div>' +
            '<p class="hero-zh">短篇小说 · 精读与词汇</p>' +
            '<h1 class="hero-title">Read the world’s great short stories, <em>word by word.</em></h1>' +
            '<p class="hero-lede">An offline-friendly reading library for English learners. Tap any <strong>underlined word</strong> for its <strong class="zh">中文翻译</strong>, a <strong>simple English explanation</strong> and a fresh example sentence — all built into the page, with no internet needed.</p>' +
            '<div class="feature-row">' +
              '<span class="feature"><span class="zh">中文</span><b>Chinese</b> translation</span>' +
              '<span class="feature"><b>Simple English</b> definitions</span>' +
              '<span class="feature"><b>Examples</b> in real sentences</span>' +
              '<span class="feature"><b>' + (featured ? fmt(INDEX.length) : 0) + '</b> stories · <b>' + fmt(totalGloss) + '</b> words explained</span>' +
            '</div>' +
          '</header>' +
          (featured ? '<section class="lib-last" aria-labelledby="lastReadLabel">' +
            '<div class="section-head"><span class="kicker" id="lastReadLabel">' + featuredLabel + '</span>' +
              '<span class="section-side">' +
                '<span class="last-note">' + (last ? 'Your most recent story' : fmt(INDEX.length) + ' stories in the library') + '</span>' +
                '<button class="read-toggle' + (isRead(featured.id) ? ' on' : '') + '" id="btnFeatureRead" aria-pressed="' + (isRead(featured.id) ? 'true' : 'false') + '" title="' + (isRead(featured.id) ? 'Mark as unread' : 'Mark as read') + '">' +
                  ICON.check + '<span>' + (isRead(featured.id) ? 'Read' : 'Mark as read') + '</span>' +
                '</button>' +
              '</span>' +
            '</div>' +
            cardHTML(featured, true) +
          '</section>' : '') +
          '<section class="lib-browse-wrap">' +
            '<button class="browse-btn" id="btnBrowse" aria-expanded="false" aria-controls="libBrowse">' +
              '<span class="browse-icon">' + ICON.vocab + '</span>' +
              '<span class="browse-txt"><b id="browseLabel">Browse all ' + fmt(INDEX.length) + ' stories</b><small>Search by title or author · 浏览全部故事</small></span>' +
              '<span class="browse-arrow">' + ICON.arrow + '</span>' +
            '</button>' +
          '</section>' +
          '<section class="lib-browse" id="libBrowse" hidden>' +
            '<div class="lib-head">' +
              '<div><h2>All stories</h2><div class="count" id="libCount"></div></div>' +
              '<label class="search">' + ICON.search + '<input id="libSearch" type="search" placeholder="Search stories or authors" autocomplete="off" aria-label="Search stories"></label>' +
            '</div>' +
            '<div class="story-list" id="libList"></div>' +
          '</section>' +
          '<footer class="lib-foot">' +
            '<span>' + fmt(INDEX.length) + ' stories · <span class="zh">可离线阅读</span></span>' +
            '<span>Progress and saved words stay on this device.</span>' +
          '</footer>' +
        '</div>' +
      '</div>';

    var list = $('#libList');
    var input = $('#libSearch');
    var count = $('#libCount');
    var browse = $('#libBrowse');
    var browseBtn = $('#btnBrowse');
    var featBtn = $('#btnFeatureRead');

    function paint(query) {
      var q = norm(query || '').trim();
      var items = INDEX.filter(function (s) {
        if (!q) return true;
        return norm(s.title + ' ' + s.author + ' ' + (s.blurb || '') + ' ' + (s.tags || []).join(' ')).indexOf(q) >= 0;
      });
      items = items.slice().sort(function (a, b) {
        var ra = isRead(a.id) ? 1 : 0;
        var rb = isRead(b.id) ? 1 : 0;
        if (ra !== rb) return ra - rb;
        return (a.number || 0) - (b.number || 0);
      });
      var st = readStats();
      count.textContent = q
        ? items.length + (items.length === 1 ? ' match' : ' matches')
        : fmt(st.total) + ' stories · ' + st.done + ' read · ' + st.left + ' left';
      if (!items.length) {
        list.innerHTML = '<div class="no-results">No story matches “' + esc(query) + '”.</div>';
        return;
      }
      list.innerHTML = items.map(rowHTML).join('');
    }

    function toggleBrowse(open) {
      var next = open == null ? browse.hidden : open;
      browse.hidden = !next;
      browseBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
      browseBtn.classList.toggle('open', next);
      $('#browseLabel').textContent = next ? 'Hide story list' : 'Browse all ' + fmt(INDEX.length) + ' stories';
      if (next) {
        if (!list.children.length) paint(input ? input.value : '');
        if (input && window.matchMedia && window.matchMedia('(min-width: 640px)').matches) input.focus();
      }
    }

    browseBtn.addEventListener('click', function () { toggleBrowse(); });
    list.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.row-check') : null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      var row = btn.closest('.story-row');
      if (!row) return;
      var id = row.dataset.id;
      setRead(id, !isRead(id));
      updateMeter();
      paint(input ? input.value : '');
    });
    if (featBtn) {
      featBtn.addEventListener('click', function () {
        var on = !isRead(featured.id);
        setRead(featured.id, on);
        featBtn.classList.toggle('on', on);
        featBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
        featBtn.title = on ? 'Mark as unread' : 'Mark as read';
        var label = featBtn.querySelector('span');
        if (label) label.textContent = on ? 'Read' : 'Mark as read';
        var kicker = $('#lastReadLabel');
        if (kicker) {
          if (!last) kicker.textContent = on ? 'Read' : 'Start here';
          else kicker.textContent = (on || (last.progress && last.progress.pct >= 0.98))
            ? 'Last read · Finished'
            : ((last.progress && last.progress.pct > 1) ? 'Continue reading' : 'Last read');
        }
        var cardEl = $('.card.featured');
        if (cardEl) cardEl.outerHTML = cardHTML(featured, true);
        updateMeter();
        paint(input ? input.value : '');
      });
    }
    if (input) {
      input.addEventListener('input', function () { paint(input.value); });
    }
    paint('');
  }

  function rowHTML(s) {
    var prog = getProgress(s.id);
    var pct = prog ? Math.round(prog.pct * 100) : 0;
    var read = isRead(s.id);
    var mins = readMinutes(s.wordCount || 0);
    var status = read
      ? '<span class="row-status done">Read</span>'
      : (pct > 1 ? '<span class="row-status pct">' + pct + '%</span>' : '');
    return '' +
      '<div class="story-row' + (read ? ' is-read' : '') + '" data-id="' + esc(s.id) + '" style="--row-accent:' + esc(s.accent || '#1f4b3f') + '">' +
        '<a class="row-link" href="#/read/' + encodeURIComponent(s.id) + '" aria-label="Read ' + esc(s.title) + ' by ' + esc(s.author) + '">' +
          '<span class="row-num">' + String(s.number || 1).padStart(2, '0') + '</span>' +
          '<span class="row-main">' +
            '<span class="row-title">' + esc(s.title) + '</span>' +
            '<span class="row-sub">' + esc(s.author) + ' · ' + fmt(s.wordCount || 0) + ' words · ≈ ' + mins + ' min</span>' +
          '</span>' +
          '<span class="row-side">' + status + '<span class="row-arrow">' + ICON.arrow + '</span></span>' +
        '</a>' +
        '<button class="row-check" aria-pressed="' + (read ? 'true' : 'false') + '" aria-label="' + (read ? 'Mark ' + esc(s.title) + ' as unread' : 'Mark ' + esc(s.title) + ' as read') + '" title="' + (read ? 'Mark as unread' : 'Mark as read') + '">' + ICON.check + '</button>' +
      '</div>';
  }

  function cardHTML(s, feature) {
    var prog = getProgress(s.id);
    var pct = prog ? Math.round(prog.pct * 100) : 0;
    var read = isRead(s.id);
    var finished = pct >= 98 || read;
    var started = pct > 1 && !finished;
    var mins = readMinutes(s.wordCount || 0);
    var metaRight = s.setting || (s.year ? String(s.year) : '');
    var cta = finished ? 'Read again' : (started ? 'Continue reading' : 'Start reading');
    return '' +
      '<a class="card' + (feature ? ' featured' : '') + '" href="#/read/' + encodeURIComponent(s.id) + '" style="--card-accent:' + esc(s.accent || '#1f4b3f') + '" aria-label="Read ' + esc(s.title) + ' by ' + esc(s.author) + '">' +
        '<span class="cover">' +
          '<span class="cover-num">' + String(s.number || 1).padStart(2, '0') + '</span>' +
          '<span class="cover-art" aria-hidden="true">' + ICON.sprig + '</span>' +
        '</span>' +
        '<span class="card-body">' +
          '<span class="card-meta"><span>Story ' + String(s.number || 1).padStart(2, '0') + '</span>' +
            (metaRight ? '<span>·</span><span>' + esc(metaRight) + '</span>' : '') +
            (started ? '<span class="progress-chip">· ' + pct + '% read</span>' : '') +
            (finished ? '<span class="progress-chip">· ' + (read ? 'Read' : 'Finished') + '</span>' : '') +
          '</span>' +
          '<span class="card-title">' + esc(s.title) + '</span>' +
          '<span class="card-author">' + esc(s.author) + (s.year ? ' · ' + esc(s.year) : '') + '</span>' +
          (s.blurb ? '<span class="card-blurb">' + esc(s.blurb) + '</span>' : '') +
          ((s.tags && s.tags.length) ? '<span class="tags">' + s.tags.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</span>' : '') +
          '<span class="card-foot">' +
            '<span class="card-stats"><b>' + fmt(s.wordCount || 0) + '</b> words · <b>' + (s.glossaryCount || 0) + '</b> explained<br>≈ ' + mins + ' min read</span>' +
            '<span class="card-cta">' + cta + ICON.arrow + '</span>' +
          '</span>' +
        '</span>' +
      '</a>';
  }

  /* ---------- story loading ---------- */

  function loadStory(id) {
    return new Promise(function (resolve, reject) {
      if (window.STORY_DATA && window.STORY_DATA[id]) return resolve(window.STORY_DATA[id]);
      var s = document.createElement('script');
      s.src = 'data/story-' + id + '.js';
      s.onload = function () {
        if (window.STORY_DATA && window.STORY_DATA[id]) resolve(window.STORY_DATA[id]);
        else reject(new Error('Story data missing'));
      };
      s.onerror = function () { reject(new Error('Could not load story file')); };
      document.head.appendChild(s);
    });
  }

  /* ---------- glossary lookup ---------- */

  function buildLookup(glossary) {
    var single = new Map();
    var phrases = new Map();
    var maxPhrase = 1;
    Object.keys(glossary).forEach(function (key) {
      var entry = glossary[key];
      var words = [key].concat(entry.forms || []);
      words.forEach(function (w) {
        var n = norm(w);
        if (n.indexOf(' ') >= 0) {
          phrases.set(n, key);
          maxPhrase = Math.max(maxPhrase, n.split(' ').length);
        } else {
          single.set(n, key);
        }
      });
    });
    return { single: single, phrases: phrases, maxPhrase: maxPhrase };
  }

  function renderLine(line, lookup, base) {
    base = base || 0;
    var words = [];
    var m;
    WORD_RE.lastIndex = 0;
    while ((m = WORD_RE.exec(line))) {
      words.push({ text: m[0], start: m.index, end: m.index + m[0].length });
    }
    var html = '';
    var last = 0;
    var i = 0;
    while (i < words.length) {
      var key = null;
      var endIdx = i + 1;
      for (var n = Math.min(lookup.maxPhrase, words.length - i); n >= 2; n--) {
        var contiguous = true;
        for (var j = i; j < i + n - 1; j++) {
          if (line.slice(words[j].end, words[j + 1].start).trim() !== '') { contiguous = false; break; }
        }
        if (!contiguous) continue;
        var phrase = words.slice(i, i + n).map(function (w) { return norm(w.text); }).join(' ');
        if (lookup.phrases.has(phrase)) { key = lookup.phrases.get(phrase); endIdx = i + n; break; }
      }
      if (!key) {
        var t = norm(words[i].text);
        key = lookup.single.get(t);
        if (!key && /'s$/.test(t)) key = lookup.single.get(t.slice(0, -2));
        if (!key) { i++; continue; }
      }
      var from = words[i].start;
      var to = words[endIdx - 1].end;
      var original = line.slice(from, to);
      html += esc(line.slice(last, from));
      html += '<span class="w" role="button" tabindex="0" data-k="' + esc(key) + '" data-form="' + esc(original) + '" data-o="' + (base + from) + '" data-l="' + (to - from) + '">' + esc(original) + '</span>';
      last = to;
      i = endIdx;
    }
    html += esc(line.slice(last));
    return html;
  }

  function renderStoryBody(story) {
    state.lookup = buildLookup(story.glossary || {});
    return story.paragraphs.map(function (block, idx) {
      var lines = block.split('\n');
      if (lines.length > 1) {
        var offset = 0;
        return '<p class="verse" data-b="' + idx + '">' + lines.map(function (l) {
          var h = renderLine(l, state.lookup, offset);
          offset += l.length + 1;
          return h;
        }).join('\n') + '</p>';
      }
      return '<p' + (idx === 0 ? ' class="no-indent"' : '') + ' data-b="' + idx + '">' + renderLine(block, state.lookup, 0) + '</p>';
    }).join('');
  }

  /* ---------- context sentence (runtime, derived from the paragraph) ---------- */

  var SENT_ABBR = {
    mr: 1, mrs: 1, ms: 1, dr: 1, st: 1, rev: 1, prof: 1, sr: 1, jr: 1, gen: 1, col: 1,
    capt: 1, lt: 1, sgt: 1, vs: 1, etc: 1, no: 1, vol: 1, fig: 1, mt: 1
  };

  function splitSentences(text) {
    var out = [];
    var start = 0;
    var i = 0;
    var n = text.length;
    while (i < n) {
      var ch = text.charAt(i);
      if (ch === '.' || ch === '!' || ch === '?') {
        var j = i;
        while (j + 1 < n && /[.!?]/.test(text.charAt(j + 1))) j++;
        var k = j + 1;
        while (k < n && /["'\u201d\u2019)\]]/.test(text.charAt(k))) k++;
        var boundary = false;
        if (k >= n) boundary = true;
        else if (/\s/.test(text.charAt(k))) {
          var m = k;
          while (m < n && /\s/.test(text.charAt(m))) m++;
          if (m >= n) boundary = true;
          else {
            var next = text.charAt(m);
            var prevWord = (text.slice(start, i).match(/([A-Za-z]+)$/) || [])[1] || '';
            var low = prevWord.toLowerCase();
            var isAbbr = ch === '.' && !!SENT_ABBR[low];
            var isInitial = false;
            if (ch === '.' && /^[A-Z]$/.test(prevWord)) {
              var bch = i - prevWord.length - 1;
              isInitial = bch < 0 || !/[A-Za-z0-9]/.test(text.charAt(bch));
            }
            var isDecimal = ch === '.' && /\d/.test(text.charAt(i - 1)) && /\d/.test(text.charAt(i + 1));
            var isLower = ch === '.' && k === j + 1 && /[a-z]/.test(next);
            boundary = !(isAbbr || isInitial || isDecimal || isLower);
          }
        }
        if (boundary) {
          out.push({ start: start, end: k });
          start = k;
          while (start < n && /\s/.test(text.charAt(start))) start++;
          i = start;
          continue;
        }
        i = k;
        continue;
      }
      i++;
    }
    if (start < n) out.push({ start: start, end: n });
    return out;
  }

  function buildContext(block, start, len) {
    var sentences = splitSentences(block);
    var ci = -1;
    for (var i = 0; i < sentences.length; i++) {
      if (start >= sentences[i].start && start < sentences[i].end) { ci = i; break; }
    }
    if (ci < 0) return '';
    var cur = sentences[ci];
    var showNeighbors = (cur.end - cur.start) < 110;
    var from = showNeighbors ? Math.max(0, ci - 1) : ci;
    var to = showNeighbors ? Math.min(sentences.length - 1, ci + 1) : ci;
    var parts = [];
    for (var j = from; j <= to; j++) {
      var s = sentences[j];
      var raw = block.slice(s.start, s.end);
      var lead = raw.length - raw.replace(/^\s+/, '').length;
      var trimmed = raw.replace(/\s+/g, ' ').trim();
      if (j === ci) {
        var a = Math.max(0, Math.min(trimmed.length, start - s.start - lead));
        var b = Math.max(a, Math.min(trimmed.length, a + len));
        parts.push(esc(trimmed.slice(0, a)) + '<mark class="ctx-mark">' + esc(trimmed.slice(a, b)) + '</mark>' + esc(trimmed.slice(b)));
      } else {
        parts.push('<span class="ctx-dim">' + esc(trimmed) + '</span>');
      }
    }
    return parts.join(' ');
  }

  /* ---------- reader view ---------- */

  function renderReader(id) {
    var meta = INDEX.filter(function (s) { return s.id === id; })[0];
    document.title = (meta ? meta.title + ' · ' : '') + 'Short Stories';
    app.innerHTML = '<div class="loading"><div class="spinner"></div><div>Opening the story…</div></div>';
    window.scrollTo(0, 0);

    loadStory(id).then(function (story) {
      if (parseHash().id !== id) return;
      state.story = story;
      var words = meta ? meta.wordCount : story.paragraphs.join(' ').split(/\s+/).length;
      var mins = readMinutes(words || 0);

      app.innerHTML =
        '<div class="reader">' +
          '<header class="topbar">' +
            '<button class="icon-btn" id="btnBack" aria-label="Back to library">' + ICON.back + '</button>' +
            '<div class="topbar-title"><span class="t">' + esc(story.title) + '</span><span class="s">' + esc(story.author) + '</span></div>' +
            '<div class="topbar-actions">' +
              '<button class="icon-btn" id="btnVocab" aria-label="Vocabulary list">' + ICON.vocab + '<span class="badge" id="savedCount" hidden>0</span></button>' +
              '<button class="btn-aa" id="btnSettings" aria-label="Reading settings" title="Text &amp; theme">Aa</button>' +
            '</div>' +
            '<div class="progress" aria-hidden="true"><i id="progressBar"></i></div>' +
          '</header>' +
          '<main class="reader-scroll" id="readerScroll">' +
            '<article class="story">' +
              '<header class="story-head">' +
                '<div class="kicker">Story ' + String(story.number || 1).padStart(2, '0') + ' · ' + mins + ' min read</div>' +
                '<h1>' + esc(story.title) + '</h1>' +
                '<p class="byline"><b>' + esc(story.author) + '</b>' + (story.year ? '<span class="dot">·</span><span class="by-item">' + esc(story.year) + '</span>' : '') + (story.setting ? '<span class="by-item"><span class="dot">·</span> ' + esc(story.setting) + '</span>' : '') + '</p>' +
                '<p class="hint">' + ICON.tip + '<span><span class="zh">点按带下划线的单词</span> — tap any <span class="sample-word">underlined word</span> to see its Chinese meaning, a simple English explanation and an example sentence.</span></p>' +
              '</header>' +
              '<div class="story-body" id="storyBody">' + renderStoryBody(story) + '</div>' +
              '<footer class="story-end">' +
                '<div class="ornament">The End</div>' +
                '<div class="end-stats">' + fmt(words || 0) + ' words · ' + Object.keys(story.glossary || {}).length + ' words explained</div>' +
                '<div class="end-actions">' +
                  '<button class="btn ghost" id="btnEndVocab">Review vocabulary</button>' +
                  '<button class="btn" id="btnEndBack">Back to library</button>' +
                '</div>' +
              '</footer>' +
            '</article>' +
          '</main>' +
        '</div>';

      var body = $('#storyBody');
      var bar = $('#progressBar');
      updateSavedBadge();

      $('#btnBack').addEventListener('click', function () { go('#/'); });
      $('#btnEndBack').addEventListener('click', function () { go('#/'); });
      $('#btnVocab').addEventListener('click', function () { openVocab('all'); });
      $('#btnEndVocab').addEventListener('click', function () { openVocab('all'); });
      $('#btnSettings').addEventListener('click', openSettings);

      body.addEventListener('click', function (e) {
        var span = e.target.closest('.w');
        if (span) openWord(span.dataset.k, span.dataset.form, span);
      });
      body.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var span = e.target.closest('.w');
        if (span) { e.preventDefault(); openWord(span.dataset.k, span.dataset.form, span); }
      });

      /* progress + resume */
      var saveTimer = null;
      function measure() {
        var doc = document.documentElement;
        var max = doc.scrollHeight - window.innerHeight;
        var pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 1;
        if (bar) bar.style.width = (pct * 100).toFixed(2) + '%';
        return pct;
      }
      function onScroll() {
        if (state.scrollRaf) return;
        state.scrollRaf = requestAnimationFrame(function () {
          state.scrollRaf = 0;
          if (!state.story || state.story.id !== id) return;
          var pct = measure();
          var now = Date.now();
          if (now - state.lastSave > 400) {
            state.lastSave = now;
            setProgress(id, pct, window.scrollY);
            if (pct >= 0.98 && !isRead(id)) setRead(id, true);
          }
        });
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });

      requestAnimationFrame(function () {
        var saved = getProgress(id);
        if (saved && saved.pct > 0.02 && saved.pct < 0.985 && saved.y > 40) {
          window.scrollTo(0, saved.y);
        }
        measure();
        onScroll();
      });
    }).catch(function () {
      app.innerHTML = '<div class="loading"><div>Sorry — this story could not be loaded.</div><button class="btn" onclick="location.hash=\'#/\'">Back to library</button></div>';
    });
  }

  /* ---------- overlays ---------- */

  function initOverlays() {
    overlay = el('div');
    overlay.innerHTML =
      '<div class="scrim" id="scrim"></div>' +
      '<section class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetWord">' +
        '<div class="sheet-grip"></div>' +
        '<header class="sheet-head">' +
          '<div class="sheet-wordwrap">' +
            '<div class="sheet-word"><span id="sheetWord"></span><span class="sheet-pos" id="sheetPos"></span></div>' +
            '<div class="sheet-ipa" id="sheetIpa" hidden></div>' +
            '<div class="sheet-form" id="sheetForm"></div>' +
          '</div>' +
          '<div class="sheet-tools">' +
            '<button class="icon-btn" id="speakBtn" aria-label="Hear the word" title="Pronounce">' + ICON.speaker + '</button>' +
            '<button class="save-btn" id="saveBtn" aria-pressed="false">' + ICON.star + '<span id="saveLabel">Save</span></button>' +
            '<button class="icon-btn" id="sheetClose" aria-label="Close">' + ICON.close + '</button>' +
          '</div>' +
        '</header>' +
        '<div class="sheet-body">' +
          '<div class="zh" id="sheetZh"></div>' +
          '<div class="block ctx-block" id="sheetCtxWrap" hidden><div class="label">In this story <span class="zh-label">原文语境</span></div><p class="ctx" id="sheetCtx"></p></div>' +
          '<div class="block"><div class="label">Simple English <span class="zh-label">简单英文</span></div><p id="sheetEn"></p></div>' +
          '<div class="block"><div class="label">Example <span class="zh-label">例句</span></div><p class="ex" id="sheetEx"></p></div>' +
          '<div class="block note" id="sheetNoteWrap"><div class="label">Usage note <span class="zh-label">用法提示</span></div><p id="sheetNote"></p></div>' +
        '</div>' +
      '</section>' +
      '<section class="modal" id="modal" aria-hidden="true">' +
        '<div class="modal-card" id="modalCard" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
          '<header class="modal-head" id="modalHead"></header>' +
          '<div id="modalExtra"></div>' +
          '<div class="modal-body" id="modalBody"></div>' +
        '</div>' +
      '</section>';
    document.body.appendChild(overlay);

    scrim = $('#scrim');
    sheet = $('#sheet');
    sheetWord = $('#sheetWord');
    sheetPos = $('#sheetPos');
    sheetIpa = $('#sheetIpa');
    sheetForm = $('#sheetForm');
    sheetZh = $('#sheetZh');
    sheetEn = $('#sheetEn');
    sheetEx = $('#sheetEx');
    sheetCtxWrap = $('#sheetCtxWrap');
    sheetCtx = $('#sheetCtx');
    sheetNoteWrap = $('#sheetNoteWrap');
    sheetNote = $('#sheetNote');
    saveBtn = $('#saveBtn');
    speakBtn = $('#speakBtn');
    modal = $('#modal');
    modalCard = $('#modalCard');
    modalHead = $('#modalHead');
    modalBody = $('#modalBody');

    if (!('speechSynthesis' in window)) speakBtn.hidden = true;

    scrim.addEventListener('click', closeSheet);
    $('#sheetClose').addEventListener('click', closeSheet);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
    saveBtn.addEventListener('click', function () {
      if (!state.currentKey) return;
      toggleSaved(state.currentKey);
      paintSaveButton();
      if (state.modalOpen && state.vocabTab === 'saved') paintVocab();
      if (state.modalOpen) paintVocabStars();
    });
    speakBtn.addEventListener('click', speakCurrent);
    sheet.addEventListener('click', function (e) { e.stopPropagation(); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (sheet.classList.contains('show')) closeSheet();
        else if (state.modalOpen) closeModal();
      }
    });
  }

  function lockScroll(lock) {
    var on = lock || sheet.classList.contains('show') || state.modalOpen;
    document.documentElement.classList.toggle('lock', on);
    document.body.classList.toggle('no-scroll', on);
  }

  function speakCurrent() {
    if (!('speechSynthesis' in window) || !state.currentKey || !state.story) return;
    try {
      window.speechSynthesis.cancel();
      var entry = state.story.glossary[state.currentKey];
      var u = new SpeechSynthesisUtterance(entry.display || state.currentKey);
      u.lang = 'en-GB';
      u.rate = 0.88;
      window.speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }

  function openWord(key, form, span) {
    if (!state.story || !state.story.glossary) return;
    var entry = state.story.glossary[key];
    if (!entry) return;
    if (state.activeSpan && state.activeSpan !== span) state.activeSpan.classList.remove('active');
    state.activeSpan = span || null;
    if (span) span.classList.add('active');
    state.currentKey = key;
    state.currentForm = form || entry.display || key;

    var display = entry.display || key;
    sheetWord.textContent = display;
    sheetPos.textContent = entry.pos || '';
    if (entry.ipa) { sheetIpa.textContent = entry.ipa; sheetIpa.hidden = false; }
    else { sheetIpa.textContent = ''; sheetIpa.hidden = true; }
    sheetZh.textContent = entry.zh || '';
    sheetEn.textContent = entry.en || '';
    sheetEx.textContent = entry.ex || '';
    var ctxHtml = '';
    var para = span ? (span.closest ? span.closest('[data-b]') : span.parentElement) : null;
    if (para && para.dataset.b != null && span.dataset.o != null && span.dataset.l != null) {
      var block = state.story.paragraphs[Number(para.dataset.b)];
      var o = Number(span.dataset.o);
      var l = Number(span.dataset.l);
      if (typeof block === 'string' && l > 0) ctxHtml = buildContext(block, o, l);
    }
    if (ctxHtml) { sheetCtx.innerHTML = ctxHtml; sheetCtxWrap.hidden = false; }
    else { sheetCtx.innerHTML = ''; sheetCtxWrap.hidden = true; }
    var showForm = form && norm(form) !== norm(display);
    sheetForm.textContent = showForm ? 'in the text: “' + form + '”' : '';
    if (entry.note) { sheetNote.textContent = entry.note; sheetNoteWrap.hidden = false; }
    else { sheetNoteWrap.hidden = true; }
    paintSaveButton();
    if (state.modalOpen) closeModal(true);

    sheet.classList.add('show');
    scrim.classList.add('show');
    lockScroll(true);

    /* Keep the tapped word visible above the sheet */
    if (span) {
      requestAnimationFrame(function () {
        var r = span.getBoundingClientRect();
        var sheetH = sheet.offsetHeight || Math.min(window.innerHeight * 0.78, 500);
        var safeBottom = window.innerHeight - sheetH - 16;
        if (r.bottom > safeBottom) {
          window.scrollBy({ top: r.bottom - safeBottom + 14, behavior: 'smooth' });
        } else if (r.top < 72) {
          window.scrollBy({ top: r.top - 96, behavior: 'smooth' });
        }
      });
    }
  }

  function paintSaveButton() {
    var on = state.currentKey ? isSaved(state.currentKey) : false;
    saveBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    saveBtn.innerHTML = (on ? ICON.starFill : ICON.star) + '<span id="saveLabel">' + (on ? 'Saved' : 'Save') + '</span>';
  }

  function closeSheet() {
    if (!sheet) return;
    sheet.classList.remove('show');
    scrim.classList.remove('show');
    if (state.activeSpan) { state.activeSpan.classList.remove('active'); state.activeSpan = null; }
    state.currentKey = null;
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    lockScroll(false);
  }

  function openModal(opts) {
    state.modalOpen = true;
    modalCard.classList.toggle('narrow', !!opts.narrow);
    modalHead.innerHTML =
      '<div><h3 id="modalTitle">' + esc(opts.title) + '</h3>' + (opts.sub ? '<div class="sub">' + esc(opts.sub) + '</div>' : '') + '</div>' +
      '<button class="icon-btn" id="modalClose" aria-label="Close">' + ICON.close + '</button>';
    $('#modalClose').addEventListener('click', function () { closeModal(); });
    var extra = $('#modalExtra');
    if (extra) extra.innerHTML = opts.extra || '';
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
    closeSheet();
    lockScroll(true);
  }

  function closeModal(keepLock) {
    if (!modal) return;
    state.modalOpen = false;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    if (!keepLock) lockScroll(false);
  }

  /* ---------- settings modal ---------- */

  function openSettings() {
    openModal({ title: 'Reading settings', sub: '阅读设置 · saved on this device', narrow: true });
    paintSettings();
  }

  function paintSettings() {
    if (!state.modalOpen) return;
    var s = state.settings;
    var html = '';

    html += '<div class="set-group">' +
      '<div class="set-title"><span>Text size <span style="font-family:var(--font-zh);font-weight:500;color:var(--ink-3)">字号</span></span><span class="val">' + s.fontSize + ' px</span></div>' +
      '<div class="font-step">' +
        '<button id="fontDown" aria-label="Smaller text"' + (s.fontSize <= 16 ? ' disabled' : '') + '>A−</button>' +
        '<span class="readout">' + s.fontSize + ' px</span>' +
        '<button id="fontUp" aria-label="Larger text"' + (s.fontSize >= 24 ? ' disabled' : '') + '>A+</button>' +
      '</div>' +
    '</div>';

    html += '<div class="set-group">' +
      '<div class="set-title"><span>Line spacing <span style="font-family:var(--font-zh);font-weight:500;color:var(--ink-3)">行距</span></span></div>' +
      '<div class="seg">' +
        LEADINGS.map(function (l) {
          return '<button data-leading="' + l.v + '" aria-pressed="' + (Math.abs(l.v - s.leading) < 0.03) + '">' + l.label + '</button>';
        }).join('') +
      '</div>' +
    '</div>';

    html += '<div class="set-group">' +
      '<div class="set-title"><span>Theme <span style="font-family:var(--font-zh);font-weight:500;color:var(--ink-3)">主题</span></span></div>' +
      '<div class="seg">' +
        THEMES.map(function (t) {
          return '<button data-theme="' + t.v + '" aria-pressed="' + (t.v === s.theme) + '"><span class="swatch" style="background:' + t.swatch + '"></span>' + t.label + '</button>';
        }).join('') +
      '</div>' +
    '</div>';

    html += '<div class="set-group">' +
      '<div class="switch-row">' +
        '<div class="txt">Highlight difficult words<small>Marked words can be tapped for meaning<span style="font-family:var(--font-zh);white-space:nowrap"> · 点按查词</span></small></div>' +
        '<button class="switch" id="hlToggle" role="switch" aria-checked="' + (s.highlight ? 'true' : 'false') + '" aria-label="Highlight difficult words"></button>' +
      '</div>' +
    '</div>';

    modalBody.innerHTML = html;

    $('#fontDown').addEventListener('click', function () { updateSettings({ fontSize: Math.max(16, s.fontSize - 1) }); paintSettings(); });
    $('#fontUp').addEventListener('click', function () { updateSettings({ fontSize: Math.min(24, s.fontSize + 1) }); paintSettings(); });
    modalBody.querySelectorAll('[data-leading]').forEach(function (b) {
      b.addEventListener('click', function () { updateSettings({ leading: Number(b.dataset.leading) }); paintSettings(); });
    });
    modalBody.querySelectorAll('[data-theme]').forEach(function (b) {
      b.addEventListener('click', function () { updateSettings({ theme: b.dataset.theme }); paintSettings(); });
    });
    $('#hlToggle').addEventListener('click', function () { updateSettings({ highlight: !state.settings.highlight }); paintSettings(); });
  }

  /* ---------- vocabulary modal ---------- */

  function openVocab(tab) {
    state.vocabTab = tab || 'all';
    state.vocabQuery = '';
    var story = state.story;
    if (!story) return;
    openModal({
      title: 'Vocabulary',
      sub: story.title + ' · 生词表',
      extra: '<div class="vocab-tabs" id="vocabTabs"></div>'
    });
    paintVocab();
  }

  function paintVocab() {
    if (!state.modalOpen || !state.story) return;
    var story = state.story;
    var glossary = story.glossary || {};
    var keys = Object.keys(glossary);
    var tabs = $('#vocabTabs');
    if (tabs) {
      tabs.innerHTML =
        '<button data-tab="all" aria-pressed="' + (state.vocabTab === 'all') + '">All words · ' + keys.length + '</button>' +
        '<button data-tab="saved" aria-pressed="' + (state.vocabTab === 'saved') + '">Saved · ' + state.saved.size + '</button>';
      tabs.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { state.vocabTab = b.dataset.tab; state.vocabQuery = ''; paintVocab(); });
      });
    }

    var q = norm(state.vocabQuery).trim();
    var list = keys.filter(function (k) {
      if (state.vocabTab === 'saved' && !isSaved(k)) return false;
      if (!q) return true;
      var e = glossary[k];
      return norm((e.display || k) + ' ' + e.zh + ' ' + e.en + ' ' + (e.ex || '')).indexOf(q) >= 0;
    }).sort(function (a, b) {
      return norm(glossary[a].display || a).localeCompare(norm(glossary[b].display || b));
    });

    var html = '<label class="search vocab-search">' + ICON.search +
      '<input id="vocabSearch" type="search" placeholder="Search words, Chinese or meanings" value="' + esc(state.vocabQuery) + '" autocomplete="off" aria-label="Search vocabulary"></label>';

    if (!list.length) {
      html += state.vocabTab === 'saved'
        ? '<div class="vocab-empty"><div class="zh">还没有收藏的单词</div>Tap any underlined word while reading and press <b>Save</b> to keep it here.</div>'
        : '<div class="vocab-empty">No word matches “' + esc(state.vocabQuery) + '”.</div>';
    } else {
      html += '<div class="vocab-list">' + list.map(function (k) {
        var e = glossary[k];
        var on = isSaved(k);
        return '<div class="vocab-item" data-k="' + esc(k) + '">' +
          '<div class="hw">' + esc(e.display || k) + (e.pos ? '<span class="pos">' + esc(e.pos) + '</span>' : '') + '</div>' +
          '<button class="star' + (on ? ' on' : '') + '" data-star="' + esc(k) + '" aria-label="' + (on ? 'Remove from saved' : 'Save word') + '" aria-pressed="' + on + '">' + (on ? ICON.starFill : ICON.star) + '</button>' +
          '<div class="zh">' + esc(e.zh || '') + '</div>' +
          '<div class="en">' + esc(e.en || '') + '</div>' +
          (e.ex ? '<div class="ex">“' + esc(e.ex) + '”</div>' : '') +
        '</div>';
      }).join('') + '</div>';
    }

    modalBody.innerHTML = html;

    var input = $('#vocabSearch');
    if (input) {
      input.addEventListener('input', function () {
        var pos = input.selectionStart;
        state.vocabQuery = input.value;
        paintVocab();
        var again = $('#vocabSearch');
        if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (e) {} }
      });
    }
    modalBody.querySelectorAll('[data-star]').forEach(function (b) {
      b.addEventListener('click', function () {
        toggleSaved(b.dataset.star);
        paintVocab();
      });
    });
    modalBody.querySelectorAll('.vocab-item').forEach(function (item) {
      item.addEventListener('click', function (e) {
        if (e.target.closest('[data-star]')) return;
        var k = item.dataset.k;
        if (state.story && state.story.glossary[k]) {
          closeModal(true);
          openWord(k, null, null);
        }
      });
    });
  }

  function paintVocabStars() { /* re-render list star states cheaply */ }

  /* ---------- boot ---------- */

  function boot() {
    app = document.getElementById('app');
    initOverlays();
    applySettings();
    window.addEventListener('hashchange', router);
    router();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
