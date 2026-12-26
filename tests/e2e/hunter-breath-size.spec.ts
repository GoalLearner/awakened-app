/**
 * Awakened — the Status hunter's breath is drawn at the picture's own size (W1606).
 * Owner 2026-12-26, build 816: "My avatar is too big in the screen but it eventually went to normal size after a little
 * bit". On wide phones the hunter's box is wider than the picture, and the animation filled the box instead.
 */
import { test, expect } from '@playwright/test';

for (const [w, h] of [[320, 568], [375, 812], [393, 852], [402, 874], [440, 956]]) {
  test('the breathing hunter stands exactly where its picture stands @' + w, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(() => {
      const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
      const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
      inject(); document.addEventListener('DOMContentLoaded', inject);
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_fg_guide_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_points', '9000'); localStorage.setItem('hb_first_steps_v1', '{"claimed":{},"dismissed":true}');
    });
    await page.goto('/');
    await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
    await page.waitForFunction(() => !!(window as any).RewardRive);
    await page.evaluate(() => (document.getElementById('tab-profile') as HTMLElement).click());
    await page.waitForFunction(() => { const i = document.getElementById('sc-avatar-img') as HTMLImageElement; return i && i.complete && i.naturalWidth > 0; });
    await expect(page.locator('.sc-hunter canvas').first()).toBeAttached({ timeout: 10_000 });
    const r = await page.evaluate(() => {
      const i = document.getElementById('sc-avatar-img') as HTMLImageElement, c = document.querySelector('.sc-hunter canvas') as HTMLCanvasElement;
      const a = i.naturalWidth / i.naturalHeight, drawn = (W: number, H: number) => Math.min(H, W / a);
      return { pic: drawn(i.offsetWidth, i.offsetHeight), rig: drawn(c.offsetWidth, c.offsetHeight) };
    });
    expect(Math.abs(r.rig - r.pic)).toBeLessThanOrEqual(1.5);
  });
}
