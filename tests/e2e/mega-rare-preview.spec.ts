import { test, expect, Page } from '@playwright/test';

/* W1633 — Settings › "Preview a Mega-Rare drop": the real reveal of each of the three weapons, nothing granted or saved. */
async function boot(page: Page, role: string | null) {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.addInitScript((r) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner{display:none!important}';
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); });
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (r) localStorage.setItem('hb_board_cache_v1', JSON.stringify({ me: { role: r } }));
  }, role);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__previewMegaRare);
  await page.waitForFunction(() => !(window as any).__stage.busy());
}
const saved = (page: Page) => page.evaluate(() => Object.keys(localStorage)
  .filter((k) => /invent|relic|card|guild|achiev|activity|nonce|feed|souls/i.test(k)).sort().map((k) => k + '=' + localStorage.getItem(k)));

test('the row plays all three reveals in turn and saves nothing', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page, 'owner');
  await page.evaluate(() => (document.getElementById('settings-btn') as HTMLElement).click());
  const row = page.locator('#settings-preview-mega');
  await expect(row).not.toHaveClass(/hidden/);
  const before = await saved(page);
  await row.evaluate((el: HTMLElement) => { const b = document.getElementById('settings-help-toggle'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); el.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('row.png') });
  await row.click();
  const ov = page.locator('#reveal-overlay');
  const names = await page.evaluate(() => ['nightfall_blade', 'reverie_staff', 'vigil_bow'].map((id) => (window as any).Drops.CARDS[id].name));
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('#reveal-card-name')).toHaveText(names[i], { timeout: 8000 });
    await expect(ov).toHaveClass(/reveal-overlay--mythic/);
    if (i === 0) { await page.waitForTimeout(12_500); }            // the first plays through
    else { await page.waitForTimeout(1300); await ov.click({ position: { x: 200, y: 700 } }); await page.waitForTimeout(900); }   // the others: a tap brings the card
    await page.screenshot({ path: test.info().outputPath('drop' + i + '.png') });
    await ov.click({ position: { x: 200, y: 700 } });
  }
  await page.waitForTimeout(1200);
  await expect(ov).toHaveClass(/hidden/);
  expect(await saved(page)).toEqual(before);
});

test('other hunters never see the row', async ({ page }) => {
  await boot(page, null);
  await page.evaluate(() => (document.getElementById('settings-btn') as HTMLElement).click());
  await expect(page.locator('#settings-preview-mega')).toHaveClass(/hidden/);
});

/* W1634 — the Mega-Rare score: the song's hit is at 6.42 s, on the strike; a skip takes it there; closing ends it. */
const score = (page: Page) => page.evaluate(() => (window as any).__megaReveal.score());
test('the score keeps time with the reveal, follows a skip, and stops with the screen', async ({ page }) => {
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  const ov = page.locator('#reveal-overlay');
  // at the strike the song is within a fifth of a second of its hit
  const at = await page.evaluate(() => new Promise<number>((res) => {
    const st = document.getElementById('sigil-bloom-stage')!;
    new MutationObserver((_, o) => { if (st.classList.contains('is-strike-2')) { o.disconnect(); const s = (window as any).__megaReveal.score(); res(s ? s.at : -1); } }).observe(st, { attributes: true });
    (window as any).__previewMegaRare();
  }));
  expect(Math.abs(at - 6.42)).toBeLessThan(0.2);
  await page.waitForTimeout(5500);
  expect((await score(page)).len).toBeGreaterThan(40);   // it plays on while the card is read
  await ov.click({ position: { x: 200, y: 700 } });
  await expect.poll(() => score(page)).toBeNull();
  // the second weapon: a tap brings the card forward, and the song goes to its hit
  await expect(page.locator('#reveal-card-name')).toHaveText(/Reverie/);
  await page.waitForTimeout(1600);
  expect((await score(page)).at).toBeLessThan(4);
  await ov.click({ position: { x: 200, y: 700 } });
  expect((await score(page)).at).toBeGreaterThan(6.3);
});

test('sound off: no score', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hb_sound', 'off'));
  await boot(page, 'owner');
  await page.evaluate(() => (window as any).__previewMegaRare());
  await page.waitForTimeout(2000);
  expect(await score(page)).toBeNull();
});
