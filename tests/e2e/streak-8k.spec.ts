/**
 * W1632 — the 8K Streak board, the one Hall of Fame, and lists that stop at their ends.
 *
 * Owner 2026-12-27: "How many consecutive days you can walk 8,000 steps in the high scores", "like the Ironman high scores on
 * osrs", "you can try again but the streak starts over so you have to climb again", "Thinking of just combining 100K club and
 * Hall of Fame", "Fix this so it doesn't allow to scroll too high or too low".
 * W1635 — his rules: a day is saved in the app that day or the next (W1713, W1715) or it is lost; an ended streak keeps its own row, crossed out; no zeroes.
 */
import { test, expect, Page } from '@playwright/test';

const key = (i: number) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
const days = (steps: number[]) => Object.fromEntries(steps.map((s, i) => [key(i), s]));

async function open(page: Page, at: string, daily: Record<string, number>, tab = 'streak-8k', extra: { me?: unknown; club?: unknown[]; hall?: unknown[]; best?: unknown; clubMe?: unknown; saved?: Record<string, number>; first?: string } = {}) {
  const saved = extra.saved || Object.fromEntries(Object.entries(daily).filter(([k, v]) => v >= 8000 && k >= '2027-01-01'));
  await page.clock.setFixedTime(new Date(at));
  await page.addInitScript(({ daily }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#fa-coachmark-overlay,#upd-banner,.habit-toast{display:none!important;pointer-events:none!important}';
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
    { const k = 'hb_streak_8k_saved', o = x.saved; localStorage.setItem(k, JSON.stringify({ u: (A.getCurrentUser() || {}).sub || '', first: x.first || '2027-01-01', d: o, h: {} })); }
    w.__sent = [];
    A.submitStreak8k = async (today: string, d: unknown, more: unknown) => { w.__sent.push([today, d, more]); return { ok: true, rows: [], me: x.me || null }; };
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
  }, { ...extra, saved });
  await page.locator(`[data-lb-tab="${tab}"]`).click();
}

test('before January 1: the countdown and the boots, nothing else, nothing sent', async ({ page }) => {
  await open(page, '2026-12-30T14:00:00', { '2026-12-30': 9000 });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('Starts in 2 days');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toHaveText('From January 1, walk 8,000 steps every day.');
  await expect(page.locator('.sk8-rule')).toHaveCount(1);   // the boots; the skull and its rule are behind the i (W1664)
  await expect(page.locator('#lb-sk8 .sk8-skull')).toHaveCount(0);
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
  expect(last.slice(0, 2)).toEqual(['2027-01-04', days([8000, 9000, 12000, 5120])]);   // from January 1 on
  expect(last[2]).toMatchObject({ saved: ['2027-01-01', '2027-01-02', '2027-01-03'], first: '2027-01-01' });
  expect(typeof last[2].tz).toBe('number');
});

test('a missed day: the count starts over, the old streak stays as its own crossed-out row beside the new one', async ({ page }) => {
  await open(page, '2027-01-13T14:00:00', days([9000, 9000, 9000, 9000, 9000, 9000, 9000, 9000, 9000, 300, 8500, 9000, 100]), 'streak-8k', { me: { rank: 5, days: 9, steps: 81000, current: 2, end: '2027-01-12', alive: false } });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('2 days in a row');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toHaveText('#5 · Best: 9 days');
  await page.evaluate(() => { const w = window as any, me = (w.Auth.getCurrentUser() || {}).alias || 'DevUser'; w.Auth.fetchStreak8k = async () => ({ ok: true, me: { rank: 3, days: 9, steps: 81000, current: 2, end: '2027-01-12', alive: false }, rows: [
    { rank: 1, alias: 'killua', days: 12, steps: 1204310, alive: true }, { rank: 2, alias: me, days: 9, steps: 81000, alive: false }, { rank: 3, alias: me, days: 2, steps: 17500, alive: true }, { rank: 4, alias: 'zed', days: 0, steps: 0, alive: true }] }); });
  await page.locator('[data-lb-tab="friends"]').click();
  await page.locator('[data-lb-tab="streak-8k"]').click();
  const mine = page.locator('.sk8-r.is-me');
  await expect(mine).toHaveCount(2);
  await expect(mine.nth(0)).toHaveClass(/is-dead/);
  await expect(mine.nth(0).locator('.sk8-skull')).toBeVisible();
  expect(await mine.nth(0).locator('.sk8-nm').evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('line-through');
  await expect(mine.nth(1)).not.toHaveClass(/is-dead/);
  await expect(page.locator('.sk8-r', { hasText: 'zed' })).toHaveCount(0);   // no zeroes
  await expect(page.locator('.sk8-r', { hasText: 'killua' })).toContainText('1,204,310');
});

test('the streak just ended: the skull, the best, and how to start again', async ({ page }) => {
  await open(page, '2027-01-12T14:00:00', days([9000, 9000, 9000, 9000, 9000, 9000, 9000, 9000, 9000, 300, 200, 100]), 'streak-8k', { me: { rank: null, days: 9, steps: 81000, current: 0, end: null, alive: false } });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('Start a new streak');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toHaveText('Best: 9 days');
  await expect(page.locator('#lb-sk8 .sk8-ring .sk8-skull')).toBeVisible();
});

test('the one-day cushion: yesterday\u2019s 8,000 seen today counts, on the phone too', async ({ page }) => {
  await open(page, '2027-01-14T14:00:00', { '2027-01-12': 9000, '2027-01-13': 15000, '2027-01-14': 100 }, 'streak-8k', { saved: { '2027-01-12': 9000 } });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('2 days in a row');
  expect((await page.evaluate(() => (window as any).__sent.slice(-1)[0]))[2].saved).toEqual(['2027-01-12', '2027-01-13']);
});

test('a day nobody opened the app for, and not on the day after either, does not count', async ({ page }) => {
  await open(page, '2027-01-14T14:00:00', { '2027-01-11': 9000, '2027-01-12': 15000, '2027-01-13': 300, '2027-01-14': 100 }, 'streak-8k', { saved: { '2027-01-11': 9000 } });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('0 days in a row');
  const last = await page.evaluate(() => (window as any).__sent.slice(-1)[0]);
  expect(last[2].saved).toEqual(['2027-01-11']);
  // reaching 8,000 in the app saves the day on the spot
  await page.evaluate(() => (window as any).__sk8.steps(8000));
  await page.locator('[data-lb-tab="friends"]').click();
  await page.locator('[data-lb-tab="streak-8k"]').click();
  await expect(page.locator('#lb-sk8 h3')).toHaveText('1 day in a row');
  await expect(page.locator('#lb-sk8 .sk8-ln')).toContainText('Today is saved');
  expect(await page.evaluate(() => (window as any).__sent.slice(-1)[0][2].saved)).toEqual(['2027-01-11', '2027-01-14']);
});

test('our server is down: the days saved on the phone keep counting, and go out when it answers', async ({ page }) => {
  const me = { rank: 4, days: 10, steps: 90000, current: 10, end: '2027-01-10', alive: true };
  await open(page, '2027-01-13T14:00:00', { '2027-01-11': 9000, '2027-01-12': 9000, '2027-01-13': 9000 }, 'streak-8k', { me });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('13 days in a row');
  await page.evaluate(() => { const A = (window as any).Auth; A.submitStreak8k = async () => ({ ok: false, code: 'NETWORK' }); A.fetchStreak8k = async () => ({ ok: false, code: 'NETWORK' }); });
  await page.locator('[data-lb-tab="friends"]').click();
  await page.locator('[data-lb-tab="streak-8k"]').click();
  await expect(page.locator('#lb-sk8 h3')).toHaveText('13 days in a row');
  await expect(page.locator('.sk8-r:not(.sk8-h)').first()).toBeVisible();   // the last board stays up
});

test('the small i opens the rules; the January 10 line leaves after it', async ({ page }) => {
  await open(page, '2027-01-09T14:00:00', days([9000]));
  await page.locator('.sk8-i').click();
  await expect(page.locator('#sk8-rules li')).toHaveCount(10);
  await expect(page.locator('#sk8-rules')).toContainText('Anyone can earn the boots. Members can wear them.');   // W1694
  await expect(page.locator('#sk8-rules')).toContainText('open Awakened that day or the next');
  await expect(page.locator('#sk8-rules .sk8-end .sk8-skull')).toBeVisible();
  await expect(page.locator('#sk8-rules .sk8-end')).toHaveText('Miss one day and the streak ends. No exceptions.');
  await page.locator('#sk8-rules .sk8-rx').click();
  await expect(page.locator('#sk8-rules')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2027-01-11T14:00:00'));
  await page.locator('.sk8-i').click();
  await expect(page.locator('#sk8-rules li')).toHaveCount(9);
  expect(await page.locator('#sk8-rules .sk8-rp').evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + 40)) && e.scrollWidth <= e.clientWidth; })).toBe(true);
  await page.mouse.click(4, 4);
  await expect(page.locator('#sk8-rules')).toHaveCount(0);
});

test('the 8 PM reminder: from 7 days up, tonight only while today is not saved, tomorrow once it is', async ({ page }) => {
  const seven = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [key(i + 12), 9000]));
  await open(page, '2027-01-20T14:00:00', seven);
  const ask = () => page.evaluate(() => { const w = window as any; w.__n = []; w.Capacitor = Object.assign(w.Capacitor || {}, { isNativePlatform: () => true }); w.Capacitor.Plugins = Object.assign(w.Capacitor.Plugins || {}, { LocalNotifications: { cancel: async () => {}, schedule: async () => {} } });
    return (w.__sk8.remind() || []).map((x: any) => [x.title, x.schedule.at.getDate(), x.schedule.at.getHours()]); });
  expect(await ask()).toEqual([['Day 8 is not saved yet', 20, 20]]);
  await page.evaluate(() => (window as any).__sk8.steps(8200));
  expect(await ask()).toEqual([['Your 8-day streak', 21, 20]]);
  await page.evaluate(() => localStorage.setItem('hb_notif_disabled', '1'));
  expect(await ask()).toEqual([]);
  await page.evaluate(() => { localStorage.removeItem('hb_notif_disabled'); const m = JSON.parse(localStorage.getItem('hb_streak_8k_saved')!); m.d = { '2027-01-20': 8200 }; localStorage.setItem('hb_streak_8k_saved', JSON.stringify(m)); });
  expect(await ask()).toEqual([]);   // a short streak is not nagged about
});

test('the server remembers more than a new phone does', async ({ page }) => {
  await open(page, '2027-02-11T14:00:00', { '2027-02-11': 8100 }, 'streak-8k', { me: { rank: 7, days: 42, steps: 400000, current: 42, end: '2027-02-11', alive: true } });
  await expect(page.locator('#lb-sk8 h3')).toHaveText('42 days in a row');
  await expect(page.locator('#lb-sk8 .sk8-t p')).toHaveText('#7 · Still alive');
  await expect(page.locator('#lb-sk8 .sk8-ln')).toContainText('Today is saved');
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
  await open(page, '2027-03-05T14:00:00', days(Array.from({ length: 63 }, (_, i) => (i < 59 ? 9000 : 100))), 'streak-8k', { me: { rank: null, days: 59, steps: 531000, current: 0, end: null, alive: false } });
  await expect(page.locator('.sk8-prize')).toContainText('0 / 60 days');
  await expect(page.locator('#lb-sk8 h3')).toHaveText('Start a new streak');
  expect(await count(page)).toBe(0);
});

test('60 on the phone alone gives nothing; 60 on the server gives the boots once, fully upgraded, and they stay', async ({ page }) => {
  const sixty = days(Array.from({ length: 60 }, () => 9000));
  await open(page, '2027-03-01T20:00:00', sixty, 'streak-8k', { me: { rank: 9, days: 12, steps: 108000, current: 12, end: '2027-03-01', alive: true } });   // joined late: the server counts 12
  await expect(page.locator('.sk8-prize')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await count(page)).toBe(0);
  await page.evaluate(() => { (window as any).Auth.fetchStreak8k = async () => ({ ok: true, rows: [], me: { rank: 1, days: 60, steps: 540000, current: 60, end: '2027-03-01', alive: true } }); });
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
  // W1637 — their reveal plays over the open Steps board, not behind it (a boss result goes first, so it is put away here)
  await page.addStyleTag({ content: '#boss-result-overlay{display:none!important}' });
  await expect(page.locator('#reveal-overlay')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => [0.3, 0.6, 0.9].every((y) => document.getElementById('reveal-overlay')!.contains(document.elementFromPoint(innerWidth / 2, innerHeight * y))))).toBe(true);
  // those days beat a weekly boss too: when its own drop is shown first, tap it away as a hunter does; the boots are next
  await expect(async () => {
    if (!/Sixty-Day March/i.test(await page.locator('#reveal-overlay').innerText())) await page.mouse.click(8, 8);
    await expect(page.locator('#reveal-overlay')).toContainText(/Sixty-Day March/i, { timeout: 1500 });
  }).toPass({ timeout: 40_000 });
  await expect(page.locator('#reveal-overlay')).toHaveClass(/reveal-overlay--mythic/);
});

// W1712 (owner 2027-01-01: "I thought it would count it for the first 10 days?", "Make sure that it doesn't happen again"): the last open
// of a day saw under 8,000, the walk went on, and the app was next opened later. The phone must send what Apple Health has for those days.
for (const [name, at, seen, real] of [
  ['ten minutes after midnight', '2027-01-02T00:10:00', { [key(0)]: 5129 }, { [key(0)]: 9172 }],
  ['two days away', '2027-01-07T09:00:00', { [key(3)]: 3000 }, { [key(3)]: 9100, [key(4)]: 8200, [key(5)]: 8800 }],
  ['Saturday night, opened on Sunday, when the weekly board starts over', '2027-01-03T08:00:00', { [key(1)]: 4000 }, { [key(1)]: 9900 }],
  ['the last forgiven weekend, opened on Monday the 11th', '2027-01-11T08:00:00', { [key(8)]: 4000 }, { [key(8)]: 9900, [key(9)]: 8400 }],
] as Array<[string, string, Record<string, number>, Record<string, number>]>) {
  test(`a walk finished after the last open is sent to the server: ${name}`, async ({ page }) => {
    await open(page, at, seen, 'streak-8k', { saved: {} });
    await page.evaluate(async (real) => {
      const w = window as any, H = w.Health;
      H.isAvailable = () => true; H.permissionStatus = () => 'granted'; H.getSleepBetween = async () => null;
      H.getStepsBetween = async (s: string) => { const d = new Date(s); return real[d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')] || 0; };
      localStorage.removeItem('hb_lb_step_backfill_date'); w.__sent = [];
      await w.__lbBackfillSteps(); await w.__sk8.sync();
    }, real);
    await expect.poll(() => page.evaluate((real) => { const l = (window as any).__sent.slice(-1)[0]; return l ? Object.fromEntries(Object.keys(real).map((k) => [k, l[1][k]])) : null; }, real)).toEqual(real);
  });
}
