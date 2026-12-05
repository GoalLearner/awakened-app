// Battle feel: the report's measurements and its recording (not a test; run by hand).
//   PORT=8093 node serve.mjs   (in another shell), then:
//   node tests/e2e/battle-feel-measure.cjs <outDir> [port]
// Writes <outDir>/measure.json (JS heap after GC with the 3D prototype off and on, its GPU objects) and a phone-size
// recording of a real fight with every phase on (<outDir>/*.webm).
const { chromium } = require('@playwright/test');
const fs = require('fs');
const out = process.argv[2], port = process.argv[3] || '8093', base = 'http://localhost:' + port + '/';
const TODAY = ((d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))(new Date());
// the same starting state as playwright.config.ts (no 4.0 letter, no daily insight, no service worker)
const CTX = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  storageState: { cookies: [], origins: [{ origin: base.replace(/\/$/, ''), localStorage: [{ name: 'hb_v4', value: '{"at":1,"fresh":1}' }, { name: 'hb_v4_letter', value: '1' }, { name: 'hb_daily_insight_last_shown', value: TODAY }] }] } };
const seed = (floor) => {
  const st = { pts: 2400 };
  return `(() => { try { if (sessionStorage.getItem('__m')) return; sessionStorage.setItem('__m','1');
    ['hb_onboarding_seen_v2','hb_welcomed','hb_hunter_name_claimed','hb_cloud_restore_dismissed','hb_tour_first_vow_v1','hb_tour_welcome_back_v1','hb_fg_guide_v1','hb_fm_pointer_seen','hb_notif_perm_requested','hb_healthkit_prompted','hb_first_completion_bonus_v1','hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k,'1'));
    localStorage.setItem('hb_habits','[]'); localStorage.setItem('hb_whats_new_seen','99.99.99');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true,true,true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_onboarding_first_xp_date','2026-01-01');
    localStorage.setItem('hb_stats', JSON.stringify({ STR: ${JSON.stringify(st)}, VIT: ${JSON.stringify(st)}, INT: ${JSON.stringify(st)}, FOCUS: ${JSON.stringify(st)}, WILL: ${JSON.stringify(st)}, WLT: ${JSON.stringify(st)} }));
    localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: ${floor}, highestCleared: ${floor - 1}, wins: 0, losses: 0, streak: 0, bestStreak: 0, dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
  } catch (_) {} })();
  (() => { const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}'; const f = () => { if (document.head && !document.getElementById('kx')) { const s = document.createElement('style'); s.id = 'kx'; s.textContent = css; document.head.appendChild(s); } }; f(); document.addEventListener('DOMContentLoaded', f); })();`;
};
async function fight(page, floor) {
  await page.goto(base);
  await page.waitForFunction(() => !!window.Arena && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(async (f) => {
    document.querySelector('[data-tab="profile"]').click(); await new Promise((r) => setTimeout(r, 400));
    document.getElementById('sc-arena-btn').click(); await new Promise((r) => setTimeout(r, 400));
    document.querySelector('#arena-body [data-ar="fight"][data-floor="' + f + '"]').click();
  }, floor);
  await page.locator('#arena-body [data-ar="introgo"]').click();
  if (await page.locator('#arena-body .pkb2-intro').count()) await page.locator('#arena-body .pkb2-intro').click().catch(() => {});
  await page.locator('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]').first().waitFor({ timeout: 15000 });
}
const trade = async (page) => {
  await page.evaluate(() => { const s = window.Arena._live.sess(); s.pHP = s.pMax; s.bHP = s.bMax; window.Arena._live.paint(); });
  await page.locator('#arena-body .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();
  await page.waitForTimeout(500);
  await page.locator('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]').first().waitFor({ timeout: 15000 });
};
async function heap(page) {
  const c = await page.context().newCDPSession(page);
  await c.send('HeapProfiler.collectGarbage'); await c.send('Performance.enable');
  const m = (await c.send('Performance.getMetrics')).metrics;
  return +(m.find((x) => x.name === 'JSHeapUsedSize').value / 1048576).toFixed(1);
}
(async () => {
  const b = await chromium.launch();
  const res = {};
  for (const on of [false, true]) {
    const ctx = await b.newContext(Object.assign({}, CTX, { deviceScaleFactor: 3 }));
    await ctx.addInitScript(seed(37));
    if (on) await ctx.addInitScript(() => { try { localStorage.setItem('DEBUG_3D_BATTLE', '1'); } catch (_) {} });
    const page = await ctx.newPage();
    await fight(page, 37);
    if (on) await page.waitForFunction(() => window.Battle3D.state() === 'ready', null, { timeout: 20000 });
    await trade(page);
    res[on ? 'with3d' : 'without3d'] = { heapMB: await heap(page), gl: on ? await page.evaluate(() => window.Battle3D.stats()) : null,
      dpr: await page.evaluate(() => devicePixelRatio), canvas: on ? await page.evaluate(() => { const c = document.querySelector('canvas.bf-3d-canvas'); return [c.width, c.height]; }) : null };
    await ctx.close();
  }
  // a recording of a real fight with phases 1-3 on (floor 37, then the Juggernaut's form change on 103)
  const ctx = await b.newContext(Object.assign({}, CTX, { deviceScaleFactor: 2, recordVideo: { dir: out, size: { width: 390, height: 844 } } }));
  await ctx.addInitScript(seed(37));
  const page = await ctx.newPage();
  await fight(page, 37);
  for (let i = 0; i < 3; i++) await trade(page);
  await page.evaluate(() => window.BattleCamera.finisher('b')); await page.waitForTimeout(700);
  await page.evaluate(() => { window.BattleCamera.landed(); }); await page.waitForTimeout(900);
  await page.evaluate(() => window.BattleFeel.formChange(document.getElementById('pkb-stage'), { side: 'b', form: 1 })); await page.waitForTimeout(1800);
  await page.evaluate(() => window.BattleCamera.neutral()); await page.waitForTimeout(500);
  await ctx.close();
  await b.close();
  fs.writeFileSync(out + '/measure.json', JSON.stringify(res, null, 2));
  console.log(JSON.stringify(res));
})().catch((e) => { console.error(e); process.exit(1); });
