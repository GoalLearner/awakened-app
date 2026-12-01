// 4.0 preview shots of the three stats where they fight: the tower, the "?" sheet, the matchup, the relics.
// node tools/v4-fight.cjs <outDir> [--w=393]
const path = require('path');
const { chromium } = require('@playwright/test');
const args = process.argv.slice(2), OUT = args[0], W = Number((args.find((x) => x.startsWith('--w=')) || '--w=393').split('=')[1]);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: W, height: 852 }, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await p.addInitScript(() => {
    const css = '#aw-notice,#rh-sheet,#ascend-nudge,.ascn,.ascn-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    const S = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter', 'hb_ascent_opening_seen_v1'].forEach((k) => S(k, '1'));
    S('hb_v4', '1'); S('hb_whats_new_seen', '99.99.99'); S('hb_onboarding_first_xp_date', '2026-01-01'); S('hb_points', '7400'); S('hb_habits', '[]');
    S('hb_dd_v1', { day: 3, sealed: [true, true, true], done: true, startedAt: 1 });
    S('hb_stats', { STR: { pts: 3400 }, VIT: { pts: 2450 }, INT: { pts: 1620 }, FOCUS: { pts: 2210 }, WILL: { pts: 1840 }, WLT: { pts: 900 } });
    S('hb_souls', { balance: 2460, totalEarned: 9000, totalSpent: 6540, lastDailyBonusDate: '2999-01-01' });
    const own = { discovered: true, count: 1, first_acquired_date: '2026-09-01', upgrade_level: 3 };
    S('hb_inventory', { cards: { mantle_of_the_sovereign: own, nightfall_blade: own, aetherspire_staff: own, wraithwind_bow: own, ember_anvil_circlet: own, milestone_cowl: own }, reveal_queue: [] });
    S('hb_hunter_build', { slots: ['milestone_cowl', null, 'mantle_of_the_sovereign', 'nightfall_blade', null, null, null, null], updated_at: new Date().toISOString() });
    S('hb_dev_pdx_open', '1');
    S('hb_arena_v2', { rating: 1000, bestRating: 1000, currentFloor: 47, highestCleared: 46, wins: 0, losses: 0, streak: 0, bestStreak: 0, dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 });
  });
  await p.goto('http://localhost:' + (process.env.PORT || 8090) + '/'); await p.waitForTimeout(4200);
  const shot = async (n) => { await p.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  await p.evaluate(() => document.getElementById('tab-items').click()); await p.waitForTimeout(1200); await shot('armory');
  await p.evaluate(() => { const e = document.querySelector('.pdx-seg'); if (e) e.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(500); await shot('relics');
  await p.evaluate(() => document.querySelector('.pokedex-card[data-card-id="mantle_of_the_sovereign"]').click()); await p.waitForTimeout(1200); await shot('relic');
  await p.evaluate(() => { const m = document.getElementById('carddetail-modal') || document.querySelector('[id^="carddetail"]'); document.querySelectorAll('[id^="carddetail"][id$="close"]').forEach((b) => b.click()); }); await p.waitForTimeout(700);
  await p.evaluate(async () => {
    if (typeof window.openArena === 'function') window.openArena(true);
    else { document.querySelector('[data-tab="profile"]').click(); await new Promise((r) => setTimeout(r, 400)); document.getElementById('sc-arena-btn').click(); }
  });
  await p.waitForTimeout(1200); await shot('tower');
  await p.evaluate(() => document.querySelector('#arena-body [data-ar="tips"]').click()); await p.waitForTimeout(700); await shot('triangle');
  await p.evaluate(() => document.getElementById('ct-close').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#arena-body [data-ar="fight"]').click()); await p.waitForTimeout(2200); await shot('matchup');
  await p.evaluate(() => { const r = document.querySelector('#arena-body .mx-row'); r.scrollIntoView({ block: 'center' }); r.click(); }); await p.waitForTimeout(600); await shot('tape');
  await b.close();
})();
