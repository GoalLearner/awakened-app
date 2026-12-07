/**
 * Floor 100 in Rive (W1491). Owner 2026-12-07: "put floor 100 through RIVE, going through all boss attacks, boss
 * transformation, phase 1 and phase 2 attacks/differences, whatever needed to give it more action through rive ...
 * this is the final boss and it has to be dramatic and fun".
 *
 *   - the shipped manifest lists both rigs, and each file is clean (no Rive Free-plan splash)
 *   - phase 1: the sage is a rig with the battle contract plus one trigger per move of his kit
 *     (mv_arrowvolley, mv_snapshot, mv_tumble, mv_flamearrow)
 *   - a swing that names its move fires that move's own trigger; a stance (Tumble) fires its own; a move the rig has
 *     no animation for fires the plain trigger; a stance with no own animation fires nothing
 *   - the phase change: the cinematic plays the Unbound rig's transformation (no 4-point sigil, no rings, no glow
 *     flash), and the battle's boss becomes the Unbound rig (mv_cleave, mv_sunder, mv_slash, mv_focus)
 *
 * FEEL_SHOTS=<dir> also writes screenshots.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.FEEL_SHOTS || '';
const CONTRACT = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form'];
const SAGE = ['mv_arrowvolley', 'mv_snapshot', 'mv_tumble', 'mv_flamearrow'];
const UNBOUND = ['mv_cleave', 'mv_sunder', 'mv_slash', 'mv_focus'];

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
      if (sessionStorage.getItem('__fa')) return; sessionStorage.setItem('__fa', '1');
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
const ready = (page: Page) => expect(page.locator('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 15_000 });
const tapMove = (page: Page) => page.locator('#arena-body .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };
const keepTrading = (page: Page) => page.evaluate(() => {
  const s = (window as any).Arena._live.sess(); if (!s) return;
  // A hit is a share of the hunter's MAX health, uncapped against an outclassed hunter, so floor 100's Snap Shot can
  // kill the test hunter on turn 1. Current health far above max keeps the trade going.
  s.pHP = s.pMax * 1000; s.bHP = s.bMax;
  if (s.pS) { s.pS.guard = 0; s.pS.mods = []; } if (s.bS) { s.bS.guard = 0; s.bS.mods = []; }
  (window as any).Arena._live.paint();
});
const foeSpot = 'pkb-spot-b';

test.describe('floor 100 in Rive @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('the shipped manifest lists both floor 100 rigs, and both files are clean', async ({ page }) => {
    await page.goto('/');
    const got = await page.evaluate(async () => {
      const m = await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json();
      const out: Record<string, { ok: boolean; magic: string; kb: number; splash: boolean }> = {};
      for (const id of ['first_awakened', 'first_awakened_unbound']) {
        const r = await fetch('assets/rive/' + id + '.riv', { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer());
        out[id] = { ok: r.ok && m.characters.includes(id), magic: String.fromCharCode(...b.slice(0, 4)), kb: Math.round(b.length / 1024), splash: new TextDecoder('latin1').decode(b).includes('Watermark') };
      }
      return out;
    });
    for (const id of Object.keys(got)) { expect(got[id]).toEqual(expect.objectContaining({ ok: true, magic: 'RIVE', splash: false })); expect(got[id].kb).toBeGreaterThan(100); }
  });

  test('each move fires its own animation; a move with none fires the plain trigger', async ({ page }) => {
    // a stand-in for the Rive runtime that records every trigger fired; its inputs follow the file it was given
    await page.addInitScript(() => {
      const w = window as any;
      w.__rigs = [];
      w.rive = {
        RuntimeLoader: { setWasmUrl() {} },
        Rive: function (this: any, o: any) {
          const self = this; self.src = o.src; self.fired = [] as string[];
          const mk = (n: string) => ({ name: n, value: 0, fire() { self.fired.push(n); } });
          const own = /first_awakened_unbound/.test(o.src) ? ['mv_cleave', 'mv_sunder', 'mv_slash', 'mv_focus']
            : /first_awakened/.test(o.src) ? ['mv_arrowvolley', 'mv_snapshot', 'mv_tumble', 'mv_flamearrow'] : [];
          self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form'].concat(own).map(mk);
          self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => {};
          const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
          (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
        },
      };
    });
    await boot(page, 100, 40000);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await intoFight(page, 100);
    expect(await page.evaluate((id) => (window as any).FighterRive.idFor(document.getElementById(id)), foeSpot)).toBe('first_awakened');
    await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 15_000 });
    const sage = () => page.evaluate(() => (window as any).__rigs.filter((r: any) => /first_awakened\.riv/.test(r.src)).pop().fired.slice());
    const fire = (name: string, move: string) => page.evaluate(([n, m]) => {
      const BF = (window as any).BattleFeel; const r = (window as any).__rigs.filter((x: any) => /first_awakened\.riv/.test(x.src)).pop(); r.fired.length = 0;
      BF.event(n, 'b', { spot: document.getElementById('pkb-spot-b'), move: m });
    }, [name, move]);
    await fire('attack', 'snapshot'); expect(await sage()).toEqual(['mv_snapshot']);
    await fire('heavyAttack', 'flamearrow'); expect(await sage()).toEqual(['mv_flamearrow']);
    await fire('attack', 'arrowvolley'); expect(await sage()).toEqual(['mv_arrowvolley']);
    await fire('stance', 'tumble'); expect(await sage()).toEqual(['mv_tumble']);
    await fire('attack', 'slash'); expect(await sage()).toEqual(['attack']);      // no own animation: the plain trigger
    await fire('stance', 'brace'); expect(await sage()).toEqual([]);              // a stance with no own animation: nothing
    // a real trade: the boss's turn fires one of his own moves' triggers
    await page.evaluate(() => { (window as any).__rigs.forEach((r: any) => { r.fired.length = 0; }); });
    await keepTrading(page);
    await tapMove(page);
    await ready(page);
    const after = await page.evaluate(() => (window as any).__rigs.map((r: any) => ({ src: r.src, fired: r.fired.slice() })));
    const boss = after.filter((r: any) => /first_awakened\.riv/.test(r.src)).pop();
    expect(boss.fired.some((t: string) => /^mv_(arrowvolley|snapshot|tumble|flamearrow)$/.test(t))).toBe(true);
    const hunter = after.find((r: any) => /avatar-base/.test(r.src));
    if (hunter) expect(hunter.fired.some((t: string) => t.startsWith('mv_'))).toBe(false);   // the hunter's rig has none
  });

  test('the phase change plays the Rive transformation, and the boss becomes the Unbound rig', async ({ page }) => {
    test.setTimeout(120_000);
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    await boot(page, 100, 40000);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
    await intoFight(page, 100);
    await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 20_000 });
    expect((await page.evaluate((id) => (window as any).FighterRive._inputs(document.getElementById(id)), foeSpot)).sort()).toEqual([...CONTRACT, ...SAGE].sort());
    await shot(page, 'fa-1-sage-rig');
    // the next blow ends phase 1
    for (let i = 0; i < 6 && !(await page.locator('.fa-cine').count()); i++) {
      await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s.pHP = s.pMax * 1000; s.bHP = 1; (window as any).Arena._live.paint(); });
      await tapMove(page);
      await page.waitForFunction(() => !!document.querySelector('.fa-cine') || !!document.querySelector('#arena-body .pkb-moves .ar-bmoves.lock'), null, { timeout: 5000 }).catch(() => {});
      await page.waitForFunction(() => !!document.querySelector('.fa-cine') || !!document.querySelector('#arena-body .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]'), null, { timeout: 20_000 });
    }
    const cine = page.locator('.fa-cine');
    await expect(cine).toHaveCount(1);
    await expect(cine).toHaveClass(/\brv\b/, { timeout: 3000 });                   // the rig drew: it plays the transformation
    expect(await page.locator('.fa-cine-sigil, .fa-cine-ring, .fa-cine-flash').count()).toBe(0);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.fa-cine-fig')!).visibility)).toBe('hidden');
    for (const [wait, name] of [[700, 'fa-2-trembles'], [600, 'fa-3-dark'], [600, 'fa-4-fire-spreads'], [700, 'fa-5-burst'], [1000, 'fa-6-unbound']] as [number, string][]) {
      await page.waitForTimeout(wait);
      await shot(page, name);
    }
    await expect(cine).toHaveCount(0, { timeout: 10_000 });
    // the battle's boss is the Unbound rig now, with his own moves
    expect(await page.evaluate((id) => (window as any).FighterRive.idFor(document.getElementById(id)), foeSpot)).toBe('first_awakened_unbound');
    await page.waitForFunction((id) => (window as any).FighterRive.state(document.getElementById(id)) === 'rive', foeSpot, { timeout: 20_000 });
    expect((await page.evaluate((id) => (window as any).FighterRive._inputs(document.getElementById(id)), foeSpot)).sort()).toEqual([...CONTRACT, ...UNBOUND].sort());
    // no red glow around him
    expect(await page.evaluate((id) => getComputedStyle(document.querySelector('#' + id + ' .spr')!).filter, foeSpot)).not.toMatch(/rgba\(229, 40, 40/);
    await ready(page);
    await shot(page, 'fa-7-unbound-rig');
    expect(errs.filter((e) => /rive|wasm/i.test(e))).toEqual([]);
  });
});
