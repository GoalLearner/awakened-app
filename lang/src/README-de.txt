GERMAN, FOR WHOEVER ADDS IT TO THE BUTTON (12/23/2026)
All 5,948 phrases of all.json are in de-01.txt to de-10.txt (id|German). de-90.txt has the same ~ lines as fr-90.txt. tools/build_lang.cjs: 6,010 phrases, missing 0, bad 0. lang/de.js is built.

TO SWITCH IT ON
1. lang/lang.js: LANGS gets  de: 'Deutsch'  and RULES gets the block below (tried on 12/23 in a copy of the lang.js that has French, with real lines: boss names, dates, times, numbers; every one of the 5,948 phrases read back twice without changing).
2. lang/lang.js needs three small lines more, also below: German writes its nouns with a capital, and the engine says a label in capitals ("BOSS RANG S") in lower case when the English was in lower case.
3. The same places French needed: sw.js, prep-local-build.sh, Info.plist, and the list of languages in profanity-es.test.ts (de.js is clean).
4. RULES.de.fix must run on every template: it removes the "@A" mark. "Besiege @A{0}" becomes "Besiege den Eisernen Wächter". A lang.js without the block would show "@A" on screen.
5. German is the longest of the languages. Look first at: buttons, rank and tier labels, .walled / .archi-locked ("GESPERRT"), "Dungeon Rang E", Ausrüstungsboni, the six filters in the wardrobe, the Arena move cards, the bottom tabs.

HOW IT IS WRITTEN
"Du" to the player. Names with a meaning are translated, "Awakened" stays English. „ “ for quotes, – with spaces for a long dash, 2.000 and 6,5 and 13 %.
Hunter Jäger | souls Seelen | Gate Tor | Worldgate Weltentor | The Ascent Der Aufstieg | floor Etage | flights Stockwerke | Rank Rang | tier Stufe | streak Serie | guild Gilde | Pact Pakt | drop Drop | relic Relikt | Surge Zorn | Focus Fokus | parry Parade | Wardrobe Garderobe | Ledger Register | supplies Vorräte | Strength Stärke | Defense Abwehr | Speed Tempo | Will Wille | Community Board Forum | leaderboard Rangliste | co-op Koop | ultimate Ultimate
Not sure of, for a German reader: Zorn (Surge), Siegeswand (Kill Wall), Nachtfall (Nightfall), "am Boden" (down), Brut (Spawn), Verbund (Link), Rohling (Brute), "Drop" kept in English as German players say it.

THREE LINES IN lang.js
a) above "function shout(s)":
  var nouns = new Map();   // German writes its nouns with a capital: learned from the phrases
b) in build(), above "byWord.forEach(function (a) { a.sort(":
    if (R.nouns) Object.keys(src).forEach(function (k) { if (!shout(src[k])) (src[k].match(/[a-zäöüß,] (?:[A-ZÄÖÜ][a-zäöüß]+)/g) || []).forEach(function (w) { w = w.slice(2); nouns.set(w.toLowerCase(), w); }); });
c) in like(), in place of the last line:
    var l = to.toLowerCase(); if (R.nouns) l = l.replace(/[a-zäöüß]{2,}/g, function (w) { return nouns.get(w) || w; }).replace(/(rang )([a-es])(?![a-zäöüß])/gi, function (_, a, b) { return a + b.toUpperCase(); }).replace(/[a-zäöüß]{3,}(?:ung|heit|keit|schaft)(?![a-zäöüß])/g, function (w) { return w.charAt(0).toUpperCase() + w.slice(1); });
    return /^[A-Z]/.test(from) ? l.charAt(0).toUpperCase() + l.slice(1) : l;

RULES BLOCK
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
