// App Store search suggestions (US storefront), in Apple's order (most searched first). Read-only, no account.
const seeds = process.argv.slice(2);
for (const t of seeds) {
  const u = 'https://search.itunes.apple.com/WebObjects/MZSearchHints.woa/wa/hints?clientApplication=Software&caller=com.apple.AppStore&term=' + encodeURIComponent(t);
  try {
    const r = await fetch(u, { headers: { 'X-Apple-Store-Front': '143441-1,29' } });
    const x = await r.text();
    const terms = [...x.matchAll(/<key>term<\/key>\s*<string>([^<]+)<\/string>/g)].map((m) => m[1]);
    console.log(t.padEnd(16), '→', terms.join(' | ') || '(none)');
  } catch (e) { console.log(t, 'ERR', e.message); }
}
