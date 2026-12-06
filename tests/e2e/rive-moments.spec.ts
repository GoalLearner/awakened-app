/**
 * Awakened — Rive batch 2: the six small moments (lib/rewardRive.js) on a phone-size touch screen (390x844).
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
 *   - reduced motion never starts one.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const FILES = /assets\/rive\/(relic_reveal|rank_up|strike|logo|showcase|shadow|flame|hunter_idle)\.riv/;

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
          else if (n === 'play' || n === 'tierUp' || n === 'open') { if (n === 'open') emit('burst', 150); if (self.sm === 'Rank') emit('impact', 150); emit('settled', 500); }
          if (n === 'skip') emit('settled', 60);
        } });
        self.ins = (INS[o.stateMachines] || []).map(mk);
        self.stateMachineInputs = () => self.ins; self.on = (_t: string, fn: any) => { on = fn; };
        self.pause = () => { self.paused = true; }; self.cleanup = () => { self.cleaned = true; };
        self.resizeDrawingSurfaceToCanvas = () => {};
        w.__rigs.push(self);
        if (fail) { setTimeout(() => o.onLoadError && o.onLoadError(), 0); return; }
        ['relic', 'letterOld', 'letterNew', 'hunter'].forEach((nm) => { try { o.assetLoader && o.assetLoader({ isImage: true, name: nm, setRenderImage() { self.images.push(nm); } }); } catch (_) {} });
        const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 3, o.canvas.height / 3, o.canvas.width / 3, o.canvas.height / 3);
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

  test.describe('the launch logo', () => {
    test.describe.configure({ retries: 2 });
    test('the launch logo forges in on a launch after one that found it able to play, then hands the picture back', async ({ page }) => {
      // The rig must have started by 0.9 s after launch or the plain logo shows (by design); a machine busy with other
      // workers can miss that window, so this one may retry.
      await seed(page, { hb_rr_logo: '1' }); await standIn(page);
      await page.goto('/');
      await expect.poll(() => rig(page, 'Forge').then((r) => r && r.fired), { timeout: 4000 }).toEqual(['play']);
      await expect.poll(() => page.evaluate(() => document.documentElement.className), { timeout: 3000 }).toContain('rr-logo-show');
      expect(await page.evaluate(() => document.documentElement.classList.contains('rr-logo-wait'))).toBe(false);
      expect(await page.evaluate(() => localStorage.getItem('hb_rr_logo'))).toBe('1');
    });
  });

  test('a first launch only checks the logo for the next one', async ({ page }) => {
    await seed(page); await standIn(page);
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('hb_rr_logo')), { timeout: 4000 }).toBe('1');
    expect(await page.evaluate(() => (window as any).__rigs.filter((x: any) => x.sm === 'Forge').length)).toBe(0);
  });

  test('the Status tab\'s hunter breathes once, hands the picture back, and waits 20 s before the next', async ({ page }) => {
    await seed(page); await standIn(page); await boot(page);
    await page.locator('[data-tab="profile"]').first().click();
    // it waits until the picture is on the screen
    await page.evaluate(() => window.scrollTo(0, 0));
    const below = await page.locator('#sc-avatar-img').evaluate((e) => e.getBoundingClientRect().top > innerHeight * 0.4);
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
