/**
 * Awakened -- a drop says what it is (W1366).
 *
 * Owner 2026-11-30: "It would be nice to know the rank of the items looted as well in drop history...also idk what found
 * anvilrest curiass is". Drop History carries each relic's rank; a drop in your own activity reads
 * "looted <item> <rank> from <boss>".
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 } });
const L = (id: string, rarity: string, slot: string, from: string, m: number, extra: Record<string, unknown> = {}) => ({ id: 'd' + m, m, cardId: id, rarity, slot, source: 'coop', sourceLabel: from, wasFirst: true, wasCapped: false, soldFor: 0, seen: true, ...extra });
const COMMON = 'cinderplate_harness';
const LEDGER = [
  L(COMMON, 'common', 'body', 'The Twin Maw', 5, { wasFirst: false, wasCapped: true, soldFor: 10 }),
  L('crown_of_eternal_night', 'ultra_rare', 'helm', 'Erebus, the Shadow Sovereign', 20),
  L('the_wardens_vigil', 'ultra_rare', 'body', 'The Gaunt Wardens', 30, { wasFirst: false }),
  L('anvilrest_cuirass', 'rare', 'body', 'The Cloven Titan', 40),
  L('gone_relic', 'rare', 'ring', 'The Twin Maw', 50, { cardName: 'A Relic No Longer Made' }),
];
const FEED = [
  { m: 20, type: 'ultra_rare_drop', payload: { cardId: 'crown_of_eternal_night', cardName: 'Crown of Eternal Night' } },
  { m: 40, type: 'card_drop', payload: { cardId: 'anvilrest_cuirass', cardName: 'Anvilrest Cuirass', rarity: 'rare', sourceBoss: 'the_unbroken_anvil', sourceBossName: 'The Cloven Titan' } },
  { m: 41, type: 'card_drop', payload: { cardName: 'Forgewarden Gauntlets', rarity: 'rare', sourceBoss: 'the_unbroken_anvil' } },
  { m: 42, type: 'card_drop', payload: { cardName: 'A Relic No Longer Made', rarity: 'rare' } },
  { m: 43, type: 'card_drop', payload: { cardName: '<img src=x onerror="window.__x=1">', rarity: 'common', sourceBossName: '<b>x</b>' } },
];
async function boot(page: Page) {
  await page.addInitScript(([ledger, feed]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_notif_perm_requested'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    const now = Date.now();
    localStorage.setItem('hb_drop_ledger', JSON.stringify((ledger as any[]).map((x) => ({ ...x, ts: now - x.m * 1000 }))));
    localStorage.setItem('hb_guild_activity', JSON.stringify((feed as any[]).map((x) => ({ ...x, ts: now - x.m * 1000 }))));
  }, [LEDGER, FEED]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).renderGuildActivity && !!(window as any).Drops && !!(window as any).openDropLedger);
}
const tier = (page: Page, id: string) => page.evaluate((i) => String((window as any).Drops.CARDS[i].tier), id);

test('Drop History: every relic wears its rank on its art; one no longer made wears none', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => (window as any).openDropLedger());
  const row = (id: string) => page.locator('.dh-row[data-drop-card="' + id + '"]');
  for (const id of [COMMON, 'crown_of_eternal_night', 'the_wardens_vigil', 'anvilrest_cuirass']) await expect(row(id).locator('.dh-art .dh-tier')).toHaveText(await tier(page, id));
  await expect(row('crown_of_eternal_night').locator('.dh-tier')).toHaveText('S');
  await expect(row('gone_relic').locator('.dh-tier')).toHaveCount(0);
  await expect(row('gone_relic')).toContainText('A Relic No Longer Made');
  const inside = await row('crown_of_eternal_night').evaluate((r) => { const a = r.querySelector('.dh-art')!.getBoundingClientRect(), t = r.querySelector('.dh-tier')!.getBoundingClientRect(); return t.left >= a.left && t.right <= a.right && t.bottom <= a.bottom && t.top >= a.top; });
  expect(inside).toBe(true);
});

test('your activity: looted, the item, its rank, the boss that dropped it; never "found", never markup', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    document.getElementById('tab-social')!.click();
    (document.querySelector('[data-cm-pane="friends"]') as HTMLElement).click();
    document.getElementById('guildhall-filter-hunter')!.click();
  });
  await expect(page.locator('.guildhall-activity-row').first()).toBeVisible();
  const rows = await page.evaluate(() => [].map.call(document.querySelectorAll('.guildhall-activity-row .guildhall-activity-text'), (e: any) => e.textContent.replace(/\s+/g, ' ').trim()) as string[]);
  const a = await tier(page, 'anvilrest_cuirass'), f = await tier(page, 'forgewarden_gauntlets');
  expect(rows).toContain('You looted Crown of Eternal Night S from Erebus, the Shadow Sovereign');   // the boss comes from the drop history
  expect(rows).toContain('You looted Anvilrest Cuirass ' + a + ' from The Cloven Titan');              // the boss that dropped it, not its home boss
  expect(rows).toContain('You looted Forgewarden Gauntlets ' + f + ' from The Unbroken Anvil');        // an older entry: no id, no boss name
  expect(rows).toContain('You looted A Relic No Longer Made');
  expect(rows).toContain('You looted <img src=x onerror="window.__x=1"> from <b>x</b>');
  expect(rows.join(' ')).not.toContain(' found ');
  expect(await page.evaluate(() => (window as any).__x)).toBeUndefined();
});
