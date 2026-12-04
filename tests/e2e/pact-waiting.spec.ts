/**
 * Awakened -- a pending pact says who it waits on (W1438).
 *
 * Owner 2026-12-03, his Pacts sheet showing Julius's and Ricin's Threefold Court pacts still waiting on his answer (Julius
 * had been told only "You already have this hunt with RenDIESEL"): "I didn't know that we are waiting for rendiesel's
 * response. This needs to be known to us".
 * - The Co-op tab carries the count of pacts waiting on your answer, until you answer them.
 * - The Pacts entry reads "2 waiting on you", or "Waiting on james" for a pact you sent.
 * - Closing the oldest summons no longer hides every summons after it.
 * - The picker says why a friend is faded: their pact waits on you, or yours waits on them.
 * W1442 (owner 2026-12-03, 11:00 PM PST: "That 2 notification should only appear on the hunter that is yet to answer"):
 * - An invite you cannot accept (you already joined this boss's hunt with one of its hunters) is not counted as waiting on you.
 * HF_SHOTS=<dir> saves phone-size screenshots for the owner.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 } });
const SHOTS = process.env.HF_SHOTS || '';
const ME = 'me-1';
const pact = (id: string, boss: string, rank: string, from: string, to: string, mine: 'challenger' | 'partner') => ({
  id, boss_id: boss, boss_rank: rank, status: 'pending', role: mine, goal_steps: 12000, window_hours: 24, created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
  challenger: { user_id: mine === 'challenger' ? ME : 'u-' + from, alias: from, joined: true }, partner: { user_id: mine === 'partner' ? ME : 'u-' + to, alias: to, joined: false },
  viewer_joined: mine === 'challenger', my_joined: mine === 'challenger',
});
async function boot(page: Page, list: unknown[], friends: unknown[], closed: string[] = [], me = '') {
  await page.addInitScript(([list, friends, closed, me]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,.fa-coach,[class*=coachmark]{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_first_completion_bonus_v1',
      'hb_notif_perm_requested', 'hb_fm_pointer_seen', 'hb_healthkit_prompted', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: 5000, totalEarned: 5000, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    if ((closed as string[]).length) localStorage.setItem('hb_coop_invite_dismissed', JSON.stringify(closed));
    // the co-op list and friends answer from here before app.js asks (the boot poll is the one that paints the tab)
    let A: any;
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return A; }, set(v) { A = v; try { v.coopBossList = async () => ({ ok: true, instances: list }); v.fetchFriends = async () => ({ ok: true, friends }); if (me) v.getBackendUserId = () => me; } catch (_) {} } });
  }, [list, friends, closed, me] as [unknown[], unknown[], string[], string]);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).openCoopSheet === 'function');
}
// the picker, opened through the sheet's own action handler (a sheet holding a pact has no RECRUIT button)
async function picker(page: Page, boss: string) {
  await page.evaluate((b) => (window as any).openCoopSheet(b), boss);
  await expect(page.locator('[data-coop-action]').first()).toBeAttached();
  await page.evaluate(() => { const any = document.querySelector('[data-coop-action]') as HTMLElement; const x = document.createElement('button'); x.setAttribute('data-coop-action', 'invite'); any.parentElement!.appendChild(x); x.click(); });
  await expect(page.locator('.coop-friend').first()).toBeVisible();
  return page.locator('.coop-friend').allTextContents();
}
const FRIENDS = [
  { user_id: 'u-julius', alias: 'julius', rankTier: 'C' }, { user_id: 'u-Ricin', alias: 'Ricin', rankTier: 'B' },
  { user_id: 'u-james', alias: 'james', rankTier: 'A' }, { user_id: 'u-Lynne', alias: 'Lynne', rankTier: 'B' },
];

test('the hunter a pact waits on: a count on the Co-op tab, "waiting on you", a summons for every pact', async ({ page }) => {
  // Julius's summons was closed once: Ricin's still comes up
  await boot(page, [
    pact('a', 'the_threefold_court', 'C', 'julius', 'RenDIESEL', 'partner'),
    pact('b', 'the_threefold_court', 'C', 'Ricin', 'RenDIESEL', 'partner'),
    pact('c', 'the_trinity_colossus', 'A', 'RenDIESEL', 'james', 'challenger'),
  ], FRIENDS, ['a']);
  const badge = page.locator('#tab-quests-badge');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText('2');   // the two pacts waiting on you; the one you sent waits on james
  await expect(page.locator('#tab-quests')).toHaveAttribute('aria-label', 'Co-op, 2 pacts wait on your answer');
  await expect(page.locator('#coop-invite-banner')).toHaveAttribute('data-coop-id', 'b');
  await page.evaluate(() => { const b = document.getElementById('coop-invite-banner'); if (b) b.remove(); document.getElementById('tab-quests')!.click(); });
  await expect(page.locator('#pacts-entry .pe-standing')).toHaveText('2 waiting on you');
  await expect(page.locator('#pacts-entry .pe-count')).toHaveText('2');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/pact-waiting-coop-tab.png' });
  expect(await picker(page, 'the_threefold_court')).toEqual([
    'juliusCjulius’s pact is waiting on you. Answer it in The Pacts.',
    'ricinBricin’s pact is waiting on you. Answer it in The Pacts.',
    'jamesA+',
    'lynneB+',
  ]);
});

test('the hunter who sent it: "Waiting on rendiesel", and the picker says the pact waits on them', async ({ page }) => {
  await boot(page, [pact('a', 'the_threefold_court', 'C', 'julius', 'RenDIESEL', 'challenger')],
    [{ user_id: 'u-RenDIESEL', alias: 'RenDIESEL', rankTier: 'A' }, { user_id: 'u-Ricin', alias: 'Ricin', rankTier: 'B' }]);
  await page.evaluate(() => document.getElementById('tab-quests')!.click());
  await expect(page.locator('#pacts-entry .pe-standing')).toHaveText('Waiting on rendiesel');
  await expect(page.locator('#pacts-entry .pe-count')).toHaveCount(0);
  await expect(page.locator('#tab-quests-badge')).toBeHidden();   // nothing waits on Julius
  expect(await picker(page, 'the_threefold_court')).toEqual(['rendieselAWaiting for rendiesel to accept.', 'ricinB+']);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/pact-waiting-picker.png' });
});

test('nothing pending: no count on the Co-op tab', async ({ page }) => {
  await boot(page, [], FRIENDS);
  await page.evaluate(() => document.getElementById('tab-quests')!.click());
  await expect(page.locator('#pacts-entry .pe-standing')).toHaveText('No active pacts');
  await expect(page.locator('#tab-quests-badge')).toBeHidden();
});

// W1442 — the server's party roster: the summoner, RenDIESEL, and me (joined or not)
const trio = (id: string, boss: string, rank: string, from: string, meJoined: boolean) => ({
  id, boss_id: boss, boss_rank: rank, status: 'pending', role: 'ally', goal_steps: 12000, window_hours: 24, created_at: new Date(Date.now() - 86400000).toISOString(),
  party: [
    { user_id: 'u-' + from, alias: from, role: 'challenger', joined: true },
    { user_id: 'u-RenDIESEL', alias: 'RenDIESEL', role: 'ally', joined: false },
    { user_id: ME, alias: 'Richie', role: 'ally', joined: meJoined },
  ],
});

test('W1442 — two summons of the same boss, neither answered: both can be answered, so both count', async ({ page }) => {
  await boot(page, [trio('a', 'the_threefold_court', 'C', 'julius', false), trio('b', 'the_threefold_court', 'C', 'Ricin', false)], FRIENDS, [], ME);
  await expect(page.locator('#tab-quests-badge')).toHaveText('2');
});

test('W1442 — answered one: the other summons of that boss with RenDIESEL is not counted, one on another boss still is', async ({ page }) => {
  await boot(page, [
    trio('a', 'the_threefold_court', 'C', 'julius', true),      // answered: in the hunt, waiting on RenDIESEL
    trio('b', 'the_threefold_court', 'C', 'Ricin', false),      // the same boss with RenDIESEL: cannot be accepted
    trio('c', 'the_trinity_colossus', 'A', 'Ricin', false),     // another boss: still waits on you
  ], FRIENDS, [], ME);
  const badge = page.locator('#tab-quests-badge');
  await expect(badge).toHaveText('1');
  await expect(page.locator('#tab-quests')).toHaveAttribute('aria-label', 'Co-op, 1 pact waits on your answer');
  await expect(page.locator('#coop-invite-banner')).toHaveAttribute('data-coop-id', 'c');
  await page.evaluate(() => { const b = document.getElementById('coop-invite-banner'); if (b) b.remove(); document.getElementById('tab-quests')!.click(); });
  await expect(page.locator('#pacts-entry .pe-standing')).toHaveText('1 waiting on you');
  await expect(page.locator('#pacts-entry .pe-count')).toHaveText('1');
});

test('W1442 — answered the only one you can: no count, the Pacts entry says who it waits on', async ({ page }) => {
  await boot(page, [trio('a', 'the_threefold_court', 'C', 'julius', true), trio('b', 'the_threefold_court', 'C', 'Ricin', false)], FRIENDS, [], ME);
  await page.evaluate(() => document.getElementById('tab-quests')!.click());
  await expect(page.locator('#pacts-entry .pe-standing')).toHaveText('Waiting on rendiesel');
  await expect(page.locator('#tab-quests-badge')).toBeHidden();
  await expect(page.locator('#coop-invite-banner')).toHaveCount(0);
});
