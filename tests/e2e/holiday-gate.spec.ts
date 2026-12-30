/**
 * Awakened — the Holiday Gate (Christmas 2026).
 *
 * Owner 2026-12-06: "2 bosses that are meant for the holiday gate ... christmas themed ... Steps and flights climbed
 * bosses that everyone is automatically assigned for xp and an exclusive holiday reward". 5,000 steps and 4 flights a
 * day; open from the day the build ships through Jan 1 (Pacific); each kill drops an item the hunter doesn't own yet
 * (the server rolls it: /v1/holiday/claim, mocked here through window.__holClaimMock); 2 XP a kill at every rank, inside
 * the day's 100 (W1487; it was a day's boss of the hunter's own rank). Pinned here:
 *   - the gate opens in the window, shows both bosses and the four drops;
 *   - 5,200 steps fells the Sleigh Wraith by itself: 2 XP, one claim, the item owned; the Chimney Warden stands;
 *   - the two bosses never show in a rank gate, the shadow army or the drop sources;
 *   - on Jan 2 the gate is closed again and nothing falls.
 */
import { test, expect, Page } from '@playwright/test';

const DEC20 = new Date('2026-12-20T20:00:00Z');   // Dec 20, 12:00 PM PST
const JAN2 = new Date('2027-01-02T20:00:00Z');    // Jan 2, 12:00 PM PST

async function boot(page: Page, at: Date, steps = 0, flights = 0) {
  await page.clock.install({ time: at });
  await page.addInitScript(({ steps, flights }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const st = document.createElement('style'); st.id = 'e2e-splash-kill'; st.textContent = css; root.appendChild(st); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    const w = window as any;
    w.__holClaims = [];
    const order = ['hers', 'ink', 'his', 'bg'];
    w.__holClaimMock = async (boss: string, day: string) => {
      w.__holClaims.push({ boss, day });
      const owned = order.slice(0, Math.min(order.length, w.__holClaims.length));
      return { ok: true, item: owned[owned.length - 1], souls: 0, owned };
    };
    w.__holMeMock = async () => ({ ok: true, live: true, owned: [] });
    w.__holSteps = steps; w.__holFlights = flights;
    try {
      if (sessionStorage.getItem('__hol')) return; sessionStorage.setItem('__hol', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1',
        'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested',
        'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', JSON.stringify([{ id: 'h-a', name: 'First vow', emoji: '-', difficulty: 'easy', type: 'build', custom: true, primaryStat: 'WILL' }]));
      localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      const d = new Date();
      localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    } catch (_) { /* noop */ }
  }, { steps, flights });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__holiday && !!(window as any).Health);
  await page.evaluate(() => {
    const w = window as any, H = w.Health;
    H.isAvailable = () => true; H.permissionStatus = () => 'granted';
    H.getStepsToday = async () => w.__holSteps; H.getFlightsClimbedToday = async () => w.__holFlights;
    for (const z of ['getStepsBetween', 'getFlightsClimbedBetween', 'getActiveEnergyBetween']) H[z] = async () => 0;
    for (const z of ['getStrengthWorkoutsBetween', 'getAnyWorkoutsBetween']) H[z] = async () => [];
    for (const z of ['getSleepLastNight', 'getAnyWorkoutsToday', 'getStrengthWorkoutsToday']) H[z] = async () => null;
    H.getSleepBetween = async () => ({ byDate: {} });
  });
}

async function openGate(page: Page) {
  await page.evaluate(() => (document.getElementById('tab-quests') as HTMLElement).click());   // a kill's result screen may be up
  await page.evaluate(() => (document.querySelector('.gate-cell--holiday') as HTMLElement).click());
}

const killCount = (page: Page, id: string) => page.evaluate((id) => { try { return (JSON.parse(localStorage.getItem('hb_bosses') || '{}')[id] || {}).kill_count || 0; } catch (_) { return 0; } }, id);

test.describe('The Holiday Gate (Christmas 2026)', () => {
  test('open in December: both bosses and the four drops', async ({ page }) => {
    await boot(page, DEC20);
    expect(await page.evaluate(() => (window as any).__holiday.live())).toBe(true);
    await page.locator('#tab-quests').click();
    await expect(page.locator('.gate-cell--holiday')).toHaveClass(/gate-cell--open/);
    await openGate(page);
    await expect(page.locator('#dungeon-header-text')).toHaveText('HOLIDAY GATE');
    await expect(page.locator('#bosses-list [data-boss="the_sleigh_wraith"]')).toBeVisible();
    await expect(page.locator('#bosses-list [data-boss="the_chimney_warden"]')).toBeVisible();
    await expect(page.locator('#bosses-list .bcard-mode--holiday')).toHaveCount(2);
    await expect(page.locator('#hol-drops .hol-drop')).toHaveCount(4);
    await expect(page.locator('#hol-drops')).toContainText('Ends Jan 1');
    await expect(page.locator('#bosses-list .bcard-rank-pill')).toHaveCount(0);   // no rank on a holiday boss
  });

  test('5,200 steps fells the Sleigh Wraith by itself: 2 XP, one claim, the drop owned', async ({ page }) => {
    await boot(page, DEC20, 5200, 2);
    await page.evaluate(() => (window as any).__holiday.tick());
    await expect.poll(() => killCount(page, 'the_sleigh_wraith')).toBe(1);
    expect(await killCount(page, 'the_chimney_warden')).toBe(0);   // 2 flights of 4
    const xp = await page.evaluate(() => JSON.parse(localStorage.getItem('hb_win_xp_log') || '[]').filter((r: any) => r.id === 'the_sleigh_wraith'));
    expect(xp.length).toBe(1);
    expect(xp[0].xp).toBe(2);   // W1487 — a flat 2 (was a day's win of the hunter's rank, 25)
    expect(xp[0].x).toBe(0);   // inside the day's 100
    await expect.poll(() => page.evaluate(() => (window as any).__holClaims.length), { timeout: 6000 }).toBe(1);
    expect(await page.evaluate(() => (window as any).__holClaims[0])).toEqual({ boss: 'the_sleigh_wraith', day: '2026-12-20' });
    await expect.poll(() => page.evaluate(() => (window as any).__holiday.owned())).toEqual(['hers']);
    expect(await page.evaluate(() => (window as any).__holiday.claims())).toEqual([]);   // answered: nothing owed
    // a second tick the same day: no second kill, no second claim
    await page.evaluate(() => (window as any).__holiday.tick());
    await page.waitForTimeout(1600);
    expect(await killCount(page, 'the_sleigh_wraith')).toBe(1);
    expect(await page.evaluate(() => (window as any).__holClaims.length)).toBe(1);
    // the drop strip marks it owned
    await openGate(page);
    await expect(page.locator('#hol-drops [data-hol-item="hers"]')).toHaveClass(/is-owned/);
    await expect(page.locator('#hol-drops [data-hol-item="his"]')).not.toHaveClass(/is-owned/);
  });

  test('never in a rank gate, the shadow army or a card’s drop sources', async ({ page }) => {
    await boot(page, DEC20);
    const r = await page.evaluate(() => {
      const w = window as any;
      w.__test_setDungeonRank('E');
      w.renderBossesPanel && w.renderBossesPanel('E');
      return { shadows: w.__shadowSoloIds() };
    });
    expect(r.shadows).not.toContain('the_sleigh_wraith');
    expect(r.shadows).not.toContain('the_chimney_warden');
    await page.locator('#tab-quests').click();
    await page.evaluate(() => (document.querySelector('.gate-cell[data-gate-rank="E"]') as HTMLElement).click());
    await expect(page.locator('#dungeon-header-text')).not.toHaveText('HOLIDAY GATE');
    await expect(page.locator('#bosses-list [data-boss]').first()).toBeVisible();
    await expect(page.locator('#bosses-list [data-boss="the_sleigh_wraith"]')).toHaveCount(0);
    await expect(page.locator('#bosses-list [data-boss="the_chimney_warden"]')).toHaveCount(0);
  });

  test('Jan 2: the gate is closed and nothing falls', async ({ page }) => {
    await boot(page, JAN2, 9000, 9);
    expect(await page.evaluate(() => (window as any).__holiday.live())).toBe(false);
    expect(await page.evaluate(() => (window as any).__holiday.tick())).toBe(0);
    expect(await killCount(page, 'the_sleigh_wraith')).toBe(0);
    await page.locator('#tab-quests').click();
    // W1693 (owner 2026-12-29: "I want the holiday gate still there but just closed until next event")
    await expect(page.locator('.gate-cell--holiday')).toBeVisible();
    await expect(page.locator('.gate-cell--holiday')).not.toHaveClass(/gate-cell--open/);
    await expect(page.locator('.gate-cell--holiday .gate-cell-lock-label')).toHaveText('Opens during holidays');
    await expect(page.locator('.gate-cell-lock-icon')).toHaveCount(0);
    await openGate(page);
    await expect(page.locator('.notice-card-title')).toHaveText('Holiday Gate');
    await expect(page.locator('#dungeon-header-text')).not.toHaveText('HOLIDAY GATE');
  });

  test('left open over midnight, Jan 1 to 2 Pacific: the gate closes and both bosses leave by themselves', async ({ page }) => {
    await boot(page, new Date('2027-01-02T07:58:00Z'), 100, 0);   // Jan 1, 11:58 PM PST
    await page.locator('#tab-quests').click();
    await expect(page.locator('.gate-cell--holiday')).toBeVisible();
    const onRoads = () => page.locator('#hunt-board .b5[data-hl-id="the_sleigh_wraith"], #hunt-board .b5[data-hl-id="the_chimney_warden"]').count();
    await page.locator('#tab-habits').click();
    await expect.poll(onRoads).toBe(2);
    await page.locator('#tab-quests').click(); await openGate(page);
    await expect(page.locator('#dungeon-header-text')).toHaveText('HOLIDAY GATE');
    await page.clock.setSystemTime(new Date('2027-01-02T08:01:00Z'));
    await page.evaluate(() => (window as any).__holiday.tick());   // the app's own beat
    await expect(page.locator('#quests-dungeon-view')).toBeHidden();
    await expect(page.locator('.gate-cell--holiday')).toBeVisible();
    await expect(page.locator('.gate-cell--holiday')).not.toHaveClass(/gate-cell--open/);
    await page.locator('#tab-habits').click();
    await expect.poll(onRoads).toBe(0);
  });
});
