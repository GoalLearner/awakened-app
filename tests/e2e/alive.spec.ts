/**
 * W1691 (owner 2026-12-29: "they all look good honestly and I want them built and to be consistent throughout the app")
 * the hunter's scene, the live Arena doors, the goal's own screen, the walk playing back, swipe against scroll,
 * drafts, retry, Sell on the item's page.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
const key = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const LB = (steps: number) => JSON.stringify({ steps_daily: { [key(0)]: steps }, steps_sync_available: true });
const GOAL = JSON.stringify([{ d: key(5), g: 4000 }]);

async function boot(page: Page, ls: Record<string, string> = {}, tab = 'profile') {
  await page.addInitScript((ls) => {
    const css = '#awakened-splash,#aw-notice,#daily-insight-sheet,#daily-insight-overlay,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    new MutationObserver(() => document.getElementById('awakened-splash')?.remove()).observe(document, { childList: true, subtree: true });
    if (sessionStorage.getItem('__al')) return; sessionStorage.setItem('__al', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter', 'hb_ascent_opening_seen_v1', 'hb_board_consent_v1', 'hb_tour_items_v1', 'hb_tour_quests_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_points', '1000');
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, ls);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).Auth);
  await page.waitForTimeout(600);
  await page.locator('#tab-' + tab).dispatchEvent('click');
}
// n days of 8,000 steps saved up to yesterday, and `today` steps so far, at that hour of the day
async function run8k(page: Page, n: number, today: number, hour: number) {
  await page.clock.install({ time: new Date(2027, 0, 1 + n, hour, 0, 0) });
  const d: Record<string, number> = {}, w: Record<string, number> = {}, k0 = new Date(Date.UTC(2027, 0, 1 + n, 12)).toISOString().slice(0, 10);
  for (let i = 0; i < 12; i++) { const k = new Date(Date.UTC(2027, 0, n - i, 12)).toISOString().slice(0, 10); if (i !== 1) w[k] = 1; if (i < n) d[k] = 9000; }
  if (today >= 8000) d[k0] = today;
  await boot(page, { hb_first_steps_v1: JSON.stringify({ claimed: {}, dismissed: true }), hb_win_days: JSON.stringify(w), hb_leaderboard: JSON.stringify({ steps_daily: { [k0]: today }, steps_sync_available: true }) });
  await page.evaluate((d) => { localStorage.setItem('hb_streak_8k_saved', JSON.stringify({ u: ((window as any).Auth.getCurrentUser() || {}).sub || '', first: '2027-01-01', d, h: {} })); document.getElementById('tab-items')!.click(); document.getElementById('tab-profile')!.click(); }, d);
}
const frame = (page: Page) => page.locator('#status-content .sc-portrait-frame');

test.describe('the hunter\'s scene', () => {
  // W1702 (owner 2026-12-31: "only if the user is participating with 2+ days of 8K days then put it on the status page, but other
  // than that keep that side clear")
  test('beside the hunter there is nothing: not the next boss, not the days away', async ({ page }) => {
    await boot(page, { hb_leaderboard: LB(1700), hb_scene_day: JSON.stringify({ d: key(3), p: '' }) });
    await expect(frame(page)).toHaveAttribute('data-mood', /away|near|walk|last/);
    await expect(page.locator('#sc-go')).toBeHidden();
  });
  for (const [n, today, says] of [[1, 3000, ''], [2, 3000, '5,000 to go'], [2, 8200, 'Today is saved']] as const) test('the 8K Challenge at ' + n + ' days before today, ' + today + ' steps today: ' + (says || 'clear'), async ({ page }) => {
    await run8k(page, n, today, 14);
    const go = page.locator('#sc-go');
    if (!says) { await expect(go).toBeHidden(); return; }
    await expect(go.locator('b')).toHaveText(String(today >= 8000 ? n + 1 : n));   // W1703 — the days in gold, their flame, a bar for today
    await expect(go.locator('.sg-bar i')).toHaveAttribute('style', 'width:' + (today >= 8000 ? 100 : 38) + '%');
    await expect(go).toContainText('8K Challenge'); await expect(go).toContainText(says);
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/status-' + n + '-' + today + '.png' });
    await go.click();
    await expect(page.locator('[data-lb-tab="streak-8k"]')).toBeVisible();
  });

  // W1693 (owner 2026-12-29: "8K streak would be better but timer wouldnt start showing until they've at least are at 3-day+ streak")
  for (const [n, red] of [[0, false], [2, false], [3, true]] as const) test('the countdown: an 8K Streak of ' + n + ' days ' + (red ? 'shows it' : 'does not'), async ({ page }) => {
    await page.clock.install({ time: new Date(2027, 0, 1 + n, 19, 0, 0) });   // 7 PM, that many days saved, today not yet
    const d: Record<string, number> = {}, w: Record<string, number> = {};
    for (let i = 0; i < 12; i++) { const k = new Date(Date.UTC(2027, 0, n - i, 12)).toISOString().slice(0, 10); if (i !== 1) w[k] = 1; if (i < n) d[k] = 9000; }
    await boot(page, { hb_win_days: JSON.stringify(w) });
    await page.evaluate((d) => { localStorage.setItem('hb_streak_8k_saved', JSON.stringify({ u: ((window as any).Auth.getCurrentUser() || {}).sub || '', first: '2027-01-01', d, h: {} })); document.getElementById('tab-items')!.click(); document.getElementById('tab-profile')!.click(); }, d);
    if (red) { await expect(frame(page)).toHaveAttribute('data-mood', 'last'); await expect(page.locator('#sc-go')).toContainText('save your 8K Streak'); }
    else { await expect(frame(page)).not.toHaveAttribute('data-mood', 'last'); await expect(page.locator('#sc-go [data-sc-clock]')).toHaveCount(0); }
  });

  // W1693 (owner 2026-12-29: "Avatars just look huge?")
  test('the hunter stays the same size and in their own colours in the last hours', async ({ page }) => {
    await boot(page);
    const at = (m: string) => page.evaluate(async (m) => {
      const f = document.querySelector<HTMLElement>('.sc-portrait-frame')!, g = f.querySelector<HTMLElement>('.sc-hunter-fig')!; f.dataset.mood = m;
      await new Promise((r) => setTimeout(r, 1000)); const s = getComputedStyle(g);
      return { h: Math.round(g.getBoundingClientRect().height), tint: /sepia|grayscale/.test(s.filter), clip: getComputedStyle(f.querySelector('.sc-portrait-row')!).clipPath };
    }, m);
    const rest = await at('rest'), last = await at('last');
    expect(last).toEqual({ h: rest.h, tint: false, clip: 'none' });
  });
  for (const w of [320, 375]) test('nothing is wider than the screen at ' + w, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 667 });
    await run8k(page, 12, 1700, 14);
    await expect(page.locator('#sc-go')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
    const b = (await page.locator('#sc-go').boundingBox())!, f = (await frame(page).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(f.x - 1); expect(b.x + b.width).toBeLessThanOrEqual(f.x + f.width + 1);
  });
});

test('the Arena doors show the foe that waits and the Gatewarden', async ({ page }) => {
  await boot(page, { hb_leaderboard: LB(500) });
  const art = page.locator('#status-content .sc-am-sc img');
  await expect(art.first()).toBeAttached();
  expect(await page.evaluate(async () => {
    const im = [...document.querySelectorAll<HTMLImageElement>('#status-content .sc-am-sc img')];
    await Promise.all(im.map((i) => i.decode().catch(() => null)));
    return im.length > 0 && im.every((i) => i.naturalWidth > 0);
  })).toBe(true);
});

test.describe('goal reached', () => {
  test('the screen shows the goal and the week; Close pays nothing and the flag stays ready', async ({ page }) => {
    await boot(page, { hb_leaderboard: LB(4200), hb_step_goal: GOAL }, 'habits');
    const g = page.locator('#hunt-board .b5[data-b="daily_goal"]');
    await expect(g).toHaveClass(/s-ready/);
    const p0 = await page.evaluate(() => localStorage.getItem('hb_points'));
    await g.dispatchEvent('click');
    const s = page.locator('#goal-won');
    await expect(s.locator('.gw-n')).toHaveText('4,000', { timeout: 4000 });
    await expect(s.locator('.gw-wk span')).toHaveCount(7);
    await expect(s.locator('.gw-wk .t')).toHaveCount(1);
    const c = (await s.locator('.gw-go').boundingBox())!;
    expect(c.y + c.height).toBeLessThanOrEqual(844);
    await s.locator('[data-gw-x]').click();
    await expect(s).toHaveCount(0);
    await expect(g).toHaveClass(/s-ready/);
    expect(await page.evaluate(() => localStorage.getItem('hb_points'))).toBe(p0);
  });
});

test.describe('the walk plays back', () => {
  test('coming to Hunts after a walk the count climbs from the last look', async ({ page }) => {
    await boot(page, { hb_leaderboard: LB(4240) });
    await page.evaluate((d) => localStorage.setItem('hb_road_seen', JSON.stringify({ d, v: 1200 })), key(0));
    const seen = await page.evaluate(async () => {
      (document.querySelector('#tab-habits') as HTMLElement).click();
      const o: number[] = [], t = performance.now();
      while (performance.now() - t < 2600) { const b = document.querySelector('#hunt-board .r5[data-hl-road="steps"] .r5-v b'); if (b) o.push(Number(b.textContent!.replace(/\D/g, ''))); await new Promise((r) => requestAnimationFrame(r)); }
      return { low: Math.min(...o), end: o[o.length - 1], mid: o.some((x) => x > 1300 && x < 4200) };
    });
    expect(seen.low).toBeLessThan(2500); expect(seen.mid).toBe(true); expect(seen.end).toBe(4240);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_road_seen')!).v)).toBe(4240);
  });
  test('reduced motion: no replay, the count is just there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, { hb_leaderboard: LB(4240) });
    await page.evaluate((d) => localStorage.setItem('hb_road_seen', JSON.stringify({ d, v: 1200 })), key(0));
    await page.locator('#tab-habits').dispatchEvent('click');
    await expect(page.locator('#hunt-board .r5[data-hl-road="steps"] .r5-v b')).toHaveText('4,240', { timeout: 500 });
  });
});

test.describe('swipe down against scroll', () => {
  // a finger on the board sheet: `top` = where its scroller stands before the finger lands
  const drag = (page: Page, top: number, dy: number) => page.evaluate(async ([top, dy]) => {
    const sh = document.querySelector<HTMLElement>('#lb-rank-sheet')!;
    const sc = document.querySelector<HTMLElement>('#lb-rank-list')!;
    let box: HTMLElement | null = sc; while (box && box !== sh && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (box) box.scrollTop = top;
    const at = sc.children[0] as HTMLElement || sc, r = sh.getBoundingClientRect(), y0 = r.top + 200;
    const ev = (type: string, y: number) => { const e: any = new Event(type, { bubbles: true, cancelable: true }); const t = [{ clientX: 190, clientY: y0 + y, identifier: 1, target: at }]; e.touches = type === 'touchend' ? [] : t; e.changedTouches = t; at.dispatchEvent(e); };
    ev('touchstart', 0);
    for (let i = 1; i <= 10; i++) { await new Promise((r) => setTimeout(r, 16)); ev('touchmove', dy * i / 10); }
    ev('touchend', dy);
    await new Promise((r) => setTimeout(r, 700));
    return { scrolled: box ? box.scrollTop : -1, open: !sh.classList.contains('hidden') };
  }, [top, dy]);
  const open = async (page: Page) => {
    await page.evaluate(() => {
      const w = window as any;
      w.Auth.isSignedIn = () => true;
      w.openLeaderboardRanking('step_total');
    });
    await page.waitForTimeout(900);
    await page.evaluate(() => { document.getElementById('lb-rank-list')!.innerHTML = Array.from({ length: 60 }, (_, i) => '<div style="height:60px">row ' + i + '</div>').join(''); });
  };
  test('in the middle of the list it only scrolls; at the top it closes; up never closes', async ({ page }) => {
    await boot(page);
    await open(page);
    expect((await drag(page, 600, 260)).open).toBe(true);
    expect((await drag(page, 0, -260)).open).toBe(true);
    expect((await drag(page, 0, 30)).open).toBe(true);
    expect((await drag(page, 0, 300)).open).toBe(false);
  });
});

test.describe('drafts on the Community board', () => {
  const D = JSON.stringify({ topic: { t: 'Longer roads', b: 'I walk most days and', tag: 'improvement', at: Date.now() } });
  test('a kept draft waits on the board, opens as typed and can be deleted', async ({ page }) => {
    await boot(page, { hb_board_drafts: D }, 'social');
    const row = page.locator('#board-body .bd-row');
    await expect(row).toContainText('Finish your draft'); await expect(row).toContainText('Longer roads');
    await row.click();
    const w = page.locator('.board-sheet-wrap');
    await expect(w.locator('textarea')).toHaveValue('I walk most days and');
    await w.locator('.bd-del').click();
    expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('hb_board_drafts') || '{}')).length)).toBe(0);
  });
});

test('a card that cannot load says so and tries again on a tap', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const w = window as any; w.__n = 0; w.Auth.fetchPublicProfile = async () => { w.__n++; return { ok: false, code: 'NETWORK' }; }; w.__openProfileCard('nobody_x'); });
  const again = page.locator('#pc-body [data-nb-retry]');
  await expect(again).toHaveText('Try again');
  await expect(page.locator('#pc-body')).toContainText('No connection');
  const n = await page.evaluate(() => (window as any).__n);
  await again.click();
  await expect.poll(() => page.evaluate(() => (window as any).__n)).toBeGreaterThan(n);
});

test('an owned relic can be sold from its own page', async ({ page }) => {
  await boot(page, { hb_dev_pdx_open: '1', hb_souls: JSON.stringify({ balance: 100, totalEarned: 100, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }),
    hb_inventory: JSON.stringify({ cards: { sleepwalkers_cloak: { count: 2, discovered: true, first_acquired_date: '2026-08-06', upgrade_level: 0 } } }) }, 'items');
  await page.locator('.pokedex-card[data-card-id="sleepwalkers_cloak"]').first().click();
  const sell = page.locator('#carddetail-sell [data-market-action="sell"]');
  await expect(sell).toBeVisible();
  await expect(sell).toContainText('Sell');
  const b = (await sell.boundingBox())!; expect(b.height).toBeGreaterThanOrEqual(44); expect(b.x + b.width).toBeLessThanOrEqual(390);
});

test('the evening note is said in the game\'s voice', async ({ page }) => {
  await page.clock.install({ time: new Date(new Date().setHours(9, 0, 0, 0)) });
  await boot(page, { hb_leaderboard: LB(1420), hb_win_days: JSON.stringify({ [key(1)]: 1, [key(2)]: 1 }) });
  const n = await page.evaluate(() => (window as any).__v4.note());
  expect(n).toMatchObject({ title: 'The Steel Wolf is close', body: 'Take a short walk, then open Awakened before midnight.' });
  // read hours after it was written: it never quotes a count from this morning
  await page.evaluate(() => (window as any).__sk8.steps(300));
  expect(JSON.stringify(await page.evaluate(() => (window as any).__v4.note()))).not.toMatch(/[1-9][\d,]* steps (away|save)/);
});
