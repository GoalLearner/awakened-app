/**
 * W1600 — the daily goal (owner 2026-12-24: "Can we put daily goal in this line here?"; "Yes go ahead and build it in all
 * languages"). The hunter's own number of steps, set in the Ledger beside the week's step graph; a flag on the Steps road. Reached
 * and tapped it pays 10 XP once a day, on top of the day's 100. The first goal counts at once, a change from the next day.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const key = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const beatenNow = { kill_count: 1, streak: 0, engaged: false, last_defeated_at: new Date().toISOString() };
const LB = (steps: number) => JSON.stringify({ steps_daily: { [key(0)]: steps }, flights_daily: {}, energy_daily: {}, sleep_hours_daily: {}, workout_daily: {} });
const NOBONUS = { hb_stat_bonuses: JSON.stringify(['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'].flatMap((s) => [5, 10, 15, 20].map((l) => s + '_' + l))) };

async function boot(page: Page, extra: Record<string, string>) {
  await page.addInitScript((ls) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#rh-sheet,#rh-scrim,.ach-toast,#ach-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__wo')) return; sessionStorage.setItem('__wo', '1');
    { const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'Hydrate', emoji: '', difficulty: 'easy', type: 'build', primaryStat: 'VIT' }]));   // a hunter who has played: no first-run screens
    localStorage.setItem('hb_completions', JSON.stringify({ '2026-06-01': ['r-a'] }));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 500, totalEarned: 500, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, extra);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).AwakenedEconomy);
  await page.waitForTimeout(700);
  await page.locator('#tab-habits').dispatchEvent('click');
}
// a C hunter (1,000 XP): The Marathon Wraith, 4,000 steps, is the step boss of their rank; its marks are 6,000 and 8,000
const C = (steps: number, beaten: boolean, more: Record<string, string> = {}) => ({
  ...NOBONUS, hb_points: '1000', hb_leaderboard: LB(steps),
  ...(beaten ? { hb_bosses: JSON.stringify({ the_marathon_wraith: beatenNow }), ['hb_kill_reward_the_marathon_wraith_' + key(0)]: '1' } : {}),
  ...more,
});
const pts = (page: Page) => page.evaluate(() => { (window as any).__v4.settle(); return Number(localStorage.getItem('hb_points')); });

const goal = (list: [number, number][]) => ({ hb_step_goal: JSON.stringify(list.map(([n, g]) => ({ d: key(n), g }))) });
const G = (page: Page) => page.locator('#hunt-board .r5[data-hl-road="steps"] .b5[data-hl-id="daily_goal"]');
const line = (page: Page) => page.locator('#hunt-board .r5[data-hl-road="steps"] [data-hl-line]');
const ledger = async (page: Page) => { await page.locator('[data-vows-view="ledger"]').first().dispatchEvent('click'); await expect(page.locator('.hx-sg7')).toBeVisible(); };
// W1691 — the reached goal opens its own screen; Claim on it pays
const claim = async (page: Page) => { await G(page).dispatchEvent('click'); await expect(page.locator('#goal-won h2')).toHaveText('Goal reached'); await page.locator('#goal-won [data-gw-claim]').click(); await expect(page.locator('#goal-won')).toHaveCount(0); };
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_step_goal') || '[]'));

test('no goal set: no flag on the road', async ({ page }) => {
  await boot(page, C(3000, false));
  await expect(page.locator('#hunt-board .r5[data-hl-road="steps"]')).toHaveCount(1);
  await expect(G(page)).toHaveCount(0);
});

test('not reached yet: the flag stands at its number and the line counts down to it', async ({ page }) => {
  await boot(page, C(5200, true, goal([[3, 5500]])));
  await expect(G(page).locator('.b5-pl')).toHaveText('5,500');
  await expect(G(page)).toHaveClass(/\bs-target\b/);
  await expect(line(page)).toContainText('Daily Goal'); await expect(line(page)).toContainText('300'); await expect(line(page)).toContainText('+10 XP');
  await expect(page.locator('#hunt-board [data-hx-walk="daily_goal"]')).toHaveCount(0);
});

test('reached: a tap pays 10 once a day, wins no hunt, and stays claimed', async ({ page }) => {
  await boot(page, C(5600, true, goal([[3, 5500]])));
  await expect(G(page)).toHaveClass(/\bs-ready\b/);
  await expect(line(page)).toContainText('Daily Goal'); await expect(line(page)).toContainText('+10 XP');
  const slain = await page.locator('#top-bosses-slain-total').textContent().catch(() => null);
  const p0 = await pts(page);
  await claim(page);
  await expect(line(page)).toContainText('+10 XP');
  await expect(G(page)).toHaveClass(/\bs-won\b/, { timeout: 3000 });
  expect(await pts(page)).toBe(p0 + 10);
  await page.waitForTimeout(2200);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem('hb_win_days') || '{}')[k] || 0, key(0))).toBe(0);
  if (slain !== null) expect(await page.locator('#top-bosses-slain-total').textContent()).toBe(slain);
  await page.evaluate(() => (window as any).__xpToday());
  await expect(page.locator('#xp-today-sheet .xpt-it', { hasText: 'Daily Goal' })).toContainText('Steps');
  await expect(page.locator('#xp-today-sheet .xpt-grp', { hasText: 'Extra' })).toContainText('Daily Goal');
  await page.reload(); await page.waitForFunction(() => !!(window as any).__v4); await page.locator('#tab-habits').dispatchEvent('click');
  await expect(G(page)).toHaveClass(/\bs-won\b/);
  expect(await pts(page)).toBe(p0 + 10);
});

test('a day already full at 100: the goal still pays its 10', async ({ page }) => {
  await boot(page, C(5600, true, { ...goal([[3, 5500]]), hb_win_ledger: JSON.stringify({ [key(0)]: { raw: 100, co: {}, top: 0 } }) }));
  await expect(line(page)).toContainText('+10 XP');
  await expect(line(page)).not.toContainText('full');
  const p0 = await pts(page);
  await claim(page);
  await expect(G(page)).toHaveClass(/\bs-won\b/, { timeout: 3000 });
  expect(await pts(page)).toBe(p0 + 10);
});

test('the first goal is set in the Ledger and counts today', async ({ page }) => {
  await boot(page, C(5600, true));
  await ledger(page);
  await expect(page.locator('.hx-goal')).toHaveText('Set a goal');
  await page.locator('.hx-goal').click();
  const s = page.locator('#goal-sheet');
  await expect(s.locator('.dg-when')).toHaveCount(0); await expect(s.locator('[data-dg-off]')).toHaveCount(0);
  const v0 = Number((await s.locator('[data-dg-v]').textContent())!.replace(/\D/g, ''));
  expect(v0 % 500).toBe(0); expect(v0).toBeGreaterThanOrEqual(2000);
  await s.locator('[data-dg-by="1"]').click();
  await expect(s.locator('[data-dg-v]')).toHaveText((v0 + 500).toLocaleString('en-US'));
  for (let i = 0; i < 12 && await s.locator('[data-dg-by="-1"]').isEnabled(); i++) await s.locator('[data-dg-by="-1"]').click();
  await expect(s.locator('[data-dg-v]')).toHaveText('2,000');   // no lower
  for (let i = 0; i < 6; i++) await s.locator('[data-dg-by="1"]').click();
  await s.locator('[data-dg-set]').click();
  await expect(s).toHaveCount(0);
  await expect(page.locator('.hx-goal')).toHaveText('Goal 5,000');
  expect(await saved(page)).toEqual([{ d: key(0), g: 5000 }]);
  await page.locator('[data-vows-view]:not([data-vows-view="ledger"])').first().dispatchEvent('click');
  await expect(G(page)).toHaveClass(/\bs-ready\b/);
});

test('a change starts tomorrow: today keeps its goal', async ({ page }) => {
  await boot(page, C(3000, false, goal([[3, 9000]])));
  await ledger(page);
  await page.locator('.hx-goal').click();
  await expect(page.locator('#goal-sheet .dg-when')).toHaveText('Your new goal starts tomorrow');
  await page.evaluate(() => (window as any).__goal.set(2000));
  expect(await saved(page)).toEqual([{ d: key(3), g: 9000 }, { d: key(-1), g: 2000 }]);
  await expect(page.locator('.hx-goal')).toHaveText('2,000 from tomorrow');
  expect(await page.evaluate((k) => (window as any).__goal.on(k), key(0))).toBe(9000);
  await page.evaluate(() => (window as any).__goal.set(9000));   // back to today's: nothing waits
  expect(await saved(page)).toEqual([{ d: key(3), g: 9000 }]);
  // taken away and set again the same day is a change too: never a lower goal claimed tonight
  await page.evaluate(() => { (window as any).__goal.set(0); (window as any).__goal.set(2000); });
  expect(await page.evaluate((k) => (window as any).__goal.on(k), key(0))).toBe(0);
  expect(await page.evaluate(() => (window as any).__goal.next())).toBe(2000);
});

test('the graph: a bar a day, gold where that day reached its goal', async ({ page }) => {
  const days: Record<string, number> = {}; for (let n = 0; n < 21; n++) days[key(n)] = n % 2 ? 8000 : 4000;
  await boot(page, { ...C(0, false, goal([[40, 6000]])), hb_leaderboard: JSON.stringify({ steps_daily: days, flights_daily: {}, energy_daily: {}, sleep_hours_daily: {}, workout_daily: {} }), hb_win_days: JSON.stringify({ [key(20)]: 1 }), hb_win_ledger: JSON.stringify({ [key(20)]: { raw: 25, co: {}, top: 0 } }) });
  await ledger(page);
  await page.locator('.hx-card').first().scrollIntoViewIfNeeded();
  await page.locator('[data-hx-nav$=":-1"]').first().click();   // last week, whole
  await expect(page.locator('.hx-sgp>div>i')).toHaveCount(7);
  const won = await page.locator('.hx-sgp>div').evaluateAll((a) => a.map((e) => [e.classList.contains('won'), e.querySelector('b')!.textContent]));
  won.forEach(([w, t]) => expect(t).toBe(w ? '8,000' : '4,000'));
  await expect(page.locator('.hx-sgp s')).toHaveCount(1);
  await expect(page.locator('.hx-goal')).toHaveCount(0);   // set from this week only
});

test('the fullest road on a small phone: S, both Walk on marks and the flag, none off the edge or on top of another', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const S = ['the_worldspine', 'the_horizon_eater', 'erebus_the_shadow_sovereign', 'the_starved_sentinel'];
  await boot(page, { ...NOBONUS, hb_points: '30000', hb_leaderboard: LB(13000), ...goal([[3, 10000]]),
    hb_bosses: JSON.stringify(Object.fromEntries(S.map((b) => [b, beatenNow]))), ...Object.fromEntries(S.map((b) => ['hb_kill_reward_' + b + '_' + key(0), '1'])) });
  const road = page.locator('#hunt-board .r5[data-hl-road="steps"]');
  await expect(road.locator('.b5')).toHaveCount(9);   // ten until the Holiday Gate closed on January 1, 2027: its step boss left the road
  const r = await road.evaluate((e) => {
    const box = e.getBoundingClientRect(), of = (q: string) => Array.from(e.querySelectorAll(q)).map((p) => p.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    const gap = (a: DOMRect[]) => Math.min(...a.slice(1).map((p, i) => p.left - a[i].right));
    return { left: of('.b5')[0].left - box.left, tagLeft: of('.b5-pl')[0].left - box.left, plates: gap(of('.b5')), tags: gap(of('.b5-pl')) };
  });
  expect(r.left).toBeGreaterThan(0); expect(r.tagLeft).toBeGreaterThan(0);
  expect(r.plates).toBeGreaterThanOrEqual(0); expect(r.tags).toBeGreaterThanOrEqual(0);
});
