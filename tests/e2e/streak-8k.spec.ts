/**
 * W1632 — the 8K Streak board, the one Hall of Fame, and lists that stop at their ends.
 *
 * Owner 2026-12-27: "How many consecutive days you can walk 8,000 steps in the high scores", "like the Ironman high scores on
 * osrs", "you can try again but the streak starts over so you have to climb again", "Thinking of just combining 100K club and
 * Hall of Fame", "Fix this so it doesn't allow to scroll too high or too low".
 */
import { test, expect, Page } from '@playwright/test';

const key = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
const days = (steps: number[]) => Object.fromEntries(steps.map((s, i) => [key(i), s]));

async function open(page: Page, at: string, daily: Record<string, number>, tab = 'streak-8k', extra: { me?: unknown; club?: unknown[]; hall?: unknown[]; best?: unknown; clubMe?: unknown } = {}) {
  await page.clock.setFixedTime(new Date(at));
  await page.addInitScript(({ daily }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-kill')) { const s = document.createElement('style'); s.id = 'e2e-kill'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_lb_tap_tip_v1', 'hb_tour_quests_v1', 'hb_tour_items_v1',
      'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_v4_letter', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: daily }));
  }, { daily });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).openLeaderboardRanking && !!(window as any).Auth);
  await page.evaluate((x) => {
    const w = window as any, A = w.Auth, me = (A.getCurrentUser() || {}).alias || 'DevUser';
    w.__sent = [];
    A.submitStreak8k = async (today: string, d: unknown) => { w.__sent.push([today, d]); return { ok: true, rows: [], me: null }; };
    A.fetchStreak8k = async () => ({ ok: true, me: x.me || null, rows: [
      { rank: 1, alias: 'killua', days: 42, steps: 1204310, alive: true }, { rank: 2, alias: 'techniz', days: 40, steps: 702118, alive: false },
      { rank: 3, alias: me, days: 2, steps: 18000, alive: false }, ...Array.from({ length: 40 }, (_, i) => ({ rank: i + 4, alias: 'h' + i, days: 1, steps: 9000 - i, alive: true }))] });
    A.fetchLeaderboardTop = async () => ({ ok: true, top: [], me: null });
    A.fetchLastWeekSteps = async () => ({ ok: true, records: [] });
    A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
    A.fetchStep100kClub = async () => ({ ok: true, members: x.club || [], me: x.clubMe || null });
    A.fetchLeaderboardHallOfFame = async () => ({ ok: true, records: x.hall || [], me_best: x.best || null });
    localStorage.removeItem('hb_lb_100k_club'); localStorage.removeItem('hb_lb_hof_step_total');
    w.openLeaderboardRanking('step_total');
  }, extra);
  await page.locator(`[data-lb-tab="${tab}"]`).click();
}

test('before January 1: the countdown and the one rule, nothing sent', async ({ page }) => {
  await open(page, '2026-12-30T14:00:00', { '2026-12-30': 9000 });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('Starts in 2 days');
  await expect(page.locator('.sk8-rule:not(.sk8-prize)')).toContainText('Miss one day and your streak ends');
  await expect(page.locator('.sk8-r')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__sent.length)).toBe(0);
});

test('a run going: today under 8,000 does not break it, and the days are sent to the server', async ({ page }) => {
  await open(page, '2027-01-04T14:00:00', { '2026-12-31': 20000, ...days([8000, 9000, 12000, 5120]) });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('3 days in a row');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toContainText('Still alive');
  await expect(page.locator('#lb-sk8 .sk8-ln')).toContainText('5,120 / 8,000');
  await expect(page.locator('#lb-sk8 .sk8-ln')).toContainText('2,880 to go');
  await expect(page.locator('.sk8-r:not(.sk8-h)')).toHaveCount(43);
  const last = await page.evaluate(() => (window as any).__sent.slice(-1)[0]);
  expect(last).toEqual(['2027-01-04', days([8000, 9000, 12000, 5120])]);   // this year only
});

test('a missed day: the skull and the line on the row, the count starts over, and only beating the old run ends it', async ({ page }) => {
  await open(page, '2027-01-05T14:00:00', days([9000, 9000, 300, 8500, 100]));
  await expect(page.locator('#lb-sk8 h3')).toHaveText('Ended at 2 days');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toContainText('New streak: 1');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toContainText('Reach 3 to lose the skull');
  await expect(page.locator('#lb-sk8 .sk8-ring .sk8-skull')).toBeVisible();
  const mine = page.locator('.sk8-r.is-me');
  await expect(mine).toHaveClass(/is-dead/);
  await expect(mine.locator('.sk8-skull')).toBeVisible();
  expect(await mine.locator('.sk8-nm').evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('line-through');
  const alive = page.locator('.sk8-r', { hasText: 'killua' });
  await expect(alive.locator('.sk8-skull')).toHaveCount(0);
  await expect(alive).toContainText('1,204,310');
});

test('the server remembers more than a new phone does', async ({ page }) => {
  await open(page, '2027-02-11T14:00:00', { '2027-02-11': 8100 }, 'streak-8k', { me: { rank: 7, days: 42, steps: 400000, current: 42, alive: true } });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('42 days in a row');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toContainText('#7 in 2027');
  await expect(page.locator('#lb-sk8 .sk8-ln')).toContainText('Done today');
});

test('a row opens that hunter\'s card, and the streak card leaves with its tab', async ({ page }) => {
  await open(page, '2027-01-04T14:00:00', days([9000, 9000, 9000, 9000]));
  await page.locator('[data-lb-tab="friends"]').click();
  await expect(page.locator('#lb-sk8')).toBeHidden();
  await page.locator('[data-lb-tab="streak-8k"]').click();
  await page.locator('.sk8-r', { hasText: 'killua' }).click();
  await expect(page.locator('#pc-sheet')).toBeVisible();
});

test('one Hall of Fame: the 100K Club first with its counts, then the weeks under it, each hunter once', async ({ page }) => {
  const wk = { week_start: '2026-12-06', week_end: '2026-12-12' };
  const me = 'DevUser';
  await open(page, '2026-12-28T14:00:00', {}, 'hof', {
    club: [{ rank: 1, alias: 'killua', best_value: 306000, repeat_count: 2, unlock_week_start: '2026-11-15', unlock_week_end: '2026-11-21' }, { rank: 2, alias: 'ricin', best_value: 162000, repeat_count: 6, unlock_week_start: '2026-12-06', unlock_week_end: '2026-12-12' }],
    hall: [{ rank: 1, alias: 'killua', steps: 306000, ...wk }, { rank: 2, alias: 'ricin', steps: 162000, ...wk }, { rank: 3, alias: 'rendiesel', steps: 97200, ...wk }, { rank: 4, alias: me, steps: 82900, ...wk }],
    best: { rank: 4, steps: 82900, ...wk },
  });
  await expect(page.locator('[data-lb-tab="club-100k"]')).toHaveCount(0);
  await expect(page.locator('.lb-hof-line')).toHaveText(['100K Club', 'On the way']);
  await expect(page.locator('.lb-rank-row--club-100k')).toHaveCount(2);
  await expect(page.locator('.lb-rank-row--club-100k').nth(1)).toContainText('×6');
  await expect(page.locator('.lb-rank-row--hof').first()).toContainText('rendiesel');
  await expect(page.locator('.lb-rank-row--hof').first().locator('.lb-rank-pos')).toHaveText('3');
  await expect(page.locator('.lb-rank-row', { hasText: 'killua' })).toHaveCount(1);
  await expect(page.locator('#lb-rank-mebest')).toContainText('82.9K steps · 17.1K to the 100K Club');
});

for (const [w, h] of [[430, 932], [375, 667]]) {
  test(`only the rows scroll, and they stop at their ends (${w} wide)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, '2027-01-04T14:00:00', days([9000, 9000, 9000, 9000]));
    await expect(page.locator('.sk8-r:not(.sk8-h)')).toHaveCount(43);
    const m = await page.evaluate(() => {
      const L = document.getElementById('lb-rank-list')!, B = document.querySelector('#lb-rank-sheet .lb-rank-body')!, T = document.getElementById('lb-rank-tabs')!;
      const y = T.getBoundingClientRect().top; L.scrollTop = 9999; B.scrollTop = 50;
      const last = L.querySelector('.sk8-r:last-child')!.getBoundingClientRect(), box = L.getBoundingClientRect();
      return { moved: L.scrollTop > 100, still: T.getBoundingClientRect().top === y, body: B.scrollTop, seen: last.bottom <= box.bottom && box.bottom <= innerHeight, over: getComputedStyle(L).overscrollBehaviorY, wide: L.scrollWidth <= L.clientWidth };
    });
    expect(m).toEqual({ moved: true, still: true, body: 0, seen: true, over: 'none', wide: true });
    const mu = await page.evaluate(() => { const d = document.createElement('div'); d.className = 'mu-scr'; document.body.appendChild(d); const v = getComputedStyle(d).overscrollBehaviorY; d.remove(); return v; });
    expect(mu).toBe('none');   // Team Battles
  });
}

// W1634 — owner 2026-12-27: "The reward for 60-day streak if 8,000 steps will be a mega rare item ... boots"
const BOOTS = 'boots_of_the_sixty_day_march';
const count = (page: Page) => page.evaluate((id) => (((window as any).Drops.state.cards[id] || {}).count || 0), BOOTS);

test('the boots over the board: how far the run going now is, and a tap turns them', async ({ page }) => {
  await open(page, '2027-01-04T14:00:00', days([8000, 9000, 12000, 5120]));
  const strip = page.locator('.sk8-prize');
  await expect(strip).toHaveCount(1);
  await expect(strip).toContainText('Boots of the Sixty-Day March');
  await expect(strip).toContainText('3 / 60 days');
  await expect(strip).toContainText('57 to go');
  expect(await count(page)).toBe(0);
  await strip.click();
  const modal = page.locator('#mystery-card-modal');
  await expect(modal).toBeVisible();
  await expect(modal.locator('#mystery-card-3d img')).toHaveAttribute('src', 'assets/relics3d/' + BOOTS + '.webp');
  await expect(modal.locator('#mystery-card-source')).toHaveText('Walk 8,000 steps a day, 60 days in a row');
  // above the Steps sheet, not behind it
  expect(await modal.evaluate((m) => { const b = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(b.left + b.width / 2, b.top + 30)); })).toBe(true);
});

test('a broken run starts again at 0; 59 days on the server give nothing', async ({ page }) => {
  await open(page, '2027-03-05T14:00:00', days(Array.from({ length: 63 }, (_, i) => (i < 59 ? 9000 : 100))), 'streak-8k', { me: { rank: 1, days: 59, steps: 531000, current: 0, alive: false } });
  await expect(page.locator('.sk8-prize')).toContainText('0 / 60 days');
  await expect(page.locator('#lb-sk8 h3')).toHaveText('Ended at 59 days');
  expect(await count(page)).toBe(0);
});

test('60 on the phone alone gives nothing; 60 on the server gives the boots once, fully upgraded, and they stay', async ({ page }) => {
  const sixty = days(Array.from({ length: 60 }, () => 9000));
  await open(page, '2027-03-01T20:00:00', sixty, 'streak-8k', { me: { rank: 9, days: 12, steps: 108000, current: 12, alive: true } });   // joined late: the server counts 12
  await expect(page.locator('.sk8-prize')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await count(page)).toBe(0);
  await page.evaluate(() => { (window as any).Auth.fetchStreak8k = async () => ({ ok: true, rows: [], me: { rank: 1, days: 60, steps: 540000, current: 60, alive: true } }); });
  for (let i = 0; i < 2; i++) {
    await page.locator('[data-lb-tab="hof"]').click();
    await page.locator('[data-lb-tab="streak-8k"]').click();
    await expect(page.locator('.sk8-prize')).toContainText('Earned');
  }
  await expect(page.locator('.sk8-prize')).toContainText('60 / 60 days');
  expect(await count(page)).toBe(1);
  // 78 PWR at the full level every mythic has; more than the Greaves in every stat
  const r = await page.evaluate((id) => { const w = window as any, C = w.Drops.CARDS, m = (c: any) => { const g: any = {}; for (const k of ['str', 'vit', 'int', 'focus', 'will']) g[k] = c.bonuses[k] + Math.round(c.bonuses[k] * 0.3); return [g.str, g.vit + g.int, g.focus + g.will]; };
    return { boots: m(C[id]), greaves: m(C.greaves_of_the_umbral_throne), set: [C[id].set_id, C.greaves_of_the_umbral_throne.set_id] }; }, BOOTS);
  expect(r).toEqual({ boots: [12, 18, 26], greaves: [10, 17, 19], set: ['sovereign_regalia', 'sovereign_regalia'] });
});
