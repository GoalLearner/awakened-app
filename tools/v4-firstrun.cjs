const path = require('path'); const { chromium } = require('@playwright/test');
(async () => {
  const OUT = process.argv[2]; const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, serviceWorkers: 'block' }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await p.goto('http://localhost:' + (process.env.PORT || 8090) + '/');
  await p.waitForFunction(() => !!window.__ob, null, { timeout: 30000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => window.__ob.go('vow')); await p.waitForTimeout(2500);
  await p.evaluate(() => document.querySelector('[data-cn-train="ranged"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#cn-enter').click()); await p.waitForTimeout(3500);
  await p.screenshot({ path: path.join(OUT, 'fr-1.png') });
  await p.evaluate(() => { const s = document.querySelector('.ob4-src-skip'); if (s) s.click(); }); await p.waitForTimeout(9000);
  await p.screenshot({ path: path.join(OUT, 'fr-2.png') });
  await p.evaluate(() => { const b = document.getElementById('notif-explain-enable'); if (b) b.click(); }); await p.waitForTimeout(4000);
  console.log(await p.evaluate(() => JSON.stringify({ train: localStorage.getItem('hb_training'), v4: localStorage.getItem('hb_v4'), pts: localStorage.getItem('hb_points'), habits: localStorage.getItem('hb_habits'), path: localStorage.getItem('hb_path') })));
  for (let i = 0; i < 6; i++) { await p.mouse.click(196, 800); await p.waitForTimeout(900); }
  await p.screenshot({ path: path.join(OUT, 'fr-3.png') });
  await p.evaluate(() => document.getElementById('tab-profile').click()); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(OUT, 'fr-4.png') });
  await b.close();
})();
