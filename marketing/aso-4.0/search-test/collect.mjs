// Collect App Store search suggestions (Apple's own, most-searched first) for many seeds, one storefront.
// usage: node collect.mjs <storefront-id> <out.json> seed1 seed2 ...
import { writeFileSync } from 'fs';
const [front, out, ...seeds] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const res = {};
for (const t of seeds) {
  const u = 'https://search.itunes.apple.com/WebObjects/MZSearchHints.woa/wa/hints?clientApplication=Software&caller=com.apple.AppStore&term=' + encodeURIComponent(t);
  try {
    const r = await fetch(u, { headers: { 'X-Apple-Store-Front': front + (process.env.LANGID ? '-' + process.env.LANGID : '-1') + ',29' } });
    const x = await r.text();
    res[t] = [...x.matchAll(/<key>term<\/key>\s*<string>([^<]+)<\/string>/g)].map((m) => m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
  } catch (e) { res[t] = []; }
  await sleep(350);
}
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(Object.keys(res).length, 'seeds,', Object.values(res).flat().length, 'suggestions');
