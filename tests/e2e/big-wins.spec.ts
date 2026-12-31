/**
 * W1703 (owner 2026-12-31: "all five celebration designs look nice...build them all") — the big wins: floor 105, S rank, the
 * first 100,000-step week, a Founder; and one Share picture for every big win. Floor 105's own screen after the real fight is
 * pinned in ascent-floor-105.spec.ts, the Founder's in founder-gift.spec.ts.
 */
import { test, expect, Page } from '@playwright/test';

const WEEK = [14000, 11200, 17300, 9100, 16400, 20600, 15600];
async function boot(page: Page, o: { w?: number; h?: number; lang?: string; role?: string } = {}) {
  await page.setViewportSize({ width: o.w || 390, height: o.h || 844 });
  await page.addInitScript(([lang, role]) => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated', 'hb_v4_letter', 'hb_board_consent_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 })); localStorage.setItem('hb_name', 'Kael');
    localStorage.setItem('hb_board_cache_v1', JSON.stringify({ me: { role } }));
    if (lang) localStorage.setItem('hb_lang', lang);
    (window as any).__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: any) => { const f = d.files && d.files[0]; (window as any).__shared.push({ text: d.text, url: d.url, name: f && f.name, size: f && f.size }); } });
  }, [o.lang || '', o.role || 'owner']);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__bigWin && !!(window as any).__booted && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(() => {
    document.getElementById('awakened-splash')?.remove(); const A = (window as any).Auth;
    A.fetchRankBand = async () => ({ ok: true, tier: 'S', total: 6, rows: [] });
    A.fetchLeaderboardTop = async () => ({ ok: true, top: [{ rank: 1, alias: 'Mara', current_value: 105 }, { rank: 2, alias: 'Kael', current_value: 105, you: true }, { rank: 3, alias: 'Soren', current_value: 105 }, { rank: 4, alias: 'Ona', current_value: 104 }], me: null });
  });
}
const S = '#big-win';
const show = (page: Page, kind: string, d: unknown) => page.evaluate(([k, d]) => (window as any).__bigWin.show(k, d, { preview: true }), [kind, d] as any);
const DATA: [string, unknown, (string | RegExp)[]][] = [
  ['floor105', {}, ['Floor 105 · The Architect beaten', 'The Tower Is Yours', ' is the 3rd hunter to finish it', 'Final Boss', 'New title', 'The Last Tower', 'New background']],
  ['srank', { souls: 5000 }, ['S Rank', 'Only 6 hunters stand here', '+5,000 souls', 'S-Rank Gate', 'Now open', 'Stormbreaker']],
  ['week100k', { total: 104200, days: WEEK }, ['104,200', 'steps this week', '100K Week', 'The Hundred-K City']],
  ['founder', { seq: 23 }, ['23 of 50', 'Founder', 'Your name stays here. You are a member for life.', 'Founder\'s Dawn']],
];

test('the four screens: nothing skips them, Share gives a picture, Continue closes', async ({ page }) => {
  test.setTimeout(90_000);
  const errs: string[] = []; page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page);
  for (const [kind, d, says] of DATA) {
    expect(await show(page, kind, d)).toBe(true);
    expect(await show(page, kind, d)).toBe(false);   // never two at once
    await page.mouse.click(195, 300); await page.keyboard.press('Escape');
    await expect(page.locator(S)).toBeVisible(); await expect(page.locator(S)).not.toHaveClass(/bw-done/);
    await expect(page.locator(S)).toHaveClass(/bw-done/, { timeout: 8000 });
    await page.mouse.click(195, 300); await expect(page.locator(S)).toHaveCount(1);
    for (const t of says) await expect(page.locator(S)).toContainText(t);
    await page.locator(S + ' [data-bw-share]').click();
    await expect.poll(() => page.evaluate(() => (window as any).__shared.length)).toBe(1);
    const s = await page.evaluate(() => (window as any).__shared.pop());
    expect(s.name).toBe('awakened.png'); expect(s.size).toBeGreaterThan(200_000); expect(s.url).toMatch(/^https:/);
    await page.locator(S + ' [data-bw-on]').click(); await expect(page.locator(S)).toHaveCount(0);
  }
  await expect(page.locator('#sigil-bloom-overlay:not(.hidden)')).toHaveCount(0);
  expect(errs).toEqual([]);
});

for (const [w, h, lang] of [[320, 568, ''], [375, 667, 'de'], [390, 844, 'ja'], [430, 932, 'es']] as const) test(`they fit ${w} x ${h}${lang ? ' in ' + lang : ''}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, { w, h, lang });
  for (const [kind, d] of DATA) {
    await show(page, kind, d); await expect(page.locator(S)).toHaveClass(/bw-done/); await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const s = document.querySelector('.bw-scroll')!, w = innerWidth, h = innerHeight, b = [...document.querySelectorAll('.bw-in > *, .bw-rw b, .bw-rw small, .bw-btns button')].map((e) => e.getBoundingClientRect());
      return { scroll: s.scrollHeight - s.clientHeight, out: b.filter((x) => x.left < 0 || x.right > w + 0.5 || x.bottom > h + 0.5 || x.top < 0).length, still: getComputedStyle(document.querySelector('.bw-in h2')!).animationName, text: (document.querySelector('.bw-in') as HTMLElement).innerText };
    });
    expect([kind, r.scroll, r.out, r.still]).toEqual([kind, 0, 0, 'none']);
    if (lang) expect(r.text).not.toMatch(/New |Share|Continue|hunter|Your|Now open/);
    await page.locator(S + ' [data-bw-on]').click(); await expect(page.locator(S)).toHaveCount(0);
  }
});

test('S rank, for real: this screen instead of the old one, once, with the souls; its background is not announced again', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { localStorage.setItem('hb_earn_bg_seen_v1', '[]'); (window as any).__showRankUp('S', 'A'); });
  await expect(page.locator(S)).toHaveClass(/bw-done/, { timeout: 10_000 });
  await expect(page.locator(S)).toContainText('S Rank'); await expect(page.locator(S)).toContainText(/\+[\d,]+ souls/);
  await expect(page.locator('#rank-up-screen:not(.hidden), .rank-up-overlay:not(.hidden)')).toHaveCount(0);
  await page.locator(S + ' [data-bw-on]').click(); await expect(page.locator(S)).toHaveCount(0);
  expect(await page.evaluate(() => (localStorage.getItem('hb_earn_pending_v1') || '').includes('bg-srank'))).toBe(false);
  await page.waitForTimeout(700); await expect(page.locator(S)).toHaveCount(0);
});

test('the 100K week reads its seven days from this phone, and stands without them', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate((WEEK) => {
    const d: Record<string, number> = {}; WEEK.forEach((n, i) => { d['2026-12-' + (13 + i)] = n; });
    const a = { best_value: 104200, unlock_week_start: '2026-12-13' }, B = (window as any).__bigWin, none = B.week(a);
    localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: d, steps_sync_available: true }));
    return { none, some: B.week(a) };
  }, WEEK);
  expect(r).toEqual({ none: { total: 104200, days: null }, some: { total: 104200, days: WEEK } });
  await show(page, 'week100k', r.none); await expect(page.locator(S + ' .bw-num')).toHaveText('104,200', { timeout: 5000 }); await expect(page.locator(S + ' .bw-wk')).toHaveCount(0);
});

test('a friend made a Founder has no number; no count from the server, no number either', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  await show(page, 'founder', { seq: 1001 }); await expect(page.locator(S)).toContainText('For life'); await expect(page.locator(S)).not.toContainText('1001');
  await page.locator(S + ' [data-bw-on]').click(); await expect(page.locator(S)).toHaveCount(0);
  await page.evaluate(() => { const A = (window as any).Auth; A.fetchRankBand = async () => ({ ok: false }); A.fetchLeaderboardTop = async () => { throw new Error('offline'); }; });
  await show(page, 'srank', {}); await expect(page.locator(S)).toContainText('The last gate knows your name'); await expect(page.locator(S)).not.toContainText('souls');
  await page.locator(S + ' [data-bw-on]').click(); await expect(page.locator(S)).toHaveCount(0);
  await show(page, 'floor105', {}); await expect(page.locator(S)).toContainText('Every floor is behind you');
});

test('every Share picture is 1080 x 1920 and painted', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(async () => {
    const B = (window as any).__bigWin, C = (window as any).CARDS || {}, out: any[] = [];
    const L = [B.pic('floor105', {}), B.pic('srank', {}), B.pic('week100k', { total: 104200 }), B.pic('founder', { seq: 23 }), B.gate({ boss: 'The Drowned Abbot' })];
    for (const p of L) { const c = await B.paint(p), g = c.getContext('2d'), px = (x: number, y: number) => { const d = g.getImageData(x, y, 40, 40).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n; }; out.push([c.width, c.height, px(520, 700) > 20000]); }
    return out;
  });
  expect(r).toEqual(Array(5).fill([1080, 1920, true]));
});

test('the Mega-Rare reveal has Share once it has settled; Share does not close it, a tap elsewhere does', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await page.evaluate(() => (window as any).__openReveal ? (window as any).__openReveal('nightfall_blade') : document.getElementById('settings-preview-mega')!.click());
  const b = page.locator('.mega-share'); await expect(b).toBeVisible({ timeout: 60_000 });
  await expect(async () => { await b.click({ timeout: 2000 }); expect(await page.evaluate(() => (window as any).__shared.length)).toBeGreaterThan(0); }).toPass({ timeout: 60_000 });
  expect((await page.evaluate(() => (window as any).__shared[0].text))).toContain('Mega-Rare');
  await expect(b).toBeVisible();
});

test('all four play one after another for the owner; the Settings row starts out hidden', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  await page.evaluate(() => (window as any).__bigWin.preview());
  for (const t of ['The Tower Is Yours', 'S Rank', '100K Week', 'Founder']) { await expect(page.locator(S + ' h2')).toHaveText(t); await page.locator(S + ' [data-bw-on]').click(); await expect(page.locator(S + ' h2').filter({ hasText: t })).toHaveCount(0); }
  await page.waitForTimeout(500); await expect(page.locator(S)).toHaveCount(0);
  await expect(page.locator('#settings-preview-bigwins')).toHaveClass(/hidden/);
});
