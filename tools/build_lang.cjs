// Builds lang/es.js from lang/src/es-*.txt. Left column: an id in keys.json, or "~" + the English itself.
// A phrase whose {n} do not match is left out, unless PLURAL_OK says the dropped one only carried an English "s".
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'lang', 'src');
const keys = JSON.parse(fs.readFileSync(path.join(dir, 'keys.json'), 'utf8'));
const byId = {}; keys.forEach((k, i) => { byId[k.id != null ? k.id : i] = k; });
const out = {}, bad = [], dup = [], seen = {};
for (const f of fs.readdirSync(dir).filter(f => /^es-\d+\.txt$/.test(f)).sort()) {
  fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).forEach((line, n) => {
    if (!line.trim()) return;
    let en, es;
    if (line[0] === '~') { const i = line.indexOf('|'); en = line.slice(1, i); es = line.slice(i + 1); }
    else { const m = /^(\d+)\|(.*)$/.exec(line); if (!m || !byId[m[1]]) { bad.push([f, n + 1, 'no key', line]); return; } en = byId[m[1]].t; es = m[2]; }
    const hs = s => [...new Set((s.match(/\{\d+\}/g) || []))].sort();
    const a = hs(en), b = hs(es);
    const extra = b.filter(x => !a.includes(x)), lost = a.filter(x => !b.includes(x));
    if (extra.length) { bad.push([f, n + 1, 'extra ' + extra, en, es]); return; }
    if (lost.length && !lost.every(h => new RegExp('[A-Za-z]\\' + h.replace('}', '\\}')).test(en))) { bad.push([f, n + 1, 'lost ' + lost, en, es]); return; }
    if (seen[en] != null && seen[en] !== es) dup.push([en, seen[en], es]);
    seen[en] = es; out[en] = es;
  });
}
const words = Object.keys(out).sort();
fs.writeFileSync(path.join(__dirname, '..', 'lang', 'es.js'),
  '/* Built by tools/build_lang.cjs from lang/src. Do not edit by hand. */\nwindow.AW_PHRASES = ' +
  JSON.stringify(Object.fromEntries(words.map(k => [k, out[k]])), null, 0).replace(/","/g, '",\n"') + ';\n');
console.log(words.length + ' phrases of ' + keys.length + ', bad ' + bad.length + ', same English twice ' + dup.length);
bad.forEach(b => console.log('BAD', b.join(' | ').slice(0, 260)));
if (process.argv[2] === '-v') dup.forEach(d => console.log('DUP', d.join(' | ').slice(0, 200)));
