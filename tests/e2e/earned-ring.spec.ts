/**
 * Awakened — the Signet of the Second Awakened, floor 100's ring (W1358).
 *
 * Owner 2026-11-29: "the best ring in the game ... Untradeable item as well, you can't sell it or buy it", "maybe as a
 * reward for defeating floor 100", "make this ring give the wakeful vigil bonus as well", "we could make it a mythic".
 * Pinned here:
 *   - beating floor 100 gives it; a hunter already past 100 has it on the next open, once; a lost one comes back;
 *   - floor 99 does not; a corrupt save is never written over;
 *   - it is the strongest ring, a Wakeful Vigil piece, never bought, never sold, never dropped, and it comes fully upgraded
 *     (W1435: every mythic does);
 *   - it sits in the MYTHIC row (n / 5 since W1435's Gatewarden's Helm) and says UNTRADEABLE; the reveal names the floor, never a boss or a drop rate;
 *   - it is not a dropped mythic: no background or feed event for finding one.
 */
import { test, expect, Page } from '@playwright/test';

const RING = 'signet_of_the_second_awakened';

async function boot(page: Page, o: { cleared: number; souls?: number; inv?: string | null }) {
  await page.addInitScript((p: { cleared: number; souls?: number; inv?: string | null }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__ring')) return; sessionStorage.setItem('__ring', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_dev_pdx_open'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_arena_v2_migrated', '1');
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: Math.min(100, p.cleared + 1), highestCleared: p.cleared, wins: p.cleared, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
      if (p.inv !== undefined && p.inv !== null) localStorage.setItem('hb_inventory', p.inv);
      if (p.souls) localStorage.setItem('hb_souls', JSON.stringify({ balance: p.souls, totalEarned: p.souls, totalSpent: 0, history: [] }));
    } catch (_) { /* noop */ }
  }, o);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!(window as any).Drops && !!document.querySelector('[data-tab="profile"]'));
}
const entry = (page: Page) => page.evaluate((id) => (window as any).Drops.state.cards[id], RING);
const items = async (page: Page) => { await page.evaluate(() => document.getElementById('tab-items')!.click()); await expect(page.locator('#pokedex-sections .pokedex-section--mythic')).toBeVisible({ timeout: 10_000 }); };

test.describe('W1358 — the Signet of the Second Awakened', () => {
  test('a hunter already past floor 100 has it on the next open, once; a lost one comes back', async ({ page }) => {
    await boot(page, { cleared: 100 });
    await expect.poll(async () => (await entry(page)).count, { timeout: 15_000 }).toBe(1);
    const e = await entry(page);
    expect(e.discovered).toBe(true);
    expect(e.first_acquired_date).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(await page.evaluate(() => (window as any).__earnedRelics.grant())).toBe(0);   // owned: nothing more to give
    expect((await entry(page)).count).toBe(1);
    await page.evaluate((id) => { const c = (window as any).Drops.state.cards[id]; c.count = 0; c.discovered = false; }, RING);
    expect(await page.evaluate(() => (window as any).__earnedRelics.grant())).toBe(1);
    expect((await entry(page)).count).toBe(1);
  });

  test('the reveal names the floor: no boss, no drop rate', async ({ page }) => {
    await boot(page, { cleared: 100 });
    const ov = page.locator('#reveal-overlay');
    await expect(ov).toHaveClass(/reveal-overlay--mythic/, { timeout: 20_000 });
    await expect(page.locator('#reveal-card-source')).toHaveText('Beat floor 100 of the Ascent');
    const txt = await page.locator('#sigil-bloom-stage').evaluate((n) => (n.textContent || '').toUpperCase());
    expect(txt).toContain('EARNED, NOT BOUGHT');
    await expect(page.locator('#sigil-bloom-stage')).toHaveCSS('opacity', '1');   // every mythic reveal was a dark screen before W1358
    expect(txt).toContain('MYTHIC · UNTRADEABLE');
    expect(txt).toContain('CLEARED: FLOOR 100');
    expect(txt).toContain('OF THE SECOND AWAKENED');
    expect(txt).not.toContain('DROP RATE');
    expect(txt).not.toContain('EREBUS');
    expect(txt).not.toContain('DEFEATED');
    const ev = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k) || '').join(' '));
    expect(ev).not.toContain('mythic:mythic:signet');
    expect(ev).not.toContain('"eventKey":"signet_of_the_second_awakened"');
  });

  test('W1359 — the dark layer sits under the whole reveal, never over it (it hid six seconds of every mythic)', async ({ page }) => {
    await boot(page, { cleared: 100 });
    await expect(page.locator('#reveal-overlay')).toHaveClass(/reveal-overlay--mythic/, { timeout: 20_000 });
    await expect(page.locator('#sigil-bloom-stage')).toHaveClass(/is-mega-phase-1/, { timeout: 10_000 });
    const r = await page.evaluate(() => {
      const kids = Array.from(document.getElementById('sigil-bloom-stage')!.children) as HTMLElement[];
      const z = (n: HTMLElement) => parseInt(getComputedStyle(n).zIndex, 10) || 0;   // auto paints with 0, in document order
      const drain = kids.findIndex((n) => n.classList.contains('light-drain'));
      const dark = [drain, kids.findIndex((n) => n.classList.contains('pre-snapshot'))];
      return { found: dark.every((i) => i >= 0), kids: kids.length, over: kids.filter((n, i) => !dark.includes(i) && (z(n) < z(kids[drain]) || (z(n) === z(kids[drain]) && i < drain))).map((n) => n.className) };
    });
    expect(r.found).toBe(true);
    expect(r.kids).toBeGreaterThan(8);
    expect(r.over).toEqual([]);   // nothing is painted beneath the dark layer
  });

  test('floor 99 does not have it; the row reads 0 / 6 and the sheet says how', async ({ page }) => {
    await boot(page, { cleared: 99 });
    await page.waitForTimeout(6000);
    expect((await entry(page)).count).toBe(0);
    await items(page);
    const sec = page.locator('#pokedex-sections .pokedex-section--mythic');
    await expect(sec.locator('.pokedex-section-count')).toHaveText('0 / 6');   // W1435: + the Gatewarden's Helm; W1634: + the 60-day boots
    await expect(page.locator('#pokedex-sections .pokedex-section--ultra_rare .pokedex-section-count')).toHaveText(/\/ 36$/);   // the ultra-rares stay 36
    const cell = sec.locator('.pokedex-card[data-card-id="' + RING + '"]');
    await expect(cell.locator('.archive-mystery-hint')).toHaveText('Beat Ascent floor 100');
    await expect(sec.locator('.pokedex-cell', { has: page.locator('[data-card-id="' + RING + '"]') }).locator('.market-trade')).toHaveText('UNTRADEABLE');
    await cell.evaluate((n) => (n as HTMLElement).click());
    await expect(page.locator('#mystery-card-source')).toHaveText('Beat floor 100 of the Ascent');
    await expect(page.locator('#mystery-card-hunt')).toBeHidden();
  });

  test('beating floor 100 gives it there and then; a loss does not', async ({ page }) => {
    await boot(page, { cleared: 99 });
    await page.waitForTimeout(5000);
    const fin = (won: boolean) => page.evaluate((w) => (window as any).Arena._battle.finalize({ m: { floor: 100, advances: true, bot: {} }, won: w, pHP: w ? 5 : 0, bHP: w ? 0 : 5, pMax: 10, bMax: 10, dmgDealt: { p: 1, b: 1 }, turn: 4 }).advanced, won);
    expect(await fin(false)).toBe(false);
    expect((await entry(page)).count).toBe(0);
    expect(await fin(true)).toBe(true);
    expect((await entry(page)).count).toBe(1);
  });

  test('never bought, never sold, never dropped; it comes fully upgraded', async ({ page }) => {
    await boot(page, { cleared: 100, souls: 500000 });
    await expect.poll(async () => (await entry(page)).count, { timeout: 15_000 }).toBe(1);
    const r = await page.evaluate((id) => {
      const w = window as any;
      const cost = w.canUpgradeRelic(id);
      return { buy: w.canBuyRelic(id).ok, sell: w.canSellRelic(id).ok, didBuy: w.buyRelic(id).ok, didSell: w.sellRelic(id).ok, src: w.__relicSources(id), up: cost.ok || cost.reason, count: w.Drops.state.cards[id].count };
    }, RING);
    expect(r).toMatchObject({ buy: false, sell: false, didBuy: false, didSell: false, src: [], count: 1 });
    expect(r.up).toBe('maxed');   // W1435: every mythic comes fully upgraded (was: an upgrade offered)
    const pools = await page.evaluate((id) => {
      const w = window as any, B = w.Drops.BOSSES || {};
      return Object.keys(B).filter((k) => JSON.stringify(B[k]).indexOf(id) !== -1);
    }, RING);
    expect(pools).toEqual([]);
  });

  test('the strongest ring, and a Wakeful Vigil piece', async ({ page }) => {
    await boot(page, { cleared: 1 });
    const r = await page.evaluate((id) => {
      const C = (window as any).Drops.CARDS, K = ['str', 'vit', 'int', 'focus', 'will'];
      const sum = (c: any) => K.reduce((n, k) => n + (c.bonuses[k] || 0), 0), me = C[id];
      const rings = Object.values(C).filter((c: any) => c.slot === 'ring' && c.id !== id) as any[];
      return { set: me.set_id, tier: me.tier, rarity: me.rarity, mine: sum(me), best: Math.max(...rings.map(sum)),
        overSkyward: K.every((k) => me.bonuses[k] >= C.skyward_vigil_ring.bonuses[k]) };
    }, RING);
    expect(r).toMatchObject({ set: 'wakeful_vigil', tier: 'S', rarity: 'mythic', overSkyward: true });
    expect(r.mine).toBeGreaterThan(r.best);
  });

  test('the Items row and the sheet, owned', async ({ page }) => {
    await boot(page, { cleared: 1, inv: JSON.stringify({ cards: { [RING]: { count: 1, discovered: true, first_acquired_date: '2026-11-29', upgrade_level: 0 } } }) });
    await items(page);
    const cell = page.locator('.pokedex-section--mythic .pokedex-card[data-card-id="' + RING + '"]');
    await expect(cell.locator('.archive-item-source')).toHaveText('Ascent floor 100');
    await expect(cell.locator('.pdx-pwr .pn')).toHaveText('77');   // fully upgraded, whatever the save says (W1435)
    await cell.evaluate((n) => (n as HTMLElement).click());
    await expect(page.locator('#carddetail-source')).toHaveText('Beat floor 100 of the Ascent. Can’t be bought or sold.');
    await expect(page.locator('#carddetail-acquired')).toHaveText(/^Earned /);
    await expect(page.locator('#carddetail-set')).toContainText('Wakeful Vigil');
    await expect(page.locator('#carddetail-upgrade')).toBeVisible();
  });

  test('a corrupt save is never written over', async ({ page }) => {
    await boot(page, { cleared: 100, inv: '{"cards": {broken' });
    await page.waitForTimeout(7000);
    expect(await page.evaluate(() => localStorage.getItem('hb_inventory'))).toBe('{"cards": {broken');
  });
});
