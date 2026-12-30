/**
 * W1698 — the First Awakened's New Year welcome to the 8K Challenge.
 * Owner 2026-12-30: "on January 1-January 10 -- there should be a welcome to new users and old users to the new year 8K
 * challenge maybe said by the first awakened". Once per hunter, on those days only; its button opens the challenge.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, at: string, o: { joined?: string; lang?: string; w?: number; h?: number; on?: boolean } = {}) {
  await page.setViewportSize({ width: o.w || 430, height: o.h || 932 });
  await page.clock.install({ time: new Date(at) });
  await page.addInitScript(({ joined, lang, on }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-kill')) { const s = document.createElement('style'); s.id = 'e2e-kill'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (on) (window as any).__sk8HelloOn = true;
    if (sessionStorage.getItem('__ny')) return; sessionStorage.setItem('__ny', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1',
      'hb_tour_welcome_back_v1', 'hb_v4_letter', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_lb_tap_tip_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1', 'hb_fm_pointer_seen'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_onboarding_first_xp_date', joined);
    const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    if (lang) localStorage.setItem('hb_lang', lang);
  }, { joined: o.joined || '2026-11-02', lang: o.lang || '', on: o.on !== false });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__sk8Hello);
}
const box = (p: Page) => p.locator('#fa-coachmark-overlay'), lines = (p: Page) => p.locator('#fa-coach-speech .fa-coach-line');

test('an old hunter on January 1: greeted once, and the button opens the 8K Challenge', async ({ page }) => {
  await boot(page, '2027-01-01T09:00:00');
  await expect(box(page)).toBeVisible({ timeout: 10_000 });
  await expect(box(page)).toHaveAttribute('data-context', 'sk8hello');
  await expect(lines(page)).toHaveText(['Happy New Year, hunter. Good to see you again.', 'The 8K Challenge has begun: 8,000 steps a day, every day.']);
  await page.locator('.fa-coach-sheet').click({ position: { x: 60, y: 120 } });
  await expect(lines(page)).toHaveText(['Reach 8,000 and open Awakened before midnight, or the day is lost.', '60 days in one streak earns the Boots of the Sixty-Day March.', 'Anyone can earn the boots. Members can wear them.']);
  await expect.poll(() => page.locator('.fa-coach-art').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.locator('#fa-coach-cta').click();
  await expect(box(page)).toBeHidden();
  await expect(page.locator('#lb-sk8')).toBeVisible({ timeout: 10_000 });
  await page.reload(); await page.waitForFunction(() => !!(window as any).__sk8Hello); await page.waitForTimeout(2500);
  await expect(box(page)).toBeHidden();
});
test('later in those days an old hunter hears that the days since January 1 count; Later only closes it', async ({ page }) => {
  await boot(page, '2027-01-06T09:00:00');
  await expect(lines(page).last()).toHaveText('Late start? Open the app by January 10 and your days since January 1 count.', { timeout: 10_000 });
  await page.locator('.fa-coach-sheet').click({ position: { x: 60, y: 120 } });
  await page.locator('#fa-coach-later').click();
  await expect(box(page)).toBeHidden(); await expect(page.locator('#lb-sk8')).toBeHidden();
  expect(await page.evaluate(() => (window as any).__sk8Hello.due())).toBe(false);
});
test('a hunter who joined in January is welcomed to Awakened, and is not told about earlier days', async ({ page }) => {
  await boot(page, '2027-01-06T09:00:00', { joined: '2027-01-06' });
  await expect(lines(page)).toHaveText(['Happy New Year, hunter. Welcome to Awakened.', 'The 8K Challenge has begun: 8,000 steps a day, every day.'], { timeout: 10_000 });
});
for (const [at, due] of [['2026-12-31T23:59:00', false], ['2027-01-01T00:01:00', true], ['2027-01-10T23:58:00', true], ['2027-01-11T00:01:00', false]] as const)
  test(`the days: ${at} → ${due}`, async ({ page }) => { await boot(page, at); expect(await page.evaluate(() => (window as any).__sk8Hello.due())).toBe(due); });
test('an app left open over New Year greets on the way back in; one that has not finished the first screens does not', async ({ page }) => {
  await boot(page, '2026-12-31T22:00:00'); await page.waitForTimeout(1500); await expect(box(page)).toBeHidden();
  await page.clock.setSystemTime(new Date('2027-01-01T08:00:00'));
  await page.evaluate(() => { localStorage.removeItem('hb_onboarding_seen_v2'); }); expect(await page.evaluate(() => (window as any).__sk8Hello.due())).toBe(false);
  await page.evaluate(() => { localStorage.setItem('hb_daily_insight_last_shown', '2027-01-01'); localStorage.setItem('hb_onboarding_seen_v2', '1'); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(box(page)).toBeVisible({ timeout: 10_000 });
});
for (const [lang, w, h] of [['en', 320, 568], ['es', 320, 568], ['fr', 320, 568], ['de', 320, 568], ['ja', 320, 568], ['ko', 320, 568], ['pt', 320, 568], ['tl', 320, 568], ['it', 320, 568], ['en', 430, 932], ['ja', 375, 667]] as const)
  test(`fits ${w} in ${lang}, in its own words`, async ({ page }) => {
    await boot(page, '2027-01-03T09:00:00', { lang, w, h });
    await expect(box(page)).toBeVisible({ timeout: 10_000 });
    for (const n of [1, 2]) {
      await page.waitForTimeout(500);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${lang}-${w}-${n}.png` });
      const m = await page.evaluate(() => { const s = document.querySelector('.fa-coach-sheet')!, r = s.getBoundingClientRect(), f = document.querySelector('.fa-coach-figure')!.getBoundingClientRect(); const c = document.getElementById('fa-coach-cta'), l = document.getElementById('fa-coach-later'); const rows = (e: Element | null) => { if (!e) return 1; const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size; }; return { rows: Math.max(rows(c), rows(l)), cta: c ? (() => { const g = document.createRange(); g.selectNodeContents(c); return Math.round(g.getBoundingClientRect().width - c.clientWidth); })() : 0, side: s.scrollWidth - s.clientWidth, top: f.top, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right }; });
      expect(m.side).toBeLessThanOrEqual(0); expect(m.cta).toBeLessThanOrEqual(0); expect(m.rows).toBe(1); expect(m.top).toBeGreaterThanOrEqual(-24); for (const k of ['bottom', 'left', 'right'] as const) expect(m[k], k).toBeGreaterThanOrEqual(0);
      if (lang !== 'en') expect(await page.locator('.fa-coach-sheet').innerText()).not.toMatch(/Happy New Year|has begun|Late start|before midnight|Anyone can|See the challenge|Later|Tap to/);
      if (n === 1) await page.locator('.fa-coach-sheet').click({ position: { x: 60, y: 120 } });
    }
  });
