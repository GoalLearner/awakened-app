/**
 * Awakened -- the header counts all of today's XP; a tap lists where it came from.
 *
 * W1441 (owner 2026-12-03) put "+N on top" beside the day's 100. Owner 2026-12-05, on build 737: "Idk if I am a fan of +25 on
 * top... it looks unappealing", then "add it to the main count...but make it clickable so the user can see the explanation if
 * wondering why it goes over 100", and of the mockups "A and one gold bar": one number (gold past 100), one gold bar, and a tap
 * opens Today's XP, the daily hunts under their 100 and the extra below. A day too full for one line puts the streak on a
 * second line, never over the XP.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, w: number, raw: number, top: number, streak: number, log: unknown[] = []) {
  await page.setViewportSize({ width: w, height: 852 });
  await page.addInitScript(([raw, top, streak, log]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__p')) return; sessionStorage.setItem('__p', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    const d = new Date(), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('hb_win_ledger', JSON.stringify({ [ymd]: { raw, co: {}, top } }));
    localStorage.setItem('hb_win_xp_log', JSON.stringify((log as any[]).map((r: any, i: number) => ({ ts: Date.now() - (10 - i) * 60000, d: ymd, ...r }))));
    localStorage.setItem('hb_day_streak_seed', JSON.stringify({ last: ymd, count: streak }));
    localStorage.setItem('hb_origin_beginning', JSON.stringify({ text: 'x', dateISO: '2026-01-01', dateDisplay: 'Jan 1' }));   // the briefing's sun shows, as on a real phone
  }, [raw, top, streak, log] as [number, number, number, unknown[]]);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).__xpStrip === 'function');
  await page.evaluate(() => (window as any).__xpStrip());
  await expect(page.locator('header').first()).toHaveClass(/header--compact/);
}
// the XP side and the streak side never overlap: side by side with room between, or the streak on a line of its own
const layout = (page: Page) => page.evaluate(() => {
  const st = document.getElementById('xp-strip')!, l = st.querySelector('.today-strip-left')!.getBoundingClientRect(), r = st.querySelector('.today-strip-right')!.getBoundingClientRect();
  return { oneLine: Math.abs(l.top - r.top) < l.height, clear: l.right <= r.left || r.top >= l.bottom - 1 };
});

for (const w of [430, 393, 375]) test(`${w} wide: 28 of the 100 and 9 extra read 37 / 100, the streak and the sun on the same line`, async ({ page }) => {
  await boot(page, w, 28, 9, 68);
  const st = page.locator('#xp-strip');
  await expect(st.locator('[data-hx-xp]')).toHaveText('37');
  await expect(st.locator('[data-hx-xp]')).not.toHaveClass(/xp-strip-over/);
  await expect(st.locator('.today-strip-target')).toHaveText('100');
  await expect(st.locator('[data-hx-top]')).toHaveCount(0);   // no "+N on top"
  await expect(st.locator('.xp-strip-stk')).toHaveText('68 day streak');
  await expect(st.locator('[data-xp-brief]')).toBeVisible();
  expect(await st.locator('[data-hx-bar]').evaluate((b) => (b as HTMLElement).style.width)).toBe('37%');
  expect(await layout(page)).toEqual({ oneLine: true, clear: true });
});

test('past 100: the number is all of it, in gold, and the bar is full', async ({ page }) => {
  await boot(page, 393, 100, 65, 14);
  const st = page.locator('#xp-strip');
  await expect(st.locator('[data-hx-xp]')).toHaveText('165');
  await expect(st.locator('[data-hx-xp]')).toHaveClass(/xp-strip-over/);
  expect(await st.locator('[data-hx-bar]').evaluate((b) => (b as HTMLElement).style.width)).toBe('100%');
});

test('a day too full for one line on a small phone: the streak takes a second line, never over the XP', async ({ page }) => {
  await boot(page, 360, 100, 180, 123);
  await expect(page.locator('#xp-strip [data-hx-xp]')).toHaveText('280');
  expect((await layout(page)).clear).toBe(true);
});

test('a tap lists where the XP came from: the daily hunts under their 100, the extra below, and it adds up', async ({ page }) => {
  await boot(page, 393, 100, 65, 14, [
    { id: 'streak', xp: 25, x: 1, n: 14 },
    { id: 'the_sweat_imp', xp: 25, x: 0 }, { id: 'the_insomniac', xp: 25, x: 0 },
    { id: 'the_gray_pilgrim', xp: 40, x: 1 },
    { id: 'walk_on_steps', xp: 25, x: 0 }, { id: 'walk_on_sleep', xp: 25, x: 0 }, { id: 'walk_on', xp: 0, x: 0 },   // W1507: each road's own name; an old plain mark
  ]);
  await page.locator('#xp-strip .today-strip-left').click();
  const sh = page.locator('#xp-today-sheet');
  await expect(sh).toBeVisible();
  await expect(sh.locator('.xpt-tot')).toHaveText('165');
  await expect(sh.locator('.xpt-cap b')).toHaveText('100 / 100');   // W1613 — on the card now, with its bar
  const groups = await sh.locator('.xpt-grp').evaluateAll((gs) => gs.map((g) => ({
    h: (g.querySelector('.xpt-grp-h') as HTMLElement).innerText.replace(/\s+/g, ' '),
    rows: Array.from(g.querySelectorAll('.xpt-it')).map((r) => [(r.querySelector('.xpt-n b') as HTMLElement).innerText, (r.querySelector('.xpt-xp') as HTMLElement).innerText]),
  })));
  expect(groups).toEqual([
    { h: 'Daily hunts +100', rows: [['The Sweat Imp', '+25'], ['The Insomniac', '+25'], ['Walk on', '+25'], ['Well rested', '+25'], ['Past the goal', '+0']] },
    { h: 'Extra +65', rows: [['14-day streak', '+25'], ['The Gray Pilgrim', '+40']] },
  ]);
  await expect(sh.locator('.xpt-it').filter({ hasText: '+0' })).toContainText('the day was full');
  await expect(sh.locator('.xpt-it').filter({ hasText: 'The Gray Pilgrim' })).toContainText('Weekly boss');
  await expect(sh.locator('.xpt-note')).toHaveCount(0);   // the 100 is spent: nothing "left"
  await page.mouse.click(200, 60);   // outside the sheet
  await expect(sh).toHaveCount(0);
});

// W1536 — owner 2026-12-11: a second Threefold Court read "+0 · the day was full" at 22 / 100. A co-op boss pays once a day (its
// best kill), so that 0 says "already paid today"; and "put duplicates next to each other": a boss's later kills sit under its first.
test('a co-op boss killed twice: the second sits under the first and says it was already paid today, not that the day was full', async ({ page }) => {
  await boot(page, 393, 8, 0, 14, [
    { id: 'the_insomniac', xp: 3, x: 0 },
    { id: 'the_threefold_court', xp: 1, x: 0 },
    { id: 'the_twin_maw', xp: 2, x: 0 },
    { id: 'the_threefold_court', xp: 0, x: 0 },
    { id: 'the_steel_wolf', xp: 2, x: 0 },
    { id: 'the_sweat_imp', xp: 0, x: 0 },   // a solo boss at 0: only the day's limit does that
  ]);
  await page.locator('#xp-strip .today-strip-left').click();
  const sh = page.locator('#xp-today-sheet');
  await expect(sh).toBeVisible();
  const rows = await sh.locator('.xpt-grp').first().locator('.xpt-it').evaluateAll((rs) => rs.map((r) => [(r.querySelector('.xpt-n b') as HTMLElement).innerText, (r.querySelector('.xpt-xp') as HTMLElement).innerText, ((r.querySelector('.xpt-n small') as HTMLElement | null)?.innerText || '').replace(/^.*?(· |$)/, '')]));
  expect(rows).toEqual([
    ['The Insomniac', '+3', ''],
    ['The Threefold Court', '+1', ''],
    ['The Threefold Court', '+0', 'already paid today'],
    ['The Twin Maw', '+2', ''],
    ['The Steel Wolf', '+2', ''],
    ['The Sweat Imp', '+0', 'the day was full'],
  ]);
});

test('early in the day: what is left of the 100 is said, and XP from before the record reads "Earlier today"', async ({ page }) => {
  await boot(page, 393, 1, 25, 14, [{ id: 'the_sweat_imp', xp: 1, x: 0 }]);
  await expect(page.locator('#xp-strip [data-hx-xp]')).toHaveText('26');
  await page.locator('#xp-strip .today-strip-left').click();
  const sh = page.locator('#xp-today-sheet');
  await expect(sh.locator('.xpt-grp').nth(1)).toContainText('Earlier today');
  await expect(sh.locator('.xpt-note')).toHaveText('99 XP left from daily hunts today.');
});

test('the sun still opens the briefing, not the list', async ({ page }) => {
  await boot(page, 393, 28, 9, 68);
  await page.locator('#xp-strip [data-xp-brief]').click();
  await page.waitForTimeout(400);
  await expect(page.locator('#xp-today-sheet')).toHaveCount(0);
});

// W1481 — owner 2026-12-06 (a long day's list on build 757): "I can't slide this down and there's no exit button".
const longDay = Array.from({ length: 18 }, (_, i) => ({ id: i % 2 ? 'the_sweat_imp' : 'the_insomniac', xp: i < 4 ? 25 : 0, x: 0 }));

test('a long day: the close button stays on screen while the list scrolls, and closes it', async ({ page }) => {
  await boot(page, 393, 100, 30, 14, longDay);
  await page.locator('#xp-strip .today-strip-left').click();
  const sh = page.locator('#xp-today-sheet');
  await expect(sh.locator('.xpt-sheet')).toBeVisible();
  await page.waitForTimeout(300);
  await sh.locator('.xpt-sheet').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(150);
  const x = sh.locator('[data-xpt-close]');
  await expect(x).toBeInViewport();
  await x.click();
  await expect(sh).toHaveCount(0);
});

test('a long day: dragging the top of the sheet down closes it', async ({ page }) => {
  await boot(page, 393, 100, 30, 14, longDay);
  await page.locator('#xp-strip .today-strip-left').click();
  const sh = page.locator('#xp-today-sheet');
  await expect(sh.locator('.xpt-sheet')).toBeVisible();
  await page.waitForTimeout(300);
  const b = (await sh.locator('.xpt-title h3').boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 5);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + 20, b.y + 5 + i * 45);
  await page.mouse.up();
  await expect(sh).toHaveCount(0, { timeout: 3000 });
});
