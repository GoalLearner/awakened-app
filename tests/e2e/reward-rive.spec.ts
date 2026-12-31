/**
 * Awakened — the reward rigs (lib/rewardRive.js) on a phone-size touch screen (390x844).
 *
 * Presentation only. Pinned here:
 *   - every shipped .riv (battle and reward) is a paid-plan export with no Rive splash, the manifest lists both reward
 *     rigs and both are on; a file that does carry the splash is refused: no runtime, no canvas, the relic reveal, the
 *     rank-up and the division screens keep their own animations, and the console names the file;
 *   - with a stand-in runtime: a relic reveal plays the rig over the reveal screen with the
 *     relic's tier, the rig rests, hands the screen its card and is torn down (nothing left drawing); a tap fast-forwards
 *     it; the rank-up plays from the old letter to the new one and hands the badge back; the division-up plays the short
 *     version without the marks; a rig whose file fails to load hands each screen back its own animation;
 *   - the owner's Settings preview plays the three relic reveals, a rank-up, the division screens, LEVEL UP at its three
 *     tiers, a win payout, ARISE and the stage moments (STRIKE, flame, Wardrobe, logo, hunter, wisps, XP bar), and saves
 *     nothing;
 *   - the kill switches (BATTLE_FEEL.rive.drops.enabled, BATTLE_FEEL.rive.rankUp.enabled) put each screen back as it
 *     was; reduced motion never starts a rig; mythic keeps its Eclipse Coronation unless it is added to drops.tiers.
 */
import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__rr')) return; sessionStorage.setItem('__rr', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Drops && !!(window as any).RewardRive && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.needsGL = false; });   // headless Chromium drops WebGL
}

// A stand-in for the Rive runtime, as a rig published without the splash would behave: it draws, has the contract's
// inputs, and on its trigger fires the rig's events (burst / impact, then settled). Every rig made is kept in __rigs.
async function standIn(page: Page, opts: { fail?: boolean } = {}) {
  await page.addInitScript((fail) => {
    const w = window as any;
    w.__rigs = [];
    const INS: Record<string, string[]> = {
      Reveal: ['rarity', 'open', 'skip'], Rank: ['fromRank', 'toRank', 'division', 'marks', 'play'],
      // batches 2 and 3 (the Settings preview plays them too): tests/e2e/rive-moments.spec.ts
      Strike: ['strike', 'tier'], Flame: ['tier', 'risk', 'play', 'tierUp'], Arise: ['rise'], Show: ['play', 'tier'], Forge: ['play'], Idle: ['play'],
      Level: ['play', 'tier'], Wisp: ['march', 'rest', 'stir'], Payout: ['play', 'kind'], Bar: ['pos', 'gain', 'cross'],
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
          if (n === 'open' || n === 'play' || n === 'tierUp') { emit(n === 'open' ? 'burst' : self.sm === 'Payout' ? 'arrive' : 'impact', 150); emit('settled', 600); }
          else if (n === 'strike') { emit('hit', 100); emit('settled', 400); }
          else if (n === 'rise') { emit('impact', 500); emit('settled', 900); }
          else if (n === 'march' || n === 'rest' || n === 'stir' || n === 'gain' || n === 'cross') emit('settled', 500);
          if (n === 'skip') emit('settled', 60);
        } });
        self.ins = (INS[o.stateMachines] || []).map(mk);
        self.stateMachineInputs = () => self.ins; self.on = (_t: string, fn: any) => { on = fn; };
        self.pause = () => { self.paused = true; }; self.cleanup = () => { self.cleaned = true; };
        self.resizeDrawingSurfaceToCanvas = () => {};
        w.__rigs.push(self);
        if (fail) { setTimeout(() => o.onLoadError && o.onLoadError(), 0); return; }
        ['relic', 'letterOld', 'letterNew', 'hunter'].forEach((nm) => { try { if (o.assetLoader({ isImage: true, name: nm, setRenderImage() { self.images.push(nm); } })) { /* supplied */ } } catch (_) {} });
        const g = o.canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(o.canvas.width / 3, o.canvas.height / 3, o.canvas.width / 3, o.canvas.height / 3);
        setTimeout(() => o.onLoad && o.onLoad(), 0);
      },
    };
  }, !!opts.fail);
  // the rigs as they would be published without the splash: a .riv with no Watermark artboard
  await page.route(/assets\/rive\/(relic_reveal|rank_up)\.riv/, (r) => r.fulfill({ contentType: 'application/octet-stream', body: Buffer.from('RIVE stand-in, no splash') }));
}

const dropRare = (page: Page, rarity = 'rare') => page.evaluate((rar) => {
  const w = window as any;
  const card = Object.values(w.Drops.CARDS).find((c: any) => c.rarity === rar && c.source_boss) as any;
  w.Drops.forceDrop(card.source_boss, rar);
  w.__processRevealQueue();
}, rarity);
const rig = (page: Page, sm: string) => page.evaluate((sm) => { const r = (window as any).__rigs.filter((x: any) => x.sm === sm).pop(); return r && { fired: r.fired, ins: Object.fromEntries(r.ins.map((i: any) => [i.name, i.value])), paused: r.paused, cleaned: r.cleaned, images: r.images }; }, sm);

test.describe('reward rigs', () => {
  test('every shipped .riv is a paid-plan export (no Rive splash), and both reward rigs are on', async ({ page }) => {
    // the files on disk: none may carry the Free-plan splash's artboards (Watermark, NuRiveWordmark, NuRiveBrandmark)
    const dir = path.join(__dirname, '..', '..', 'assets', 'rive');
    const rivs = fs.readdirSync(dir).filter((f) => f.endsWith('.riv'));
    expect(rivs.sort()).toEqual(['aura_embers.riv', 'aura_motes.riv', 'aura_stardust.riv', 'aura_storm.riv', 'aura_void.riv', 'avatar-base.riv', 'bigwin.riv', 'boss_10.riv', 'boss_101a.riv', 'boss_101b.riv', 'boss_102_fang.riv', 'boss_102_fire.riv', 'boss_102_smoke.riv', 'boss_103.riv', 'boss_103_2.riv', 'boss_103_3.riv', 'boss_103_4.riv', 'boss_104.riv', 'boss_104_2.riv', 'boss_104_3.riv', 'boss_104_4.riv', 'boss_104_hitter.riv', 'boss_104_shield.riv', 'boss_105.riv', 'boss_105_burning.riv', 'boss_105_construct.riv', 'boss_105_foundry.riv', 'boss_105_frame.riv', 'boss_105_oracle.riv', 'boss_105_reliquary.riv', 'boss_105_siege.riv', 'boss_105_vault.riv', 'boss_20.riv', 'boss_30.riv', 'boss_40.riv', 'boss_50.riv', 'boss_60.riv', 'boss_70.riv', 'boss_80.riv', 'boss_90.riv', 'first_awakened.riv', 'first_awakened_unbound.riv', 'flame.riv', 'foe_aggressor.riv', 'foe_sentinel.riv', 'foe_trickster.riv', 'gatewarden.riv', 'hunter_idle.riv', 'lb_aura_embers.riv', 'lb_aura_motes.riv', 'lb_aura_stardust.riv', 'lb_aura_storm.riv', 'lb_aura_void.riv', 'lb_climb.riv', 'lb_leader.riv', 'lb_leader_bare.riv', 'lb_ring_bronze.riv', 'lb_ring_silver.riv', 'lb_stamp.riv', 'levelup.riv', 'logo.riv', 'mythic_aura_boots_of_the_sixty_day_march.riv', 'mythic_aura_gatewarden_helm.riv', 'mythic_aura_nightfall_blade.riv', 'mythic_aura_signet_of_the_second_awakened.riv', 'mythic_aura_sunbreaker_mantle.riv', 'mythic_aura_vigil_bow.riv', 'mythic_seal.riv', 'ob_gate.riv', 'ob_mark.riv', 'ob_relic.riv', 'ob_wolf.riv', 'payout.riv', 'rank_up.riv', 'relic_reveal.riv', 'shadow.riv', 'shadow_wisp.riv', 'showcase.riv', 'strike.riv', 'xpbar.riv']);
    for (const f of rivs) {
      const b = fs.readFileSync(path.join(dir, f));
      expect(b.subarray(0, 4).toString('latin1'), f).toBe('RIVE');
      expect(b.includes('Watermark'), f + ' carries the Rive splash').toBe(false);
      expect(b.includes('NuRive'), f + ' carries the Rive splash').toBe(false);
    }
    await boot(page);
    const ids = await page.evaluate(async () => (await (await fetch('assets/rive/manifest.json', { cache: 'no-store' })).json()).rewards);
    expect(ids).toEqual(['bigwin', 'relic_reveal', 'rank_up', 'strike', 'logo', 'showcase', 'shadow', 'flame', 'hunter_idle', 'shadow_wisp', 'payout', 'levelup', 'xpbar', 'ob_mark', 'ob_wolf', 'ob_relic', 'ob_gate', 'aura_motes', 'aura_embers', 'aura_storm', 'aura_void', 'aura_stardust', 'lb_leader', 'lb_leader_bare', 'lb_ring_silver', 'lb_ring_bronze', 'lb_climb', 'lb_stamp', 'lb_aura_motes', 'lb_aura_embers', 'lb_aura_storm', 'lb_aura_void', 'lb_aura_stardust', 'mythic_aura_nightfall_blade', 'mythic_aura_sunbreaker_mantle', 'mythic_aura_vigil_bow', 'mythic_aura_signet_of_the_second_awakened', 'mythic_aura_gatewarden_helm', 'mythic_aura_boots_of_the_sixty_day_march', 'mythic_seal']);   // batches 2-3 + onboarding + card auras + the Steps board + the mythics: tests/e2e/rive-moments.spec.ts
    // the guard reads them as clean, and the screens will use the rigs
    await page.evaluate(() => (window as any).RewardRive.warm());
    expect(await page.evaluate(() => (window as any).RewardRive._splash())).toMatchObject({ relic_reveal: false, rank_up: false });
    expect(await page.evaluate(() => [(window as any).RewardRive.dropsOn('rare'), (window as any).RewardRive.rankOn()])).toEqual([true, true]);
    expect(await page.evaluate(() => Promise.all(['boss_103', 'avatar-base'].map((id) => (window as any).FighterRive._splash(id))))).toEqual([false, false]);
  });

  test('a file with the Free-plan splash is refused: nothing loads, every screen keeps its own animation, the console says why', async ({ page }) => {
    const reqs: string[] = [], errs: string[] = [];
    page.on('request', (r) => reqs.push(r.url()));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route(/assets\/rive\/(relic_reveal|rank_up)\.riv/, (r) => r.fulfill({ contentType: 'application/octet-stream', body: Buffer.from('RIVE....Watermark....NuRiveWordmark01') }));
    await boot(page);
    await page.evaluate(() => (window as any).RewardRive.warm());
    expect(await page.evaluate(() => (window as any).RewardRive._splash())).toMatchObject({ relic_reveal: true, rank_up: true });
    expect(await page.evaluate(() => [(window as any).RewardRive.dropsOn('rare'), (window as any).RewardRive.rankOn()])).toEqual([false, false]);
    await dropRare(page);
    await expect(page.locator('#reveal-overlay')).toHaveClass(/reveal-overlay--sigil/);
    await expect(page.locator('#reveal-overlay')).not.toHaveClass(/reveal-overlay--rive/);
    await page.evaluate(() => (window as any).__showRankUp('C', 'D'));
    await page.waitForTimeout(1500);
    expect(await page.locator('canvas.rr-rive').count()).toBe(0);
    expect(await page.evaluate(() => document.getElementById('rankup-badge')!.className)).not.toContain('rr-letter-off');
    expect(reqs.filter((u) => /lib\/rive\/rive\.(js|wasm)/.test(u))).toEqual([]);
    expect(errs.filter((e) => /relic_reveal\.riv carries the Rive Free-plan splash/.test(e)).length).toBe(1);
    expect(errs.filter((e) => /rank_up\.riv carries the Rive Free-plan splash/.test(e)).length).toBe(1);
  });

  test('a relic reveal plays the rig with the relic\'s tier, rests, hands over the card and is torn down', async ({ page }) => {
    await standIn(page);
    await boot(page);
    await dropRare(page, 'ultra_rare');
    await expect(page.locator('#reveal-overlay')).toHaveClass(/reveal-overlay--rive/);
    await expect(page.locator('#reveal-overlay canvas.rr-rive')).toHaveCount(1);
    expect(await page.locator('#reveal-overlay').getAttribute('class')).not.toContain('reveal-overlay--sigil');
    const r = await rig(page, 'Reveal');
    expect(r!.ins.rarity).toBe(2);
    expect(r!.fired).toContain('open');
    expect(r!.images).toContain('relic');
    // the card stays hidden while the rig plays, then the rig rests and hands it over
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#reveal-overlay .reveal-card') as Element).opacity)).toBe('0');
    await expect(page.locator('#reveal-overlay')).toHaveClass(/is-card-revealed/, { timeout: 3000 });
    await expect(page.locator('canvas.rr-rive')).toHaveCount(0, { timeout: 2000 });
    const after = await rig(page, 'Reveal');
    expect(after!.paused && after!.cleaned).toBe(true);
    expect(await page.evaluate(() => (window as any).RewardRive._live())).toEqual([]);
  });

  test('a tap during the reveal fast-forwards the rig', async ({ page }) => {
    await standIn(page);
    await boot(page);
    await dropRare(page);
    await expect(page.locator('#reveal-overlay canvas.rr-rive')).toHaveCount(1);
    await page.evaluate(() => (document.getElementById('reveal-overlay') as HTMLElement).click());
    expect((await rig(page, 'Reveal'))!.fired).toContain('skip');
    await expect(page.locator('#reveal-overlay')).toHaveClass(/is-card-revealed/, { timeout: 1500 });
  });

  test('the rank-up plays from the old letter to the new one and hands the badge back', async ({ page }) => {
    await standIn(page);
    await boot(page);
    await page.evaluate(() => {
      const b = document.getElementById('rankup-badge')!, w = window as any;
      new MutationObserver(() => { if (b.classList.contains('rr-letter-off')) w.__letterOff = true; }).observe(b, { attributes: true, attributeFilter: ['class'] });
      w.__showRankUp('C', 'D');
    });
    await expect(page.locator('.rankup-screen canvas.rr-rive')).toHaveCount(1, { timeout: 4000 });
    const r = await rig(page, 'Rank');
    expect(r!.ins).toMatchObject({ fromRank: 1, toRank: 2, division: 0 });
    expect(r!.fired).toContain('play');
    expect(r!.images.sort()).toEqual(['letterNew', 'letterOld']);
    expect(await page.evaluate(() => (window as any).__letterOff)).toBe(true);
    await expect(page.locator('canvas.rr-rive')).toHaveCount(0, { timeout: 3000 });
    expect(await page.evaluate(() => { const b = document.getElementById('rankup-badge')!; return { t: b.textContent, off: b.classList.contains('rr-letter-off') }; })).toEqual({ t: 'C', off: false });
  });

  test('the division-up plays the short version without the marks', async ({ page }) => {
    await standIn(page);
    await boot(page);
    await page.evaluate(() => (window as any).__previewRankCelebrations());
    await expect(page.locator('.divup canvas.rr-rive')).toHaveCount(1, { timeout: 4000 });
    const r = await rig(page, 'Rank');
    expect(r!.ins.division).toBe(1);
    expect(r!.ins.marks).toBe(false);
    expect(r!.ins.fromRank).toBe(r!.ins.toRank);
    await expect(page.locator('canvas.rr-rive')).toHaveCount(0, { timeout: 3000 });
    expect(await page.evaluate(() => (document.querySelector('.divup .L') as HTMLElement).style.opacity)).not.toBe('0');
  });

  test("the owner's Settings preview plays every reward animation in turn and saves nothing", async ({ page }) => {
    test.setTimeout(120000);
    await standIn(page);
    await boot(page);
    const snap = () => page.evaluate(() => { const o: Record<string, string> = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; o[k] = localStorage.getItem(k)!; } return o; });
    await page.waitForTimeout(4000);   // the app's own start-up writes (migrations, the funnel queue) settle first
    const before = await snap();
    await page.evaluate(() => (window as any).__previewRewardAnimations());
    // three relic reveals: common, rare, ultra-rare, each on the rig, no EQUIP / KEEP; a tap after it rests moves on
    for (const [tier, cls] of [[0, 'common'], [1, 'rare'], [2, 'ultra_rare']] as const) {
      await page.waitForFunction((n) => (window as any).__rigs.filter((r: any) => r.sm === 'Reveal').length === n, tier + 1, { timeout: 5000 });
      await expect(page.locator('#reveal-overlay')).toHaveClass(new RegExp('reveal-overlay--' + cls + ' .*is-card-revealed'), { timeout: 5000 });
      expect((await rig(page, 'Reveal'))!.ins.rarity).toBe(tier);
      expect(await page.locator('#reveal-actions').getAttribute('class')).toContain('hidden');
      await page.waitForTimeout(400);
      await page.locator('#reveal-overlay').click({ position: { x: 195, y: 120 } });
    }
    expect(await page.evaluate(() => (window as any).__rigs.filter((r: any) => r.sm === 'Reveal').length)).toBe(3);
    // then a rank-up on the rig (after its own prelude), with no souls line, then the division screens
    await expect(page.locator('.rankup-screen canvas.rr-rive')).toHaveCount(1, { timeout: 8000 });
    expect(await page.locator('#rankup-souls-line').getAttribute('class')).toContain('hidden');
    await expect(page.locator('canvas.rr-rive')).toHaveCount(0, { timeout: 4000 });
    await page.locator('#rankup-continue').click();
    // both division screens
    for (let n = 0; n < 2; n++) {
      await expect(page.locator('.divup canvas.rr-rive')).toHaveCount(1, { timeout: 5000 });
      await expect(page.locator('canvas.rr-rive')).toHaveCount(0, { timeout: 4000 });
      await page.waitForTimeout(300);
      await page.locator('#divup-screen').click();
      await expect(page.locator('#divup-screen')).toHaveClass(/hidden/, { timeout: 2000 });
    }
    // LEVEL UP at tiers 0, 1 and 2 (STAT MASTERED), on the rig
    for (const tier of [0, 1, 2]) {
      await page.waitForFunction((n) => (window as any).__rigs.filter((r: any) => r.sm === 'Level').length === n, tier + 1, { timeout: 5000 });
      expect((await rig(page, 'Level'))!.ins.tier).toBe(tier);
      await expect(page.locator('#statup-ov .statup-kick')).toHaveText(tier === 2 ? 'Stat mastered' : 'Level up');
      await expect(page.locator('#statup-ov .statup-bonus')).toHaveCount(tier ? 1 : 0);
      await page.waitForTimeout(600);
      await page.locator('#statup-ov').click();
    }
    // a solo win: the payout plays on the XP and the souls cells
    await expect(page.locator('#boss-result-overlay .hr-rc.hr-xp')).toHaveCount(1, { timeout: 5000 });
    await page.waitForFunction(() => (window as any).__rigs.filter((r: any) => r.sm === 'Payout').length === 2, null, { timeout: 8000 });
    expect(await page.evaluate(() => (window as any).__rigs.filter((r: any) => r.sm === 'Payout').map((r: any) => r.ins.find((i: any) => i.name === 'kind').value))).toEqual([0, 1]);
    await expect(page.locator('#boss-result-overlay .hr-hint.hr-on')).toHaveCount(1, { timeout: 4000 });
    await page.locator('#boss-result-overlay .hr-frame').click({ position: { x: 195, y: 100 } });
    await expect(page.locator('#boss-result-overlay')).toHaveClass(/hidden/, { timeout: 2000 });
    // ARISE: the word lands on the rig's impact; a tap after it seals and moves on
    await expect(page.locator('.arise-overlay')).toHaveCount(1, { timeout: 3000 });
    await expect.poll(() => rig(page, 'Arise').then((r) => r && r.fired), { timeout: 4000 }).toEqual(['rise']);
    await expect(page.locator('.arise-word')).toHaveText('ARISE.', { timeout: 3000 });
    await expect(page.locator('.arise-name')).toContainText('has joined your army', { timeout: 3000 });
    await page.waitForTimeout(1500);
    await page.locator('.arise-overlay').click();
    await expect(page.locator('.arise-overlay')).toHaveCount(0, { timeout: 2000 });
    // the moments on the plain stage, each tapped on after it played
    const count = (sm: string) => page.evaluate((sm) => (window as any).__rigs.filter((r: any) => r.sm === sm).length, sm);
    const all = (sm: string) => page.evaluate((sm) => (window as any).__rigs.filter((r: any) => r.sm === sm).map((r: any) => ({ fired: r.fired, ins: Object.fromEntries(r.ins.map((i: any) => [i.name, i.value])) })), sm);
    const STAGE: [string, string, string, number][] = [['strike', 'STRIKE', 'Strike', 2], ['flame', 'PACT FLAME', 'Flame', 2], ['showcase', 'WARDROBE', 'Show', 2],
      ['logo', 'LAUNCH LOGO', 'Forge', 1], ['hunter', 'STATUS HUNTER', 'Idle', 1], ['wisp', 'SHADOW ARMY', 'Wisp', 3], ['xpbar', 'XP BAR', 'Bar', 2]];
    const logoBefore = await count('Forge');   // a launch may have played the logo already
    for (const [on, label, sm, n] of STAGE) {
      await expect(page.locator('.rrpv')).toHaveAttribute('data-rrpv', on, { timeout: 3000 });
      await expect(page.locator('.rrpv-kick')).toHaveText(label);
      await expect(page.locator('.rrpv-tap')).toHaveText('TAP TO CONTINUE');
      await expect.poll(() => count(sm), { timeout: 6000 }).toBe(n + (sm === 'Forge' ? logoBefore : 0));
      if (sm === 'Strike' || sm === 'Show') expect(await page.evaluate(() => getComputedStyle(document.getElementById('rr-layer')!).zIndex)).toBe('901');
      await page.waitForTimeout(700);
      await page.locator('.rrpv').click();
    }
    await expect(page.locator('.rrpv')).toHaveCount(0);
    expect((await all('Strike')).map((r) => r.ins.tier)).toEqual([0, 1]);
    expect((await all('Flame')).map((r) => [r.fired, r.ins.tier, r.ins.risk])).toEqual([[['tierUp'], 3, false], [['play'], 1, true]]);
    expect((await all('Show')).map((r) => r.ins.tier)).toEqual([1, 0]);
    expect((await all('Wisp')).map((r) => r.fired)).toEqual([['stir'], ['march'], ['rest']]);
    expect((await all('Bar')).map((r) => r.fired)).toEqual([['gain'], ['gain', 'cross']]);
    expect(await page.evaluate(() => document.getElementById('rr-layer')!.style.zIndex)).toBe('60');
    // nothing was granted, queued or recorded
    const after = await snap();
    const shadows = (o: Record<string, string>) => Object.keys((JSON.parse(o.hb_shadows_v1 || '{}').extracted) || {}).sort();
    expect(shadows(after)).toEqual(shadows(before));   // ARISE saved no shadow
    // these change in the same window with no preview at all (first-run defaults, a debug log, the cloud clock)
    const BACKGROUND = ['hb_health_verify_debug_v1', 'hb_shadows_v1', 'hb_cloud_last_local_change_at', 'hb_hall_greet_date', 'hb_pilgrim_arc_v1', 'hb_earn_bg_seen_v1', 'hb_stirs_v1'];   // hb_stirs_v1: the hidden quests log a dawn when the app is open before 7 AM
    const changed = Object.keys({ ...before, ...after }).filter((k) => before[k] !== after[k] && !BACKGROUND.includes(k));
    expect(changed).toEqual([]);
  });

  test('a rig that fails to load hands each screen back its own animation', async ({ page }) => {
    await standIn(page, { fail: true });
    await boot(page);
    await dropRare(page);
    await expect(page.locator('#reveal-overlay')).toHaveClass(/reveal-overlay--sigil/, { timeout: 2000 });
    await expect(page.locator('#reveal-overlay')).not.toHaveClass(/reveal-overlay--rive/);
    expect(await page.locator('canvas.rr-rive').count()).toBe(0);
  });

  test('the kill switches put each screen back as it was', async ({ page }) => {
    await standIn(page);
    await boot(page);
    await page.evaluate(() => { const R = (window as any).BATTLE_FEEL.rive; R.drops.enabled = false; R.rankUp.enabled = false; });
    expect(await page.evaluate(() => [(window as any).RewardRive.dropsOn('rare'), (window as any).RewardRive.rankOn()])).toEqual([false, false]);
    await dropRare(page);
    await expect(page.locator('#reveal-overlay')).toHaveClass(/reveal-overlay--sigil/);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as any).__rigs.length)).toBe(0);
  });

  test('reduced motion never starts a rig; mythic keeps its Eclipse Coronation unless added to drops.tiers', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await standIn(page);
    await boot(page);
    expect(await page.evaluate(() => [(window as any).RewardRive.dropsOn('rare'), (window as any).RewardRive.rankOn()])).toEqual([false, false]);
    await dropRare(page);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).__rigs.length)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await page.evaluate(() => (window as any).RewardRive.dropsOn('mythic'))).toBe(false);
    expect(await page.evaluate(() => { (window as any).BATTLE_FEEL.rive.drops.tiers.push('mythic'); return (window as any).RewardRive.dropsOn('mythic'); })).toBe(true);
  });
});
