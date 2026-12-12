/**
 * W1529 — floor 104, the Alchemist, in Rive: six rigs (tools/rive/alch_rigs.py, cut by split_alch.py).
 *
 *   boss_104 (Act I's Alchemist), boss_104_hitter and boss_104_shield (his Brutes), boss_104_2 (the Venom Form),
 *   boss_104_3 (the Many-Armed Form), boss_104_4 (the Last Vial Form). Each has the battle contract and the bosses'
 *   brace, taunt and hp; the Shield also `cover` (W1537: it steps across him when he is tapped behind his Brutes,
 *   app.js _pkbWalledTap; W1529's share of a blow on him is gone with the wall).
 *
 * Pinned here:
 *   - the manifest lists the six with their room ("pad"), and each file is clean (no Rive splash);
 *   - Act I: the three rigs stand in their W1527 boxes (the Alchemist in front and largest, the Brutes behind), each
 *     canvas over its own picture, the pictures stepped aside; a tap on the Alchemist while the Shield stands makes the
 *     Shield cover him (W1537); each Brute's own fall folds its rig (death); then he goes down (death: his rig holds the
 *     down pose);
 *   - each form change hands over to the new form's rig: one rig in the foe's spot after scenes A, B and C, never the
 *     old one; the spot is hidden while the scene swaps it; the Last Vial Form's heart starts at full health;
 *   - the killing blow: the crack shows over him and his rig dies with it (the core goes dark);
 *   - the real runtime loads all six with exactly their inputs; EXIT leaves no rig canvas behind;
 *   - Rive off (BATTLE_FEEL.rive.enabled = false): the paintings, exactly as before.
 */
import { test, expect, Page } from '@playwright/test';

const IDS = ['boss_104', 'boss_104_hitter', 'boss_104_shield', 'boss_104_2', 'boss_104_3', 'boss_104_4'];
const CONTRACT = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form', 'brace', 'taunt', 'hp'];
const inputsOf = (id: string) => [...CONTRACT, ...(id === 'boss_104_shield' ? ['cover'] : [])].sort();

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__f104r')) return; sessionStorage.setItem('__f104r', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_alch_attempts_v1', '3');   // a later attempt: one intro line
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: 103, wins: 100, losses: 0, streak: 0, bestStreak: 0,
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
        .concat(/boss_104_shield\.riv/.test(o.src) ? ['cover'] : []).map(mk);
      self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => { self.cleaned = true; };
      const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
      (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
    },
  };
});
const B = '#arena-body';
const DLG = B + ' .dlg';
const CINE = B + ' .alch-cine';
const MOVES = B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]';
const sess = (page: Page, fn: string) => page.evaluate(fn);
const tapMove = (page: Page) => page.locator(MOVES).first().click();
const nextBox = async (page: Page) => {
  await page.waitForTimeout(180);
  if (!(await page.locator(DLG + '.ready').count())) await page.locator(DLG).click();
  // a card can go on the first tap (a slow frame). W1537 — not one already leaving (.bye): that tap would land on the scene
  // behind it and skip it (as ascent-floor-104.spec.ts and fight-memory.spec.ts do)
  if (await page.locator(DLG + ':not(.bye)').count()) await page.locator(DLG + ':not(.bye)').click({ timeout: 4_000 }).catch(() => {});
};
const waitAny = (page: Page) => Promise.race([
  page.locator(MOVES).first().waitFor({ timeout: 30_000 }),
  page.locator(DLG).waitFor({ timeout: 30_000 }),
  page.locator(B + ' .alch-vials:not(.picked) .alch-vial').first().waitFor({ timeout: 30_000 }),
  page.locator(B + ' [data-ar="next"]').waitFor({ timeout: 30_000 }),
  page.locator(B + ' .pkb2-result').waitFor({ timeout: 30_000 }),
]).catch(() => {});
const settle = async (page: Page) => {
  for (let i = 0; i < 40; i++) {
    await waitAny(page);
    if (await page.locator(DLG).count()) { await nextBox(page); await page.waitForTimeout(220); continue; }
    if (await page.locator(B + ' .alch-vials:not(.picked) .alch-vial').count()) { await page.waitForTimeout(200); await page.locator(B + ' .alch-vials .alch-vial').first().click(); continue; }
    return;
  }
};
const calm = (page: Page, hp = 1) => sess(page, `(() => { const s = Arena._live.sess(); s.m.bot.attack = 1; (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack = 1; });
  s.pHP = Math.round(s.pMax * ${hp}); s.pS.stun = 0; Arena._live.paint(); })()`);
const blow = async (page: Page, frac: number) => {
  await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
    s.__atk = s.m.player.attack; s.m.player.attack *= 50; Arena._live.paint(); })()`);
  await tapMove(page);
  await sess(page, `(() => { const s = Arena._live.sess(); if (s.__atk) { s.m.player.attack = s.__atk; delete s.__atk; } })()`);
};
const toScene = async (page: Page, kind: string) => {
  for (let i = 0; i < 40; i++) {
    await Promise.race([waitAny(page), page.locator(CINE + '.k-' + kind).waitFor({ timeout: 30_000 }).catch(() => {})]);
    if (await page.locator(CINE + '.k-' + kind).count()) return true;
    if (await page.locator(DLG).count()) { await nextBox(page); await page.waitForTimeout(150); continue; }
    if (await page.locator(B + ' .alch-vials:not(.picked) .alch-vial').count()) { await page.waitForTimeout(200); await page.locator(B + ' .alch-vials .alch-vial').first().click(); continue; }
    if (await page.locator(CINE).count()) { await page.waitForTimeout(150); continue; }
    return false;
  }
  return false;
};
const blowTo = async (page: Page, frac: number, kind: string, hp = 1) => {
  for (let i = 0; i < 10; i++) {   // W1537 — Act I is three kills now (the Brutes first), and a blow can miss
    await calm(page, hp);
    await blow(page, frac);
    await page.locator(MOVES).first().waitFor({ state: 'detached', timeout: 3_000 }).catch(() => {});
    if (await toScene(page, kind)) return;
  }
  throw new Error('no scene ' + kind);
};
const toAct1 = async (page: Page) => {
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="104"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await settle(page);
  await calm(page);
};
const spotSel = (fi: number) => B + ' .pkb-spot.duo[data-fi="' + fi + '"]';
const rigState = (page: Page, sel: string) => page.evaluate((sel) => { const el = document.querySelector(sel); return el ? { id: (window as any).FighterRive.idFor(el), state: (window as any).FighterRive.state(el) } : null; }, sel);
const waitRig = (page: Page, sel: string, id: string, ms = 20_000) => page.waitForFunction(([sel, id]) => {
  const el = document.querySelector(sel); const FR = (window as any).FighterRive;
  return !!el && FR.idFor(el) === id && FR.state(el) === 'rive';
}, [sel, id], { timeout: ms });
// the foes' rig canvases on the stage: the picture name of each one's spot
const canvases = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('#arena-body .pkb-spot.foe canvas.bf-rive')).map((cv) => {
  const im = (cv.closest('.spr') as HTMLElement).querySelector('img') as HTMLImageElement;
  return (im.getAttribute('src') || '').split('/').pop();
}).sort());
const stub = (page: Page, id: string) => page.evaluate((id) => {
  const r = (window as any).__rigs.filter((x: any) => x.src.endsWith('/' + id + '.riv')).pop();
  return r ? { fired: r.fired.slice(), hp: r.ins.find((i: any) => i.name === 'hp').value, cleaned: r.cleaned, n: (window as any).__rigs.filter((x: any) => x.src.endsWith('/' + id + '.riv')).length } : null;
}, id);

test.describe('W1529 — floor 104 in Rive @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('the manifest lists the six rigs with their room, and each file is clean', async ({ page }) => {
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

  test('Act I in its boxes, the Shield covers him, the Brutes fall, he goes down; each form hands over to its own rig; the killing blow kills the rig', async ({ page }) => {
    test.setTimeout(300_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await stubRive(page);
    await boot(page);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await toAct1(page);
    // ── Act I: three rigs, each over its own picture in its W1527 box
    await waitRig(page, spotSel(0), 'boss_104');
    await waitRig(page, spotSel(1), 'boss_104_hitter');
    await waitRig(page, spotSel(2), 'boss_104_shield');
    expect(await canvases(page)).toEqual(['boss_104.webp', 'boss_104_hitter.webp', 'boss_104_shield.webp']);
    const g = await page.evaluate(() => [0, 1, 2].map((fi) => {
      const sp = document.querySelector('#arena-body .pkb-spot.duo[data-fi="' + fi + '"]') as HTMLElement;
      const spr = sp.querySelector('.spr') as HTMLElement, cv = spr.querySelector('canvas.bf-rive') as HTMLElement, im = spr.querySelector('img') as HTMLElement;
      const a = spr.getBoundingClientRect(), b = cv.getBoundingClientRect();
      return { l: (a.left - b.left) / a.width, r: (b.right - a.right) / a.width, t: (a.top - b.top) / a.height, bot: Math.abs(b.bottom - a.bottom),
        area: a.width * a.height, top: a.top, pic: getComputedStyle(im).opacity, on: sp.classList.contains('rive-on') };
    }));
    for (const x of g) {
      expect(x.l).toBeCloseTo(0.08, 2); expect(x.r).toBeCloseTo(0.08, 2); expect(x.t).toBeCloseTo(0.06, 2); expect(x.bot).toBeLessThan(1);
      expect([x.pic, x.on]).toEqual(['0', true]);
    }
    expect(g[0].area).toBeGreaterThan(g[1].area); expect(g[0].area).toBeGreaterThan(g[2].area);   // he is the largest
    expect(g[1].top).toBeLessThan(g[0].top); expect(g[2].top).toBeLessThan(g[0].top);              // the Brutes behind him
    await expect(page.locator(B + ' .pkb2-intent:not(.hidden)')).toHaveCount(3);                     // the badges stay
    // W1537 — a tap on the Alchemist while the Shield stands: not picked, and the Shield covers him
    await page.locator(B + ' .pkb-plate.duo[data-fi="0"]').click();
    await expect.poll(async () => (await stub(page, 'boss_104_shield'))!.fired).toContain('cover');
    expect((await stub(page, 'boss_104_hitter'))!.fired).not.toContain('cover');
    expect(await sess(page, 'Arena._live.sess().target')).toBe(1);
    // ── the Brutes fall first (each rig folds at its own fall), then he goes down; scene A hands over to the Venom Form
    await blowTo(page, 0, 'a');
    for (const id of ['boss_104', 'boss_104_hitter', 'boss_104_shield']) expect((await stub(page, id))!.fired).toContain('death');
    await expect(page.locator(CINE + '.swapped')).toHaveCount(1, { timeout: 5_000 });
    expect(await page.evaluate(() => (document.getElementById('pkb-spot-b') as HTMLElement).style.visibility)).toBe('hidden');   // swapped out of sight
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 5_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_104_2');
    expect(await canvases(page)).toEqual(['boss_104_2.webp']);
    for (const id of ['boss_104', 'boss_104_hitter', 'boss_104_shield']) expect((await stub(page, id))!.cleaned).toBe(true);   // the Act I rigs are gone
    await settle(page);
    // ── scene B: the Many-Armed Form
    await blowTo(page, 0.5, 'b');
    await expect(page.locator(CINE + '.swapped')).toHaveCount(1, { timeout: 5_000 });
    expect(await page.evaluate(() => (document.getElementById('pkb-spot-b') as HTMLElement).style.visibility)).toBe('hidden');
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 5_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_104_3');
    expect(await canvases(page)).toEqual(['boss_104_3.webp']);
    expect((await stub(page, 'boss_104_2'))!.cleaned).toBe(true);
    expect((await stub(page, 'boss_104_3'))!.n).toBe(1);
    await settle(page);
    // ── scene C: the Last Vial Form, its heart at full health
    await blowTo(page, 0, 'c', 0.5);
    await settle(page);
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 15_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_104_4');
    expect(await canvases(page)).toEqual(['boss_104_4.webp']);
    expect((await stub(page, 'boss_104_3'))!.cleaned).toBe(true);
    expect((await stub(page, 'boss_104_4'))!.hp).toBe(100);
    await settle(page);
    // ── the killing blow: the crack over him, and his rig dies with it
    await blowTo(page, 0, 'v');
    await expect(page.locator(B + ' .alch-vic')).toHaveCount(1, { timeout: 2_000 });
    await expect.poll(async () => (await stub(page, 'boss_104_4'))!.fired).toContain('death');
    expect((await stub(page, 'boss_104_4'))!.hp).toBe(0);
    expect(errs).toEqual([]);
  });

  test('the real runtime loads all six with their inputs, through every hand-off; EXIT leaves no rig behind', async ({ page }) => {
    test.setTimeout(300_000);
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await boot(page);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
    await toAct1(page);
    const ins = (sel: string) => page.evaluate((sel) => (window as any).FighterRive._inputs(document.querySelector(sel)).sort(), sel);
    for (const [fi, id] of [[0, 'boss_104'], [1, 'boss_104_hitter'], [2, 'boss_104_shield']] as [number, string][]) {
      await waitRig(page, spotSel(fi), id);
      expect(await ins(spotSel(fi))).toEqual(inputsOf(id));
    }
    expect(await page.evaluate(() => document.querySelectorAll('#arena-body .pkb-spot.duo canvas.bf-rive').length)).toBe(3);
    await blowTo(page, 0, 'a');
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 6_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_104_2');
    expect(await ins(B + ' #pkb-spot-b')).toEqual(inputsOf('boss_104_2'));
    await settle(page);
    await blowTo(page, 0.5, 'b');
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 6_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_104_3');
    expect(await ins(B + ' #pkb-spot-b')).toEqual(inputsOf('boss_104_3'));
    await settle(page);
    await blowTo(page, 0, 'c', 0.5);
    await settle(page);
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 15_000 });
    await waitRig(page, B + ' #pkb-spot-b', 'boss_104_4');
    expect(await ins(B + ' #pkb-spot-b')).toEqual(inputsOf('boss_104_4'));
    expect(await page.evaluate(() => document.querySelectorAll('#arena-body #pkb-spot-b canvas.bf-rive').length)).toBe(1);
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
      pics: Array.from(document.querySelectorAll('#arena-body .pkb-spot.foe .spr img')).map((im) => getComputedStyle(im).opacity),
    }));
    expect(await look()).toEqual({ cv: 0, on: 0, pics: ['1', '1', '1'] });
    await blowTo(page, 0, 'a');
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 6_000 });
    await page.waitForTimeout(800);
    expect(await look()).toEqual({ cv: 0, on: 0, pics: ['1'] });
    await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_2\.webp/);
    expect(errs).toEqual([]);
  });
});
