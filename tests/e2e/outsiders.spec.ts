/**
 * Awakened — the Outsiders, the floor backgrounds and the boss look drops (W1565). Owner 2026-12-20, on his own art: "I want
 * these to be earned rewards and drops", then "make sure that the avatar head shots look good and the backgrounds fit
 * perfectly as well on the cards".
 *   - seven looks in a row of their own (three over four); the Elite Eight stay eight, the Rising nine;
 *   - each drop is a roll of its own on a kill of its rank (Erebus alone for his two), once, at its exact odds, and the
 *     boss page names it;
 *   - a found look is claimed from the server; a found background is worn from the Wardrobe;
 *   - floors 75 and 100-105 open their backgrounds for anyone who has already beaten them;
 *   - workout days and good nights outlive the 30-day daily maps, and the larger of the phone's and the server's count stands;
 *   - every file ships, is kept offline, and the card frames each background on its subject.
 * OUT_SHOTS=<dir> saves phone-size screenshots for the owner.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.OUT_SHOTS || '';
test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'America/Los_Angeles' });

const LOOKS = ['empress', 'drowned', 'raven'];   // W1566 — the four milestones moved into the Rising
// W1568 — four premium backgrounds drop from any boss, 1 in 750 each since W1705 (table order)
const ANY4 = ['bg-army', 'bg-frostgate', 'bg-dragon', 'bg-palace'];
const ANY4_LINES = ['◆ Shadow Army background · 1 in 750', '◆ The Frozen Gate background · 1 in 750', '◆ The Ember Dragon background · 1 in 750', '◆ Star Palace background · 1 in 750'];
const NEW7 = ['empress', 'drowned', 'raven', 'dragonblood', 'ronin', 'phoenixmonk', 'starjudge'];
const BGS = ['floor101', 'floor102', 'floor103', 'floor104', 'floor105', 'cherry', 'bloodmoon', 'sunken', 'army', 'palace', 'dragon', 'frostgate'];
const skin = (k: string) => 'avatar-skin-' + k + '.png';

interface Fx { seed?: Record<string, string>; owned?: string[]; progress?: Record<string, unknown> }
async function boot(page: Page, fx: Fx = {}) {
  await page.addInitScript((f: Fx) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    (window as any).__shadowDice = () => 1;
    (window as any).__claims = [];
    if (!sessionStorage.getItem('__w1565')) {
      sessionStorage.setItem('__w1565', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
        'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_skins_owned_cache', JSON.stringify({ skins: f.owned || [], at: Date.now() }));
      localStorage.setItem('hb_earn_bg_seen_v1', '[]');
      Object.keys(f.seed || {}).forEach((k) => localStorage.setItem(k, (f.seed as Record<string, string>)[k]));
    }
    const patch = (a: any) => {
      if (!a || a.__w1565) return;
      a.__w1565 = true;
      let owned = (f.owned || []).slice();
      a.getBackendUserId = () => 'me';
      a.isMember = () => true;
      a.founderSeq = () => 0;
      a.fetchEntitlements = async () => ({ ok: true, skins: owned, premium: false, member: true });
      a.earnSkins = async (claims: string[]) => {
        (window as any).__claims.push(claims);
        const granted = claims.filter((c) => !owned.includes(c));
        owned = owned.concat(granted);
        return { ok: true, skins: owned, granted, progress: Object.assign({ opened: { best: 0, current: 0 }, flame: { best: 0 }, coop: {}, habit: {} }, f.progress || {}) };
      };
    };
    let real: any;
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) { real = v; try { patch(v); } catch (_) { /* noop */ } } });
  }, fx);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__sDrops && !!(window as any).__openWardrobe && !!(window as any).Bosses);
}
const tower = (highestCleared: number, beyondCleared = 0) => ({ hb_arena_v2_migrated: '1', hb_arena_v2: JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: Math.min(100, highestCleared + 1), highestCleared, beyondCleared, wins: highestCleared }) });
const bgState = (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#wd-sheet [data-bg]')].map((e) => [e.getAttribute('data-bg')!.slice(3), !e.classList.contains('is-locked')])));
async function wardrobe(page: Page, tab?: 'Backgrounds') {
  await page.addStyleTag({ content: '#earn-ce{display:none!important}' });   // a celebration owed stands over the sheet; its own test shows it
  await page.evaluate(() => (window as any).__openWardrobe());
  await expect(page.locator('#wd-sheet .wx-outs .wx-sk')).toHaveCount(3);
  if (tab) { await page.locator('#wd-sheet').getByText(tab).first().click(); await expect(page.locator('#wd-sheet [data-bg="bg-floor105"]')).toBeAttached(); }
}

test.describe('the Outsiders and the look drops (W1565)', () => {
  test('a row of three drops; the Eight stay eight and the Rising nine, four of them new (W1566)', async ({ page }) => {
    await boot(page, { owned: [skin('ronin')], seed: { hb_leaderboard: JSON.stringify({ steps_daily: {}, lifetime_steps_total: 120000 }) } });
    await wardrobe(page);
    const sh = page.locator('#wd-sheet');
    expect(await sh.locator('.wx-outs .wx-sk').evaluateAll((a) => a.map((e) => e.getAttribute('data-sk')))).toEqual(LOOKS);
    const tops = await sh.locator('.wx-outs .wx-sk').evaluateAll((a) => a.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await expect(sh.locator('.wx-eight .wx-sk')).toHaveCount(8);
    expect(await sh.locator('.wx-rising .wx-sk').evaluateAll((a) => a.map((e) => e.getAttribute('data-sk')))).toEqual(
      ['phoenixmonk', 'vanguard', 'ascendant', 'stridewalker', 'dragonblood', 'ronin', 'thirdblade', 'starjudge', 'gatebreaker']);
    for (const gone of ['huntmaster', 'unbroken', 'oathbound', 'triarch']) await expect(sh.locator('[data-sk="' + gone + '"]')).toHaveCount(0);
    await expect(sh.locator('[data-sk="ronin"] .wx-sk-st')).toHaveText('Earned');
    await expect(sh.locator('[data-sk="raven"] .wx-sk-st')).toHaveText('1 in 200');
    await expect(sh.locator('[data-sk="phoenixmonk"] .wx-sk-st')).toHaveText('0 / 50');
    await sh.locator('[data-sk="empress"]').click();
    await expect(sh.locator('.wx-pg .wx-ms-c', { hasText: 'A drop from Erebus, 1 in 25' })).toBeVisible();
  });

  test('W1566: a two-goal look shows both meters and is claimed only when both are met', async ({ page }) => {
    await boot(page, { seed: { hb_leaderboard: JSON.stringify({ steps_daily: {}, lifetime_steps_total: 600000 }), }, progress: { coop: { wins: 4 } } });
    await wardrobe(page);
    const sh = page.locator('#wd-sheet');
    await expect(sh.locator('[data-sk="ronin"] .wx-sk-st')).toHaveText('4 / 10');   // the steps are met: the tile shows the hunts
    await sh.locator('[data-sk="ronin"]').click();
    const pg = sh.locator('.wx-pg:has(.wx-ms-c:text("Win 10 hunts with friends"))');
    await expect(pg.locator('.wx-ms-c')).toHaveText(['Win 10 hunts with friends', 'Walk 500,000 steps']);
    expect(await page.evaluate(() => (window as any).__earn.claims())).not.toContain(skin('ronin'));
    await page.evaluate(() => localStorage.setItem('hb_earn_progress_v1', JSON.stringify({ coopWins: 10 })));
    expect(await page.evaluate(() => (window as any).__earn.claims())).toContain(skin('ronin'));
  });

  test('every drop falls from its own bosses alone, at its own odds, once', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const w = window as any, D = w.__sDrops, all = Object.values(w.Bosses.BOSSES) as any[];
      const bad: string[] = [], from: Record<string, number> = {};
      for (const d of D.table) for (const b of all) {
        localStorage.removeItem('hb_look_drops_v1');
        w.__sDropDice = (k: string) => (k === 'look:' + d.id ? 1 / d.one - 1e-9 : 1);
        D.roll(b.id);
        const got = D.looks().includes(d.id), due = d.any ? true : d.boss ? b.id === d.boss : b.rank === d.rank;
        if (got !== due) bad.push(d.id + ' @ ' + b.id);
        if (got) from[d.id] = (from[d.id] || 0) + 1;
        localStorage.removeItem('hb_look_drops_v1');
        w.__sDropDice = (k: string) => (k === 'look:' + d.id ? 1 / d.one + 1e-9 : 1);
        D.roll(b.id);
        if (D.looks().length) bad.push('over the odds: ' + d.id + ' @ ' + b.id);
      }
      // twice over: never a second
      localStorage.removeItem('hb_look_drops_v1');
      w.__sDropDice = (k: string) => (k.startsWith('look:') ? 0 : 1);
      D.roll('the_glass_strider'); D.roll('the_glass_strider');
      const twice = D.looks();
      // a co-op boss goes by the rank its hunt was fought at
      localStorage.removeItem('hb_look_drops_v1'); D.roll('some_coop_boss', 'B');
      return { bad, from, twice, coop: D.looks(), odds: D.table.map((d: any) => [d.id, d.one]) };
    });
    expect(r.bad).toEqual([]);
    expect(r.from['bg-army']).toBeGreaterThan(50);   // every boss
    expect(r.from['avatar-skin-empress.png']).toBe(1);
    expect(r.from['bg-cherry']).toBeGreaterThan(1);
    expect(r.twice).toEqual(['bg-cherry', ...ANY4]);
    expect(r.coop).toEqual(['bg-sunken', 'avatar-skin-drowned.png', ...ANY4]);
    expect(Object.fromEntries(r.odds)).toEqual({ 'bg-cherry': 100, 'bg-bloodmoon': 100, 'avatar-skin-raven.png': 200, 'bg-sunken': 50, 'avatar-skin-drowned.png': 100, 'avatar-skin-empress.png': 25, 'bg-army': 750, 'bg-frostgate': 750, 'bg-dragon': 750, 'bg-palace': 750 });
  });

  test('nothing drops by chance in a spec; E, A and the other S bosses drop only the any-boss four', async ({ page }) => {
    await boot(page);
    const left = await page.evaluate(() => {
      const w = window as any, all = Object.values(w.Bosses.BOSSES) as any[];
      all.forEach((b) => w.__sDrops.roll(b.id));   // webdriver: no luck
      const quiet = w.__sDrops.looks();
      w.__sDropDice = (k: string) => (k.startsWith('look:') ? 0 : 1);
      all.filter((b) => ['E', 'A'].includes(b.rank) || (b.rank === 'S' && b.id !== 'erebus_the_shadow_sovereign')).forEach((b) => w.__sDrops.roll(b.id));
      return [quiet, w.__sDrops.looks()];
    });
    expect(left).toEqual([[], ANY4]);
  });

  test('a found look is claimed, celebrated and kept through a reload; its background too', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => { const w = window as any; w.__sDropDice = (k: string) => (k.startsWith('look:') ? 0 : 1); w.__sDrops.roll('erebus_the_shadow_sovereign'); });
    await expect.poll(() => page.evaluate(() => (window as any).__claims.flat()), { timeout: 10_000 }).toContain(skin('empress'));
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hb_skins_owned_cache') || '{}').skins), { timeout: 10_000 }).toContain(skin('empress'));
    await expect(page.locator('#earn-ce')).toBeVisible({ timeout: 15_000 });
    if (SHOTS) { await page.waitForTimeout(3500); await page.screenshot({ path: SHOTS + '/celebrate.png' }); }
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__openWardrobe);
    expect(await page.evaluate(() => (window as any).__sDrops.looks().sort())).toEqual([skin('empress'), ...ANY4].sort());
    await wardrobe(page, 'Backgrounds');
    const s = await bgState(page);
    expect([s.army, s.cherry]).toEqual([true, false]);
  });

  test('the boss pages name the looks and their odds, then owned', async ({ page }) => {
    await boot(page);
    const lines = (id: string, rank?: string) => page.evaluate(([b, r]) => (window as any).__sDrops.lines(b, r), [id, rank] as const);
    expect(await lines('the_glass_strider')).toEqual(['◆ Cherry Blossom background · 1 in 100', ...ANY4_LINES]);
    expect(await lines('x', 'C')).toEqual(['◆ Blood Moon background · 1 in 100', '◆ Raven Witch look · 1 in 200', ...ANY4_LINES]);
    expect(await lines('x', 'B')).toEqual(['◆ Sunken Temple background · 1 in 50', '◆ Drowned Captain look · 1 in 100', ...ANY4_LINES]);
    expect(await lines('erebus_the_shadow_sovereign')).toEqual(['◆ Shadow Empress look · 1 in 25', ...ANY4_LINES, '🐐 Title: GOAT · 1%']);
    expect(await lines('x', 'A')).toEqual(ANY4_LINES);
    expect(await lines('x', 'E')).toEqual(ANY4_LINES);
    await page.evaluate(() => localStorage.setItem('hb_look_drops_v1', '["bg-cherry", "bg-dragon"]'));
    expect(await lines('the_glass_strider')).toEqual(['◆ Cherry Blossom background · owned', ANY4_LINES[0], ANY4_LINES[1], '◆ The Ember Dragon background · owned', ANY4_LINES[3]]);
    if (SHOTS) {
      await page.evaluate(() => (window as any).openBossFullScreen ? (window as any).openBossFullScreen('erebus_the_shadow_sovereign') : (window as any).__readyHunt.open('erebus_the_shadow_sovereign'));
      await page.locator('#boss-fs-overlay .bfs-sdrop-line').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
      await page.screenshot({ path: SHOTS + '/boss-erebus.png' });
    }
  });

  for (const [name, seed, open] of [
    ['floor 74', tower(74), []],
    ['floor 75', tower(75), []],   // W1568 — the Ember Dragon is a boss drop now
    ['floor 100', tower(100), ['floor100']],
    ['floor 103', tower(100, 103), ['floor100', 'floor101', 'floor102', 'floor103']],
    ['floor 105', tower(100, 105), ['floor100', 'floor101', 'floor102', 'floor103', 'floor104', 'floor105']],
  ] as const) {
    test('a hunter who has already beaten ' + name + ' has its backgrounds', async ({ page }) => {
      await boot(page, { seed: seed as Record<string, string> });
      await wardrobe(page, 'Backgrounds');
      const s = await bgState(page);
      expect(['dragon', 'floor100', ...BGS.filter((b) => b.startsWith('floor'))].filter((b) => s[b]).sort()).toEqual([...open].sort());
    });
  }

  // W1574 — the card says "Reach S+ prestige"; it used to wait for the first star past it. W1575 — S+ starts at 48,000 XP now
  for (const [xp, open] of [[47999, false], [48000, true], [59999, true], [60000, true]] as const) {
    test('Beyond the Peak at ' + xp + ' XP is ' + (open ? 'open' : 'locked'), async ({ page }) => {
      await boot(page, { seed: { hb_points: String(xp), hb_tier_xp_v3: '0' } });
      await wardrobe(page, 'Backgrounds');
      expect((await bgState(page)).splus).toBe(open);
    });
  }

  test('workouts and good nights: the dates outlive the daily maps; Phoenix Monk needs 50 bosses too, Star Judge is the server\'s', async ({ page }) => {
    const past = (n: number, from: string) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from + 'T12:00:00Z') + i * 86_400_000).toISOString().slice(0, 10));
    const today = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    await boot(page, {
      seed: { hb_bosses: JSON.stringify({ the_hollow_crow: { kill_count: 50 } }), hb_rest_iron_v1: JSON.stringify({ w: past(9, '2026-01-01'), n: past(20, '2026-01-01') }), hb_leaderboard: JSON.stringify({ steps_daily: {}, workout_daily: { [today]: 30, '2026-01-01': 45 }, sleep_hours_daily: { [today]: 6.9 } }) },
      progress: { habit: { workouts: 12, nights: 50 }, coop: { wall: 1 } },
    });
    await page.evaluate(() => (window as any).__earn.tick(true));
    await expect.poll(() => page.evaluate(() => (window as any).__claims.flat()), { timeout: 10_000 }).toContain(skin('phoenixmonk'));   // 9 kept + 1 new (the repeat day counts once), and 50 bosses
    await page.evaluate(() => (window as any).__earn.tick(true));
    expect(await page.evaluate(() => (window as any).__claims.flat())).not.toContain(skin('starjudge'));   // the server's to grant
    expect(await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('hb_rest_iron_v1')!); return [o.w.length, o.n.length]; })).toEqual([10, 20]);   // a 6.9-hour night is not one
    await wardrobe(page, 'Backgrounds');
    const s = await bgState(page);
    expect([s.palace, s.frostgate]).toEqual([false, false]);   // W1568 — boss drops now: fifty nights and the Kill Wall open neither
  });

  test('every file ships and is kept offline; the card frames each background on its subject', async ({ page }) => {
    await boot(page);
    const files = [...LOOKS.map((k) => 'assets/busts/avatar-skin-' + k + '-bust.webp'), ...BGS.flatMap((b) => ['assets/backgrounds/lb-bg-' + b + '.webp', 'assets/backgrounds/lb-row-' + b + '.webp'])];
    const bad = await page.evaluate(async (files) => {
      const sw = await fetch('sw.js').then((x) => x.text()), out: string[] = [];
      for (const f of files) { if ((await fetch(f)).status !== 200) out.push('missing ' + f); if (!sw.includes("'/" + f + "'")) out.push('not offline ' + f); }
      return out;
    }, files);
    expect(bad).toEqual([]);
    for (const k of LOOKS) expect(await page.evaluate((f) => new Promise((res) => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res(null); i.src = f; }), skin(k)), k).toEqual([400, 600]);
    for (const [bg, x] of [['dragon', '69%'], ['floor105', '10%'], ['cherry', '39%']] as const) {
      await page.evaluate((b) => (window as any).__pcRender({ found: true, alias: 'Vesper', rankTier: 'S', avatarId: 'avatar-skin-ronin.png', cardBg: 'bg-' + b }, false), bg);
      const css = await page.locator('#pc-sheet .pcc-scene').evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundImage, c.backgroundPosition]; });
      expect(css[0]).toContain('lb-bg-' + bg + '.webp');
      expect(css[1]).toContain(x + ' 40%');
    }
  });

  test('the board: every new look has its headshot and every new background its row cut', async ({ page }) => {
    await boot(page);
    const bgs = ['floor100', ...BGS], names = ['Vesper', 'Orin', 'Lyra', 'Doran', 'Mira', 'Tal', 'Sable', 'Wren', 'Kato', 'Isolde', 'Bram', 'Nyx', 'Juno'];
    const top = bgs.map((b, i) => ({ rank: i + 1, alias: names[i], current_value: 129066 - i * 6200, avatar_id: skin(NEW7[i % 7]), rankTier: ['S', 'A', 'B', 'C', 'D'][i % 5], card_bg: 'bg-' + b, founderSeq: 0, prestige: 0 }));
    await page.evaluate((res) => {
      const A = (window as any).Auth;
      A.fetchLeaderboardTop = async () => res; A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] }); A.fetchStep100kClub = async () => ({ ok: true, members: [] });
      A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
      (window as any).openLeaderboardRanking('step_total');
    }, { ok: true, final: false, week: null, me: null, top });
    const sheet = page.locator('#lb-rank-sheet');
    await expect(sheet).toBeVisible();
    for (let i = 1; i < bgs.length; i++) {
      const row = sheet.locator('.lb-rank-row').filter({ hasText: new RegExp(names[i], 'i') });
      expect(await row.evaluate((el) => getComputedStyle(el).backgroundImage), bgs[i]).toContain('lb-row-' + bgs[i] + '.webp');
      expect(await row.innerHTML(), names[i]).toContain('avatar-skin-' + NEW7[i % 7] + '-bust.webp');
    }
    if (SHOTS) {
      await page.waitForTimeout(2500); await page.screenshot({ path: SHOTS + '/board-1.png' });
      await sheet.locator('.lb-rank-row').filter({ hasText: /tal/i }).evaluate((e) => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(700); await page.screenshot({ path: SHOTS + '/board-mid.png' });
      await sheet.locator('.lb-rank-row').filter({ hasText: /juno/i }).scrollIntoViewIfNeeded(); await page.waitForTimeout(700); await page.screenshot({ path: SHOTS + '/board-2.png' });
    }
  });
});
