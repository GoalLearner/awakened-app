// Builds lang/xx.js from lang/src/xx-*.txt for every language there. Left column: an id, or "~" + the English itself.
// Spanish ids are in keys.json; every later language's id is the place in all.json (only ever add to its end).
// A phrase whose {n} do not match is left out, unless the dropped one only carried an English "s".
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'lang', 'src');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const all = JSON.parse(read('all.json')), byId = {};
JSON.parse(read('keys.json')).forEach((k, i) => { byId[k.id != null ? k.id : i] = k.t; });
const langs = [...new Set(fs.readdirSync(dir).map(f => /^([a-z]{2})-\d+\.txt$/.exec(f)).filter(Boolean).map(m => m[1]))];
for (const lang of langs) {
  const ids = lang === 'es' ? byId : all, out = {}, bad = [], dup = [];
  for (const f of fs.readdirSync(dir).filter(f => new RegExp('^' + lang + '-\\d+\\.txt$').test(f)).sort()) {
    read(f).split(/\r?\n/).forEach((line, n) => {
      if (!line.trim()) return;
      let en, to;
      if (line[0] === '~') { const i = line.indexOf('|'); en = line.slice(1, i); to = line.slice(i + 1); }
      else { const m = /^(\d+)\|(.*)$/.exec(line); if (!m || ids[m[1]] == null) { bad.push([f, n + 1, 'no key', line]); return; } en = ids[m[1]]; to = m[2]; }
      if (lang === 'ja') to = to.replace(/(^| )・(?= |$)/g, '$1·');   // the app's own dot between parts, half as wide
      const hs = s => [...new Set((s.match(/\{\d+\}/g) || []))].sort();
      const a = hs(en), b = hs(to);
      const extra = b.filter(x => !a.includes(x)), lost = a.filter(x => !b.includes(x));
      if (extra.length) { bad.push([f, n + 1, 'extra ' + extra, en, to]); return; }
      if (lost.length && !lost.every(h => new RegExp('[A-Za-z]\\' + h.replace('}', '\\}')).test(en))) { bad.push([f, n + 1, 'lost ' + lost, en, to]); return; }
      if (out[en] != null && out[en] !== to) dup.push([en, out[en], to]);
      out[en] = to;
    });
  }
  const words = Object.keys(out).sort(), miss = all.filter(k => out[k] == null);
  fs.writeFileSync(path.join(dir, '..', lang + '.js'),
    '/* Built by tools/build_lang.cjs from lang/src. Do not edit by hand. */\nwindow.AW_PHRASES = ' +
    JSON.stringify(Object.fromEntries(words.map(k => [k, out[k]])), null, 0).replace(/","/g, '",\n"') + ';\n');
  console.log(lang + ': ' + words.length + ' phrases, missing ' + miss.length + ', bad ' + bad.length + ', same English twice ' + dup.length);
  bad.forEach(b => console.log('BAD', b.join(' | ').slice(0, 260)));
  if (process.argv[2] === '-v') { dup.forEach(d => console.log('DUP', d.join(' | ').slice(0, 200))); miss.forEach(m => console.log('MISSING', m.slice(0, 200))); }
}
