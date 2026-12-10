/**
 * W1463 — the Holiday Gate's drops in the Wardrobe (owner 2026-12-06: "The holiday drops should appear in the wardrobe as
 * well...maybe it own category like holiday skins .. background as well... and ink"). While the gate is open every drop
 * shows in a Holiday group at the top of Looks, Backgrounds and Inks, locked until it drops; after the gate closes only
 * what a hunter owns stays (they are exclusive).
 */
import { test, expect, Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

async function boot(page: Page, extra: Record<string, string>, off = false) {
  await page.clock.install({ time: new Date('2026-12-20T20:00:00Z') });   // Dec 20, noon PST: the gate is open
  await page.addInitScript(([ls, holidayOff]) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#rh-sheet,#rh-scrim,.ach-toast,#ach-toast,#earn-ce,#awk-herald{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (holidayOff) (window as any).__holidayOff = true;
    (window as any).__holClaimMock = async () => ({ ok: false });
    (window as any).__holMeMock = async () => ({ ok: true, live: !holidayOff, owned: [] });
    if (sessionStorage.getItem('__wh')) return; sessionStorage.setItem('__wh', '1');
    localStorage.setItem('hb_daily_insight_last_shown', '2026-12-20');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r-a', name: 'Hydrate', emoji: '', difficulty: 'easy', type: 'build', primaryStat: 'VIT' }]));
    localStorage.setItem('hb_completions', JSON.stringify({ '2026-06-01': ['r-a'] }));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [extra, off] as const);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).__openWardrobe);
  await page.waitForTimeout(700);
  await page.evaluate(() => (window as any).__openWardrobe());
}
const sheet = (page: Page) => page.locator('#wd-sheet');
const tab = (page: Page, t: string) => sheet(page).locator('.wx-tab[data-tab="' + t + '"]');
const firstHead = (page: Page, pane: string) => sheet(page).locator(pane + ' .wx-sec-h').first();

test('gate open, nothing dropped: each tab leads with a Holiday group, locked, and a tap names the gate', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(e.message));
  await boot(page, {});
  const sh = sheet(page);
  await expect(sh).toBeVisible();
  const hol = sh.locator('.wx-hol');
  await expect(hol.locator('.wx-sk')).toHaveCount(2);
  await expect(hol.locator('[data-sk="yulehis"] .wx-sk-st')).toHaveText('GATE DROP');
  await expect(hol.locator('[data-sk="yulehers"]')).toHaveClass(/is-locked/);
  await expect(sh.locator('.wx-sec-hol').first()).toContainText('0 / 2');
  await hol.locator('[data-sk="yulehis"]').click();
  await expect(sh.locator('.wx-dt.open .wx-pg-nm').first()).toBeVisible();
  await expect(sh.locator('.wx-dt.open .wx-ms-n').filter({ hasText: 'Holiday Gate' })).toHaveCount(2);   // both looks page in
  await sh.locator('.wx-dt-x').click();

  await tab(page, 'bgs').click();
  await expect(firstHead(page, '.wx-bg-list')).toContainText('Holiday');
  await expect(sh.locator('.wx-bg-list [data-bg="bg-yuletide"]')).toHaveClass(/is-locked/);

  await tab(page, 'inks').click();
  const inkHead = sh.locator('.wx-sec-hol').filter({ hasText: 'Holiday' });
  await expect(inkHead.last()).toContainText('0 / 1');
  await expect(sh.locator('.wx-sl[data-sl="ink"][data-id="yuletide"]')).toHaveClass(/is-locked/);
  await expect(sh.locator('.wx-sl[data-sl="ink"][data-id="ivory"]')).toHaveCount(1);   // the Inkwell still renders under it
  expect(errs).toEqual([]);
});

test('gate closed: what was dropped stays in Holiday, what was not is gone', async ({ page }) => {
  await boot(page, { hb_hol_owned_v1: JSON.stringify(['bg', 'ink']) }, true);
  const sh = sheet(page);
  await expect(sh).toBeVisible();
  await expect(sh.locator('.wx-hol')).toHaveCount(0);   // neither skin dropped: no looks group
  await tab(page, 'bgs').click();
  await expect(sh.locator('.wx-bg-list [data-bg="bg-yuletide"]')).toHaveCount(1);
  await expect(sh.locator('.wx-bg-list [data-bg="bg-yuletide"]')).not.toHaveClass(/is-locked/);
  await tab(page, 'inks').click();
  await expect(sh.locator('.wx-sl[data-sl="ink"][data-id="yuletide"]')).not.toHaveClass(/is-locked/);
});

test('gate closed, nothing dropped: no holiday item anywhere', async ({ page }) => {
  await boot(page, {}, true);
  const sh = sheet(page);
  await expect(sh).toBeVisible();
  await expect(sh.locator('.wx-hol, .wx-sec-hol')).toHaveCount(0);
  await expect(sh.locator('[data-bg="bg-yuletide"], .wx-sl[data-id="yuletide"]')).toHaveCount(0);
});

// W1507 (owner 2026-12-10: Silent Night was his on the server, still locked in the Wardrobe): opening the Wardrobe asks the
// server what the gate has given (once a minute), and a gain unlocks it on screen with no tap into the gate.
test('the Wardrobe asks the server: a drop granted there unlocks on open', async ({ page }) => {
  await boot(page, {});
  const sh = sheet(page);
  await tab(page, 'bgs').click();
  await expect(sh.locator('.wx-bg-list [data-bg="bg-yuletide"]')).toHaveClass(/is-locked/);
  await page.evaluate(() => { (window as any).__holMeMock = async () => ({ ok: true, live: true, owned: ['bg', 'hers'] }); });
  await page.clock.fastForward(61_000);
  await page.evaluate(() => (window as any).__openWardrobe());
  await tab(page, 'bgs').click();
  await expect(sh.locator('.wx-bg-list [data-bg="bg-yuletide"]')).not.toHaveClass(/is-locked/, { timeout: 3000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_hol_owned_v1') || '[]'))).toEqual(expect.arrayContaining(['bg', 'hers']));
});
