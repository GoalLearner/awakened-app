/**
 * Awakened 4.0 -- habits are off; the game runs on boss wins.
 *
 * Owner, 2026-12-01: "what if you get XP for completing dungeons", "I will say just switch it off for now", "start of
 * version 4.0". Rank XP, stats and the streak come from wins (payWin); the second tab is Hunts; everyone keeps everything.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });   // the switch and the letter are what is tested here

const key = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const beaten = (n: number, hoursAgo: number) => ({ kill_count: n, streak: 0, engaged: false, last_defeated_at: new Date(Date.now() - hoursAgo * 3600e3).toISOString() });

async function boot(page: Page, extra: Record<string, string> = {}, opts: { letter?: boolean; steps?: number; habitsOn?: boolean } = {}) {
  await page.addInitScript(([ls, letter, on]) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#rh-sheet,#rh-scrim{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__v4')) return; sessionStorage.setItem('__v4', '1');
    { const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'Hydrate', emoji: '', difficulty: 'easy', type: 'build', primaryStat: 'VIT' }, { id: 'r-b', name: 'Read', emoji: '', difficulty: 'hard', type: 'build', custom: true, primaryStat: 'INT' }]));
    localStorage.setItem('hb_completions', JSON.stringify({ '2026-06-01': ['r-a'], '2026-06-02': ['r-a', 'r-b'] }));
    localStorage.setItem('hb_points', '0');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 500, totalEarned: 500, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    if (!letter) localStorage.setItem('hb_v4_letter', '1');
    if (on) localStorage.setItem('aw_habits_on', '1');
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [extra, !!opts.letter, !!opts.habitsOn] as [Record<string, string>, boolean, boolean]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).Health);
  await page.waitForTimeout(700);
}
const ls = (page: Page, k: string) => page.evaluate((x) => { try { return JSON.parse(localStorage.getItem(x)!); } catch (_) { return localStorage.getItem(x); } }, k);
const pts = (page: Page) => page.evaluate(() => { (window as any).__v4.settle(); return Number(localStorage.getItem('hb_points')); });
const win = (page: Page, kind: string, id: string, rank: string, day = '', share: number | null = kind === 'raid' ? 1 : null) => page.evaluate((a) => (window as any).__v4.payWin(...a), [kind, id, rank, day, share] as any);   // a raid: 1 = did something (W1515)
const statPts = async (page: Page) => { const s = await ls(page, 'hb_stats'); return Object.fromEntries(['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'].map((k) => [k, (s[k] && s[k].pts) || 0])); };
// the marks a new stat level and a first class add are not what is tested here
const V4 = { hb_v4: '{"at":1,"fresh":1}' };   // the switch has run: what a test seeds is what the hunter has
const NOBONUS = { hb_stat_bonuses: JSON.stringify(['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'].flatMap((s) => [5, 10, 15, 20].map((l) => s + '_' + l))) };

test.describe('a win pays', () => {
  test('by the boss\'s rank against the hunter\'s, and a day of solo and co-op wins pays 100', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '40000' });
    expect(await win(page, 'daily', 'the_worldspine', 'S')).toBe(25);                // a boss of your own rank: 25, so four fill the day
    expect(await win(page, 'daily', 'the_calorie_colossus', 'S')).toBe(25);
    expect(await win(page, 'daily', 'erebus_the_shadow_sovereign', 'S')).toBe(25);
    expect(await win(page, 'daily', 'the_horizon_eater', 'S')).toBe(25);
    expect(await win(page, 'daily', 'x', 'S')).toBe(0);                               // the day's 100 is paid
    expect(await win(page, 'weekly', 'the_seventh_night', 'S')).toBe(100);           // weekly: its own table, 100 at S, and no day's cap (W1513, was 225)
    expect(await win(page, 'raid', 'the_grinning_god', 'S')).toBe(100);             // W1515 — every won raid: 100 (was 300, once a month)
    expect(await win(page, 'worldgate', 'worldgate', '')).toBe(50);
    expect(await pts(page)).toBe(52000 + 100 + 100 + 100 + 50);
  });
  test('a boss that takes days pays on top of the 100, solo or co-op; a one-day co-op boss counts toward it', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '40000' });   // S
    for (const id of ['the_worldspine', 'the_calorie_colossus', 'c', 'd']) expect(await win(page, 'daily', id, 'S')).toBe(25);   // the day's 100 is full
    expect(await win(page, 'multi', 'erebus_the_shadow_sovereign', 'S')).toBe(75);   // a solo boss that takes days: on top, in full
    expect(await page.evaluate(() => (window as any).__v4.payWin('multi', 'the_cloven_titan', 'A', '', 0.5))).toBe(15);   // a 48-hour co-op boss: on top (an A boss pays an S hunter 30, split evenly)
    expect(await page.evaluate(() => (window as any).__v4.payWin('coop', 'the_coursing_dread', 'C', '', 0.5))).toBe(0);   // a one-day co-op boss: the 100 is full
    expect(await page.evaluate(() => [(window as any).__coopMultiDay({ boss_id: 'the_cloven_titan' }), (window as any).__coopMultiDay({ boss_id: 'the_unresting_march' }), (window as any).__coopMultiDay({ boss_id: 'the_sleepless_crown' }), (window as any).__coopMultiDay({ boss_id: 'the_twin_maw' }), (window as any).__coopMultiDay({ boss_id: 'the_coursing_dread' })])).toEqual([true, true, true, false, false]);
    expect((await ls(page, 'hb_win_ledger'))[key(0)]).toMatchObject({ raw: 100 });
  });
  test('in co-op, the share that was done; with nothing done, no XP and no day won', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '1000' });   // C
    const pay = (share: number, id = 'the_threefold_court') => page.evaluate((a) => (window as any).__v4.payWin('coop', a[1], 'C', '', a[0]), [share, id] as [number, string]);
    expect(await pay(0)).toBe(0);
    expect(await ls(page, 'hb_win_days')).toBe(null);
    expect(await pts(page)).toBe(1750);   // the 1,000 at boot, on the new tiers (W1575)
    expect([await pay(9091 / 13545), await pay(4238 / 13545, 'b'), await pay(216 / 13545, 'c')]).toEqual([17, 8, 1]);   // of 25: a C boss for a C hunter
    expect(await pts(page)).toBe(1776);
    expect((await ls(page, 'hb_win_days'))[key(0)]).toBe(3);
    const share = (me: object, party: object[], extra: object = {}) => page.evaluate((a) => (window as any).__coopMyShare(a), { id: 'i', boss_id: 'the_threefold_court', role: 'partner2', challenger: party[0], partner: party[1], partner2: me, goal_steps: 12000, ...extra });
    expect(await share({ steps: 216 }, [{ steps: 4238, alias: 'a' }, { steps: 9091, alias: 'b' }])).toBeCloseTo(216 / 13545, 5);
    expect(await share({ steps: 0 }, [{ steps: 4238, alias: 'a' }, { steps: 9091, alias: 'b' }])).toBe(0);
    expect(await share({ steps: 4000, flights: 0 }, [{ steps: 4000, flights: 6, alias: 'a' }], { boss_id: 'the_gaunt_wardens', role: 'challenger', challenger: { steps: 4000, flights: 0 }, partner: { steps: 4000, flights: 6, alias: 'a' }, partner2: null, goal_steps: 8000, goal_flights: 6 })).toBeCloseTo(0.25, 5);   // half the steps, none of the flights
    expect(await share({}, [{ alias: 'a' }, { alias: 'b' }], { role: 'challenger' })).toBeCloseTo(1 / 3, 5);   // nobody's numbers known
  });
  test('the catch-up pays the share the co-op history kept', async ({ page }) => {
    const row = (id: string, share: number | null, boss = 'the_coursing_dread') => ({ id, boss_id: boss, result: 'win', ts: Date.now() - 50 * 3600e3, partners: ['a'], contrib: share == null ? null : [{ alias: 'You', me: true, val: 1, share }, { alias: 'a', me: false, val: 1, share: 100 - share }] });
    await boot(page, { ...NOBONUS, hb_points: '1000', hb_coop_history: JSON.stringify([row('a', 70), row('b', 0), row('c', null)]) });
    expect(await ls(page, 'hb_v4')).toMatchObject({ wins: 2, xp: 18 });   // one boss, one day: its best (70% of 25)
  });
  test('thirty kills of one co-op boss pay for one, the best; the day stops at 100; another day has its own', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '1000' });   // C
    const co = (id: string, share: number, day = '') => win(page, 'coop', id, 'C', day, share);
    expect([await co('the_coursing_dread', 0.3), await co('the_coursing_dread', 0.02), await co('the_coursing_dread', 0.67)]).toEqual([8, 0, 9]);
    for (let i = 0; i < 30; i++) expect(await co('the_coursing_dread', 0.5)).toBe(0);
    expect(await co('the_threefold_court', 1)).toBe(25);                      // another boss is its own
    let solo = 0; for (let i = 0; i < 6; i++) solo += await win(page, 'daily', 'x' + i, 'C');
    expect(solo).toBe(58);                                                    // 17 + 25 + 58 = 100
    expect(await win(page, 'weekly', 'w', 'C')).toBe(45);                     // outside it (W1513 — a C week's boss: 45, was 90)
    expect(await win(page, 'multi', 'the_patient_flame', 'C')).toBe(30);      // a boss of two days: outside it too
    expect(await win(page, 'daily', 'late', 'C', key(2))).toBe(25);           // won two days ago, claimed now
    expect(await co('the_coursing_dread', 1, key(1))).toBe(25);
    expect(await pts(page)).toBe(1750 + 100 + 45 + 30 + 50);
    expect((await ls(page, 'hb_win_days'))[key(0)]).toBe(42);
    await page.locator('#tab-habits').dispatchEvent('click');
    await expect(page.locator('[data-hx-xp]')).toHaveText('175');   // the header counts it all: the 100 and the 75 outside it (owner 2026-12-05; W1513, a C week's boss 45)
  });
  test('every won raid pays 100, a hunter who did nothing gets nothing', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '1000' });
    const raid = (share: number, day = '') => win(page, 'raid', 'the_grinning_god', 'S', day, share);
    // W1515 — owner 2026-12-10: "raid's should always pay 100 xp instead of once per month". Every won raid pays 100; nothing done, nothing paid
    expect([await raid(1), await raid(1), await raid(1), await raid(0)]).toEqual([100, 100, 100, 0]);
    expect(await raid(1, key(40))).toBe(100);
    expect(await pts(page)).toBe(1750 + 400);
  });
  test('the fortnight before the update pays 300 at most', async ({ page }) => {
    const past: Record<string, string> = {};
    for (let i = 0; i < 12; i++) ['the_steel_wolf', 'the_carouser', 'the_insomniac', 'the_sweat_imp', 'the_glass_strider'].forEach((b) => { past['hb_kill_reward_' + b + '_' + key(i)] = '1'; });
    await boot(page, { ...NOBONUS, ...past, hb_points: '60' });
    expect(await ls(page, 'hb_v4')).toMatchObject({ wins: 60, xp: 300 });
    expect(await pts(page)).toBe(360);
  });
  test('a day\'s boss: 10 more for each rank above the hunter, less for one they have outgrown', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '3000' });   // B
    expect(await win(page, 'daily', 'a', 'B')).toBe(25);
    expect(await win(page, 'daily', 'b', 'C')).toBe(13);
    expect(await win(page, 'daily', 'c', 'D')).toBe(7);
    expect(await win(page, 'daily', 'd', 'E')).toBe(3);
    expect(await win(page, 'daily', 'e', 'A', key(1))).toBe(35);   // another day's 100
    expect(await win(page, 'daily', 'f', 'S', key(1))).toBe(45);
    expect(await win(page, 'multi', 'the_patient_flame', 'C')).toBe(15);   // a boss of days pays by its own rank: C's 30, half for a B hunter
  });
  test('every win trains all three, the pick the most, and nothing to Wealth', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '40000' });
    const zero = { STR: 0, VIT: 0, INT: 0, FOCUS: 0, WILL: 0, WLT: 0 };
    expect(await statPts(page)).toEqual(zero);
    await page.evaluate(() => (window as any).__v4.train('defense'));
    await win(page, 'raid', 'the_grinning_god', 'S');   // 100 (W1513, was 300): all of it trains (W1575): 50 to Defense, and 16.67 to each of the three
    expect(await statPts(page)).toEqual({ ...zero, STR: 16, INT: 66, VIT: 66, FOCUS: 16, WILL: 16 });
    await page.evaluate(() => (window as any).__v4.train('balanced'));
    await win(page, 'raid', 'the_grinning_god', 'S', key(40));   // another month's, Balanced: 33.33 to each; the parts of a point wait
    expect(await statPts(page)).toEqual({ STR: 50, VIT: 100, INT: 100, FOCUS: 50, WILL: 50, WLT: 0 });
    await win(page, 'worldgate', 'worldgate', '');        // 50: 16.67 to each; the parts of a point wait
    expect(await statPts(page)).toEqual({ STR: 66, VIT: 116, INT: 116, FOCUS: 66, WILL: 66, WLT: 0 });
    await win(page, 'worldgate', 'worldgate', '');
    expect(await statPts(page)).toEqual({ STR: 83, VIT: 133, INT: 133, FOCUS: 83, WILL: 83, WLT: 0 });
    expect(await page.evaluate(() => (window as any).__v4.train('nonsense'))).toBe(false);
  });
  test('W1538: a part at 20 passes its share to the other part, so Speed climbs at full speed', async ({ page }) => {
    // The owner's stats on 2026-12-12: WILL at 20 (with XP past it), FOCUS still growing, Speed 19.
    const st = { STR: { pts: 3956 }, VIT: { pts: 4488 }, INT: { pts: 3353 }, FOCUS: { pts: 5156 }, WILL: { pts: 6650, over: 494 }, WLT: { pts: 2376 } };
    await boot(page, { ...NOBONUS, hb_points: '40000', hb_stats: JSON.stringify(st) });
    await page.evaluate(() => (window as any).__v4.train('balanced'));
    await win(page, 'raid', 'the_grinning_god', 'S');   // 100: 33.33 to each style; Speed's two shares both go to FOCUS
    const s = await ls(page, 'hb_stats');
    expect(s.FOCUS.pts).toBe(5156 + 66);
    expect(s.WILL).toEqual({ pts: 6650, over: 494 });   // nothing more lands where Speed's level cannot see it
    expect([s.STR.pts, s.INT.pts, s.VIT.pts]).toEqual([3956 + 33, 3353 + 33, 4488 + 33]);
  });
  test('a real hunt pays once: the Wolf, from the steps to the strike', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_stats: JSON.stringify({ STR: { pts: 0 }, VIT: { pts: 0 }, INT: { pts: 0 }, FOCUS: { pts: 0 }, WILL: { pts: 0 }, WLT: { pts: 6650 } }) });   // Wealth 20, from before 4.0
    await page.evaluate(() => { const H = (window as any).Health; H.isAvailable = () => true; H.permissionStatus = () => 'granted'; const t0 = new Date(); t0.setHours(0, 0, 0, 0);
      H.getStepsToday = async () => 2600; H.getStepsBetween = async (s: string) => (Date.parse(s) >= t0.getTime() ? 2600 : 0);
      for (const z of ['getFlightsClimbedToday', 'getFlightsClimbedBetween', 'getActiveEnergyBetween']) H[z] = async () => 0;
      for (const z of ['getStrengthWorkoutsBetween', 'getAnyWorkoutsBetween']) H[z] = async () => []; for (const z of ['getSleepLastNight', 'getAnyWorkoutsToday', 'getStrengthWorkoutsToday']) H[z] = async () => null; H.getSleepBetween = async () => ({ byDate: {} }); });
    await page.locator('#tab-habits').dispatchEvent('click');
    await page.evaluate(() => (window as any).__readyHunt.scan());
    const offers: string[] = await page.evaluate(() => (window as any).__readyHunt.offers());
    const before = await pts(page);
    expect(offers).toContain('the_steel_wolf');
    await page.locator('[data-hx-strike="the_steel_wolf"]').first().dispatchEvent('click');   // the Wolf glows on the Hunts tab: tap it
    await expect.poll(async () => (await pts(page)) - before, { timeout: 12_000 }).toBe(25);
    await page.evaluate(() => (window as any).__readyHunt.scan());
    await page.waitForTimeout(1500);
    expect((await pts(page)) - before).toBe(25);
    expect((await ls(page, 'hb_win_days'))[key(0)]).toBe(1);
    const rows = (await ls(page, 'hb_souls_ledger')) || [];
    expect(rows.some((r: { type: string }) => r.type === 'boss_kill')).toBe(true);
    expect(rows.filter((r: { type: string }) => r.type === 'wlt_bonus_kill')).toEqual([]);   // 4.0 has no Merchant bonus
  });
});

test.describe('what a win raises', () => {
  test('a new rank, on its own screen, with the days played', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '95', hb_win_days: JSON.stringify({ [key(1)]: 1, [key(2)]: 1 }) });
    await win(page, 'daily', 'the_steel_wolf', 'E');
    await expect(page.locator('#rankup-screen')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('#rankup-screen')).toContainText('D');
    expect(await page.evaluate(() => Number(localStorage.getItem('hb_points')))).toBe(120);
  });
  test('a level, under the name of its style', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '40000', hb_class: 'STR', hb_stats: JSON.stringify({ STR: { pts: 95 }, VIT: { pts: 0 }, INT: { pts: 0 }, FOCUS: { pts: 0 }, WILL: { pts: 0 }, WLT: { pts: 0 } }) });
    await page.evaluate(() => (window as any).__v4.train('strength'));
    await win(page, 'daily', 'the_worldspine', 'S');
    await expect(page.locator('#statup-ov.statup-ov--on')).toContainText(/Level up\s*Strength/, { timeout: 8000 });   // the card itself
  });
  test('the first stat to level 5 awakens its class, and a class never moves', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '40000', hb_class: 'CIVILIAN', hb_stats: JSON.stringify({ STR: { pts: 0 }, VIT: { pts: 0 }, INT: { pts: 0 }, FOCUS: { pts: 95 }, WILL: { pts: 95 }, WLT: { pts: 0 } }) });   // a 25 XP win trains Speed 8
    await page.evaluate(() => (window as any).__v4.train('speed'));
    await win(page, 'daily', 'the_worldspine', 'S');
    await page.evaluate(() => (window as any).__v4.settle());
    await expect.poll(() => page.evaluate(() => localStorage.getItem('hb_class')), { timeout: 8000 }).toContain('FOCUS');   // the Assassin
    await page.evaluate(() => (window as any).__v4.train('strength'));
    for (let i = 0; i < 8; i++) await win(page, 'weekly', 'w' + i, 'S');
    await page.evaluate(() => (window as any).__v4.settle());
    expect(await page.evaluate(() => localStorage.getItem('hb_class'))).toContain('FOCUS');
  });
});

test.describe('new hunters', () => {
  test('W1578: no path to choose; the Ascent leads to the last question, the hunter trains Balanced, and nothing is owed', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => !!(window as any).__ob);
    expect(await page.evaluate(() => (window as any).__ob.order)).not.toContain('vow');
    await page.evaluate(() => (window as any).__ob.go('ascent'));
    await page.locator('#cn-ascentNext').dispatchEvent('click');
    await expect(page.locator('#cn-srcCont')).toBeVisible({ timeout: 8000 });
    await page.locator('.ob4-s-source [data-v="search"] .ob4-src-lab').dispatchEvent('click'); await page.locator('#cn-srcCont').dispatchEvent('click');
    await expect(page.locator('.ob4-s-goal')).toHaveClass(/is-on/, { timeout: 8_000 }); await page.locator('#cn-goalSet').dispatchEvent('click');   // W1708 — the daily goal is last
    await page.waitForTimeout(6000);
    await page.evaluate(() => { const b = document.getElementById('notif-explain-enable'); if (b) b.click(); });
    await expect.poll(() => page.evaluate(() => localStorage.getItem('hb_v4')), { timeout: 12_000 }).toContain('"fresh":1');
    expect(await page.evaluate(() => [(window as any).__v4.training(), localStorage.getItem('hb_habits')])).toEqual(['balanced', '[]']);
    await expect(page.locator('#v4-letter')).toHaveCount(0);
  });
});

test.describe('the switch, once, for a hunter who was here before 4.0', () => {
  // what a phone that played 3.0 holds: the paid day of each solo win, and the co-op history
  const PAST = {
    ['hb_kill_reward_the_steel_wolf_' + key(0)]: '1', ['hb_kill_reward_the_glass_strider_' + key(1)]: '1', ['hb_kill_reward_the_steel_wolf_' + key(20)]: '1',
    hb_coop_history: JSON.stringify([{ id: 'x1', boss_id: 'the_twin_maw', result: 'win', ts: Date.now() - 50 * 3600e3 }, { id: 'x2', boss_id: 'the_twin_maw', result: 'loss', ts: Date.now() - 60 * 3600e3 }]),
  };
  test('the last 14 days of wins are paid once, and never again', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...PAST });
    expect(await ls(page, 'hb_v4')).toMatchObject({ wins: 3, xp: 73 });   // 13 (half of the duo, E) + 35 (D, a rank above) + 25
    const p = await pts(page);
    expect(p).toBe(73);
    await page.reload(); await page.waitForFunction(() => !!(window as any).__v4); await page.waitForTimeout(1500);
    expect(await pts(page)).toBe(p);
    expect(await page.evaluate(() => (window as any).__v4.sw())).toBe(false);
  });
  const KEPT = JSON.stringify({ STR: { pts: 980 }, VIT: { pts: 450 }, INT: { pts: 6650, over: 1200 }, FOCUS: { pts: 210 }, WILL: { pts: 840 }, WLT: { pts: 300 } });
  for (const [had, rank, now] of [[99, 'E', 99], [100, 'D', 100], [600, 'C', 1200], [2999, 'C', 4499], [3000, 'B', 4500], [7000, 'A', 9000], [12000, 'S', 16000], [36000, 'S+', 48000]] as [number, string, number][]) test('a hunter keeps their rank, levels and class, and their place on the new tiers (W1575): ' + had + ' XP, ' + rank, async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: String(had), hb_stats: KEPT, hb_class: 'WILL' });
    const read = () => page.evaluate(() => ({ pts: Number(localStorage.getItem('hb_points')), rank: (window as any).__v4Rank(), stats: JSON.parse(localStorage.getItem('hb_stats')!), cls: localStorage.getItem('hb_class') }));
    const want = { pts: now, rank, cls: expect.stringContaining('WILL'), stats: JSON.parse(KEPT) };
    expect(await read()).toMatchObject(want);
    await page.reload(); await page.waitForFunction(() => !!(window as any).__v4); await page.waitForTimeout(900);
    expect(await read()).toMatchObject(want);
  });
  test('the letter says it, and is read once', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...PAST }, { letter: true });
    const l = page.locator('#v4-letter');
    await expect(l).toBeVisible({ timeout: 8000 });
    await expect(l).toContainText('You keep everything.');
    await expect(l).toContainText('3 wins, 73 XP');
    await l.locator('[data-train="speed"]').click();
    await l.locator('.v4l-go').click();
    await expect(l).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__v4.training())).toBe('speed');
    await page.reload(); await page.waitForFunction(() => !!(window as any).__v4); await page.waitForTimeout(2500);
    await expect(l).toHaveCount(0);
  });
  test('rank, XP, stats, souls and habits are what they were', async ({ page }) => {
    const st = JSON.stringify({ STR: { pts: 3777 }, VIT: { pts: 4309 }, INT: { pts: 3174 }, FOCUS: { pts: 4977 }, WILL: { pts: 6650, over: 315 }, WLT: { pts: 2296 } });
    await boot(page, { ...NOBONUS, hb_points: '34796', hb_stats: st, hb_class: 'WILL' });
    expect(await pts(page)).toBe(46395);   // 34,796 is 95% through S, and so is 46,395 on the new tiers (W1575)
    expect(await ls(page, 'hb_stats')).toEqual(JSON.parse(st));
    expect((await ls(page, 'hb_souls')).balance).toBeGreaterThanOrEqual(500);
    expect((await ls(page, 'hb_habits')).length).toBe(2);
    expect(Object.keys(await ls(page, 'hb_completions')).length).toBe(2);
    expect(await page.evaluate(() => localStorage.getItem('hb_class'))).toContain('WILL');
  });
  test('a hunter who begins in 4.0 has nothing to catch up and no letter', async ({ page }) => {
    await boot(page, { hb_v4: JSON.stringify({ at: 1, fresh: 1 }), ...PAST }, { letter: true });
    await page.waitForTimeout(2500);
    expect(await pts(page)).toBe(0);
    await expect(page.locator('#v4-letter')).toHaveCount(0);
  });
  test('what the switch writes rides the cloud save', async ({ page }) => {
    await boot(page, NOBONUS);
    const src = await page.evaluate(async () => (await fetch('/app.js')).text());
    for (const k of ['hb_training', 'hb_train_carry', 'hb_win_days', 'hb_win_ledger', 'hb_day_streak_seed', 'hb_day_streak_best', 'hb_day_streak_paid', 'hb_v4', 'hb_v4_letter']) expect(src, k).toContain("'" + k + "'");
  });
});

test.describe('the switch, where it could go wrong', () => {
  test('today\'s caught-up wins use today\'s cap, and the habits\' XP of that day does not', async ({ page }) => {
    const paid = Object.fromEntries(['the_steel_wolf', 'the_insomniac', 'the_carouser', 'the_sweat_imp', 'the_glass_strider'].map((b) => ['hb_kill_reward_' + b + '_' + key(0), '1']));
    await boot(page, { ...NOBONUS, ...paid, hb_points: '0', hb_day_xp_ledger: JSON.stringify({ date: key(0), raw: 700 }) });
    expect(await ls(page, 'hb_v4')).toMatchObject({ wins: 5, xp: 100 });   // five day's bosses pay more than 100: the day's cap holds, the habits' 700 is not in it
    expect((await ls(page, 'hb_win_ledger'))[key(0)].raw).toBe(100);
  });
  test('an onboarding cut short is not a hunter from before', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_completions: '{}', hb_habits: '[]', hb_points: '15' }, { letter: true });
    await page.waitForTimeout(2200);
    expect(await ls(page, 'hb_v4')).toBe(null);
    await expect(page.locator('#v4-letter')).toHaveCount(0);
  });
  for (const tz of ['Australia/Sydney', 'Pacific/Honolulu', 'Europe/London']) test.describe(tz, () => {
    test.use({ timezoneId: tz });
    test('a Perfect Day streak alive on the Pacific day carries over', async ({ page }) => {
      const pt = (n: number) => new Date(Date.now() - n * 86400e3).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
      await boot(page, { ...NOBONUS, hb_perfect_streak: JSON.stringify({ count: 40, lastDate: pt(1), prevCount: 39, prevLastDate: pt(2) }) });
      expect(await page.evaluate(() => (window as any).__v4.dayStreak().count)).toBe(40);
    });
  });
  test('no Friday popup, and the note for tomorrow is set on a day already won', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_win_days: JSON.stringify({ [key(0)]: 1, [key(1)]: 1, [key(2)]: 1 }) });
    const n = await page.evaluate(() => (window as any).__v4.note());
    expect(n.title).toBe('Keep your 3 day streak');
    expect(new Date(n.at).getDate()).not.toBe(new Date().getDate());
  });
});

test.describe('the day streak', () => {
  const days = (...n: number[]) => JSON.stringify(Object.fromEntries(n.map((x) => [key(x), 1])));
  const streak = (page: Page) => page.evaluate(() => (window as any).__v4.dayStreak());
  test('days with a win, back from today; today is still to play for', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_win_days: days(0, 1, 2) });
    expect(await streak(page)).toMatchObject({ count: 3, today: true });
    await page.evaluate((v) => localStorage.setItem('hb_win_days', v), days(1, 2, 3));
    expect(await streak(page)).toMatchObject({ count: 3, today: false });
  });
  test('one day off a week, not two', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_win_days: days(0) });
    const n = await page.evaluate(() => {
      // a fixed run: a day off in each of two different weeks holds, two in one week end it
      const k = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const at = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return d; };
      const put = (off: number[]) => { const m: Record<string, number> = {}; for (let i = 0; i < 20; i++) if (off.indexOf(i) < 0) m[k(at(i))] = 1; localStorage.setItem('hb_win_days', JSON.stringify(m)); return (window as any).__v4.dayStreak().count; };
      const sat = (new Date().getDay() + 1) % 7 || 7;            // days back to the last Saturday
      const oneEach = put([sat, sat + 7]);                        // one in each of two weeks
      const two = put([sat, sat - 0 + 1]);                        // two in one week
      return { oneEach, two, sat };
    });
    expect(n.oneEach).toBe(18);
    expect(n.two).toBe(n.sat);
  });
  test('Perfect Days from before carry over and count on', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_perfect_streak: JSON.stringify({ count: 66, lastDate: key(1), prevCount: 65, prevLastDate: key(2) }) });
    expect(await streak(page)).toMatchObject({ count: 66, best: 66 });
    await win(page, 'daily', 'the_steel_wolf', 'E');
    expect(await streak(page)).toMatchObject({ count: 67, best: 67, today: true });
    expect((await ls(page, 'hb_souls')).balance).toBeLessThan(800);   // 30 days was reached before: nothing is paid for it now
  });
  test('thirty days pay 300 souls, once', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_win_days: days(...Array.from({ length: 29 }, (_, i) => i + 1)) });
    const before = (await ls(page, 'hb_souls')).balance;
    await win(page, 'daily', 'the_steel_wolf', 'E');
    expect((await ls(page, 'hb_souls')).balance - before).toBe(300);
    await win(page, 'daily', 'the_insomniac', 'E');
    expect((await ls(page, 'hb_souls')).balance - before).toBe(300);
  });
  // owner 2026-12-01: "every 7th day streak deserves a bonus xp. Throw in 30 day streaks as well"
  const run = (n: number) => days(...Array.from({ length: n }, (_, i) => i + 1));   // the n days before today
  test('every 7th day pays 25 XP on top of the day, once', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(13) });
    const p0 = await pts(page);
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 14
    expect((await pts(page)) - p0).toBe(a + 25);
    expect((await ls(page, 'hb_win_ledger'))[key(0)]).toMatchObject({ top: 25 });
    const b = await win(page, 'daily', 'the_insomniac', 'E');     // day 14 still: one win counts the day, a second adds nothing
    expect((await pts(page)) - p0).toBe(a + b + 25);
    expect(await streak(page)).toMatchObject({ count: 14 });
  });
  test('every 30th pays 100, and its souls', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(29) });
    const p0 = await pts(page), s0 = (await ls(page, 'hb_souls')).balance;
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 30
    expect((await pts(page)) - p0).toBe(a + 100);
    expect((await ls(page, 'hb_souls')).balance - s0).toBe(300);
  });
  test('day 210 is a 7th and a 30th: one bonus, the 100', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(209) });
    const p1 = await pts(page);
    const c = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 210
    expect((await pts(page)) - p1).toBe(c + 100);
  });
  test('a streak that rises by several days at once (wins found late) pays one bonus, its best', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(29), hb_day_streak_xp: JSON.stringify({ last: 12 }) });
    const p0 = await pts(page);
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // 12 to 30: past 14, 21, 28 and 30
    expect((await pts(page)) - p0).toBe(a + 100);
    const pops = await page.evaluate(() => document.querySelectorAll('#ach-popup').length);
    expect(pops).toBeLessThanOrEqual(1);
  });
  test('never two streak bonuses on one day', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(13), hb_day_streak_xp: JSON.stringify({ last: 13, on: key(0) }) });
    const p0 = await pts(page);
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 14, but a bonus was paid today already
    expect((await pts(page)) - p0).toBe(a);
  });
  test('a streak from before the update is not paid back; its marks from here on are', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '1000', hb_perfect_streak: JSON.stringify({ count: 69, lastDate: key(1), prevCount: 68, prevLastDate: key(2) }) });
    expect(await streak(page)).toMatchObject({ count: 69 });
    const p0 = await pts(page);
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 70: ten weeks, two months and more behind it, none paid back
    expect((await pts(page)) - p0).toBe(a + 25);
  });
  test('a streak that broke and is built again pays its marks again', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(6), hb_day_streak_xp: JSON.stringify({ last: 40 }) });
    const p0 = await pts(page);
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 7 of the new one
    expect((await pts(page)) - p0).toBe(a + 25);
  });
  test('a phone restored from a backup made before this pays nothing back', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_win_days: run(2) });
    await page.evaluate((v) => { localStorage.setItem('hb_win_days', v); localStorage.removeItem('hb_day_streak_xp'); }, run(20));   // what the restore leaves
    const p0 = await pts(page);
    const a = await win(page, 'daily', 'the_steel_wolf', 'E');   // day 21: three weeks, none of them paid
    expect((await pts(page)) - p0).toBe(a);
    expect(await ls(page, 'hb_day_streak_xp')).toMatchObject({ last: 21 });
  });
});

test.describe('the Hunts tab', () => {
  // written before the Holiday Gate opened: its two bosses stand on the steps and flights roads while it runs
  test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as any).__holidayOff = true; }); });
  const LB = (steps: number) => JSON.stringify({ steps_daily: { [key(0)]: steps, [key(1)]: 5000 }, flights_daily: { [key(0)]: 5 }, energy_daily: { [key(0)]: 160 }, sleep_hours_daily: { [key(0)]: 7.2 }, workout_daily: {} });
  const onTab = (page: Page) => page.locator('#tab-habits').dispatchEvent('click');
  // Apple Health, as a phone that walked `steps` today (and climbed `fl`, burned `kcal`) would answer
  const phone = (page: Page, steps: number, fl = 0, kcal = 0) => page.evaluate(([s, f, k]) => {
    const H = (window as any).Health; H.isAvailable = () => true; H.permissionStatus = () => 'granted'; const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const today = (v: number) => async (a: string) => (Date.parse(a) >= t0.getTime() ? v : 0);
    H.getStepsToday = async () => s; H.getStepsBetween = today(s); H.getFlightsClimbedToday = async () => f; H.getFlightsClimbedBetween = today(f); H.getActiveEnergyBetween = today(k);
    for (const z of ['getStrengthWorkoutsBetween', 'getAnyWorkoutsBetween']) H[z] = async () => [];
    for (const z of ['getSleepLastNight', 'getAnyWorkoutsToday', 'getStrengthWorkoutsToday']) H[z] = async () => null; H.getSleepBetween = async () => ({ byDate: {} });
  }, [steps, fl, kcal] as [number, number, number]);
  const scan = (page: Page) => page.evaluate(() => (window as any).__readyHunt.scan());

  test('an E hunter sees the E bosses on their roads, beaten and not', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_leaderboard: LB(1200), hb_bosses: JSON.stringify({ the_insomniac: beaten(1, 0) }) });
    await onTab(page);
    const b = page.locator('#hunt-board');
    const steps = b.locator('.r5[data-hl-road="steps"]');
    await expect(b.locator('.s5 > b').first()).toHaveText('Today’s roads');
    await expect(steps.locator('.r5-v b')).toHaveText('1,200');
    await expect(steps.locator('.r5-v')).toContainText('steps');
    await expect(steps.locator('[data-hl-line] .hl-nm')).toHaveText('The Steel Wolf');   // the next to reach
    await expect(steps.locator('[data-hl-line]')).toContainText('800 to go');
    await expect(steps.locator('.b5[data-hl-id="the_steel_wolf"] .b5-pl')).toHaveText('2,000');   // it stands where its number is
    await expect(steps.locator('.b5[data-hl-id="the_steel_wolf"]')).toHaveClass(/\bs-target\b/);   // the next: its colour rises, its ring fills
    await expect(steps.locator('.b5[data-hl-id="the_steel_wolf"] .b5-arc')).toHaveCount(1);
    await expect(b.locator('.b5[data-hl-id="the_insomniac"]')).toHaveClass(/\bs-won\b/);
    await expect(b.locator('.b5[data-hl-id="the_insomniac"] .b5-cut')).toHaveCount(1);   // beaten: cut through
    await expect(b.locator('.b5[data-hl-id="the_insomniac"] .b5-pl svg')).toHaveCount(1);   // and its number checked
    await expect(b.locator('[data-b="the_marathon_wraith"]')).toHaveCount(0);   // C: not opened yet, not shown
    await expect(steps.locator('.b5[data-hl-id="the_steel_wolf"] .b5-rk')).toHaveText('E');   // W1499: each boss wears its rank letter
    // W1499: a road whose bosses are all beaten says where more wait (the sleep road's next is D)
    await expect(b.locator('.r5[data-hl-road="sleep"] [data-hl-line]')).toContainText('All beaten today');
    await expect(b.locator('.r5[data-hl-road="sleep"] [data-hl-line] .hl-lock')).toHaveText('more open at D rank');
    // and the longer hunts, one line for all the ones above the hunter's rank
    await expect(b.locator('.hl-more')).toHaveCount(1);
    await expect(b.locator('.hl-more')).toContainText(/More longer hunts open at [DCBAS] rank · [\d,]+ XP to go/);
    expect(await b.locator('.r5[data-hl-road="weeksteps"] .b5[data-hl-id="the_footsore_herald"]').count()).toBeGreaterThan(0);   // on the week's road
    expect(await b.evaluate((el) => new Set(Array.from(el.querySelectorAll('.b5[data-b]')).filter((p) => !p.classList.contains('s-lock')).map((p) => p.getAttribute('data-b'))).size)).toBe(5);
  });
  test('W1578: the next rank stands on every road under a lock, and only the next; it is never the one to reach, and a tap says when it opens', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '5', hb_leaderboard: LB(3400) });
    await onTab(page);
    const locks = () => page.evaluate(() => Array.from(document.querySelectorAll('#hunt-board .b5.s-lock')).map((e) => e.getAttribute('data-b')));
    expect(await locks()).toEqual(expect.arrayContaining(['the_glass_strider', 'the_dream_tyrant', 'the_ember_glutton', 'the_milestone_hound']));
    expect(await page.evaluate(() => Array.from(document.querySelectorAll('#hunt-board .b5.s-lock .b5-rk')).every((e) => e.textContent === 'D' && !!e.querySelector('svg')))).toBe(true);
    const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]'), st = steps.locator('.b5[data-hl-id="the_glass_strider"]');
    await expect(st).toHaveClass(/\bs-lock\b/);   // 3,400 steps are past its 3,000: still locked, nothing to strike
    expect(await st.getAttribute('data-hx-strike')).toBeNull();
    await st.dispatchEvent('click');
    await expect(steps.locator('[data-hl-line]')).toContainText('The Glass Strider');
    await expect(steps.locator('[data-hl-line] .hl-lock')).toHaveText('opens at D rank · 95 XP to go');
    // up a rank: that one opens, and the lock moves to the next
    await page.evaluate(() => { sessionStorage.setItem('__v4', '1'); localStorage.setItem('hb_points', '300'); });
    await page.reload(); await page.waitForFunction(() => !!(window as any).__v4); await onTab(page);
    await expect(page.locator('#hunt-board .b5[data-hl-id="the_glass_strider"]')).not.toHaveClass(/\bs-lock\b/);
    const l = await locks();
    expect(l).toContain('the_marathon_wraith'); expect(l).not.toContain('the_ashen_courier');
  });
  test('an S hunter with a watch sees all thirty-eight', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '13000', hb_leaderboard: LB(1200).replace('"workout_daily":{}', '"workout_daily":{"' + key(1) + '":20}') });
    await onTab(page);
    await expect(page.locator('#hunt-board .r5 .b5')).toHaveCount(29);   // 2026-12-02 — the three steps bosses past the Wraith
    await expect(page.locator('#hunt-board .hl-li')).toHaveCount(9);
  });
  test('the road is walked toward the next boss', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '13000', hb_leaderboard: LB(2500) });
    await onTab(page);
    const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
    await expect(steps.locator('[data-hl-line] .hl-nm')).toHaveText('The Glass Strider');
    await expect(steps.locator('[data-hl-line]')).toContainText('500 to go');
    await page.waitForTimeout(1000);   // the line runs to where the number is
    const x = await steps.evaluate((r) => {
      const mid = (s: string) => { const e = r.querySelector(s)!.getBoundingClientRect(); return e.left + e.width / 2; };
      return { fill: r.querySelector('.r5-fl')!.getBoundingClientRect().right, wolf: mid('.b5[data-hl-id="the_steel_wolf"]'), strider: mid('.b5[data-hl-id="the_glass_strider"]') };
    });
    expect(x.fill).toBeGreaterThan(x.wolf); expect(x.fill).toBeLessThan(x.strider);   // past the Wolf, toward the Strider
  });
  test('tap a boss on a road and its line names it; tap it again and the next one is back; a longer hunt opens in place', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_leaderboard: LB(300) });   // C: more than one on the Flights road, and longer hunts
    await onTab(page);
    const fl = page.locator('#hunt-board .r5[data-hl-road="flights"]');
    const before = await fl.locator('[data-hl-line]').innerText();
    const far = fl.locator('.b5:not(.s-ready)').last(), id0 = await far.getAttribute('data-b'), name = await far.getAttribute('aria-label');
    await far.dispatchEvent('click');
    await expect(fl.locator('[data-hl-line] .hl-nm')).toHaveText(name!);
    await expect(fl.locator('[data-hl-line]')).toContainText('to go');
    await expect(fl.locator('.b5[data-hl-id="' + id0 + '"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(fl.locator('.b5[data-hl-id="' + id0 + '"]')).toHaveClass(/\bsel\b/);
    await fl.locator('.b5[data-hl-id="' + id0 + '"]').dispatchEvent('click');
    await expect(fl.locator('[data-hl-line]')).toHaveText(before, { useInnerText: true });
    await expect(fl.locator('.b5.sel')).toHaveCount(0);
    await expect(page.locator('#boss-fs-overlay:not(.hidden)')).toHaveCount(0);
    const row = page.locator('#hunt-board .hl-li').first(), id = await row.getAttribute('data-hl-row');
    await row.locator('[data-hl-long]').dispatchEvent('click');
    await expect(page.locator('[data-hl-fold="long:' + id + '"]')).toHaveClass(/\bon\b/);
    await expect(page.locator('[data-hl-fold="long:' + id + '"]')).toContainText('souls');
    await row.locator('[data-hl-long]').dispatchEvent('click');
    await expect(page.locator('[data-hl-fold="long:' + id + '"]')).not.toHaveClass(/\bon\b/);
  });
  test('the phone, small and large, with the longest boards: nothing spills sideways', async ({ page }) => {
    for (const w of [320, 430]) {
      await page.setViewportSize({ width: w, height: 800 });
      await boot(page, { ...NOBONUS, ...V4, hb_points: '13000', hb_leaderboard: LB(1200) });
      await onTab(page);
      await page.waitForTimeout(300);
      const over = await page.evaluate(() => Array.from(document.querySelectorAll('#hunt-board *, #vows-header *, #xp-strip *')).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.matches('.r5-fl i') && (r.left < -0.5 || r.right > innerWidth + 0.5); }).length);
      expect(over, String(w)).toBe(0);   // the bar's sweeping shine rides past a full bar's end, but the bar clips it (overflow:hidden)
      // and no two bosses on a road touch
      const touch = await page.evaluate(() => Array.from(document.querySelectorAll('#hunt-board .r5-tk')).map((t) => { const f = Array.from(t.querySelectorAll('.b5-po')).map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left); return f.slice(1).filter((r, i) => r.left < f[i].right - 0.5).length; }).reduce((a, b) => a + b, 0));
      expect(touch, 'touching at ' + w).toBe(0);
      await page.evaluate(() => sessionStorage.clear());
    }
  });
  test('no sleep tracker, no Sleep road; a watch that records sleep brings it back', async ({ page }) => {
    const lb = (sleep: boolean) => { const steps: Record<string, number> = {}, sl: Record<string, number> = {}; for (let i = 0; i < 10; i++) { steps[key(i)] = 3000; if (sleep) sl[key(i + 1)] = 7; } return JSON.stringify({ steps_daily: steps, sleep_hours_daily: sl, flights_daily: {}, energy_daily: {}, workout_daily: {} }); };
    await boot(page, { ...NOBONUS, ...V4, hb_points: '700', hb_leaderboard: lb(false) });
    await onTab(page);
    await expect(page.locator('#hunt-board .r5[data-hl-road="steps"]')).toHaveCount(1);
    for (const r of ['sleep', 'workout', 'nights']) await expect(page.locator('#hunt-board .r5[data-hl-road="' + r + '"]'), r).toHaveCount(0);
    await page.evaluate((v) => { localStorage.setItem('hb_leaderboard', v); }, lb(true));
    await page.reload(); await page.waitForFunction(() => !!(window as any).__v4); await onTab(page);
    await expect(page.locator('#hunt-board .r5[data-hl-road="sleep"]')).toHaveCount(1);
  });
  test('the day\'s XP of 100 and the streak in the header, on every tab; Hunts | Ledger on the tab; what is trained lives on Status; no To-do, no habit button', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_leaderboard: LB(4200), hb_win_days: JSON.stringify({ [key(0)]: 2, [key(1)]: 1, [key(2)]: 1 }), hb_win_ledger: JSON.stringify({ [key(0)]: { raw: 41, co: {}, top: 90 } }), hb_training: 'speed' });
    await onTab(page);
    await expect(page.locator('#main-footer')).toBeHidden();
    const strip = page.locator('#xp-strip');
    await expect(strip).toBeVisible();
    await expect(strip.locator('.xp-strip-stk')).toHaveText('3 day streak');
    await expect(strip.locator('[data-hx-xp]')).toHaveText('131');   // 41 of the 100 and 90 on top, in one number (owner 2026-12-05; header-on-top.spec)
    await expect(strip.locator('.today-strip-target')).toHaveText('100');
    await expect(page.locator('#today-strip')).toBeHidden();   // 3.0's vow count
    await expect(page.locator('#vows-header [data-hx-xp]')).toHaveCount(0);   // the tab's head is Hunts | Ledger
    await expect(page.locator('#vows-header [data-train]')).toHaveCount(0);   // Training is on Status
    await expect(page.locator('[data-vows-view="todo"]')).toHaveCount(0);
    await expect(page.locator('[data-vows-brief]')).toHaveCount(0);
    await page.locator('[data-vows-view="ledger"]').dispatchEvent('click');
    await expect(page.locator('.hl-sw')).toHaveAttribute('data-v', 'ledger');
    await expect(page.locator('#ledger-view .hx-wg')).toBeVisible();
    for (const [i, sel] of [[1, '.hx-tot'], [2, '.hx-tot'], [3, '.hx-mk']] as [number, string][]) {
      await page.locator('.hx-rt button').nth(i).dispatchEvent('click');
      await expect(page.locator('#ledger-view ' + sel).first()).toBeVisible();
    }
    await page.locator('[data-vows-view="today"]').dispatchEvent('click');
    await expect(page.locator('#hunt-board')).toBeVisible();
    await page.locator('#tab-profile').dispatchEvent('click');
    await expect(strip).toBeVisible();   // the header is every tab's
  });
  test('the sun at the end of the XP strip opens today\'s briefing again', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_origin_beginning: JSON.stringify({ text: 'x', dateISO: '2026-01-01', dateDisplay: 'Jan 1' }) });
    await onTab(page);
    const sun = page.locator('#xp-strip [data-xp-brief]');
    await expect(sun).toBeVisible();
    await expect(page.locator('[data-vows-brief]')).toHaveCount(0);   // 3.0's sun sits beside Manage, which 4.0 has not
    await sun.dispatchEvent('click');
    await expect(page.locator('#daily-insight-sheet')).not.toHaveClass(/\bhidden\b/, { timeout: 6000 });
  });
  test('tap a glowing boss to strike it: it takes the hit, the XP rises off it, the day\'s count runs, and its road keeps what it paid', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_training: 'strength', hb_leaderboard: LB(4200) });   // C
    await phone(page, 4200);
    await onTab(page);
    await scan(page);
    const card = page.locator('#hunt-board .r5[data-hl-road="steps"]');
    await expect(card).toHaveClass(/\bhot\b/);
    await expect(card.locator('[data-hl-line]')).toContainText('3 ready');   // the Wolf, the Strider, the Wraith
    await expect(card.locator('.b5[data-hl-id="the_marathon_wraith"]')).toHaveClass(/\bs-ready\b/);
    await page.locator('.b5[data-hl-id="the_marathon_wraith"]').dispatchEvent('click');   // the Wraith glows on its road: tap it
    await expect(page.locator('.fx5-fl')).toHaveText('+25 XP', { timeout: 8000 });   // the XP rises off it: a C boss for a C hunter
    await expect(page.locator('#xp-strip [data-hx-xp]')).toHaveText('25', { timeout: 3000 });   // and lands in the day's count
    await expect(card.locator('[data-hl-line] .hl-nm')).toHaveText('The Marathon Wraith');   // the line says what it paid
    await expect(card.locator('[data-hl-line]')).toContainText('+25 XP');
    await expect(card.locator('[data-hl-line] .hl-g [aria-label="+17 Strength"]')).toHaveCount(1);   // every win trains all three, the pick the most
    await expect(card.locator('[data-hl-line] .hl-g > span')).toHaveCount(3);
    await expect(card.locator('.b5[data-hl-id="the_marathon_wraith"]')).toHaveClass(/\bs-won\b/);
    await expect(card.locator('.b5[data-hl-id="the_marathon_wraith"] .b5-cut')).toHaveCount(1);
    await expect(card.locator('[data-hl-line]')).toContainText('2 ready', { timeout: 7000 });   // four seconds on, it names what is left
    expect(await pts(page)).toBe(1775);
    await expect(page.locator('#rh-sheet.rh-sheet--on')).toHaveCount(0);   // the sheet does not rise over the tab
  });
  test('STRIKE ALL takes every one, and each keeps its own', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_leaderboard: LB(4200) });
    await phone(page, 4200);
    await onTab(page);
    await scan(page);
    await expect(page.locator('.s5-all')).toHaveText('Strike all · 3');   // the Wolf, the Strider, the Wraith
    await page.locator('[data-hx-all]').dispatchEvent('click');
    await expect.poll(() => pts(page), { timeout: 15_000 }).toBe(1750 + 25 + 13 + 7);   // a C hunter: the Wraith C, the Strider D, the Wolf E
    for (const id of ['the_steel_wolf', 'the_glass_strider', 'the_marathon_wraith']) await expect(page.locator('.b5[data-hl-id="' + id + '"]'), id).toHaveClass(/\bs-won\b/, { timeout: 8000 });
    await expect(page.locator('[data-hx-strike]')).toHaveCount(0, { timeout: 8000 });
    await expect(page.locator('.s5-all')).toHaveCount(0);
  });
  test('W1694: at the top of the free ranks a strike still lands: souls, no XP, and the others can be struck after it', async ({ page }) => {
    const errs: string[] = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.addInitScript(() => { (window as any).__freeCapOn = true; });
    await boot(page, { ...NOBONUS, ...V4, hb_tier_xp_v3: '0', hb_points: '1199', hb_paid_member: '0', hb_leaderboard: LB(4200) });
    await phone(page, 4200);
    await onTab(page);
    await scan(page);
    await page.locator('[data-hx-all]').dispatchEvent('click');
    for (const id of ['the_steel_wolf', 'the_glass_strider']) await expect(page.locator('.b5[data-hl-id="' + id + '"]'), id).toHaveClass(/\bs-won\b/, { timeout: 8000 });
    await expect(page.locator('.b5[data-hl-id="the_marathon_wraith"]')).not.toHaveClass(/\bs-won\b/);   // C is for members
    expect(await pts(page)).toBe(1199);
    expect(errs).toEqual([]);
  });
  test('a fee the purse cannot meet is never waived: the road says what is missing', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_leaderboard: LB(4200), hb_souls: JSON.stringify({ balance: 0, totalEarned: 0, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }), hb_first_hunt_free_used: '1' });
    await phone(page, 4200);
    await onTab(page);
    await scan(page);
    await expect(page.locator('.r5[data-hl-road="steps"] .hl-need')).toContainText('Need');
    await expect(page.locator('[data-hx-strike="the_steel_wolf"]').first()).toBeDisabled();
  });
  test('the day\'s 100 is full: what still pays moves up, and a day\'s boss pays souls', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000', hb_leaderboard: LB(4200), hb_win_ledger: JSON.stringify({ [key(0)]: { raw: 100, co: {} } }) });
    await phone(page, 4200);
    await onTab(page);
    await scan(page);
    await expect(page.locator('#hunt-board .hl-tt b').first()).toHaveText('Still pays XP today');
    expect(await page.evaluate(() => { const b = document.getElementById('hunt-board')!; const l = b.querySelector('.hl-lgw'), r = b.querySelector('.r5'); return !!l && !!r && !!(l.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
    await expect(page.locator('.r5[data-hl-road="steps"] [data-hl-line]')).toContainText(/ready · \+[\d,]+ souls/);   // ready, and the day's XP is spent: it pays its souls
  });
  test('a week\'s boss pays on top of the 100, and the head says so', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_points: '1000' });
    const x = await win(page, 'weekly', 'the_footsore_herald', 'E');
    expect(x).toBeGreaterThan(0);
    expect((await ls(page, 'hb_win_ledger'))[key(0)]).toMatchObject({ raw: 0, top: x });
    await onTab(page);
    await expect(page.locator('#xp-strip [data-hx-xp]')).toHaveText(String(x));   // in the header's count; its list puts it under Extra
    await page.evaluate(() => (window as any).__xpToday());
    await expect(page.locator('#xp-today-sheet .xpt-grp')).toHaveText([new RegExp('^Extra\\s*\\+' + x, 'i')]);
  });
});

test('W1580: the hunt a new hunter was paired for shows on the board without opening Co-op', async ({ page }) => {
  await boot(page, { ...V4 });
  await page.evaluate(async () => {
    const w = window as any, now = Date.now();
    localStorage.removeItem('hb_coop_ever');
    w.Auth.coopBossList = async () => ({ ok: true, instances: [{ id: 'g1', boss_id: 'the_twin_maw', boss_rank: 'E', status: 'active', auto: 1, matched: 1,
      goal_steps: 2000, part_cap: 1200, combined_steps: 900, challenger_user_id: 'me', partner_user_id: 'lyn', challenger_alias: 'Me', partner_alias: 'Lynne',
      viewer_role: 'challenger', starts_at: new Date(now - 3600e3).toISOString(), ends_at: new Date(now + 6 * 3600e3).toISOString() }] });
    await w.__coopFirstLook();
  });
  expect(await page.evaluate(() => localStorage.getItem('hb_coop_ever'))).toBe('1');
  await page.locator('#tab-habits').dispatchEvent('click');
  await expect(page.getByText(/900 \/ 2,000 steps together/).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/w1580-pair.png' });
});

test.describe('the Ledger, in boxes', () => {
  const at = (n: number, h: number) => new Date(key(n) + 'T' + String(h).padStart(2, '0') + ':00:00').getTime();
  const row = (id: string, n: number, h = 9) => ({ mode: 'solo', boss_id: id, bossName: id, rank: 'E', result: 'win', souls: 50, drop: null, ts: at(n, h) });
  const open = async (page: Page, range = 0) => {
    await page.locator('#tab-habits').dispatchEvent('click');
    await page.locator('[data-vows-view="ledger"]').first().dispatchEvent('click');
    if (range) await page.locator('.hx-rt button').nth(range).dispatchEvent('click');
  };
  const UNLOCK = { hb_history_unlocked_v1: '1' };
  test('the week: a box for each boss on each day it fell, and the XP of each day', async ({ page }) => {
    // today and the two days before, inside this week or not: the Week shows them where they fall
    await boot(page, { ...NOBONUS, ...V4, ...UNLOCK, hb_hunt_history: JSON.stringify([row('the_steel_wolf', 0), row('the_carouser', 0, 10), row('the_steel_wolf', 1)]),
      hb_coop_history: JSON.stringify([{ id: 'x', boss_id: 'the_coursing_dread', result: 'win', ts: at(0, 11), partners: ['a'] }]),
      hb_win_ledger: JSON.stringify({ [key(0)]: { raw: 100, co: {}, top: 30 }, [key(1)]: { raw: 5, co: {} } }), hb_win_days: JSON.stringify({ [key(0)]: 3, [key(1)]: 1 }) });
    await open(page);
    const lg = page.locator('#ledger-view');
    await expect(lg.locator('.hx-wb')).toHaveCount(3);
    const wolf = lg.locator('.hx-wb', { hasText: 'The Steel Wolf' });
    const sunday = await page.evaluate(() => new Date().getDay() === 0);   // the week starts on Sunday: yesterday is last week on a Sunday
    await expect(wolf.locator('i.on')).toHaveCount(sunday ? 1 : 2);
    await expect(lg.locator('.hx-wgx b.gold')).toHaveText('130');
    await expect(lg.locator('.hx-wb', { hasText: 'The Coursing Dread' }).locator('i.on')).toHaveCount(1);
  });
  test('W1579: the Ledger opens on the first day, with nothing won yet', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, hb_completions: '{}' });
    await open(page);
    await expect(page.locator('#ledger-view')).toBeVisible();
    await expect(page.locator('#ledger-view .hx-rt button').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/w1579-ledger.png' });
  });
  test('the week starts on Sunday', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, ...UNLOCK });
    await open(page);
    const heads = await page.locator('#ledger-view .hx-wgh > span:not(:first-child)').evaluateAll(els => els.map(e => (e.firstChild && e.firstChild.textContent) || ''));
    expect(heads).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
  });
  // W1625 (owner 2026-12-26: "No just the calendar") — Month and Year are kept, as totals with no day grid
  const LEDGER = { ...NOBONUS, ...V4, ...UNLOCK, hb_leaderboard: JSON.stringify({ steps_daily: { [key(0)]: 4200, [key(1)]: 5000 } }), hb_win_ledger: JSON.stringify({ [key(0)]: { raw: 100, co: {}, top: 142 }, [key(1)]: { raw: 30, co: {} }, '2024-03-05': { raw: 100, co: {} } }), hb_win_days: JSON.stringify({ [key(0)]: 4, [key(1)]: 2, '2024-03-05': 3 }) };
  const totals = (page: Page) => page.locator('#ledger-view .hx-tot > div').evaluateAll(els => els.map(e => e.textContent));
  test('the month: its totals, an arrow each way, and no calendar', async ({ page }) => {
    await boot(page, LEDGER);
    await open(page, 1);
    const same = key(0).slice(0, 7) === key(1).slice(0, 7);
    await expect(page.locator('#ledger-view .hx-ph p')).toHaveText('So far');
    expect((await totals(page)).slice(0, 4)).toEqual(['XP' + (same ? 272 : 242), 'Hunts won' + (same ? 6 : 4), 'Days at 100 XP1', expect.stringMatching(/^Steps/)]);
    await expect(page.locator('#ledger-view :is(.hx-cal, .hx-ro, [data-hx-day])')).toHaveCount(0);
    await expect(page.locator('[data-hx-nav="mo:1"]')).toBeDisabled();
    const was = await page.locator('#ledger-view .hx-ph h4').textContent();
    await page.locator('[data-hx-nav="mo:-1"]').dispatchEvent('click');
    await expect(page.locator('#ledger-view .hx-ph h4')).not.toHaveText(was || '');
    await expect(page.locator('[data-hx-nav="mo:1"]')).toBeEnabled();
  });
  test('the year: its totals with the steps, each year its own, no calendar; a year older than the readings shows none', async ({ page }) => {
    await boot(page, LEDGER);
    await open(page, 2);
    const same = key(0).slice(0, 4) === key(1).slice(0, 4), y = +key(0).slice(0, 4);
    await expect(page.locator('#ledger-view .hx-ph h4')).toHaveText(String(y));
    expect((await totals(page)).slice(0, 6)).toEqual(['XP' + (same ? 272 : 242), 'Hunts won' + (same ? 6 : 4), 'Days at 100 XP1', 'Steps' + (same ? '9,200' : '4,200'), 'Flights0', 'Calories0']);
    await expect(page.locator('#ledger-view :is(.hx-yg, .hx-yd, .hx-ro)')).toHaveCount(0);
    for (let i = y; i > 2024; i--) await page.locator('[data-hx-nav="yr:-1"]').dispatchEvent('click');
    await expect(page.locator('#ledger-view .hx-ph h4')).toHaveText('2024');
    expect(await totals(page)).toEqual(['XP100', 'Hunts won3', 'Days at 100 XP1']);
    await expect(page.locator('[data-hx-nav="yr:-1"]')).toBeDisabled();
  });
  for (const w of [375, 430]) for (const lang of ['', 'de', 'ja', 'ko', 'pt', 'tl', 'it']) test('the forge Ledger fits a ' + w + ' phone' + (lang ? ' in ' + lang : ''), async ({ page }) => {
    await page.setViewportSize({ width: w, height: 844 });
    await boot(page, { ...LEDGER, ...(lang ? { hb_lang: lang } : {}), hb_step_goal: JSON.stringify([{ d: '2026-01-01', g: 12000 }]), hb_hunt_history: JSON.stringify([row('the_crossroads_hound', 0), row('the_marathon_wraith', 0)]) });
    for (const i of [0, 1, 2, 3]) {
      await open(page, i);
      const bad = await page.evaluate(() => { const L = document.querySelector('.hx-lgr') as HTMLElement, r = L.getBoundingClientRect();
        return (L.scrollWidth > L.clientWidth ? ['wide ' + L.scrollWidth] : []).concat([...L.querySelectorAll('button,h4,h6,.hx-tot b,.hx-tot span,.hx-wn > span:last-child')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > r.right + 1 || b.left < r.left - 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'); }).map(e => e.className + ':' + e.textContent)); });
      expect(bad, 'tab ' + i).toEqual([]);
    }
  });
  test('Marks: the closest first, the earned at the foot, and none only habits could move', async ({ page }) => {
    await boot(page, { ...NOBONUS, ...V4, ...UNLOCK, hb_points: '700' });
    await open(page, 3);
    const lg = page.locator('#ledger-view');
    await expect(lg.locator('.hx-mk').first()).toBeVisible();
    await expect(lg).not.toContainText('on any habit');
    await expect(lg).not.toContainText('Morning Routine');
  });
});

test.describe('Status and gear', () => {
  test('three stats, and what is trained', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_stats: JSON.stringify({ STR: { pts: 6650 }, VIT: { pts: 0 }, INT: { pts: 1650 }, FOCUS: { pts: 825 }, WILL: { pts: 825 }, WLT: { pts: 825 } }), hb_class: 'STR' });
    await page.locator('#tab-profile').dispatchEvent('click');
    const r = page.locator('#sc-radar-wrap');
    await expect(r).toContainText('Strength'); await expect(r).toContainText('MAX');
    await expect(r).toContainText('Defense'); await expect(r).toContainText('10');   // (0 + 1,650) / 2 = 825
    await expect(r).toContainText('Speed');
    for (const gone of [/STR(?!ENGTH)/, 'VIT', 'FOCUS', 'WILL', 'WLT']) await expect(r).not.toContainText(gone);
    const tiles = page.locator('.sc-metrics--sigil').first();
    await expect(tiles).toContainText('Day streak'); await expect(tiles).toContainText('Days active');
    await expect(tiles).not.toContainText('Souls Bonus'); await expect(page.locator('.sc-metrics--three')).toHaveCount(0);
    await page.locator('.sc-train [data-train="defense"]').dispatchEvent('click');
    expect(await page.evaluate(() => (window as any).__v4.training())).toBe('defense');
    await page.locator('#sc-radar-wrap [data-statid="DEFENSE"]').first().dispatchEvent('click');
    await expect(page.locator('#stat-detail-train')).toHaveText('Training Defense');
    await expect(page.locator('#stat-detail-habits')).toBeHidden();
  });
  test('a relic says what it does in the three', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_dev_pdx_open: '1', hb_inventory: JSON.stringify({ cards: { mantle_of_the_sovereign: { discovered: true, count: 1, first_acquired_date: '2026-09-01', upgrade_level: 0 } } }) });
    await page.locator('#tab-items').dispatchEvent('click');
    await expect(page.locator('.pdx-seg')).toHaveText('AllStrengthDefenseSpeed');
    await page.locator('.pokedex-card[data-card-id="mantle_of_the_sovereign"]').dispatchEvent('click');
    await expect(page.locator('#carddetail-modal .stat-badge, #carddetail .stat-badge, [id^="carddetail"] .stat-badge')).toHaveText(['+9Strength', '+16Defense', '+12Speed']);   // STR 9 · VIT 13 + INT 3 · FOCUS 6 + WILL 6
  });
  test('a fighter is named by the stat it leans on, and each stat has its class', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: '7400' });
    await expect(page.locator('#ct-modal')).toContainText('Strength'); await expect(page.locator('#ct-modal')).not.toContainText(/melee|magic|ranged/i);
    const labels = await page.evaluate(() => (window as any).__v4Types());
    expect(labels).toEqual({ balanced: 'Balanced', aggressor: 'Strength', sentinel: 'Defense', trickster: 'Speed', glasscannon: 'All Strength', juggernaut: 'All Defense' });
    for (const [stats, cls] of [[{ STR: { pts: 900 } }, 'STR'], [{ INT: { pts: 900 }, VIT: { pts: 900 } }, 'WILL'], [{ FOCUS: { pts: 900 }, WILL: { pts: 900 } }, 'FOCUS']] as [Record<string, { pts: number }>, string][]) {
      expect(await page.evaluate((s) => (window as any).__v4ClassFor(s), stats)).toBe(cls);   // Warrior, Tank, Assassin
    }
  });
});

test.describe('the win screen', () => {
  const cnt = (page: Page, sel: string) => page.evaluate((s) => { const e = document.querySelector('#boss-result-overlay ' + s + ' .hr-cnt'); return e ? e.textContent : null; }, sel);
  const ask = (page: Page, list: [string, string, string, number, number][]) => page.evaluate((l) => l.forEach((a) => (window as any).__queueBossResult({ bossId: a[0], bossName: a[1], rank: a[2], kill_count: 9, conditionLabel: 'x', xp: a[3], souls: a[4], drop: null, mercy: null })), list);
  test('counts up both the XP and the souls, with no tap', async ({ page }) => {
    await boot(page, NOBONUS);
    await ask(page, [['the_marathon_wraith', 'The Marathon Wraith', 'C', 30, 200]]);
    await expect.poll(() => cnt(page, '.hr-xp'), { timeout: 12_000 }).toBe('30');
    await expect.poll(() => cnt(page, '.hr-souls'), { timeout: 4_000 }).toBe('200');
  });
  test('and so does the one for several wins', async ({ page }) => {
    await boot(page, NOBONUS);
    await ask(page, [['the_steel_wolf', 'The Steel Wolf', 'E', 15, 50], ['the_marathon_wraith', 'The Marathon Wraith', 'C', 30, 200]]);
    await expect.poll(() => page.locator('#boss-result-overlay .hr-tally').count(), { timeout: 8_000 }).toBe(1);
    await expect.poll(() => cnt(page, '.hr-xp'), { timeout: 12_000 }).toBe('45');
    await expect.poll(() => cnt(page, '.hr-souls'), { timeout: 4_000 }).toBe('250');
  });
});

test.describe('nothing speaks of habits', () => {
  const RX = /\b(habits?|vows?|perfect days?|morning routine)\b/i;
  const OK = [/The Vow Keeper/g, /Vow Ring/g, /Ring of the Unbroken Vow/g, /Last Vow/g, /The Vow-Eater/g];
  for (const points of ['0', '13000']) test('on any tab, at ' + points + ' XP', async ({ page }) => {
    await boot(page, { ...NOBONUS, hb_points: points, hb_win_days: JSON.stringify({ [key(0)]: 2, [key(1)]: 1, [key(2)]: 1 }) });
    for (const id of ['tab-habits', 'tab-profile', 'tab-quests', 'tab-items', 'tab-social']) {
      await page.locator('#' + id).dispatchEvent('click'); await page.waitForTimeout(500);
      let t = await page.evaluate(() => (document.body as HTMLElement).innerText);
      OK.forEach((r) => { t = t.replace(r, ''); });
      const m = t.match(RX);
      expect(m ? t.slice(Math.max(0, m.index! - 60), m.index! + 60) : '', id).toBe('');
    }
  });
  test('in Settings', async ({ page }) => {
    await boot(page, NOBONUS);
    await page.locator('#settings-btn').dispatchEvent('click'); await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelectorAll('#settings-sheet .settings-collapsible-body').forEach((b) => b.classList.remove('settings-collapsible-body--collapsed')));
    const t = await page.locator('#settings-sheet').evaluate((e) => (e as HTMLElement).innerText);
    const m = t.match(RX);
    expect(m ? t.slice(Math.max(0, m.index! - 60), m.index! + 60) : '').toBe('');
  });
});

test.describe('the switch back', () => {
  test('with habits on, the list is there and a win pays no XP', async ({ page }) => {
    await boot(page, NOBONUS, { habitsOn: true });
    await page.locator('#tab-habits').dispatchEvent('click');
    await expect(page.locator('#habit-list .habit-item')).toHaveCount(2);
    await expect(page.locator('#hunt-board')).toHaveCount(0);
    expect(await win(page, 'daily', 'the_steel_wolf', 'E')).toBe(0);
    expect(await ls(page, 'hb_v4')).toBe(null);
  });
});
