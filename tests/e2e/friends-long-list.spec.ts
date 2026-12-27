/**
 * Awakened -- a long friends list keeps what is under it (W1626).
 *
 * Owner 2026-12-27: "Investigate why add friends isn't showing". The list stood in a box at most 1,500 px tall: from about
 * fifteen friends, Add Friend, Invite a hunter and the invite code were cut off below it.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, n: number) {
  await page.addInitScript(() => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
      'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_habits', '[]');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Auth && !!document.querySelector('[data-tab="social"]'));
  await page.evaluate((n) => {
    document.querySelectorAll('#awakened-splash,#upd-banner').forEach((e) => e.remove());
    const friends = Array.from({ length: n }, (_, i) => ({ friend_user_id: 'u' + i, user_id: 'u' + i, alias: 'Hunter' + i, status: 'accepted', rank: 'E' }));
    (window as any).Auth.fetchFriends = async () => ({ ok: true, friends, incoming: [], outgoing: [] });
    (document.querySelector('[data-tab="social"]') as HTMLElement).click();
    (document.querySelector('[data-cm-pane="friends"]') as HTMLElement).click();
  }, n);
  await expect(page.locator('#social-friends-body .pf-row')).toHaveCount(n);
}

for (const n of [3, 60]) test('Add Friend, Invite and the invite code show under ' + n + ' friends; the header still folds the list', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await boot(page, n);
  await page.addStyleTag({ content: '.habit-toast{display:none!important}' });   // the first day's Claim pill floats over the list's end
  const wrap = page.locator('#guildhall-friends-body-wrap');
  expect(await wrap.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);   // nothing is cut
  for (const id of ['#social-friend-input', '#social-friend-send', '#guildhall-friends-section .social-invite-btn', '#social-invite-code', '#social-invite-redeem']) {
    await page.locator(id).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));   // W1638 - in view can still be under the tab bar
    // it can be touched: a tap on its middle lands on it, not on the tab bar or on nothing
    expect(await page.locator(id).evaluate((e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (e === h || e.contains(h)); }), id).toBe(true);
  }
  await page.locator('#guildhall-friends-toggle').click();
  await expect.poll(() => wrap.evaluate((e) => e.clientHeight)).toBe(0);
  await page.locator('#guildhall-friends-toggle').click();
  await expect.poll(() => wrap.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
});

for (const width of [375, 430]) test('W1627 - Community starts where Co-op does, close to its heading, and nothing pokes out at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await boot(page, 3);
  const top = (sel: string) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().top - document.querySelector('#app>header')!.getBoundingClientRect().bottom);
  const tabs = await top('.cm-subnav');
  expect(tabs).toBeGreaterThanOrEqual(14);   // under the ledge's carved corners
  expect(tabs).toBeLessThanOrEqual(17);
  expect(await top('.fa-head .board-h2')).toBeLessThanOrEqual(85);
  expect(await page.locator('.guildhall-activity-filter').evaluate((e) => innerWidth - e.getBoundingClientRect().right)).toBeGreaterThanOrEqual(10);
  await page.evaluate(() => (document.querySelector('[data-cm-pane="board"]') as HTMLElement).click());
  expect(await top('.board-head')).toBeLessThanOrEqual(62);
});
