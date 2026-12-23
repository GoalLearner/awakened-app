/* W1588 — the app in the hunter's language (owner 2026-12-23: "allow users to select their language while simultaneously
   interacting with other users in the same exact server/world/app").
   The app writes English, as it always has; this layer puts the finished text on screen into the chosen language just before
   it is painted. In English it does nothing at all. The server, the saves and the ids never see a translation, so every hunter
   shares one world. What a player typed (names, messages) stays as they wrote it: see OWN.
   lang/es.js holds the phrases: { "Floor {0}": "Piso {0}" }. A {0} is a moving part; it is looked up in turn. */
(function () {
  'use strict';
  var KEY = 'hb_lang', LANGS = { en: 'English', es: 'Español' };
  function pick() {
    var v = null; try { v = localStorage.getItem(KEY); } catch (_) {}
    return v && LANGS[v] ? v : phone();
  }
  // the phone's own language; one the app does not speak yet opens in English (owner 2026-12-23: "like japanese then the default will be english")
  function phone() {
    var c = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase().split('-')[0];
    return LANGS[c] ? c : 'en';
  }
  var lang = pick();
  var L = window.AWLang = {
    lang: lang, langs: LANGS, t: function (s) { return s; }, misses: null,
    // picking the phone's own language goes back to following the phone
    set: function (v) { if (!LANGS[v] || v === lang) return; try { if (v === phone()) localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (_) {} location.reload(); },
    // W1589 — one button with the language on it; a tap lists every language in its own words. A new language is a line in LANGS.
    button: function (host, before) {
      if (!host || host.firstChild) return;
      host.classList.add('aw-lang'); host.setAttribute('data-own', '');
      var CH = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>', items = '';
      Object.keys(LANGS).forEach(function (k) { items += '<button type="button" role="menuitemradio" aria-checked="' + (k === lang) + '" data-lang="' + k + '" lang="' + k + '">' + LANGS[k] + '</button>'; });
      host.innerHTML = '<button type="button" class="aw-lang-btn" aria-haspopup="true" aria-expanded="false" aria-label="' + (lang === 'es' ? 'Idioma' : 'Language') + ': ' + LANGS[lang] + '">' + LANGS[lang] + CH + '</button><div class="aw-lang-menu" role="menu" hidden>' + items + '</div>';
      var b = host.firstChild, m = host.lastChild;
      function show(on) { m.hidden = !on; b.setAttribute('aria-expanded', String(on)); }
      b.addEventListener('click', function () { show(m.hidden); });
      m.addEventListener('click', function (e) { var k = e.target.closest('[data-lang]'); if (!k) return; show(false); if (k.dataset.lang !== lang && before) { try { before(); } catch (_) {} } L.set(k.dataset.lang); });
      document.addEventListener('pointerdown', function (e) { if (!m.hidden && !host.contains(e.target)) show(false); }, true);
      host.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !m.hidden) { show(false); b.focus(); } });
    }
  };
  try { document.documentElement.lang = lang; } catch (_) {}
  L.own = function (n) { return n; }; L.notif = function (o) { return o; };
  if (lang === 'en') return;
  // the phrases come in before the page does, so nothing is seen in English first
  try { document.write('<script src="lang/' + lang + '.js?' + (String(document.currentScript.src).split('?')[1] || '') + '"><\/script>'); } catch (_) {}

  var exact = null, lower = null, byWord = null, cache = new Map(), outs = new Set();
  var MON = { Jan: 'ene', Feb: 'feb', Mar: 'mar', Apr: 'abr', May: 'may', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'sep', Sept: 'sep', Oct: 'oct', Nov: 'nov', Dec: 'dic' };
  var WORD = /[A-Za-z\u00c0-\u024f']{2,}/g;
  function build() {
    var src = window.AW_PHRASES || {};
    exact = new Map(); lower = new Map(); byWord = new Map();
    Object.keys(src).forEach(function (raw) {
      var v = src[raw], k = raw.replace(/\u2019/g, "'");
      if (!/\{\d\}/.test(k)) { exact.set(k, v); var lk = k.toLowerCase(); if (!lower.has(lk)) lower.set(lk, v); return; }
      var words = k.replace(/\{\d+\}/g, ' ').match(WORD) || []; if (!words.length) return;
      var w = words.reduce(function (a, b) { return b.length > a.length ? b : a; }).toLowerCase();
      var order = [], re = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d+)\}/g, function (_, n) { order.push(+n); return '(.*?)'; });
      var bare = k.replace(/\{\d+\}/g, ''), p = { loud: shout(bare), re: new RegExp('^' + re + '$', 'i'), order: order, v: v, lit: k.replace(/\{\d+\}/g, '').length };
      if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(p);
    });
    byWord.forEach(function (a) { a.sort(function (x, y) { return y.lit - x.lit; }); });
  }
  function shout(s) { return /[A-Z]{2}/.test(s) && s === s.toUpperCase(); }
  function like(from, to) {
    if (shout(from)) return to.toUpperCase();
    if (!shout(to) || to.length < 5) return to;   // "CURSE" is a label; "the curse" is not
    var l = to.toLowerCase(); return /^[A-Z]/.test(from) ? l.charAt(0).toUpperCase() + l.slice(1) : l;
  }
  var DAY = { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mié', Thu: 'jue', Fri: 'vie', Sat: 'sáb' };
  var names = new Set();   // hunters' names, as the app shows them (_dn)
  // a very short phrase ("The {0}") only when the rest of it is known too: never "El Frozen Gate"
  function knows(r) { for (var i = 1; i < r.length; i++) if (/[A-Za-z]{2}/.test(r[i]) && !names.has(r[i]) && !exact.has(r[i]) && !lower.has(r[i].toLowerCase())) return false; return true; }
  // whole or not at all: a phrase never swallows a run of English it cannot say
  function prose(r) { for (var i = 1; i < r.length; i++) if ((r[i].match(/[A-Za-z']+/g) || []).length > 3 && !names.has(r[i]) && tr(r[i], 2) === r[i]) return true; return false; }
  var HALF = /\b(the|and|is|are|you|your|with|from|sold|joined|have)\b/i;
  function look(s, depth) {
    if (names.has(s) && (depth > 0 || !exact.has(s))) return s;
    var v = exact.get(s); if (v !== undefined) return v;
    v = lower.get(s.toLowerCase()); if (v !== undefined) return like(s, v);
    if (!/[A-Za-z]{2}/.test(s)) return s;
    var m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:, (\d{4}))?$/i.exec(s);
    if (m) { var mo = MON[m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()]; return like(s, m[2] + ' ' + mo + (m[3] ? ' ' + m[3] : '')); }
    m = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/i.exec(s);
    if (m) return like(s, m[1] + ' ' + MON[m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase()]);
    m = /^([A-Za-z]{3,9} \d{1,2})( ?[–-] ?)(?:([A-Za-z]{3,9} \d{1,2})|(\d{1,2}))$/.exec(s);   // "Dec 20 – 26", "Sep 28 – Oct 4"
    if (m && depth < 3) {
      var d1 = tr(m[1], depth + 1);
      if (d1 !== m[1]) return m[3] ? d1 + m[2] + tr(m[3], depth + 1) : m[1].split(' ')[1] + m[2] + m[4] + ' ' + d1.split(' ')[1];
    }
    m = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*,? (.+)$/i.exec(s);
    if (m && depth < 3) { var dd = tr(m[2], depth + 1); if (dd !== m[2]) return like(s, DAY[m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()] + ' ' + dd); }
    var words = s.match(WORD) || [], best = null, bm = null, seen = {};
    for (var i = 0; i < words.length; i++) {
      var w = words[i].toLowerCase(); if (seen[w] === 1) continue; seen[w] = 1;
      var a = byWord.get(w); if (!a) continue;
      for (var j = 0; j < a.length; j++) {
        if (best && a[j].lit <= best.lit) break;
        if (a[j].loud && !shout(s) && !/^[A-Z][A-Z :·]{6,}/.test(s)) continue;   // a label in capitals is not a sentence
        var r = a[j].re.exec(s); if (r && (a[j].lit > 4 ? !prose(r) : knows(r))) { best = a[j]; bm = r; break; }
      }
    }
    if (best) {
      var parts = {}; best.order.forEach(function (n, k) { parts[n] = bm[k + 1]; });
      var made = like(s, best.v.replace(/\{(\d+)\}/g, function (_, n) { var q = parts[n]; return q === undefined ? '' : (depth < 3 ? tr(q, depth + 1) : q); }));
      made = made.replace(/\b(de|a) El (?=\S)/g, function (_, w) { return w === 'a' ? 'al ' : 'del '; }).replace(/\b(DE|A) EL (?=\S)/g, function (_, w) { return w === 'A' ? 'AL ' : 'DEL '; });
      if (shout(s) || !HALF.test(made)) return made;
    }
    // a line of parts: "C-RANK SHADOW · +1.25%"
    var sep = [' · ', ' — ', ', '];
    for (var q = 0; q < sep.length && depth < 3; q++) if (s.indexOf(sep[q]) > 0) {
      var hit = false, all = true, o = s.split(sep[q]).map(function (x) { var y = tr(x, depth + 1); if (y !== x) hit = true; else if (/[A-Za-z]{2}/.test(x) && !names.has(x) && !exact.has(x)) all = false; return y; }).join(sep[q]);
      if (hit && (all || q === 0)) return o;
    }
    var qt = /^([“"‘(])([\s\S]+)([”"’)])$/.exec(s);
    if (qt && depth < 3) { var qq = tr(qt[2], depth + 1); if (qq !== qt[2]) return qt[1] + qq + qt[3]; }
    var tail = /^([^A-Za-z]*)([A-Za-z][\s\S]*?)([^A-Za-z)%]*)$/.exec(s);   // "★ LEADER", "Close ›"
    if (tail && (tail[1] || tail[3]) && depth < 3) { var z = tr(tail[2], depth + 1); if (z !== tail[2]) return tail[1] + z + tail[3]; }
    if (L.misses && depth === 0) L.misses.add(s);
    return s;
  }
  function tr(s, depth) {
    if (!s || typeof s !== 'string' || !/[A-Za-z]{2}/.test(s)) return s;
    if (!exact) { if (!window.AW_PHRASES) return s; build(); }
    var c = cache.get(s); if (c !== undefined) return c;
    if (outs.has(s) && !exact.has(s)) return s;   // our own Spanish, read back
    var core = s.replace(/\s+/g, ' ').trim(), out = core ? look(core.replace(/[\u2019]/g, "'"), depth || 0) : s;
    if (out === core.replace(/[\u2019]/g, "'")) out = s; else out = /^\s*/.exec(s)[0] + out + /\s*$/.exec(s)[0];
    if (cache.size > 4000) { cache.clear(); outs.clear(); }
    if (out !== s) outs.add(out);
    cache.set(s, out); return out;
  }
  L.t = function (s) { return typeof s === 'string' ? s.split('\n').map(function (x) { return tr(x, 0); }).join('\n') : s; };
  L.own = function (n) { if (n && typeof n === 'string' && !names.has(n)) { names.add(n); cache.delete(n); } return n; };
  // a notification is shown by the phone; a to-do is the player's own words
  L.notif = function (o) {
    try { (o.notifications || []).forEach(function (n) { if (n.extra && n.extra.kind === 'todo') return; if (n.title) n.title = L.t(n.title); if (n.body) n.body = L.t(n.body); }); } catch (_) {}
    return o;
  };

  // what a player wrote stays theirs
  var OWNSEL = 'script,style,textarea,[contenteditable],[data-own],.board-tl,.board-ts,.board-op-title,.board-ptext,.todo-text,.todo-note';
  // the name itself, but not a title or a badge inside it
  var NAMESEL = '.lb-rank-name,.lb-rank-leader-name,.guild-roster-alias,.pf-name,.fa-chip--who,.awk-herald-name,.pvp-rz-alias,.social-row-alias,.wr-pod-alias,.pc-alias,.coopsm-name,.chd-name,.coop-friend-name,.csb-who,.cph-nm,.chh-bk-name,.board-who,.board-name,.wgm-nm,.sw-alias';
  var done = new WeakMap(), ATTR = ['aria-label', 'placeholder', 'title', 'alt'];
  function text(n) {
    var v = n.nodeValue; if (!v || done.get(n) === v || !/[A-Za-z]{2}/.test(v)) return;
    var p = n.parentElement; if (p && (p.closest(OWNSEL) || (p.matches(NAMESEL) && v.trim() !== 'You'))) return;
    if (p && lang === 'es' && v.trim() === 'BOARD' && p.matches('.cm-sn')) v = 'Community Board'.toUpperCase();   // the Community's board, not a leaderboard
    var o = tr(v, 0); done.set(n, o); if (o !== v) n.nodeValue = o;
  }
  function attrs(e) {
    for (var i = 0; i < ATTR.length; i++) { var v = e.getAttribute(ATTR[i]); if (v) { var o = tr(v, 0); if (o !== v) e.setAttribute(ATTR[i], o); } }
  }
  function tree(n) {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1 || n.localName === 'script' || n.localName === 'style') return;
    attrs(n);
    var w = document.createTreeWalker(n, 5), c;
    while ((c = w.nextNode())) { if (c.nodeType === 3) text(c); else attrs(c); }
  }
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes') attrs(m.target);
      else for (var j = 0; j < m.addedNodes.length; j++) if (m.addedNodes[j].isConnected) tree(m.addedNodes[j]);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  // the share pictures are painted, and the phone's own boxes are not in the page
  try {
    var C = CanvasRenderingContext2D.prototype;
    ['fillText', 'strokeText', 'measureText'].forEach(function (k) { var f = C[k]; C[k] = function (s) { arguments[0] = tr(String(s), 0); return f.apply(this, arguments); }; });
    ['alert', 'confirm', 'prompt'].forEach(function (k) { var f = window[k]; window[k] = function (s) { arguments[0] = tr(String(s), 0); return f.apply(window, arguments); }; });
    var sh = navigator.share;
    if (sh) navigator.share = function (d) { if (d && !d.own) { d = Object.assign({}, d); if (d.title) d.title = L.t(d.title); if (d.text) d.text = L.t(d.text); } return sh.call(navigator, d); };
  } catch (_) {}
})();
