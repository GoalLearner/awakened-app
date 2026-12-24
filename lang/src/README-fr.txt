FRENCH, FOR WHOEVER ADDS IT TO THE BUTTON (12/23/2026)
All 5,948 phrases of all.json are in fr-01.txt to fr-10.txt (id|French), plus one ~ line for "Erebus". tools/build_lang.cjs (the version with every language) picks them up as they are.
all.json itself is not in this commit: it is the same file the Japanese work adds. Checked 12/23: identical.

TO SWITCH IT ON
1. lang/lang.js: LANGS gets  fr: 'Français'  and RULES gets the block below (tried in a copy of lang.js on 12/23 with real lines: names, dates, times, numbers).
2. The same places Japanese needed: sw.js, prep-local-build.sh, Info.plist.
3. lang.js puts the Japanese brackets around PST after a time (（PST）). French wants a plain " PST".
4. Numbers inside a phrase become 2 000. A number alone on screen stays 12,345 and +1.25% stays as it is; in French those read as decimals the other way round, so look at them.
5. French runs longer than English. Look first at: buttons, the rank and tier labels, the Kill Wall ("Mur des vainqueurs"), Gear Power ("Puissance d'équipement"), the six filters in the wardrobe, the Arena move cards.

HOW IT IS WRITTEN
"Tu" to the player. Names with a meaning are translated, "Awakened" stays English. Straight typing, then French marks: ’ and « », and a space that never breaks before ! ? : ; %.
Hunter Chasseur | souls âmes | Gate Portail | Worldgate Portail-Monde | The Ascent L'Ascension | floor étage | flights étages | Rank rang | tier palier | streak série | guild guilde | Pact Pacte | drop butin | relic relique | Surge Fureur | Focus Concentration | parry parade | Wardrobe Garde-robe | Ledger Registre | supplies provisions | Arena Arène | ultimate ultime
Not sure of, for a French reader: Fureur (Surge), Mur des vainqueurs (Kill Wall), Tombenuit (Nightfall), "à terre" (down), Rejeton (Spawn), Union (Link).

RULES BLOCK
    fr: {
      word: 'Langue', week: 'DLMMJVS', comma: ', ', quote: ['«\u00a0', '\u00a0»'],
      mon: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], dow: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
      date: function (mo, d, y) { return (+d === 1 ? '1er' : +d) + ' ' + this.mon[mo] + (y ? ' ' + y : ''); },
      span: function (mo, a, b, dash) { return (+a === 1 ? '1er' : a) + dash + b + ' ' + this.mon[mo]; },
      dur: function (d, h, m, s) { return [d && d + '\u00a0j', h && h + '\u00a0h', m && +m + '\u00a0min', s && +s + '\u00a0s'].filter(Boolean).join(' '); },
      time: function (h, m, pm) { return (h % 12 + (pm ? 12 : 0)) + '\u00a0h' + (m === '00' ? '' : '\u00a0' + m); },
      day: function (w, rest) { return this.dow[w] + ' ' + rest; },
      // "de Le Loup" is "du Loup", "de Érèbe" is "d’Érèbe", a name's "Le" is small inside a sentence, 2,000 is 2 000
      fix: function (t) {
        return t.replace(/(\d),(?=\d{3}(?!\d))/g, '$1\u00a0')
          .replace(/(^|[\s(«])([Dd]e|[ÀàA]) (Les?) (?=[A-ZÀ-Þ])/g, function (_, p, w, a) { var d = /^d/i.test(w), up = /^[DÀA]/.test(w); var o = d ? (a === 'Le' ? 'du' : 'des') : (a === 'Le' ? 'au' : 'aux'); return p + (up ? o.charAt(0).toUpperCase() + o.slice(1) : o) + ' '; })
          .replace(/(^|[\s(«])(DE|À) (LES?) (?=[A-ZÀ-Þ])/g, function (_, p, w, a) { return p + (w === 'DE' ? (a === 'LE' ? 'DU' : 'DES') : (a === 'LE' ? 'AU' : 'AUX')) + ' '; })
          .replace(/(^|[\s(«])(de|que) (?=[AEIOUÀÂÉÈÊÎÔÛaeiouàâéèêîôû])(?!(?:onze|oui)\b)/g, function (_, p, w) { return p + (w === 'de' ? 'd’' : 'qu’'); })
          .replace(/(^|[\s(«])(DE|QUE) (?=[AEIOUÀÂÉÈÊÎÔÛ])/g, function (_, p, w) { return p + (w === 'DE' ? 'D’' : 'QU’'); })
          .replace(/([a-zà-ÿ,] )(Le|La|Les|L’)(?=[ A-ZÀ-Þ])/g, function (_, p, a) { return p + a.toLowerCase(); });
      }
    },
