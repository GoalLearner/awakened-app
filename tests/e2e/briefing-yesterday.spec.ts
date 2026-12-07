/**
 * Awakened — Today's Briefing shows yesterday's numbers (W1355).
 *
 * Owner 2026-11-28, on the morning screen: "Instead of the worldgate information...in this space here. I want to have the
 * stats of yesterday's numbers: 1. Steps 2. Flight climbed 3. Calories burned 4. Hours of Sleep - if there is data on this
 * ... In a nice organized manner", and "Also remove yesterday: a perfect day. ALl 42 kept. Let's remove this line and the
 * rank S to give more space for yesterday's stats".
 * YD_SHOTS=<dir> saves phone-size screenshots for the owner.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.YD_SHOTS || '';
test.use({ timezoneId: 'America/Los_Angeles' });

async function boot(page: Page, size = { width: 390, height: 844 }) {
  await page.setViewportSize(size);
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('k')) { const s = document.createElement('style'); s.id = 'k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__yd')) return; sessionStorage.setItem('__yd', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_habits', JSON.stringify([{ id: 'r', name: 'Read', emoji: '•', difficulty: 'easy', type: 'build' }]));
      const pad = (n: number) => String(n).padStart(2, '0'), sd: Record<string, number> = {};
      for (let i = 1; i <= 14; i++) { const d = new Date(); d.setDate(d.getDate() - i); sd[d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())] = 4379; }
      localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: sd }));
      const pt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
      const roster: [string, string, string, number][] = [['u-ren', 'RenDIESEL', 'S+', 32], ['u-gal', 'Galilea', 'A I', 28], ['u-nic', 'Nicole', 'C III', 12], ['u-ric', 'Ricin', 'C II', 9], ['u-jul', 'Julius', 'D II', 2]];
      localStorage.setItem('hb_friends_cache_v1', JSON.stringify({ ts: Date.now(), friends: roster.map((r) => ({ user_id: r[0], alias: r[1], rankLabel: r[2] })) }));
      const pacts: Record<string, unknown> = {}; roster.forEach((r) => { pacts[r[0]] = { streak: r[3], best: r[3], total: 5, daysBonded: r[3], lastDay: pt, firstWonAt: 1, lastWonAt: 1 }; });
      localStorage.setItem('hb_coop_pacts', JSON.stringify(pacts));
      localStorage.setItem('hb_worldgate_v1', JSON.stringify({ at: Date.now(), week: pt, hp: 100, pool: 100, status: 'slain', my: 1, floor: 1, souls: 1, hunters: 1, top: [], wall: [], recent: [] }));
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__tb && !!(window as any).Health && !!document.getElementById('tab-habits'));
}
type Day = { steps?: number | null; flights?: number | null; kcal?: number | null; sleep?: number | null; status?: string; nights?: Record<string, { totalAsleepHours: number }> };
// Apple Health stands in: the windows it is asked for are kept, so the test can pin "yesterday, midnight to midnight"
const health = (page: Page, h: Day) => page.evaluate((h) => {
  const H = (window as any).Health, asked: Record<string, string[][]> = ((window as any).__asked = { steps: [], flights: [], kcal: [], sleep: [] });
  H.isAvailable = () => true; H.permissionStatus = () => h.status || 'granted';
  H.getStepsBetween = async (a: string, b: string) => { asked.steps.push([a, b]); return h.steps ?? null; };
  H.getFlightsClimbedBetween = async (a: string, b: string) => { asked.flights.push([a, b]); return h.flights ?? null; };
  H.getActiveEnergyBetween = async (a: string, b: string) => { asked.kcal.push([a, b]); return h.kcal ?? null; };
  H.getSleepBetween = async (a: string, b: string) => {
    asked.sleep.push([a, b]);
    const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (h.nights) return { byDate: h.nights };
    return { byDate: h.sleep == null ? {} : { [k]: { totalAsleepHours: h.sleep } } };
  };
}, h);
async function show(page: Page, recap = false) {
  await page.evaluate((recap) => {
    localStorage.removeItem('hb_daily_insight_last_shown');
    if (!recap) { localStorage.setItem('hb_week_recap_seen', ((window as any).__tb.recap({ force: true }) || {}).ws || ''); (window as any).__tb.show({}); }
    else (window as any).__previewTodaysBriefing();   // the owner's preview always carries the Monday recap
  }, recap);
  await page.waitForTimeout(1500);
}
const yd = (page: Page) => page.locator('#tb-root [data-tb-yd]');
const cells = (page: Page) => page.locator('#tb-root .tb-ydc').evaluateAll((els) => els.map((e) => [(e.querySelector('.tb-ydl') as HTMLElement).innerText.replace(/\s+/g, ' ').trim().toLowerCase(), (e.querySelector('b') as HTMLElement).textContent!.trim()]));
const scroll = (page: Page) => page.evaluate(() => { const s = document.querySelector('#tb-root .tb-sheet') as HTMLElement; return s.scrollHeight - s.clientHeight; });
const over = (page: Page) => page.locator('#tb-root .tb-ydc').evaluateAll((els) => Math.max(...els.map((e) => e.scrollWidth - e.clientWidth)));
const FULL: Day = { steps: 12480, flights: 18, kcal: 1046, sleep: 7.7 };

test('W1355 — yesterday in four numbers, where the Worldgate line was; the rank row and the sentence are gone', async ({ page }) => {
  await boot(page); await health(page, FULL); await show(page);
  await expect(yd(page)).toBeVisible();
  expect(await cells(page)).toEqual([['steps', '12,480'], ['flights climbed', '18'], ['active calories', '1,046'], ['sleep', '7h42m']]);
  await expect(yd(page).locator('.tb-ydh')).toHaveText(/^Yesterday’s stats(Sun|Mon|Tue|Wed|Thu|Fri|Sat) · [A-Z][a-z]{2} \d{1,2}$/);
  await expect(page.locator('#tb-root .tb-climb, #tb-root .tb-yest, #tb-root .tb-world')).toHaveCount(0);
  await expect(page.locator('#tb-root')).not.toContainText(/Worldgate|perfect day/i);
  // the whole of yesterday, midnight to midnight on the phone's clock; sleep runs to now
  const asked = await page.evaluate(() => {
    const m = new Date(); m.setHours(0, 0, 0, 0); const y = new Date(m); y.setDate(y.getDate() - 1);
    const all = (window as any).__asked as Record<string, string[][]>, a = y.toISOString(), b = m.toISOString(), noon = new Date(y.getTime() - 12 * 3600000).toISOString();   // W1484 — from noon the day before yesterday, so the night that ended yesterday morning is in it
    return { days: ['steps', 'flights', 'kcal'].map((k) => all[k].some((x) => x[0] === a && x[1] === b)), night: all.sleep.some((x) => x[0] === noon && Date.now() - Date.parse(x[1]) < 60000) };
  });   // other readers (the hunts) ask too, so any one of the calls is enough
  expect(asked).toEqual({ days: [true, true, true], night: true });
  expect(await scroll(page)).toBeLessThanOrEqual(0);
  expect(await over(page)).toBeLessThanOrEqual(0);
  // it sits between the tiles and the seal
  const box = async (q: string) => (await page.locator('#tb-root ' + q).boundingBox())!;
  const t = await box('.tb4-tiles'), y = await box('[data-tb-yd]'), s = await box('.tb-seal');
  expect(y.y).toBeGreaterThanOrEqual(t.y + t.height);
  expect(y.y + y.height).toBeLessThanOrEqual(s.y);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/yd-1-four.png' });
});
test('W1355 — no sleep data: three numbers, no empty cell', async ({ page }) => {
  await boot(page); await health(page, { steps: 8123, flights: 0, kcal: 402, sleep: null }); await show(page);
  expect(await cells(page)).toEqual([['steps', '8,123'], ['flights', '0'], ['calories', '402']]);   // a day with steps and no stairs is a real 0
  expect(await over(page)).toBeLessThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/yd-2-three.png' });
});
test('W1355 — no Apple Health, or nothing recorded: no panel, and the briefing still opens', async ({ page }) => {
  await boot(page); await health(page, { ...FULL, status: 'unknown' }); await show(page);
  await expect(yd(page)).toBeHidden();
  await expect(page.locator('#tb-root .tb4-tile')).toHaveCount(4);
  await health(page, { steps: 0, flights: 0, kcal: 0, sleep: null }); await show(page);
  await expect(yd(page)).toBeHidden();
  await page.evaluate(() => { (window as any).Health.getStepsBetween = async () => { throw new Error('x'); }; (window as any).Health.getSleepBetween = async () => { throw new Error('x'); }; });
  await show(page);
  await expect(yd(page)).toBeHidden();
  await expect(page.locator('#tb-root .tb-seal')).toBeVisible();
});
test('W1355 — a late watch sync: reopening shows the last numbers at once, then the new ones', async ({ page }) => {
  await boot(page); await health(page, { steps: 5000, flights: 4, kcal: 300, sleep: 6 }); await show(page);
  await health(page, FULL);
  await show(page);
  expect((await cells(page))[0]).toEqual(['steps', '12,480']);
});
test('W1355 — fit: Monday\'s recap at 844, and small phones, keep the seal in view with nothing cut', async ({ page }) => {
  await boot(page); await health(page, { steps: 28480, flights: 118, kcal: 2146, sleep: 10.7 }); await show(page, true);
  await expect(page.locator('#tb-root .tb-wk')).toHaveCount(1);
  expect(await scroll(page)).toBeLessThanOrEqual(0);
  expect(await over(page)).toBeLessThanOrEqual(0);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/yd-3-monday.png' });
  for (const size of [{ width: 375, height: 667 }, { width: 320, height: 568 }, { width: 393, height: 852 }, { width: 430, height: 932 }]) {
    await page.setViewportSize(size); await show(page);
    expect(await over(page)).toBeLessThanOrEqual(0);
    const b = (await page.locator('#tb-root .tb-seal').boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(size.height);
    if (size.height >= 844) expect(await scroll(page)).toBeLessThanOrEqual(0);
    if (SHOTS && size.width === 375) await page.screenshot({ path: SHOTS + '/yd-4-se.png' });
  }
});

// W1484 — owner 2026-12-07 ("why is my sleep stats not appearing from the night before?"): opened just after midnight, the
// night that ends this morning is still empty, so the night that ended yesterday morning shows instead
test('W1484 — just after midnight: no sleep yet tonight, so the night that ended yesterday morning shows', async ({ page }) => {
  await boot(page);
  const keys = await page.evaluate(() => {
    const k = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const m = new Date(); m.setHours(0, 0, 0, 0); const y = new Date(m); y.setDate(y.getDate() - 1);
    return { today: k(m), yday: k(y) };
  });
  await health(page, { steps: 5381, flights: 9, kcal: 172, nights: { [keys.yday]: { totalAsleepHours: 6.5 } } }); await show(page);
  expect(await cells(page)).toEqual([['steps', '5,381'], ['flights climbed', '9'], ['active calories', '172'], ['sleep', '6h30m']]);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/yd-5-after-midnight.png' });
  // a real night last night wins; a short nap-length start of tonight does not
  await health(page, { ...FULL, nights: { [keys.yday]: { totalAsleepHours: 6.5 }, [keys.today]: { totalAsleepHours: 7.7 } } }); await show(page);
  expect((await cells(page))[3]).toEqual(['sleep', '7h42m']);
  await health(page, { ...FULL, nights: { [keys.yday]: { totalAsleepHours: 6.5 }, [keys.today]: { totalAsleepHours: 1.5 } } }); await show(page);
  expect((await cells(page))[3]).toEqual(['sleep', '6h30m']);
  await health(page, { ...FULL, nights: { [keys.today]: { totalAsleepHours: 2 } } }); await show(page);
  expect((await cells(page))[3]).toEqual(['sleep', '2h00m']);
});
