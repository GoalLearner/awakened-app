/**
 * Awakened — the S-tier bosses' own two drops (W1559). Owner 2026-12-19: "1. the gatewarden's helm 5% drop rate for the
 * sevenfold colossus boss 2. GOAT title mega rare 1% drop rate among all S-tier bosses ... with the goat symbol instead
 * of the red triangle".
 *   - the helm: from The Sevenfold Colossus alone, on a roll of its own, once; its page names the Colossus;
 *   - GOAT: from every S boss, solo and co-op, on a roll of its own, once; worn like any title; 50 Gatewarden kills
 *     still earn it;
 *   - the boss's usual drop is untouched: these are rolled beside it;
 *   - the goat stands where GOAT's red gem stood.
 * SDROP_SHOTS=<dir> saves phone-size screenshots for the owner.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.SDROP_SHOTS || '';
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: SHOTS + '/' + name + '.png' }); } };
const SOLO = ['the_horizon_eater', 'the_calorie_colossus', 'erebus_the_shadow_sovereign', 'the_starved_sentinel', 'the_worldspine', 'the_sevenfold_colossus', 'the_seventh_night'];
const COOP = ['the_sleepless_crown', 'the_bound_kings', 'the_halved_seraph', 'the_grinning_god'];

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'America/Los_Angeles' });

async function boot(page: Page, extra: Record<string, string> = {}, instances: unknown[] = []) {
  await page.addInitScript((a: { extra: Record<string, string>; instances: any[] }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    (window as any).__shadowDice = () => 1;
    (window as any).__weekJackpotDice = () => 1;
    try {
      if (!sessionStorage.getItem('__w1559')) {
        sessionStorage.setItem('__w1559', '1');
        ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
          'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_coop_ever', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated'].forEach((k) => localStorage.setItem(k, '1'));
        localStorage.setItem('hb_habits', '[]');
        localStorage.setItem('hb_whats_new_seen', '99.99.99');
        localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
        localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
        localStorage.setItem('hb_points', '20000');
        Object.keys(a.extra).forEach((k) => localStorage.setItem(k, a.extra[k]));
      }
    } catch (_) { /* noop */ }
    const patch = (au: any) => {
      if (!au || au.__w1559Patched) return;
      au.__w1559Patched = true;
      au.getBackendUserId = () => 'me';
      au.isMember = () => true;
      au.coopBossList = async () => ({ ok: true, instances: a.instances, auto_off: [] });
      au.coopBossGet = async (id: string) => ({ ok: true, instance: a.instances.find((i: any) => i.id === id) });
      au.coopBossResolve = async (id: string) => ({ ok: true, resolved: true, instance: { ...a.instances.find((i: any) => i.id === id), status: 'completed', result: 'success', time_remaining_ms: null } });
      au.coopBossClaim = async () => ({ ok: true, first: true });
      au.submitVerifiedEvents = async () => ({ ok: true });
      au.coopPacts = async () => ({ ok: true, day: '', pacts: {} });
    };
    let real: any;
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) { real = v; try { patch(v); } catch (_) { /* noop */ } } });
  }, { extra, instances });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__sDrops && !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
/** One kill with the dice set: returns what it left behind. */
// W1568 — four backgrounds drop from every boss, so every boss page names them first
const ANY4 = ['◆ Shadow Army background · 1 in 750', '◆ The Frozen Gate background · 1 in 750', '◆ The Ember Dragon background · 1 in 750', '◆ Star Palace background · 1 in 750'];
const roll = (page: Page, boss: string, dice: { helm: number; title: number }, rank?: string) => page.evaluate(([b, d, r]: any) => {
  (window as any).__sDropDice = (k: string) => d[k];
  (window as any).__sDrops.roll(b, r);
  const inv = JSON.parse(localStorage.getItem('hb_inventory') || '{}');
  return { helm: ((inv.cards || {}).gatewarden_helm || {}).count || 0, title: (window as any).__sDrops.found() as string[] };
}, [boss, dice, rank] as const);
const clear = (page: Page) => page.evaluate(() => { localStorage.removeItem('hb_title_drops_v1'); localStorage.removeItem('hb_title_drop_pending'); document.getElementById('title-drop-overlay')?.remove(); });
const helmCount = (page: Page) => page.evaluate(() => { const inv = JSON.parse(localStorage.getItem('hb_inventory') || '{}'); return ((inv.cards || {}).gatewarden_helm || {}).count || 0; });

test.describe('S-tier drops (W1559)', () => {
  test('GOAT: 1 in 100 from each of the eleven S bosses, and from nothing under S', async ({ page }) => {
    await boot(page);
    const sRank = await page.evaluate(() => Object.values((window as any).Bosses.BOSSES).filter((b: any) => b.rank === 'S').map((b: any) => b.id).sort());
    expect(sRank).toEqual([...SOLO, ...COOP].sort());   // a new S boss joins by its rank; this list says which there are
    for (const b of sRank as string[]) {
      expect((await roll(page, b, { helm: 1, title: 0.0101 })).title, b + ' at 1.01%').toEqual([]);
      expect((await roll(page, b, { helm: 1, title: 0.0099 })).title, b + ' at 0.99%').toEqual(['gate_blood_red']);
      await clear(page);
    }
    const under = await page.evaluate(() => Object.values((window as any).Bosses.BOSSES).filter((b: any) => b.rank !== 'S').map((b: any) => b.id));
    expect(under.length).toBeGreaterThan(20);
    for (const b of under as string[]) expect(await roll(page, b, { helm: 0, title: 0 }), b).toEqual({ helm: 0, title: [] });
  });

  test('the helm: 1 in 20 from The Sevenfold Colossus alone, once, and its page names him', async ({ page }) => {
    await boot(page);
    for (const b of [...SOLO, ...COOP].filter((x) => x !== 'the_sevenfold_colossus')) expect((await roll(page, b, { helm: 0, title: 1 })).helm, b).toBe(0);
    expect((await roll(page, 'the_sevenfold_colossus', { helm: 0.051, title: 1 })).helm).toBe(0);
    expect((await roll(page, 'the_sevenfold_colossus', { helm: 0.049, title: 1 })).helm).toBe(1);
    const ov = page.locator('#reveal-overlay');
    await expect(ov).toBeVisible({ timeout: 8000 });
    await expect(ov).toContainText('The Sevenfold Colossus', { ignoreCase: true, timeout: 8000 });
    await expect(ov).not.toContainText('GATE 1');
    await expect(ov).not.toContainText('with your ally');
    if (SHOTS) { await expect(ov.locator('.rc-source')).toBeVisible({ timeout: 15_000 }); await page.waitForTimeout(2500); }
    await shot(page, 'helm-reveal');
    expect((await roll(page, 'the_sevenfold_colossus', { helm: 0, title: 1 })).helm).toBe(1);   // never a second
  });

  test('the title drops on a screen of its own, is worn from it, and stays through a reload', async ({ page }) => {
    test.setTimeout(90_000);   // three loads of the app
    await boot(page);
    await roll(page, 'the_worldspine', { helm: 1, title: 0 });
    const ov = page.locator('#title-drop-overlay');
    await expect(ov).toBeVisible({ timeout: 8000 });
    await expect(ov.locator('.ud-name')).toHaveText('GOAT');
    expect(await ov.locator('.ud-em').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('title-goat.webp');   // W1639 — painted
    await expect(ov.locator('.ud-kind')).toHaveText('Mega-Rare · 1%');
    await shot(page, 'title-drop');
    await page.reload();   // closed before it was answered: it comes back
    await page.waitForFunction(() => !!(window as any).__sDrops);
    await page.evaluate(() => (window as any).__sDrops.tick());
    await expect(ov).toBeVisible({ timeout: 8000 });
    await ov.locator('[data-ud="wear"]').click();
    await expect(ov).toHaveCount(0);
    expect(await page.evaluate(() => [localStorage.getItem('hb_arena_title'), localStorage.getItem('hb_title_drop_pending')])).toEqual(['gate_blood_red', null]);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__sDrops);
    await page.evaluate(() => (window as any).__sDrops.tick());
    await expect(ov).toHaveCount(0);
    expect(await page.evaluate(() => [localStorage.getItem('hb_arena_title'), (window as any).__sDrops.found()])).toEqual(['gate_blood_red', ['gate_blood_red']]);
    // owned: no more rolls, and the boss pages say so
    expect((await roll(page, 'the_worldspine', { helm: 1, title: 0 })).title).toEqual(['gate_blood_red']);
    expect(await page.evaluate(() => (window as any).__sDrops.lines('the_worldspine'))).toEqual([...ANY4, '🐐 Title: GOAT · owned']);
  });

  test('a real Colossus week: the kill pays its own drop, the helm and the title beside it', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-21T19:00:00Z'));
    await page.addInitScript(() => { (window as any).__sDropDice = () => 0; });
    await boot(page, { hb_leaderboard: JSON.stringify({ steps_daily: { '2026-10-18': 20000, '2026-10-19': 20000, '2026-10-20': 20000, '2026-10-21': 5000 }, sleep_hours_daily: {} }) });
    await page.evaluate(() => (window as any).__weekBoss.tick());
    await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('hb_bosses') || '{}').the_sevenfold_colossus || {}).kill_count || 0), { timeout: 10_000 }).toBe(1);
    expect(await helmCount(page)).toBe(1);
    expect(await page.evaluate(() => (window as any).__sDrops.found())).toEqual(['gate_blood_red']);
  });

  test('a real co-op S win rolls for GOAT; an A one does not', async ({ page }) => {
    const now = Date.now(), H = 3_600_000;
    const hunt = (id: string, boss: string, rank: string) => ({
      id, boss_id: boss, boss_rank: rank, metric: 'steps', status: 'completed', result: 'success', role: 'challenger', auto: false, award: { owed: true, claimed: false },
      goal_steps: 12000, half_each: true, share_goal: 6000, reward_souls: 400, party_size: 2,
      party: [{ user_id: 'me', alias: 'richie', role: 'challenger', steps: 6000, joined: true }, { user_id: 'f1', alias: 'anthony', role: 'ally', steps: 6000, joined: true }],
      combined_steps: 12000, challenger: { user_id: 'me', alias: 'richie', steps: 6000 }, partner: { user_id: 'f1', alias: 'anthony', steps: 6000 },
      starts_at: new Date(now - 6 * H).toISOString(), ends_at: new Date(now - H).toISOString(), time_remaining_ms: null, resolved_at: new Date(now - 0.5 * H).toISOString(),
      created_at: '2026-11-27 08:00:00', updated_at: '2026-11-27 08:00:00',
    });
    for (const [id, boss, rank, want] of [['a1', 'the_yoked_wanderers', 'A', []], ['s1', 'the_bound_kings', 'S', ['gate_blood_red']]] as const) {
      const p = await page.context().newPage();
      await p.addInitScript(() => { (window as any).__sDropDice = () => 0; });
      await boot(p, { hb_coop_awarded: '{}', hb_title_drops_v1: '[]' }, [hunt(id, boss, rank)]);
      await p.evaluate(() => { try { (window as any)._coopBackgroundSync(); } catch (_) { /* noop */ } });
      await expect.poll(() => p.evaluate((i) => JSON.parse(localStorage.getItem('hb_coop_awarded') || '{}')[i], id), { timeout: 15_000 }).toBe(true);
      await p.waitForTimeout(600);
      expect(await p.evaluate(() => (window as any).__sDrops.found()), boss).toEqual(want);
      await p.close();
    }
  });

  test('the odds stand on the boss pages: solo S, the Colossus, a co-op S, and none under S', async ({ page }) => {
    test.setTimeout(90_000);   // three loads of the app
    await boot(page);
    const lines = page.locator('#boss-fs-overlay .bfs-sdrop-line');
    const open = async (id: string) => { await page.evaluate((b) => (window as any).openBossFullScreen ? (window as any).openBossFullScreen(b) : (window as any).__readyHunt.open(b), id); await expect(page.locator('#boss-fs-overlay')).toBeVisible({ timeout: 8000 }); };
    const row = (t: string) => t.replace(/^\S+ /, '').replace(/ · (?=[^·]*$)/, '');   // W1656 — a boss page's row: the name, then its odds
    await open('the_sevenfold_colossus');
    await expect(lines).toHaveText([...ANY4, '◆ The Gatewarden’s Helm · 5%', '🐐 Title: GOAT · 1%'].map(row));
    await shot(page, 'boss-colossus');
    await open('the_worldspine');
    await expect(lines).toHaveText([...ANY4, '🐐 Title: GOAT · 1%'].map(row));
    await open('the_glass_strider');
    await expect(lines).toHaveText(['◆ Cherry Blossom background · 1 in 100', ...ANY4].map(row));   // W1565 — a D boss: no title, its look drop alone
    // the co-op pages, opened from their cards: an S hunt names the title, an A one does not
    for (const [id, want] of [['the_bound_kings', [...ANY4, '🐐 Title: GOAT · 1%']], ['the_yoked_wanderers', ANY4]] as const) {
      await page.reload();
      await page.waitForFunction(() => !!(window as any).__sDrops);
      await page.evaluate((b) => {   // a card in the bosses list, through its own tap handler
        const list = document.getElementById('bosses-list')!;
        list.insertAdjacentHTML('beforeend', '<button type="button" class="bcard bcard--coop" data-coop-boss="' + b + '"></button>');
        (list.lastElementChild as HTMLElement).click();
      }, id);
      await expect(page.locator('.coop-foot').first()).toBeAttached({ timeout: 8000 });
      await expect(page.locator('.coop-foot--sdrop')).toHaveText(want.map((t: string) => t.replace(/^\S+ /, '').replace(/ · (?=[^·]*$)/, '')));   // W1657 — rows, as on a boss page
      if (want.length) { await page.locator('.coop-foot--sdrop').last().scrollIntoViewIfNeeded(); await shot(page, 'boss-coop'); }
    }
  });

  test('the goat stands in the titles list and the Gatewarden’s table; both read owned when found elsewhere', async ({ page }) => {
    await boot(page);
    await roll(page, 'the_sevenfold_colossus', { helm: 0, title: 0 });
    await page.evaluate(() => { document.getElementById('title-drop-overlay')?.remove(); localStorage.removeItem('hb_title_drop_pending'); localStorage.setItem('hb_arena_title', 'gate_blood_red'); });
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__coopTower && !!(window as any).__sDrops);
    // a Gatewarden win whose server roll says "helm": already owned from the Colossus, so it is not shown again
    const g = await page.evaluate(() => (window as any).__coopTower.grant({ won: true, floor: 1, rounds: 9, rewards: { souls: 1500, kills: 50, loot: [{ kind: 'helm', id: 'gatewarden_helm' }, { kind: 'bg', id: 'bg-gatewarden' }] } }, 'ROOMZ'));
    expect(g.loot.map((x: any) => x.kind)).toEqual(['bg']);
    expect(g.title).toBeFalsy();   // the 50th kill does not "earn" a title already worn
    expect(await helmCount(page)).toBe(1);
    // his drop table: OWNED and EARNED, though the kill count is his own
    await page.evaluate(async () => { (document.querySelector('[data-tab="profile"]') as HTMLElement).click(); await new Promise((r) => setTimeout(r, 400)); (document.getElementById('sc-coop-btn') as HTMLElement).click(); });
    const dt = page.locator('#ct-dt');
    await expect(dt.locator('.ct-dt-row.mythic .od')).toHaveText('Owned');
    await expect(dt.locator('.ct-dt-row.title .od')).toHaveText('Earned');
    await expect(dt.locator('.ct-dt-row.title .gem')).toHaveClass(/ttl-p19/);
    await dt.scrollIntoViewIfNeeded();
    await shot(page, 'gatewarden-table');
    // the card and the titles list
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__pcRender && !!document.querySelector('[data-tab="profile"]'));
    await page.evaluate(() => (window as any).__pcRender({ found: true, alias: 'richie', points: 20000, rank: 'S', cardTitle: 'gate_blood_red' }, true));
    await page.addStyleTag({ content: '#reveal-overlay{display:none!important}' });   // W1637 - the helm's own reveal plays over the card now; it is not what this looks at
    const pick = page.locator('#pc-body button.pcc-title--pick');
    await expect(pick).toHaveText(/GOAT/);
    await expect(pick.locator('i')).toHaveClass('ttl-p ttl-p19');
    await shot(page, 'card');
    await pick.click();
    const row = page.locator('#arena-overlay .tm-row--worn');
    await expect(row.locator('.nm')).toHaveText('GOAT');
    await expect(row.locator('.tm-gem')).toHaveClass(/ttl-p19/);
    await expect(row.locator('.tm-gem')).not.toHaveClass(/locked/);
    await row.scrollIntoViewIfNeeded();
    await shot(page, 'titles');
  });

  // W1560 — owner 2026-12-19, for Final Boss: "an animated burning tower would look nice"
  test('Final Boss wears the burning tower: on the card and in the titles list, and it moves', async ({ page }) => {
    await boot(page, { hb_arena_title: 'beyond_architect', hb_arena_v2_migrated: '1', hb_arena_v2: JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: 105, wins: 100, losses: 0, streak: 0, bestStreak: 0, dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }) });
    await page.evaluate(() => (window as any).__pcRender({ found: true, alias: 'richie', points: 20000, rank: 'S', cardTitle: 'beyond_architect' }, true));
    const pick = page.locator('#pc-body button.pcc-title--pick');
    await expect(pick).toHaveText(/Final Boss/i);
    const gem = pick.locator('i.ttl-tower');
    await expect(gem).toBeVisible();
    const g = await gem.evaluate(async (el) => {
      const c = getComputedStyle(el), url = c.backgroundImage.replace(/^url\("?|"?\)$/g, '');
      const img = new Image(); img.src = url; await img.decode();
      const a = el.getAnimations()[0], at = (t: number) => { a.currentTime = t; return getComputedStyle(el).backgroundPositionX; };
      a.pause(); const out = { size: [img.naturalWidth, img.naturalHeight], box: [el.clientWidth, el.clientHeight], x: [at(0), at(76), at(1499)].map((v) => Math.round(parseFloat(v) * 10) / 10), rot: c.transform };
      a.play(); return out;
    });
    expect(g).toEqual({ size: [1920, 96], box: [24, 24], x: [0, 5.3, 100], rot: 'none' });   // 20 frames, each exactly on its picture
    await shot(page, 'boss-title-card');
    await pick.click();
    const row = page.locator('#arena-overlay .tm-row--worn');
    await expect(row.locator('.nm')).toHaveText('Final Boss');
    await expect(row.locator('.tm-gem')).toHaveClass(/ttl-tower/);
    const hs = await page.locator('#arena-overlay .tm-row').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(new Set(hs).size, 'the tower does not make its row taller: ' + hs.join()).toBe(1);
    await row.scrollIntoViewIfNeeded();
    await shot(page, 'boss-title-list');
  });
});
