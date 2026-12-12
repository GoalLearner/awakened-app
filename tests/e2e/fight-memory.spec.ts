/**
 * W1534 — a fight's memory, and its breadcrumb.
 *
 * The owner's iPhone lost a floor-104 fight on build 779 (4.0.7) with no client error: the web view's page died (iOS
 * takes it back when it holds too much memory). Measured at 390x844 / DPR 3 with his save: the fight held ~160 MB of
 * decoded music (the menu theme and two old loops decoded at the Arena's door and kept through every fight, the duel
 * stings, two act themes and the entrance, then the win theme beside the last act's), three rigs' textures in Act I, and
 * every rig canvas a hand-off took off the page kept its pixels until it was collected (and the last rig kept drawing
 * after the fight). Pinned here:
 *   - Act I runs three rigs, every later act one; a rig canvas off the page holds no pixels; the scene layers are gone
 *     once each scene ends;
 *   - the music a fight holds: never the menu theme or the old loops, at most two act themes (one in Act II and III), and
 *     at the KO only the outcome; total decoded music stays under a cap at every act;
 *   - the home screen is not drawn under a fight (body.combat-active #app is hidden) and is back after;
 *   - after EXIT: no rig, no rig canvas, no Arena music decoded;
 *   - the breadcrumb (hb_fight_live_v1): written at the start and on every turn, act and scene; marked while the app is in
 *     the background; removed by a clean end (the KO, EXIT); a launch that finds it reports [w1534-fight-died] once
 *     (through the client_errors pipeline: buffered here, signed out) and forgets it; one left in the background is not
 *     reported; the overlay hidden in the middle of a fight is counted.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, beyond = 103, extra: Record<string, string> = {}) {
  await page.addInitScript(([beyond, extra]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    // every canvas the page makes (the rig canvases among them), to check the ones taken off the page
    const w = window as any; w.__cvs = [];
    const ce = Document.prototype.createElement;
    Document.prototype.createElement = function (n: string) { const el = ce.apply(this, arguments as any); if (String(n).toLowerCase() === 'canvas') w.__cvs.push(el); return el; };
    try {
      if (sessionStorage.getItem('__fmem')) return; sessionStorage.setItem('__fmem', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_alch_attempts_v1', '3');   // a later attempt: one intro line
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
      for (const k in extra) localStorage.setItem(k, extra[k]);
    } catch (_) { /* noop */ }
  }, [beyond, extra] as [number, Record<string, string>]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const DLG = B + ' .dlg';
const CINE = B + ' .alch-cine';
const MOVES = B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]';
const CRUMB = 'hb_fight_live_v1';
const sess = (page: Page, fn: string) => page.evaluate(fn);
const tapMove = (page: Page) => page.locator(MOVES).first().click();
const nextBox = async (page: Page) => {
  await page.waitForTimeout(180);
  if (!(await page.locator(DLG + '.ready').count())) await page.locator(DLG).click().catch(() => {});
  // the line can finish between the check and that tap, and then that tap already went on: the box is leaving (.bye), and
  // a second tap would land on whatever comes next (a scene: it would skip it)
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
const calm = (page: Page, hp = 1) => sess(page, `(() => { const s = Arena._live.sess(); if (!s) return; s.m.bot.attack = 1; (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack = 1; });
  s.pHP = Math.round(s.pMax * ${hp}); s.pS.stun = 0; Arena._live.paint(); })()`);
const blow = async (page: Page, frac: number) => {
  await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
    s.__atk = s.m.player.attack; s.m.player.attack *= 50; Arena._live.paint(); })()`);
  await tapMove(page);
  await sess(page, `(() => { const s = Arena._live.sess(); if (s && s.__atk) { s.m.player.attack = s.__atk; delete s.__atk; } })()`);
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
const openTower = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
const toAct1 = async (page: Page) => {
  await openTower(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="104"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await settle(page);
  await calm(page);
};
// what the page holds right now
const M = (page: Page) => page.evaluate(() => {
  const w = window as any, FR = w.FighterRive, mus = w.Arena._battle.music;
  const bytes: [string, number][] = mus.bytes();
  const lazy = new Set(mus.lazy());
  const big = bytes.filter((x) => x[1] > 4e6).map((x) => x[0]).sort();
  return {
    rigs: FR._live().filter((r: any) => r.mode !== 'static' && !/^avatar/.test(r.id)).length,   // the foes' (the hunter has one too)
    allRigs: FR.count(),
    rigCanvasesOn: document.querySelectorAll('#arena-body .pkb-spot.foe canvas.bf-rive').length,
    anyRigCanvas: document.querySelectorAll('canvas.bf-rive').length,
    offWithPixels: (w.__cvs as HTMLCanvasElement[]).filter((c) => c.classList.contains('bf-rive') && !c.isConnected && c.width * c.height > 0).length,
    cine: document.querySelectorAll('.alch-cine').length,
    musicMB: Math.round(bytes.reduce((s, x) => s + x[1], 0) / 1048576),
    themes: bytes.filter((x) => lazy.has(x[0])).map((x) => x[0]).sort(),
    shed: bytes.filter((x) => ['arena_menu', 'battle_loop', 'boss_loop', 'ascent_promote', 'ascent_apex', 'ascent_demote'].includes(x[0])).map((x) => x[0]),
    big,
    appHidden: getComputedStyle(document.getElementById('app') as HTMLElement).visibility === 'hidden',
    crumb: JSON.parse(localStorage.getItem('hb_fight_live_v1') || 'null'),
  };
});
// the music decoded under the fight: sfx and stings (~40 MB), the act themes (~23 MB each), the outcome (~28 MB)
const MUSIC_CAP_MB = 100;

test.describe('W1534 — a fight\'s memory @390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('floor 104 end to end: rigs, canvases, scenes and music stay bounded; EXIT lets everything go', async ({ page }) => {
    test.setTimeout(300_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await boot(page);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL; the rigs still load
    // the Arena's door decodes the menu theme and the old loops (as before), never the duel stings
    await openTower(page);
    await page.waitForFunction(() => (window as any).Arena._battle.music.decoded().includes('arena_menu'), null, { timeout: 30_000 });
    expect((await M(page)).shed).not.toContain('ascent_promote');
    await page.locator('#arena-close').click();
    await expect(page.locator('#arena-overlay')).toHaveClass(/hidden/);
    await toAct1(page);
    // ── Act I: three rigs, the home screen not drawn, the fight's own themes only
    await page.waitForFunction(() => (window as any).FighterRive._live().filter((r: any) => r.mode !== 'static' && !/^avatar/.test(r.id)).length === 3 && document.querySelectorAll('#arena-body .pkb-spot.foe canvas.bf-rive').length === 3, null, { timeout: 20_000 });
    await expect.poll(async () => (await M(page)).themes, { timeout: 20_000 }).toEqual(['f104_loop_1', 'f104_loop_2']);   // the entrance is let go once it has played
    let m = await M(page);
    expect([m.rigs, m.appHidden, m.shed, m.cine]).toEqual([3, true, [], 0]);
    expect(m.musicMB).toBeLessThan(MUSIC_CAP_MB);
    // a turn: the breadcrumb is rewritten with what is on the stage (three foes' rigs and the hunter's)
    await sess(page, '(() => { const s = Arena._live.sess(); s.bHP = s.bMax; })()');
    await tapMove(page);
    await settle(page);
    m = await M(page);
    expect(m.crumb).toEqual(expect.objectContaining({ f: 104, bg: 0, gl: 'ok', sc: '' }));
    expect(m.crumb.rigs).toBeGreaterThanOrEqual(3);
    expect(m.crumb.st).toMatch(/^a1/);
    // ── scene A: the Act I rigs go with their canvases' pixels; Act II holds one rig and one theme
    await blowTo(page, 0, 'a');
    expect((await M(page)).crumb.sc).toBe('a');
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 6_000 });
    await page.waitForFunction(() => (window as any).FighterRive._live().filter((r: any) => r.mode === 'rive' && !/^avatar/.test(r.id)).length === 1, null, { timeout: 20_000 });
    await expect.poll(async () => (await M(page)).themes, { timeout: 20_000 }).toEqual(['f104_loop_2']);
    m = await M(page);
    expect([m.rigs, m.rigCanvasesOn, m.offWithPixels, m.cine, m.shed]).toEqual([1, 1, 0, 0, []]);
    expect(m.musicMB).toBeLessThan(MUSIC_CAP_MB);
    expect(m.crumb.st).toMatch(/^a2/);
    await settle(page);
    // ── scene B: the Many-Armed Form, still one rig, one theme
    await blowTo(page, 0.5, 'b');
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 6_000 });
    await page.waitForFunction(() => { const FR = (window as any).FighterRive; return FR.state(document.getElementById('pkb-spot-b')) === 'rive' && FR.idFor(document.getElementById('pkb-spot-b')) === 'boss_104_3'; }, null, { timeout: 20_000 });
    m = await M(page);
    expect([m.rigs, m.rigCanvasesOn, m.offWithPixels, m.cine, m.themes]).toEqual([1, 1, 0, 0, ['f104_loop_2']]);
    await settle(page);
    // ── scene C: Act II's theme goes in the dark, Act III's decodes for the flash
    await blowTo(page, 0, 'c', 0.5);
    await settle(page);
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 15_000 });
    await page.waitForFunction(() => { const FR = (window as any).FighterRive; return FR.state(document.getElementById('pkb-spot-b')) === 'rive' && FR.idFor(document.getElementById('pkb-spot-b')) === 'boss_104_4'; }, null, { timeout: 20_000 });
    await expect.poll(async () => (await M(page)).themes, { timeout: 20_000 }).toEqual(['f104_loop_3']);
    m = await M(page);
    expect([m.rigs, m.offWithPixels, m.cine]).toEqual([1, 0, 0]);
    expect(m.musicMB).toBeLessThan(MUSIC_CAP_MB);
    expect(m.crumb.st).toMatch(/^a3/);
    await settle(page);
    // ── the KO: only the outcome theme; the breadcrumb is gone (a clean end)
    await blowTo(page, 0, 'v');
    for (let i = 0; i < 8 && !(await page.locator(B + ' .pkb2-result').count()); i++) {
      if (await page.locator(B + ' [data-ar="next"]').count()) { await page.locator(B + ' [data-ar="next"]').click(); continue; }
      await settle(page);
    }
    await expect(page.locator(B + ' .pkb2-result')).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => (await M(page)).themes, { timeout: 20_000 }).toEqual(['f104_win']);
    m = await M(page);
    expect(m.musicMB).toBeLessThan(MUSIC_CAP_MB);
    expect([m.allRigs, m.anyRigCanvas, m.offWithPixels, m.crumb]).toEqual([0, 0, 0, null]);   // the result screen: the last rig went with the stage
    // ── EXIT (the tower) and out: nothing of the fight or the Arena stays
    await page.locator('#arena-close').click();
    await expect(page.locator(B + ' #tw-hero')).toBeVisible({ timeout: 10_000 });
    await page.locator('#arena-close').click();
    await expect(page.locator('#arena-overlay')).toHaveClass(/hidden/);
    await page.waitForTimeout(600);
    m = await M(page);
    expect([m.allRigs, m.anyRigCanvas, m.offWithPixels, m.cine, m.themes, m.shed, m.appHidden, m.crumb]).toEqual([0, 0, 0, 0, [], [], false, null]);
    expect(await page.evaluate(() => (window as any).FighterRive._live().length)).toBe(0);
    expect(errs).toEqual([]);
  });

  test('the breadcrumb: written in a fight, marked in the background, cleared by EXIT; a death is reported once on the next launch', async ({ page }) => {
    test.setTimeout(180_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await boot(page, 103, { hb_pending_client_errors: '[]' });
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.enabled = false; });
    await toAct1(page);
    let c = (await M(page)).crumb;
    expect(c).toEqual(expect.objectContaining({ f: 104, b: expect.stringMatching(/^\d+\.\d+\.\d+/), bg: 0, hid: 0, ovh: 0 }));
    const n0 = c.n;
    // a turn rewrites it
    await calm(page);
    await sess(page, '(() => { const s = Arena._live.sess(); s.bHP = s.bMax; })()');
    await tapMove(page);
    await settle(page);
    c = (await M(page)).crumb;
    expect(c.n).toBeGreaterThan(n0);
    expect(c.st).toMatch(/^a1(f\d+)?t[1-9]/);
    // the app goes to the background and comes back: marked, then unmarked (a suspend is not a death)
    await page.evaluate(() => {
      const d: any = document;
      Object.defineProperty(d, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect((await M(page)).crumb).toEqual(expect.objectContaining({ bg: 1, hid: 1 }));
    await page.evaluate(() => { delete (document as any).visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
    expect((await M(page)).crumb).toEqual(expect.objectContaining({ bg: 0, hid: 1 }));
    // the overlay hidden in the middle of the fight (nothing in the app does that): counted
    await page.evaluate(() => { const ov = document.getElementById('arena-overlay') as HTMLElement; ov.style.visibility = 'hidden'; });
    await expect.poll(async () => (await M(page)).crumb.ovh).toBe(1);
    await page.evaluate(() => { (document.getElementById('arena-overlay') as HTMLElement).style.visibility = ''; });
    const left = await page.evaluate((k) => localStorage.getItem(k), CRUMB);
    // EXIT in the middle (a rated fight: the forfeit is confirmed): a clean end, nothing left
    await page.locator('#arena-close').click();
    await expect(page.locator(B + ' #tw-hero')).toBeVisible({ timeout: 10_000 });
    expect((await M(page)).crumb).toBe(null);

    // the page dies in the middle of a fight: its note is still there at the next launch
    await page.evaluate(([k, v]) => { localStorage.setItem(k, v as string); localStorage.setItem('hb_pending_client_errors', '[]'); }, [CRUMB, left]);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).Arena);
    expect(await page.evaluate((k) => localStorage.getItem(k), CRUMB)).toBe(null);   // read and forgotten at once
    const died = () => page.evaluate(() => (JSON.parse(localStorage.getItem('hb_pending_client_errors') || '[]') as any[]).filter((e) => /\[w1534-fight-died\]/.test(e.m)));
    await expect.poll(async () => (await died()).length, { timeout: 10_000 }).toBe(1);
    const rep = (await died())[0];
    expect(rep.m).toMatch(/^\[w1534-fight-died\] f104 a1(f\d+)?t\d+ sc=- rigs=0 gl=ok aud=\d+\/\d+MB \[[^\]]*\] heap=\S+ hid=1 ovh=1 up=\d+s n=\d+ ago=\d+m bld=\S+$/);
    expect(JSON.parse(rep.s).f).toBe(104);
    expect(rep.m.length).toBeLessThanOrEqual(500);
    // the next launch: nothing more
    await page.reload();
    await page.waitForFunction(() => !!(window as any).Arena);
    await page.waitForTimeout(4500);
    expect((await died()).length).toBe(1);

    // a note left while the app was in the background: iOS closing a suspended app is not a death
    await page.evaluate(([k, v]) => { const c = JSON.parse(v as string); c.bg = 1; localStorage.setItem(k, JSON.stringify(c)); localStorage.setItem('hb_pending_client_errors', '[]'); }, [CRUMB, left]);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).Arena);
    await page.waitForTimeout(4500);
    expect(await page.evaluate((k) => localStorage.getItem(k), CRUMB)).toBe(null);
    expect((await died()).length).toBe(0);
    expect(errs).toEqual([]);
  });
});
