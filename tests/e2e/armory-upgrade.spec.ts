/**
 * Awakened — UPGRADE from the Armory (W1539).
 *
 * Owner 2026-12-12: "There has got to be a way to upgrade on this screen because 1 upgrade available takes me here upon
 * clicking it and then it should be a convenient way to upgrade from the second screenshot at the very least."
 * The Armory's build-detail sheet carries the card-detail sheet's RELIC LEVEL row (same states, its own button), and
 * opening the Armory from "N upgrades ready" makes the ready level marks pulse until tapped.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

type Cards = Record<string, Record<string, unknown>>;
const own = (count = 1, lvl = 0) => ({ count, discovered: true, first_acquired_date: '2026-11-01', upgrade_level: lvl });

async function boot(page: Page, o: { cards: Cards; souls: number; slots: (string | null)[] }) {
  await page.addInitScript(([cards, souls, slots]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#fa-coachmark-overlay{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__w1539')) return;
    sessionStorage.setItem('__w1539', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_dev_pdx_open', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_tour_items_v1', 'hb_equipment_build_migrated_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_inventory', JSON.stringify({ cards }));
    localStorage.setItem('hb_souls', JSON.stringify({ balance: souls, lastDailyBonusDate: null, totalEarned: souls, totalSpent: 0 }));
    localStorage.setItem('hb_hunter_build', JSON.stringify({ slots }));
  }, [o.cards, o.souls, o.slots] as [Cards, number, (string | null)[]]);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!(window as any).__relicAware);
}
const souls = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls') || '{}').balance);
const level = (page: Page, id: string) => page.evaluate((i) => (JSON.parse(localStorage.getItem('hb_inventory') || '{}').cards || {})[i].upgrade_level, id);
const gearPower = async (page: Page) => Number((await page.locator('#armory-gear-power').textContent() || '0').replace(/[^0-9]/g, ''));

// The Crown is an S-rank helm: its first level costs 3,200 souls, the second 6,400.
const CROWN = 'crown_of_eternal_night';
const SLOTS = [CROWN, null, null, null, null, null, null, null];

test.describe('W1539 — upgrade from the Armory', () => {
  test('"1 upgrade ready" → the mark pulses → slot → its sheet has UPGRADE → everything moves to LV 1', async ({ page }) => {
    await boot(page, { cards: { [CROWN]: own(1, 0) }, souls: 5000, slots: SLOTS });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await expect(page.locator('#archive-armory-cta-ready')).toHaveText('1 upgrade ready');
    await page.locator('#armory-open-btn').click();

    const mark = page.locator('#hunter-build-grid .gear-card__lv');
    await expect(mark).toHaveText('LV 0');
    await expect(mark).toHaveClass(/is-beckon/);
    const powerBefore = await gearPower(page);
    const bonusesBefore = await page.locator('#hunter-build-bonuses').innerText();

    // the slot (not the mark) → the picker → the worn relic → its build-detail sheet
    await page.locator('#hunter-build-grid [data-slot-index="0"] .gear-card__name').click();
    await expect(mark).not.toHaveClass(/is-beckon/);   // a tap is enough
    await page.locator('#build-picker-grid [data-card-id="' + CROWN + '"]').click();
    const sheet = page.locator('#build-detail-sheet');
    await expect(sheet).toBeVisible();
    const row = page.locator('#build-detail-upgrade');
    await expect(row).toBeVisible();
    await expect(row).toContainText('0 / 3');
    const btn = page.locator('#build-detail-upgrade-btn');
    await expect(btn).toBeEnabled();
    await expect(btn).toContainText('Upgrade');
    await expect(btn).toContainText('3,200');
    await expect(row.locator('.cdu-gain')).toContainText('Next:');
    if (process.env.W1539_SHOT) await page.screenshot({ path: process.env.W1539_SHOT });

    const soulsBefore = await souls(page);   // 5,000 plus any welcome bonus the boot paid
    await btn.click();
    expect(await level(page, CROWN)).toBe(1);
    expect(await souls(page)).toBe(soulsBefore - 3200);
    // the sheet redraws: LV 1, the next level is out of reach, so the same refusal as the card sheet
    await expect(sheet).toBeVisible();
    await expect(row).toContainText('1 / 3');
    await expect(btn).toBeDisabled();
    await expect(btn).toHaveClass(/cdu-btn--short/);
    await expect(row.locator('.cdu-gain')).toContainText('need ' + (6400 - (soulsBefore - 3200)).toLocaleString('en-US') + ' more');
    // the Armory behind it: the mark, Gear Power and the bonuses
    await expect(mark).toHaveText('LV 1');
    await expect(mark).not.toHaveClass(/is-up/);
    expect(await gearPower(page)).toBeGreaterThan(powerBefore);
    expect(await page.locator('#hunter-build-bonuses').innerText()).not.toBe(bonusesBefore);
    // the Items row and the tab dot
    await expect(page.locator('#archive-armory-cta-ready')).toBeHidden();
    await expect(page.locator('#tab-items-badge')).toBeHidden();
  });

  test('a maxed relic shows MAX LEVEL in its Armory sheet; no "ready" row means no pulse', async ({ page }) => {
    await boot(page, { cards: { mantle_of_the_sovereign: own(1, 3) }, souls: 50000, slots: [null, null, null, null, 'mantle_of_the_sovereign', null, null, null] });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await expect(page.locator('#archive-armory-cta-ready')).toBeHidden();
    await page.locator('#armory-open-btn').click();
    await expect(page.locator('#hunter-build-grid .is-beckon')).toHaveCount(0);
    await page.locator('#hunter-build-grid [data-slot-index="4"] .gear-card__name').click();
    await page.locator('#build-picker-grid [data-card-id="mantle_of_the_sovereign"]').click();
    await expect(page.locator('#build-detail-upgrade')).toContainText('3 / 3');
    await expect(page.locator('#build-detail-upgrade-btn')).toHaveText('Max level');
    await expect(page.locator('#build-detail-upgrade-btn')).toBeDisabled();
  });

  test('after a close, opening the Armory from the row again brings the pulse back', async ({ page }) => {
    await boot(page, { cards: { [CROWN]: own(1, 0) }, souls: 5000, slots: SLOTS });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await page.locator('#armory-open-btn').click();
    await expect(page.locator('#hunter-build-grid .gear-card__lv')).toHaveClass(/is-beckon/);
    await page.locator('#equipment-close').click();
    await page.locator('#armory-open-btn').click();
    await expect(page.locator('#hunter-build-grid .gear-card__lv')).toHaveClass(/is-beckon/);
  });
});
