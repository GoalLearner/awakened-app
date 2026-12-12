/**
 * Awakened — the card and the kill posts keep what they owe (W1532).
 *
 * 2026-12-11: a new hunter's card sat at sign-up for a whole night and none of her kills reached the friends feed.
 * Her phone made one attempt for each after her kills, could not reach the server, and nothing tried again (the
 * kill posts lived in memory and a failed batch was dropped; the card waited for her next XP gain). Now:
 *   - an unsent kill post waits in localStorage and goes out on the next launch, return to the app, or reconnect;
 *   - a post the server refuses is dropped (it would block every post behind it), one it could not answer waits;
 *   - a card change not yet on the server goes out when the hunter comes back to the app;
 *   - both requests give up after 20 s instead of hanging, so the next try can run.
 * Every backend call is answered here: nothing reaches the live server.
 */
import { test, expect, Page } from '@playwright/test';

const BACKEND = 'https://awakened-backend.richmondcampano93.workers.dev/**';
const PENDING = 'hb_pae_pending_v1', DIRTY = 'hb_prs_dirty_v1';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function answerBackend(page: Page, posts: string[][] = [], hang?: RegExp) {
  await page.route(BACKEND, async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: CORS }); return; }
    if (hang && hang.test(req.url())) {
      await new Promise((r) => setTimeout(r, 25_000));
      try { await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true}' }); } catch (_) { /* page gone */ }
      return;
    }
    if (/\/v1\/users\/me\/public-achievement-events/.test(req.url()) && req.method() === 'POST') {
      try { posts.push((JSON.parse(req.postData() || '{}').events || []).map((e: any) => e.clientEventId)); } catch (_) { /* noop */ }
    }
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true}' });
  });
}

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) {
        const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s);
      }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__pr')) return; sessionStorage.setItem('__pr', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}

const kill = (id: string) => ({
  eventType: 'boss_kill', eventKey: 'the_steel_wolf', eventLabel: 'defeated The Steel Wolf', eventValue: 1, rarity: 'E',
  clientEventId: id, clientCreatedAt: new Date().toISOString(),
});
const pending = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').map((e: any) => e.clientEventId), PENDING);

test.describe('The card and the kill posts keep what they owe (W1532)', () => {
  test('a kill post that cannot be sent waits on the phone and goes out on the next launch', async ({ page }) => {
    test.setTimeout(90_000);
    const posts: string[][] = [];
    await answerBackend(page, posts);
    await boot(page);
    await page.evaluate((ev) => {
      const A = (window as any).Auth;
      A.getCurrentUser = () => ({ jwt: 'e2e', alias: 'e2e' });
      A.submitPublicAchievementEvents = async () => { (window as any).__tries = ((window as any).__tries || 0) + 1; return { ok: false, code: 'NETWORK' }; };
      (window as any).__queuePublicAchievementEvent(ev);
    }, kill('boss_kill:e2e-1'));
    await expect.poll(() => page.evaluate(() => (window as any).__tries || 0), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await pending(page)).toEqual(['boss_kill:e2e-1']);          // not dropped: it waits on the phone
    expect(posts).toEqual([]);
    // the app closes; next launch is signed in (every call answered above) and sends it on its own
    await page.evaluate(() => localStorage.setItem('hb_user', JSON.stringify({ sub: 'e2e-sub', jwt: 'e2e-not-a-real-token', jwt_expires_at: Date.now() + 60 * 86400000, userId: 'e2e-user', alias: 'e2e' })));
    await page.reload();
    await expect.poll(() => posts.flat(), { timeout: 30_000 }).toContain('boss_kill:e2e-1');
    await expect.poll(() => pending(page), { timeout: 10_000 }).toEqual([]);
  });

  test('a post the server could not answer waits; one it refuses is dropped', async ({ page }) => {
    test.setTimeout(60_000);
    await answerBackend(page);
    await boot(page);
    await page.evaluate((ev) => {
      const A = (window as any).Auth, W = window as any;
      W.__answers = [{ ok: false, code: 'RATE_LIMITED', status: 429 }, { ok: false, code: 'INVALID_EVENT_LABEL', status: 400 }];
      A.getCurrentUser = () => ({ jwt: 'e2e', alias: 'e2e' });
      A.submitPublicAchievementEvents = async () => { W.__tries = (W.__tries || 0) + 1; return W.__answers.shift() || { ok: true }; };
      W.__queuePublicAchievementEvent(ev);
    }, kill('boss_kill:e2e-2'));
    await expect.poll(() => page.evaluate(() => (window as any).__tries || 0), { timeout: 15_000 }).toBe(1);
    expect(await pending(page)).toEqual(['boss_kill:e2e-2']);          // slowed down: it waits
    await page.evaluate(() => (window as any).__publicResume('e2e'));   // back in the app
    await expect.poll(() => page.evaluate(() => (window as any).__tries || 0), { timeout: 10_000 }).toBe(2);
    await expect.poll(() => pending(page), { timeout: 5_000 }).toEqual([]);   // refused: dropped, never blocks the rest
  });

  test('a card change that cannot be sent goes out when the hunter comes back', async ({ page }) => {
    test.setTimeout(60_000);
    await answerBackend(page);
    await boot(page);
    await page.evaluate(() => {
      const A = (window as any).Auth, W = window as any;
      A.getCurrentUser = () => ({ jwt: 'e2e', alias: 'e2e' });
      A.submitPublicProfileSummary = async (p: unknown) => {
        if (!W.__online) { W.__fails = (W.__fails || 0) + 1; return { ok: false, code: 'NETWORK' }; }
        W.__sent = p; return { ok: true };
      };
      W.__maybeSubmitPublicRankSummary('e2e');
    });
    await expect.poll(() => page.evaluate(() => (window as any).__fails || 0), { timeout: 15_000 }).toBeGreaterThan(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), DIRTY)).toBe('1');   // owed
    await page.evaluate(() => { (window as any).__online = true; document.dispatchEvent(new Event('visibilitychange')); });
    await expect.poll(() => page.evaluate(() => !!(window as any).__sent), { timeout: 15_000 }).toBe(true);
    expect(await page.evaluate((k) => localStorage.getItem(k), DIRTY)).toBeNull();   // the server has it
  });

  test('a card request the phone never hears back from gives up after 20 seconds', async ({ page }) => {
    test.setTimeout(90_000);
    await answerBackend(page, [], /\/v1\/users\/me\/public-profile-summary/);
    await boot(page);
    const r = await page.evaluate(async () => {
      localStorage.setItem('hb_user', JSON.stringify({ sub: 'e2e-sub', jwt: 'e2e-not-a-real-token', jwt_expires_at: Date.now() + 60 * 86400000, userId: 'e2e-user', alias: 'e2e' }));
      const t0 = Date.now();
      const res = await (window as any).Auth.submitPublicProfileSummary({ rankLabel: 'E III' });
      localStorage.removeItem('hb_user');
      return { code: res && res.code, ms: Date.now() - t0 };
    });
    expect(r.code).toBe('NETWORK');
    expect(r.ms).toBeGreaterThan(19_000);
    expect(r.ms).toBeLessThan(24_000);
  });
});
