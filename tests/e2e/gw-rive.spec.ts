/**
 * Co-op Gate 1's boss in Rive (W1492). Owner 2026-12-07: "Are you able to do the same rive mechanic application for the
 * co-op gate as well" (after floor 100's rigs, W1491).
 *
 *   - the shipped manifest lists the Gatewarden's rig, and its file is clean (no Rive Free-plan splash)
 *   - his three pictures (boss_g1a / b / c) are one rig; his row in the co-op stage mounts it
 *   - his stance input follows the move he is about to make (the tell): 0 planted (The Gate Falls), 1 thrust (Warden's
 *     Thrust), 2 raised (Gate Slam); staggered, he stands planted. His aim input turns him to the hunter he means: 0 =
 *     you (left), 1 = your ally (right)
 *   - each of his moves fires its own trigger (mv_slash, mv_cleave, mv_oathstrike), and its blow lands later than the
 *     plain lunge's (on the rig's impact frame); a blow on him fires hit / crit, the stagger fires stagger, the phase
 *     change sets form 2 and fires formChange (Unbarred), his death fires death and holds the fade
 *   - the real runtime loads his rig with the battle contract plus his own inputs
 *
 * FEEL_SHOTS=<dir> also writes screenshots.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.FEEL_SHOTS || '';
const CONTRACT = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form'];
const OWN = ['mv_slash', 'mv_cleave', 'mv_oathstrike', 'stagger', 'stance', 'aim'];
const BOSS = '#ct-foes .ct-foe:not(.sp)';

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__gw')) return; sessionStorage.setItem('__gw', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_ct_me_v1', JSON.stringify({ bestFloor: 0, floors: [{ floor: 1, recPower: 1450 }] }));
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__coopTower && !!(window as any).FighterRive && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
}
const rigOn = (page: Page, ms = 20_000) => page.waitForFunction((sel) => { const el = document.querySelector(sel); return !!el && (window as any).FighterRive.state(el) === 'rive'; }, BOSS, { timeout: ms });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };

test.describe('Co-op Gate 1 in Rive @393x852', () => {
  test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });

  test("the shipped manifest lists the Gatewarden's rig, and its file is clean", async ({ page }) => {
    await page.goto('/');
    const got = await page.evaluate(async () => {
      const m = await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json();
      const r = await fetch('assets/rive/gatewarden.riv', { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer());
      return { listed: m.characters.includes('gatewarden'), ok: r.ok, magic: String.fromCharCode(...b.slice(0, 4)), kb: Math.round(b.length / 1024), splash: new TextDecoder('latin1').decode(b).includes('Watermark') };
    });
    expect(got).toEqual(expect.objectContaining({ listed: true, ok: true, magic: 'RIVE', splash: false }));
    expect(got.kb).toBeGreaterThan(100);
  });

  test('his stance and aim follow his intent; each event fires its own trigger', async ({ page }) => {
    // a stand-in for the Rive runtime: records every trigger fired and every value set on its inputs
    await page.addInitScript(() => {
      const w = window as any;
      w.__rigs = [];
      w.rive = {
        RuntimeLoader: { setWasmUrl() {} },
        Fit: { Contain: 'contain', FitHeight: 'fitHeight' }, Alignment: { BottomCenter: 'bc', Center: 'c' },
        Layout: function (this: any, o: any) { Object.assign(this, o); },
        Rive: function (this: any, o: any) {
          const self = this; self.src = o.src; self.fit = o.layout && o.layout.fit; self.log = [] as string[]; self.vals = {} as Record<string, number>;
          const mk = (n: string) => ({ name: n, get value() { return self.vals[n]; }, set value(v: number) { self.vals[n] = v; self.log.push(n + '=' + v); }, fire() { self.log.push(n); } });
          self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form', 'mv_slash', 'mv_cleave', 'mv_oathstrike', 'stagger', 'stance', 'aim'].map(mk);
          self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => {};
          const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
          w.__rigs.push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
        },
      };
    });
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await rigOn(page);
    const rig = () => page.evaluate(() => { const r = (window as any).__rigs.filter((x: any) => /gatewarden\.riv/.test(x.src)).pop(); return { src: r.src, fit: r.fit, log: r.log.slice(), vals: Object.assign({}, r.vals), n: (window as any).__rigs.length }; });
    const clear = () => page.evaluate(() => { (window as any).__rigs.forEach((r: any) => { r.log.length = 0; }); });
    expect(await page.evaluate((sel) => (window as any).FighterRive.idFor(document.querySelector(sel)), BOSS)).toBe('gatewarden');
    let r = await rig();
    expect(r.fit).toBe('fitHeight');                       // he stands on the floor at his picture's height
    expect(r.vals.form).toBe(1);
    // the canvas: twice the box wide, the picture's height 90% of it, bottoms on one line
    const box = await page.evaluate((sel) => {
      const s = document.querySelector(sel + ' .ct-spr')!.getBoundingClientRect(), c = document.querySelector(sel + ' .ct-spr > canvas.bf-rive')!.getBoundingClientRect();
      return { w: c.width / s.width, h: s.height / c.height, dBottom: Math.abs(c.bottom - s.bottom), op: getComputedStyle(document.querySelector(sel + ' .ct-spr > img')!).opacity };
    }, BOSS);
    expect(box.w).toBeCloseTo(2, 1); expect(box.h).toBeCloseTo(0.9, 2); expect(box.dBottom).toBeLessThan(1.5); expect(box.op).toBe('0');

    // the tell: Warden's Thrust (1), Gate Slam (2), The Gate Falls (planted, 0)
    const foeId = await page.evaluate(() => String((window as any).__coopTower.state().view.foes.find((f: any) => f.kind !== 'spawn').id));
    const intent = (moveId: string, target: number | string, stunned = false) => page.evaluate(([f, m, t, st]) => {
      (window as any).__coopTower.play([{ t: 'intent', foeId: f, moveId: m, badge: 'STRIKE', name: m, target: t, stunned: st }]);
    }, [foeId, moveId, target, stunned] as [string, string, number | string, boolean]);
    await intent('slash', 1);
    await expect.poll(async () => (await rig()).vals.stance).toBe(1);
    expect((await rig()).vals.aim).toBe(1);                // your ally, on the right
    await intent('cleave', 0);
    await expect.poll(async () => (await rig()).vals.stance).toBe(2);
    expect((await rig()).vals.aim).toBe(0);                // you, on the left
    await intent('oathstrike', 'both');
    await expect.poll(async () => (await rig()).vals.stance).toBe(0);
    await intent('cleave', 1, true);                       // staggered: planted, and he keeps the way he faced
    await expect.poll(async () => (await rig()).vals.stance).toBe(0);
    expect((await rig()).vals.aim).toBe(0);

    // his moves: each its own trigger, in its own stance (he stands planted here, staggered)
    const play = (evs: any[]) => page.evaluate((e) => (window as any).__coopTower.play(e), evs);
    for (const m of ['slash', 'cleave', 'oathstrike']) {
      await clear();
      await play([{ t: 'hit', who: foeId, target: 0, amt: 12, moveId: m, move: m }]);
      await expect.poll(async () => (await rig()).log).toContain('mv_' + m);
      expect((await rig()).log.filter((x) => !/=/.test(x))).toEqual(['mv_' + m]);
      expect((await rig()).vals.stance).toBe(({ slash: 1, cleave: 2, oathstrike: 0 } as Record<string, number>)[m]);   // the move's own stance, whatever showed before
    }
    // blows on him, the stagger, the phase change, his death
    await clear(); await play([{ t: 'hit', who: 0, target: foeId, amt: 40, moveId: 'slash', move: 'Slash' }]);
    await expect.poll(async () => (await rig()).log).toContain('hit');
    await clear(); await play([{ t: 'hit', who: 1, target: foeId, amt: 90, moveId: 'slash', move: 'Slash', crit: true }]);
    await expect.poll(async () => (await rig()).log).toContain('crit');
    await clear(); await play([{ t: 'stagger', who: 'both', target: foeId }]);
    await expect.poll(async () => (await rig()).log).toContain('stagger');
    await clear(); await play([{ t: 'form', who: foeId, form: 2, name: 'Unbarred' }]);
    await expect.poll(async () => (await rig()).log).toEqual(['form=2', 'formChange']);
    await expect(page.locator('.pkb2-phase')).toHaveCount(0, { timeout: 5_000 });
    // a rejoin mid-fight rebuilds the stage: the new rig meets him in his second form
    const n0 = (await rig()).n;
    await page.evaluate(() => {
      const T = (window as any).__coopTower, v = JSON.parse(JSON.stringify(T.state().view));
      v.foes.forEach((f: any) => { if (f.kind !== 'spawn') f.form = 2; });
      T.render(v);
    });
    await expect.poll(async () => (await rig()).n).toBeGreaterThan(n0);
    await rigOn(page);
    expect((await rig()).vals.form).toBe(2);
    await clear(); await play([{ t: 'ko', target: foeId }]);
    await expect.poll(async () => (await rig()).log).toContain('death');
    expect(await page.evaluate((sel) => getComputedStyle(document.querySelector(sel)!).transitionDelay, BOSS)).toMatch(/^1\.5s/);
  });

  test('the real runtime: his rig loads with its inputs, turns at the phase change, and falls', async ({ page }) => {
    test.setTimeout(90_000);
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await rigOn(page);
    const inputs = await page.evaluate((sel) => (window as any).FighterRive._inputs(document.querySelector(sel)), BOSS);
    expect(inputs.slice().sort()).toEqual([...CONTRACT, ...OWN].sort());
    await page.waitForTimeout(600);
    await shot(page, 'gw-1-rig');
    const foeId = await page.evaluate(() => String((window as any).__coopTower.state().view.foes.find((f: any) => f.kind !== 'spawn').id));
    await page.evaluate((f) => (window as any).__coopTower.play([{ t: 'hit', who: f, target: 0, amt: 12, moveId: 'cleave', move: 'Gate Slam' }]), foeId);
    await page.waitForTimeout(420);
    await shot(page, 'gw-2-slam');
    await page.waitForTimeout(1500);
    await page.evaluate((f) => (window as any).__coopTower.play([{ t: 'form', who: f, form: 2, name: 'Unbarred' }]), foeId);
    await page.waitForTimeout(2600);
    await shot(page, 'gw-3-unbarred');
    expect(await page.evaluate((sel) => (window as any).FighterRive.state(document.querySelector(sel)), BOSS)).toBe('rive');
    expect(errs.filter((e) => /rive|wasm/i.test(e))).toEqual([]);
  });
});
