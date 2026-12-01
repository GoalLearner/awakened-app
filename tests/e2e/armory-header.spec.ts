/**
 * Awakened -- the Armory fits the screen (W1367).
 *
 * Owner 2026-11-30: "What armory header? Show me a screenshot", then "Do it after this finishes". The header sized itself to
 * its own content, 23 points past a 320-point screen, so the whole Armory slid sideways; its line of copy is gone too.
 */
import { test, expect, Page } from '@playwright/test';

const BUILD = ['nightcrown_of_the_climb', 'amulet_of_the_endless_stair', 'shroud_of_the_dreaming_court', 'nightfall_blade', 'mantle_of_the_sovereign', 'forgewarden_gauntlets', 'greaves_of_the_umbral_throne', 'signet_of_the_second_awakened'];
async function open(page: Page) {
  await page.addInitScript((build) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_equipment_build_migrated_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_hunter_build', JSON.stringify({ slots: build }));
  }, BUILD);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Drops && !!(window as any).renderHunterBuildBonuses);
  await page.evaluate(() => { const w = window as any; for (const id in w.Drops.CARDS) w.Drops.state.cards[id] = { count: 1, discovered: true, first_acquired_date: '2026-11-01', upgrade_level: 3 }; (document.getElementById('armory-open-btn') as HTMLElement).click(); });
  await expect(page.locator('#equipment-modal')).toBeVisible();
  await page.waitForTimeout(700);
}
for (const w of [320, 375, 393, 430]) {
  for (const font of ['', 'Georgia', 'Courier New']) {   // '' = the app's own; the others stand in for fonts still loading
    test('nothing slides sideways at ' + w + ' points' + (font ? ' in ' + font : ''), async ({ page }) => {
      await page.setViewportSize({ width: w, height: 700 });
      await open(page);
      if (font) { await page.addStyleTag({ content: '.armory-head *{font-family:"' + font + '"!important}' }); await page.waitForTimeout(150); }
      const r = await page.evaluate(() => {
        const m = document.getElementById('equipment-modal')!; m.scrollLeft = 9999; const slid = m.scrollLeft; m.scrollLeft = 0;
        const b = (q: string) => document.querySelector(q)!.getBoundingClientRect();
        const h = b('.armory-head'), g = b('#hunter-build-grid'), t = b('.armory-title'), x = b('#equipment-close'), p = b('#armory-gp-pill');
        const te = document.querySelector('.armory-title') as HTMLElement;
        return { cut: te.scrollWidth - te.clientWidth, slid, left: Math.abs(h.left - g.left), right: Math.abs(h.right - g.right), gap: x.left - t.right, pill: h.right - p.right, under: p.top >= t.bottom - 8, level: Math.abs((x.top + x.bottom) / 2 - (t.top + t.bottom) / 2), edge: Math.abs(t.left - g.left) + Math.abs(p.left - g.left) + Math.abs(x.right - g.right) };
      });
      expect(r.slid).toBe(0);
      if (!font) expect(r.cut).toBeLessThanOrEqual(0);   // the title is whole: its gradient stops at its own box
      expect(r.left).toBeLessThanOrEqual(1); expect(r.right).toBeLessThanOrEqual(1);   // the gear's own edges
      expect(r.gap).toBeGreaterThan(0);
      expect(r.pill).toBeGreaterThanOrEqual(0);
      expect(r.under).toBe(true);   // Gear Power is under the title
      expect(r.level).toBeLessThanOrEqual(2);   // the X is level with it
      expect(r.edge).toBeLessThanOrEqual(2);    // all three on the gear's own edges
    });
  }
}
test('no box, no pill, no line of copy; Gear Power still opens how it is calculated', async ({ page }) => {
  await open(page);
  const look = await page.evaluate(() => { const h = getComputedStyle(document.querySelector('.armory-head')!), p = getComputedStyle(document.getElementById('armory-gp-pill')!); return [h.backgroundColor, h.borderBottomWidth, p.backgroundColor, p.borderTopWidth]; });
  expect(look).toEqual(['rgba(0, 0, 0, 0)', '0px', 'rgba(0, 0, 0, 0)', '0px']);
  await expect(page.locator('#armory-gear-power')).not.toHaveText('0');
  for (const words of ['Shape your hunter build', 'Aggregated from gear', 'discipline you have earned']) await expect(page.locator('#equipment-modal')).not.toContainText(words, { ignoreCase: true });   // W1368 took the last two
  await expect(page.locator('.armory-head p')).toHaveCount(0);
  await page.locator('#armory-gp-pill').click();
  await expect(page.locator('.gp-info-rows')).toBeVisible();
});
