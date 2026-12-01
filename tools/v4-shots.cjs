// 4.0 preview shots: boots the app as a hunter with steps, sleep and a few wins, and walks the screens.
// node tools/v4-shots.cjs <outDir> [name,name] [--new] [--w=393] [--h=852]
const path = require('path');
const { chromium } = require('@playwright/test');
const args = process.argv.slice(2);
const OUT = args[0]; const only = args[1] && !args[1].startsWith('--') ? args[1].split(',') : null;
const opt = (k, d) => { const a = args.find((x) => x.startsWith('--' + k + '=')); return a ? Number(a.split('=')[1]) : d; };
const FRESH = args.includes('--new');
const PORT = process.env.PORT || 8090;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

function seed(a) {
  const css = '#aw-notice,#rh-sheet,#ascend-nudge,.ascn,.ascn-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
  const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
  inject(); document.addEventListener('DOMContentLoaded', inject);
  if (sessionStorage.getItem('__v4')) return; sessionStorage.setItem('__v4', '1');
  if (a.fresh) return;
  ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
    'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1'].forEach((k) => localStorage.setItem(k, '1'));
  const steps = {}, fl = {}, sl = {}, wo = {}, en = {}, comp = {};
  for (let i = 0; i < 40; i++) { steps[a.days[i]] = 5200 + ((i * 1777) % 6400); fl[a.days[i]] = (i * 3) % 11; sl[a.days[i]] = 6 + ((i * 7) % 25) / 10; if (i % 3 === 0) wo[a.days[i]] = 35; en[a.days[i]] = 240 + (i * 53) % 380; comp[a.days[i]] = ['r-a', 'r-b', 'r-c'].slice(0, 1 + (i % 3)); }
  localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'Hydrate', emoji: '', difficulty: 'easy', type: 'build', primaryStat: 'VIT', custom: true }, { id: 'r-b', name: 'Read', emoji: '', difficulty: 'medium', type: 'build', custom: true, primaryStat: 'INT' }, { id: 'r-c', name: 'Cold shower', emoji: '', difficulty: 'hard', type: 'build', custom: true, primaryStat: 'WILL' }]));
  localStorage.setItem('hb_completions', JSON.stringify(comp));
  localStorage.setItem('hb_points', String(a.points));
  localStorage.setItem('hb_perfect_streak', JSON.stringify({ count: 12, lastDate: a.days[1], prevCount: 11, prevLastDate: a.days[2] }));
  localStorage.setItem('hb_stats', JSON.stringify({ STR: { pts: 980 }, VIT: { pts: 1450 }, INT: { pts: 620 }, FOCUS: { pts: 1210 }, WILL: { pts: 840 }, WLT: { pts: 300 } }));
  localStorage.setItem('hb_class', JSON.stringify('VIT'));
  if (!a.bare) localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: steps, flights_daily: fl, sleep_hours_daily: sl, workout_daily: wo, energy_daily: en, lifetime_steps_total: 812000 }));
  localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
  localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
  localStorage.setItem('hb_souls', JSON.stringify({ balance: 2460, totalEarned: 9000, totalSpent: 6540, lastDailyBonusDate: '2999-01-01' }));
  localStorage.setItem('hb_daily_insight_last_shown', a.days[0]);
  const now = Date.now();
  const beaten = (n, ago) => ({ kill_count: n, streak: 0, engaged: false, last_defeated_at: new Date(now - ago * 3600e3).toISOString() });
  if (!a.bare) localStorage.setItem('hb_bosses', JSON.stringify({
    the_steel_wolf: beaten(31, 1), the_insomniac: beaten(12, 4), the_sweat_imp: beaten(20, 30), the_carouser: beaten(9, 50), the_glass_strider: beaten(14, 1),
    the_iron_warden: beaten(4, 90), the_dream_tyrant: beaten(6, 40), the_ember_glutton: beaten(3, 60),
    the_marathon_wraith: { kill_count: 5, streak: 0, engaged: true, engaged_at: new Date(now - 3 * 3600e3).toISOString(), hunt_started_at: now - 3 * 3600e3, hunt_expires_at: now + 21 * 3600e3 },
  }));
  if (a.wins) for (let i = 1; i < 13; i++) ['the_steel_wolf', 'the_carouser', 'the_glass_strider'].slice(0, 1 + (i % 3)).forEach((b) => localStorage.setItem('hb_kill_reward_' + b + '_' + a.days[i], '1'));
  if (a.v4seen) localStorage.setItem('hb_v4_letter', '1');
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: opt('w', 393), height: opt('h', 852) }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.addInitScript(seed, { fresh: FRESH, wins: args.includes('--wins'), bare: args.includes('--bare'), points: opt('points', 2350), days: Array.from({ length: 60 }, (_, i) => day(i)), v4seen: !args.includes('--letter') });
  await page.goto('http://localhost:' + PORT + '/');
  await page.waitForFunction(() => !!document.querySelector('#tab-habits'));
  if (!args.includes('--bare')) await page.evaluate(() => {
    const H = window.Health; if (!H) return;
    H.isAvailable = () => true; H.permissionStatus = () => 'granted'; H.hasReadPermission = () => true;
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); const t = t0.getTime();
    const today = { steps: 6240, flights: 5, kcal: 310, sleep: 7.3 };
    H.getStepsToday = async () => today.steps; H.getStepsBetween = async (s) => (Date.parse(s) >= t ? today.steps : today.steps + 21000);
    H.getFlightsClimbedToday = async () => today.flights; H.getFlightsClimbedBetween = async (s) => (Date.parse(s) >= t ? today.flights : today.flights + 14);
    H.getActiveEnergyBetween = async () => today.kcal;
    H.getStrengthWorkoutsBetween = async () => []; H.getAnyWorkoutsBetween = async () => [];
    H.getSleepLastNight = async () => ({ hours: today.sleep, totalHours: today.sleep, totalMinutes: today.sleep * 60 }); H.getAnyWorkoutsToday = async () => ({ totalMinutes: 25, count: 1, workouts: [] }); H.getStrengthWorkoutsToday = async () => null;
    H.getSleepBetween = async () => ({ byDate: {} });
  });
  await page.waitForTimeout(FRESH ? 2500 : 5200);
  const clear = async () => {   // tap through the celebrations
    for (let i = 0; i < 14; i++) {
      const on = await page.evaluate(() => { let e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); while (e && e !== document.body) { const c = getComputedStyle(e); if (c.position === 'fixed' && e.getBoundingClientRect().height > innerHeight * 0.8 && !e.classList.contains('tab-panel')) return true; e = e.parentElement; } return false; });
      if (!on) break;
      await page.mouse.click(opt('w', 393) / 2, opt('h', 852) / 2); await page.waitForTimeout(1300);
    }
  };
  if (!args.includes('--keep')) { await clear(); await page.waitForTimeout(700); await clear(); }
  const shot = async (n) => { await page.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot', n); };
  const tab = async (id) => { await page.evaluate((i) => document.getElementById(i).click(), id); await page.waitForTimeout(900); };
  const want = (n) => !only || only.includes(n);
  if (FRESH) { await shot('new-00'); await browser.close(); return; }
  for (const [n, id] of [['habits', 'tab-habits'], ['status', 'tab-profile'], ['coop', 'tab-quests'], ['items', 'tab-items'], ['social', 'tab-social']]) {
    if (!want(n)) continue;
    await tab(id);
    await shot(n);
    const h = await page.evaluate(() => { const p = document.querySelector('.tab-panel:not(.hidden)'); const s = p && p.scrollHeight > p.clientHeight ? p : document.scrollingElement; return [s.scrollHeight, s.clientHeight]; });
    for (let i = 1; i <= Math.min(5, Math.floor(h[0] / h[1])); i++) {
      await page.evaluate((k) => { const p = document.querySelector('.tab-panel:not(.hidden)'); const s = p && p.scrollHeight > p.clientHeight ? p : document.scrollingElement; s.scrollTop = k * s.clientHeight * 0.85; window.scrollTo(0, k * innerHeight * 0.85); }, i);
      await page.waitForTimeout(350); await shot(n + '-' + i);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  if (only && only.includes('letter')) { await page.evaluate(() => window.__v4Letter()); await page.waitForTimeout(700); await shot('letter'); await page.evaluate(() => { const e = document.getElementById('v4-letter'); if (e) e.remove(); }); }
  if (only && only.includes('brief')) { await tab('tab-habits'); await page.evaluate(() => { const b = document.querySelector('[data-vows-brief]'); if (b) b.click(); }); await page.waitForTimeout(3000); await shot('brief'); }
  if (only && only.includes('statsheet')) { await tab('tab-profile'); await page.evaluate(() => document.querySelector('#sc-radar-wrap [data-statid="DEFENSE"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await page.waitForTimeout(900); await shot('statsheet'); await page.evaluate(() => { const c = document.getElementById('stat-detail-close'); if (c) c.click(); }); await page.waitForTimeout(500); }
  if (only && only.includes('more')) {
    await page.evaluate(() => document.getElementById('settings-btn').click()); await page.waitForTimeout(900);
    await page.evaluate(() => document.querySelectorAll('#settings-sheet .settings-collapsible-toggle').forEach((b, i) => { if (/reminders|health|sound/.test(b.getAttribute('data-collapsible') || '')) b.click(); })); await page.waitForTimeout(900);
    await shot('settings'); await page.evaluate(() => { const b = document.getElementById('settings-sheet'); const s = b.querySelector('.settings-sheet-body, .settings-body') || b; s.scrollTop = 620; }); await page.waitForTimeout(400); await shot('settings-1');
    await page.evaluate(() => document.getElementById('settings-close').click()); await page.waitForTimeout(700);
    await tab('tab-profile'); await page.evaluate(() => { const c = document.querySelector('.sc-hero-class'); if (c) c.click(); }); await page.waitForTimeout(900); await shot('class');
    await page.keyboard.press('Escape'); await page.evaluate(() => { document.querySelectorAll('[id$="-overlay"],[id$="-sheet"]').forEach((e) => { if (/class/.test(e.id)) e.classList.add('hidden'); }); }); await page.waitForTimeout(400);
    await page.evaluate(() => { try { window.openCardDetailModal ? window.openCardDetailModal('steelsole_boots') : 0; } catch (e) {} }); await page.waitForTimeout(900); await shot('relic');
  }
  if (only && only.includes('win')) {
    await page.evaluate(() => { const c = document.querySelector('#rh-sheet [data-rh-close]'); if (c) c.click(); }); await page.waitForTimeout(900);
    const ev = (id, name, rank, xp, souls, k) => page.evaluate((a) => window.__queueBossResult({ bossId: a[0], bossName: a[1], rank: a[2], kill_count: a[5], conditionLabel: 'Walk 4,000 steps', souls: a[4], xp: a[3], drop: null }), [id, name, rank, xp, souls, k]);
    await ev('the_marathon_wraith', 'The Marathon Wraith', 'C', 30, 200, 99); await page.waitForTimeout(5200); await shot('win'); await page.waitForTimeout(5000); await shot('win-late'); await page.mouse.click(196, 800); await page.waitForTimeout(1500);
  }
  if (want('ledger')) {
    await tab('tab-habits');
    for (const [k, i] of [['week', 0], ['month', 1], ['year', 2], ['marks', 3]]) {
      await page.evaluate(() => document.querySelector('[data-vows-view="ledger"]').click()); await page.waitForTimeout(500);
      await page.evaluate((n) => { const b = document.querySelectorAll('.hg-view-tab')[n]; if (b) b.click(); window.scrollTo(0, 0); }, i); await page.waitForTimeout(700);
      await shot('ledger-' + k);
    }
    await page.evaluate(() => document.querySelector('[data-vows-view="todo"]').click()); await page.waitForTimeout(600); await shot('todo');
  }
  await browser.close();
})();
