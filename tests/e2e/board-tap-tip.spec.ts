/**
 * W1511 — the board's one-time tap tip (rides the W1508 board fixture).
 * W1508 — Silent Night's board-row cut (owner 2026-12-10: the Christmas tree backgrounds "look nice ... any way to make the
 * christmas stand out more on these player cards", as on the bigger cards). A row shows only a thin middle band of a card's
 * art, which on Silent Night was the tree's trunk behind the badges. Rows wearing it paint assets/backgrounds/lb-row-yuletide.webp
 * (the whole tree, star to snow, in the space between the badges and the number).
 * W1510 (owner: "do that background fix on all the backgrounds"): every background has a row cut now (tools/make_row_cuts.py);
 * the big cards keep the full art.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.LB_SHOTS || '';
test.use({ deviceScaleFactor: SHOTS ? 3 : 1 });   // pictures at iPhone sharpness
const row = (rank: number, alias: string, steps: number, avatar: string, tier: string, bg: string | null, extra: object = {}) =>
  Object.assign({ rank, alias, current_value: steps, avatar_id: 'avatar-skin-' + avatar + '.png', rankTier: tier, card_bg: bg, founderSeq: 0, prestige: 0 }, extra);

const BOARD = {
  ok: true, final: false, week: null, me: null,
  top: [
    row(1, 'Vesper', 123527, 'tempest', 'E', 'bg-god'),
    row(2, 'Orin', 120095, 'thirdblade', 'C', 'bg-arena', { founderSeq: 12 }),
    row(3, 'Lyra', 80792, 'violetqueen', 'S', 'bg-sgate', { founderSeq: 40 }),
    row(4, 'Doran', 73390, 'stardust', 'S+', 'bg-yuletide', { founderSeq: 7, prestige: 2 }),
    row(5, 'Mira', 67677, 'shadowborn', 'S', 'bg-yuletide', { founderSeq: 88 }),
    row(6, 'Tal', 61204, 'ascendant', 'C', null, { founderSeq: 140 }),
    row(7, 'Sable', 52011, 'frostweaver', 'D', 'bg-dgate'),
  ],
};

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed',
      'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
    ].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}

async function openBoard(page: Page, result: unknown) {
  await page.evaluate((res) => {
    const A = (window as any).Auth;
    A.fetchLeaderboardTop = async () => res;
    A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] });
    A.fetchStep100kClub = async () => ({ ok: true, members: [] });
    A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
    (window as any).openLeaderboardRanking('step_total');
  }, result);
  await expect(page.locator('#lb-rank-sheet')).toBeVisible();
}


const tip = (page: Page) => page.locator('#lb-rank-sheet #lb-tap-tip');
const reopen = async (page: Page) => {
  await page.locator('#lb-rank-close').click();
  await expect(page.locator('#lb-rank-sheet')).toBeHidden();
  await openBoard(page, BOARD);
};

test('the tap tip shows on the first open, and once "Got it" is tapped it never comes back', async ({ page }) => {
  await boot(page);
  await openBoard(page, BOARD);
  await expect(tip(page)).toBeVisible();
  await expect(tip(page)).toContainText('Tap any hunter to see their card');
  await reopen(page);   // closed without dismissing: it comes back
  await expect(tip(page)).toBeVisible();
  // it floats: the list stays put when it goes
  await page.waitForTimeout(600);
  const top = await page.locator('#lb-rank-sheet [data-profile-alias]').first().boundingBox();
  await tip(page).getByRole('button', { name: 'Got it' }).click();
  await expect(tip(page)).toHaveCount(0);
  expect((await page.locator('#lb-rank-sheet [data-profile-alias]').first().boundingBox())!.y).toBeCloseTo(top!.y, 0);
  expect(await page.evaluate(() => localStorage.getItem('hb_lb_tap_tip_v1'))).toBe('1');
  await reopen(page);
  await expect(page.locator('#lb-rank-sheet .lb-rank-row').first()).toBeVisible();
  await expect(tip(page)).toHaveCount(0);
  await page.reload();   // and after a restart
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await openBoard(page, BOARD);
  await expect(page.locator('#lb-rank-sheet .lb-rank-row').first()).toBeVisible();
  await expect(tip(page)).toHaveCount(0);
  // the flag rides the cloud backup, so a reinstall or a new phone doesn't bring it back
  const src = await page.evaluate(() => fetch('app.js').then((r) => r.text()));
  expect(src.slice(src.indexOf('const SNAPSHOT_KEYS = ['), src.indexOf('const SNAPSHOT_KEYS = [') + 600)).toContain("'hb_lb_tap_tip_v1'");
});

test('tapping a hunter retires the tip too', async ({ page }) => {
  await boot(page);
  await openBoard(page, BOARD);
  await expect(tip(page)).toBeVisible();
  await page.evaluate(() => { (window as any).Auth.fetchPublicProfile = async () => ({ ok: false }); });
  await page.locator('#lb-rank-sheet .lb-rank-row').filter({ hasText: /lyra/i }).click();
  await expect(tip(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('hb_lb_tap_tip_v1'))).toBe('1');
});

test('W1576: the floor board has no crown beside a name, nor a 1ST / 2ND / 3RD', async ({ page }) => {
  await boot(page);
  const top = [105, 103, 102, 100, 99].map((f, i) => row(i + 1, ['Vesper', 'Orin', 'Lyra', 'Doran', 'Mira'][i], f, 'tempest', 'S', 'bg-sgate', { hall_ordinal: f >= 100 ? [2, 3, 1, 4][i] : null }));
  await page.evaluate((res) => {
    (window as any).Auth.fetchLeaderboardTop = async () => res;
    (window as any).openLeaderboardRanking('floor_best');
  }, { ok: true, final: false, week: null, me: null, top });
  const sheet = page.locator('#lb-rank-sheet');
  await expect(sheet.locator('.lb-rank-name').filter({ hasText: /mira/i })).toBeVisible();
  await expect(sheet.locator('.lb-rank-crown')).toHaveCount(0);
  await expect(sheet.getByText(/^(1ST|2ND|3RD|4TH)$/)).toHaveCount(0);
  if (SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: SHOTS + '/floor-crowns.png' }); }
});
