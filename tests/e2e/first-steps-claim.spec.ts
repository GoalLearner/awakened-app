/**
 * W1610 — owner 2026-12-26 (two pictures of First Steps): "it didn't notify me to claim choose what to train and win an
 * ascent battle". The strip was only drawn on the way into Status, and both are done without leaving it. A finished step
 * now turns to CLAIM at once and says so one time. A step not done yet, tapped on Status, shows where it is done.
 * And "make sure that avatar doesn't get in the way of the first steps": the breathing hunter stays under the strip.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, width = 430) {
  await page.setViewportSize({ width, height: 932 });
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.ob4-host,#cin-onboarding,#signin-gate{display:none!important}';
    const put = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('k')) { const s = document.createElement('style'); s.id = 'k'; s.textContent = css; r.appendChild(s); } };
    put(); document.addEventListener('DOMContentLoaded', put);
    if (localStorage.getItem('hb_first_steps_v1')) return;
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_fg_guide_v1',
      'hb_healthkit_prompted', 'hb_ascent_opening_seen_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    const st = { pts: 2400 }; localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
    localStorage.setItem('hb_first_steps_v1', JSON.stringify({ claimed: { habit: true, gate: true, friend: true, coop: true }, dismissed: false }));
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.getElementById('sc-arena-btn') || !!document.getElementById('tab-profile'));
  await page.locator('#tab-profile').click();
  await expect(page.locator('#first-steps-strip .fs-row')).toHaveCount(6);
}
const row = (page: Page, id: string) => page.locator('[data-fs-step="' + id + '"]');

test('choosing what to train on Status turns the row to CLAIM at once, says so once, and pays', async ({ page }) => {
  await boot(page);
  await expect(row(page, 'stats').locator('.fs-go')).toBeVisible();
  await row(page, 'stats').click();   // not done: it goes to the choice
  await expect(page.locator('.sc-train')).toBeInViewport();
  await page.locator('.sc-train [data-train="strength"]').click();
  await expect(page.locator('.habit-toast')).toContainText('Step done. Claim +15 souls');
  await page.locator('.habit-toast').click();
  await expect(row(page, 'stats')).toBeInViewport();
  await expect(row(page, 'stats').locator('.fs-claimbtn')).toHaveText('CLAIM +15');
  await row(page, 'stats').click();
  await expect(row(page, 'stats').locator('.fs-claimtag')).toHaveText('DONE');
  await page.waitForTimeout(400);
  await page.locator('.sc-train [data-train="speed"]').click();
  await page.waitForTimeout(500);
  await expect(page.locator('.habit-toast').filter({ hasText: 'Step done' })).toHaveCount(0);   // once
});

test('a won Ascent fight is there to claim when the tower closes', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page);
  await expect(row(page, 'battle').locator('.fs-go')).toBeVisible();
  await page.locator('#sc-arena-btn').click();
  await page.locator('#arena-body [data-ar="fight"][data-floor="1"]').first().click();
  const go = page.locator('#arena-body [data-ar="introgo"]');
  if (await go.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await go.click();
  for (let i = 0; i < 60 && !(await page.locator('#arena-body [data-ar="tower"].cta, #arena-body .pkb2-result').count()); i++) {
    await page.locator('#arena-body .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"], #arena-body [data-ar="next"]').first().click({ timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_arena_v2') || '{}').wins)).toBeGreaterThan(0);
  await expect(page.locator('.habit-toast').filter({ hasText: 'Step done' })).toHaveCount(0);   // never over the fight
  // EXIT from the result goes to the tower, EXIT from the tower leaves
  for (let i = 0; i < 4 && await page.locator('#arena-overlay:not(.hidden)').count(); i++) { await page.locator('#arena-close').click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600); }
  await expect(page.locator('#arena-overlay')).toBeHidden();
  await expect(row(page, 'battle').locator('.fs-claimbtn')).toHaveText('CLAIM +15');
  await expect(page.locator('.habit-toast').filter({ hasText: 'Step done' })).toBeVisible({ timeout: 8_000 });
});

for (const width of [320, 393, 440]) {
  test('the breathing hunter stays under the First Steps strip @' + width, async ({ page }) => {
    await boot(page, width);
    await expect(page.locator('.sc-hunter canvas').first()).toBeAttached({ timeout: 10_000 });
    const m = await page.evaluate(() => {
      const strip = document.getElementById('first-steps-strip')!.getBoundingClientRect();
      const i = document.getElementById('sc-avatar-img') as HTMLImageElement, c = document.querySelector('.sc-hunter canvas') as HTMLCanvasElement;
      const r = c.getBoundingClientRect(), a = i.naturalWidth / i.naturalHeight, h = Math.min(r.height, r.width / a);
      return { strip: strip.bottom, head: r.bottom - h };   // the figure stands at the bottom of its canvas
    });
    expect(m.head).toBeGreaterThanOrEqual(m.strip);
  });
}
