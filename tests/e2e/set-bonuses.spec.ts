/**
 * Awakened — a set says which relics it counts (W1361).
 *
 * Owner 2026-11-30: "Set bonuses aren't clear even for me ... perhaps showing that items to the set". A set named none of its
 * relics, a locked set was counted as active, and four worn pieces of a three-piece set read "4 / 3".
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });

const NONE = [null, null, null, null, null, null, null, null] as (string | null)[];
const OWNER = ['nightcrown_of_the_climb', 'amulet_of_the_endless_stair', 'shroud_of_the_dreaming_court', 'nightfall_blade', 'mantle_of_the_sovereign', 'forgewarden_gauntlets', 'greaves_of_the_umbral_throne', 'signet_of_the_second_awakened'];

async function open(page: Page, slots: (string | null)[], missing: string[] = []) {
  await page.addInitScript((build) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_dev_pdx_open', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_equipment_build_migrated_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_hunter_build', JSON.stringify({ slots: build }));
  }, slots);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Drops && !!(window as any).renderHunterBuildBonuses);
  await page.evaluate((gone) => {
    const w = window as any, C = w.Drops.CARDS, st = w.Drops.state;
    for (const id in C) { const has = gone.indexOf(id) < 0; st.cards[id] = { count: has ? 1 : 0, discovered: has, first_acquired_date: has ? '2026-11-01' : null, upgrade_level: 0 }; }
    (document.getElementById('armory-open-btn') as HTMLElement).click();
  }, missing);
  await expect(page.locator('#equipment-modal')).toBeVisible();
}
const panel = (page: Page, id: string) => page.locator('[data-set="' + id + '"]');
const ids = (page: Page, id: string, cls = '') => panel(page, id).locator('.set-relic' + cls).evaluateAll((l) => l.map((x) => x.getAttribute('data-set-relic')));

test.describe('W1361 — set bonuses', () => {
  test("the owner's build: each set shows its relics, and only lit sets count as active", async ({ page }) => {
    await open(page, OWNER);
    await expect(page.locator('#armory-set-meta')).toHaveText('2 active sets');
    expect(await page.locator('.set-panel').evaluateAll((l) => l.map((x) => x.getAttribute('data-set')))).toEqual(['wakeful_vigil', 'sovereign_regalia', 'dreaming_court']);
    expect(await ids(page, 'sovereign_regalia', '.is-worn')).toEqual(['nightfall_blade', 'mantle_of_the_sovereign', 'greaves_of_the_umbral_throne']);
    expect(await ids(page, 'sovereign_regalia')).toHaveLength(4);
    expect(await ids(page, 'dreaming_court', '.is-worn')).toEqual(['shroud_of_the_dreaming_court']);
    await expect(panel(page, 'wakeful_vigil').locator('.set-line')).toHaveText('Any 4+6 Defense · +9 Speed');   // 4.0
    await expect(panel(page, 'sovereign_regalia').locator('.set-line .pc')).toHaveText('Any 3');
    await expect(panel(page, 'dreaming_court').locator('.set-line')).toHaveText('Any 2+5 Defense1 more');   // 4.0
  });

  test('the relics listed are exactly the relics the bonus counts, and the rest of a long set unfolds', async ({ page }) => {
    await open(page, OWNER);
    const all = await page.evaluate(() => { const C = (window as any).Drops.CARDS; return Object.keys(C).filter((id) => C[id].set_id === 'wakeful_vigil').sort(); });
    expect(all).toHaveLength(14);
    expect(await ids(page, 'wakeful_vigil')).toEqual(['nightcrown_of_the_climb', 'amulet_of_the_endless_stair', 'forgewarden_gauntlets', 'signet_of_the_second_awakened']);
    const more = panel(page, 'wakeful_vigil').locator('.set-more');
    await expect(more).toHaveText('Show 10 more relics');
    await more.click();
    expect((await ids(page, 'wakeful_vigil')).sort()).toEqual(all);
    await more.click();
    expect(await ids(page, 'wakeful_vigil')).toHaveLength(4);
  });

  test('a relic still to find keeps its name and says where it drops; HUNT BOSS leaves the Armory', async ({ page }) => {
    await open(page, OWNER, ['circlet_of_lucid_sleep']);
    const tile = page.locator('[data-set-relic="circlet_of_lucid_sleep"]');
    await expect(tile).toHaveClass(/is-missing/);
    await expect(tile).not.toContainText('Circlet');
    await expect(tile).not.toContainText('+');
    await expect(tile.locator('.set-relic__name')).toHaveText(/^From /);
    await tile.click();
    await expect(page.locator('#mystery-card-modal')).toBeVisible();
    await page.locator('#mystery-card-hunt').click();
    await expect(page.locator('#equipment-modal')).toBeHidden();
  });

  test('the earned ring still to earn says which floor', async ({ page }) => {
    const b = OWNER.slice(); b[7] = null;
    await open(page, b, ['signet_of_the_second_awakened']);
    await panel(page, 'wakeful_vigil').locator('.set-more').click();
    await expect(page.locator('[data-set-relic="signet_of_the_second_awakened"] .set-relic__name')).toHaveText('Ascent floor 100');
  });

  test('a relic not worn opens over the Armory and can be equipped there; the set follows', async ({ page }) => {
    await open(page, OWNER);
    await page.locator('[data-set-relic="circlet_of_lucid_sleep"]').click();
    const btn = page.locator('#carddetail-equip-btn');
    await btn.scrollIntoViewIfNeeded();
    await btn.click();                                            // a real click: fails if the Armory covers it
    await page.locator('#carddetail-close').click();
    await expect(page.locator('#carddetail-overlay')).toBeHidden();
    await expect(page.locator('#equipment-modal')).toBeVisible();
    expect((await ids(page, 'dreaming_court', '.is-worn')).sort()).toEqual(['circlet_of_lucid_sleep', 'shroud_of_the_dreaming_court']);
    await expect(panel(page, 'dreaming_court').locator('.set-line')).toHaveClass(/active/);
    await expect(panel(page, 'wakeful_vigil').locator('.set-frac')).toHaveText('3 / 4Worn');   // the circlet took the helm from the Vigil: back to its 2-relic bonus
    await expect(panel(page, 'wakeful_vigil').locator('.set-line .pc')).toHaveText('Any 2');
    await expect(page.locator('#armory-set-meta')).toHaveText('3 active sets');
  });

  test('four worn relics of a three-relic set never read 4 / 3', async ({ page }) => {
    const b = OWNER.slice(); b[0] = 'crown_of_eternal_night';
    await open(page, b);
    await expect(panel(page, 'sovereign_regalia').locator('.set-frac')).toHaveText('3 / 3Worn');
    expect(await ids(page, 'sovereign_regalia', '.is-worn')).toHaveLength(4);
  });

  test('a set whose every relic is needed says All', async ({ page }) => {
    const b = NONE.slice(); b[4] = 'vestments_of_the_final_verdict'; b[5] = 'courthunters_grips'; b[1] = 'seal_of_the_threefold_court';
    await open(page, b);
    await expect(panel(page, 'threefold_court').locator('.set-line .pc')).toHaveText('All 3');
  });

  test('nothing worn: no set, no tiles', async ({ page }) => {
    await open(page, NONE);
    await expect(page.locator('#armory-set-meta')).toHaveText('No active sets');
    await expect(page.locator('#hunter-build-sets')).toHaveText('No set pieces equipped yet.');
  });

  for (const w of [320, 375, 430]) {
    test('nothing runs off the side at ' + w + ' points', async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await open(page, OWNER);
      await panel(page, 'wakeful_vigil').locator('.set-more').click();
      // The sets' own box, from the page's left edge: the Armory's header can be wider than a 320-point screen while the web
      // fonts are still loading, and the tap above then scrolls the page sideways under everything (failed CI on 2026-11-30).
      await page.evaluate(() => { document.getElementById('equipment-modal')!.scrollLeft = 0; });
      const off = await page.evaluate(() => [].filter.call(document.querySelectorAll('#hunter-build-sets *'), (e: any) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).length);
      expect(off).toBe(0);
      const tiles = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-set="sovereign_regalia"] .set-relic__thumb'), (e: any) => Math.round(e.getBoundingClientRect().width)) as number[]);
      expect(Math.min(...tiles)).toBeGreaterThan(44);
    });
  }
});
