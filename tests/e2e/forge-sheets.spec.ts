/**
 * W1613 -- Team Battles and Today's XP in the forge look (owner approved both mockups 2026-12-26: "Yes build those two").
 * Nothing the old screens said may be missing, nothing may slide sideways, and every line of Today's XP has a real picture.
 */
import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';

async function boot(page: Page, w: number, h: number, ls: Record<string, string> = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript((ls) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner,.arise-overlay{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_tour_quests_v1',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v));
  }, ls);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__muster && !!(window as any).__bossArt);
  await page.waitForTimeout(700);
}
async function gate(page: Page, week: string, extra: Record<string, unknown> = {}) {
  await page.evaluate(([week, extra]) => {
    localStorage.setItem('hb_worldgate_v1', JSON.stringify({ at: Date.now(), week, hp: 1364982, pool: 1135719, status: 'live', my: 12321, my_pct: 3.6, pct3: 94.4, wall_pct: 0.5, floor: 0, souls: 200, hunters: 20,
      guild: { steps: 300000, hunters: 4, pct: 36 }, my_rank: 11, bars: { steps: { pool: 1135719, hp: 1364982, my: 12321 }, flights: { pool: 520, hp: 520, my: 16 }, sleep: { pool: 19740, hp: 19740, my: 1398 } },
      top: [{ alias: 'Kestrel', rank_tier: 'B', pct: 14.2 }], wall: [{ alias: 'Kestrel' }], wall_count: 14, recent: [{ alias: 'Kestrel', rank_tier: 'S', steps: 12321, flights: 25, sleep: 2640 }], days_needed: 0, my_days: 9, waiting: 0, ...(extra as object) }));
    (window as any).Auth.coopRaidsLive = async () => ({ ok: true, goal_steps: 200000, goal_flights: 200, window_hours: 80, raids: [], finished: [], hall: [], draw: null });
    (window as any).__muster.open('wg');
  }, [week, extra] as [string, Record<string, unknown>]);
  await expect(page.locator('[data-pane="wg"] .mu-boss h2')).toBeVisible();
  await page.waitForTimeout(900);
}

for (const [w, h, lang] of [[320, 568, 'en'], [375, 667, 'de'], [393, 852, 'ja'], [440, 956, 'fr'], [393, 852, 'es'], [320, 568, 'ko'], [320, 568, 'pt'], [320, 568, 'tl'], [320, 568, 'it']] as [number, number, string][])
  test(`Team Battles, ${lang} at ${w}: the boss card holds the name, phase, hunters and damage, and nothing slides sideways`, async ({ page }) => {
    await boot(page, w, h, { hb_lang: lang });
    await gate(page, '2026-12-20');
    const m = await page.evaluate(() => {
      const s = document.querySelector('[data-mu-scr]')!, c = document.querySelector('[data-pane="wg"] .mu-boss')!.getBoundingClientRect();
      const inside = ['h2', '.mu-fs', '.mu-lab', '.mu-big b'].map((q) => { const r = document.querySelector('[data-pane="wg"] .mu-boss ' + q)!.getBoundingClientRect(); return r.width > 0 && r.left >= c.left && r.right <= c.right && r.bottom <= c.bottom; });
      const lab = document.querySelector('[data-pane="wg"] .mu-boss .mu-lab')!.getBoundingClientRect(), big = document.querySelector('[data-pane="wg"] .mu-boss .mu-big b')!.getBoundingClientRect();
      return { side: s.scrollWidth - s.clientWidth, inside, clear: big.left >= lab.right, order: ['.mu-boss', '.mu-hp', '.mu-clock', '.mu-rule', '.mu-bars', '.mu-share', '.mu-lists', '.mu-acts'].map((q) => document.querySelector('[data-pane="wg"] ' + q)!.getBoundingClientRect().top) };
    });
    expect(m.side).toBeLessThanOrEqual(0);
    expect(m.inside).toEqual([true, true, true, true]);
    expect(m.clear).toBe(true);
    expect(m.order).toEqual([...m.order].sort((a, b) => a - b));
  });

test('each week\'s boss wears its own painting; a slain one says Down', async ({ page }) => {
  await boot(page, 393, 852);
  const wg = page.locator('[data-pane="wg"]'), seen = new Set<string>();
  const weeks: [string, string][] = [['2026-12-27', 'The Thornwood King'], ['2027-01-03', 'The Cinder Matriarch'], ['2027-01-10', 'The Drowned Abbot'], ['2027-01-17', 'The Ashen Warden'],
    ['2027-01-24', 'The Hollow Sovereign'], ['2027-01-31', 'The Pale Colossus'], ['2027-02-07', 'The Grave Tyrant'], ['2027-02-14', 'The Salt Leviathan']];   // W1642
  for (const [week, name] of weeks) {
    await gate(page, week);
    await expect(wg.locator('.mu-boss h2')).toHaveText(name);
    const img = wg.locator('.mu-bpic img');
    await expect.poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000);
    seen.add((await img.getAttribute('src'))!);
    await page.locator('.mu-wrap [data-wg-close]').first().click(); await page.waitForTimeout(600);
  }
  expect(seen.size).toBe(8);
  await gate(page, '2026-12-27', { status: 'slain', pct3: 100 });
  await expect(wg.locator('.mu-boss.is-down .mu-bpic img')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('down.png') });
  await expect(wg.locator('.mu-boss .mu-fs b')).toHaveText('Down');
});

test('Raids: the Grinning God’s picture can still be tapped through its name', async ({ page }) => {
  await boot(page, 393, 852);
  await gate(page, '2026-12-20');
  await page.locator('[data-mu-go="raids"]').click(); await page.waitForTimeout(700);
  const hits = await page.evaluate(() => { const b = document.querySelector('.mu-boss--god')!.getBoundingClientRect(), h = document.querySelector('.mu-boss--god h2')!.getBoundingClientRect();
    return [[b.left + b.width / 2, b.top + 60], [h.left + 30, h.top + 10]].map(([x, y]) => !!document.elementFromPoint(x, y)!.closest('[data-mu-court]')); });
  expect(hits).toEqual([true, true]);
});

test('Today’s XP: every boss there is has a picture that exists', async ({ page }) => {
  await boot(page, 393, 852, { hb_points: '60000' });
  const ids: string[] = await page.evaluate(() => (window as any).__bossArt.coopIds());
  const solo = [...fs.readFileSync('app.js', 'utf8').split('const BOSSES = {')[1].split('\n  };')[0].matchAll(/^ {4}(\w+): \{/gm)].map((m) => m[1]);
  expect(solo.length).toBeGreaterThan(15);
  const all = [...solo, ...ids, 'streak', 'walk_on_steps', 'walk_on_flights', 'walk_on_sleep', 'walk_on', 'daily_goal', 'worldgate', 'coop_tower_f3'];
  await page.evaluate((all) => {
    const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('hb_win_xp_log', JSON.stringify(all.map((id, i) => ({ id, xp: 1, x: 1, ts: Date.now() - 1000 + i, d: k }))));
    (document.querySelector('#xp-strip') as HTMLElement).click();
  }, all);
  await expect(page.locator('#xp-today-sheet .xpt-pic')).toHaveCount(await page.locator('#xp-today-sheet .xpt-it').count());
  const n = await page.locator('#xp-today-sheet .xpt-pic').count(); expect(n).toBeGreaterThan(40);
  await page.waitForTimeout(1200);
  const bad = await page.evaluate(() => [...document.querySelectorAll('#xp-today-sheet .xpt-it')].map((r) => { const i = r.querySelector('img')!; return [r.querySelector('b')!.textContent, i.getAttribute('src'), i.naturalWidth] as [string, string, number]; })
    .filter(([name, src, w]) => !w || (src === 'assets/forge/gate.webp' && name !== 'The Worldgate')));
  expect(bad).toEqual([]);
});

for (const w of [375, 430]) test('Raids: the Grinning God’s whole face is in the frame, centered, his smile above his name at ' + w, async ({ page }) => {
  await boot(page, w, 932);
  await gate(page, '2026-12-20');
  await page.locator('[data-mu-go="raids"]').click(); await page.waitForTimeout(900);
  const r = await page.evaluate(() => {
    const i = document.querySelector('.mu-boss--god .mu-por') as HTMLImageElement, b = i.getBoundingClientRect(), n = document.querySelector('.mu-boss--god h2')!.getBoundingClientRect();
    const z = Math.max(b.width / i.naturalWidth, b.height / i.naturalHeight);   // cover, from the top
    return { ok: i.complete && i.naturalWidth === 1296, off: Math.abs(b.left + b.width / 2 - innerWidth / 2), teeth: b.top + 505 * z, chin: b.top + 604 * z, name: n.top, end: b.bottom, ears: [b.left + b.width / 2 - 218 * z - b.left, b.right - (b.left + b.width / 2 + 218 * z)] };
  });
  expect(r.ok).toBe(true); expect(r.off).toBeLessThanOrEqual(2);
  expect(r.teeth).toBeLessThanOrEqual(r.name + 4); expect(r.chin).toBeLessThan(r.end); expect(Math.min(...r.ears)).toBeGreaterThan(20);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/god-' + w + '.png', clip: { x: 0, y: 0, width: w, height: 620 } });
});
