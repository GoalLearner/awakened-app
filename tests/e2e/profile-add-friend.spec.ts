/**
 * Awakened -- Add friend on another hunter's player card (W1520).
 *
 * Owner 2026-12-10, passing on a hunter's note: "Think the ability to add as a friend needs to be on the profile. Player card".
 * A signed-in hunter sees Add friend on a card of someone who is not a friend yet; Request sent once theirs waits; Accept
 * friend request when the other hunter asked first. A friend's card, your own card and a signed-out phone show none.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
const DATA = { alias: 'rival', rankTier: 'C', avatarId: 'avatar-base.png', power: 2795, bossesSlain: 332, avgStepsPerDay: 9826, bestFloor: 74 };

async function boot(page: Page, extra: Record<string, string> = {}) {
  await page.addInitScript((ls) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__af')) return; sessionStorage.setItem('__af', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v));
  }, extra);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__pcRender );
}
const show = (page: Page, own = false) => page.evaluate(([d, o]) => (window as any).__pcRender(d, o), [DATA, own] as [Record<string, unknown>, boolean]);
const row = (page: Page) => page.locator('#pc-body [data-pcfriend]');
const friends = (page: Page, c: unknown) => page.evaluate((c) => (window as any).__pcSetFriends(c), c);
// signed in as "me"; the request is recorded, and answers as the server would
const signIn = (page: Page, answer: Record<string, unknown> = { ok: true }) => page.evaluate((answer) => {
  const A = (window as any).Auth;
  (window as any).__sent = [];
  A.getCurrentUser = () => ({ alias: 'me' });
  A.isGuest = () => false;
  A.sendFriendRequest = async (alias: string) => { (window as any).__sent.push(alias); return answer; };
  A.fetchFriends = async () => ({ ok: true, friends: [], incoming: [], outgoing: [] });
}, answer);
const NONE = { ok: true, friends: [], incoming: [], outgoing: [] };

test.describe('W1520 -- Add friend on the player card', () => {
  test('a stranger\'s card: one tap sends the request and the row says so', async ({ page }) => {
    await boot(page); await signIn(page); await friends(page, NONE);
    await show(page);
    await expect(row(page)).toHaveCount(1);
    await expect(row(page)).toHaveText('Add friend');
    await expect(page.locator('#pc-body .pcc-actions > *').first()).toHaveAttribute('data-pcfriend', 'none');   // first in the column
    // W1521 — the slim row the owner's Make moderator was: 46 high, the record's width
    const r = await row(page).boundingBox(), rec = await page.locator('#pc-body .pcc-rec').boundingBox();
    expect(Math.round(r!.height)).toBe(46);
    expect(Math.abs(r!.width - rec!.width)).toBeLessThanOrEqual(1);
    await row(page).click();
    await expect(row(page)).toHaveText('Request sent');
    await expect(row(page)).toBeDisabled();
    expect(await page.evaluate(() => (window as any).__sent)).toEqual(['rival']);
    await row(page).click({ force: true });
    expect(await page.evaluate(() => (window as any).__sent)).toEqual(['rival']);   // sent once
  });
  test('a request already sent shows Request sent and does not tap', async ({ page }) => {
    await boot(page); await signIn(page); await friends(page, { ...NONE, outgoing: [{ user_id: 'u1', alias: 'Rival' }] });
    await show(page);
    await expect(row(page)).toHaveText('Request sent');
    await expect(row(page)).toBeDisabled();
  });
  test('they asked first: Accept friend request, and one tap makes you friends', async ({ page }) => {
    await boot(page); await signIn(page, { ok: true, autoAccepted: true }); await friends(page, { ...NONE, incoming: [{ user_id: 'u1', alias: 'rival' }] });
    await show(page);
    await expect(row(page)).toHaveText('Accept friend request');
    await row(page).click();
    await expect(row(page)).toHaveText('Friends now');
  });
  test('a refused request puts the row back and says why', async ({ page }) => {
    await boot(page); await signIn(page, { ok: false, detail: 'You have too many pending requests.' }); await friends(page, NONE);
    await show(page);
    await row(page).click();
    await expect(row(page)).toHaveText('Add friend');
    await expect(row(page)).toBeEnabled();
  });
  test('no row for a friend, your own card, a signed-out phone, or before the friends list is in', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { (window as any).Auth.getCurrentUser = () => null; });
    await friends(page, NONE); await show(page);
    await expect(row(page)).toHaveCount(0);                      // signed out
    await page.evaluate(() => { const A = (window as any).Auth; A.getCurrentUser = () => ({ alias: 'guest-1' }); A.isGuest = () => true; });
    await show(page);
    await expect(row(page)).toHaveCount(0);                      // a guest
    await signIn(page);
    await friends(page, { ...NONE, friends: [{ user_id: 'u1', alias: 'rival' }] }); await show(page);
    await expect(row(page)).toHaveCount(0);                      // a friend
    await friends(page, NONE); await show(page, true);
    await expect(row(page)).toHaveCount(0);                      // your own card
    await friends(page, null); await show(page);
    await expect(row(page)).toHaveCount(0);                      // the list is not in yet
  });
});
