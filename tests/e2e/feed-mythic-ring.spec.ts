/**
 * W1461 — a mythic drop wears its weapon (owner 2026-12-06, of the Mythic drop row: "Can we make the symbol for this one more
 * dramatic and rare"): the weapon's art in a ring a slow mythic light travels around, on the gold row and its line.
 */
import { test, expect } from '@playwright/test';

test('the Mythic drop row and its line show the weapon in the mythic ring', async ({ page }) => {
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
      localStorage.setItem('hb_fa_seen_ts', String(Date.now()));
      localStorage.setItem('hb_friends_activity_cache_v1', JSON.stringify({ ts: Date.now(), events: evs }));
    } catch (_) { /* noop */ }
  }, [{ id: 'm1', alias: 'Mara', rankLabel: 'S I', eventType: 'mythic_drop', eventKey: 'nightfall_blade', eventLabel: 'found Nightfall',
        eventValue: null, rarity: null, createdAt: new Date(now - 14 * 60000).toISOString(), likes: 0, liked: false, likers: [], likedAt: null }]);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.getElementById('tab-social')!.click());
  await page.evaluate(() => (document.querySelector('[data-cm-pane="friends"]') as HTMLElement).click());
  await page.locator('.fa-dh').first().click();
  const row = page.locator('.fa-hunter--mythic').filter({ hasText: 'Mythic drop' });
  await expect(row.locator('.fa-hh .fa-myth--av img')).toHaveAttribute('src', 'assets/items/nightfall-blade-of-the-sovereign.webp');
  await row.locator('.fa-hh').click();
  await expect(row.locator('.fa-act .fa-myth--ico img')).toHaveAttribute('src', 'assets/items/nightfall-blade-of-the-sovereign.webp');
  await expect(row.locator('.fa-act .fa-c')).toHaveText('Nightfall');
});
