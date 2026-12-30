/**
 * Awakened — a backup lands, even after a short visit (W1700).
 *
 * 2026-12-30: 5 of 32 backups on the server were missing kills and drops. The upload waited 30 s after the last
 * change, iOS cut off the one sent while leaving, and nothing sent it again. Pinned here:
 *   - an upload 10 s after a change, 30 s at most while changes keep coming;
 *   - one that was cut off goes again on the way back, and by itself while the app stays open;
 *   - nothing uploads before the launch read has been answered;
 *   - a backup restored on an empty phone brings everything back.
 */
import { test, expect, Page, Browser } from '@playwright/test';

type Up = { state: { keys: Record<string, string> }; client_updated_at: string };
const SAVE: Record<string, string> = {
  hb_points: '1840', hb_habits: '[]', hb_v4: '1', hb_name: 'Tester', hb_welcomed: '1', hb_hunter_name_claimed: '1',
  hb_win_days: JSON.stringify({ '2026-12-20': 3, '2026-12-21': 2, '2026-12-22': 4 }),
};

async function open(page: Page, o: { cloud: null | { state: unknown; client_updated_at: string; device_id: string }; seed: Record<string, string>; confirm?: boolean; pullMs?: number }) {
  await page.addInitScript((a) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const put = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-kill')) { const s = document.createElement('style'); s.id = 'e2e-kill'; s.textContent = css; r.appendChild(s); } };
    put(); document.addEventListener('DOMContentLoaded', put);
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      Object.keys(a.seed).forEach((k) => localStorage.setItem(k, a.seed[k]));
    }
    ['hb_onboarding_seen_v2', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    const rec = { ups: [] as unknown[], opts: [] as unknown[], confirms: 0, answer: 'ok' as string };
    (window as any).__c = rec;
    window.confirm = () => { rec.confirms++; return a.confirm !== false; };
    const patch = (x: any) => {
      x.getCurrentUser = () => ({ jwt: 't', alias: 'Tester' });
      x.uploadCloudState = async (p: unknown, opts: unknown) => { rec.ups.push(JSON.parse(JSON.stringify(p))); rec.opts.push(opts); return rec.answer === 'ok' ? { ok: true, bytes: 10 } : { ok: false, code: rec.answer }; };
      x.fetchCloudState = async () => { if (a.pullMs) await new Promise((r) => setTimeout(r, a.pullMs)); return a.cloud ? Object.assign({ ok: true, exists: true }, a.cloud) : { ok: true, exists: false }; };
    };
    let real: any;
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) { real = v; try { patch(v); } catch (_) { /* noop */ } } });
  }, o);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).CloudSync);
}
const ups = (page: Page) => page.evaluate(() => (window as any).__c.ups.length as number);
const change = (page: Page) => page.evaluate(() => (window as any).CloudSync.markLocalStateChanged('test'));
const see = (page: Page, v: 'hidden' | 'visible') => page.evaluate((x) => { Object.defineProperty(document, 'visibilityState', { value: x, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
/** Boots with progress, lets the launch upload land, then hands time to the test. */
async function ready(page: Page) {
  await page.clock.install();
  await open(page, { cloud: null, seed: SAVE });
  await expect.poll(async () => { await page.clock.runFor(1000); return ups(page); }, { timeout: 30_000 }).toBeGreaterThan(0);
  // the step tracker saves once a minute by itself: start right after its upload, with a quiet minute ahead
  await page.clock.runFor(70_000);
  const n = await ups(page);
  await expect.poll(async () => { await page.clock.runFor(1000); return ups(page); }, { timeout: 30_000, intervals: [20] }).toBeGreaterThan(n);
  await page.clock.runFor(21_000);   // past the gap between two timed uploads
  return ups(page);
}

test.describe('W1700 — a backup lands', () => {
  test('ten seconds after a change, and thirty at most while changes keep coming', async ({ page }) => {
    const n = await ready(page);
    await change(page);
    await page.clock.runFor(8000);
    expect(await ups(page)).toBe(n);
    await page.clock.runFor(3000);
    expect(await ups(page)).toBe(n + 1);
    await page.clock.runFor(20_000);
    expect(await ups(page)).toBe(n + 1);   // nothing owed, nothing sent
    for (let i = 0; i < 8; i++) { await change(page); await page.clock.runFor(5000); }
    expect(await ups(page)).toBeGreaterThanOrEqual(n + 2);
  });

  test('leaving sends it at once; one that was cut off goes again on the way back', async ({ page }) => {
    const n = await ready(page);
    await page.evaluate(() => { (window as any).__c.answer = 'NETWORK'; });
    await change(page);
    await page.clock.runFor(2000);
    await see(page, 'hidden');
    await expect.poll(() => ups(page)).toBe(n + 1);
    expect(await page.evaluate(() => (window as any).__c.opts.at(-1).leaving)).toBe(true);
    await page.evaluate(() => { (window as any).__c.answer = 'ok'; });
    await see(page, 'visible');
    await page.clock.runFor(3000);
    await expect.poll(() => ups(page)).toBe(n + 2);
    await see(page, 'hidden'); await see(page, 'visible');
    await page.clock.runFor(20_000);
    expect(await ups(page)).toBe(n + 2);   // it landed: leaving and returning send nothing
  });

  test('a failed upload is tried again by itself', async ({ page }) => {
    const n = await ready(page);
    await page.evaluate(() => { (window as any).__c.answer = 'NETWORK'; });
    await change(page);
    await page.clock.runFor(11_000);
    expect(await ups(page)).toBe(n + 1);
    await page.evaluate(() => { (window as any).__c.answer = 'ok'; });
    await page.clock.runFor(31_000);
    expect(await ups(page)).toBeGreaterThanOrEqual(n + 2);
  });

  test('a save the server refuses waits for a new change', async ({ page }) => {
    const n = await ready(page);
    await page.evaluate(() => { (window as any).__c.answer = 'PAYLOAD_TOO_LARGE'; });
    await change(page);
    await page.clock.runFor(10_500);
    expect(await ups(page)).toBe(n + 1);
    await page.clock.runFor(20_000);
    expect(await ups(page)).toBe(n + 1);
    for (let i = 0; i < 12; i++) { await change(page); await page.clock.runFor(5000); }   // busy play over a failing line: never more than the server takes
    expect(await ups(page)).toBeLessThanOrEqual(n + 5);
  });

  test('an upload that never answers does not block the next one for good', async ({ page }) => {
    const n = await ready(page);
    await page.evaluate(() => { const a = (window as any).Auth, was = a.uploadCloudState; a.uploadCloudState = (p: unknown) => { (window as any).__c.ups.push(p); a.uploadCloudState = was; return new Promise(() => { /* frozen */ }); }; });
    await change(page);
    await page.clock.runFor(11_000);
    expect(await ups(page)).toBe(n + 1);
    await page.clock.runFor(50_000);
    await change(page);
    await page.clock.runFor(11_000);
    expect(await ups(page)).toBe(n + 2);
  });

  test('nothing uploads while the launch read is still out', async ({ page }) => {
    await page.clock.install();
    await open(page, { cloud: null, seed: SAVE, pullMs: 60_000 });
    await page.clock.runFor(8000);
    await change(page);
    await see(page, 'hidden'); await see(page, 'visible');
    await page.clock.runFor(40_000);
    expect(await ups(page)).toBe(0);
    await page.clock.runFor(40_000);
    expect(await ups(page)).toBeGreaterThan(0);
  });

  test('restored on an empty phone, everything comes back', async ({ page, browser }: { page: Page; browser: Browser }) => {
    await ready(page);
    await page.evaluate(() => (window as any).CloudSync.pushNow('manual'));
    const up = await page.evaluate(() => (window as any).__c.ups.at(-1)) as Up;
    const keys = up.state.keys;
    expect(Number(keys.hb_points)).toBeGreaterThanOrEqual(1);
    expect(Object.keys(keys).length).toBeGreaterThan(15);
    expect(JSON.stringify(up)).not.toMatch(/"hb_user"|hb_pending_apple_token/);

    const ctx = await browser.newContext(); const p2 = await ctx.newPage();
    await open(p2, { cloud: { state: up.state, client_updated_at: up.client_updated_at, device_id: 'dev_old' }, seed: {} });
    await p2.waitForFunction(() => !!localStorage.getItem('hb_cloud_last_restore_at'), null, { timeout: 20_000 });
    await p2.waitForFunction(() => !!(window as any).CloudSync && document.readyState !== 'loading', null, { timeout: 30_000 });
    const back = await p2.evaluate(() => ({ points: localStorage.getItem('hb_points'), days: localStorage.getItem('hb_win_days'), bosses: localStorage.getItem('hb_bosses'), inv: localStorage.getItem('hb_inventory') }));
    expect(back.points).toBe(keys.hb_points);
    expect(JSON.parse(back.days || '{}')).toEqual(JSON.parse(keys.hb_win_days));
    if (keys.hb_bosses) expect(Object.keys(JSON.parse(back.bosses || '{}')).length).toBeGreaterThanOrEqual(Object.keys(JSON.parse(keys.hb_bosses)).length);
    if (keys.hb_inventory) expect(Object.keys(JSON.parse(back.inv || '{}').cards).length).toBeGreaterThanOrEqual(Object.keys(JSON.parse(keys.hb_inventory).cards).length);
    await ctx.close();
  });
});
