import { test, expect, Page } from '@playwright/test';

/* W1659 — owner 2026-12-28: "review the drop table of all the S-Rank Gate bosses ... it just seems like a low effort job", "make sure
   no gaps are there", and on the Grinning God "shouldn't drop ultras ... 1% chance of mythic drop ... 2% for the MVP". */
const POWER = ['crown_of_eternal_night', 'mantle_of_the_sovereign', 'greaves_of_the_umbral_throne'];
const WALK = ['watchkeepers_carapace', 'grips_of_the_third_night', 'striders_of_the_waking_march'];
const SLEEP = ['circlet_of_lucid_sleep', 'shroud_of_the_dreaming_court', 'pendant_of_the_seventh_hour'];
const MYTHIC = ['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow'];
// boss: [its relics, ultra odds, mythic odds, phone only, co-op, jackpot mythic]
const PLAN: Record<string, [string[], number, number, boolean, boolean, string?]> = {
  erebus_the_shadow_sovereign: [[...POWER, 'nightfall_blade'], 0.30, 0.01, true, false],
  the_calorie_colossus: [[...POWER, 'nightfall_blade'], 0.07, 0.01, false, false],
  the_horizon_eater: [[...WALK, ...SLEEP, ...MYTHIC], 0.07, 0.01, true, false],
  the_worldspine: [WALK, 0.20, 0, true, false],
  the_starved_sentinel: [SLEEP, 0.20, 0, false, false],
  the_sevenfold_colossus: [WALK, 0.30, 0, true, false, 'vigil_bow'],
  the_seventh_night: [SLEEP, 0.30, 0, false, false, 'sunbreaker_mantle'],
  the_bound_kings: [[...WALK, 'vigil_bow'], 0.32, 0.01, true, true],
  the_halved_seraph: [[...SLEEP, 'sunbreaker_mantle'], 0.32, 0.01, true, true],
  the_sleepless_crown: [[...POWER, ...WALK, ...SLEEP, ...MYTHIC], 0.45, 0.01, false, true],
  the_grinning_god: [MYTHIC, 0, 0.01, true, true],
};
async function boot(page: Page) {
  await page.addInitScript(() => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__weekBoss && !!(window as any).Bosses);
}

test('every S boss drops exactly its plan, at its odds, and every roll lands inside it', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate((ids) => {
    const w = window as any, out: any = {};
    for (const id of ids) {
      const c = w.Bosses.BOSSES[id], coop = !!c.coopOnly, got: string[] = [];
      w.__weekJackpotDice = () => 1;
      for (let i = 0; i < 300; i++) { const x = w.Drops.rollBossDrop(id, { source: coop ? 'coop' : 'solo', dropTable: { mythic: c.dropTable.mythic ? 0.5 : 0, ultra_rare: c.dropTable.ultra_rare ? 0.5 : 0 } }); if (x && x.card) got.push(x.card.id); }
      out[id] = { pool: w.__weekBoss.pool(id).slice().sort(), table: c.dropTable, mvp: c.mvpDropTable || null, jack: c.jackpotMythic || null, got: [...new Set(got)].sort() };
    }
    out.all = Object.keys(w.Bosses.BOSSES).filter((k) => w.Bosses.BOSSES[k].rank === 'S').sort();
    return out;
  }, Object.keys(PLAN));
  expect(r.all, 'no S boss is missing from the plan').toEqual(Object.keys(PLAN).sort());
  for (const [id, [pool, ultra, mythic, , , jack]] of Object.entries(PLAN)) {
    expect(r[id].pool, id).toEqual(pool.slice().sort());
    expect(r[id].got, id + ' rolls').toEqual(pool.slice().sort());
    expect([r[id].table.ultra_rare || 0, r[id].table.mythic || 0], id + ' odds').toEqual([ultra, mythic]);
    expect(r[id].jack, id).toEqual(jack ? [jack] : null);
  }
  expect(r.the_grinning_god.mvp).toEqual({ mythic: 0.02 });
  expect(r.the_grinning_god.table).toEqual({ mythic: 0.01 });
});

test('no gaps: every S relic drops solo without a watch, and in co-op', async () => {
  const has = (id: string, coop: boolean, phone: boolean) => Object.entries(PLAN).some(([b, [pool, , , ph, co, jack]]) =>
    co === coop && (!phone || ph) && (pool.includes(id) || jack === id || (/sevenfold|seventh_night/.test(b) && POWER.includes(id))));
  for (const id of [...POWER, ...WALK, ...SLEEP, ...MYTHIC]) {
    expect(has(id, false, true), id + ' solo, phone only').toBe(true);
    expect(has(id, true, false), id + ' co-op').toBe(true);
  }
});

test('the Collection: the Myrmidon King lists all twelve, and the S gate still counts each relic once', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { document.getElementById('tab-items')!.click(); (window as any).renderCollectionLog(); });
  const r = await page.evaluate(() => {
    const d = [...document.querySelectorAll('.cl-dungeon')].find((x) => /S-Rank Gate/i.test(x.querySelector('.cl-dname')!.textContent!))!;
    const n = (b: string) => { const x = [...d.querySelectorAll('.cl-boss')].find((e) => e.querySelector('.cl-bname')!.textContent!.includes(b))!; return x.querySelectorAll('.cl-it').length; };
    return { frac: d.querySelector('.cl-dfrac')!.textContent!.replace(/\s/g, ''), king: n('Myrmidon King'), god: n('Grinning God'), sevenfold: n('Sevenfold'), night: n('Seventh Night') };
  });
  expect(r).toEqual({ frac: '0/15', king: 12, god: 3, sevenfold: 8, night: 7 });
});
