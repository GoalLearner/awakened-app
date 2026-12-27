/**
 * Awakened — battle feel (lib/battleFeel.js), on a phone-size touch screen (390x844).
 *
 * Presentation only. Pinned here:
 *   - Phase 1: a real hit draws sparks on the particle canvas, the canvas loop stops once the last particle dies
 *     (no idle loop), the struck fighter flashes white, the damage number pops, both fighters breathe out of step,
 *     the hit-stop freezes the stage's running animations, statuses draw their own particles, reduced motion turns
 *     the shake, zoom and breathing off;
 *   - every tuning number is in window.BATTLE_FEEL, and enabled:false puts the game back as it was;
 *   - Phase 2: a fighter not in the Rive manifest stays its picture and the Rive runtime never loads; the shipped
 *     manifest lists the Eternal Juggernaut and the default hunter and both .riv files are there; a listed rig takes
 *     over its fighter and the battle's events fire its triggers; the real rigs load on floor 103 with every input
 *     of the contract; the Juggernaut hands back to its picture after its first form change; a browser whose WebGL
 *     context is taken back keeps the pictures; the real runtime loads its wasm from the app, never a CDN; a listed
 *     rig whose file is missing falls back to the picture;
 *   - Phase 3: the stage sits in the camera's clip box and rig without moving the layout; a swing drifts the camera,
 *     a crit punches in, a boss's signature pushes in with a blurred background and a vignette, a finisher brings
 *     letterbox bars and a parallax orbit; the camera is home (nothing running) before the player picks; it never
 *     paints over the moves; reduced motion keeps it still;
 *   - Phase 4: the 3D prototype stays off (three.js never loads) unless DEBUG_3D_BATTLE is set; with it, the two
 *     stand-in models load and play a trade. FEEL_PERF=1 also measures its download, memory and frame rate.
 *
 * FEEL_SHOTS=<dir> saves screenshots of each beat. FEEL_PERF=1 also measures frame times at 4x CPU throttle.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.FEEL_SHOTS || '';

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
      if (sessionStorage.getItem('__feel')) return; sessionStorage.setItem('__feel', '1');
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
// floor 103, the Eternal Juggernaut: past floor 100 the climb goes on in the Beyond band
async function into103(page: Page, before?: () => Promise<void>) {
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('hb_arena_v2') || '{}'); Object.assign(s, { currentFloor: 100, highestCleared: 100, beyondCleared: 102, wins: 100 }); localStorage.setItem('hb_arena_v2', JSON.stringify(s)); });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
  if (before) await before();
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator('#arena-body .tw-band--beyond [data-floor="103"]').click();
  await page.locator('#arena-body [data-ar="introgo"]').click();
  await expect(page.locator('#arena-body .pkb2')).toBeVisible();
  if (await page.locator('#arena-body .pkb2-intro').count()) await page.locator('#arena-body .pkb2-intro').click();
  await ready(page);
}
const ready = (page: Page) => expect(page.locator('#arena-body .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 12_000 });
const tapMove = (page: Page) => page.locator('#arena-body .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };

// keeps every fighter alive and unguarded so each tap is a plain trade of hits
const keepTrading = (page: Page) => page.evaluate(() => {
  const s = (window as any).Arena._live.sess(); if (!s) return;
  s.pHP = s.pMax; s.bHP = s.bMax; if (s.pS) { s.pS.guard = 0; s.pS.mods = []; } if (s.bS) { s.bS.guard = 0; s.bS.mods = []; }
  (window as any).Arena._live.paint();
});

test.describe('battle feel (Phase 1) @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  // Phase 1 on its own, on the pictures: the default hunter is a Rive rig now, and a rig breathes inside its own file
  test.beforeEach(async ({ page }) => { await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const f = (window as any).BATTLE_FEEL; if (f && f.rive) f.rive.enabled = false; }); }); });

  test('a hit: sparks on the canvas, a white flash, the number pops, the loop stops when the sparks die', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    const k = await page.evaluate(() => ({ has: !!(window as any).BATTLE_FEEL && !!(window as any).BattleFeel, canvas: !!document.querySelector('#pkb-stage > canvas.bf-particles') }));
    expect(k.has).toBe(true);
    expect(k.canvas).toBe(true);
    // both fighters breathe, out of step
    const breath = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot .spr')].map((s) => {
      const a = (s as any).getAnimations().find((x: any) => x.id === 'bf-breathe'); return a ? { state: a.playState, start: a.effect.getTiming().iterationStart } : null;
    }));
    expect(breath.length).toBe(2);
    expect(breath.every((b) => b && b.state === 'running')).toBe(true);
    expect(new Set(breath.map((b) => b!.start)).size).toBe(2);
    await keepTrading(page);
    // spy the hit: sample the canvas, the flash and the hit-stop while the trade plays
    await page.evaluate(() => {
      const w = window as any; w.__feel = { sparks: 0, flash: 0, frozen: 0, num: 0 };
      const BF = w.BattleFeel, imp = BF.impact;
      BF.impact = function (o: any) {
        imp.call(BF, o);
        w.__feel.sparks = Math.max(w.__feel.sparks, BF._liveParticles());
        const fl = o.def && o.def.querySelector('.bf-flash'); if (fl && fl.getAnimations().length) w.__feel.flash++;
        const st = o.stage; w.__feel.frozen = Math.max(w.__feel.frozen, st.getAnimations({ subtree: true }).filter((a: any) => a.playState === 'paused').length);
        const n = document.querySelector('#pkb-fx .pkb-float') as HTMLElement; if (n) w.__feel.num = Math.max(w.__feel.num, n.getAnimations().filter((a: any) => a.animationName === 'bfNum' || a.animationName === 'bfNumCrit').length);
      };
    });
    await tapMove(page);
    await page.waitForFunction(() => (window as any).__feel.sparks > 0, null, { timeout: 8000 });
    await page.waitForTimeout(60);
    await shot(page, 'p1-hit');
    const f = await page.evaluate(() => (window as any).__feel);
    expect(f.sparks).toBeGreaterThan(5);
    expect(f.flash).toBeGreaterThan(0);
    expect(f.num).toBeGreaterThan(0);
    expect(f.frozen).toBeGreaterThan(0);   // the hit-stop paused the running stage animations
    // no idle loop: once the turn is over and the sparks are gone, the canvas loop is not running
    await expect(page.locator('#arena-body .ar-bmoves:not(.lock) [data-ar="move"], #arena-body .pkb2-result').first()).toBeVisible({ timeout: 15_000 });
    await page.waitForFunction(() => (window as any).BattleFeel._liveParticles() === 0 && !(window as any).BattleFeel._rafRunning(), null, { timeout: 4000 });
    // nothing left paused after the hit-stop
    const paused = await page.evaluate(() => document.getElementById('pkb-stage')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'paused').length);
    expect(paused).toBe(0);
  });

  test('statuses draw their own particles: burn embers, a curse in violet wisps, a guard in cyan shards', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    const kinds = await page.evaluate(() => {
      const BF = (window as any).BattleFeel, out: Record<string, number> = {};
      const foe = document.getElementById('pkb-spot-b'), you = document.getElementById('pkb-spot-p');
      for (const k of ['burn', 'sap', 'resist', 'bleed']) {
        BF.react(k === 'resist' ? you : foe, k); out[k] = BF._liveParticles();
      }
      return out;
    });
    expect(kinds.burn).toBeGreaterThan(0);
    expect(kinds.sap).toBeGreaterThan(kinds.burn);
    expect(kinds.resist).toBeGreaterThan(kinds.sap);
    expect(kinds.bleed).toBeGreaterThan(kinds.resist);
    await page.waitForTimeout(140);
    await shot(page, 'p1-status-particles');
    // the pool caps every burst: 30 bursts never take more than the pool
    const capped = await page.evaluate(() => {
      const BF = (window as any).BattleFeel, foe = document.getElementById('pkb-spot-b');
      for (let i = 0; i < 30; i++) BF.react(foe, 'burn');
      return BF._liveParticles() <= (window as any).BATTLE_FEEL.particles.max;
    });
    expect(capped).toBe(true);
  });

  test('a boss form change: the stage slows to half speed, flashes white and pushes in', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    const r = await page.evaluate(async () => {
      const st = document.getElementById('pkb-stage')!;
      const probe = st.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 5000 });
      (window as any).BattleFeel.formChange(st);
      const slowed = probe.playbackRate;
      const flash = !!st.querySelector(':scope > .bf-stageflash');
      const zoom = st.getAnimations().some((a: any) => a.id === 'bf-fx-zoom');
      await new Promise((res) => setTimeout(res, (window as any).BATTLE_FEEL.formChange.slowMs + 80));
      const back = probe.playbackRate; probe.cancel();
      return { slowed, flash, zoom, back };
    });
    expect(r).toEqual({ slowed: 0.5, flash: true, zoom: true, back: 1 });
  });

  test('reduced motion: no shake, no zoom, no breathing, no freeze; fewer particles; the hit still flashes', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, 37);
    await intoFight(page, 37);
    const r = await page.evaluate(() => {
      const BF = (window as any).BattleFeel, st = document.getElementById('pkb-stage')!;
      BF.impact({ stage: st, def: document.getElementById('pkb-spot-b'), atk: document.getElementById('pkb-spot-p'), dmg: 50, max: 100, crit: true, stop: 140 });
      const ids = st.getAnimations({ subtree: true }).map((a: any) => a.id);
      return { shake: ids.includes('bf-fx-shake'), zoom: ids.includes('bf-fx-zoom'), breathe: ids.includes('bf-breathe'), flash: ids.includes('bf-fx-flash'),
        sparks: BF._liveParticles(), lunge: st.style.getPropertyValue('--bf-lunge') };
    });
    expect(r.shake).toBe(false);
    expect(r.zoom).toBe(false);
    expect(r.breathe).toBe(false);
    expect(r.flash).toBe(true);
    expect(r.sparks).toBeLessThanOrEqual(12);
    expect(r.lunge).toBe('36px');
  });

  test('BATTLE_FEEL.enabled = false: no canvas work, no breathing, the old haptics answer', async ({ page }) => {
    await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { (window as any).BATTLE_FEEL.enabled = false; }); });
    await boot(page, 37);
    await intoFight(page, 37);
    const r = await page.evaluate(() => ({
      canvas: !!document.querySelector('#pkb-stage > canvas.bf-particles'),
      breathe: document.getElementById('pkb-stage')!.getAnimations({ subtree: true }).some((a: any) => a.id === 'bf-breathe'),
      haptic: (window as any).BattleFeel.haptic('hit'),
    }));
    expect(r).toEqual({ canvas: false, breathe: false, haptic: false });
  });

  test('frame times through a full trade at 4x CPU throttle (FEEL_PERF=1)', async ({ page, browserName }) => {
    test.skip(!process.env.FEEL_PERF || browserName !== 'chromium', 'perf run only');
    test.setTimeout(120_000);
    await boot(page, 37);
    await intoFight(page, 37);
    const cdp = await page.context().newCDPSession(page);
    const out: Record<string, unknown> = {};
    await keepTrading(page); await tapMove(page); await page.waitForTimeout(400); await ready(page);   // a warm-up trade (first decode, first sounds)
    for (const mode of ['off', 'on', 'off2', 'on2']) {
      await page.evaluate((m) => { (window as any).BATTLE_FEEL.enabled = m.startsWith('on'); if (m.startsWith('on')) (window as any).BattleFeel.attach(document.getElementById('pkb-stage')); }, mode);
      await keepTrading(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.evaluate(() => {
        const w = window as any; w.__ft = []; w.__ftOn = true; let last = 0;
        const loop = (t: number) => { if (last) w.__ft.push(t - last); last = t; if (w.__ftOn) requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
      });
      await tapMove(page);
      await page.waitForTimeout(400);
      await ready(page);
      const ft: number[] = await page.evaluate(() => { const w = window as any; w.__ftOn = false; return w.__ft; });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const sorted = [...ft].sort((a, b) => a - b), q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
      const mean = ft.reduce((a, b) => a + b, 0) / ft.length;
      out[mode] = { frames: ft.length, fps: +(1000 / mean).toFixed(1), p50: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), worst: +sorted[sorted.length - 1].toFixed(1), over33: ft.filter((x) => x > 33.4).length };
    }
    console.log('[feel-perf] ' + JSON.stringify(out));
  });
});

test.describe('battle feel (Phase 2, Rive) @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('fighters not in the manifest stay static and no Rive file is requested', async ({ page }) => {
    const reqs: string[] = [], errs: string[] = [];
    page.on('request', (r) => { if (/lib\/rive\/|assets\/rive\//.test(r.url())) reqs.push(r.url()); });
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route('**/assets/rive/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ characters: ['someone_else'] }) }));
    await boot(page, 37);
    await intoFight(page, 37);
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].map((s) => (window as any).FighterRive.state(s)));
    expect(st).toEqual(['static', 'static']);
    expect(reqs.filter((u) => !/manifest\.json/.test(u))).toEqual([]);
    expect(reqs.some((u) => /assets\/rive\/manifest\.json/.test(u))).toBe(true);
    expect(errs.filter((e) => /rive/i.test(e))).toEqual([]);
  });

  test('the shipped manifest lists the default hunter, both floor 100 rigs, the Gatewarden, the Ascent and the floors past 100, and every .riv file is there', async ({ page }) => {
    await page.goto('/');
    const got = await page.evaluate(async () => {
      const m = await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json();
      const files: Record<string, { ok: boolean; magic: string; kb: number }> = {};
      for (const id of m.characters) {
        const r = await fetch('assets/rive/' + id + '.riv', { cache: 'no-store' }); const b = new Uint8Array(await r.arrayBuffer());
        files[id] = { ok: r.ok, magic: String.fromCharCode(...b.slice(0, 4)), kb: Math.round(b.length / 1024) };
      }
      return { ids: m.characters, files };
    });
    expect(got.ids).toEqual(['avatar-base', 'first_awakened', 'first_awakened_unbound', 'gatewarden', 'foe_aggressor', 'foe_sentinel', 'foe_trickster', 'boss_10', 'boss_20', 'boss_30', 'boss_40', 'boss_50', 'boss_60', 'boss_70', 'boss_80', 'boss_90',
      'boss_101a', 'boss_101b', 'boss_102_fire', 'boss_102_fang', 'boss_102_smoke', 'boss_103', 'boss_103_2', 'boss_103_3', 'boss_103_4',
      'boss_104', 'boss_104_hitter', 'boss_104_shield', 'boss_104_2', 'boss_104_3', 'boss_104_4',
      'boss_105', 'boss_105_foundry', 'boss_105_construct', 'boss_105_frame', 'boss_105_siege', 'boss_105_vault', 'boss_105_oracle', 'boss_105_reliquary', 'boss_105_burning']);   // W1491 — floor 100; W1492 — Co-op Gate 1; W1493 — the Ascent's regular foes; W1494 — its bosses 10-90; W1527 — floors 101-103 (the one Juggernaut rig, cut from form 1 only, is gone); W1529 — floor 104's six; W1545 — floor 105's nine
    for (const id of got.ids) { expect(got.files[id].ok).toBe(true); expect(got.files[id].magic).toBe('RIVE'); expect(got.files[id].kb).toBeGreaterThan(50); }
  });

  test('floor 103: the real rigs load with the whole contract, fire on a trade, and at its form change the Juggernaut\'s next form\'s rig takes over', async ({ page }) => {
    test.setTimeout(90_000);
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    await boot(page, 37);
    await into103(page, async () => { await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; }); });   // headless Chromium drops WebGL; the rigs still load
    const ids = await page.evaluate(() => ['pkb-spot-p', 'pkb-spot-b'].map((i) => (window as any).FighterRive.idFor(document.getElementById(i))));
    expect(ids[1]).toBe('boss_103');
    await page.waitForFunction(() => (window as any).FighterRive.state(document.getElementById('pkb-spot-b')) === 'rive', null, { timeout: 20_000 });
    const contract = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form'];
    const boss = ['intro', 'brace', 'taunt', 'hp', 'mv_shacklebash', 'mv_harden'];   // W1527 — a boss rig of its own, with its form 1 kit
    expect((await page.evaluate(() => (window as any).FighterRive._inputs(document.getElementById('pkb-spot-b')))).sort()).toEqual([...contract, ...boss].sort());
    if (ids[0] === 'avatar-base') {
      await page.waitForFunction(() => (window as any).FighterRive.state(document.getElementById('pkb-spot-p')) === 'rive', null, { timeout: 20_000 });
      expect((await page.evaluate(() => (window as any).FighterRive._inputs(document.getElementById('pkb-spot-p')))).sort()).toEqual([...contract].sort());
    }
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#pkb-spot-b .spr > img')!).opacity)).toBe('0');
    await keepTrading(page);
    await page.evaluate(() => { (window as any).Arena._live.sess().m.bot.attack = 1; });   // W1632 — its first blow can end this small hunter
    await tapMove(page);
    await ready(page);
    await shot(page, 'p2-real-rigs-103');
    // the first form change (the game swaps the picture, then reports it): the old rig plays it, then the form 2 rig takes over
    await page.evaluate(() => {
      document.querySelector('#pkb-spot-b .spr img')!.setAttribute('src', 'assets/arena/boss_103_2.webp');
      (window as any).BattleFeel.formChange(document.getElementById('pkb-stage'), { side: 'b', form: 1 });
    });
    expect(await page.evaluate(() => (window as any).FighterRive.state(document.getElementById('pkb-spot-b')))).toBe('rive');
    await page.waitForFunction(() => (window as any).FighterRive.idFor(document.getElementById('pkb-spot-b')) === 'boss_103_2'
      && (window as any).FighterRive._inputs(document.getElementById('pkb-spot-b')).includes('mv_earthbreaker')
      && (window as any).FighterRive.state(document.getElementById('pkb-spot-b')) === 'rive', null, { timeout: 20_000 });
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#pkb-spot-b .spr > img')!).opacity)).toBe('0');
    expect(errs.filter((e) => /rive|wasm/i.test(e))).toEqual([]);
  });

  test('when the runtime loses its WebGL context, every rig gives its fighter back the picture (no armless rigs)', async ({ page }) => {
    test.setTimeout(60_000);
    await boot(page, 37);
    await into103(page);
    // the runtime's mesh context was made and is watched; headless Chromium sometimes takes it back on its own
    await page.waitForFunction(() => (window as any).FighterRive._meshGL().length > 0, null, { timeout: 20_000 });
    await page.waitForFunction(() => ['pkb-spot-p', 'pkb-spot-b'].every((i) => (window as any).FighterRive.state(document.getElementById(i)) !== 'loading'), null, { timeout: 20_000 });
    await page.evaluate(() => { const g = (window as any).FighterRive._meshGL()[0]; const x = g.getExtension('WEBGL_lose_context'); if (x && !g.isContextLost()) x.loseContext(); });
    await page.waitForFunction(() => (window as any).FighterRive._glLost());
    const st = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].map((s) => (window as any).FighterRive.state(s)));
    expect(st).toEqual(['static', 'static']);
    expect(await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot .spr > img')].map((i) => getComputedStyle(i).opacity))).toEqual(['1', '1']);
    expect(await page.locator('#pkb-stage canvas.bf-rive').count()).toBe(0);
  });

  test('a listed rig takes over its fighter; the swing, the hit and the guard fire its triggers', async ({ page }) => {
    // a stand-in for the Rive runtime: records every trigger fired (the .riv itself needs the Rive editor)
    await page.addInitScript(() => {
      const w = window as any;
      w.__rigs = [];
      w.rive = {
        RuntimeLoader: { setWasmUrl() {} },
        Rive: function (this: any, o: any) {
          const self = this; self.src = o.src; self.fired = [] as string[];
          const mk = (n: string) => ({ name: n, value: 0, fire() { self.fired.push(n); } });
          self.ins = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death', 'form'].map(mk);
          self.resizeDrawingSurfaceToCanvas = () => {}; self.stateMachineInputs = () => self.ins; self.cleanup = () => {};
          const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);   // it 'draws' the fighter
          (o.canvas.classList.contains('bf-rive') ? w.__rigs : (w.__warm = w.__warm || [])).push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);   // the intro's warm-up rig kept apart
        },
      };
    });
    await boot(page, 37);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await intoFight(page, 37);
    const ids = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].map((s) => (window as any).FighterRive.idFor(s)));
    await page.route('**/assets/rive/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ characters: ids }) }));
    await page.evaluate(() => { (window as any).FighterRive._resetManifest(); (window as any).BattleFeel.attach(document.getElementById('pkb-stage')); });
    await page.waitForFunction(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].every((s) => (window as any).FighterRive.state(s) === 'rive'));
    const look = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].map((s) => ({
      img: getComputedStyle(s.querySelector('.spr > img')!).opacity, canvas: !!s.querySelector('.spr > canvas.bf-rive'), src: '' })));
    expect(look.every((l) => l.img === '0' && l.canvas)).toBe(true);
    const srcs = await page.evaluate(() => (window as any).__rigs.map((r: any) => r.src));
    expect(srcs.sort()).toEqual(ids.map((i) => 'assets/rive/' + i + '.riv').sort());
    await keepTrading(page);
    await tapMove(page);
    await ready(page);
    const fired = await page.evaluate(() => {
      const out: Record<string, string[]> = {};
      [...document.querySelectorAll('#pkb-stage .pkb-spot')].forEach((s, i) => { out[s.classList.contains('you') ? 'you' : 'foe'] = (window as any).__rigs.find((r: any) => r.src.indexOf((window as any).FighterRive.idFor(s)) !== -1).fired; });
      return out;
    });
    // the hunter swung and the foe was struck (or the other way round, then the trade back)
    const swings = ['attack', 'heavyAttack', 'cast'];
    expect(fired.you.some((t) => swings.includes(t)) || fired.foe.some((t) => swings.includes(t))).toBe(true);
    expect(fired.you.concat(fired.foe).some((t) => t === 'hit' || t === 'crit')).toBe(true);
    // a parry fires guard on the hunter; a form change sets the form input and fires formChange on the foe
    const more = await page.evaluate(() => {
      const BF = (window as any).BattleFeel, you = document.getElementById('pkb-spot-p'), st = document.getElementById('pkb-stage');
      BF.parry(you); BF.formChange(st, { side: 'b', form: 2 });
      const foeRig = (window as any).__rigs.find((r: any) => r.src.indexOf((window as any).FighterRive.idFor(document.getElementById('pkb-spot-b'))) !== -1);
      const youRig = (window as any).__rigs.find((r: any) => r.src.indexOf((window as any).FighterRive.idFor(you)) !== -1);
      return { youGuard: youRig.fired.includes('guard'), foeForm: foeRig.fired.includes('formChange'), form: foeRig.ins.find((i: any) => i.name === 'form').value };
    });
    expect(more).toEqual({ youGuard: true, foeForm: true, form: 2 });
    await page.waitForTimeout(100);
    await shot(page, 'p2-rive-mode-stand-in');
  });

  test('a rig file with the Rive Free-plan splash never takes over its fighter, and the console says why', async ({ page }) => {
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.addInitScript(() => {
      const w = window as any; w.__rigs = [];
      w.rive = { RuntimeLoader: { setWasmUrl() {} }, Rive: function (this: any, o: any) {
        const self = this; self.src = o.src; self.stateMachineInputs = () => []; self.cleanup = () => {}; self.resizeDrawingSurfaceToCanvas = () => {};
        const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 4, o.canvas.height / 4, o.canvas.width / 2, o.canvas.height / 2);
        w.__rigs.push(self); setTimeout(() => o.onLoad && o.onLoad(), 0);
      } };
    });
    await page.route(/assets\/rive\/[^/]+\.riv/, (r) => r.fulfill({ contentType: 'application/octet-stream', body: Buffer.from('RIVE....Watermark....') }));
    await boot(page, 37);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await intoFight(page, 37);
    const ids = await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].map((s) => (window as any).FighterRive.idFor(s)));
    await page.route('**/assets/rive/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ characters: ids }) }));
    await page.evaluate(() => { (window as any).FighterRive._resetManifest(); (window as any).BattleFeel.attach(document.getElementById('pkb-stage')); });
    await page.waitForFunction(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].every((s) => (window as any).FighterRive.state(s) === 'static'));
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot')].map((s) => (window as any).FighterRive.state(s)))).toEqual(['static', 'static']);
    expect(await page.locator('#pkb-stage canvas.bf-rive').count()).toBe(0);
    expect(await page.evaluate(() => [...document.querySelectorAll('#pkb-stage .pkb-spot .spr > img')].map((i) => getComputedStyle(i).opacity))).toEqual(['1', '1']);
    expect(errs.some((e) => /carries the Rive Free-plan splash/.test(e))).toBe(true);
  });

  test('the real runtime loads its wasm from the app (no CDN); a listed rig with no file falls back to the picture', async ({ page }) => {
    const reqs: string[] = [];
    page.on('request', (r) => reqs.push(r.url()));
    await page.route('**/assets/rive/*.riv', (r) => r.fulfill({ status: 404, body: '' }));   // W1493 — floor 37's foe has a rig now: no rig file is there
    await boot(page, 37);
    await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });
    await intoFight(page, 37);
    const foeId = await page.evaluate(() => (window as any).FighterRive.idFor(document.getElementById('pkb-spot-b')));
    await page.route('**/assets/rive/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ characters: [foeId] }) }));
    await page.evaluate(() => { (window as any).FighterRive._resetManifest(); (window as any).BattleFeel.attach(document.getElementById('pkb-stage')); });
    await page.waitForFunction(() => !!(window as any).rive && !!(window as any).rive.Rive, null, { timeout: 15_000 });
    const ok = await page.evaluate(async () => { const rv = (window as any).rive; await rv.RuntimeLoader.awaitInstance(); return true; });
    expect(ok).toBe(true);
    // no .riv for it on disk: the rig gives the fighter back its picture
    await page.waitForFunction(() => (window as any).FighterRive.state(document.getElementById('pkb-spot-b')) === 'static', null, { timeout: 15_000 });
    const img = await page.evaluate(() => getComputedStyle(document.querySelector('#pkb-spot-b .spr > img')!).opacity);
    expect(img).toBe('1');
    expect(reqs.some((u) => /lib\/rive\/rive\.wasm/.test(u))).toBe(true);
    expect(reqs.filter((u) => /unpkg|jsdelivr|cdn\.rive/.test(u))).toEqual([]);
  });
});

const camAnims = (page: Page) => page.evaluate(() => {
  const cam = document.querySelector('#arena-body .bf-cam')!;
  return [cam, ...cam.querySelectorAll('*')].flatMap((n) => (n as any).getAnimations()).filter((a: any) => a.id === 'bf-cam' && a.playState !== 'idle').length;
});
const rigScale = (page: Page) => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#arena-body .bf-rig')!).scale) || 1);

test.describe('battle feel (Phase 3, camera) @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the camera wrappers keep the layout: the stage fills the clip box, the battle does not scroll', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    const r = await page.evaluate(() => {
      const cam = document.querySelector('#arena-body .bf-cam')!.getBoundingClientRect(), st = document.getElementById('pkb-stage')!.getBoundingClientRect();
      const band = document.querySelector('#arena-body .pkb2-band')!.getBoundingClientRect(), b = document.getElementById('arena-body') as HTMLElement;
      return { same: Math.abs(cam.top - st.top) < 1 && Math.abs(cam.height - st.height) < 1 && Math.abs(cam.width - st.width) < 1,
        above: cam.bottom <= band.top + 1, fits: b.scrollHeight <= b.clientHeight + 1, rig: (window as any).BattleCamera.active() };
    });
    expect(r).toEqual({ same: true, above: true, fits: true, rig: true });
  });

  test('a swing drifts the camera; when the moves unlock it is home with nothing running', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    await keepTrading(page);
    await page.evaluate(() => {
      const w = window as any; w.__shots = [] as string[];
      const t = setInterval(() => { const s = w.BattleCamera.shot(); if (w.__shots[w.__shots.length - 1] !== s) w.__shots.push(s); }, 16);
      w.__shotsStop = () => clearInterval(t);
    });
    await tapMove(page);
    await page.waitForFunction(() => (window as any).__shots.includes('drift'), null, { timeout: 8000 });
    await page.waitForTimeout(250);
    await shot(page, 'p3-drift');
    await ready(page);
    await page.waitForTimeout(450);
    const shots = await page.evaluate(() => { (window as any).__shotsStop(); return (window as any).__shots; });
    expect(shots).toContain('drift');
    expect(await page.evaluate(() => (window as any).BattleCamera.shot())).toBe('neutral');
    expect(await camAnims(page)).toBe(0);
    expect(await rigScale(page)).toBe(1);
  });

  test('a crit punches in to about 1.1 and comes back; it never paints over the moves', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    await page.evaluate(() => (window as any).BattleCamera.crit('b'));
    await page.waitForTimeout(140);
    const z = await rigScale(page);
    expect(z).toBeGreaterThan(1.07);
    await shot(page, 'p3-crit');
    // the moves stay on top and tappable while the camera is pushed in
    const top = await page.evaluate(() => {
      const mv = document.querySelector('#arena-body .pkb-moves [data-ar="move"]')!.getBoundingClientRect();
      const hit = document.elementFromPoint(mv.left + mv.width / 2, mv.top + 4);
      const cam = document.querySelector('#arena-body .bf-cam')!.getBoundingClientRect();
      return { onMove: !!(hit && hit.closest('.pkb-moves')), clipBottom: cam.bottom, moveTop: mv.top };
    });
    expect(top.onMove).toBe(true);
    expect(top.clipBottom).toBeLessThanOrEqual(top.moveTop);
    await page.evaluate(() => (window as any).BattleCamera.neutral(0));
    expect(await rigScale(page)).toBe(1);
  });

  test("a boss's signature: slow push-in, the background blurs, a vignette closes in", async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    await page.evaluate(() => (window as any).BattleCamera.signature('b'));
    await page.waitForTimeout(950);
    const r = await page.evaluate(() => ({
      z: parseFloat(getComputedStyle(document.querySelector('#arena-body .bf-rig')!).scale),
      blur: parseFloat(getComputedStyle(document.querySelector('#pkb-stage > .bf-bgblur')!).opacity),
      vig: parseFloat(getComputedStyle(document.querySelector('#arena-body .bf-cam > .bf-vig')!).opacity),
    }));
    expect(r.z).toBeGreaterThan(1.1);
    expect(r.blur).toBeGreaterThan(0.9);
    expect(r.vig).toBeGreaterThan(0.5);
    await shot(page, 'p3-signature');
  });

  test('a finisher: letterbox bars and a parallax orbit, then a hard cut back', async ({ page }) => {
    await boot(page, 37);
    await intoFight(page, 37);
    const r = await page.evaluate(async () => {
      const CAM = (window as any).BattleCamera;
      CAM.finisher('b');
      await new Promise((res) => setTimeout(res, 600));
      const bar = document.querySelector('#arena-body .bf-cam > .bf-bar.t')!.getBoundingClientRect().height;
      const you = new DOMMatrix(getComputedStyle(document.getElementById('pkb-spot-p')!).translate === 'none' ? '' : '').m41;
      const tr = (id: string) => getComputedStyle(document.getElementById(id)!).translate;
      const bg = getComputedStyle(document.querySelector('#pkb-stage > .pkb-bgwrap')!).translate;
      return { bar, you: tr('pkb-spot-p'), foe: tr('pkb-spot-b'), bg, shot: CAM.shot(), _: you };
    });
    expect(r.bar).toBeGreaterThan(30);
    expect(r.shot).toBe('finisher');
    expect(r.you).not.toBe(r.foe);   // the near hunter and the far foe slide against each other
    await shot(page, 'p3-finisher');
    await page.evaluate(() => (window as any).BattleCamera.landed());
    await page.waitForTimeout(1300);
    expect(await page.evaluate(() => (window as any).BattleCamera.shot())).toBe('neutral');
    expect(await camAnims(page)).toBe(0);
  });

  test('reduced motion: the camera stays still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, 37);
    await intoFight(page, 37);
    await page.evaluate(() => { const C = (window as any).BattleCamera; C.crit('b'); C.signature('b'); C.finisher('b'); });
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => (window as any).BattleCamera.active())).toBe(false);
    expect(await camAnims(page)).toBe(0);
    expect(await rigScale(page)).toBe(1);
  });
});

test.describe('battle feel (Phase 4, DEBUG_3D_BATTLE) @390x844 touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('off by default: no three.js, no 3D canvas', async ({ page }) => {
    const reqs: string[] = [];
    page.on('request', (r) => { if (/three|\.glb/.test(r.url())) reqs.push(r.url()); });
    await boot(page, 37);
    await intoFight(page, 37);
    await page.waitForTimeout(300);
    expect(reqs).toEqual([]);
    expect(await page.locator('#pkb-stage > canvas.bf-3d-canvas').count()).toBe(0);
    expect(await page.evaluate(() => (window as any).Battle3D.state())).toBe('off');
  });

  test('on: the two stand-ins load, play a trade, and the camera runs in 3D (FEEL_PERF=1 measures)', async ({ page }) => {
    test.setTimeout(150_000);
    await page.addInitScript(() => { try { localStorage.setItem('DEBUG_3D_BATTLE', '1'); } catch (_) {} });
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    const heap0 = { v: 0 };
    await boot(page, 37);
    heap0.v = await page.evaluate(() => ((performance as any).memory ? (performance as any).memory.usedJSHeapSize : 0));
    await intoFight(page, 37);
    await page.waitForFunction(() => (window as any).Battle3D.state() === 'ready', null, { timeout: 20_000 });
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => (window as any).Battle3D.stats());
    expect(st.triangles).toBeGreaterThan(500);
    expect(st.fps).toBeGreaterThan(0);
    await shot(page, 'p4-3d-idle');
    await keepTrading(page);
    await tapMove(page);
    await page.waitForFunction(() => (window as any).Battle3D.stats().shot !== 'neutral', null, { timeout: 8000 });
    await page.waitForTimeout(260);
    await shot(page, 'p4-3d-swing');
    await ready(page);
    await page.evaluate(() => (window as any).BattleFeel.event('attack', 'p', { exe: true }));
    await page.waitForTimeout(600);
    await shot(page, 'p4-3d-orbit');
    expect(errs).toEqual([]);
    if (!process.env.FEEL_PERF) return;
    // the numbers for the report: download, memory, frames per second at 4x CPU throttle through a trade
    const size = await page.evaluate(() => performance.getEntriesByType('resource').filter((r: any) => /three-battle|\.glb/.test(r.name))
      .map((r: any) => ({ file: r.name.split('/').pop(), bytes: r.encodedBodySize || r.transferSize })));
    const heap1 = await page.evaluate(() => ((performance as any).memory ? (performance as any).memory.usedJSHeapSize : 0));
    const cdp = await page.context().newCDPSession(page);
    const fpsAt = async (rate: number) => {
      await keepTrading(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      await page.evaluate(() => { const w = window as any; w.__ft = []; w.__ftOn = true; let last = 0;
        const loop = (t: number) => { if (last) w.__ft.push(t - last); last = t; if (w.__ftOn) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
      await tapMove(page); await page.waitForTimeout(400); await ready(page);
      const ft: number[] = await page.evaluate(() => { const w = window as any; w.__ftOn = false; return w.__ft; });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const sorted = [...ft].sort((a, b) => a - b), mean = ft.reduce((a, b) => a + b, 0) / ft.length;
      return { fps: +(1000 / mean).toFixed(1), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1), worst: +sorted[sorted.length - 1].toFixed(1), over33: ft.filter((x) => x > 33.4).length, frames: ft.length };
    };
    const at1 = await fpsAt(1), at4 = await fpsAt(4);
    const gl = await page.evaluate(() => (window as any).Battle3D.stats());
    console.log('[3d-perf] ' + JSON.stringify({ size, heapAddedMB: +((heap1 - heap0.v) / 1048576).toFixed(1), at1, at4, gl }));
  });
});
