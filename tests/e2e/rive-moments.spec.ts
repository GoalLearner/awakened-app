/**
 * Awakened — Rive batches 2 and 3: the small moments (lib/rewardRive.js) on a phone-size touch screen (390x844).
 *
 * Presentation only. Pinned here, with a stand-in runtime that draws, has each rig's inputs and fires its events:
 *   - the manifest lists every batch 2 rig and each moment is on;
 *   - STRIKE plays over a hunt plate with its tier and is torn down after `settled`;
 *   - the streak flame takes the pact's tier and risk, hides the SVG while it plays and gives it back; a tier reached
 *     since the last look fires tierUp instead of play;
 *   - ARISE: the word lands on the rig's impact, not on the clock; the rig rests until the pact is sealed;
 *   - the Wardrobe medallion plays the showcase with the look's tier;
 *   - the launch logo forges in only on a launch after one that found the rig able to play, and hands the picture back;
 *   - the Status tab's hunter breathes once it is on the screen and hands the picture back, at most once in 20 s;
 *   - a rig whose file fails to load leaves every screen as it was (the SVG, the picture, the ARISE clock);
 *   - reduced motion never starts one;
 *   - the profile card's aura loops round the hunter while the card is open (the picture and the CSS aura hidden under it)
 *     and stops when the card closes or shows another hunter;
 *   - the Steps board: the leader's card and the 2nd and 3rd rings loop while it is open and stop when it closes (the top
 *     three who wear an aura wear it there instead of the metal; a leader who does loses the gold comets); your row
 *     climbs (once) when you went up since your last look this week; your 100K seal stamps on once a week;
 *   - the mythics (W1471): a locked mythic's preview turns its aura under the 3D relic, a tap flares it, closing stops it;
 *     a mythic owned since your last look breaks its tile's seal once, when the tile is on the screen; reduced motion never.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const FILES = /assets\/rive\/(relic_reveal|rank_up|strike|logo|showcase|shadow|flame|hunter_idle|levelup|shadow_wisp|payout|xpbar|ob_mark|ob_wolf|ob_relic|ob_gate|aura_motes|aura_embers|aura_storm|aura_void|aura_stardust|lb_leader|lb_leader_bare|lb_ring_silver|lb_ring_bronze|lb_climb|lb_stamp|lb_aura_motes|lb_aura_embers|lb_aura_storm|lb_aura_void|lb_aura_stardust|mythic_aura_[a-z_]+|mythic_seal)\.riv/;

async function seed(page: Page, extra: Record<string, string> = {}) {
  await page.addInitScript((extra) => {
    const css = '#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__rm')) return; sessionStorage.setItem('__rm', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      Object.keys(extra).forEach((k) => localStorage.setItem(k, extra[k]));
    } catch (_) { /* noop */ }
  }, extra);
}

// The stand-in runtime. Each trigger fires the rig's events: strike → hit, settled; rise → impact, settled;
// play / tierUp → settled. Every rig made is kept in __rigs.
async function standIn(page: Page, opts: { fail?: boolean } = {}) {
  await page.addInitScript((fail) => {
    const w = window as any;
    w.__rigs = [];
    const INS: Record<string, string[]> = {
      Reveal: ['rarity', 'open', 'skip'], Rank: ['fromRank', 'toRank', 'division', 'marks', 'play'],
      Strike: ['strike', 'tier'], Flame: ['tier', 'risk', 'play', 'tierUp'], Arise: ['rise'], Show: ['play', 'tier'], Forge: ['play'], Idle: ['play'],
      Level: ['play', 'tier'], Wisp: ['march', 'rest', 'stir'], Payout: ['play', 'kind'], Bar: ['pos', 'gain', 'cross'],
      Gate: ['open'], Wolf: ['wake', 'strike', 'power'], Flip: ['flip', 'rarity'], Enter: ['enter'], Aura: [], Lead: [], Ring: [], Climb: ['play'], Stamp: ['play'], Seal: ['play'],
    };
    w.rive = {
      RuntimeLoader: { setWasmUrl() {} },
      EventType: { RiveEvent: 'riveevent' },
      Fit: { Contain: 'contain' }, Alignment: { Center: 'center' },
      Layout: function (this: any, o: any) { Object.assign(this, o); },
      decodeImage: () => Promise.resolve({ unref() {} }),
      Rive: function (this: any, o: any) {
        const self = this; self.src = o.src; self.sm = o.stateMachines; self.fired = [] as string[]; self.paused = false; self.cleaned = false; self.images = [] as string[];
        let on: ((e: any) => void) | null = null;
        const emit = (n: string, ms: number) => setTimeout(() => { if (!self.cleaned && on) on({ data: { name: n } }); }, ms);
        const mk = (n: string) => ({ name: n, value: 0, fire() {
          self.fired.push(n);
          if (n === 'strike') { emit('hit', 100); emit('settled', 400); }
          else if (n === 'rise') { emit('impact', 500); emit('settled', 900); }
          else if (n === 'play' || n === 'tierUp' || n === 'open') { if (n === 'open') emit('burst', 150); if (self.sm === 'Rank' || self.sm === 'Level' || self.sm === 'Climb' || self.sm === 'Stamp' || self.sm === 'Seal') emit('impact', 150); if (self.sm === 'Payout') emit('arrive', 300); emit('settled', 500); }
          else if (n === 'march' || n === 'rest' || n === 'stir' || n === 'gain' || n === 'cross' || n === 'wake' || n === 'flip' || n === 'enter') emit('settled', 500);
          if (n === 'skip') emit('settled', 60);
        } });
        self.ins = (/mythic_aura_/.test(o.src || '') ? ['flare'] : (INS[o.stateMachines] || [])).map(mk);   // a mythic's aura flares on a tap
        self.stateMachineInputs = () => self.ins; self.on = (_t: string, fn: any) => { on = fn; };
        self.pause = () => { self.paused = true; }; self.play = () => { self.paused = false; }; self.cleanup = () => { self.cleaned = true; }; self.offscreen = o.useOffscreenRenderer;
        self.resizeDrawingSurfaceToCanvas = () => {};
        w.__rigs.push(self);
        if (fail) { setTimeout(() => o.onLoadError && o.onLoadError(), 0); return; }
        ['relic', 'letterOld', 'letterNew', 'hunter'].forEach((nm) => { try { o.assetLoader && o.assetLoader({ isImage: true, name: nm, setRenderImage() { self.images.push(nm); } }); } catch (_) {} });
        const g = o.canvas.getContext('2d'); g.fillStyle = '#fff';
        g.fillRect(o.canvas.width / 3, o.canvas.height / 3, o.canvas.width / 3, o.canvas.height / 3);
        // an aura rig draws the hunter over its whole box every frame (unless a test says its picture never arrived)
        if (o.stateMachines === 'Aura') {
          // W1486 — like the real rig it clears every frame, and without the hunter it still draws its light (faint)
          const frame = () => { if (self.cleaned) return; if (!self.paused) { const c = o.canvas.getContext('2d'); c.clearRect(0, 0, o.canvas.width, o.canvas.height); c.fillStyle = w.__auraNoHunter ? 'rgba(160,90,255,0.3)' : '#fff'; c.fillRect(0, 0, o.canvas.width, o.canvas.height); } requestAnimationFrame(frame); };
          requestAnimationFrame(frame);
        }
        setTimeout(() => o.onLoad && o.onLoad(), 0);
      },
    };
  }, !!opts.fail);
  await page.route(FILES, (r) => r.fulfill({ contentType: 'application/octet-stream', body: Buffer.from('RIVE stand-in, no splash') }));
}

async function boot(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).RewardRive && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL
  await page.waitForFunction(() => !document.getElementById('awakened-splash') || document.getElementById('awakened-splash')!.classList.contains('is-hidden'), null, { timeout: 8000 }).catch(() => {});
}

const rig = (page: Page, sm: string) => page.evaluate((sm) => {
  const r = (window as any).__rigs.filter((x: any) => x.sm === sm).pop();
  return r && { fired: r.fired, ins: Object.fromEntries(r.ins.map((i: any) => [i.name, i.value])), paused: r.paused, cleaned: r.cleaned, images: r.images };
}, sm);
const live = (page: Page) => page.evaluate(() => (window as any).RewardRive._live());

test.describe('Rive batch 2 moments', () => {
  test('the manifest lists every batch 2 rig and each moment is on', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    const ids = await page.evaluate(async () => (await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json()).rewards);
    expect(ids).toEqual(expect.arrayContaining(['strike', 'logo', 'showcase', 'shadow', 'flame', 'hunter_idle']));
    expect(await page.evaluate(() => ['strike', 'flame', 'arise', 'showcase', 'logo', 'hunter'].map((m) => (window as any).RewardRive.momentOn(m)))).toEqual([true, true, true, true, true, true]);
  });

  test('STRIKE plays over the plate with its tier and is torn down after it settles', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => {
      const d = document.createElement('div'); d.id = 'tplate'; d.style.cssText = 'position:fixed;left:135px;top:380px;width:120px;height:44px';
      document.body.appendChild(d);
      (window as any).__hit = 0;
      (window as any).RewardRive.playStrike({ plate: d, tier: 1, onHit: () => { (window as any).__hit = 1; } });
    });
    await expect.poll(() => rig(page, 'Strike').then((r) => r && r.fired)).toEqual(['strike']);
    expect((await rig(page, 'Strike'))!.ins.tier).toBe(1);
    await expect.poll(() => page.evaluate(() => (window as any).__hit)).toBe(1);
    await expect.poll(() => rig(page, 'Strike').then((r) => r && r.cleaned), { timeout: 3000 }).toBe(true);
    await expect.poll(() => live(page)).toEqual([]);
    expect(await page.locator('#rr-layer canvas').count()).toBe(0);
  });

  test('the streak flame takes the tier and risk, hides the SVG while it plays and gives it back', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => { (window as any).__pfDemo(); });
    await page.locator('[data-pf-open="d2"]').first().click();   // galilea: 41 days, safe
    await expect.poll(() => rig(page, 'Flame').then((r) => r && r.fired), { timeout: 4000 }).toEqual(['play']);
    const r = (await rig(page, 'Flame'))!;
    expect(r.ins.risk).toBe(false);
    expect(r.ins.tier).toBeGreaterThan(0);
    await expect.poll(() => rig(page, 'Flame').then((x) => x && x.cleaned), { timeout: 3000 }).toBe(true);
    expect(await page.locator('[data-pf-sheet] .pf-bigflame').first().evaluate((e) => (e as HTMLElement).style.visibility)).toBe('');
    // a tier reached since the last look flares instead
    await page.evaluate(() => {
      const seen = JSON.parse(localStorage.getItem('hb_pf_tier_seen') || '{}'); seen.d1 = 0; localStorage.setItem('hb_pf_tier_seen', JSON.stringify(seen));
      (window as any).__pfDemo();
    });
    await page.locator('[data-pf-open="d1"]').first().click();   // rendiesel: 128 days, at risk
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Flame').length), { timeout: 4000 }).toBe(2);
    const up = (await rig(page, 'Flame'))!;
    expect(up.fired).toEqual(['tierUp']);
    expect(up.ins.risk).toBe(true);
  });

  test('ARISE: the word lands on the rig\'s impact, and the rig rests until the pact is sealed', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => { (window as any).__a0 = performance.now(); (window as any).__arise('the_steel_wolf'); });
    await expect.poll(() => rig(page, 'Arise').then((r) => r && r.fired), { timeout: 4000 }).toEqual(['rise']);
    // the stand-in's impact comes 0.5 s after rise, well before the clock's 1.6 s
    await expect(page.locator('.arise-word.slam')).toHaveText('ARISE.', { timeout: 1400 });
    await expect(page.locator('.arise-does.show')).toBeVisible({ timeout: 4000 });
    const r = (await rig(page, 'Arise'))!;
    expect(r.paused).toBe(true);
    expect(r.cleaned).toBe(false);
    expect(await page.locator('.arise-stage canvas.rr-rive').count()).toBe(1);
    await page.waitForTimeout(1200);
    await page.locator('.arise-overlay').click();
    await expect(page.locator('.arise-overlay')).toHaveCount(0);
    await expect.poll(() => rig(page, 'Arise').then((x) => x && x.cleaned)).toBe(true);
  });

  test('the Wardrobe medallion plays the showcase with the look\'s tier', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => {
      const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:137px;top:360px;width:116px;height:116px';
      document.body.appendChild(d);
      (window as any).RewardRive.playShowcase({ med: d, tier: 1 });
    });
    await expect.poll(() => rig(page, 'Show').then((r) => r && r.fired)).toEqual(['play']);
    expect((await rig(page, 'Show'))!.ins.tier).toBe(1);
    await expect.poll(() => live(page), { timeout: 3000 }).toEqual([]);
  });

  // W1688 — the loading screen is plain pictures and CSS now (owner 2026-12-28); no rig plays on it.
  test('the loading screen: the hunter, then the eyes open, and no rig plays', async ({ page }) => {
    await seed(page, { hb_rr_logo: '1' }); await standIn(page);
    await page.route(/\/app\.js(\?|$)/, (r) => r.abort());   // hold it on the loading screen
    await page.goto('/');
    await page.waitForFunction(() => { const p = [...document.querySelectorAll('.splash-stage img')] as HTMLImageElement[]; return p.length === 5 && p.every((i) => i.complete && i.naturalWidth > 0); });
    const at = (ms: number) => page.evaluate((t) => { const e = document.querySelector('.splash-eyes')!; e.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }); return Number(getComputedStyle(e).opacity); }, ms);
    expect(await at(300)).toBe(0);
    expect(await at(1000)).toBe(1);
    await expect(page.locator('.splash-name')).toHaveAttribute('alt', 'Awakened');
    await expect(page.locator('.splash-subtitle')).toHaveText('Discipline becomes power');
    expect(await page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Forge').length)).toBe(0);
    for (const [w, h] of [[430, 932], [375, 667], [320, 568], [1024, 1366]]) {
      await page.setViewportSize({ width: w, height: h });
      const g = await page.evaluate(() => { const r = (s: string) => document.querySelector(s)!.getBoundingClientRect(); const n = r('.splash-name'), t = r('.splash-subtitle'), l = r('.splash-loading-text'); return { gap: t.top - (n.bottom - n.height * 26 / 97) /* the picture's clear margin under the letters */, end: l.top - t.bottom, wide: document.documentElement.scrollWidth }; });
      expect(g.gap, w + ' name and slogan').toBeGreaterThanOrEqual(0); expect(g.end, w + ' slogan and loading line').toBeGreaterThan(0); expect(g.wide).toBeLessThanOrEqual(w);
    }
  });

  test('the Status tab\'s hunter breathes once, hands the picture back, and waits 20 s before the next', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.locator('[data-tab="profile"]').first().click();
    // it waits until the picture is on the screen
    await page.evaluate(() => window.scrollTo(0, 0));
    const below = await page.locator('#sc-avatar-img').evaluate((e) => e.getBoundingClientRect().top > innerHeight);   // W1605 — the hunter now stands at the top of the tab
    if (below) { await page.waitForTimeout(900); expect(await page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Idle').length)).toBe(0); }
    await page.locator('#sc-avatar-img').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect.poll(() => rig(page, 'Idle').then((r) => r && r.fired), { timeout: 4000 }).toEqual(['play']);
    expect((await rig(page, 'Idle'))!.images).toContain('hunter');
    await expect.poll(() => rig(page, 'Idle').then((r) => r && r.cleaned), { timeout: 3000 }).toBe(true);
    expect(await page.locator('#sc-avatar-img').evaluate((e) => (e as HTMLElement).style.opacity)).toBe('');
    await page.locator('[data-tab="habits"]').first().click().catch(() => {});
    await page.locator('[data-tab="profile"]').first().click();
    await page.locator('#sc-avatar-img').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Idle').length)).toBe(1);
  });

  test('a rig whose file fails leaves each screen as it was', async ({ page }) => {
    await seed(page); await standIn(page, { fail: true }); await boot(page);
    await page.evaluate(() => { (window as any).__pfDemo(); });
    await page.locator('[data-pf-open="d2"]').first().click();
    await page.waitForTimeout(1200);
    expect(await page.locator('[data-pf-sheet] .pf-bigflame').first().evaluate((e) => (e as HTMLElement).style.visibility)).toBe('');
    await page.evaluate(() => { (window as any).closePactFlames(); (window as any).__arise('the_steel_wolf'); });
    await expect(page.locator('.arise-word.slam')).toHaveText('ARISE.', { timeout: 2500 });
    await expect(page.locator('.arise-does.show')).toBeVisible({ timeout: 4000 });
    expect(await page.locator('canvas.rr-rive').count()).toBe(0);
  });

  test('reduced motion never starts one', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seed(page, { hb_rr_logo: '1' }); await standIn(page); await boot(page);
    expect(await page.evaluate(() => ['strike', 'flame', 'arise', 'showcase', 'logo', 'hunter'].map((m) => (window as any).RewardRive.momentOn(m)))).toEqual([false, false, false, false, false, false]);
    await page.locator('[data-tab="profile"]').first().click();
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => (window as any).__rigs.length)).toBe(0);
  });
});

test.describe('Rive batch 3 moments', () => {
  test('the manifest lists every batch 3 rig and each moment is on', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    const ids = await page.evaluate(async () => (await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json()).rewards);
    expect(ids).toEqual(expect.arrayContaining(['levelup', 'shadow_wisp', 'payout', 'xpbar']));
    expect(await page.evaluate(() => ['levelup', 'wisp', 'payout', 'xpbar'].map((m) => (window as any).RewardRive.momentOn(m)))).toEqual([true, true, true, true]);
  });

  test('LEVEL UP: the rig plays behind the card with its tier, in place of the CSS burst', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => (window as any).__statUps({ type: 'statUp', ups: [{ stat: { id: 'STR', color: '#ef4444' }, from: 19, to: 20, bonusPts: 0 }] }));
    await expect(page.locator('#statup-ov')).toHaveClass(/statup-ov--on/);
    await expect.poll(() => rig(page, 'Level').then((r) => r && r.fired), { timeout: 4000 }).toEqual(['play']);
    expect((await rig(page, 'Level'))!.ins.tier).toBe(2);   // level 20: mastered
    expect(await page.locator('#statup-ov .statup-burst').evaluate((e) => (e as HTMLElement).style.display)).toBe('none');
    const z = await page.evaluate(() => [getComputedStyle(document.querySelector('#statup-ov canvas.rr-rive')!).zIndex, getComputedStyle(document.querySelector('#statup-ov .statup-card')!).zIndex]);
    expect(Number(z[1])).toBeGreaterThan(Number(z[0]));
    await expect.poll(() => rig(page, 'Level').then((r) => r && r.cleaned), { timeout: 3000 }).toBe(true);
  });

  test('LEVEL UP: a rig that fails puts the CSS burst back', async ({ page }) => {
    await seed(page); await standIn(page, { fail: true }); await boot(page);
    await page.evaluate(() => (window as any).__statUps({ type: 'statUp', ups: [{ stat: { id: 'VIT', color: '#22c55e' }, from: 3, to: 4, bonusPts: 0 }] }));
    await expect(page.locator('#statup-ov')).toHaveClass(/statup-ov--on/);
    await expect.poll(() => page.locator('#statup-ov .statup-burst').evaluate((e) => (e as HTMLElement).style.display), { timeout: 3000 }).toBe('');
  });

  test('the Shadow Army roster: marching shadows stir as it opens; a toggle rises or sinks', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => (window as any).__arise('the_steel_wolf'));
    await page.waitForTimeout(3200);
    await page.locator('.arise-overlay').click();
    await expect(page.locator('.arise-overlay')).toHaveCount(0);
    const before = await page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Wisp').length);
    await page.locator('[data-tab="profile"]').first().click();
    await page.locator('#shadow-strip').scrollIntoViewIfNeeded();
    await page.locator('#shadow-strip').click();
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Wisp').length), { timeout: 3000 }).toBe(before + 1);
    expect((await rig(page, 'Wisp'))!.fired).toEqual(['stir']);
    await page.waitForTimeout(700);
    await page.locator('#shadow-roster [data-shadow-toggle]').first().click();   // marching -> rest
    await expect.poll(() => rig(page, 'Wisp').then((r) => r && r.fired), { timeout: 3000 }).toEqual(['rest']);
    await page.waitForTimeout(700);
    await page.locator('#shadow-roster [data-shadow-toggle]').first().click();   // rest -> march
    await expect.poll(() => rig(page, 'Wisp').then((r) => r && r.fired), { timeout: 3000 }).toEqual(['march']);
  });

  test('the win screen: light streams into the XP and souls into the souls as they count up', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => (window as any).__queueBossResult({ bossId: 'the_marathon_wraith', bossName: 'The Marathon Wraith', rank: 'C', kill_count: 9, conditionLabel: 'x', xp: 30, souls: 200, drop: null, mercy: null }));
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Payout').map((r: any) => r.ins.find((i: any) => i.name === 'kind').value)), { timeout: 12000 }).toEqual([0, 1]);
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Payout').every((r: any) => r.cleaned)), { timeout: 3000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => { const e = document.querySelector('#boss-result-overlay .hr-souls .hr-cnt'); return e && e.textContent; }), { timeout: 4000 }).toBe('200');
  });

  test('the header XP bar: the head follows the fill; crossing 100 adds the sweep', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => {
      const hdr = document.getElementById('xp-strip')!; const num = hdr.querySelector('[data-hx-xp]') as HTMLElement; num.setAttribute('data-hx-xp', '80');
      const bar = hdr.querySelector('[data-hx-bar]') as HTMLElement; bar.style.width = '80%';
    });
    const ok = await page.evaluate(() => !!document.querySelector('#xp-strip [data-hx-bar]'));
    test.skip(!ok, 'no XP bar in this header');
    await page.evaluate(() => (window as any).RewardRive.playXpBar({ bar: document.querySelector('#xp-strip [data-hx-bar]'), cross: true }));
    await expect.poll(() => rig(page, 'Bar').then((r) => r && r.fired), { timeout: 3000 }).toEqual(['gain', 'cross']);
    await page.evaluate(() => { (document.querySelector('#xp-strip [data-hx-bar]') as HTMLElement).style.width = '100%'; });
    await expect.poll(() => rig(page, 'Bar').then((r) => r && r.ins.pos)).toBe(100);
    await expect.poll(() => rig(page, 'Bar').then((r) => r && r.cleaned), { timeout: 3000 }).toBe(true);
  });

  test('reduced motion never starts one', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seed(page); await standIn(page); await boot(page);
    expect(await page.evaluate(() => ['levelup', 'wisp', 'payout', 'xpbar'].map((m) => (window as any).RewardRive.momentOn(m)))).toEqual([false, false, false, false]);
  });
});

// 2026-12-06 — owner: "Build all four": the first run's four Rive moments, each over the screen's own picture.
test.describe('Rive onboarding moments', () => {
  test('the manifest lists the four onboarding rigs and each moment is on', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    const ids = await page.evaluate(async () => (await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json()).rewards);
    expect(ids).toEqual(expect.arrayContaining(['ob_mark', 'ob_wolf', 'ob_relic', 'ob_gate']));
    expect(await page.evaluate(() => ['obMark', 'obWolf', 'obRelic', 'obGate'].map((m) => (window as any).RewardRive.momentOn(m)))).toEqual([true, true, true, true]);
  });

  test('one tap on the mark plays the Gate rig and the Gate still opens', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => (window as any).__obGatePreview(''));
    await expect(page.locator('#signin-gate .ob4-s-gate')).toHaveClass(/is-on/, { timeout: 5000 });
    await page.locator('#signin-gate .ob4-mark').click();
    await expect.poll(() => rig(page, 'Gate').then((r) => r && r.fired), { timeout: 3000 }).toEqual(['open']);
    await expect(page.locator('#signin-gate .ob4-s-gate')).toHaveClass(/is-open/, { timeout: 5000 });
    await expect.poll(() => rig(page, 'Gate').then((r) => r && r.cleaned), { timeout: 3000 }).toBe(true);
  });

  test('the Wolf wakes as its screen opens, the strike lands with its power, a relic turns, and the license goes through the Gate', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => (window as any).__replayOnboarding());
    await page.waitForFunction(() => !!(window as any).__ob);
    await page.evaluate(() => { const ob = (window as any).__ob; ob.D.health = true; ob.D.today = 2500; ob.go('wolf'); });
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Wolf').map((r: any) => r.fired.join())), { timeout: 4000 }).toEqual(['wake']);
    await page.locator('#cn-wolf').focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Wolf').map((r: any) => r.fired.join())), { timeout: 4000 }).toEqual(['wake', 'strike']);
    expect((await rig(page, 'Wolf'))!.ins.power).toBe(2);   // 2,500 steps: beaten
    await page.evaluate(() => (window as any).__ob.go('hunt'));
    const first = page.locator('#cin-onboarding .ob4-relic').first();
    await page.waitForTimeout(1000);
    await first.click();
    await expect.poll(() => rig(page, 'Flip').then((r) => r && r.fired), { timeout: 3000 }).toEqual(['flip']);
    const want = await first.getAttribute('data-rarity');
    expect((await rig(page, 'Flip'))!.ins.rarity).toBe(['common', 'rare', 'ultra_rare', 'mythic'].indexOf(want || 'common'));
    await page.evaluate(() => (window as any).__ob.go('source'));
    await page.locator('#cin-onboarding [data-v="search"] .ob4-src-lab').click(); await page.locator('#cn-srcCont').click();
    await expect(page.locator('.ob4-s-goal')).toHaveClass(/is-on/, { timeout: 8_000 }); await page.locator('#cn-goalSet').dispatchEvent('click');   // W1708 — the daily goal is last
    await expect.poll(() => rig(page, 'Enter').then((r) => r && r.fired), { timeout: 3000 }).toEqual(['enter']);
  });

  test('reduced motion never starts an onboarding rig', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seed(page); await standIn(page); await boot(page);
    expect(await page.evaluate(() => ['obMark', 'obWolf', 'obRelic', 'obGate'].map((m) => (window as any).RewardRive.momentOn(m)))).toEqual([false, false, false, false]);
  });
});

test.describe("The profile card's aura", () => {
  const card = (page: Page, aura: string, alias = 'Hunter') => page.evaluate(({ aura, alias }) => (window as any).__pcRender({ alias, rankTier: 'S', rankLabel: 'S RANK',
    avatarId: 'avatar-skin-shadowborn.png', power: 8652, bossesSlain: 604, avgStepsPerDay: 4450, ultraRareDrops: 32, bestFloor: 102, cardAura: aura }, false), { aura, alias });
  const auras = (page: Page) => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Aura').map((r: any) => ({ src: r.src, cleaned: r.cleaned, images: r.images })));
  const look = (page: Page) => page.evaluate(() => ({
    img: (document.querySelector('#pc-body .pcc-art') as HTMLElement).style.opacity,
    top: (document.querySelector('#pc-body .pcc-art') as HTMLElement).style.zIndex === '2',   // W1486 — the card's picture over the rig's canvas
    css: ((document.querySelector('#pc-body .pcc-plate .wx-aura') as HTMLElement) || { style: { visibility: 'none' } }).style.visibility,
    canvas: !!document.querySelector('#pc-body .pcc-plate canvas.rr-rive'),
  }));

  test('the manifest lists the five aura rigs and each can play', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    const ids = await page.evaluate(async () => (await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json()).rewards);
    expect(ids).toEqual(expect.arrayContaining(['aura_motes', 'aura_embers', 'aura_storm', 'aura_void', 'aura_stardust']));
    expect(await page.evaluate(() => ['motes', 'embers', 'storm', 'void', 'stardust', 'none'].map((a) => (window as any).RewardRive.auraOn(a)))).toEqual([true, true, true, true, true, false]);
  });

  test("it loops on the card with the hunter's picture, hides the picture and the CSS aura, and stops when the card closes", async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await card(page, 'storm');
    await expect.poll(() => look(page), { timeout: 15000 }).toEqual({ img: '0', top: false, css: 'hidden', canvas: true });
    const a = await auras(page);
    expect(a).toHaveLength(1);
    expect(a[0].src).toContain('aura_storm.riv');
    expect(a[0].images).toContain('hunter');
    await page.waitForTimeout(4500);   // longer than any one-shot failsafe: a loop never settles
    expect((await auras(page))[0].cleaned).toBe(false);
    expect(await look(page)).toEqual({ img: '0', top: false, css: 'hidden', canvas: true });
    await page.evaluate(() => document.getElementById('pc-overlay')!.click());
    await expect.poll(() => auras(page).then((x) => x[0].cleaned), { timeout: 3000 }).toBe(true);
    expect(await look(page).then((l) => [l.img, l.top])).toEqual(['', false]);
  });

  test("a rig that does not draw the hunter keeps the card's own picture, with the aura round it", async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.evaluate(() => { (window as any).__auraNoHunter = true; });
    await card(page, 'storm');
    await expect.poll(() => auras(page).then((a) => a.length), { timeout: 5000 }).toBe(1);
    // past the first look (1.5 s): wait for it rather than a fixed time, so a busy machine still passes
    await expect.poll(() => look(page), { timeout: 8000 }).toEqual({ img: '', top: true, css: '', canvas: true });
    // the hunter arrives: the rig takes over at the next look
    await page.evaluate(() => { (window as any).__auraNoHunter = false; });
    await expect.poll(() => look(page), { timeout: 8000 }).toEqual({ img: '0', top: false, css: 'hidden', canvas: true });
  });

  // W1486 — owner 2026-12-07: "Investigate why the avatar is covered sometimes by the aura effects". The rig stopped
  // drawing the hunter on the phone and the card's picture came back UNDER the canvas, under the rig's body glow.
  test("a rig that loses the hunter: the card's picture comes back OVER the aura, and keeps it for that open", async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await card(page, 'void');
    await expect.poll(() => look(page), { timeout: 15000 }).toEqual({ img: '0', top: false, css: 'hidden', canvas: true });
    await page.evaluate(() => { (window as any).__auraNoHunter = true; });
    await expect.poll(() => look(page), { timeout: 3000 }).toEqual({ img: '', top: true, css: '', canvas: true });   // two looks without it (about 1 s)
    // the hunter comes back on the rig: no flicker, the card's picture stays on top for this open
    await page.evaluate(() => { (window as any).__auraNoHunter = false; });
    await page.waitForTimeout(1500);
    expect(await look(page)).toEqual({ img: '', top: true, css: '', canvas: true });
    // the picture really is over the canvas: it is what is hit at the hunter's middle
    const over = await page.evaluate(() => {
      const img = document.querySelector('#pc-body .pcc-art') as HTMLElement, cv = document.querySelector('#pc-body .pcc-plate canvas.rr-rive') as HTMLElement;
      return Number(getComputedStyle(img).zIndex) > Number(getComputedStyle(cv).zIndex);
    });
    expect(over).toBe(true);
    // the next open starts fresh
    await card(page, 'void', 'Other');
    await expect.poll(() => look(page), { timeout: 15000 }).toEqual({ img: '0', top: false, css: 'hidden', canvas: true });
  });

  test("another hunter's card stops the last aura; no aura plays nothing", async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await card(page, 'void');
    await expect.poll(() => look(page).then((l) => l.canvas), { timeout: 5000 }).toBe(true);
    await card(page, 'stardust', 'Other');
    await expect.poll(() => auras(page).then((x) => x.map((r) => [r.src.replace(/.*\//, ''), r.cleaned])), { timeout: 5000 })
      .toEqual([['aura_void.riv', true], ['aura_stardust.riv', false]]);
    await card(page, 'none', 'Third');
    await expect.poll(() => auras(page).then((x) => x.every((r) => r.cleaned)), { timeout: 3000 }).toBe(true);
    await page.waitForTimeout(600);
    expect(await auras(page)).toHaveLength(2);
  });

  test('a rig that fails to load keeps the picture and the CSS aura; reduced motion never starts one', async ({ page, browser }) => {
    await seed(page); await standIn(page, { fail: true }); await boot(page);
    await card(page, 'embers');
    await page.waitForTimeout(1500);
    expect(await look(page)).toEqual({ img: '', top: false, css: '', canvas: false });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const p2 = await ctx.newPage();
    await seed(p2); await standIn(p2); await boot(p2);
    expect(await p2.evaluate(() => (window as any).RewardRive.auraOn('embers'))).toBe(false);
    await ctx.close();
  });
});

test.describe('The Steps board', () => {
  const WEEK = `(() => { const d = new Date(), k = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(d); let wd = -1;
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short' }).formatToParts(d).forEach((p) => { if (p.type === 'weekday') wd = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.value); });
    const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(k), u = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - wd * 86400000);
    return u.getUTCFullYear() + '-' + String(u.getUTCMonth() + 1).padStart(2, '0') + '-' + String(u.getUTCDate()).padStart(2, '0'); })()`;
  async function openBoard(page: Page, opts: { lastRank?: number; club?: boolean; leadAura?: string; cardAuras?: Record<string, string>; myAura?: string } = {}) {
    await page.evaluate(({ opts, WEEK }) => {
      const w = window as any, A = w.Auth, u = A.getCurrentUser && A.getCurrentUser(), me = (u && u.alias) || 'devuser';
      const wk = (0, eval)(WEEK);
      if (opts.lastRank) localStorage.setItem('hb_lb_seen_rank_v1', JSON.stringify({ week: wk, rank: opts.lastRank }));
      if (opts.myAura) localStorage.setItem('hb_card_aura', opts.myAura);
      w.__profileFetches = [];
      A.fetchPublicProfile = async (alias: string) => { w.__profileFetches.push(alias); return { ok: true, alias, cardAura: (opts.cardAuras || {})[alias] || 'none' }; };
      const top: any[] = [
        Object.assign({ rank: 1, alias: 'ricin', current_value: 26105, avatar_id: 'avatar-skin-violetqueen.png' }, opts.leadAura ? { card_aura: opts.leadAura } : {}),
        { rank: 2, alias: 'arnould', current_value: 10674, avatar_id: 'avatar-skin-huntmaster.png' },
        { rank: 3, alias: me, current_value: 10626, avatar_id: 'avatar-skin-shadowborn.png', club_100k: !!opts.club },
        { rank: 4, alias: 'rival', current_value: 9981 }, { rank: 5, alias: 'krag', current_value: 5383 },
      ];
      A.fetchLeaderboardTop = async () => ({ ok: true, final: false, week: null, top, me: { rank: 3, current_value: 10626 } });
      A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] });
      A.fetchStep100kClub = async () => ({ ok: true, members: [] });
      A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
      w.openLeaderboardRanking('step_total');
    }, { opts, WEEK });
    await page.locator('#lb-rank-sheet .lb-rank-leader').waitFor();
  }
  const rigs = (page: Page, sm: string) => page.evaluate((sm) => (window as any).__rigs.filter((x: any) => x.sm === sm).map((r: any) => ({ src: String(r.src).replace(/.*\//, ''), fired: r.fired, cleaned: r.cleaned })), sm);
  const seen = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_lb_seen_rank_v1') || 'null'));

  test('the leader\'s card and the 2nd and 3rd rings loop while the board is open, and stop when it closes', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page);
    await expect.poll(() => rigs(page, 'Ring').then((r) => r.map((x) => x.src).sort()), { timeout: 5000 }).toEqual(['lb_ring_bronze.riv', 'lb_ring_silver.riv']);
    expect((await rigs(page, 'Lead')).map((x) => x.src)).toEqual(['lb_leader.riv']);
    // the leader's rig draws under the card's content: its first child
    await expect.poll(() => page.evaluate(() => { const c = document.querySelector('#lb-rank-list .lb-rank-leader')!; return c.firstElementChild && c.firstElementChild.matches('canvas.rr-rive'); })).toBe(true);
    expect(await rigs(page, 'Climb')).toEqual([]);   // a first look this week: no climb, the rank is kept
    expect((await seen(page)).rank).toBe(3);
    await page.waitForTimeout(4500);   // loops: never settle
    expect((await rigs(page, 'Lead')).every((r) => !r.cleaned)).toBe(true);
    await page.locator('#lb-rank-close').click();
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Lead' || x.sm === 'Ring').every((r: any) => r.cleaned)), { timeout: 4000 }).toBe(true);
  });

  // W1611 — owner 2026-12-26, build 817: "The ring aura effects on the first three leaders are offcenter" and "You can scroll right and left"
  for (const w of [320, 393, 440]) test('the top three\'s effects sit on their crests, and the board never slides sideways @' + w, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 852 });
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page, { leadAura: 'storm' });
    const rings = '#lb-rank-list .lb-rank-leader > canvas.rr-rive:last-child, #lb-rank-list .lb-rank-row > canvas.rr-rive';
    await expect.poll(() => page.locator(rings).count(), { timeout: 6000 }).toBe(3);
    const got = await page.evaluate((rings) => {
      const mid = (e: Element) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const off = [...document.querySelectorAll(rings)].map((c) => { const a = mid(c), b = mid(c.parentElement!.querySelector('.lb-crest-frame')!); return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); });
      const body = document.querySelector('#lb-rank-sheet .lb-rank-body')! as HTMLElement;
      body.scrollLeft = 200;
      return { off: off.map((n) => Math.round(n * 10) / 10), wide: body.scrollWidth - body.clientWidth, slid: body.scrollLeft };
    }, rings);
    expect(got.off.every((n) => n <= 1), JSON.stringify(got)).toBe(true);
    expect([got.wide, got.slid], JSON.stringify(got)).toEqual([0, 0]);
  });

  test('the top three wear their own aura: from the board row, from their card, and yours as you wear it', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page, { leadAura: 'storm', cardAuras: { arnould: 'void' }, myAura: 'embers' });
    const liveSrc = (sm: string) => rigs(page, sm).then((r) => r.filter((x) => !x.cleaned).map((x) => x.src).sort());
    await expect.poll(() => liveSrc('Ring'), { timeout: 6000 }).toEqual(['lb_aura_embers.riv', 'lb_aura_storm.riv', 'lb_aura_void.riv']);
    expect(await liveSrc('Lead')).toEqual(['lb_leader_bare.riv']);   // the leader keeps the card's light, without the gold comets
    // the board row said the leader's; only arnould's card was asked, and once
    expect(await page.evaluate(() => (window as any).__profileFetches)).toEqual(['arnould']);
    await page.locator('#lb-rank-close').click();
    await openBoard(page, { leadAura: 'storm', cardAuras: { arnould: 'void' }, myAura: 'embers' });
    await expect.poll(() => liveSrc('Ring'), { timeout: 6000 }).toEqual(['lb_aura_embers.riv', 'lb_aura_storm.riv', 'lb_aura_void.riv']);
    expect(await page.evaluate(() => (window as any).__profileFetches)).toEqual([]);   // kept: not asked again
    await page.locator('#lb-rank-close').click();
    await expect.poll(() => page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Lead' || x.sm === 'Ring').every((r: any) => r.cleaned)), { timeout: 4000 }).toBe(true);
  });

  test("the board holds still under a hunter's card until it closes", async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page, { leadAura: 'storm', cardAuras: { arnould: 'void' } });
    await expect.poll(() => rigs(page, 'Ring').then((r) => r.filter((x) => !x.cleaned).length), { timeout: 6000 }).toBe(3);
    const board = () => page.evaluate(() => (window as any).__rigs.filter((x: any) => (x.sm === 'Lead' || x.sm === 'Ring') && !x.cleaned).map((x: any) => x.paused));
    expect(await board()).toEqual([false, false, false, false]);
    await page.evaluate(() => (document.querySelector('#lb-rank-list [data-profile-alias="arnould"]') as HTMLElement).click());
    await page.locator('#pc-body .pcc-plate').waitFor();
    await expect.poll(board).toEqual([true, true, true, true]);
    await page.evaluate(() => document.getElementById('pc-overlay')!.click());
    await expect.poll(board).toEqual([false, false, false, false]);
    expect(await page.evaluate(() => (window as any).__rigs.every((x: any) => x.offscreen === true))).toBe(true);
  });

  test('you went up since your last look: your row climbs past the rows you passed, once', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page, { lastRank: 5 });
    await expect.poll(() => rigs(page, 'Climb').then((r) => r.map((x) => x.fired.join())), { timeout: 5000 }).toEqual(['play']);
    const st = () => page.evaluate(() => {
      const me = document.querySelector('#lb-rank-list .lb-rank-row--me')!;
      return { me: me.classList.contains('lb-climbing'), num: me.querySelector('.lb-rank-pos')!.textContent,
        passed: [...document.querySelectorAll('#lb-rank-list .lb-rank-row.lb-climbing:not(.lb-rank-row--me)')].map((r) => r.getAttribute('data-profile-alias')) };
    });
    await expect.poll(st, { timeout: 3000 }).toEqual({ me: true, num: '3', passed: ['rival', 'krag'] });   // the number turns on the impact
    expect((await seen(page)).rank).toBe(3);
    await page.locator('#lb-rank-close').click();
    await openBoard(page);
    await page.waitForTimeout(1200);
    expect(await rigs(page, 'Climb')).toHaveLength(1);   // not again
  });

  test('your 100K seal stamps on the first time you see it this week, then rests', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page, { club: true });
    await expect.poll(() => rigs(page, 'Stamp').then((r) => r.map((x) => x.fired.join())), { timeout: 5000 }).toEqual(['play']);
    await expect.poll(() => page.evaluate(() => { const s = document.querySelector('#lb-rank-list .lb-rank-row--me .lb-rank-club100k') as HTMLElement; return [s.style.opacity, s.classList.contains('lb-stamping')]; })).toEqual(['', true]);
    await page.locator('#lb-rank-close').click();
    await openBoard(page, { club: true });
    await page.waitForTimeout(1200);
    expect(await rigs(page, 'Stamp')).toHaveLength(1);
    expect(await page.evaluate(() => (document.querySelector('#lb-rank-list .lb-rank-row--me .lb-rank-club100k') as HTMLElement).style.opacity)).toBe('');
  });

  test('reduced motion: no rig, no climb, the number is the rank', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seed(page); await standIn(page); await boot(page);
    await openBoard(page, { lastRank: 5, club: true });
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as any).__rigs.length)).toBe(0);
    expect(await page.evaluate(() => { const me = document.querySelector('#lb-rank-list .lb-rank-row--me')!; return [me.classList.contains('lb-climbing'), me.querySelector('.lb-rank-pos')!.textContent]; })).toEqual([false, '3']);
  });
});

test.describe('The mythics in 3D (W1471)', () => {
  const MYTH = { hb_dev_pdx_open: '1' };
  const floor100 = { ...MYTH, hb_arena_v2_migrated: '1', hb_arena_v2: JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, wins: 100, losses: 0, streak: 0, bestStreak: 0, dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }) };
  const items = async (page: Page) => {
    await page.addStyleTag({ content: '#fa-coachmark-overlay{display:none!important;pointer-events:none!important}' });   // the Items tab's first-visit coach mark
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await expect(page.locator('#pokedex-sections .pokedex-section--mythic')).toBeVisible({ timeout: 10_000 });
  };
  // floor 100 drops the Signet: its reveal comes up first. Tap through it the way a player does.
  const clearReveal = async (page: Page) => {
    await expect.poll(() => page.evaluate(() => !document.getElementById('reveal-overlay')!.classList.contains('hidden')), { timeout: 10_000 }).toBe(true);
    for (let i = 0; i < 30; i++) {
      if (await page.evaluate(() => document.getElementById('reveal-overlay')!.classList.contains('hidden'))) return;
      await page.evaluate(() => (document.getElementById('reveal-overlay') as HTMLElement).click());
      await page.waitForTimeout(500);
    }
    throw new Error('the reveal did not close');
  };
  const rigsOf = (page: Page, re: string) => page.evaluate((re) => (window as any).__rigs.filter((x: any) => new RegExp(re).test(x.src)).map((x: any) => ({ src: x.src, fired: x.fired, cleaned: x.cleaned })), re);

  test('the manifest lists the six auras and the seal, and both moments are on', async ({ page }) => {
    await seed(page, MYTH); await standIn(page); await boot(page);
    const ids = await page.evaluate(() => fetch('assets/rive/manifest.json').then((r) => r.json()).then((m) => m.rewards));
    for (const id of ['mythic_aura_nightfall_blade', 'mythic_aura_sunbreaker_mantle', 'mythic_aura_vigil_bow', 'mythic_aura_signet_of_the_second_awakened', 'mythic_aura_gatewarden_helm', 'mythic_aura_boots_of_the_sixty_day_march', 'mythic_seal']) expect(ids).toContain(id);
    expect(await page.evaluate(() => [(window as any).RewardRive.momentOn('mythicAura'), (window as any).RewardRive.momentOn('mythicSeal')])).toEqual([true, true]);
  });

  test("a locked mythic's preview turns its own aura under the relic; a tap flares it; closing stops it", async ({ page }) => {
    await seed(page, MYTH); await standIn(page); await boot(page);
    await items(page);
    await page.locator('#pokedex-sections .pokedex-card[data-card-id="vigil_bow"]').evaluate((n) => (n as HTMLElement).click());
    await expect(page.locator('#mystery-card-modal')).toBeVisible();
    await expect.poll(() => rigsOf(page, 'mythic_aura_'), { timeout: 4000 }).toHaveLength(1);
    expect((await rigsOf(page, 'mythic_aura_'))[0].src).toMatch(/mythic_aura_vigil_bow\.riv$/);
    await expect.poll(() => page.evaluate(() => { const v = document.getElementById('mystery-card-3d')!; return v.firstElementChild && v.firstElementChild.tagName; }), { timeout: 4000 }).toBe('CANVAS');   // drawn under the picture
    await page.locator('#mystery-card-3d').click();
    await expect.poll(async () => (await rigsOf(page, 'mythic_aura_'))[0].fired).toEqual(['flare']);
    await page.locator('#mystery-card-cancel').click();
    await expect.poll(async () => (await rigsOf(page, 'mythic_aura_'))[0].cleaned).toBe(true);
    expect((await live(page)).filter((h: any) => /mythic_aura_/.test(h.file))).toHaveLength(0);
    // a relic with no 3D: no aura
    await page.locator('#pokedex-sections .pokedex-section--ultra_rare .archive-mystery-card').first().evaluate((n) => (n as HTMLElement).click());
    await expect(page.locator('#mystery-card-modal')).toBeVisible();
    await page.waitForTimeout(600);
    expect(await rigsOf(page, 'mythic_aura_')).toHaveLength(1);
  });

  test('a mythic owned since your last look breaks its seal once, when its tile is on the screen', async ({ page }) => {
    await seed(page, floor100); await standIn(page); await boot(page);
    await expect.poll(() => page.evaluate(() => (window as any).Drops.state.cards.signet_of_the_second_awakened.count), { timeout: 15_000 }).toBe(1);
    await items(page);
    await page.waitForTimeout(600);
    expect(await rigsOf(page, 'mythic_seal')).toHaveLength(0);   // its reveal first: the seal waits under it
    await clearReveal(page);
    const ring = page.locator('#pokedex-sections .pokedex-card[data-card-id="signet_of_the_second_awakened"]');
    const inView = await ring.evaluate((n) => { const r = n.querySelector('.pokedex-card-art')!.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    if (!inView) {
      await page.waitForTimeout(500);
      expect(await rigsOf(page, 'mythic_seal')).toHaveLength(0);   // below the fold: it waits
      await ring.scrollIntoViewIfNeeded();
    }
    await expect.poll(() => rigsOf(page, 'mythic_seal'), { timeout: 4000 }).toHaveLength(1);
    expect((await rigsOf(page, 'mythic_seal'))[0].fired).toEqual(['play']);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_mythic_seal_v1') || '[]'))).toEqual(['signet_of_the_second_awakened']);
    await expect.poll(async () => (await rigsOf(page, 'mythic_seal'))[0].cleaned, { timeout: 4000 }).toBe(true);
    // never again: the Archive renders anew, the seal stays broken
    await page.evaluate(() => (window as any).__mythicSeal.check());
    await page.evaluate(() => document.getElementById('tab-profile')!.click());
    await items(page);
    await page.waitForTimeout(800);
    expect(await rigsOf(page, 'mythic_seal')).toHaveLength(1);
  });

  test('a seal under a cinematic or a sheet waits until it lifts', async ({ page }) => {
    await seed(page, floor100); await standIn(page); await boot(page);
    await expect.poll(() => page.evaluate(() => (window as any).Drops.state.cards.signet_of_the_second_awakened.count), { timeout: 15_000 }).toBe(1);
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'e2e-cover'; d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000'; document.body.appendChild(d); });
    await items(page);
    await clearReveal(page);
    await page.locator('#pokedex-sections .pokedex-card[data-card-id="signet_of_the_second_awakened"]').evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1600);
    expect(await rigsOf(page, 'mythic_seal')).toHaveLength(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_mythic_seal_v1') || '[]'))).toEqual([]);
    await page.evaluate(() => document.getElementById('e2e-cover')!.remove());
    await expect.poll(() => rigsOf(page, 'mythic_seal'), { timeout: 4000 }).toHaveLength(1);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_mythic_seal_v1') || '[]'))).toEqual(['signet_of_the_second_awakened']);
  });

  test('reduced motion: no aura, no seal; the owned mythic is marked seen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seed(page, floor100); await standIn(page); await boot(page);
    await expect.poll(() => page.evaluate(() => (window as any).Drops.state.cards.signet_of_the_second_awakened.count), { timeout: 15_000 }).toBe(1);
    await items(page);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hb_mythic_seal_v1') || '[]'))).toEqual(['signet_of_the_second_awakened']);
    await page.locator('#pokedex-sections .pokedex-card[data-card-id="nightfall_blade"]').evaluate((n) => (n as HTMLElement).click());
    await expect(page.locator('#mystery-card-modal')).toBeVisible();
    await page.waitForTimeout(600);
    expect(await rigsOf(page, 'mythic_')).toHaveLength(0);
  });
});
