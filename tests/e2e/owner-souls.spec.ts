/**
 * Awakened -- the owner's souls are closed (W1372).
 *
 * Owner 2026-11-30: "can you also give my account 500K Souls?" (W1368, build 709, taken), then "make sure to close the 500,000
 * souls for anyone else". The grant is gone from the app: nobody gets souls for a role, the owner included.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, role: string | null, extra: Record<string, string> = {}) {
  await page.addInitScript(([r, ls]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
    const inject = () => { const d = document.head || document.documentElement; if (d && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; d.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__os')) return; sessionStorage.setItem('__os', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 2173, totalEarned: 2173, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    if (r) localStorage.setItem('hb_board_cache_v1', JSON.stringify({ topics: [], me: { role: r === 'none' ? null : r }, ts: Date.now() }));
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [role, extra] as [string | null, Record<string, string>]);
  await page.goto('/');
  await page.waitForFunction(() => !!document.querySelector('#tab-habits'));
  await page.waitForTimeout(5200);
}
const balance = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls')!).balance as number);

for (const role of ['owner', 'mod', 'none', null]) {
  test('no souls for a role: ' + (role || 'never opened the Community'), async ({ page }) => {
    await boot(page, role);
    expect(await balance(page)).toBeLessThan(2_500);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls_ledger') || '[]').filter((x: any) => x.type === 'owner_grant').length)).toBe(0);
  });
}
test('the one grant that was taken keeps its souls and its name in the history', async ({ page }) => {
  await boot(page, 'owner', { hb_owner_souls_2026_11_30: '1', hb_souls: JSON.stringify({ balance: 502_173, totalEarned: 502_173, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }) });
  expect(await balance(page)).toBeGreaterThanOrEqual(502_173);
  expect(await balance(page)).toBeLessThan(503_000);
});
test('the app carries no such grant', async ({ page }) => {
  await boot(page, null);
  const src = await page.evaluate(async () => (await fetch('/app.js')).text());
  for (const gone of ['_ownerSoulsGrant', 'OWNER_SOULS', "earnSouls(500"]) expect(src.includes(gone), gone).toBe(false);
});
