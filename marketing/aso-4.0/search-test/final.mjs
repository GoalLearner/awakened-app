import { score, bestKeywords, toks, Q } from './score.mjs';
const N = 'Awakened: Fitness Walking RPG', S = 'Step Counter & Boss Battles';
let kw = bestKeywords(N, S).replace(/(^|,)friend(,|$)/, '$1friends$2');
const base = score(N, S, kw);
console.log('pick:', N, '|', S, '|', kw, kw.length, '→', base.total, base.n);
for (const w of kw.split(',')) { const k2 = kw.split(',').filter((x) => x !== w).join(','); console.log('  drop', w.padEnd(10), (score(N, S, k2).total - base.total).toFixed(2)); }
for (const w of ['anime', 'dungeon', 'pedometer', 'sleep', 'streak', 'stairs', 'adventure', 'hero', 'monster', 'boss']) { console.log('  add ', w.padEnd(10), (score(N, S, kw + ',' + w).total - base.total).toFixed(2)); }
console.log('\nreached:', base.hit.sort((a, b) => b[1] - a[1]).map((h) => h[0] + ' ' + h[1]).join(' · '));
console.log('\nnot reached:', Q.filter((x) => !base.hit.find((h) => h[0] === x.q)).map((x) => x.q).join(' · '));
