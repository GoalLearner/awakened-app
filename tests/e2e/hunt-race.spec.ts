/**
 * Awakened — a win is never overwritten, and a beaten boss is never offered again (W1363).
 *
 * Owner 2026-11-30, Julius's phone: 11,500 steps, "The Marathon Wraith is ready", STRIKE, "Apple Health has not confirmed it
 * yet. Try again in a moment." Julius had beaten the Wraith two hours earlier and been paid for it. Two health checks had
 * run at once: one recorded the win, the other finished its slower read and saved its older copy of the boss over it. The
 * boss stood again, and every strike was refused because the day's reward was already claimed.
 */
import { test, expect, Page } from '@playwright/test';

const W = 'the_marathon_wraith';
type Opts = { bosses?: Record<string, unknown>; extra?: Record<string, string> };
const KNIGHT = { the_furnace_knight: { kill_count: 1, streak: 0, engaged: false, last_defeated_at: '2026-01-01T12:00:00.000Z' } };   // opens the C gate

async function boot(page: Page, o: Opts = {}) {
  await page.addInitScript(({ bosses, extra }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    // a seeded vow makes the morning briefing eligible (it opens late and takes the taps: CI, 2026-12-01, 4 AM UTC): shown today
    { const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    if (sessionStorage.getItem('__race')) return; sessionStorage.setItem('__race', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'First vow', emoji: '\u2022', difficulty: 'easy', type: 'build', custom: true, primaryStat: 'WILL' }]));
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 500, totalEarned: 500, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    localStorage.setItem('hb_bosses', JSON.stringify(bosses));
    const at = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    Object.entries(extra).forEach(([k, v]) => localStorage.setItem(k.replace(/@(\d+)/, (_m, n) => at(Number(n))), v));
  }, { bosses: { ...KNIGHT, ...(o.bosses || {}) }, extra: o.extra || {} });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__readyHunt && !!(window as any).resolveBossHuntsAcrossWindow && !!(window as any).Health);
  await page.waitForTimeout(1500);
}
// Apple Health with `steps` today. delays[i] = how long the i-th steps read takes (the last one repeats).
const health = (page: Page, steps: number, delays: number[] = [0]) => page.evaluate(([n, ds]) => {
  const H = (window as any).Health; let i = 0;
  H.isAvailable = () => true; H.permissionStatus = () => 'granted';
  H.getStepsToday = async () => n;
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  H.getStepsBetween = async (s: string) => { if (Date.parse(s) < t0.getTime()) return 0; const d = (ds as number[])[Math.min(i++, (ds as number[]).length - 1)]; if (d) await new Promise((r) => setTimeout(r, d)); return n; };
  for (const z of ['getFlightsClimbedToday', 'getFlightsClimbedBetween', 'getActiveEnergyBetween']) H[z] = async () => 0;
  for (const z of ['getStrengthWorkoutsBetween', 'getAnyWorkoutsBetween']) H[z] = async () => [];
  for (const z of ['getSleepLastNight', 'getAnyWorkoutsToday', 'getStrengthWorkoutsToday']) H[z] = async () => null;
  H.getSleepBetween = async () => ({ byDate: {} });
}, [steps, delays] as [number, number[]]);
const boss = (page: Page, id = W) => page.evaluate((i) => (JSON.parse(localStorage.getItem('hb_bosses') || '{}')[i] || {}), id);
const souls = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls') || '{}'));
const wins = (page: Page) => page.evaluate((i) => JSON.parse(localStorage.getItem('hb_hunt_history') || '[]').filter((h: any) => h.boss_id === i).length, W);
const offers = (page: Page) => page.evaluate(async () => { const r = (window as any).__readyHunt; await r.scan(); return r.offers() as string[]; });
const running = () => ({ kill_count: 1, streak: 0, engaged: true, engaged_at: new Date(Date.now() - 60_000).toISOString(), hunt_started_at: Date.now() - 60_000, hunt_expires_at: Date.now() + 23 * 3600_000, last_defeated_at: new Date(Date.now() - 86400_000).toISOString() });
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

test.describe('W1363 — two checks at once', () => {
  for (const [name, delays] of [['the first finishes first', [30, 200]], ['the second finishes first', [200, 30]], ['a dead heat', [60, 60]]] as [string, number[]][]) {
    test('one win, counted once and kept: ' + name, async ({ page }) => {
      await boot(page, { bosses: { [W]: running() } });
      await health(page, 11_500, delays);
      const before = await souls(page);
      await page.evaluate(() => Promise.all([(window as any).resolveBossHuntsAcrossWindow(), (window as any).resolveBossHuntsAcrossWindow()]));
      const b = await boss(page);
      expect(b.kill_count).toBe(2);
      expect(b.engaged).toBe(false);
      expect(Date.now() - Date.parse(b.last_defeated_at)).toBeLessThan(60_000);
      expect(b.last_hunt_outcome).toBe('defeated');
      expect(await wins(page)).toBe(1);
      const paid = (await souls(page)).totalEarned - before.totalEarned;
      expect(paid).toBeGreaterThan(0); expect(paid).toBeLessThan(400);   // one reward, not two
      expect(await offers(page)).not.toContain(W);
    });
  }

  test('a strike while another check is reading: the win, the fee and one result', async ({ page }) => {
    await boot(page);
    await health(page, 11_500);
    expect(await offers(page)).toContain(W);
    await expect(page.locator('#hunt-board [data-hx-strike="' + W + '"]').first()).toBeVisible({ timeout: 8000 });   // 4.0 — the Wraith glows on its road: tap it to strike
    await page.waitForTimeout(500);
    await health(page, 11_500, [40, 260, 40, 40]);
    const before = await souls(page);
    await page.evaluate((w) => { const go = (window as any).resolveBossHuntsAcrossWindow; (document.querySelector('#hunt-board [data-hx-strike="' + w + '"]') as HTMLElement).click(); setTimeout(go, 5); setTimeout(go, 15); }, W);
    await expect.poll(async () => (await boss(page)).kill_count || 0, { timeout: 8000 }).toBe(1);
    await page.waitForTimeout(1500);
    const b = await boss(page);
    expect([b.kill_count, b.engaged]).toEqual([1, false]);
    expect(await wins(page)).toBe(1);
    expect((await souls(page)).totalSpent - before.totalSpent).toBeGreaterThanOrEqual(100);
    await expect(page.locator('body')).not.toContainText('has not confirmed it yet');
    expect(await offers(page)).not.toContain(W);
  });

  test('a check that started on an earlier hunt does not write over the hunt running now', async ({ page }) => {
    await boot(page, { bosses: { [W]: running() } });
    await health(page, 900, [250]);
    const now = Date.now();
    await page.evaluate(async ([id, t]) => {
      const run = (window as any).resolveBossHuntsAcrossWindow();
      const all = JSON.parse(localStorage.getItem('hb_bosses') || '{}');
      all[id as string] = { ...all[id as string], hunt_started_at: t, kill_count: 7, step_progress: 5 };
      localStorage.setItem('hb_bosses', JSON.stringify(all));
      await run;
    }, [W, now] as [string, number]);
    const b = await boss(page);
    expect([b.kill_count, b.hunt_started_at, b.step_progress]).toEqual([7, now, 5]);
  });

  test('progress still shows on a hunt that is not won yet', async ({ page }) => {
    await boot(page, { bosses: { [W]: running() } });
    await health(page, 2500);
    await page.evaluate(() => (window as any).resolveBossHuntsAcrossWindow());
    const b = await boss(page);
    expect([b.engaged, b.step_progress, b.kill_count]).toEqual([true, 2500, 1]);
  });
});

test.describe('W1363 — a win that was lost comes back', () => {
  test("Julius's phone: paid today and yesterday, one win recorded: two wins, and it is not offered again today", async ({ page }) => {
    await boot(page, { bosses: { [W]: { kill_count: 1, streak: 0, engaged: false, last_defeated_at: ago(24 * 3600_000) } }, extra: { ['hb_kill_reward_' + W + '_@0']: '1', ['hb_kill_reward_' + W + '_@1']: '1' } });
    await health(page, 11_500);
    expect((await boss(page)).kill_count).toBe(2);
    expect(await offers(page)).not.toContain(W);
    await page.reload(); await page.waitForTimeout(1500);
    expect((await boss(page)).kill_count).toBe(2);   // once
  });

  test('a veteran: the hunt record shows a win newer than the boss remembers', async ({ page }) => {
    const t = Date.now() - 5 * 3600_000;
    await boot(page, {
      bosses: { [W]: { kill_count: 40, streak: 0, engaged: false, last_defeated_at: ago(30 * 3600_000) } },
      extra: { hb_hunt_history: JSON.stringify([{ mode: 'solo', boss_id: W, bossName: 'The Marathon Wraith', rank: 'C', result: 'win', souls: 200, drop: null, ts: t }, { mode: 'solo', boss_id: W, bossName: 'The Marathon Wraith', rank: 'C', result: 'win', souls: 200, drop: null, ts: Date.now() - 30 * 3600_000 }, { mode: 'coop', boss_id: W, result: 'win', ts: t }]) },
    });
    const b = await boss(page);
    expect(b.kill_count).toBe(41);
    expect(Math.abs(Date.parse(b.last_defeated_at) - t)).toBeLessThan(1000);
    await page.reload(); await page.waitForTimeout(1500);
    expect((await boss(page)).kill_count).toBe(41);
  });

  test('a boss that remembers all of its wins is left exactly as it is', async ({ page }) => {
    const t = ago(26 * 3600_000), kept = { kill_count: 3, streak: 0, engaged: false, last_defeated_at: t };
    await boot(page, {
      bosses: { [W]: kept, the_glass_strider: running() },
      extra: { ['hb_kill_reward_' + W + '_@1']: '1', ['hb_kill_reward_' + W + '_@4']: '1', hb_hunt_history: JSON.stringify([{ mode: 'solo', boss_id: W, result: 'win', ts: Date.parse(t) + 40 }, { mode: 'solo', boss_id: 'not_a_boss', result: 'win', ts: Date.now() }]) },
    });
    const b = await boss(page);
    expect([b.kill_count, b.last_defeated_at]).toEqual([3, t]);
    expect((await boss(page, 'the_glass_strider')).engaged).toBe(true);
    await health(page, 11_500);
    expect(await offers(page)).toContain(W);   // beaten yesterday: ready again today
  });

  test("today's reward already claimed: no hunt is started, and no fee is taken for one that could not pay", async ({ page }) => {
    await boot(page, { bosses: { [W]: { kill_count: 9, streak: 0, engaged: false, last_defeated_at: ago(30 * 3600_000) } }, extra: { ['hb_kill_reward_' + W + '_@0']: '1' } });
    await health(page, 11_500);
    expect(await offers(page)).not.toContain(W);
    const before = await souls(page);
    const ok = await page.evaluate((id) => (window as any).Bosses.engageBoss(id), W);
    expect(ok).toBe(false);
    expect((await souls(page)).balance).toBe(before.balance);
  });
});
