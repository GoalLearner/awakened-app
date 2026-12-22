/**
 * Awakened -- the tiers ask for more XP, and nobody moves (W1575).
 *
 * Owner, 2026-12-21: raise the XP the tiers need, not what a win pays, and keep every hunter in the tier they are in. So the XP a
 * hunter has moves once to the same place in the same tier. And a win's whole XP trains stats now (it was half).
 */
import { test, expect, Page } from '@playwright/test';

const WAS = [0, 100, 600, 3000, 7000, 12000, 36000], NOW = [0, 100, 1200, 4500, 9000, 16000, 48000];

async function boot(page: Page, keys: Record<string, string>) {
  await page.addInitScript((keys) => {
    (window as any).__holidayOff = true;
    if (sessionStorage.getItem('__tx')) return; sessionStorage.setItem('__tx', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"wins":0,"xp":0}'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    Object.keys(keys).forEach((k) => localStorage.setItem(k, keys[k]));
  }, keys);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).__tierXpAfter && !!(window as any).CloudSync);
}
const ls = (page: Page, k: string) => page.evaluate((k) => localStorage.getItem(k), k);

test('every XP total from 0 to 90,000 keeps its tier, its division and its stars, and never goes down', async ({ page }) => {
  await boot(page, { hb_points: '0' });
  const bad = await page.evaluate(([was, now]) => {
    const move = (window as any).__tierXpAfter, div = (window as any).__getRankDivisionInfo, ids = ['E', 'D', 'C', 'B', 'A', 'S', 'S+'], out: unknown[] = [];
    let last = -1;
    for (let x = 0; x <= 90000 && out.length < 5; x++) {
      let i = 6; while (i > 0 && x < was[i]) i--;
      const y = move(x), d = div(y);
      const third = i === 6 ? -1 : Math.min(2, Math.floor((x - was[i]) / (was[i + 1] - was[i]) * 3));
      const stars = i === 6 ? Math.floor((x - 36000) / 12000) === Math.floor((y - 48000) / 12000) : true;
      if (d.majorRank !== ids[i] || d.divisionIndex !== third || !stars || y < x || y < last || y < now[i]) out.push([x, y, d.majorRank, d.divisionIndex, third]);
      last = y;
    }
    return out;
  }, [WAS, NOW]);
  expect(bad).toEqual([]);
});

test('the XP moves once, silently, and stays put on the next open', async ({ page }) => {
  await boot(page, { hb_points: '4436', hb_prs_migrated: '1', hb_stats: JSON.stringify({ STR: { pts: 920 } }), hb_prs: JSON.stringify({ total_xp_lifetime: { value: 4000 } }) });
  expect(await ls(page, 'hb_points')).toBe('6116');   // 36% through B before and after
  expect(await ls(page, 'hb_tier_xp_v3')).toBe('1680');
  await page.waitForTimeout(1500);
  await expect(page.locator('#rankup-overlay.active, .rankup-overlay.open')).toHaveCount(0);
  const s = JSON.parse((await ls(page, 'hb_stats')) || '{}'); expect(s.STR.pts).toBe(920);
  expect(JSON.parse((await ls(page, 'hb_prs')) || '{}').total_xp_lifetime.value).toBe(4000);
  await page.reload(); await page.waitForFunction(() => !!(window as any).__v4);
  expect(await ls(page, 'hb_points')).toBe('6116');
});

test('a save that does not load is never written over', async ({ page }) => {
  await boot(page, { hb_points: '4436', hb_streaks: '{broken' });   // load() stops part way and holds 0 XP in memory
  expect(await ls(page, 'hb_tier_xp_v3')).toBeNull();
  expect(await page.evaluate(() => Number(localStorage.getItem('hb_points')))).not.toBe(6116);
});

test('XP the move added never counts as XP earned', async ({ page }) => {
  await boot(page, { hb_points: '6000' });   // B, 75%: 7,875 after, past Golden Hour's 7,500
  expect(await ls(page, 'hb_points')).toBe('7875');
  await page.evaluate(() => (window as any).__v4.payWin('daily', 'the_steel_wolf', 'E', ''));
  await page.waitForTimeout(300);
  expect(JSON.parse((await ls(page, 'hb_achievements')) || '[]')).not.toContain('golden_hour');
});

test('a backup from before the move is moved when it comes back; one from after it is not moved again', async ({ page }) => {
  await boot(page, { hb_points: '0' });
  expect(await ls(page, 'hb_tier_xp_v3')).toBe('0');
  expect(await page.evaluate(() => (window as any).CloudSync.SNAPSHOT_KEYS.includes('hb_tier_xp_v3'))).toBe(true);
  const back = async (keys: Record<string, string>) => {
    expect((await page.evaluate((keys) => (window as any).CloudSync.restoreState({ keys }), keys)).ok).toBe(true);
    await page.reload(); await page.waitForFunction(() => !!(window as any).__v4);
    return ls(page, 'hb_points');
  };
  expect(await back({ hb_points: '17860', hb_v4: '{"at":1,"wins":0,"xp":0}' })).toBe('23814');
  expect(await back({ hb_points: '23814', hb_tier_xp_v3: '5954', hb_v4: '{"at":1,"wins":0,"xp":0}' })).toBe('23814');
});

test('all of a win trains: Balanced splits it three ways', async ({ page }) => {
  await boot(page, { hb_points: '0', hb_training: 'balanced', hb_stats: JSON.stringify({ STR: { pts: 0 }, VIT: { pts: 0 }, INT: { pts: 0 }, FOCUS: { pts: 0 }, WILL: { pts: 0 }, WLT: { pts: 0 } }) });
  const paid = await page.evaluate(() => (window as any).__v4.payWin('daily', 'the_steel_wolf', 'E', ''));
  expect(paid).toBe(25);
  await expect.poll(async () => { const s = JSON.parse((await ls(page, 'hb_stats')) || '{}'); return [s.STR.pts, s.INT.pts, s.VIT.pts, s.FOCUS.pts, s.WILL.pts]; }).toEqual([8, 8, 8, 8, 8]);
});
