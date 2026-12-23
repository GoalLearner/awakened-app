/**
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


test('a Silent Night row paints its row cut, and so does every other background', async ({ page }) => {
  await boot(page);
  await openBoard(page, BOARD);
  const sheet = page.locator('#lb-rank-sheet');
  const doran = sheet.locator('.lb-rank-row').filter({ hasText: /doran/i });
  await expect(doran).toHaveCount(1);
  const bg = await doran.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(bg).toContain('lb-row-yuletide.webp');
  expect(bg).not.toContain('lb-bg-yuletide.webp');
  const orin = await sheet.locator('.lb-rank-row').filter({ hasText: /orin/i }).evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(orin).toContain('lb-row-arena.webp');
  const ids = ['yuletide', '100k', 'agate', 'allmega', 'arena', 'bgate', 'boss500', 'cgate', 'collog', 'dgate', 'egate',
    'floor100', 'founder', 'gatewarden', 'god', 'mega', 'sgate', 'splus', 'srank', 'streak30', 'streak365'];
  const bad = await page.evaluate((ids) => Promise.all(ids.map(async (id) => {
    const r = await fetch('assets/backgrounds/lb-row-' + id + '.webp');
    const sw = await fetch('sw.js').then((x) => x.text());
    return (r.status === 200 && sw.indexOf('lb-row-' + id + '.webp') > 0) ? '' : id;   // ships, and the app keeps it offline
  })).then((a) => a.filter(Boolean)), ids);
  expect(bad).toEqual([]);
  // a row with no background keeps the basic texture
  const tal = await sheet.locator('.lb-rank-row').filter({ hasText: /tal/i }).first().evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(tal).not.toContain('lb-row-arena');
  if (SHOTS) {
    await page.evaluate(() => Promise.all([...document.querySelectorAll('#lb-rank-sheet .lb-crest-por, #lb-rank-sheet .lb-rank-row')].map((el) => new Promise<void>((res) => {
      const u = getComputedStyle(el).backgroundImage.match(/url\("(.+?)"\)/g); if (!u) return res();
      Promise.all(u.map((x) => new Promise<void>((r2) => { const i = new Image(); i.onload = i.onerror = () => r2(); i.src = x.slice(5, -2); }))).then(() => res());
    }))));
    await page.waitForTimeout(800);
    await sheet.locator('.lb-rank-row').filter({ hasText: /lyra/i }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/board-row-cut-after.png' });
    await page.evaluate(() => document.querySelectorAll('#lb-rank-sheet .lb-rank-row').forEach((el) => (el as HTMLElement).style.removeProperty('--lb-row-cut')));
    await page.waitForTimeout(400);
    await page.screenshot({ path: SHOTS + '/board-row-cut-before.png' });
  }
});

// W1585 — owner 2026-12-23: "Why is my profile card background off when it's big on the highest floor versus the normal background"
for (const width of [320, 440]) {
  test('the #1 card wears the row cut too: the tower stands between the name and the number (' + width + ')', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await boot(page);
    await openBoard(page, { ...BOARD, top: [row(1, 'Vesper', 105, 'tempest', 'S+', 'bg-floor105'), ...BOARD.top.slice(1)] });
    const lead = page.locator('#lb-rank-sheet .lb-rank-leader');
    const bg = await lead.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bg).toContain('lb-row-floor105.webp');
    expect(bg).not.toContain('lb-bg-floor105.webp');
    const at = await lead.evaluate((el) => {
      const mid = (q: string) => { const r = el.querySelector(q)!.getBoundingClientRect(); return r.left + r.width / 2; };
      return { light: mid('.bgfx-core'), crest: el.querySelector('.lb-rank-leader-info')!.getBoundingClientRect().left, num: mid('.lb-rank-leader-value') };
    });
    expect(at.light).toBeGreaterThan(at.crest);
    expect(at.light).toBeLessThan(at.num);
  });
}
