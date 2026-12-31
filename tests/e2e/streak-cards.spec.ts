/**
 * Awakened -- streak cards (W1503).
 *
 * Owner 2026-12-09: "pop up these to users that they are consistently hitting these numbers/streaks so they can see the
 * recognition and given the option to share ... pop them up at 7-days, 14-days, 21-days, and 30-day streaks". Walking at
 * 6,000 / 7,000 / 8,000 / 9,000 / 10,000+ steps, sleep at 7.5 / 8+ hours (no 7-hour card), Share only. One card per kind
 * per day, the highest tier that reached a milestone that day, each shown once.
 */
import { test, expect, Page } from '@playwright/test';

const ymd = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// newest first: vals[0] is today
const days = (vals: number[]) => Object.fromEntries(vals.map((v, i) => [ymd(i), v]));
const run = (n: number, v: number) => Array(n).fill(v);

async function boot(page: Page, steps: number[], sleep: number[] = [], cards?: unknown) {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.addInitScript(([steps, sleep, cards]) => {
    // the seeded steps win a weekly hunt on some weekdays: its screens go first, so tap through them as a player does, and the card is next
    setInterval(() => (document.querySelector('#boss-result-overlay[aria-hidden="false"] .hr-frame, #reveal-overlay.is-card-revealed') as HTMLElement | null)?.click(), 400);
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__p')) return; sessionStorage.setItem('__p', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: steps, sleep_hours_daily: sleep }));
    if (cards) localStorage.setItem('hb_streak_cards', JSON.stringify(cards));
  }, [days(steps), days(sleep), cards] as [Record<string, number>, Record<string, number>, unknown]);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).__streakCard === 'function');
  await page.waitForFunction(() => !(window as any).__stage.busy());
}
const check = (page: Page) => page.evaluate(() => (window as any).__streakCard());
const pop = (page: Page) => page.locator('#sk-pop');
async function closeIt(page: Page) {
  await page.locator('#sk-pop .sk-later').click();
  await expect(pop(page)).toHaveCount(0);
}

test('7 days at 10,000+ steps: the 10,000 card counts up to 7, lands, and offers Share only', async ({ page }) => {
  await boot(page, [...run(7, 10400), 3000]);
  await check(page);
  const p = pop(page);
  await expect(p).toHaveAttribute('data-kind', 'walk');
  await expect(p).toHaveAttribute('data-tier', '10000');
  await expect(p).toHaveAttribute('data-days', '7');
  await expect(p).toHaveClass(/sk-btns/, { timeout: 5000 });   // the buttons come after the number lands
  await expect(p.locator('.sk-share')).toHaveText('Share');
  await expect(p.locator('button')).toHaveCount(2);              // Share and Not now, no Save button
  expect(await p.locator('.sk-card img').evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1080, 1920]);
  await closeIt(page);
  await check(page);                                              // shown once
  await page.waitForTimeout(800);
  await expect(pop(page)).toHaveCount(0);
});

test('the highest tier that reached a milestone wins: 3 days at 10,000 on top of 11 at 8,500 is the 8,000 card at 14', async ({ page }) => {
  await boot(page, [...run(3, 10200), ...run(11, 8500), 2000]);
  await check(page);
  await expect(pop(page)).toHaveAttribute('data-tier', '8000');
  await expect(pop(page)).toHaveAttribute('data-days', '14');
});

test('no card off a milestone, and none for 7-hour nights', async ({ page }) => {
  await boot(page, [...run(8, 12000), 1000], [...run(7, 7.2), 5]);
  await check(page);
  await page.waitForTimeout(800);
  await expect(pop(page)).toHaveCount(0);
});

test('today must count: 7 earlier days at 10,000 with today short is no card', async ({ page }) => {
  await boot(page, [5200, ...run(7, 10400), 1000]);
  await check(page);
  await page.waitForTimeout(800);
  await expect(pop(page)).toHaveCount(0);
});

test('sleep: 21 nights of 8+ hours is the 8-hour card; walking and sleep show one after the other', async ({ page }) => {
  await boot(page, [...run(30, 6500), 100], [...run(21, 8.3), 6]);
  await check(page);
  await expect(pop(page)).toHaveAttribute('data-kind', 'walk');
  await expect(pop(page)).toHaveAttribute('data-days', '30');
  await expect(pop(page)).toHaveClass(/sk-btns/, { timeout: 5000 });
  await closeIt(page);
  // W1706 — a division up the same steps brought stands in front of it: tapped away
  await expect(async () => { await page.evaluate(() => (document.querySelector('#boss-result-overlay:not(.hidden) .hr-frame, #reveal-overlay:not(.hidden) #reveal-keep:not(.hidden), #reveal-overlay:not(.hidden), #divup-screen:not(.hidden)') as HTMLElement | null)?.click()); expect(await pop(page).count()).toBe(1); }).toPass({ timeout: 15000 });
  await expect(pop(page)).toHaveAttribute('data-kind', 'sleep', { timeout: 15000 });   // the sleep card waited its turn
  await expect(pop(page)).toHaveAttribute('data-tier', '8');
  await expect(pop(page)).toHaveAttribute('data-days', '21');
});

test('one card a day per kind, unless a higher tier lands later that day', async ({ page }) => {
  // the 6,000 card was shown this morning; now the 10,000 streak reaches 7 too
  await boot(page, run(7, 10100), [], { last: { walk: { d: ymd(0), t: 6000 } }, seen: ['walk:6000:7:' + ymd(0)] });
  await check(page);
  await expect(pop(page)).toHaveAttribute('data-tier', '10000');
});

test('a lower tier after a higher one the same day does not show', async ({ page }) => {
  await boot(page, run(7, 6500), [], { last: { walk: { d: ymd(0), t: 10000 } }, seen: [] });
  await check(page);
  await page.waitForTimeout(800);
  await expect(pop(page)).toHaveCount(0);
});

test('the 7.5-hour card shows the nightly average in hours and minutes', async ({ page }) => {
  await boot(page, [], [...run(14, 7.75), 6]);
  await check(page);
  await expect(pop(page)).toHaveAttribute('data-tier', '7.5');
  expect(await page.evaluate(() => (window as any).__streakFind('sleep'))).toMatchObject({ t: 7.5, days: 14, avg: 7.75 });
});

test('the owner preview plays all seven cards in order and saves nothing (W1504)', async ({ page }) => {
  await boot(page, [1000]);
  await page.evaluate(() => (window as any).__previewStreakCards());
  const want = [['walk', '6000', '7'], ['walk', '7000', '14'], ['walk', '8000', '21'], ['walk', '9000', '30'], ['walk', '10000', '30'], ['sleep', '7.5', '14'], ['sleep', '8', '30']];
  for (const [kind, tier, n] of want) {
    await expect(pop(page)).toHaveAttribute('data-tier', tier, { timeout: 6000 });
    await expect(pop(page)).toHaveAttribute('data-kind', kind);
    await expect(pop(page)).toHaveAttribute('data-days', n);
    await expect(pop(page)).toHaveClass(/sk-btns/, { timeout: 5000 });
    await page.locator('#sk-pop .sk-later').click();
  }
  await page.waitForTimeout(800);
  await expect(pop(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('hb_streak_cards'))).toBeNull();
});

test('the Settings row is owner-only', async ({ page }) => {
  await boot(page, [1000]);
  await expect(page.locator('#settings-preview-streaks')).toHaveClass(/hidden/);
});
