// 4.0 preview: the onboarding's steps, photographed. node tools/v4-onboard.cjs <outDir> [beat,beat] [--w=393 --h=852]
const path = require('path');
const { chromium } = require('@playwright/test');
const args = process.argv.slice(2), OUT = args[0];
const beats = (args[1] && !args[1].startsWith('--') ? args[1] : 'name,witness,reveal,wolf,board,hunt,ascent,vow,source').split(',');
const opt = (k, d) => { const a = args.find((x) => x.startsWith('--' + k + '=')); return a ? Number(a.split('=')[1]) : d; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: opt('w', 393), height: opt('h', 852) }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await p.goto('http://localhost:' + (process.env.PORT || 8090) + '/');
  await p.waitForFunction(() => !!window.__ob, null, { timeout: 30000 }).catch(() => console.log('no __ob'));
  await p.waitForTimeout(1500);
  for (const n of beats) {
    await p.evaluate((x) => { try { window.__ob.go(x); } catch (e) { console.log(e.message); } }, n);
    await p.waitForTimeout(2600);
    if (n === 'vow' && args.includes('--pick')) { await p.evaluate(() => { const x = document.querySelectorAll('.ob4-banner')[1]; if (x) x.click(); }); await p.waitForTimeout(700); }
    await p.screenshot({ path: path.join(OUT, 'ob-' + n + '.png') });
    console.log('shot', n);
  }
  await b.close();
})();
