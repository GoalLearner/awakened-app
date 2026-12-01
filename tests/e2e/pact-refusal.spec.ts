/**
 * Awakened -- a refused pact says why (W1370).
 *
 * Owner 2026-11-30: "why does it say couldn't join that hunt. try again". The server had answered that an older pact of the
 * same boss with the same hunter was in the way; every accept button said "Try again" to every refusal.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 } });
const ME = 'me-1';
const invite = (id: string, from: string) => ({
  id, boss_id: 'the_threefold_court', boss_rank: 'C', boss_name: 'The Threefold Court', status: 'pending', role: 'partner', goal_steps: 12000, window_hours: 24, created_at: new Date().toISOString(),
  challenger: { user_id: 'u-' + from, alias: from, joined: true }, partner: { user_id: ME, alias: 'Richie', joined: false },
  participants: [{ user_id: 'u-' + from, alias: from, role: 'challenger', joined: true }, { user_id: ME, alias: 'Richie', role: 'partner', joined: false }],
  viewer_joined: false, my_joined: false,
});
async function boot(page: Page, invites: unknown[]) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#coop-invite-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_first_completion_bonus_v1', 'hb_notif_perm_requested'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 5000, totalEarned: 5000, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Auth && typeof (window as any).__coopJoinRefusal === 'function');
  await page.evaluate((list) => { const A = (window as any).Auth; A.coopBossList = async () => ({ ok: true, instances: list }); }, invites);
}
const says = (page: Page, res: unknown) => page.evaluate((r) => (window as any).__coopJoinRefusal(r) as string, res);

test('each refusal in plain words; only an unknown one says try again', async ({ page }) => {
  await boot(page, []);
  expect(await says(page, { ok: false, code: 'ALREADY_ACTIVE', detail: 'You already have this hunt with RenDIESEL. It is still waiting for Grubbadub.' })).toBe('You already have this hunt with RenDIESEL. It is still waiting for Grubbadub.');
  expect(await says(page, { ok: false, code: 'ALREADY_ACTIVE', detail: '<b>nope</b>' })).toBe('You already have this hunt with one of these hunters.');
  expect(await says(page, { ok: false, code: 'INSUFFICIENT_SOULS', fee: 100 })).toBe('Not enough souls. This hunt\u2019s entrance fee is 100.');
  expect(await says(page, { ok: false, code: 'BAD_STATE' })).toBe('That pact is over.');
  expect(await says(page, { ok: false, code: 'NOT_FOUND' })).toBe('That pact is over.');
  expect(await says(page, { ok: false, code: 'ALREADY_JOINED' })).toContain('already accepted');
  expect(await says(page, { ok: false, code: 'IN_RAID' })).toContain('One raid at a time');
  expect(await says(page, { ok: false, code: 'RATE_LIMITED' })).toContain('Too fast');
  expect(await says(page, { ok: false, code: 'NETWORK' })).toContain('No connection');
  for (const odd of [null, {}, { ok: false, code: 'INTERNAL' }]) expect(await says(page, odd)).toBe('Couldn\u2019t join that hunt. Try again.');
});
test('the words reach the hunter: every accept button uses them', async ({ page }) => {
  await boot(page, [invite('a', 'julius')]);
  const src = await page.evaluate(async () => (await fetch('/app.js')).text());
  for (const fn of ['_coopDashAcceptOne', '_coopDashAcceptAll', '_coopBannerAcceptAll']) {
    const at = src.indexOf('async function ' + fn); expect(at, fn).toBeGreaterThan(0);
    expect(src.slice(at, at + 2800), fn).toContain('_coopJoinRefusal(res)');
  }
  expect(src).not.toContain('t be joined.');
});
