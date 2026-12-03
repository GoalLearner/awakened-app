// Score App Store metadata the way Apple's search reads it: the words of the name, subtitle and keyword field combine,
// and a search is reachable when every one of its words is somewhere in them.
//   value(search) = popularity (from where it sits in Apple's suggestions) × winnability (weak apps in its top 10)
//                   × field strength (all words in the name 1.5, name + subtitle 1.3, needs the keyword field 1.0)
// For each name + subtitle pair it also builds the best keyword field (greedy on value per character, 100 max).
import { readFileSync } from 'fs';
import { QUERIES } from './queries.mjs';
const hints = JSON.parse(readFileSync(new URL('./us.json', import.meta.url)));
const comp = JSON.parse(readFileSync(new URL('./compete-us.json', import.meta.url)));
const STOP = new Set(['the', 'a', 'an', 'and', 'with', 'for', 'of', 'to', 'app', 'apps', 'free', 'my', 'your', '&']);
const norm = (w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
export const toks = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map(norm);

// popularity: best appearance in Apple's suggestion lists
function popularity(q) {
  let best = 0;
  for (const [seed, list] of Object.entries(hints)) {
    const i = list.indexOf(q);
    if (i < 0) continue;
    const base = seed.split(' ').length === 1 ? 3 : seed.split(' ').length === 2 ? 2 : 1.5;
    best = Math.max(best, base * (1 - 0.05 * i));
  }
  return best || 1;
}
// winnability: share of the top 10 held by apps with under 100 ratings (we have 6); few results is easy too
function winnable(q) {
  const c = comp[q];
  if (!c || !c.top) return 0.3;
  if (c.count < 10) return 1;
  const weak = c.top.filter((a) => a.n < 100).length;
  return Math.max(0.05, weak / 10);
}
export const Q = QUERIES.map((q) => ({ q, t: [...new Set(toks(q))], pop: popularity(q), win: winnable(q) }));

export function score(name, sub, kw) {
  const N = new Set(toks(name)), NS = new Set([...N, ...toks(sub)]), ALL = new Set([...NS, ...toks(kw.replace(/,/g, ' '))]);
  let total = 0; const hit = [];
  for (const x of Q) {
    if (!x.t.every((w) => ALL.has(w))) continue;
    const f = x.t.every((w) => N.has(w)) ? 1.5 : x.t.every((w) => NS.has(w)) ? 1.3 : 1;
    const v = x.pop * x.win * f;
    total += v; hit.push([x.q, +v.toFixed(2)]);
  }
  return { total: +total.toFixed(2), n: hit.length, hit };
}

// the best keyword field for a name + subtitle: greedy over single words and word pairs, by value per character
export function bestKeywords(name, sub, max = 100, banned = []) {
  const have = new Set([...toks(name), ...toks(sub)]);
  const pool = [...new Set(Q.flatMap((x) => x.t))].filter((w) => !have.has(w) && !banned.includes(w));
  let chosen = [];
  const len = (arr) => arr.join(',').length;
  for (;;) {
    const base = score(name, sub, chosen.join(',')).total;
    let best = null;
    const cands = pool.filter((w) => !chosen.includes(w)).map((w) => [w]);
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) if (!chosen.includes(pool[i]) && !chosen.includes(pool[j])) cands.push([pool[i], pool[j]]);
    for (const c of cands) {
      const next = [...chosen, ...c];
      if (len(next) > max) continue;
      const gain = score(name, sub, next.join(',')).total - base;
      if (gain <= 0) continue;
      const r = gain / (len(next) - len(chosen));
      if (!best || r > best.r) best = { c, r, gain };
    }
    if (!best) break;
    chosen = [...chosen, ...best.c];
  }
  return chosen.join(',');
}

if (process.argv[1] && process.argv[1].endsWith('score.mjs')) {
  const LIVE = ['Awakened: Habit RPG', 'Habit Tracker & Boss Battles', 'quest,level,dungeon,anime,pedometer,walk,step,counter,sleep,workout,fitness,streak,game,goals,gamify'];
  const DRAFT = ['Awakened: Walking RPG', 'Steps, Sleep & Boss Battles', 'habit,quest,level,dungeon,anime,pedometer,walk,counter,stairs,calorie,workout,fitness,streak,tracker'];
  const PLAN = ['Awakened: Walking RPG', 'Step Counter & Boss Battles', 'fitness,game,pedometer,tracker,habit,gamified,level,workout,anime,friends,dungeon,gym,streak,sleep'];
  for (const [label, m] of [['LIVE today', LIVE], ['repo draft', DRAFT], ['my first plan', PLAN]]) {
    const s = score(...m); console.log(label.padEnd(16), String(s.total).padStart(7), String(s.n).padStart(3) + ' searches |', m.join(' | '));
  }
  console.log('\nname + subtitle pairs, each with its own best keyword field:');
  const NAMES = ['Awakened: Walking RPG', 'Awakened: Step Counter RPG', 'Awakened: Walking Fitness RPG', 'Awakened: Fitness RPG', 'Awakened: Steps RPG', 'Awakened: Walking Game RPG'];
  const SUBS = ['Step Counter & Boss Battles', 'Steps, Sleep & Boss Battles', 'Walking Game & Boss Battles', 'Step Counter Game & Bosses', 'Step Tracker & Boss Battles', 'Fitness Game & Step Counter', 'Walking Tracker & Boss Battles', 'Step Counter With Friends'];
  const rows = [];
  for (const n of NAMES) for (const s of SUBS) {
    if (n.length > 30 || s.length > 30) continue;
    const overlap = toks(n).filter((w) => toks(s).includes(w));
    if (overlap.length) continue;
    const kw = bestKeywords(n, s);
    rows.push({ nm: n, s, kw, ...score(n, s, kw) });
  }
  rows.sort((a, b) => b.total - a.total);
  for (const r of rows.slice(0, 24)) console.log(String(r.total).padStart(7), String(r.n).padStart(3), '|', r.nm, '|', r.s, '|', r.kw, '(' + r.kw.length + ')');
}
