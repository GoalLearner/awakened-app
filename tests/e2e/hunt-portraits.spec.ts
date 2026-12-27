/**
 * Awakened — the boss pictures in Your hunts (W1631). Owner 2026-12-27: "fix the boss portraits and make them centered and
 * actually fit the boxes".
 */
import { test, expect } from '@playwright/test';

for (const [width, height] of [[430, 932], [375, 667]]) test.describe('Your hunts @' + width, () => {
test.use({ viewport: { width, height } });
test('W1631 — every boss picture fills its box in Your hunts, none of it squeezed', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__holidayOff = true;
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_bosses', JSON.stringify({ the_carouser: { kill_count: 0, streak: 0, engaged: true, engaged_at: new Date(Date.now() - 60_000).toISOString(), hunt_started_at: Date.now() - 60_000, hunt_expires_at: Date.now() + 23 * 3600_000 } }));
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__renderHuntRow && !!(window as any).__bossArt?.hunt);
  await page.evaluate(() => (window as any).__renderHuntRow());
  await page.locator('#hunt-row').dispatchEvent('click');
  await expect(page.locator('.hunt-row--in-list .hunt-row-art img').first()).toBeVisible();
  const bad = await page.evaluate(async () => {
    const A = (window as any).__bossArt, out: string[] = [], row = document.querySelector('.hunt-row--in-list') as HTMLElement;
    for (const id of ['the_grinning_god', 'the_steel_wolf', 'the_triune_sentinel', 'the_sundered_choir', 'the_twin_maw', 'the_footsore_herald', 'the_sleepless_crown', 'the_coursing_dread', 'the_sweat_imp', 'the_milestone_hound']) {
      row.querySelector('.hunt-row-art')!.outerHTML = A.hunt({ bossId: id, art: A.path(id) });
      const box = row.querySelector('.hunt-row-art') as HTMLElement, im = box.querySelector('img') as HTMLImageElement;
      await im.decode();
      const b = box.getBoundingClientRect(), i = im.getBoundingClientRect(), slim = im.classList.contains('is-slim');
      if (i.top > b.top + 1 || i.bottom < b.bottom - 1) out.push(id + ' gap above or below');
      if (!slim && (i.left > b.left + 1 || i.right < b.right - 1)) out.push(id + ' gap at a side');
      if (slim && Math.abs((i.left + i.right - b.left - b.right) / 2) > 2) out.push(id + ' off centre ');
      if (Math.abs(i.width / i.height - im.naturalWidth / im.naturalHeight) > 0.02) out.push(id + ' squeezed');
    }
    return out;
  });
  expect(bad).toEqual([]);
});
});
