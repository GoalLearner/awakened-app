/**
 * W1545 — floor 105, the Architect, in Rive: nine rigs (tools/rive/arch_rigs.py, cut by split_arch.py).
 *
 *   boss_105 (Act I's Architect), boss_105_foundry (it stokes: its attack is a pour), boss_105_construct (cast by the
 *   Foundry), boss_105_frame (Act II's body: knocked down, it gets up), the four Crowns boss_105_siege / _vault / _oracle
 *   / _reliquary, and boss_105_burning (Act III). Each has the battle contract and the bosses' brace, taunt and hp; the
 *   Construct and the Frame also `revive` (the one way out of death: the same picture comes back in the same spot, so
 *   the same rig, which must get up). Each has its painting's glow on its own state machine layer, "Glow".
 *
 * Pinned here:
 *   - the manifest lists the nine with their room ("pad"), and each file is clean (no Rive splash);
 *   - Act I: his rig and the Foundry's stand over their pictures; the Construct's rig comes with the first cast; its fall
 *     folds the rig (death) and the next cast gets it up again (revive) — one Construct rig, never a second;
 *   - Act II: the Crown's rig and the Frame's; the Crown turning hands over to the new Crown's rig (one rig in its spot);
 *     the Frame knocked down folds (death) and rising gets up (revive);
 *   - Act III: him burning, one rig; the killing blow kills it;
 *   - FighterRive.fire(spot, 'revive') does nothing to a rig that is not down;
 *   - the real runtime loads every rig of a run with exactly its inputs; EXIT leaves no rig canvas behind;
 *   - Rive off (BATTLE_FEEL.rive.enabled = false): the paintings, exactly as before.
 */
import { test, expect, Page } from '@playwright/test';

const IDS = ['boss_105', 'boss_105_foundry', 'boss_105_construct', 'boss_105_frame', 'boss_105_siege', 'boss_105_vault', 'boss_105_oracle', 'boss_105_reliquary', 'boss_105_burning'];
const CROWNS = ['boss_105_siege', 'boss_105_vault', 'boss_105_oracle', 'boss_105_reliquary'];
const CONTRACT = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form', 'brace', 'taunt', 'hp'];
const inputsOf = (id: string) => [...CONTRACT, ...(/boss_105_(construct|frame)$/.test(id) ? ['revive'] : [])].sort();

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#aw-notice{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__f105r')) return; sessionStorage.setItem('__f105r', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: 104, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
// a stand-in runtime: draws a block (so the rig "shows" the fighter), records what is fired at it and its number inputs
const stubRive = (page: Page) => page.addInitScript(() => {
  const w = window as any;
  w.__rigs = [];
  w.rive = {
    RuntimeLoader: { setWasmUrl() {} },
    Rive: function (this: any, o: any) {
      const self = this; self.src = o.src; self.fired = [] as string[]; self.canvas = o.canvas; self.cleaned = false;
      const mk = (n: string) => ({ name: n, value: n === 'hp' ? 100 : 0, fire() { self.fired.push(n); } });
      self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form', 'brace', 'taunt', 'hp']
        .concat(/boss_105_(construct|frame)\.riv/.test(o.src) ? ['revive'] : []).map(mk);
      self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => { self.cleaned = true; };
      const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
      (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
    },
  };
});
const B = '#arena-body';
const DLG = B + ' .dlg';
const MOVES = B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]';
const sess = (page: Page, fn: string) => page.evaluate(fn);
const tapMove = (page: Page) => page.locator(MOVES).first().click();
const nextBox = async (page: Page) => {
  await page.waitForTimeout(180);
  if (!(await page.locator(DLG + '.ready').count())) await page.locator(DLG).click();
  if (await page.locator(DLG + ':not(.bye)').count()) await page.locator(DLG + ':not(.bye)').click({ timeout: 4_000 }).catch(() => {});
};
const waitAny = (page: Page) => Promise.race([
  page.locator(MOVES).first().waitFor({ timeout: 30_000 }),
  page.locator(DLG).waitFor({ timeout: 30_000 }),
  page.locator(B + ' .archi-end').waitFor({ timeout: 30_000 }),
  page.locator(B + ' [data-ar="next"]').waitFor({ timeout: 30_000 }),
  page.locator(B + ' .pkb2-result').waitFor({ timeout: 30_000 }),
]).catch(() => {});
// control back: tap through every box; the scenes play by themselves
const settle = async (page: Page) => {
  for (let i = 0; i < 40; i++) {
    await waitAny(page);
    if (await page.locator(DLG).count()) { await nextBox(page); await page.waitForTimeout(220); continue; }
    return;
  }
};
const calm = (page: Page) => sess(page, `(() => { const s = Arena._live.sess(); s.m.bot.attack = 1; (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack = 1; });
  s.pHP = s.pMax; s.pS.stun = 0; Arena._live.paint(); })()`);
const soft = (page: Page, on: boolean) => sess(page, `(() => { const s = Arena._live.sess(); if (${on}) { if (s.__a == null) s.__a = s.m.player.attack; s.m.player.attack = 1; } else if (s.__a != null) { s.m.player.attack = s.__a; delete s.__a; } })()`);
// a turn where nobody falls
const softTurn = async (page: Page) => { await calm(page); await soft(page, true); await tapMove(page); await settle(page); await soft(page, false); };
// the loaded foe just over a mark (or at 1 HP), and one big blow; a miss swings again (as ascent-floor-105.spec.ts)
const blow = async (page: Page, frac: number) => {
  for (let k = 0; k < 4; k++) {
    const before = JSON.parse(await sess(page, 'JSON.stringify((({ _alch, target }) => ({ act: _alch.act, fi: target }))(Arena._live.sess()))') as string);
    await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
      if (s._alch.act === 1 && s.turn % 3 === 0) s.turn++;   // after two misses the kill fell on the Foundry's casting turn, and a new Construct stood at once
      s.__b = s.m.player.attack; s.m.player.attack = Math.max(s.m.player.attack, 1) * 400; Arena._live.paint(); })()`);
    await tapMove(page);
    await sess(page, `(() => { const s = Arena._live.sess(); if (s.__b != null) { s.m.player.attack = s.__b; delete s.__b; } })()`);
    const took = await sess(page, `(() => { const s = Arena._live.sess(); return s.done || s._alch.act !== ${before.act} || !!(s.foes && s.foes[${before.fi}] && s.foes[${before.fi}].dead); })()`);
    if (took) return;
    await settle(page);
    if (k < 3) await calm(page);
  }
};
// the scene that turns the act (x1: Act II, x2: Act III), or the act already turned (a fast scene can be over before a poll)
const waitCine = async (page: Page, kind: string) => {
  const act = kind === 'x1' ? 2 : 3;
  for (let i = 0; i < 300; i++) {
    if (await sess(page, '(() => { const s = Arena._live.sess(); return Arena._live.cine().kind === "' + kind + '" || !!(s && s._alch && s._alch.act >= ' + act + '); })()')) return true;
    if (await page.locator(DLG).count()) await nextBox(page).catch(() => {}); else await page.waitForTimeout(100);   // a box can go between the count and the tap
  }
  return false;
};
const A = (page: Page) => sess(page, 'JSON.stringify((({ _alch: a, foes, target }) => ({ act: a.act, dead: (foes || []).map((f) => !!f.dead), target }))(Arena._live.sess()))').then((x) => JSON.parse(x as string));
const toAct1 = async (page: Page) => {
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="105"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await settle(page);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  await calm(page);
};
const spotSel = (fi: number) => B + ' .pkb-spot.duo[data-fi="' + fi + '"]';
const idOf = (page: Page, sel: string) => page.evaluate((sel) => { const el = document.querySelector(sel); return el ? (window as any).FighterRive.idFor(el) : null; }, sel);
const waitRig = (page: Page, sel: string, id: string, ms = 20_000) => page.waitForFunction(([sel, id]) => {
  const el = document.querySelector(sel); const FR = (window as any).FighterRive;
  return !!el && FR.idFor(el) === id && FR.state(el) === 'rive';
}, [sel, id], { timeout: ms });
const canvases = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('#arena-body .pkb-spot.foe canvas.bf-rive')).map((cv) => {
  const im = (cv.closest('.spr') as HTMLElement).querySelector('img') as HTMLImageElement;
  return (im.getAttribute('src') || '').split('/').pop();
}).sort());
const stub = (page: Page, id: string) => page.evaluate((id) => {
  const all = (window as any).__rigs.filter((x: any) => x.src.endsWith('/' + id + '.riv'));
  const r = all[all.length - 1];
  return r ? { fired: r.fired.slice(), hp: r.ins.find((i: any) => i.name === 'hp').value, cleaned: r.cleaned, n: all.length } : null;
}, id);

test.describe('W1545 — floor 105 in Rive @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('the manifest lists the nine rigs with their room, and each file is clean', async ({ page }) => {
    await page.goto('/');
    const got = await page.evaluate(async (ids) => {
      const m = await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json();
      const out: Record<string, any> = {};
      for (const id of ids) {
        const r = await fetch('assets/rive/' + id + '.riv', { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer());
        const txt = new TextDecoder('latin1').decode(b);
        out[id] = { listed: m.characters.includes(id), pad: m.pad[id], ok: r.ok, magic: String.fromCharCode(...b.slice(0, 4)), kb: Math.round(b.length / 1024), splash: txt.includes('Watermark') || txt.includes('NuRive') };
      }
      return out;
    }, IDS);
    for (const id of IDS) {
      expect(got[id]).toEqual(expect.objectContaining({ listed: true, pad: [0.08, 0.06, 0.08], ok: true, magic: 'RIVE', splash: false }));
      expect(got[id].kb).toBeGreaterThan(100);
      expect(got[id].kb).toBeLessThan(1600);   // phone memory: three of them load at once in Act I
    }
  });

  test('Act I\'s rigs, the Construct folds and gets up; the Crown hands over, the Frame folds and gets up; Burning; the killing blow kills the rig', async ({ page }) => {
    test.setTimeout(420_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await stubRive(page);
    await boot(page);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await toAct1(page);
    // ── Act I: him and the Foundry over their pictures
    await waitRig(page, spotSel(0), 'boss_105');
    await waitRig(page, spotSel(1), 'boss_105_foundry');
    // revive does nothing to a rig that is not down
    expect(await page.evaluate(() => (window as any).FighterRive.fire(document.querySelector('#arena-body .pkb-spot.duo[data-fi="0"]'), 'revive'))).toBe(false);
    // the first cast: the Construct's rig in its spot
    for (let k = 0; k < 6 && (await A(page)).dead[2]; k++) await softTurn(page);
    expect((await A(page)).dead).toEqual([false, false, false]);
    await waitRig(page, spotSel(2), 'boss_105_construct');
    expect(await canvases(page)).toEqual(['boss_105.webp', 'boss_105_construct.webp', 'boss_105_foundry.webp']);
    expect(await page.evaluate(() => (window as any).FighterRive.fire(document.querySelector('#arena-body .pkb-spot.duo[data-fi="2"]'), 'revive'))).toBe(false);
    // its fall folds it; the next cast (the same picture, the same rig) gets it up
    await page.locator(B + ' .pkb-plate.duo[data-fi="2"]').click();
    expect((await A(page)).target).toBe(2);
    await calm(page);
    await blow(page, 0);
    await settle(page);
    expect((await A(page)).dead[2]).toBe(true);
    await expect.poll(async () => (await stub(page, 'boss_105_construct'))!.fired).toContain('death');
    expect((await stub(page, 'boss_105_construct'))!.fired).not.toContain('revive');
    for (let k = 0; k < 6 && (await A(page)).dead[2]; k++) await softTurn(page);
    expect((await A(page)).dead[2]).toBe(false);
    await expect.poll(async () => (await stub(page, 'boss_105_construct'))!.fired).toContain('revive');
    const c = (await stub(page, 'boss_105_construct'))!;
    expect(c.n).toBe(1);   // one Construct rig, never a second
    expect(c.fired.lastIndexOf('revive')).toBeGreaterThan(c.fired.lastIndexOf('death'));
    // ── his fall: Act II, the Crown's rig and the Frame's
    await page.locator(B + ' .pkb-plate.duo[data-fi="0"]').click();
    await calm(page);
    await blow(page, 0);
    expect(await waitCine(page, 'x1')).toBe(true);
    await settle(page);
    await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
    expect((await A(page)).act).toBe(2);
    const crown0 = await idOf(page, spotSel(0));
    expect(CROWNS).toContain(crown0);
    await waitRig(page, spotSel(0), crown0);
    await waitRig(page, spotSel(1), 'boss_105_frame');
    expect(await canvases(page)).toEqual([crown0 + '.webp', 'boss_105_frame.webp'].sort());
    for (const id of ['boss_105', 'boss_105_foundry', 'boss_105_construct']) expect((await stub(page, id))!.cleaned).toBe(true);   // Act I's rigs are gone
    // the Crown turns: the new Crown's rig takes its spot
    let turned = false;
    for (let k = 0; k < 4 && !turned; k++) {
      await calm(page); await soft(page, true); await tapMove(page);
      for (let i = 0; i < 150 && !turned; i++) { turned = (await page.locator(B + ' .archi-reveal').count()) > 0; if (!turned) await page.waitForTimeout(100); }
      await settle(page); await soft(page, false);
    }
    expect(turned).toBe(true);
    await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
    const crown1 = await idOf(page, spotSel(0));
    expect(CROWNS).toContain(crown1);
    expect(crown1).not.toBe(crown0);
    await waitRig(page, spotSel(0), crown1);
    expect((await stub(page, crown0))!.cleaned).toBe(true);
    expect(await canvases(page)).toEqual([crown1 + '.webp', 'boss_105_frame.webp'].sort());
    // the Frame knocked down folds; when it rises it gets up (the same rig)
    await page.locator(B + ' .pkb-plate.duo[data-fi="1"]').click();
    await calm(page);
    await blow(page, 0);
    await settle(page);
    expect((await A(page)).dead).toEqual([false, true]);
    await expect.poll(async () => (await stub(page, 'boss_105_frame'))!.fired).toContain('death');
    for (let k = 0; k < 4 && (await A(page)).dead[1]; k++) await softTurn(page);
    expect((await A(page)).dead[1]).toBe(false);
    await expect.poll(async () => (await stub(page, 'boss_105_frame'))!.fired).toContain('revive');
    const f = (await stub(page, 'boss_105_frame'))!;
    expect(f.n).toBe(1);
    expect(f.fired.lastIndexOf('revive')).toBeGreaterThan(f.fired.lastIndexOf('death'));
    // ── the Crown at a quarter: the burning (scene x2); one rig, him burning
    await page.locator(B + ' .pkb-plate.duo[data-fi="0"]').click();
    await calm(page);
    await blow(page, 0.25);
    expect(await waitCine(page, 'x2')).toBe(true);
    await settle(page);
    await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
    expect((await A(page)).act).toBe(3);
    await waitRig(page, B + ' #pkb-spot-b', 'boss_105_burning');
    expect(await canvases(page)).toEqual(['boss_105_burning.webp']);
    expect((await stub(page, 'boss_105_burning'))!.n).toBe(1);
    // ── the killing blow kills the rig
    await calm(page);
    await blow(page, 0);
    // his last words come first, then the end scene: its first beat kills the rig
    let died = false;
    for (let i = 0; i < 200 && !died; i++) {
      died = (await stub(page, 'boss_105_burning'))!.fired.includes('death');
      if (!died) { if (await page.locator(DLG).count()) await nextBox(page).catch(() => {}); else await page.waitForTimeout(150); }
    }
    expect(died).toBe(true);
    expect(errs).toEqual([]);
  });

  test('the real runtime loads the rigs with their inputs; EXIT leaves no rig behind', async ({ page }) => {
    test.setTimeout(300_000);
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await boot(page);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
    await toAct1(page);
    const ins = (sel: string) => page.evaluate((sel) => (window as any).FighterRive._inputs(document.querySelector(sel)).sort(), sel);
    for (const [fi, id] of [[0, 'boss_105'], [1, 'boss_105_foundry']] as [number, string][]) {
      await waitRig(page, spotSel(fi), id);
      expect(await ins(spotSel(fi))).toEqual(inputsOf(id));
    }
    for (let k = 0; k < 6 && (await A(page)).dead[2]; k++) await softTurn(page);
    await waitRig(page, spotSel(2), 'boss_105_construct');
    expect(await ins(spotSel(2))).toEqual(inputsOf('boss_105_construct'));
    expect(await page.evaluate(() => document.querySelectorAll('#arena-body .pkb-spot.duo canvas.bf-rive').length)).toBe(3);
    await page.locator(B + ' .pkb-plate.duo[data-fi="0"]').click();
    await calm(page);
    await blow(page, 0);
    expect(await waitCine(page, 'x1')).toBe(true);
    await settle(page);
    await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
    const crown = await idOf(page, spotSel(0));
    await waitRig(page, spotSel(0), crown);
    expect(await ins(spotSel(0))).toEqual(inputsOf(crown));
    await waitRig(page, spotSel(1), 'boss_105_frame');
    expect(await ins(spotSel(1))).toEqual(inputsOf('boss_105_frame'));
    await page.locator(B + ' .pkb-plate.duo[data-fi="0"]').click();
    await calm(page);
    await blow(page, 0.25);
    expect(await waitCine(page, 'x2')).toBe(true);
    await settle(page);
    await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_105_burning');
    expect(await ins(B + ' #pkb-spot-b')).toEqual(inputsOf('boss_105_burning'));
    expect(await page.evaluate(() => document.querySelectorAll('#arena-body #pkb-spot-b canvas.bf-rive').length)).toBe(1);
    // the other Crowns and the Frame's rival files load in the real runtime too, each with its inputs (a quiet canvas)
    const rest = CROWNS.filter((x) => x !== crown);
    const loaded = await page.evaluate(async (ids) => {
      const rv = (window as any).rive, out: Record<string, string[]> = {};
      for (const id of ids) {
        out[id] = await new Promise<string[]>((res) => {
          const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
          let r: any = null;
          const t = setTimeout(() => res(['timeout']), 15_000);
          r = new rv.Rive({ src: 'assets/rive/' + id + '.riv', canvas: cv, stateMachines: 'Battle', autoplay: false,
            onLoad: () => { clearTimeout(t); const n = r.stateMachineInputs('Battle').map((i: any) => i.name).sort(); try { r.cleanup(); } catch (_) {} res(n); },
            onLoadError: () => { clearTimeout(t); res(['error']); } });
        });
      }
      return out;
    }, rest);
    for (const id of rest) expect(loaded[id]).toEqual(inputsOf(id));
    // EXIT: no rig canvas is left, and none is still running
    await page.evaluate(() => (document.getElementById('arena-close') as HTMLElement).click());
    await expect(page.locator(B + ' #tw-hero')).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => page.evaluate(() => document.querySelectorAll('canvas.bf-rive').length)).toBe(0);
    await page.evaluate(() => (window as any).FighterRive.mount(document.body));   // the sweep the next fight runs
    expect(await page.evaluate(() => (window as any).FighterRive._live().filter((a: any) => a.loaded).length)).toBe(0);
    expect(errs.filter((e) => /rive|wasm/i.test(e))).toEqual([]);
  });

  test('Rive off: the paintings, exactly as before', async ({ page }) => {
    test.setTimeout(180_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await boot(page);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.enabled = false; });
    await toAct1(page);
    await page.waitForTimeout(1500);
    const look = () => page.evaluate(() => ({
      cv: document.querySelectorAll('#arena-body canvas.bf-rive').length,
      on: document.querySelectorAll('#arena-body .rive-on').length,
      pics: Array.from(document.querySelectorAll('#arena-body .pkb-spot.foe:not(.archi-empty) .spr img')).map((im) => getComputedStyle(im).opacity),
    }));
    expect(await look()).toEqual({ cv: 0, on: 0, pics: ['1', '1'] });
    await page.locator(B + ' .pkb-plate.duo[data-fi="0"]').click();
    await calm(page);
    await blow(page, 0);
    expect(await waitCine(page, 'x1')).toBe(true);
    await settle(page);
    await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
    // Act II's stage is built after its card (the moves can show a beat before the two spots do)
    await expect.poll(look, { timeout: 10_000 }).toEqual({ cv: 0, on: 0, pics: ['1', '1'] });
    expect(errs).toEqual([]);
  });
});
