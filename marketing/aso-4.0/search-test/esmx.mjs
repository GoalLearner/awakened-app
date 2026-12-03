// What a second locale adds in the US store: searches its own name+subtitle+keywords reach that the English listing does not.
// Words never combine across locales, so each locale is scored on its own and only the new searches count.
import { score, Q, toks } from './score.mjs';
const EN = ['Awakened: Fitness Walking RPG', 'Step Counter & Boss Battles', 'game,gamify,life,gym,tracker,friends,habit,challenge,workout,quest,real,gamified,walk,up,rank,level'];
const en = new Set(score(...EN).hit.map((h) => h[0]));
function extra(name, sub, kw) {
  const s = score(name, sub, kw);
  const add = s.hit.filter((h) => !en.has(h[0]));
  return { v: +add.reduce((a, h) => a + h[1], 0).toFixed(2), add };
}
const NAME = 'Awakened: Juego de Caminar RPG', SUB = 'Contador de Pasos y Batallas';
const ES = 'podometro,cuenta,ejercicio,amigos,nivel,rango,reto';
const pool = ['pedometer', 'anime', 'tower', 'dungeon', 'boss', 'fight', 'turn', 'based', 'adventure', 'step', 'counter', 'tracker', 'game', 'fitness', 'walking', 'streak', 'battle', 'exercise', 'health', 'steps', 'leveling', 'games', 'quest', 'friends', 'challenge', 'competition', 'walk', 'app', 'with', 'level', 'up', 'workout', 'gym', 'habit'];
let kw = ES.split(',');
for (;;) {
  const base = extra(NAME, SUB, kw.join(',')).v; let best = null;
  for (const w of pool) { if (kw.includes(w)) continue; const n = [...kw, w]; if (n.join(',').length > 100) continue;
    const g = extra(NAME, SUB, n.join(',')).v - base; const r = g / (w.length + 1); if (g > 0 && (!best || r > best.r)) best = { w, r, g }; }
  for (const a of pool) for (const b of pool) { if (a >= b || kw.includes(a) || kw.includes(b)) continue; const n = [...kw, a, b]; if (n.join(',').length > 100) continue;
    const g = extra(NAME, SUB, n.join(',')).v - base; const r = g / (a.length + b.length + 2); if (g > 0 && (!best || r > best.r)) best = { w: a + ',' + b, r, g }; }
  if (!best) break; kw.push(...best.w.split(','));
}
const r = extra(NAME, SUB, kw.join(','));
console.log('es-MX keywords (' + kw.join(',').length + '):', kw.join(','));
console.log('adds', r.add.length, 'US searches, value', r.v, '(English listing alone:', score(...EN).total + ')');
console.log(r.add.map((h) => h[0] + ' ' + h[1]).join(' | '));
