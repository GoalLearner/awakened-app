/**
 * Awakened — nothing shows in a gap between the ledge and the Items tab's sticky bars (W1607).
 * Owner 2026-12-26, build 816: "when I scrolled, sometimes it would appear in between the cracks".
 */
import { test, expect } from '@playwright/test';

for (const w of [320, 393, 440]) for (const lens of ['archive', 'collection']) {
  test(lens + ': scrolled, the bar meets the ledge @' + w, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 852 });
    await page.addInitScript(() => {
      const css = '#cin-onboarding,#signin-gate,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
      const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
      inject(); document.addEventListener('DOMContentLoaded', inject);
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_items_v1', 'hb_fg_guide_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01'); localStorage.setItem('hb_points', '9000'); localStorage.setItem('hb_name', 'Tester'); localStorage.setItem('hb_v4_letter', '1'); localStorage.setItem('hb_first_steps_v1', '{"claimed":{},"dismissed":true}');
    });
    await page.goto('/');
    await expect(page.locator('#tab-items')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => document.querySelectorAll('.ob4-host').forEach((e) => e.remove()));
    await page.evaluate((l) => { (document.getElementById('tab-items') as HTMLElement).click(); (document.querySelector('#cl-lens [data-mode="' + l + '"]') as HTMLElement).click(); }, lens);
    if (lens === 'archive') await page.evaluate(() => document.querySelectorAll('#pokedex-sections button[aria-expanded="false"]').forEach((b, i) => { if (i < 4) (b as HTMLElement).click(); }));
    const bar = lens === 'archive' ? '.pdx-controls' : '.cl-lensbar';
    await expect(page.locator(bar)).toBeVisible();
    for (const y of [330, 420, 515]) {
      const r = await page.evaluate(([b, top]) => {
        const p = document.getElementById('items-panel')!; p.scrollTop = top as number;
        const hb = document.querySelector('#app > header')!.getBoundingClientRect().bottom, e = document.querySelector(b as string)!, stuck = Math.abs(e.getBoundingClientRect().top - hb) <= 1, bad: string[] = [];
        for (let dy = 1; dy < 24; dy += 3) for (let x = 6; x < innerWidth - 6; x += 20) { const h = document.elementFromPoint(x, hb + dy); if (h && !h.closest(b as string)) bad.push(dy + ':' + x + ' ' + (h.className || h.tagName)); }
        return { moved: p.scrollTop, stuck, bad: bad.slice(0, 4) };
      }, [bar, y] as const);
      expect(r.moved).toBeGreaterThan(250);
      expect(r).toMatchObject({ stuck: true, bad: [] });
    }
    await page.screenshot({ path: 'test-results/items-gap-' + lens + '-' + w + '.png' });
  });
}
