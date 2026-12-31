/**
 * Awakened — relic awareness + mythic weapons at max (W1427).
 *
 * Owner 2026-12-02: "many users don't know that they can buy/sell items" and "Users don't know that you can upgrade your
 * weapons/armor". He picked all four previews on 2026-12-03 ("Build all four"):
 *   1) worn relics whose next level is affordable: "N upgrades ready" on the Armory row, a level mark on every Armory
 *      card (gold arrow = affordable, opens the relic's sheet), a dot on the Items tab until the Armory is opened;
 *   2) a duplicate drop can be sold from the hunt result (single screen and the tally);
 *   3) a Spares row sells every copy past the first in one confirm;
 *   4) a missing set piece in the Armory shows its price and opens the purchase sheet.
 * Same day: "I also want to have the mythic weapons already fully upgraded with their special attack already locked
 * in...instead of having to pay for upgrades on those weapons". Paid levels come back once.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });

type Cards = Record<string, Record<string, unknown>>;
const own = (count = 1, lvl = 0, extra: Record<string, unknown> = {}) => ({ count, discovered: true, first_acquired_date: '2026-11-01', upgrade_level: lvl, ...extra });
const NO_SLOTS = [null, null, null, null, null, null, null, null] as (string | null)[];

async function boot(page: Page, o: { cards?: Cards; souls?: number; slots?: (string | null)[]; keep?: boolean } = {}) {
  await page.addInitScript(([cards, souls, slots]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#fa-coachmark-overlay{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__w1427')) return;
    sessionStorage.setItem('__w1427', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_dev_pdx_open', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_tour_items_v1', 'hb_equipment_build_migrated_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    if (cards) localStorage.setItem('hb_inventory', JSON.stringify({ cards }));
    if (souls != null) localStorage.setItem('hb_souls', JSON.stringify({ balance: souls, lastDailyBonusDate: null, totalEarned: souls, totalSpent: 0 }));
    if (slots) localStorage.setItem('hb_hunter_build', JSON.stringify({ slots }));
  }, [o.cards || null, o.souls == null ? null : o.souls, o.slots || null] as [Cards | null, number | null, (string | null)[] | null]);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => !!(window as any).__relicAware && !!(window as any).Drops);
}
const inv = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_inventory') || '{}').cards || {});
const souls = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls') || '{}').balance);
const ledger = (page: Page, ref: string) => page.evaluate((r) => (JSON.parse(localStorage.getItem('hb_souls_ledger') || '[]') as any[]).filter((x) => x.ref_id === r).reduce((a, x) => a + (Number(x.delta) || Number(x.amount) || 0), 0), ref);

test.describe('W1427 — mythic weapons come fully upgraded', () => {
  test('a mythic weapon is at max with its special attack on; paid levels come back once; the Signet too (W1435)', async ({ page }) => {
    await boot(page, { cards: { nightfall_blade: own(1, 2), sunbreaker_mantle: own(1, 0), signet_of_the_second_awakened: own(1, 1) }, souls: 500 });
    await page.waitForFunction(() => { const c = (JSON.parse(localStorage.getItem('hb_inventory') || '{}').cards || {}).nightfall_blade; return !!c && c.mythic_max === 1; }, null, { timeout: 15_000 });   // the boot pass runs after load (as W1174's)
    const c = await inv(page);
    expect(c.nightfall_blade.upgrade_level).toBe(3);
    expect(c.nightfall_blade.mythic_max).toBe(1);
    expect(c.sunbreaker_mantle.upgrade_level).toBe(3);
    const r = await page.evaluate(() => { const w = window as any; return { nf: w.canUpgradeRelic('nightfall_blade'), rv: w.canUpgradeRelic('sunbreaker_mantle'), vb: w.canUpgradeRelic('vigil_bow'), sig: w.canUpgradeRelic('signet_of_the_second_awakened') }; });
    expect(r.nf.reason).toBe('maxed');
    expect(r.rv.reason).toBe('maxed');
    expect(r.sig.reason).toBe('maxed');   // W1435: every mythic comes fully upgraded, the Signet too
    expect(c.signet_of_the_second_awakened.upgrade_level).toBe(3);
    // Nightfall's two paid levels (S: 3,200 + 6,400) come back; Sunbreaker had none.
    expect(await ledger(page, 'nightfall_blade')).toBe(9600);
    expect(await ledger(page, 'sunbreaker_mantle')).toBe(0);
    expect(await ledger(page, 'signet_of_the_second_awakened')).toBe(3200);   // its one paid level (S: 3,200) comes back
    // Running it again pays nothing.
    const before = await souls(page);
    expect(await page.evaluate(() => (window as any).__mythicWeaponMax())).toBe(0);
    expect(await souls(page)).toBe(before);
  });

  test("the relic sheet shows the weapon at max with its special attack unlocked, no UPGRADE", async ({ page }) => {
    await boot(page, { cards: { vigil_bow: own(1, 0) }, souls: 200000 });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await page.locator('.pokedex-card[data-card-id="vigil_bow"]').first().click();
    const box = page.locator('#carddetail-upgrade');
    await expect(box).toBeVisible();
    await expect(box).toContainText('3 / 3');
    await expect(box).toContainText('Special attack unlocked');
    await expect(page.locator('#carddetail-upgrade-btn')).toHaveText('Max level');
  });
});

test.describe('W1427 — relic awareness', () => {
  const SLOTS = ['crown_of_eternal_night', null, null, null, null, null, null, null];

  test('1) an affordable upgrade: dot on Items, "1 upgrade ready", a gold mark that opens the sheet; the Armory clears the dot', async ({ page }) => {
    await boot(page, { cards: { crown_of_eternal_night: own(1, 0) }, souls: 5000, slots: SLOTS });
    const dot = page.locator('#tab-items-badge');
    await expect(dot).toBeVisible();
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await expect(dot).toBeHidden();   // not on the tab you are on
    await expect(page.locator('#archive-armory-cta-ready')).toHaveText('1 upgrade ready');
    await page.locator('#armory-open-btn').click();
    const mark = page.locator('#hunter-build-grid .gear-card__lv');
    await expect(mark).toHaveText('LV 0');
    await expect(mark).toHaveClass(/is-up/);
    await mark.click();
    await expect(page.locator('#carddetail-overlay')).toBeVisible();
    await expect(page.locator('#carddetail-name')).toHaveText(/Crown of Eternal Night/);
    await expect(page.locator('#carddetail-upgrade-btn')).toContainText('Upgrade');
    // Seen: the dot stays gone on another tab until something new is affordable.
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_upg_seen_v1') || '[]'))).toEqual(['crown_of_eternal_night:0']);
  });

  test('1) short of souls: a plain level mark, no count, no dot; a maxed relic reads MAX', async ({ page }) => {
    await boot(page, { cards: { crown_of_eternal_night: own(1, 1), mantle_of_the_sovereign: own(1, 3) }, souls: 100, slots: ['crown_of_eternal_night', null, null, null, 'mantle_of_the_sovereign', null, null, null] });
    await expect(page.locator('#tab-items-badge')).toBeHidden();
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await expect(page.locator('#archive-armory-cta-ready')).toBeHidden();
    await page.locator('#armory-open-btn').click();
    expect(await page.locator('#hunter-build-grid .gear-card__lv').evaluateAll((l) => l.map((x) => x.className.replace('gear-card__lv', '').trim() + ':' + x.textContent))).toEqual([':LV 1', 'is-max:MAX']);
  });

  test('2) a duplicate drop: SELL on the result, the copy goes, the souls count in', async ({ page }) => {
    await boot(page, { cards: { pendant_of_the_wakeful: own(3) }, souls: 0 });
    const price = await page.evaluate(() => (window as any).canSellRelic('pendant_of_the_wakeful').price);
    await page.evaluate(() => {
      const w = window as any, ov = document.getElementById('boss-result-overlay')!;
      const d = w.__hr.data({ outcome: 'victory', bossId: 'the_steel_wolf', bossName: 'The Steel Wolf', rank: 'D', kill_count: 4, souls: 100, xp: 3, drop: { cardId: 'pendant_of_the_wakeful', name: 'Pendant of the Wakeful', rarity: 'ultra_rare', wasFirst: false, soldFor: 0 } });
      w.__hr.show(ov, d, { onClose() {} }); ov.classList.remove('hidden');
    });
    const sell = page.locator('[data-hr-sell]');
    await expect(sell).toHaveText('SELL +' + price.toLocaleString('en-US'));
    await page.locator('.hr-frame').click();   // finishes the screen
    await sell.click();
    await expect(sell).toHaveCount(0);
    await expect(page.locator('.hr-relic .hr-rr')).toHaveText('Ultra-Rare · sold for ' + price.toLocaleString('en-US') + ' souls', { ignoreCase: true });
    await expect(page.locator('.hr-souls .hr-cnt')).toHaveText((100 + price).toLocaleString('en-US'));
    expect((await inv(page)).pendant_of_the_wakeful.count).toBe(2);
  });

  test('2) no SELL for a first drop, a last copy, or a mythic; the tally sells each duplicate once', async ({ page }) => {
    await boot(page, { cards: { pendant_of_the_wakeful: own(2), sleepwalkers_cloak: own(1), nightfall_blade: own(2) }, souls: 0 });
    const html = await page.evaluate(() => {
      const w = window as any, ov = document.getElementById('boss-result-overlay')!;
      const mk = (id: string, first: boolean) => w.__hr.data({ outcome: 'victory', bossId: 'the_steel_wolf', bossName: 'The Steel Wolf', rank: 'D', kill_count: 4, souls: 50, xp: 3, drop: { cardId: id, name: id, rarity: 'rare', wasFirst: first, soldFor: 0 } });
      const out: Record<string, boolean> = {};
      [['first', 'pendant_of_the_wakeful', true], ['last', 'sleepwalkers_cloak', false], ['mythic', 'nightfall_blade', false]].forEach(([k, id, f]) => {
        w.__hr.show(ov, mk(id as string, f as boolean), { onClose() {} }); out[k as string] = !!ov.querySelector('[data-hr-sell]');
      });
      // two duplicate drops of a relic held at 2: only one copy can go
      w.__hr.tally(ov, [mk('pendant_of_the_wakeful', false), mk('pendant_of_the_wakeful', false)], { onClose() {} });
      ov.classList.remove('hidden');
      return out;
    });
    expect(html).toEqual({ first: false, last: false, mythic: false });
    const price = await page.evaluate(() => (window as any).canSellRelic('pendant_of_the_wakeful').price);
    const sell = page.locator('[data-hr-sell]');
    await expect(sell).toHaveText('SELL 1 DUPLICATE +' + price.toLocaleString('en-US'));
    await page.locator('.hr-frame').click();
    await sell.click();
    await expect(page.locator('.hr-relic .hr-rr').last()).toHaveText('1 sold for ' + price.toLocaleString('en-US') + ' souls', { ignoreCase: true });
    expect((await inv(page)).pendant_of_the_wakeful.count).toBe(1);
  });

  // W1512 — owner 2026-12-10, on a tally of four (Worldspine, Forge, Patient Flame, Sevenfold Colossus) that read +4,000 while a
  // common past its cap sold for 80 at the claim: the screen shows every soul the wins paid.
  test('2) a drop sold past its cap counts in the souls: its row, the total, the relic line; one win the same', async ({ page }) => {
    await boot(page, { cards: {}, souls: 0 });
    await page.evaluate(() => {
      const w = window as any, ov = document.getElementById('boss-result-overlay')!;
      const mk = (bossId: string, name: string, rank: string, souls: number, xp: number, drop: unknown) =>
        w.__hr.data({ outcome: 'victory', bossId, bossName: name, rank, kill_count: 9, souls, xp, drop });
      w.__hr.tally(ov, [
        mk('the_worldspine', 'The Worldspine', 'S', 1600, 75, null),
        mk('the_forge_of_ten_thousand_days', 'The Forge of Ten Thousand Days', 'B', 400, 12, { cardId: 'coalstep_band', name: 'Coalstep Band', rarity: 'common', wasFirst: false, soldFor: 80 }),
        mk('the_patient_flame', 'The Patient Flame', 'B', 400, 12, null),
        mk('the_sevenfold_colossus', 'The Sevenfold Colossus', 'S', 1600, 225, null),
      ], { onClose() {} });
      ov.classList.remove('hidden');
    });
    await page.locator('.hr-frame').click();   // finishes the screen
    await expect(page.locator('.hr-tr .hr-tv .hr-cnt')).toHaveText(['1,600', '480', '400', '1,600']);
    await expect(page.locator('.hr-souls .hr-cnt')).toHaveText('4,080');
    await expect(page.locator('.hr-xp .hr-cnt')).toHaveText('324');
    await expect(page.locator('.hr-relic .hr-rn')).toHaveText('1 relic', { ignoreCase: true });
    await expect(page.locator('.hr-relic .hr-rr')).toHaveText('Sold for 80 souls', { ignoreCase: true });
    await page.evaluate(() => {
      const w = window as any, ov = document.getElementById('boss-result-overlay')!;
      w.__hr.show(ov, w.__hr.data({ outcome: 'victory', bossId: 'the_patient_flame', bossName: 'The Patient Flame', rank: 'B', kill_count: 22, souls: 400, xp: 12,
        drop: { cardId: 'coalstep_band', name: 'Coalstep Band', rarity: 'common', wasFirst: false, soldFor: 80 } }), { onClose() {} });
    });
    await page.locator('.hr-frame').click();
    await expect(page.locator('.hr-souls .hr-cnt')).toHaveText('480');
  });

  test('3) Spares: one row, one confirm; one of every relic stays, mythics and earned relics are never sold', async ({ page }) => {
    await boot(page, { cards: { pendant_of_the_wakeful: own(3), sleepwalkers_cloak: own(2), nightfall_blade: own(2), signet_of_the_second_awakened: own(2), crown_of_eternal_night: own(1) }, souls: 1000, slots: ['crown_of_eternal_night', 'pendant_of_the_wakeful', null, null, null, null, null, null] });
    const exp = await page.evaluate(() => { const w = window as any; return 2 * w.canSellRelic('pendant_of_the_wakeful').price + w.canSellRelic('sleepwalkers_cloak').price; });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    const row = page.locator('#spares-open-btn');
    await expect(row).toBeVisible();
    await expect(page.locator('#archive-spares-sub')).toHaveText('3 spare copies · sell all +' + exp.toLocaleString('en-US'), { ignoreCase: true });
    await row.click();
    await expect(page.locator('#market-sheet .market-sheet-name')).toHaveText(/Sell 3 spares/i);
    const before = await souls(page);
    await page.locator('[data-market-confirm="spares"]').click();
    await expect(page.locator('#market-overlay')).toBeHidden();
    expect(await souls(page)).toBe(before + exp);
    const c = await inv(page);
    expect([c.pendant_of_the_wakeful.count, c.sleepwalkers_cloak.count, c.nightfall_blade.count, c.signet_of_the_second_awakened.count, c.crown_of_eternal_night.count]).toEqual([1, 1, 2, 2, 1]);
    await expect(row).toBeHidden();
  });

  test('4) a missing set piece shows its price and opens the purchase sheet over the Armory; Nightfall stays drop-only', async ({ page }) => {
    await boot(page, { cards: { crown_of_eternal_night: own(1), mantle_of_the_sovereign: own(1) }, souls: 500000, slots: ['crown_of_eternal_night', null, null, null, 'mantle_of_the_sovereign', null, null, null] });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await page.locator('#armory-open-btn').click();
    const panel = page.locator('.set-panel[data-set="sovereign_regalia"]');
    await expect(panel).toBeVisible();
    const price = await page.evaluate(() => (window as any).canBuyRelic('greaves_of_the_umbral_throne').price);
    const chip = panel.locator('[data-set-buy="greaves_of_the_umbral_throne"]');
    await expect(chip).toHaveText('Buy ' + price.toLocaleString('en-US'));
    await expect(panel.locator('[data-set-buy="nightfall_blade"]')).toHaveCount(0);
    await chip.click();
    await expect(page.locator('#market-overlay')).toBeVisible();
    await page.locator('[data-market-confirm="buy"]').click();
    await expect(page.locator('#market-overlay')).toBeHidden();
    expect((await inv(page)).greaves_of_the_umbral_throne.count).toBe(1);
    await expect(panel.locator('[data-set-buy="greaves_of_the_umbral_throne"]')).toHaveCount(0);   // owned now
  });
});
