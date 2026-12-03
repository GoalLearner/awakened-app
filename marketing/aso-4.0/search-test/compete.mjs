// For each search: the top 10 apps (with their rating counts) and where Awakened (id 6764727990) ranks today, from the
// public iTunes Search API (US). It approximates, not mirrors, the App Store's own order. Throttled for Apple's limit.
import { writeFileSync, existsSync, readFileSync } from 'fs';
import { QUERIES } from './queries.mjs';
const OUT = process.argv[2] || 'compete-us.json';
const ME = 6764727990;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const res = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
for (const q of QUERIES) {
  if (res[q] && !res[q].err) continue;
  let tries = 0;
  while (tries++ < 3) {
    try {
      const r = await fetch('https://itunes.apple.com/search?country=us&entity=software&limit=100&term=' + encodeURIComponent(q));
      if (r.status === 403 || r.status === 429) { await sleep(60000); continue; }
      const j = await r.json();
      const rows = j.results.map((a) => ({ id: a.trackId, name: a.trackName, n: a.userRatingCount || 0 }));
      const mine = rows.findIndex((a) => a.id === ME);
      res[q] = { count: j.resultCount, top: rows.slice(0, 10), mine: mine < 0 ? null : mine + 1 };
      break;
    } catch (e) { res[q] = { err: String(e) }; await sleep(10000); }
  }
  writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log(q.padEnd(30), res[q].mine ? '#' + res[q].mine : '—', (res[q].top || []).map((a) => a.n).join(','));
  await sleep(3200);
}
console.log('COMPETE DONE');
