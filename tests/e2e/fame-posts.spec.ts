/**
 * Awakened — the official record-book posts in Hunter Activity (W1199), client side.
 *
 * Owner 2026-11-13: "If a person officially hits the hall of fame or 100K club, it should be posted on the
 * friend's feed for people to see or like it". The server writes the posts (backend lib/fame-posts.ts);
 * the app renders both in signature gold.
 */
import { test, expect } from '@playwright/test';

test('the Hall of Fame and 100K Club posts read in gold, each with its own mark', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__fa && typeof (window as any).__fa.parts === 'function');
  const r = await page.evaluate(() => {
    const fa = (window as any).__fa;
    return {
      hof: fa.parts({ eventType: 'hall_of_fame_entry', eventLabel: 'entered the Steps Hall of Fame at #3' }),
      club: fa.parts({ eventType: 'step_100k_club_unlocked', eventLabel: 'joined the 100K Step Club' }),
      hofIcon: fa.icon('hall_of_fame_entry'),
    };
  });
  expect(r.hof).toMatchObject({ prefix: 'entered the ', target: 'Steps Hall of Fame', suffix: ' at #3', cls: 'club' });
  expect(r.club).toMatchObject({ prefix: 'joined the ', target: '100K Step Club', cls: 'club' });
  expect(r.hofIcon).toEqual(['♛', 'club']);
});

// W1443 — the Hall of Fame is one row per hunter (owner 2026-12-03: "yes, do the hall of fame change")
test('a new best that climbs the Hall reads "climbed to #N in the Steps Hall of Fame" in gold', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__fa && typeof (window as any).__fa.parts === 'function');
  const parts = await page.evaluate(() => (window as any).__fa.parts({ eventType: 'hall_of_fame_entry', eventLabel: 'climbed to #2 in the Steps Hall of Fame' }));
  expect(parts).toMatchObject({ prefix: 'climbed to #2 in the ', target: 'Steps Hall of Fame', suffix: '', cls: 'club' });
});

test('the Hall of Fame shows each hunter once, even from an older cached list with repeat weeks', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      const rec = (alias: string, steps: number, week_start: string) => ({ alias, steps, week_start, week_end: week_start });
      localStorage.setItem('hb_lb_hof_step_total', JSON.stringify({
        records: [rec('Julius', 140000, '2026-11-08'), rec('ricin', 125563, '2026-10-04'), rec('ricin', 119000, '2026-10-11'),
                  rec('Anthony', 118000, '2026-09-06'), rec('ricin', 110000, '2026-10-18')],
        me_best: null,
        fetched_at: Date.now(),
      }));
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.locator('#steps-card').click();
  await expect(page.locator('#lb-rank-sheet')).toBeVisible();
  await page.locator('#lb-rank-tabs [data-lb-tab="hof"]').click();
  const rows = page.locator('.lb-rank-list .lb-rank-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(/julius/i);
  await expect(rows.nth(1)).toContainText(/ricin/i);
  await expect(rows.nth(1)).toContainText(/Oct 4/);   // ricin's best week, not a repeat
  await expect(rows.nth(2)).toContainText(/anthony/i);
  await expect(rows.nth(2).locator('.lb-rank-pos')).toHaveText('3');
});
