/* W1588 — the app in the hunter's language (owner 2026-12-23: "allow users to select their language while simultaneously
   interacting with other users in the same exact server/world/app").
   The app writes English, as it always has; this layer puts the finished text on screen into the chosen language just before
   it is painted. In English it does nothing at all. The server, the saves and the ids never see a translation, so every hunter
   shares one world. What a player typed (names, messages) stays as they wrote it: see OWN.
   lang/xx.js holds a language's phrases: { "Floor {0}": "Piso {0}" }. A {0} is a moving part; it is looked up in turn. */
(function () {
  'use strict';
  var KEY = 'hb_lang', LANGS = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', ja: '日本語', ko: '한국어', pt: 'Português', tl: 'Filipino', it: 'Italiano' };
  function pick() {
    var v = null; try { v = localStorage.getItem(KEY); } catch (_) {}
    return v && LANGS[v] ? v : phone();
  }
  // the phone's own language; one the app does not speak yet opens in English (owner 2026-12-23: "like japanese then the default will be english")
  function phone() {
    var c = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase().split('-')[0];
    if (c === 'fil') c = 'tl';   // iPhones say "fil" for Filipino
    return LANGS[c] ? c : 'en';
  }
  // what each language does its own way: dates, the week's letters, and any last touch to a finished line. mo is 0-11, dow 0 = Sunday.
  var RULES = {
    es: {
      word: 'Idioma', week: 'DLMMJVS', comma: ', ',
      mon: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], dow: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
      date: function (mo, d, y) { return d + ' ' + this.mon[mo] + (y ? ' ' + y : ''); },
      span: function (mo, a, b, dash) { return a + dash + b + ' ' + this.mon[mo]; },
      day: function (w, rest) { return this.dow[w] + ' ' + rest; },
      fix: function (t) { return t.replace(/\b(de|a) El (?=\S)/g, function (_, w) { return w === 'a' ? 'al ' : 'del '; }).replace(/\b(DE|A) EL (?=\S)/g, function (_, w) { return w === 'A' ? 'AL ' : 'DEL '; }); }
    },
    fr: {
      num: function (t) { return t.replace(/(\d),(?=\d{3}(?!\d))/g, '$1\u00a0').replace(/(^|[^\d.])(\d+)\.(\d+)(?![\d.])/g, '$1$2,$3'); },   // 2,000 is 2 000 and 1.25 is 1,25; a version (4.0.11) stays
      word: 'Langue', week: 'DLMMJVS', comma: ', ', quote: ['«\u00a0', '\u00a0»'],
      mon: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], dow: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
      date: function (mo, d, y) { return (+d === 1 ? '1er' : +d) + ' ' + this.mon[mo] + (y ? ' ' + y : ''); },
      span: function (mo, a, b, dash) { return (+a === 1 ? '1er' : a) + dash + b + ' ' + this.mon[mo]; },
      dur: function (d, h, m, s) { return [d && d + '\u00a0j', h && h + '\u00a0h', m && +m + '\u00a0min', s && +s + '\u00a0s'].filter(Boolean).join(' '); },
      time: function (h, m, pm) { return (h % 12 + (pm ? 12 : 0)) + '\u00a0h' + (m === '00' ? '' : '\u00a0' + m); },
      day: function (w, rest) { return this.dow[w] + ' ' + rest; },
      // "de Le Loup" is "du Loup", "de Érèbe" is "d’Érèbe", a name's "Le" is small inside a sentence, 2,000 is 2 000
      fix: function (t) {
        return t.replace(/(^|[\s(«])([Dd]e|[ÀàA]) (Les?) (?=[A-ZÀ-Þ])/g, function (_, p, w, a) { var d = /^d/i.test(w), up = /^[DÀA]/.test(w); var o = d ? (a === 'Le' ? 'du' : 'des') : (a === 'Le' ? 'au' : 'aux'); return p + (up ? o.charAt(0).toUpperCase() + o.slice(1) : o) + ' '; })
          .replace(/(^|[\s(«])(DE|À) (LES?) (?=[A-ZÀ-Þ])/g, function (_, p, w, a) { return p + (w === 'DE' ? (a === 'LE' ? 'DU' : 'DES') : (a === 'LE' ? 'AU' : 'AUX')) + ' '; })
          .replace(/(^|[\s(«])(de|que) (?=[AEIOUÀÂÉÈÊÎÔÛaeiouàâéèêîôû])(?!(?:onze|oui)\b)/g, function (_, p, w) { return p + (w === 'de' ? 'd’' : 'qu’'); })
          .replace(/(^|[\s(«])(DE|QUE) (?=[AEIOUÀÂÉÈÊÎÔÛ])/g, function (_, p, w) { return p + (w === 'DE' ? 'D’' : 'QU’'); })
          .replace(/([a-zà-ÿ,] )(Le|La|Les|L’)(?=[ A-ZÀ-Þ])/g, function (_, p, a) { return p + a.toLowerCase(); });
      }
    },
    de: {
      // 2,000 is 2.000 and 1.25 is 1,25; three digits after a dot are thousands already, and a version (4.0.11) stays. Safe to run twice.
      num: function (t) { return t.replace(/(^|[^\d.,])(\d{1,3}(?:,\d{3})+)(\.\d+)?(?![\d,]*\d)/g, function (_, p, n, d) { return p + n.replace(/,/g, '.') + (d ? ',' + d.slice(1) : ''); }).replace(/(^|[^\d.,])(\d+)\.(\d{1,2})(?![\d.])/g, '$1$2,$3'); },
      nouns: true,
      word: 'Sprache', week: 'SMDMDFS', comma: ', ', quote: ['„', '“'],
      mon: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'], dow: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
      date: function (mo, d, y) { return +d + '.\u00a0' + this.mon[mo] + (y ? ' ' + y : ''); },
      span: function (mo, a, b, dash) { return +a + '.' + dash + +b + '.\u00a0' + this.mon[mo]; },
      dur: function (d, h, m, s) { return [d && d + '\u00a0T', h && h + '\u00a0h', m && +m + '\u00a0min', s && +s + '\u00a0s'].filter(Boolean).join(' '); },
      time: function (h, m, pm) { return (h % 12 + (pm ? 12 : 0)) + ':' + m; },
      day: function (w, rest) { return this.dow[w] + ', ' + rest; },
      // a name changes with its place: "Besiege @ADer Eiserne Wächter" is "Besiege den Eisernen Wächter" (@A marks it in the phrase file),
      // "von Der Eiserne Wächter" is "vom Eisernen Wächter", and a name's "Der" is small inside a sentence
      fix: function (t) {
        var L = 'A-Za-zÄÖÜäöüß', NAME = '([Dd]er|[Dd]ie|[Dd]as|DER|DIE|DAS) ((?:[A-ZÄÖÜ][' + L + '-]*)(?: [A-ZÄÖÜ][' + L + '-]*)*)';
        var WEAK = /^(?:Monarch|Titan|Tyrann|Architekt|Alchemist|Gigant|Akolyth|Vagabund)$|tyrann$/i;
        function bend(a, name, dat) {
          var g = a.toLowerCase(), up = a === a.toUpperCase();
          var art = dat ? (g === 'die' ? 'der' : 'dem') : g === 'der' ? 'den' : g;
          if (g === 'der' || dat) name = name.split(' ').map(function (w, i, all) {
            var e = /e$/i.test(w) && (i < all.length - 1 || g === 'der'), k = WEAK.test(w) && g === 'der';
            return w + (e ? (up ? 'N' : 'n') : k ? (up ? 'EN' : 'en') : '');
          }).join(' ');
          return [up ? art.toUpperCase() : art, name];
        }
        return t.replace(new RegExp('@A' + NAME, 'g'), function (_, a, n) { return bend(a, n).join(' '); })
          .replace(/@A(Erebus|EREBUS) der|@A/g, function (_, e) { return e ? e + ' den' : ''; })
          .replace(new RegExp('(^|[^' + L + '])(für|gegen|durch|um|auf|FÜR|GEGEN|DURCH|UM|AUF) ' + NAME, 'g'), function (_, p, w, a, n) { return p + w + ' ' + bend(a, n).join(' '); })
          .replace(new RegExp('(^|[^' + L + '])([Vv]on|[Mm]it|[Bb]ei|[Zz]u|VON|MIT|BEI|ZU) ' + NAME, 'g'), function (_, p, w, a, n) {
            var b = bend(a, n, true), s = w + ' ' + b[0], j = { 'von dem': 'vom', 'bei dem': 'beim', 'zu dem': 'zum', 'zu der': 'zur' }[s.toLowerCase()];
            if (j) s = w === w.toUpperCase() ? j.toUpperCase() : w.charAt(0) + j.slice(1);
            return p + s + ' ' + b[1];
          })
          .replace(new RegExp('([a-zäöüß,] )(Der|Die|Das) (?=[A-ZÄÖÜ])', 'g'), function (_, p, a) { return p + a.toLowerCase() + ' '; });
      }
    },
    ja: {
      word: '言語', and: 'と', pst: '（PST）', nocase: true, small: 10, quote: ['「', '」'], week: '日月火水木金土', comma: '、',
      date: function (mo, d, y) { return (y ? y + '年' : '') + (mo + 1) + '月' + d + '日'; },
      span: function (mo, a, b) { return (mo + 1) + '月' + a + '日〜' + b + '日'; },
      dur: function (d, h, m, s) { return (d ? d + '日' : '') + (h ? h + '時間' : '') + (m ? +m + '分' : '') + (s ? +s + '秒' : ''); },
      time: function (h, m, pm) { return (pm ? '午後' : '午前') + (h % 12) + ':' + m; },
      day: function (w, rest) { return rest + '(' + this.week.charAt(w) + ')'; },
      fix: function (t) { return t; }
    },
    ko: {
      word: '언어', pst: '(PST)', nocase: true, small: 10, quote: ['“', '”'], week: '일월화수목금토', comma: ', ',
      count: /^ (?:일|층|회|번|명|개|시간|분|초|걸음|랭크|소울|마리|주|승|단계|점|위|장|통|킬|배|년|월|\/)/,
      date: function (mo, d, y) { return (y ? y + '년 ' : '') + (mo + 1) + '월 ' + +d + '일'; },
      span: function (mo, a, b) { return (mo + 1) + '월 ' + +a + '일~' + +b + '일'; },
      dur: function (d, h, m, s) { return [d && d + '일', h && h + '시간', m && +m + '분', s && +s + '초'].filter(Boolean).join(' '); },
      time: function (h, m, pm) { return (pm ? '오후 ' : '오전 ') + (h % 12 || 12) + ':' + m; },
      day: function (w, rest) { return rest + '(' + this.week.charAt(w) + ')'; },
      // a particle changes with the sound before it: "을(를)" in the phrase file is 을 after a closed syllable (늑대를, 왕을), and a number is read aloud (3을, 2를)
      fix: function (t) {
        return t.replace(/([가-힣A-Za-z0-9%])([^가-힣A-Za-z0-9%]{0,3}?)(을\(를\)|이\(가\)|은\(는\)|[와과]\([와과]\)|\(으\)로)/g, function (_, c, mid, p) {
          var k = /[가-힣]/.test(c) ? (c.charCodeAt(0) - 0xAC00) % 28 : /[0-9]/.test(c) ? [21, 8, 0, 16, 0, 0, 1, 8, 8, 0][+c] : /[mn]/i.test(c) ? 16 : /l/i.test(c) ? 8 : 0;
          return c + mid + (p.charAt(0) === '을' ? (k ? '을' : '를') : p.charAt(0) === '이' ? (k ? '이' : '가') : p.charAt(0) === '은' ? (k ? '은' : '는') : p.charAt(0) === '(' ? (k && k !== 8 ? '으로' : '로') : k ? '과' : '와');
        });
      }
    },
    pt: {
      num: function (t) { return RULES.de.num(t); },   // 2.000 and 1,25, as in German
      word: 'Idioma', week: 'DSTQQSS', comma: ', ',
      mon: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], dow: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'],
      date: function (mo, d, y) { return (+d === 1 ? '1º' : +d) + ' ' + this.mon[mo] + (y ? ' ' + y : ''); },
      span: function (mo, a, b, dash) { return (+a === 1 ? '1º' : a) + dash + b + ' ' + this.mon[mo]; },
      dur: function (d, h, m, s) { return [d && d + 'd', h && h + 'h', m && +m + 'min', s && +s + 's'].filter(Boolean).join(' '); },
      time: function (h, m, pm) { return (h % 12 + (pm ? 12 : 0)) + ':' + m; },
      day: function (w, rest) { return this.dow[w] + ', ' + rest; },
      // "de O Lobo de Aço" is "do Lobo de Aço", "em A Ascensão" is "na Ascensão", and a name's "O" is small inside a sentence (but "Rank A" is a rank)
      fix: function (t) {
        var J = { de: 'd', em: 'n', a: '', por: 'pel' };
        function join(w, a) { w = w.toLowerCase(); a = a.toLowerCase(); return w === 'a' ? (a.charAt(0) === 'a' ? 'à' + a.slice(1) : 'a' + a) : J[w] + a; }
        return t.replace(/(^|[^A-Za-zÀ-ÿ])([Dd]e|[Ee]m|[Aa]|[Pp]or) (O|A|Os|As) (?=[A-ZÀ-Þ][a-zà-ÿ])/g, function (_, p, w, a) { var j = join(w, a); return p + (/^[A-Z]/.test(w) ? j.charAt(0).toUpperCase() + j.slice(1) : j) + ' '; })
          .replace(/(^|[^A-Za-zÀ-ÿ])(DE|EM|POR) (O|A|O[Ss]|A[Ss]) (?=[A-ZÀ-Þ][A-Za-zÀ-ÿ])/g, function (_, p, w, a) { return p + join(w, a).toUpperCase() + ' '; })
          .replace(/([A-Za-zÀ-ÿ]*[a-zà-ÿ],? )(O|A|Os|As)(?= [A-ZÀ-Þ][a-zà-ÿ])/g, function (_, p, a) { return p + (/rank $/i.test(p) ? a : a.toLowerCase()); });
      }
    },
    it: {
      num: function (t) { return RULES.de.num(t); },   // 2.000 and 1,25, as in German
      word: 'Lingua', week: 'DLMMGVS', comma: ', ',
      mon: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'], dow: ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'],
      date: function (mo, d, y) { return (+d === 1 ? '1º' : +d) + ' ' + this.mon[mo] + (y ? ' ' + y : ''); },
      span: function (mo, a, b, dash) { return (+a === 1 ? '1º' : a) + dash + b + ' ' + this.mon[mo]; },
      dur: function (d, h, m, s) { return [d && d + 'g', h && h + 'h', m && +m + 'min', s && +s + 's'].filter(Boolean).join(' '); },
      time: function (h, m, pm) { return (h % 12 + (pm ? 12 : 0)) + ':' + m; },
      day: function (w, rest) { return this.dow[w] + ' ' + rest; },
      // "di Il Lupo d’Acciaio" is "del Lupo d’Acciaio", "a L’Ascesa" is "all’Ascesa", and a name's "Il" is small inside a sentence
      fix: function (t) {
        var W = { di: 'de', a: 'a', da: 'da', 'in': 'ne', su: 'su' }, A = { il: 'l', lo: 'llo', la: 'lla', 'l’': 'll’', i: 'i', gli: 'gli', le: 'lle' };
        function join(w, a) { return W[w.toLowerCase()] + A[a.toLowerCase().trim()] + (/’$/.test(a) ? '' : ' '); }
        return t.replace(/(^|[^A-Za-zÀ-ÿ])([Dd]i|[Dd]a|[Ii]n|[Ss]u|[Aa]) (Il |Lo |La |L’|I |Gli |Le )(?=[A-ZÀ-Þ][a-zà-ÿ])/g, function (_, p, w, a) { var j = join(w, a); return p + (/^[A-Z]/.test(w) ? j.charAt(0).toUpperCase() + j.slice(1) : j); })
          .replace(/(^|[^A-Za-zÀ-ÿ])(DI|DA|IN|SU|A) (IL |LO |LA |L’|I |GLI |LE )(?=[A-ZÀ-Þ]{2})/g, function (_, p, w, a) { return p + join(w, a).toUpperCase(); })
          .replace(/(^|[^A-Za-zÀ-ÿ])(DI|DA|IN|SU|A) (Il |Lo |La |L’|I |Gli |Le )(?=[A-ZÀ-Þ][a-zà-ÿ])/g, function (_, p, w, a) { return p + join(w, a).toUpperCase(); })
          .replace(/([a-zà-ÿ],? )(Il |Lo |La |L’|I |Gli |Le )(?=[A-ZÀ-Þ][a-zà-ÿ])/g, function (_, p, a) { return p + a.toLowerCase(); })
          .replace(/(^|[^A-Za-zÀ-ÿ])e (?=E[a-zà-ÿ])/g, '$1ed ');
      }
    },
    tl: {
      kept: true,   // bosses, items and moves keep their English names: a name that is a phrase of its own is not a line left in English
      word: 'Wika', week: 'LLMMHBS', comma: ', ',
      mon: ['Ene', 'Peb', 'Mar', 'Abr', 'May', 'Hun', 'Hul', 'Ago', 'Set', 'Okt', 'Nob', 'Dis'], dow: ['Lin', 'Lun', 'Mar', 'Miy', 'Huw', 'Biy', 'Sab'],
      date: function (mo, d, y) { return this.mon[mo] + ' ' + +d + (y ? ', ' + y : ''); },
      span: function (mo, a, b, dash) { return this.mon[mo] + ' ' + +a + dash + +b; },
      day: function (w, rest) { return this.dow[w] + ', ' + rest; },
      // "ang The Steel Wolf" is "ang Steel Wolf". Kay, ni and si are for a person's name: "sa Steel Wolf", "sa bawat boss", but "kay Erebus"
      fix: function (t) {
        return t.replace(/(^|[^A-Za-z])(ang|ng|sa|mga) the (?=[A-Z0-9])/gi, '$1$2 ')
          .replace(/(^|[^A-Za-z])(kay|ni|si) (?:the (?=[A-Z0-9])|(?=(?:kahit|bawat|karamihan|isang|mga|lahat)(?![A-Za-z])))/gi, function (_, p, w) { var o = { kay: 'sa', ni: 'ng', si: 'ang' }[w.toLowerCase()]; return p + (w === w.toUpperCase() ? o.toUpperCase() : /^[A-Z]/.test(w) ? o.charAt(0).toUpperCase() + o.slice(1) : o) + ' '; });
      }
    }
  };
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
      host.innerHTML = '<button type="button" class="aw-lang-btn" aria-haspopup="true" aria-expanded="false" aria-label="' + ((RULES[lang] || {}).word || 'Language') + ': ' + LANGS[lang] + '">' + LANGS[lang] + CH + '</button><div class="aw-lang-menu" role="menu" hidden>' + items + '</div>';
      var b = host.firstChild, m = host.lastChild;
      function show(on) { m.hidden = !on; b.setAttribute('aria-expanded', String(on)); }
      b.addEventListener('click', function () { show(m.hidden); });
      m.addEventListener('click', function (e) { var k = e.target.closest('[data-lang]'); if (!k) return; show(false); var ms = 0; if (k.dataset.lang !== lang && before) { try { ms = Number(before()) || 0; } catch (_) {} } if (ms) setTimeout(function () { L.set(k.dataset.lang); }, ms); else L.set(k.dataset.lang); });
      document.addEventListener('pointerdown', function (e) { if (!m.hidden && !host.contains(e.target)) show(false); }, true);
      host.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !m.hidden) { show(false); b.focus(); } });
    }
  };
  try { document.documentElement.lang = lang; } catch (_) {}
  L.own = function (n) { return n; }; L.notif = function (o) { return o; };
  L.week = function (a) { return a; };
  if (lang === 'en') return;
  var R = RULES[lang];
  // the week's one-letter heads, Sunday or Monday first
  L.week = function (a) { return a.map(function (l, i) { return R.week.charAt(a[0] === 'S' ? i : (i + 1) % 7); }); };
  // the phrases come in before the page does, so nothing is seen in English first
  try { document.write('<script src="lang/' + lang + '.js?' + (String(document.currentScript.src).split('?')[1] || '') + '"><\/script>'); } catch (_) {}

  var exact = null, lower = null, byWord = null, cache = new Map(), outs = new Set();
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  function at(list, w) { return list.indexOf(w.slice(0, 3).toLowerCase()); }
  var WORD = /[A-Za-z\u00c0-\u024f']{2,}/g;
  function build() {
    var src = window.AW_PHRASES || {};
    exact = new Map(); lower = new Map(); byWord = new Map();
    Object.keys(src).forEach(function (raw) {
      var v = src[raw], k = raw.replace(/\u2019/g, "'");
      if (!/\{\d\}/.test(k)) { exact.set(k, v); var lk = k.toLowerCase(); if (!lower.has(lk)) lower.set(lk, v); return; }
      var words = k.replace(/\{\d+\}/g, ' ').match(WORD) || []; if (!words.length) return;
      var w = words.reduce(function (a, b) { return b.length > a.length ? b : a; }).toLowerCase();
      var order = [], re = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d+)\}(?=(\{)?)/g, function (_, n, next, i, all) { order.push(+n); return next ? '(' + (/[a-z]/i.test(all.charAt(i - 1)) ? 'e?s(?![a-z])|' : '') + '\\d[\\d,.]*|.*?(?=,? [·—(]|$)|.*?)' : '(.*?)'; });   // two parts side by side: the first is the plural s, the number, or the name up to a mark
      var bare = k.replace(/\{\d+\}/g, ''), p = { loud: shout(bare), as: R.kept && new RegExp('^' + re + '$'), re: new RegExp('^' + re + '$', 'i'), order: order, v: v, lit: k.replace(/\{\d+\}/g, '').length, drop: order.map(function (n, i) { return v.indexOf('{' + n + '}') < 0 ? i + 1 : 0; }).filter(Boolean) };
      if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(p);
    });
    if (R.nouns) Object.keys(src).forEach(function (k) { if (!shout(src[k])) (src[k].match(/[a-zäöüß,] (?:[A-ZÄÖÜ][a-zäöüß]+)/g) || []).forEach(function (w) { w = w.slice(2); nouns.set(w.toLowerCase(), w); }); });
    byWord.forEach(function (a) { a.sort(function (x, y) { return y.lit - x.lit; }); });
  }
  var nouns = new Map();   // German writes its nouns with a capital: learned from the phrases
  function shout(s) { return /[A-Z]{2}/.test(s) && s === s.toUpperCase(); }
  function like(from, to) {
    if (R.nocase) return to;
    if (shout(from)) return to.toUpperCase();
    if (!shout(to) || to.length < 5) return to;   // "CURSE" is a label; "the curse" is not
    var l = to.toLowerCase(); if (R.nouns) l = l.replace(/[a-zäöüß]{2,}/g, function (w) { return nouns.get(w) || w; }).replace(/(rang )([a-es])(?![a-zäöüß])/gi, function (_, a, b) { return a + b.toUpperCase(); }).replace(/(^|[^A-Za-zÄÖÜäöüß])([a-zäöüß]{3,}(?:ung|heit|keit|schaft))(?![a-zäöüß])/g, function (_, b, w) { return b + w.charAt(0).toUpperCase() + w.slice(1); });
    else l = l.replace(/((?:rango?|rank) )([a-es])(?=$|\+| ·|,)/g, function (_, a, b) { return a + b.toUpperCase(); }).replace(/(^|[^a-z])([a-es])(?=[ -]rank(?![a-z]))/g, function (m, a, b) { return R.kept ? a + b.toUpperCase() : m; });   // W1655 — "Rango E", not "Rango e"
    return /^[A-Z]/.test(from) ? l.charAt(0).toUpperCase() + l.slice(1) : l;
  }
  var names = new Set();   // hunters' names, as the app shows them (_dn)
  // a very short phrase ("The {0}") only when the rest of it is known too: never "El Frozen Gate"
  function knows(r) { for (var i = 1; i < r.length; i++) if (/[A-Za-z]{2}/.test(r[i]) && !names.has(r[i]) && !exact.has(r[i]) && !lower.has(r[i].toLowerCase())) return false; return true; }
  // whole or not at all: a phrase never swallows a run of English it cannot say
  function prose(r) { for (var i = 1; i < r.length; i++) if ((r[i].match(/[A-Za-z']+/g) || []).length > 3 && !names.has(r[i]) && !said(r[i]) && tr(r[i], 2) === r[i]) return true; return false; }
  function kept(s) { return !!R.kept && (exact.has(s) || lower.has(s.toLowerCase())); }
  function said(q) { return !!R.kept && (kept(q) || q.split(/, (?!the [A-Z])| · | and (?:the )?/).every(function (x) { return kept(x) || names.has(x); })); }   // a name, or a list of them
  // W1695 — is a run of English left inside? Where names stay English, only the moving parts can be: each was said, or is a name
  function half(made, parts) {
    if (!R.kept) return HALF.test(made);
    return Object.keys(parts).some(function (n) { var q = parts[n]; return q && HALF.test(q) && !names.has(q) && !said(q) && tr(q, 2) === q; });
  }
  var HALF = /\b(the|and|is|are|you|your|with|from|sold|joined|have)\b/i;
  function look(s, depth) {
    if (names.has(s) && (depth > 0 || !exact.has(s))) return s;
    var v = exact.get(s); if (v !== undefined) return v;
    v = lower.get(s.toLowerCase()); if (v !== undefined) return like(s, v);
    if (R.num && !/[A-Za-z]/.test(s)) return s;
    if (!/[A-Za-z]{2}/.test(s) && !(R.dur && /\d[dhms]\b/.test(s))) return s;
    var m = R.time && /^(\d{1,2}):(\d{2}) ?([AP])M( PST)?$/i.exec(s); if (m) return R.time(+m[1], m[2], /p/i.test(m[3])) + (m[4] ? R.pst || ' PST' : '');
    m = R.dur && /^\/ ([\d,]+)h$/.exec(s); if (m) return '/ ' + (R.num ? R.num(m[1]) : m[1]) + R.dur('', 1, '', '').replace(/^1/, '');   // the goal beside "300h"
    m = R.dur && /\d[dhms]\b/.test(s) && /^(?:(\d+)d)? ?(?:(\d+)h)? ?(?:(\d+)m)? ?(?:(\d+)s)?$/.exec(s); if (m) return R.dur(m[1], m[2], m[3], m[4]);   // "3h 20m"
    m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:, (\d{4}))?$/i.exec(s);
    if (m) return like(s, R.date(at(MON, m[1]), m[2], m[3]));
    m = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/i.exec(s);
    if (m) return like(s, R.date(at(MON, m[2]), m[1]));
    m = /^([A-Za-z]{3,9}) (\d{1,2})( ?[–-] ?)(?:([A-Za-z]{3,9} \d{1,2})|(\d{1,2}))$/.exec(s);   // "Dec 20 – 26", "Sep 28 – Oct 4"
    if (m && depth < 3) {
      var d1 = tr(m[1] + ' ' + m[2], depth + 1);
      if (d1 !== m[1] + ' ' + m[2]) return m[4] ? d1 + m[3] + tr(m[4], depth + 1) : R.span(at(MON, m[1]), m[2], m[5], m[3]);
    }
    m = /^(Sun|Mon(?!thly)|Tue|Wed|Thu|Fri|Sat)[a-z]*,? (?:· )?(.+)$/i.exec(s);   // "Sat · Dec 26" too: a dot is not how the others part a day from its date
    if (m && depth < 3) { var dd = tr(m[2], depth + 1); if (dd !== m[2]) return like(s, R.day(at(DOW, m[1]), dd)); }
    m = R.nocase && depth === 0 && !/ in Co-op Gate /.test(s) && /^((?:Dropped|Drops) from )(.+, .+) and (.+)$/.exec(s);
    if (m) return tr(m[1] + 'X', 1).replace('X', m[2].replace(/, the (?=[A-Z])/g, '\u0001 the ').split(', ').map(function (x) { return tr(x.replace('\u0001', ','), 1); }).join(R.comma) + (R.and || R.comma) + tr(m[3], 1));
    var words = s.match(WORD) || [], best = null, bm = null, seen = {};
    for (var i = 0; i < words.length; i++) {
      var w = words[i].toLowerCase(); if (seen[w] === 1) continue; seen[w] = 1;
      var a = byWord.get(w); if (!a) continue;
      for (var j = 0; j < a.length; j++) {
        if (best && a[j].lit <= best.lit) break;
        if (a[j].loud && !shout(s) && !/^[A-Z][A-Z :·]{6,}/.test(s)) continue;   // a label in capitals is not a sentence
        var r = a[j].re.exec(s); if (r && !a[j].drop.some(function (n) { return !/^[a-z]{0,3}$/i.test(r[n]); }) && (a[j].lit > 4 ? !prose(r) : knows(r))) {
          best = a[j]; bm = r;
          if (R.kept && !best.as.test(s)) for (var c = j + 1; c < a.length && a[c].lit === best.lit; c++) if (a[c].as.test(s)) { best = a[c]; bm = best.as.exec(s); break; }   // "{0} day streak" before "{0} Day Streak"
          break;
        }
      }
    }
    if (best) {
      var parts = {}; best.order.forEach(function (n, k) { parts[n] = bm[k + 1]; });
      var made = like(s, best.v.replace(/\{(\d+)\}/g, function (_, n) { var q = parts[n]; return q === undefined ? '' : (depth < 3 ? tr(q, depth + 1) : q); }));
      made = R.fix(made);
      if (shout(s) || !half(made, parts)) return made;
    }
    // a line of parts: "C-RANK SHADOW · +1.25%"
    var sep = [' · ', ' — ', ', '];
    for (var q = 0; q < sep.length && depth < 3; q++) if (s.indexOf(sep[q]) > 0) {
      var hit = false, all = true, o = s.split(sep[q]).map(function (x) { var y = tr(x, depth + 1); if (y !== x) hit = true; else if (/[A-Za-z]{2}/.test(x) && !names.has(x) && !exact.has(x)) all = false; return y; }).join(sep[q] === ', ' ? R.comma : sep[q]);
      if (hit && (all || q === 0)) return o;
    }
    var qt = /^([“"‘(])([\s\S]+)([”"’)])$/.exec(s);
    if (qt && depth < 3) { var qq = tr(qt[2], depth + 1); if (qq !== qt[2]) return R.quote && qt[1] !== '(' ? R.quote[0] + qq + R.quote[1] : qt[1] + qq + qt[3]; }
    var tail = /^([^A-Za-z]*)([A-Za-z][\s\S]*?)([^A-Za-z)%]*)$/.exec(s);   // "★ LEADER", "Close ›"
    if (tail && tail[1] && tail[3] && depth < 3) { var zz = tr(tail[2] + tail[3], depth + 1); if (zz !== tail[2] + tail[3]) return tail[1] + zz; }   // "· FLOOR 105"
    if (tail && (tail[1] || tail[3]) && depth < 3) { var z = tr(tail[2], depth + 1); if (z !== tail[2]) return tail[1] + z + tail[3]; }
    if (L.misses && depth === 0) L.misses.add(s);
    return s;
  }
  function seen(s) { return /[A-Za-z]{2}/.test(s) || !!R.num && /\d[,.]\d/.test(s) || !!R.dur && /\d[dhms]\b/.test(s); }
  function tr(s, depth) {
    if (!s || typeof s !== 'string' || !seen(s)) return s;
    if (!exact) { if (!window.AW_PHRASES) return s; build(); }
    var c = cache.get(s); if (c !== undefined) return c;
    if (outs.has(s) && !exact.has(s)) return s;   // our own words, read back
    var core = s.replace(/\s+/g, ' ').trim(), out = core ? look(core.replace(/[\u2019]/g, "'"), depth || 0) : s;
    if (R.num && (out !== core || !/[A-Za-z]/.test(core))) out = R.num(out);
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
    var v = n.nodeValue; if (!v || done.get(n) === v || !seen(v)) return;
    var p = n.parentElement; if (p && (p.closest(OWNSEL) || (p.matches(NAMESEL) && v.trim() !== 'You'))) return;
    if (p && v.trim() === 'BOARD' && p.matches('.cm-sn')) v = 'Community Board'.toUpperCase();   // the Community's board, not a leaderboard
    if (v === ' day streak' && n.previousSibling && n.previousSibling.textContent === '1') v = ' one day streak';   // the header's "1 day streak": the word changes after 1
    var o = tr(v, 0);
    if (R.count && o !== v && n.previousSibling && /\d$/.test(n.previousSibling.textContent) && R.count.test(o)) o = o.slice(1);   // Korean: "1" + " 일 연속" is 1일 연속
    done.set(n, o); if (o !== v) n.nodeValue = o;
  }
  function attrs(e) {
    if (e.id === 'da-confirm-input') return;   // the word to type is English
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
  // 640 small labels were drawn for capital letters (7-10px, widely spaced); kanji that small cannot be read. Raise them, close them up.
  if (R.small) document.addEventListener('DOMContentLoaded', function () {
    function go(rs) {
      for (var i = 0; i < rs.length; i++) {
        var x = rs[i], s = x.style;
        if (s && x.selectorText) {
          var f = s.fontSize, v = parseFloat(f) * (/\drem$/.test(f) ? 16 : 1), g = s.letterSpacing, u = parseFloat(g);
          if (v >= 6 && v < R.small && /\d(px|rem)$/.test(f)) s.setProperty('font-size', R.small + 'px', s.getPropertyPriority('font-size'));
          if (((/em$/.test(g) && u > 0.06) || (/px$/.test(g) && u > 0.8)) && !/wordmark/.test(x.selectorText)) s.setProperty('letter-spacing', '0.06em', s.getPropertyPriority('letter-spacing'));
        } else if (x.cssRules) go(x.cssRules);
      }
    }
    for (var k = 0; k < document.styleSheets.length; k++) { try { go(document.styleSheets[k].cssRules); } catch (_) {} }   // another site's sheet cannot be read
  });
  // the share pictures are painted, and the phone's own boxes are not in the page
  try {
    var C = CanvasRenderingContext2D.prototype;
    ['fillText', 'strokeText', 'measureText'].forEach(function (k) { var f = C[k]; C[k] = function (s) { arguments[0] = tr(String(s), 0); return f.apply(this, arguments); }; });
    ['alert', 'confirm', 'prompt'].forEach(function (k) { var f = window[k]; window[k] = function (s) { arguments[0] = tr(String(s), 0); return f.apply(window, arguments); }; });
    var sh = navigator.share;
    if (sh) navigator.share = function (d) { if (d && !d.own) { d = Object.assign({}, d); if (d.title) d.title = L.t(d.title); if (d.text) d.text = L.t(d.text); } return sh.call(navigator, d); };
  } catch (_) {}
})();
