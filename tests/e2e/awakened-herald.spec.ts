/**
 * Awakened — the whole server hears a floor 100 finish (W1459), client side.
 *
 * Owner 2026-12-06: "The entire server needs to know when a user defeats floor 100. Galilea became the third
 * awakened and the community server needs to know". The server posts "became the Third Awakened" to every
 * hunter's feed and pushes it (backend lib/awakened-herald.ts); the app shows that post in mythic gold at the
 * top of the hunter's Milestones, and the first open after a finish shows one screen naming the hunter.
 */
import { test, expect, type Page } from '@playwright/test';

const HOUR = 3600 * 1000;
test.use({ deviceScaleFactor: 3 });

async function boot(page: Page, hall: { top: unknown[] } | null, seen?: number[]) {
  await page.addInitScript(([hallJson, seenJson]) => {
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      if (seenJson) localStorage.setItem('hb_awakened_herald_seen', seenJson as string);
      (window as any).__heraldHall = hallJson ? JSON.parse(hallJson as string) : null;
      (window as any).__heraldCalls = { hall: 0, profile: [] as string[] };
    } catch (_) { /* noop */ }
  }, [hall ? JSON.stringify(hall) : '', seen ? JSON.stringify(seen) : ''] as const);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__herald && !!(window as any).Auth);
  await page.evaluate(() => {
    const w = window as any;
    w.Auth.fetchHall = async () => { w.__heraldCalls.hall++; return w.__heraldHall ? Object.assign({ ok: true }, w.__heraldHall) : { ok: false }; };
    w.Auth.fetchPublicProfile = async (alias: string) => { w.__heraldCalls.profile.push(alias); return { ok: true, avatarId: 'avatar-skin-thirdblade.png' }; };
  });
}

test('the feed reads "became the Third Awakened" in mythic gold, first among the Milestones', async ({ page }) => {
  await boot(page, null);
  await page.waitForFunction(() => !!(window as any).__fa && typeof (window as any).__fa.parts === 'function');
  const r = await page.evaluate(() => {
    const fa = (window as any).__fa;
    return {
      parts: fa.parts({ eventType: 'awakened_summit', eventLabel: 'became the Third Awakened' }),
      icon: fa.icon('awakened_summit'),
    };
  });
  expect(r.parts).toMatchObject({ prefix: 'became the ', target: 'Third Awakened', suffix: '', cls: 'mythic' });
  expect(r.icon).toEqual(['♛', 'mythic']);
});

test('a new finish this week: one screen names the hunter, once; your own and old finishes never show', async ({ page }) => {
  const now = Date.now();
  await boot(page, { top: [
    { ordinal: 1, alias: 'Ricin', finishedAtMs: now - 40 * 24 * HOUR, you: false },
    { ordinal: 2, alias: 'Richie', finishedAtMs: now - 28 * 24 * HOUR, you: true },
    { ordinal: 3, alias: 'Galilea', finishedAtMs: now - 14 * HOUR, you: false },
  ] });
  await page.waitForFunction(() => { const e = document.getElementById('awakened-splash'); return !e || e.offsetParent === null || getComputedStyle(e).opacity === '0'; }, null, { timeout: 20000 });
  await page.evaluate(() => (window as any).__herald.tick(true));
  const sheet = page.locator('#awk-herald');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.awk-herald-name')).toHaveText(/galilea/i);
  await expect(sheet.locator('.awk-herald-title')).toHaveText('is the Third Awakened');
  await expect(sheet.locator('.awk-herald-line')).toHaveText('Cleared floor 100 of the Ascent. Only 3 hunters ever have.');
  await expect(sheet.locator('.awk-herald-med img')).toHaveAttribute('src', 'assets/busts/avatar-skin-thirdblade-bust.webp');
  expect(await page.evaluate(() => (window as any).__heraldCalls.profile)).toEqual(['Galilea']);
  await page.screenshot({ path: 'test-results/awakened-herald.png' });
  await sheet.locator('.awk-herald-btn').click();
  await expect(sheet).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__herald.seen())).toEqual([3]);
  // the next look finds nothing new
  await page.evaluate(() => (window as any).__herald.tick(true));
  await page.waitForTimeout(400);
  await expect(page.locator('#awk-herald')).toHaveCount(0);
});

test('already seen, or only your own finish: no screen', async ({ page }) => {
  const now = Date.now();
  await boot(page, { top: [
    { ordinal: 3, alias: 'Galilea', finishedAtMs: now - 2 * HOUR, you: false },
    { ordinal: 4, alias: 'Me', finishedAtMs: now - 1 * HOUR, you: true },
  ] }, [3]);
  await page.evaluate(() => (window as any).__herald.tick(true));
  await page.waitForTimeout(600);
  await expect(page.locator('#awk-herald')).toHaveCount(0);
});

test('two new finishes at once: only the newest shows, both count as seen', async ({ page }) => {
  const now = Date.now();
  await boot(page, { top: [
    { ordinal: 3, alias: 'Galilea', finishedAtMs: now - 30 * HOUR, you: false },
    { ordinal: 4, alias: 'Ren', finishedAtMs: now - 3 * HOUR, you: false },
  ] });
  await page.evaluate(() => (window as any).__herald.tick(true));
  await expect(page.locator('#awk-herald .awk-herald-title')).toHaveText('is the Fourth Awakened');
  expect((await page.evaluate(() => (window as any).__herald.seen())).sort()).toEqual([3, 4]);
});

// W1460 — owner 2026-12-06, of the post in Hunter Activity: "The symbol before can improve"
test('in Hunter Activity the post wears the First Awakened\'s face, and the title reads in gold', async ({ page }) => {
  const now = Date.now();
  await page.addInitScript((evs) => {
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      const d = new Date();
      const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('hb_fri_banner_' + ymd, '1'); localStorage.setItem('hb_fri_banner_' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()), '1');
      localStorage.setItem('hb_daily_insight_last_shown', ymd);
      localStorage.setItem('hb_awakened_herald_seen', '[3]');
      localStorage.setItem('hb_fa_seen_ts', String(Date.now()));
      localStorage.setItem('hb_friends_activity_cache_v1', JSON.stringify({ ts: Date.now(), events: evs }));
    } catch (_) { /* noop */ }
  }, [{ id: 'aw3', alias: 'Galilea', rankLabel: 'S I', eventType: 'awakened_summit', eventKey: 'awakened:3', eventLabel: 'became the Third Awakened',
        eventValue: 3, rarity: null, createdAt: new Date(now - 3 * 60000).toISOString(), likes: 0, liked: false, likers: [], likedAt: null }]);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.getElementById('tab-social')!.click());
  await page.evaluate(() => (document.querySelector('[data-cm-pane="friends"]') as HTMLElement).click());
  await page.locator('.fa-dh').first().click();
  const gal = page.locator('.fa-hunter').filter({ hasText: /galilea/i });
  await gal.locator('.fa-hh').click();
  const act = gal.locator('.fa-act').first();
  await expect(act.locator('.fa-ico--summit img')).toHaveAttribute('src', 'assets/coach/first-awakened-idle.png');
  await expect(act.locator('.fa-act-txt')).toContainText('became the Third Awakened');
  await expect(act.locator('.fa-c')).toHaveClass(/fa-c--my/);
  await act.screenshot({ path: 'test-results/awakened-feed-row.png' });
});
