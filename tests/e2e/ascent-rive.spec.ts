/**
 * The Ascent's regular floors in Rive (W1493, batch A). Owner 2026-12-07: "if we were to do rive on all floors on the
 * ascent, how long or difficult would it be?" (the plan was approved: batch A first, the three foes of the floors
 * between the bosses).
 *
 *   - the shipped manifest lists foe_aggressor, foe_sentinel and foe_trickster, and each file is clean (no splash)
 *   - each regular floor's foe becomes its rig (floor 4 Sentinel, 5 Trickster, 6 Strength), with the battle contract
 *     plus one trigger per move of its archetype's kit (app.js ARCH_MOVES)
 *   - a swing that names one of its moves fires that move's own trigger, and a real trade fires one of them
 *   - the real runtime loads each rig with exactly those inputs
 *
 * W1494 (batches B and C, owner 12/08 "do 1-99"): the bosses of floors 10 to 90 the same way. Each boss's rig id is its
 * picture's name (assets/arena/boss_N.webp), and its kit is its boss archetype's (10 Strength, 20 Sentinel, 30 Juggernaut,
 * 40 Trickster, 50 Glass Cannon, 60 Strength, 70 Balanced, 80 Sentinel, 90 Trickster).
 *
 * W1498 (owner 12/08 "make them more dramatic and interactive with their movements", then "Perfect now apply to the other
 * bosses"): each boss rig also has an entrance (intro), braces when the hunter winds up a heavy blow (brace), taunts after
 * it crits the hunter or parries (taunt), and turns enraged at a third of its health (the `hp` input, 0-100). Its artboard
 * has room around the picture (the manifest's "pad"), so its canvas reaches past the fighter's box by that much.
 *
 * FEEL_SHOTS=<dir> also writes screenshots.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.FEEL_SHOTS || '';
const CONTRACT = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form'];
const BOSS_EXTRA = ['intro', 'brace', 'taunt', 'hp'];   // W1498
const FOES: { floor: number; id: string; moves: string[] }[] = [
  { floor: 6, id: 'foe_aggressor', moves: ['cleave', 'sunder', 'slash', 'focus'] },
  { floor: 4, id: 'foe_sentinel', moves: ['arcanebolt', 'manaward', 'dispel', 'siphon'] },
  { floor: 5, id: 'foe_trickster', moves: ['arrowvolley', 'snapshot', 'tumble', 'flamearrow'] },
  { floor: 10, id: 'boss_10', moves: ['cleave', 'sunder', 'slash', 'focus'] },
  { floor: 20, id: 'boss_20', moves: ['arcanebolt', 'manaward', 'dispel', 'siphon'] },
  { floor: 30, id: 'boss_30', moves: ['forcewave', 'manaward', 'dispel', 'shatterhex'] },
  { floor: 40, id: 'boss_40', moves: ['arrowvolley', 'snapshot', 'tumble', 'flamearrow'] },
  { floor: 50, id: 'boss_50', moves: ['oathstrike', 'cleave', 'slash', 'temper'] },
  { floor: 60, id: 'boss_60', moves: ['cleave', 'sunder', 'slash', 'focus'] },
  { floor: 70, id: 'boss_70', moves: ['slash', 'guard', 'focus', 'lunge'] },
  { floor: 80, id: 'boss_80', moves: ['arcanebolt', 'manaward', 'dispel', 'siphon'] },
  { floor: 90, id: 'boss_90', moves: ['arrowvolley', 'snapshot', 'tumble', 'flamearrow'] },
];

async function boot(page: Page, floor: number, pts = 2400) {
  await page.addInitScript(([floor, pts]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__ar')) return; sessionStorage.setItem('__ar', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: pts as number };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: floor, highestCleared: (floor as number) - 1, wins: 0, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, [floor, pts]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
async function intoFight(page: Page, floor: number) {
  await page.evaluate(async (f) => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.querySelector('#arena-body [data-ar="fight"][data-floor="' + f + '"]') as HTMLElement).click();
  }, floor);
  await page.locator('#arena-body [data-ar="introgo"]').click();
  await expect(page.locator('#arena-body .pkb2')).toBeVisible();
  if (await page.locator('#arena-body .pkb2-intro').count()) await page.locator('#arena-body .pkb2-intro').click();
  await ready(page);
}
const ready = (page: Page, timeout = 15_000) => expect(page.locator('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout });
const tapMove = (page: Page) => page.locator('#arena-body .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };
const keepTrading = (page: Page) => page.evaluate(() => {
  const s = (window as any).Arena._live.sess(); if (!s) return;
  s.pHP = s.pMax * 1000; s.bHP = s.bMax * 1000;   // a low floor's foe dies to one blow of the test hunter
  if (s.pS) { s.pS.guard = 0; s.pS.mods = []; } if (s.bS) { s.bS.guard = 0; s.bS.mods = []; }
  (window as any).Arena._live.paint();
});
const foeSpot = 'pkb-spot-b';

test.describe('the Ascent foes in Rive @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('the shipped manifest lists the foe and boss rigs, and each file is clean', async ({ page }) => {
    await page.goto('/');
    const got = await page.evaluate(async (ids) => {
      const m = await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json();
      const out: Record<string, { ok: boolean; magic: string; kb: number; splash: boolean }> = {};
      for (const id of ids) {
        const r = await fetch('assets/rive/' + id + '.riv', { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer());
        out[id] = { ok: r.ok && m.characters.includes(id), magic: String.fromCharCode(...b.slice(0, 4)), kb: Math.round(b.length / 1024), splash: new TextDecoder('latin1').decode(b).includes('Watermark') };
      }
      return out;
    }, FOES.map((f) => f.id));
    for (const id of Object.keys(got)) { expect(got[id]).toEqual(expect.objectContaining({ ok: true, magic: 'RIVE', splash: false })); expect(got[id].kb).toBeGreaterThan(100); }
  });

  for (const foe of FOES) {
    test(`floor ${foe.floor}: ${foe.id} fires its own move animations`, async ({ page }) => {
      await page.addInitScript((own) => {
        const w = window as any;
        w.__rigs = [];
        w.rive = {
          RuntimeLoader: { setWasmUrl() {} },
          Rive: function (this: any, o: any) {
            const self = this; self.src = o.src; self.fired = [] as string[];
            const mk = (n: string) => ({ name: n, value: 0, fire() { self.fired.push(n); } });
            self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form']
              .concat(/(foe_|boss_)\w+\.riv/.test(o.src) ? own.map((m: string) => 'mv_' + m) : []).map(mk);
            self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => {};
            const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
            (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
          },
        };
      }, foe.moves);
      await boot(page, foe.floor);
      await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
      await intoFight(page, foe.floor);
      expect(await page.evaluate((id) => (window as any).FighterRive.idFor(document.getElementById(id)), foeSpot)).toBe(foe.id);
      await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 15_000 });
      const re = new RegExp(foe.id + '\\.riv');
      for (const m of foe.moves) {
        const fired = await page.evaluate(([mv, src]) => {
          const r = (window as any).__rigs.filter((x: any) => new RegExp(src).test(x.src)).pop(); r.fired.length = 0;
          (window as any).BattleFeel.event('attack', 'b', { spot: document.getElementById('pkb-spot-b'), move: mv });
          return r.fired.slice();
        }, [m, re.source]);
        // a stance-type move (Mana Ward, Tumble, Focus) may come in as a stance in the game; as a swing it still fires its own
        expect(fired).toEqual(['mv_' + m]);
      }
      // a real trade: the foe's turn fires one of its own moves' triggers
      await page.evaluate(() => { (window as any).__rigs.forEach((r: any) => { r.fired.length = 0; }); });
      let any = false;
      for (let i = 0; i < 3 && !any; i++) {
        await keepTrading(page);
        await tapMove(page);
        await ready(page);
        const boss = await page.evaluate((src) => (window as any).__rigs.filter((r: any) => new RegExp(src).test(r.src)).pop().fired.slice(), re.source);
        any = boss.some((t: string) => foe.moves.some((m) => t === 'mv_' + m));
      }
      expect(any).toBe(true);
    });
  }

  test('a boss rig enters, braces, taunts, turns enraged, and has room past its picture', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as any;
      w.__rigs = [];
      w.rive = {
        RuntimeLoader: { setWasmUrl() {} },
        Rive: function (this: any, o: any) {
          const self = this; self.src = o.src; self.fired = [] as string[]; self.canvas = o.canvas;
          const mk = (n: string) => ({ name: n, value: n === 'hp' ? 100 : 0, fire() { self.fired.push(n); } });
          self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form', 'intro', 'brace', 'taunt', 'hp'].map(mk);
          self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => {};
          const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
          (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
        },
      };
    });
    await boot(page, 30);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await intoFight(page, 30);
    await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 15_000 });
    const rig = () => page.evaluate(() => { const r = (window as any).__rigs.filter((x: any) => /boss_30\.riv/.test(x.src)).pop();
      return { fired: r.fired.slice(), hp: r.ins.find((i: any) => i.name === 'hp').value }; });
    // the entrance plays once, as the rig takes over
    expect((await rig()).fired).toContain('intro');
    // its canvas reaches 15% past each side of the box and 10% above it; the bottom (its feet) stays on the box's
    const geo = await page.evaluate(() => {
      const spr = document.querySelector('#pkb-spot-b .spr') as HTMLElement, cv = spr.querySelector('canvas.bf-rive') as HTMLElement;
      const a = spr.getBoundingClientRect(), b = cv.getBoundingClientRect();
      return { l: (a.left - b.left) / a.width, r: (b.right - a.right) / a.width, t: (a.top - b.top) / a.height, bot: Math.abs(b.bottom - a.bottom) };
    });
    expect(geo.l).toBeCloseTo(0.15, 2); expect(geo.r).toBeCloseTo(0.15, 2); expect(geo.t).toBeCloseTo(0.1, 2); expect(geo.bot).toBeLessThan(1);
    const clear = () => page.evaluate(() => { (window as any).__rigs.forEach((r: any) => { r.fired.length = 0; }); });
    // the hunter winds up a heavy blow: the boss braces
    await clear();
    await page.evaluate(() => (window as any).BattleFeel.event('heavyAttack', 'p', { spot: document.getElementById('pkb-spot-p') }));
    expect((await rig()).fired).toEqual(['brace']);
    // a plain swing does not
    await clear();
    await page.evaluate(() => (window as any).BattleFeel.event('attack', 'p', { spot: document.getElementById('pkb-spot-p') }));
    expect((await rig()).fired).toEqual([]);
    // the boss crits the hunter: a beat later it taunts; a killing crit does not
    await clear();
    await page.evaluate(() => (window as any).BattleFeel.event('crit', 'p', { spot: document.getElementById('pkb-spot-p') }));
    expect((await rig()).fired).toEqual([]);
    await expect.poll(async () => (await rig()).fired).toEqual(['taunt']);
    await clear();
    await page.evaluate(() => (window as any).BattleFeel.event('crit', 'p', { spot: document.getElementById('pkb-spot-p'), kill: true }));
    await page.waitForTimeout(800);
    expect((await rig()).fired).toEqual([]);
    // it parries: it taunts too
    await page.evaluate(() => (window as any).BattleFeel.event('guard', 'b', { spot: document.getElementById('pkb-spot-b'), parry: true }));
    await expect.poll(async () => (await rig()).fired).toEqual(['guard', 'taunt']);
    // its health reaches the rig as 0-100
    await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s.bHP = Math.round(s.bMax * 0.3); (window as any).Arena._live.paint(); });
    expect((await rig()).hp).toBe(30);
    // once it is dead it taunts no more
    await page.evaluate(() => (window as any).BattleFeel.event('death', 'b', { spot: document.getElementById('pkb-spot-b') }));
    await clear();
    await page.evaluate(() => (window as any).BattleFeel.event('crit', 'p', { spot: document.getElementById('pkb-spot-p') }));
    await page.waitForTimeout(800);
    expect((await rig()).fired).toEqual([]);
  });

  for (const foe of FOES) {
    test(`floor ${foe.floor}: the real runtime loads ${foe.id} with its contract and kit`, async ({ page }) => {
      test.setTimeout(90_000);
      const errs: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(String(e)));
      await boot(page, foe.floor);
      await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
      await intoFight(page, foe.floor);
      await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 20_000 });
      expect((await page.evaluate((id) => (window as any).FighterRive._inputs(document.getElementById(id)), foeSpot)).sort())
        .toEqual([...CONTRACT, ...(/^boss_/.test(foe.id) ? BOSS_EXTRA : []), ...foe.moves.map((m) => 'mv_' + m)].sort());
      await shot(page, 'ascent-' + foe.id);
      await keepTrading(page);
      await tapMove(page);
      await page.waitForTimeout(300);
      await shot(page, 'ascent-' + foe.id + '-trade');
      await ready(page);
      expect(errs.filter((e) => /rive|wasm/i.test(e))).toEqual([]);
    });
  }
});

/**
 * W1527 — Beyond the Summit in Rive (owner 2026-12-11: "RIVE needs to animate the boss floors 101-103"). The bosses past
 * floor 100 the same way as 10-90 (intro, brace, taunt, the `hp` input, one trigger per move of the kit):
 *   - floor 101: each claimant is its own rig, named by its picture (boss_101a The Usurper, boss_101b The Pretender);
 *     a move fires only on the claimant that makes it
 *   - floor 102: each of the dragon's three heads is its own rig, cut from its window of the one picture (boss_102_fire,
 *     _fang, _smoke, by the spot's third). With a rig on, the head's window keeps still (no CSS reach) and the whole
 *     dragon under the heads steps aside
 *   - floor 103: each of the Juggernaut's four forms is a rig of its own picture (boss_103 ... boss_103_4). At a form
 *     change the old rig plays it out, then the new picture's rig takes over and makes its entrance
 */
const BEYOND: { floor: number; id: string; moves: string[] }[] = [
  { floor: 101, id: 'boss_101a', moves: ['cleave', 'rend', 'slash', 'focus'] },
  { floor: 101, id: 'boss_101b', moves: ['flamearrow', 'arrowvolley', 'snapshot', 'tumble'] },
  { floor: 102, id: 'boss_102_fire', moves: ['firebreath', 'inferno', 'scorch', 'kindle'] },
  { floor: 102, id: 'boss_102_fang', moves: ['maul', 'gnash', 'snap', 'bellow'] },
  { floor: 102, id: 'boss_102_smoke', moves: ['smokecloud', 'ashgust', 'cinder', 'shroud'] },
  { floor: 103, id: 'boss_103', moves: ['shacklebash', 'harden'] },
  { floor: 103, id: 'boss_103_2', moves: ['shacklebash', 'chainlash', 'harden', 'earthbreaker'] },
  { floor: 103, id: 'boss_103_3', moves: ['shacklebash', 'chainlash', 'earthbreaker', 'chainstorm', 'chainflail'] },
  { floor: 103, id: 'boss_103_4', moves: ['shacklebash', 'chainlash', 'chainstorm', 'worldbreaker', 'chainflail'] },
];
async function intoBeyond(page: Page, floor: number) {
  await page.evaluate((f) => { const s = JSON.parse(localStorage.getItem('hb_arena_v2') || '{}'); Object.assign(s, { currentFloor: 100, highestCleared: 100, beyondCleared: f - 1, wins: 100 }); localStorage.setItem('hb_arena_v2', JSON.stringify(s)); }, floor);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(floor === 101 ? '#arena-body #tw-hero [data-ar="fight"][data-floor="101"]' : '#arena-body .tw-band--beyond [data-floor="' + floor + '"]').click();
  await page.locator('#arena-body [data-ar="introgo"]').click();
  await expect(page.locator('#arena-body .pkb2')).toBeVisible();
  if (await page.locator('#arena-body .pkb2-intro').count()) await page.locator('#arena-body .pkb2-intro').click();
  await ready(page);
}
const stubRive = (page: Page) => page.addInitScript((kits) => {
  const w = window as any;
  w.__rigs = [];
  w.rive = {
    RuntimeLoader: { setWasmUrl() {} },
    Rive: function (this: any, o: any) {
      const self = this; self.src = o.src; self.fired = [] as string[];
      const id = (/(boss_\w+)\.riv/.exec(o.src) || [])[1];
      const mk = (n: string) => ({ name: n, value: n === 'hp' ? 100 : 0, fire() { self.fired.push(n); } });
      self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form', 'intro', 'brace', 'taunt', 'hp']
        .concat((kits[id] || []).map((m: string) => 'mv_' + m)).map(mk);
      self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => { self.gone = true; };
      const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
      (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
    },
  };
}, Object.fromEntries(BEYOND.map((b) => [b.id, b.moves])));
const spotsOf = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe')].map((s) => ({ id: s.id, rig: (window as any).FighterRive.idFor(s), state: (window as any).FighterRive.state(s) })));
// a move made by the monster in that spot: only its own rig plays it
const fireOn = (page: Page, spotId: string, mv: string) => page.evaluate(([sid, m]) => {
  const w = window as any; w.__rigs.forEach((r: any) => { r.fired.length = 0; });
  w.BattleFeel.event('attack', 'b', { spot: document.getElementById(sid), move: m });
  return w.__rigs.filter((r: any) => !r.gone && r.fired.length).map((r: any) => (/(boss_\w+)\.riv/.exec(r.src) || [])[1] + ':' + r.fired.join(','));
}, [spotId, mv]);

test.describe('Beyond the Summit in Rive @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('the shipped manifest lists the nine rigs of floors 101-103 with their room, each file clean; the one Juggernaut rig is gone', async ({ page }) => {
    await page.goto('/');
    const got = await page.evaluate(async (ids) => {
      const m = await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json();
      const out: Record<string, { ok: boolean; magic: string; kb: number; splash: boolean; pad: number[] }> = {};
      for (const id of ids) {
        const r = await fetch('assets/rive/' + id + '.riv', { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer());
        out[id] = { ok: r.ok && m.characters.includes(id), magic: String.fromCharCode(...b.slice(0, 4)), kb: Math.round(b.length / 1024), splash: new TextDecoder('latin1').decode(b).includes('Watermark'), pad: m.pad[id] };
      }
      return { out, jugg: m.characters.includes('eternal_juggernaut') };
    }, BEYOND.map((f) => f.id));
    for (const id of Object.keys(got.out)) {
      expect(got.out[id]).toEqual(expect.objectContaining({ ok: true, magic: 'RIVE', splash: false }));
      expect(got.out[id].kb).toBeGreaterThan(100);
      expect(got.out[id].pad).toEqual(/^boss_102_/.test(id) ? [0.12, 0.04, 0.12] : [0.15, 0.1, 0.15]);
    }
    expect(got.jugg).toBe(false);
  });

  test('floor 101: each claimant is its own rig, and a move plays only on the claimant that makes it', async ({ page }) => {
    await stubRive(page);
    await boot(page, 100);
    await intoBeyond(page, 101);
    await page.waitForFunction(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe')].every((s) => (window as any).FighterRive.state(s) === 'rive'), null, { timeout: 15_000 });
    const sp = await spotsOf(page);
    expect(sp.map((s) => s.rig).sort()).toEqual(['boss_101a', 'boss_101b']);
    const usurper = sp.find((s) => s.rig === 'boss_101a')!.id, pretender = sp.find((s) => s.rig === 'boss_101b')!.id;
    // both make their entrance; the pictures step aside
    expect(await page.evaluate(() => (window as any).__rigs.filter((r: any) => !r.gone && /boss_/.test(r.src) && r.fired.includes('intro')).length)).toBe(2);
    expect(await fireOn(page, usurper, 'cleave')).toEqual(['boss_101a:mv_cleave']);
    expect(await fireOn(page, pretender, 'flamearrow')).toEqual(['boss_101b:mv_flamearrow']);
    expect(await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe .spr > img')].map((i) => getComputedStyle(i).opacity))).toEqual(['0', '0']);
    await shot(page, 'beyond-101-stub');
  });

  test('floor 102: each head is its own window rig; with the rigs on, the windows keep still and the whole-dragon picture steps aside', async ({ page }) => {
    await stubRive(page);
    await boot(page, 100);
    await intoBeyond(page, 102);
    await page.waitForFunction(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe')].every((s) => (window as any).FighterRive.state(s) === 'rive'), null, { timeout: 15_000 });
    const sp = await spotsOf(page);
    const byThird = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe.head')].map((s) => [(/(?:^|\s)t(\d)/.exec(s.className) || [])[1], (window as any).FighterRive.idFor(s)]).sort());
    expect(byThird).toEqual([['0', 'boss_102_fire'], ['1', 'boss_102_fang'], ['2', 'boss_102_smoke']]);
    for (const [rig, mv] of [['boss_102_fire', 'firebreath'], ['boss_102_fang', 'maul'], ['boss_102_smoke', 'smokecloud']]) {
      expect(await fireOn(page, sp.find((s) => s.rig === rig)!.id, mv)).toEqual([rig + ':mv_' + mv]);
    }
    const css = await page.evaluate(() => ({
      heads: [...document.querySelectorAll('#pkb-stage .pkb-spot.head .spr > .ar-head')].map((h) => getComputedStyle(h).opacity),
      base: getComputedStyle(document.querySelector('#pkb-stage .pkb2-dragonbase')!).opacity,
      reach: (() => { const s = document.querySelector('#pkb-stage .pkb-spot.head') as HTMLElement; s.classList.add('atk-magic'); const a = getComputedStyle(s.querySelector('.spr')!).animationName; s.classList.remove('atk-magic'); return a; })(),
    }));
    expect(css).toEqual({ heads: ['0', '0', '0'], base: '0', reach: 'none' });
    await shot(page, 'beyond-102-stub');
  });

  test('floor 103: the Dormant form is its own rig; at the first seal its rig plays the change, then the Awakened rig takes over and enters', async ({ page }) => {
    await stubRive(page);
    await boot(page, 100);
    await intoBeyond(page, 103);
    await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 15_000 });
    expect(await page.evaluate((id) => (window as any).FighterRive.idFor(document.getElementById(id)), foeSpot)).toBe('boss_103');
    expect(await fireOn(page, foeSpot, 'shacklebash')).toEqual(['boss_103:mv_shacklebash']);
    // the game swaps the picture, then reports the form change (app.js _pkbJuggEvolve)
    const fired = await page.evaluate(() => {
      const w = window as any, sp = document.getElementById('pkb-spot-b')!;
      w.__rigs.forEach((r: any) => { r.fired.length = 0; });
      sp.querySelector('.spr img')!.setAttribute('src', 'assets/arena/boss_103_2.webp');
      w.BattleFeel.formChange(document.getElementById('pkb-stage'), { side: 'b', form: 1 });
      return w.__rigs.filter((r: any) => !r.gone && /boss_/.test(r.src)).map((r: any) => (/(boss_\w+)\.riv/.exec(r.src) || [])[1] + ':' + r.fired.join(','));
    });
    expect(fired).toEqual(['boss_103:formChange']);
    await page.waitForFunction(() => (window as any).__rigs.some((r: any) => /boss_103_2\.riv/.test(r.src)) && (window as any).FighterRive.state(document.getElementById('pkb-spot-b')) === 'rive', null, { timeout: 5_000 });
    expect(await page.evaluate(() => (window as any).__rigs.filter((r: any) => !r.gone && /boss_/.test(r.src)).map((r: any) => (/(boss_\w+)\.riv/.exec(r.src) || [])[1] + ':' + r.fired.join(',')))).toEqual(['boss_103_2:intro']);
    expect(await fireOn(page, foeSpot, 'earthbreaker')).toEqual(['boss_103_2:mv_earthbreaker']);
  });

  for (const fl of [101, 102, 103]) {
    test(`floor ${fl}: the real runtime loads every rig with its contract and kit`, async ({ page }) => {
      test.setTimeout(90_000);
      const errs: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      page.on('pageerror', (e) => errs.push(String(e)));
      await boot(page, 100);
      await intoBeyond(page, fl);
      await page.waitForFunction(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe')].every((s) => (window as any).FighterRive.state(s) === 'rive'), null, { timeout: 20_000 });
      const live = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot.foe')].map((s) => ({ id: (window as any).FighterRive.idFor(s), ins: (window as any).FighterRive._inputs(s).sort() })));
      for (const f of live) {
        const want = BEYOND.find((b) => b.id === f.id)!;
        expect(f.ins).toEqual([...CONTRACT, ...BOSS_EXTRA, ...want.moves.map((m) => 'mv_' + m)].sort());
      }
      expect(live.map((f) => f.id).sort()).toEqual(BEYOND.filter((b) => b.floor === fl && (fl !== 103 || b.id === 'boss_103')).map((b) => b.id).sort());
      await shot(page, 'beyond-' + fl);
      if (fl === 103) {   // each later form's file loads with its own kit too (the picture swapped, the change reported)
        for (const [form, id] of [[1, 'boss_103_2'], [2, 'boss_103_3'], [3, 'boss_103_4']] as [number, string][]) {
          await page.evaluate(([n, pic]) => {
            document.querySelector('#pkb-spot-b .spr img')!.setAttribute('src', 'assets/arena/' + pic + '.webp');
            (window as any).BattleFeel.formChange(document.getElementById('pkb-stage'), { side: 'b', form: n });
          }, [form, id] as [number, string]);
          const want = [...CONTRACT, ...BOSS_EXTRA, ...BEYOND.find((b) => b.id === id)!.moves.map((m) => 'mv_' + m)].sort();
          await page.waitForFunction((w) => { const s = document.getElementById('pkb-spot-b'); return (window as any).FighterRive.state(s) === 'rive' && JSON.stringify((window as any).FighterRive._inputs(s).sort()) === JSON.stringify(w); },
            want, { timeout: 20_000 }).catch(() => {});
          expect((await page.evaluate(() => (window as any).FighterRive._inputs(document.getElementById('pkb-spot-b')))).sort())
            .toEqual([...CONTRACT, ...BOSS_EXTRA, ...BEYOND.find((b) => b.id === id)!.moves.map((m) => 'mv_' + m)].sort());
          await shot(page, 'beyond-103-form' + (form + 1));
        }
      }
      await keepTrading(page);
      await tapMove(page);
      await ready(page, 30_000);   // floor 102's three heads answer in turn: 13 to 15 s at 1x (measured 2026-12-20)
      expect(errs.filter((e) => /rive|wasm/i.test(e))).toEqual([]);
    });
  }
});
