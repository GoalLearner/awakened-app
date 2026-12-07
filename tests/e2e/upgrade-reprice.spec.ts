/**
 * Awakened — upgrades priced by the item (W1488).
 *
 * Owner 2026-12-07: "I want to make sure that upgrading E to S tier items makes sense and won't cost an arm and a leg to
 * upgrade a lower tier item versus an s tier upgrade". Maxing an E to B ultra rare cost 83 to 137% of its own shop price
 * (a D weapon 223%), where A and S cost about 55%. E to B now cost about 55% too: a level's base is E 150, D 160, C 550,
 * B 1,050 (A 2,400 and S 3,200 unchanged), doubling each level; a weapon's last level (its special attack) doubles again.
 * Levels already bought at the old prices (E 300, D 400, C 900, B 1,600) give the difference back once (owner: "Lower
 * E–B, refund extra"). Pinned here:
 *   - the first level's price at every tier, and the D weapon's special-attack level;
 *   - the boot refund: the right souls per item, one history row each, never twice, levels kept;
 *   - a level bought at the new price is settled at once; a level an older app bought on the same save pays back.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, inventory: Record<string, unknown>, souls: number) {
  await page.addInitScript(([inv, sl]) => {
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
      if (sessionStorage.getItem('__w1488')) return;
      sessionStorage.setItem('__w1488', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_inventory', JSON.stringify({ cards: inv }));
      localStorage.setItem('hb_souls', JSON.stringify({ balance: sl, lastDailyBonusDate: null, totalEarned: sl, totalSpent: 0 }));
    } catch (_) { /* noop */ }
  }, [inventory, souls] as [Record<string, unknown>, number]);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}

const owned = (lvl: number, extra: Record<string, unknown> = {}) => ({ count: 1, discovered: true, first_acquired_date: '2026-08-06', upgrade_level: lvl, ...extra });
const refundRows = (page: Page) => page.evaluate(() => {
  const led = JSON.parse(localStorage.getItem('hb_souls_ledger') || '[]');
  const out: Record<string, number[]> = {};
  (Array.isArray(led) ? led : (led.entries || [])).forEach((e: any) => {
    if (e && e.type === 'relic_refund' && e.ref_id) (out[e.ref_id] = out[e.ref_id] || []).push(e.delta);
  });
  return out;
});

test('the first level costs about the same share of the item at every tier; a D weapon\'s special attack doubles', async ({ page }) => {
  await boot(page, {
    pendant_of_the_wakeful: owned(0),        // E amulet
    crown_of_deep_rest: owned(0),            // D helm
    crown_of_the_ascendant: owned(0),        // C helm
    the_hollow_crown: owned(0),              // B helm
    amulet_of_the_endless_stair: owned(0),   // A amulet
    circlet_of_lucid_sleep: owned(0),        // S helm
    titan_oathblade: owned(2, { upg_cut: 2 }),   // D weapon, its special-attack level next (already settled)
    trail_worn_boots: owned(1, { upg_cut: 1 }),  // E boots, its second level next
  }, 100000);
  const c = await page.evaluate(() => {
    const w = window as any, cost = (id: string) => w.canUpgradeRelic(id).cost;
    return ['pendant_of_the_wakeful', 'crown_of_deep_rest', 'crown_of_the_ascendant', 'the_hollow_crown', 'amulet_of_the_endless_stair', 'circlet_of_lucid_sleep', 'titan_oathblade', 'trail_worn_boots'].map(cost);
  });
  expect(c).toEqual([150, 160, 550, 1050, 2400, 3200, 160 * 4 * 2, 300]);
});

test('levels bought at the old prices pay the difference back once, one history row each, and keep their level', async ({ page }) => {
  await boot(page, {
    pendant_of_the_wakeful: owned(3),        // E armor maxed: 300+600+1,200 = 2,100 then; 150+300+600 = 1,050 now → 1,050
    titan_oathblade: owned(3),               // D weapon maxed: 400+800+3,200 = 4,400 then; 160+320+1,280 = 1,760 now → 2,640
    the_hollow_crown: owned(1),              // B, one level: 1,600 then, 1,050 now → 550
    circlet_of_lucid_sleep: owned(2),        // S: unchanged → nothing
  }, 1000);
  await page.waitForFunction(() => { const c = (JSON.parse(localStorage.getItem('hb_inventory') || '{}').cards || {}).pendant_of_the_wakeful; return !!c && c.upg_cut === 3; }, null, { timeout: 10_000 });
  const rows = await refundRows(page);
  expect(rows.pendant_of_the_wakeful).toEqual([1050]);
  expect(rows.titan_oathblade).toEqual([2640]);
  expect(rows.the_hollow_crown).toEqual([550]);
  expect(rows.circlet_of_lucid_sleep).toBeUndefined();
  const after = await page.evaluate(() => {
    const w = window as any, inv = JSON.parse(localStorage.getItem('hb_inventory') || '{}').cards || {};
    return { again: w.__upgradeRepriceRefund(), lv: [inv.pendant_of_the_wakeful.upgrade_level, inv.titan_oathblade.upgrade_level, inv.the_hollow_crown.upgrade_level, inv.circlet_of_lucid_sleep.upgrade_level] };
  });
  expect(after.again).toBe(0);          // never twice
  expect(after.lv).toEqual([3, 3, 1, 2]);   // the levels stay
});

test('a level bought now is settled at once; a level an older app bought on the same save pays back on the next check', async ({ page }) => {
  await boot(page, { trail_worn_boots: owned(0) }, 10000);
  const r = await page.evaluate(() => {
    const w = window as any;
    const up = w.upgradeRelic('trail_worn_boots');   // 150, the new price
    const cut1 = w.Drops.state.cards.trail_worn_boots.upg_cut;
    const none = w.__upgradeRepriceRefund();
    w.Drops.state.cards.trail_worn_boots.upgrade_level = 2;   // an older app on the same save bought level 2 at 600
    const back = w.__upgradeRepriceRefund();
    return { up: up.ok && up.cost, cut1, none, back, cut2: w.Drops.state.cards.trail_worn_boots.upg_cut };
  });
  expect(r).toEqual({ up: 150, cut1: 1, none: 0, back: 600 - 300, cut2: 2 });
});
