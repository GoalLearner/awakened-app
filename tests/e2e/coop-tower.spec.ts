/**
 * Awakened — the Co-op Gates screens (W1434, prototype on branch coop-tower; docs/COOP_TOWER_SPEC.md).
 *
 * Owner 2026-12-03: live friends; "gates instead of floors", every gate a boss, "brutally hard for two hunters", "No rank
 * letters". The server runs every round; the app only shows it. Pinned here without a server (window.__coopTower's
 * scripted mock room and rendered views):
 *   - with COOP_TOWER_ON the home tile reads Gates / OPEN and opens Co-op Gates: Gate 1 as the hero, the only gate (owner
 *     2026-12-03: "there is no other gates besides gate 1"), no list below it, KILLS in the header, no rank letters;
 *   - the mock fight: the intent badge names its target, the partner line shows the ally's locked move, Cover / Hold /
 *     Bag share a row, the bag opens and closes on its pick, the Link meter fills, the Link Strike card is there only at
 *     100, the result screen closes it (and the mock pays nothing);
 *   - a hunter down: the DOWN count, ALONE on the last one standing, the revive in the bag, the lift; you down: no moves;
 *   - EXIT steps back: battle -> Co-op Gates -> home;
 *   - with the flag off the tile stays SEALED and its tap is the notice;
 *   - nothing runs off the side at 320 / 375 / 430 px.
 *
 * CT_SHOTS=1 also saves the owner's phone-size screenshots to docs/coop-shots/ (393x852 @2x).
 */
import { test, expect, Page } from '@playwright/test';
import * as path from 'path';

const SHOTS = process.env.CT_SHOTS ? path.resolve(__dirname, '../../docs/coop-shots') : '';

const FRIENDS = [
  { id: 'f1', user_id: 'u1', alias: 'julius', status: 'accepted', rankTier: 'B' },
  { id: 'f2', user_id: 'u2', alias: 'galilea', status: 'accepted', rankTier: 'A' },
  { id: 'f3', user_id: 'u3', alias: 'rendell', status: 'accepted', rankTier: 'C' },
];

async function boot(page: Page, best = 3) {
  await page.addInitScript(([best, friends]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__ct')) return; sessionStorage.setItem('__ct', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_ct_me_v1', JSON.stringify({ bestFloor: best, floors: [{ floor: (best as number) + 1, recPower: 1450 }] }));
      const d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('hb_souls', JSON.stringify({ balance: 4000, totalEarned: 4000, totalSpent: 0, lastDailyBonusDate: today }));   // today's bonus taken
      localStorage.setItem('hb_stirs_v1', JSON.stringify({ fired: { soul_hoard: 1, the_empty_purse: 1 }, dawns: {}, fragments: [] }));   // the souls hidden quests already paid
      const fr = (friends as any[]).map((f, i) => (i === 0 ? Object.assign({ rankUpdatedAt: new Date().toISOString() }, f) : f));
      localStorage.setItem('hb_friends_cache_v1', JSON.stringify({ ts: Date.now(), friends: fr }));
    } catch (_) { /* noop */ }
  }, [best, FRIENDS] as [number, typeof FRIENDS]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__coopTower && !!document.querySelector('[data-tab="profile"]'));
}
async function toHome(page: Page) {
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    document.getElementById('sc-coop-btn')!.scrollIntoView({ block: 'center' });
  });
}
// the app reads souls once: write them, then reload (boot's seed runs only on the first load)
async function setSouls(page: Page, n: number) {
  await page.evaluate((n) => { const s = JSON.parse(localStorage.getItem('hb_souls') || '{}'); s.balance = n; localStorage.setItem('hb_souls', JSON.stringify(s)); }, n);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__coopTower && !!document.querySelector('[data-tab="profile"]'));
}
const tapTile = (page: Page) => page.evaluate(() => (document.getElementById('sc-coop-btn') as HTMLElement).click());
const ct = (page: Page) => page.evaluate(() => (window as any).__coopTower.state());
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };

// pick a move, lock it, and wait for the next round (or the result)
async function playRound(page: Page, mv: string) {
  const before = (await ct(page)).view.round;
  await page.locator('#ct-moves [data-mv="' + mv + '"]').click();
  await page.locator('#ct-moves .ct-lock').click();
  await page.waitForFunction((r) => {
    const s = (window as any).__coopTower.state();
    return s.arView === 'ct-result' || s.ended || (s.view && s.view.round > r && !s.playing);
  }, before, { timeout: 15_000 });
}

// every visible element of the Arena card, the overlay and the invite card stays inside the viewport, unless a clipping
// parent that is itself on screen hides the overflow (the home header's own overflow at 320 px is not this screen's)
async function offSide(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth, bad: string[] = [];
    const ov = document.getElementById('arena-overlay')!;
    const open = getComputedStyle(ov).display !== 'none';
    const roots = [open ? ov : document.querySelector('.sc-arena-merged'), document.getElementById('ct-inv')].filter((r) => r && getComputedStyle(r).display !== 'none') as HTMLElement[];
    roots.forEach((root) => { const r = root.getBoundingClientRect(); if (r.right > vw + 1 || r.left < -1) bad.push('root ' + (root.id || root.className)); });
    // an inner box that crops on purpose (the stage, a portrait frame, a bar) excuses what it crops; the sheet, the
    // overlay and the scrolling body do not, and nothing may scroll sideways
    const shell = (p: Element) => p.matches('.ar-overlay, .ar-sheet, .ar-body, .notice-card-wrap');
    const cropped = (el: Element) => {
      if (el.closest('.ct-intent')) return false;   // a badge is read, never cropped
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (shell(p)) return false;
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'hidden' || cs.overflowX === 'clip') { const r = p.getBoundingClientRect(); if (r.left >= -1 && r.right <= vw + 1) return true; }
      }
      return false;
    };
    const name = (el: Element) => (el.id || (typeof el.className === 'string' ? el.className : '') || el.tagName).toString().slice(0, 50);
    roots.forEach((root) => [root as Element].concat(Array.from(root.querySelectorAll('*'))).forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') return;
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) bad.push('scrolls sideways: ' + name(el) + ' ' + el.scrollWidth + '>' + el.clientWidth);
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if ((r.right > vw + 1 || r.left < -1) && !cropped(el)) bad.push(name(el) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
    }));
    return bad.slice(0, 8);
  });
}

// coop-core's view (backend/src/coop/coop-core.d.ts CoopView) plus what the room adds per seat: you, moves (my legal
// moves; cd = the rest a move imposes), partner, deadlineMs, phase, code
const ST = { stun: 0, guard: 0, mods: [] as any[] };
// an ally down (2 rounds to lift), you alone, a Revive in your bag; the boss in its second phase
const DOWN = {
  code: 'QA', floor: 1, phase: 'active', round: 9, you: 0, link: 20, linkMax: 100, deadlineMs: 0,
  hunters: [{ id: 'h0', name: 'maximiliana', hp: 150, max: 240, alive: true, cd: {}, status: ST, doom: null, connected: true, bag: ['revive', 'potion', 'potion', 'food'], down: 0, hold: 0, alone: true },
    { id: 'h1', name: 'bartholomew', hp: 0, max: 260, alive: false, cd: {}, status: ST, doom: null, connected: true, bag: ['potion'], down: 2, hold: 0 }],
  foes: [{ id: 'f0', kind: 'main', name: 'The Gatewarden', art: 'assets/arena/boss_g1b.webp', hp: 700, max: 2000, alive: true, status: ST, form: 2, forms: 2 }],
  intent: [{ foe: 0, foeId: 'f0', moveId: 'oathstrike', badge: 'HEAVY', name: 'The Gate Falls', target: 0 }],
  moves: [{ id: 'slash', name: 'Slash', kind: 'attack', cd: 0, targets: ['f0'] }, { id: 'guard', name: 'Guard', kind: 'guard', cd: 2 },
    { id: 'item:revive', name: 'Revive', kind: 'item', cd: 0, item: 'revive', count: 1, partner: true },
    { id: 'item:potion', name: 'Healing Potion', kind: 'item', cd: 0, item: 'potion', count: 2 }, { id: 'item:food', name: 'Food', kind: 'item', cd: 0, item: 'food', count: 1 }],
};
// you are the one down: nothing to pick
const ME_DOWN = Object.assign({}, DOWN, {
  hunters: [Object.assign({}, DOWN.hunters[0], { hp: 0, alive: false, down: 1, alone: undefined }), Object.assign({}, DOWN.hunters[1], { hp: 120, alive: true, down: 0, alone: true })],
  intent: [{ foe: 0, foeId: 'f0', moveId: 'slash', badge: 'STRIKE', name: 'Cut', target: 1 }], moves: [] });
test.describe('W1434 — Co-op Gates', () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test('the home tile reads Gates / OPEN and opens Co-op Gates: Gate 1, the only gate, no list, no rank letters', async ({ page }) => {
    await boot(page, 0);
    await toHome(page);
    const tile = page.locator('#sc-coop-btn');
    await expect(tile).toContainText('Gates');
    await expect(tile.locator('.sc-am-cta')).toHaveText('Enter');
    await expect(tile).not.toHaveClass(/sc-am-tile--locked/);
    await tapTile(page);
    await expect(page.locator('#arena-overlay')).toBeVisible();
    await expect(page.locator('#arena-body .ct-tw .tw-brand')).toHaveText('Co-op Gates');
    // the hero is Gate 1: its twist, its recommended power, the invite
    const hero = page.locator('#ct-hero');
    await expect(hero.locator('.tw-hl')).toHaveText('Gate 1');
    await expect(hero.locator('.tw-read p')).toContainText('Past half');
    await expect(hero.locator('.tw-fname')).toHaveText('The Gatewarden');
    await expect(hero.locator('.ct-word')).toHaveText('Target calls');
    await expect(hero.locator('.tw-read .pct')).toHaveText('REC 1,450');
    await expect(hero.locator('[data-ct="invite"]')).toBeVisible();
    await expect(hero.locator('.tw-art img')).toHaveAttribute('src', /assets\/arena\/boss_g1b\.webp/);
    // one gate: no list of gates, and the header counts kills (not BEST x / 10)
    await expect(page.locator('#arena-body .ct-floor')).toHaveCount(0);
    await expect(page.locator('#arena-body .ct-fhead')).toHaveCount(0);
    await expect(page.locator('#arena-body .tw-lives .tw-lbl')).toHaveText('Kills');
    await expect(page.locator('#arena-body .tw-lives .inf')).toHaveText('0');
    const all = await page.locator('#arena-body .ct-tw').innerText();
    expect(all).not.toMatch(/\b[EDCBAS]-RANK\b|\bRANK [EDCBAS]\b|FLOOR|GATE [2-9]|GATE 10|\/ ?10\b/i);
    // the board and the picker are one tap away
    await page.locator('#arena-body [data-ct="board"]').click();
    await expect(page.locator('#arena-body .ct-board')).toBeVisible();
    await page.locator('#arena-body [data-ct="tower"]').click();
    await page.locator('#arena-body [data-ct="invite"]').click();
    await expect(page.locator('#arena-body .ct-pack')).toBeVisible();   // the bag and the risk come first
    await page.locator('#arena-body [data-ct="enter"]').click();
    await expect(page.locator('#arena-body .ct-fr')).toHaveCount(3);
    await expect(page.locator('#arena-body .ct-fr').first()).toContainText('julius');
    await expect(page.locator('#arena-body .ct-fr .ct-on')).toHaveCount(1);
  });

  test('the mock fight: the call, the partner lock, the Link, the Link Strike at 100, the result', async ({ page }) => {
    await boot(page, 0);
    const souls = await page.evaluate(() => localStorage.getItem('hb_souls'));
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await expect(page.locator('#arena-body .ct-bt')).toBeVisible();
    // the monster's call names its target: you
    const badge = page.locator('#ct-intents .ct-intent');
    await expect(badge).toHaveCount(1);
    await expect(badge).toContainText('HEAVY');
    await expect(badge.locator('.ct-it')).toHaveText('→ You');
    await expect(page.locator('#ct-hp-h0')).toHaveClass(/tgt/);
    await expect(page.locator('#ct-hp-h1')).not.toHaveClass(/tgt/);
    // the ally's choice shows the moment it is locked
    await expect(page.locator('#ct-partner')).toContainText('Locked: Cleave');
    await expect(page.locator('#ct-link')).toHaveAttribute('aria-valuenow', '0');
    await expect(page.locator('#ct-moves [data-mv="link"]')).toHaveCount(0);
    await expect(page.locator('#ct-moves [data-mv="guard"] .tag')).toHaveText('PARRY');
    await expect(page.locator('#ct-moves .ct-lock')).toBeDisabled();
    // the boss has two phases (pips), and Cover / Hold / Bag share one row
    await expect(page.locator('#ct-fplates .ct-pips i')).toHaveCount(2);
    await expect(page.locator('#ct-moves .ct-trio .ar-bmove')).toHaveCount(3);
    await expect(page.locator('#ct-moves .ct-trio [data-mv="hold"]')).toContainText('Hold');
    await expect(page.locator('#ct-moves .ct-trio [data-ct="bag"]')).toContainText('5 supplies');
    // the bag: every supply, a Revive waiting (no one to lift), the pick closes it and the Bag card wears it
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await expect(page.locator('#ct-moves .ct-bagopen')).toBeVisible();
    await expect(page.locator('#ct-moves [data-mv="item:potion"] .nm')).toHaveText('Healing Potion');
    await expect(page.locator('#ct-moves [data-mv="item:potion"] .desc')).toHaveText('×2 · Heal 35%');
    await expect(page.locator('#ct-moves .ct-mitem.ct-off')).toContainText('Revive');
    await expect(page.locator('#ct-moves .ct-mitem.ct-off')).toBeDisabled();
    await page.locator('#ct-moves [data-mv="item:potion"]').click();
    await expect(page.locator('#ct-moves .ct-bagopen')).toHaveCount(0);
    await expect(page.locator('#ct-moves [data-ct="bag"]')).toHaveClass(/sel/);
    await expect(page.locator('#ct-moves [data-ct="bag"]')).toContainText('Potion');
    await expect(page.locator('#ct-moves .ct-lock')).toBeEnabled();
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await page.locator('#ct-moves .ct-mback').click();
    await expect(page.locator('#ct-moves .ct-bagopen')).toHaveCount(0);
    // round 1: a clean read, +20
    await playRound(page, 'guard');
    await expect(page.locator('#ct-link')).toHaveAttribute('aria-valuenow', '20');
    expect(await page.locator('#ct-link .ct-sg i').first().evaluate((el) => (el as HTMLElement).style.width)).toBe('100%');
    await expect(page.locator('#ct-moves [data-mv="link"]')).toHaveCount(0);
    // round 2: the call is on your ally, so Cover is the answer
    await expect(page.locator('#ct-intents .ct-it')).toHaveText('→ julius');
    await expect(page.locator('#ct-moves [data-mv="cover"] .tag')).toHaveText('COVER');
    await playRound(page, 'cover');
    await expect(page.locator('#ct-link')).toHaveAttribute('aria-valuenow', '45');
    await expect(page.locator('#ct-moves [data-mv="link"]')).toHaveCount(0);
    await expect(page.locator('#ct-moves .ct-mcover')).toHaveClass(/cd/);   // Cover rests two rounds
    await playRound(page, 'slash');
    await expect(page.locator('#ct-link')).toHaveAttribute('aria-valuenow', '80');
    await expect(page.locator('#ct-moves [data-mv="link"]')).toHaveCount(0);
    await playRound(page, 'lunge');
    // the Link is full: the Link Strike card is there, and only now
    await expect(page.locator('#ct-link')).toHaveAttribute('aria-valuenow', '100');
    await expect(page.locator('#ct-link')).toHaveClass(/full/);
    await expect(page.locator('#ct-moves [data-mv="link"]')).toBeVisible();
    await expect(page.locator('#ct-partner')).toContainText('Locked: Link Strike');
    await playRound(page, 'link');
    // the result
    const res = page.locator('#ct-res');
    await expect(res).toBeVisible({ timeout: 10_000 });
    await expect(res.locator('.tw-hl')).toHaveText('Gate 1 · Boss slain');
    await expect(res.locator('.tw-fname')).toHaveText('The Gatewarden is broken');
    await expect(res.locator('.ct-cell').nth(0)).toContainText('5');
    await expect(res.locator('.ct-cell').nth(1)).toContainText('+1');
    await expect(res.locator('.ct-cell').nth(2)).toContainText('+1,500');   // W1435: 1,500 souls every kill
    await expect(res.locator('.ct-grid4 .ct-cell')).toHaveCount(3);   // owner 2026-12-06: "Remove xp" — no XP cell, a gate never pays XP
    await expect(res.locator('.ct-grid4')).not.toContainText('XP');
    await expect(res.locator('.ct-kc')).toHaveText('Kill 1');
    await expect(res.locator('.ct-nodrop')).toHaveText('No drop this kill.');
    // the mock never pays
    expect(await page.evaluate(() => localStorage.getItem('hb_ct_granted_v1'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('hb_souls'))).toBe(souls);
    await res.locator('[data-ct="tower"]').click();
    await expect(page.locator('#arena-body .ct-tw #ct-hero')).toBeVisible();
  });

  test('healing items work on your ally: USE ON in the bag, the pick goes to them, the heal lands on them', async ({ page }) => {
    await boot(page, 0);
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true, hp: [240, 90] }));
    await expect(page.locator('#arena-body .ct-bt')).toBeVisible();
    const useOn = page.locator('#ct-moves .ct-useon');
    await expect(useOn).toHaveCount(0);   // the moves: no USE ON
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await expect(useOn.locator('.ct-tgtb')).toHaveText(['You', 'julius']);
    await expect(useOn.locator('.ct-tgtb.on')).toHaveText('You');
    await useOn.locator('[data-id="h1"]').click();
    await expect(useOn.locator('.ct-tgtb.on')).toHaveText('julius');
    await page.waitForTimeout(400);
    await shot(page, '6f-bag-use-on-ally');
    await page.locator('#ct-moves [data-mv="item:potion"]').click();
    const pick = () => page.evaluate(() => (window as any).__coopTower.state().pick);
    expect(await pick()).toEqual({ moveId: 'item:potion', target: 'h1' });
    await expect(page.locator('#ct-moves [data-ct="bag"]')).toContainText('For julius');
    await expect(useOn.locator('.ct-tgtb.on')).toHaveText('julius');   // a heal picked: still switchable
    await useOn.locator('[data-id="me"]').click();
    expect(await pick()).toEqual({ moveId: 'item:potion' });
    await expect(page.locator('#ct-moves [data-ct="bag"]')).toContainText('From the bag');
    await useOn.locator('[data-id="h1"]').click();
    expect(await pick()).toEqual({ moveId: 'item:potion', target: 'h1' });
    await page.waitForTimeout(300);
    await shot(page, '6g-potion-for-ally');
    // a pick that is not a heal: no USE ON
    await page.locator('#ct-moves [data-mv="guard"]').click();
    await expect(useOn).toHaveCount(0);
    expect(await pick()).toEqual({ moveId: 'guard' });
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await page.locator('#ct-moves [data-mv="item:potion"]').click();
    expect(await pick()).toEqual({ moveId: 'item:potion', target: 'h1' });
    await page.locator('#ct-moves .ct-lock').click();
    await page.waitForFunction(() => (window as any).__coopTower.state().view.round === 2 && !(window as any).__coopTower.state().playing);
    await expect(page.locator('#ct-hp-h1 .num')).toHaveText('181 / 260');   // 90 + 35% of 260
    await expect(page.locator('#ct-moves [data-ct="bag"]')).toContainText('4 supplies');
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await expect(useOn.locator('.ct-tgtb.on')).toHaveText('You');        // a new round starts on you
    // the line, both ways, and the partner's lock on you
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'item', who: 'h0', target: 'h1', item: 'food', name: 'Food', amt: 39 }]));
    await expect(page.locator('#ct-line')).toHaveText('You use Food on julius.');
    await expect(page.locator('#ct-hp-h1 .num')).toHaveText('220 / 260');
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'item', who: 'h1', target: 'h0', item: 'potion', name: 'Healing Potion', amt: 10 }]));
    await expect(page.locator('#ct-line')).toHaveText('julius uses Healing Potion on you.');
    await page.evaluate(() => { const T = (window as any).__coopTower, v = T.state().view; T.render(Object.assign({}, v, { partner: { round: v.round, picked: true, locked: true, connected: true, moveId: 'item:potion', name: 'Healing Potion', target: 'h0' } })); });
    await expect(page.locator('#ct-partner')).toContainText('Locked: Healing Potion on you');
  });

  test("the Gatewarden's stance is his tell: sword planted, low thrust, raised sword", async ({ page }) => {
    await boot(page, 0);
    const spr = page.locator('#ct-foes .ct-foe:not(.sp) .ct-spr img');
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await expect(spr).toHaveAttribute('src', 'assets/arena/boss_g1b.webp');   // The Gate Falls is coming
    await playRound(page, 'guard');
    await expect(spr).toHaveAttribute('src', 'assets/arena/boss_g1a.webp');   // Warden's Thrust
    await playRound(page, 'cover');
    await expect(spr).toHaveAttribute('src', 'assets/arena/boss_g1c.webp');   // Gate Slam
    await playRound(page, 'slash');
    await expect(spr).toHaveAttribute('src', 'assets/arena/boss_g1b.webp');
    // his picture outside the fight is the planted knight
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'MOCKINV', from: { alias: 'julius' }, floor: 1 }));
    await expect(page.locator('#ct-inv img')).toHaveAttribute('src', 'assets/arena/boss_g1b.webp');
  });

  test('an ally down: DOWN 2, ALONE, the Revive in the bag, the lift; you down: no moves', async ({ page }) => {
    await boot(page);
    await page.evaluate((v) => (window as any).__coopTower.render(v), DOWN);
    await expect(page.locator('#ct-hp-h1')).toHaveClass(/down/);
    await expect(page.locator('#ct-hp-h1 .chips')).toContainText('DOWN 2');
    await expect(page.locator('#ct-hp-h0 .chips')).toContainText('ALONE');
    await expect(page.locator('#ct-line')).toHaveText('bartholomew is down. Lift them from your bag.');
    await expect(page.locator('#ct-fplates .ct-pips i.on')).toHaveCount(2);   // phase II of II
    await expect(page.locator('#ct-moves [data-mv="hold"], #ct-moves [data-mv="cover"]')).toHaveCount(0);   // nobody to hold or cover for
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await page.locator('#ct-moves [data-mv="item:revive"]').click();
    await expect(page.locator('#ct-moves [data-ct="bag"]')).toContainText('Revive');
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'revive', who: 'h0', target: 'h1', item: 'revive', name: 'Revive', amt: 78, hp: 78 }]));
    await expect(page.locator('#ct-line')).toHaveText('You lift bartholomew.');
    await expect(page.locator('#ct-hp-h1')).not.toHaveClass(/\bko\b/);
    await expect(page.locator('#ct-hp-h1 .num')).toHaveText('78 / 260');
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'taunt', who: 'h0', rounds: 2 }, { t: 'item', who: 'h0', target: 'h0', item: 'potion', name: 'Healing Potion', amt: 84 }, { t: 'out', target: 'h1' }]));
    await expect(page.locator('#ct-line')).toHaveText('bartholomew is out.', { timeout: 8_000 });
    await expect(page.locator('#ct-hp-h0 .num')).toHaveText('234 / 240');
    await page.evaluate((v) => (window as any).__coopTower.render(v), ME_DOWN);
    await expect(page.locator('#ct-moves .ct-downnote b')).toHaveText('DOWN');
    await expect(page.locator('#ct-moves .ct-downnote span')).toHaveText('1 round to be lifted');
    await expect(page.locator('#ct-moves .ar-bmove')).toHaveCount(0);
    await expect(page.locator('#ct-line')).toHaveText('You are down. bartholomew can lift you.');
  });

  // Owner 2026-12-06: "we didn't know who was attacking so there needs to be both of our avatars on the screen moving to
  // show the attacks". Both hunters stand on the stage in their own looks with their names; the one who acts steps in and
  // the cut runs from their side, the one who is hit flinches, a downed one kneels with its count, an out one greys.
  test('both hunters on the stage: their looks and names, the swing, the flinch, down and out', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => localStorage.setItem('hb_avatar_skin', 'avatar-skin-tempest.png'));
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    const me = page.locator('#ct-stand-h0'), ally = page.locator('#ct-stand-h1');
    await expect(me).toBeVisible();
    await expect(ally).toBeVisible();
    await expect(me).toHaveClass(/\bl\b/);
    await expect(ally).toHaveClass(/\br\b/);
    await expect(ally.locator('img')).toHaveAttribute('src', 'avatar-skin-vanguard.png');
    await expect(ally.locator('.ct-hnm')).toHaveText('julius');
    await expect(me.locator('.ct-hnm')).not.toHaveText('');
    await expect(me).toHaveClass(/tgt/);   // the call names you: your figure is marked too
    // a hunter's look comes from the room's seat; a bad value is never used as a path
    expect(await page.evaluate(() => (document.querySelector('#ct-stand-h0 img') as HTMLImageElement).getAttribute('src'))).toMatch(/^avatar[a-z0-9_-]*\.png$/i);
    // inside the stage, under the boss's plate and clear of the moves
    const box = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return { st: r('#ct-stage'), a: r('#ct-stand-h0'), b: r('#ct-stand-h1'), plate: r('#ct-fplates'), moves: r('#ct-moves') };
    });
    for (const h of [box.a, box.b]) {
      expect(h.bottom).toBeLessThanOrEqual(box.st.bottom + 1);
      expect(h.top).toBeGreaterThan(box.plate.bottom);
      expect(h.bottom).toBeLessThan(box.moves.top);
      expect(h.left).toBeGreaterThanOrEqual(-1);
      expect(h.right).toBeLessThanOrEqual(393 + 1);
    }
    // you swing: you step in and the cut runs from your side; the boss hits your ally: your ally flinches
    await page.evaluate(() => {
      const w = window as any; w.__seen = [];
      const mo = new MutationObserver((ms) => ms.forEach((m) => {
        const el = m.target as HTMLElement;
        if (m.type === 'attributes' && el.classList) ['ct-lunge', 'ct-flinch'].forEach((c) => { if (el.classList.contains(c)) w.__seen.push(el.id + ':' + c); });
        if (m.type === 'childList') m.addedNodes.forEach((n: any) => { if (n.classList && n.classList.contains('pkb-strike')) w.__seen.push('strike:' + n.className); });
      }));
      mo.observe(document.getElementById('ct-stage')!, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
      w.__coopTower.play([{ t: 'hit', who: 'h0', target: 'f0', amt: 64, move: 'Slash' }, { t: 'hit', who: 'f0', target: 'h1', amt: 30, move: 'Cut' }]);
    });
    await expect.poll(() => page.evaluate(() => (window as any).__seen.join(' ')), { timeout: 6_000 }).toContain('ct-stand-h1:ct-flinch');
    const seen = await page.evaluate(() => (window as any).__seen as string[]);
    expect(seen).toContain('ct-stand-h0:ct-lunge');
    expect(seen.some((s) => /^strike:.*fx-sword/.test(s) && !/down-fx/.test(s))).toBe(true);   // W1488 — the Ascent's sword strike lands on the boss
    expect(seen).not.toContain('ct-stand-h1:ct-lunge');
    expect(seen).not.toContain('ct-stand-h0:ct-flinch');
    // down: the ally kneels with its count; you hold: HOLD over you; the lift stands them up; out: grey
    const v = JSON.parse(JSON.stringify(DOWN));
    v.hunters[0].avatar = 'avatar-skin-tempest.png'; v.hunters[0].hold = 2;
    v.hunters[1].avatar = 'avatar-skin-vanguard.png';
    await page.evaluate((x) => (window as any).__coopTower.render(x), v);
    await expect(page.locator('#ct-stand-h1')).toHaveClass(/\bdown\b/);
    await expect(page.locator('#ct-stand-h1 .ct-htag')).toHaveText('DOWN 2');
    await expect(page.locator('#ct-stand-h1 .ct-hnm')).toHaveText('bartholomew');
    await expect(page.locator('#ct-stand-h0 .ct-htag')).toHaveText('HOLD');
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'revive', who: 'h0', target: 'h1', item: 'revive', name: 'Revive', amt: 78, hp: 78 }]));
    await expect(page.locator('#ct-stand-h1')).not.toHaveClass(/\bdown\b/);
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'ko', target: 'h1' }]));
    await expect(page.locator('#ct-stand-h1')).toHaveClass(/\bout\b/);
    // no look on the seat: the ally's initial, never a broken picture
    const bare = JSON.parse(JSON.stringify(DOWN)); bare.hunters[1].avatar = '../x.png';
    await page.evaluate((x) => (window as any).__coopTower.render(x), bare);
    await expect(page.locator('#ct-stand-h1 img')).toHaveCount(0);
    await expect(page.locator('#ct-stand-h1 .ct-mono')).toHaveText('B');
  });

  test('the two hunters fit a 320 phone: inside the stage, clear of the moves', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await expect(page.locator('#ct-stand-h1')).toBeVisible();
    const box = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return { st: r('#ct-stage'), a: r('#ct-stand-h0'), b: r('#ct-stand-h1'), plate: r('#ct-fplates'), moves: r('#ct-moves') };
    });
    for (const h of [box.a, box.b]) {
      expect(h.bottom).toBeLessThanOrEqual(box.st.bottom + 1);
      expect(h.top).toBeGreaterThan(box.plate.bottom);
      expect(h.left).toBeGreaterThanOrEqual(-1);
      expect(h.right).toBeLessThanOrEqual(321);
    }
    expect(box.a.right).toBeLessThan(box.b.left);
    expect(await offSide(page)).toEqual([]);
  });

  test('EXIT steps back: the battle to Co-op Gates, Co-op Gates to home', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await expect(page.locator('#arena-body .ct-bt')).toBeVisible();
    await page.locator('#arena-close').click();
    await expect(page.locator('#arena-body .ct-tw #ct-hero')).toBeVisible();
    expect((await ct(page)).arView).toBe('ct-tower');
    await page.locator('#arena-close').click();
    await expect(page.locator('#arena-overlay')).toBeHidden();
  });

  // W1452 — owner 2026-12-04: "there should be a warning for lower level hunters to even try this boss"
  test('under the recommended power: a warning on the gate and in the pack; none at or over it', async ({ page }) => {
    await boot(page, 0);
    await toHome(page);
    const open = async (rec: number) => {
      await page.evaluate((rec) => localStorage.setItem('hb_ct_me_v1', JSON.stringify({ bestFloor: 0, floors: [{ floor: 1, recPower: rec }] })), rec);
      if (await page.locator('#arena-overlay').isVisible()) await page.locator('#arena-close').click();
      if (await page.locator('#arena-overlay').isVisible()) await page.locator('#arena-close').click();
      await tapTile(page);
      await expect(page.locator('#arena-body #ct-hero')).toBeVisible();
    };
    await open(1);
    const pwr = Number((await page.locator('#arena-body .tw-power .num').innerText()).replace(/,/g, ''));
    expect(pwr).toBeGreaterThan(0);
    const n = (x: number) => x.toLocaleString('en-US');
    const warn = page.locator('#arena-body #ct-hero .ct-warn');
    await expect(warn).toHaveCount(0);                      // over it: nothing

    // far under (under three quarters): red, on the card and first in the pack's risk list
    const far = Math.max(6500, pwr * 2);                   // Gate 1's real REC when the hunter is that far under
    await open(far);
    await expect(warn).toHaveClass(/far/);
    await expect(warn.locator('b')).toHaveText('Too strong for you');
    await expect(warn.locator('span')).toHaveText('Your power is ' + n(pwr) + '. Pairs this far under ' + n(far) + ' almost never win.');
    await expect(page.locator('#arena-body #ct-hero [data-ct="invite"]')).toBeVisible();   // a warning, not a lock
    if (SHOTS) { await page.waitForSelector('#arena-body .ct-tw.ready'); await page.waitForTimeout(900); }
    await shot(page, 'w1452-far');
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await offSide(page)).toEqual([]);
    await page.setViewportSize({ width: 393, height: 852 });
    await page.locator('#arena-body [data-ct="invite"]').click();
    const pw = page.locator('#arena-body .ct-risk li').first();
    await expect(pw).toHaveClass(/pw/);
    await expect(pw).toHaveText('Your power is ' + n(pwr) + ', far under the ' + n(far) + ' this boss is built for. Pairs that far under almost never win.');
    await expect(page.locator('#arena-body [data-ct="enter"]')).toBeEnabled();
    await pw.scrollIntoViewIfNeeded();
    await shot(page, 'w1452-pack');

    // a little under: amber, the shorter line
    const near = Math.ceil(pwr / 0.9);
    await open(near);
    await expect(warn).not.toHaveClass(/far/);
    await expect(warn.locator('b')).toHaveText('Below recommended');
    await expect(warn.locator('span')).toHaveText('Your power is ' + n(pwr) + '. Under ' + n(near) + ', most pairs lose without Full Restore and Full Revival.');
    await page.locator('#arena-body [data-ct="invite"]').click();
    await expect(page.locator('#arena-body .ct-risk li.pw')).toHaveText('Your power is ' + n(pwr) + ', under the ' + n(near) + ' this boss is built for.');

    // right at it: nothing, here or in the pack
    await open(pwr);
    await expect(warn).toHaveCount(0);
    await page.locator('#arena-body [data-ct="invite"]').click();
    await expect(page.locator('#arena-body .ct-risk li.pw')).toHaveCount(0);
  });

  test('the invite card: JOIN starts the room, Not now closes it', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'MOCKINV', from: { alias: 'julius' }, floor: 1 }));
    const card = page.locator('#ct-inv');
    await expect(card).toBeVisible();
    await expect(card.locator('.notice-card-title')).toHaveText('julius invites you');
    await expect(card.locator('.ct-inv-sub')).toHaveText('Gate 1 · The Gatewarden');
    await page.waitForTimeout(400);
    await card.locator('.ct-inv-later').click();
    await expect(card).toHaveCount(0);
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'MOCKINV2', from: { alias: 'julius' }, floor: 1 }));
    await page.waitForTimeout(400);
    await page.locator('#ct-inv .ct-inv-join').click();
    await expect(page.locator('#arena-body .ct-bt')).toBeVisible();
    await expect(page.locator('#ct-hp-h1 .nm')).toHaveText('julius');
  });

  test('invites: Not now tells the host; a tapped notification opens that invite; one arriving while the app is open shows its card', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => {   // the client's calls, stubbed (no server here)
      const w = window as any, net = w.__coopTower.net;
      w.__declined = []; w.__open = [];
      net.decline = (c: string) => { w.__declined.push(c); return Promise.resolve({ ok: true }); };
      net.invites = () => Promise.resolve({ ok: true, invites: w.__open });
    });
    const card = page.locator('#ct-inv');
    // Not now: the host is told at once
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'ROOM42', from: { alias: 'julius' }, floor: 1 }));
    await page.waitForTimeout(400);
    await card.locator('.ct-inv-later').click();
    await expect(card).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__declined)).toEqual(['ROOM42']);
    // a tapped notification: that invite's card, over the screen that is open (no tab change)
    const tab = await page.evaluate(() => (document.querySelector('.tab-btn.active, [data-tab].active') as HTMLElement | null)?.getAttribute('data-tab') || '');
    await page.evaluate(() => { (window as any).__open = [{ code: 'ROOM43', floor: 1, fromAlias: 'galilea', from: { alias: 'galilea' } }]; });
    await page.evaluate(() => (window as any).__ctInvitePush({ type: 'coop_tower_invite', code: 'ROOM43', floor: '1' }, true));
    await expect(card.locator('.notice-card-title')).toHaveText('galilea invites you');
    expect(await page.evaluate(() => (document.querySelector('.tab-btn.active, [data-tab].active') as HTMLElement | null)?.getAttribute('data-tab') || '')).toBe(tab);
    await page.waitForTimeout(400);
    await card.locator('.ct-inv-later').click();
    await expect(card).toHaveCount(0);
    // a tapped notification for an invite that has ended: no card
    await page.evaluate(() => { (window as any).__open = []; });
    await page.evaluate(() => (window as any).__ctInvitePush({ type: 'coop_tower_invite', code: 'ROOM44', floor: '1' }, true));
    await page.waitForTimeout(500);
    await expect(card).toHaveCount(0);
    // arriving while the app is open: the card shows at once
    await page.evaluate(() => { (window as any).__open = [{ code: 'ROOM45', floor: 1, fromAlias: 'rendell', from: { alias: 'rendell' } }]; });
    await page.evaluate(() => (window as any).__ctInvitePush({ type: 'coop_tower_invite', code: 'ROOM45', floor: '1' }, false));
    await expect(card.locator('.notice-card-title')).toHaveText('rendell invites you');
    await page.waitForTimeout(400);
    await shot(page, '5b-invite-from-push');
  });

  test("the host is told when the friend says Not now: back to the friends list", async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.lobby('julius', 1));
    await expect(page.locator('#arena-body')).toContainText('Invite sent to julius');
    await page.evaluate(() => (window as any).__coopTower.onState({ code: 'ROOM9', phase: 'cancelled', reason: 'declined', floor: 1, you: 0 }));
    await expect(page.locator('#arena-body .ct-fr')).toHaveCount(3);
    expect(await page.evaluate(() => (window as any).__coopTower.state().arView)).toBe('ct-pick');
    // the host's own cancel, or the 15 minutes: the Co-op Gates screen
    await page.evaluate(() => (window as any).__coopTower.lobby('julius', 1));
    await page.evaluate(() => (window as any).__coopTower.onState({ code: 'ROOM9', phase: 'cancelled', reason: 'expired', floor: 1, you: 0 }));
    await expect(page.locator('#ct-hero')).toBeVisible();
  });

  test('the friends list marks a friend whose app has no Co-op Gates yet; the server refusing an invite marks them too', async ({ page }) => {
    await boot(page);
    const setReady = (ready: string[], ageMs: number) => page.evaluate(([ready, ageMs]) => {
      const m = JSON.parse(localStorage.getItem('hb_ct_me_v1')!); m.ready = ready; m.at = Date.now() - (ageMs as number); localStorage.setItem('hb_ct_me_v1', JSON.stringify(m));
    }, [ready, ageMs] as [string[], number]);
    await setReady(['u1', 'u3'], 0);
    await page.evaluate(() => (window as any).__coopTower.picker(1));
    const rows = page.locator('#arena-body .ct-fr');
    await expect(rows).toHaveCount(3);
    await expect(page.locator('#arena-body .ct-fr.off')).toHaveCount(1);
    await expect(rows.nth(2)).toHaveClass(/off/);                     // galilea, at the end
    await expect(rows.nth(2).locator('.nm')).toHaveText('galilea');
    await expect(rows.nth(2).locator('.ct-upd')).toHaveText('Needs the update');
    await expect(rows.nth(2)).toBeDisabled();
    await page.waitForTimeout(400);
    await shot(page, '3b-friend-needs-update');
    // an old list (over 10 minutes) marks no one: the server decides
    await setReady(['u1'], 11 * 60_000);
    await page.evaluate(() => (window as any).__coopTower.picker(1));
    await expect(page.locator('#arena-body .ct-fr.off')).toHaveCount(0);
    // the server refuses: that friend is marked, and the line says why
    await page.evaluate(() => { (window as any).__coopTower.net.invite = () => Promise.resolve({ ok: false, code: 'NEEDS_UPDATE' }); });
    await page.locator('#arena-body .ct-fr[data-alias="rendell"]').click();
    await expect(page.locator('#arena-body .ct-err')).toHaveText('rendell needs the latest update first.');
    await expect(page.locator('#arena-body .ct-fr.off .nm')).toHaveText('rendell');
  });

  test('with the flag off the tile stays SEALED and its tap is the notice', async ({ page }) => {
    await page.route('**/app.js*', async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace('const COOP_TOWER_ON = true;', 'const COOP_TOWER_ON = false;');
      await route.fulfill({ response: res, body });
    });
    await boot(page);
    await toHome(page);
    const tile = page.locator('#sc-coop-btn');
    await expect(tile).toHaveClass(/sc-am-tile--locked/);
    await expect(tile.locator('.sc-am-cta')).toHaveText('Sealed');
    await tapTile(page);
    await expect(page.locator('.notice-card-wrap .notice-card-title')).toHaveText('Co-op Gates');
    await expect(page.locator('#arena-overlay')).toBeHidden();
  });

  for (const w of [320, 375, 430]) {
    test('nothing runs off the side at ' + w + ' px', async ({ page }) => {
      await page.setViewportSize({ width: w, height: 760 });
      await boot(page);
      await toHome(page);
      expect(await offSide(page)).toEqual([]);
      await tapTile(page);
      await expect(page.locator('#ct-hero')).toBeVisible();
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => (window as any).__coopTower.store());
      await expect(page.locator('#arena-body .ct-srow').first()).toBeVisible();
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => localStorage.setItem('hb_ct_stock_v1', JSON.stringify({ food: 9, potion: 9, revive: 9, atk_tonic: 9, guard_tonic: 9, full_restore: 9, full_revival: 9 })));
      await page.evaluate(() => (window as any).__coopTower.pack(1));
      await page.locator('#arena-body [data-ct="put"][data-id="full_revival"]').click();
      await expect(page.locator('#arena-body .ct-slot.full')).toHaveCount(1);
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => (window as any).__coopTower.picker());
      await expect(page.locator('#arena-body .ct-fr').first()).toBeVisible();
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => (window as any).__coopTower.lobby('bartholomewthegreat', 1));
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => (window as any).__coopTower.invite({ code: 'MOCKW', from: { alias: 'bartholomewthegreat' }, floor: 1 }));
      await expect(page.locator('#ct-inv')).toBeVisible();
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => document.getElementById('ct-inv')!.remove());
      await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true, ally: 'bartholomewthegreat' }));
      await expect(page.locator('#ct-partner')).toContainText('Locked');
      expect(await offSide(page)).toEqual([]);
      await page.locator('#ct-moves [data-ct="bag"]').click();
      await expect(page.locator('#ct-moves .ct-bagopen')).toBeVisible();
      expect(await offSide(page)).toEqual([]);
      for (const v of [DOWN, ME_DOWN]) {
        await page.evaluate((x) => (window as any).__coopTower.render(x), v);
        await expect(page.locator('#ct-hp-h0')).toBeVisible();
        expect(await offSide(page)).toEqual([]);
      }
      await page.evaluate(() => (window as any).__coopTower.result({ won: true, rounds: 14, floor: 1, rewards: { souls: 250, xp: 60, tier: 'A' }, bond: { level: 10, gained: 1 } }));
      await expect(page.locator('#ct-res')).toBeVisible();
      expect(await offSide(page)).toEqual([]);
      await page.evaluate(() => (window as any).__coopTower.board([{ aliases: ['bartholomewthegreat', 'maximilianathebold'], bestFloor: 1, rounds: 18, me: true }, { aliases: ['galilea', 'rendell'], bestFloor: 1, rounds: 14 }]));
      await expect(page.locator('#arena-body .ct-brow')).toHaveCount(2);
      expect(await offSide(page)).toEqual([]);
    });
  }
});

// The owner's screenshots (CT_SHOTS=1): the phone size, at 2x.
test.describe('Co-op Gates: the store and the bag', () => {
  test('buy supplies with souls, pack the bag by the rules, read the risk, pay the toll when the fight starts, a win brings the rest home', async ({ page }) => {
    await boot(page, 0);
    await setSouls(page, 12000);
    await page.evaluate(() => (window as any).__coopTower.open());
    await expect(page.locator('#ct-hero')).toBeVisible();
    // the store sits in plain sight under the boss: every supply's picture, your souls, NEW until it is opened once
    const card = page.locator('#arena-body .ct-supply');
    await expect(card).toBeVisible();
    await expect(card.locator('.ct-spic')).toHaveCount(7);
    await expect(card.locator('.ct-new')).toHaveText('New');
    await expect(card.locator('.ct-supbal')).toContainText('12,000');
    await expect(page.locator('#arena-body .tw-hdr [data-ct="store"]')).toHaveCount(0);
    // the store: seven supplies with their pictures, souls on top
    await card.click();
    const rows = page.locator('#arena-body .ct-srow');
    await expect(rows).toHaveCount(7);
    await expect(page.locator('#arena-body .ct-bal')).toContainText('12,000');
    await expect(rows.locator('img[src="assets/items/supply_full_revival.webp"]')).toHaveCount(1);
    await expect(page.locator('#arena-body .ct-srow.rare')).toHaveCount(2);   // Full Restore, Full Revival
    for (const id of ['potion', 'potion', 'food', 'revive', 'full_revival', 'full_restore']) await page.locator('#arena-body [data-ct="buy"][data-id="' + id + '"]').click();
    await expect(page.locator('#arena-body .ct-bal')).toContainText('3,300');   // 12,000 - 250 - 250 - 100 - 600 - 5,000 - 2,500
    expect(await page.evaluate(() => (window as any).__coopTower.stock())).toMatchObject({ potion: 2, food: 1, revive: 1, full_revival: 1, full_restore: 1, atk_tonic: 0 });
    // back on the Gates screen: no NEW, and the card shows what you own
    await page.locator('#arena-body [data-ct="storeback"]').click();
    await expect(page.locator('#arena-body .ct-supply .ct-new')).toHaveCount(0);
    await expect(page.locator('#arena-body .ct-supply .ct-spic .n')).toHaveCount(5);
    await expect(page.locator('#arena-body .ct-supply .ct-supbal')).toContainText('3,300');
    // too few souls: that BUY is off
    await setSouls(page, 200);
    await page.evaluate(() => (window as any).__coopTower.store());
    await expect(page.locator('#arena-body [data-ct="buy"][data-id="potion"]')).toHaveClass(/off/);
    await expect(page.locator('#arena-body [data-ct="buy"][data-id="food"]')).not.toHaveClass(/off/);
    await setSouls(page, 3300);
    // the bag: five slots, one revive item, one Full Restore
    await page.evaluate(() => (window as any).__coopTower.pack(1));
    await expect(page.locator('#arena-body .ct-slot')).toHaveCount(5);
    await expect(page.locator('#arena-body .ct-slot.full')).toHaveCount(0);
    await expect(page.locator('#arena-body .ct-risk')).toContainText('Toll: 100 souls');
    await expect(page.locator('#arena-body .ct-risk')).toContainText("If you're both down, everything left in your bag is lost.");
    await expect(page.locator('#arena-body .ct-risk')).toContainText('Win and unused items come home.');
    await page.locator('#arena-body [data-ct="put"][data-id="revive"]').click();
    await expect(page.locator('#arena-body [data-ct="put"][data-id="full_revival"]')).toHaveClass(/off/);   // one revive item
    await page.locator('#arena-body [data-ct="put"][data-id="full_restore"]').click();
    await expect(page.locator('#arena-body [data-ct="put"][data-id="full_restore"]')).toHaveClass(/off/);
    await page.locator('#arena-body [data-ct="put"][data-id="potion"]').click();
    await page.locator('#arena-body [data-ct="put"][data-id="potion"]').click();
    await expect(page.locator('#arena-body [data-ct="put"][data-id="potion"]')).toHaveClass(/off/);       // none left
    await page.locator('#arena-body [data-ct="put"][data-id="food"]').click();
    await expect(page.locator('#arena-body .ct-slot.full')).toHaveCount(5);
    await expect(page.locator('#arena-body .ct-tile:not(.off)')).toHaveCount(0);                              // full
    await page.locator('#arena-body [data-ct="unpack"]').nth(1).click();                                     // the Full Restore comes out
    await expect(page.locator('#arena-body .ct-slot.full')).toHaveCount(4);
    // ENTER -> pick a friend; Back keeps the bag
    await page.locator('#arena-body [data-ct="enter"]').click();
    await expect(page.locator('#arena-body .ct-fr')).toHaveCount(3);
    await page.locator('#arena-body [data-ct="repack"]').click();
    await expect(page.locator('#arena-body .ct-slot.full')).toHaveCount(4);
    // the fight starts: the toll is paid once, the bag leaves the stock
    const view = (code: string, bag: string[]) => ({ code, floor: 1, round: 1, you: 0, hunters: [{ id: 'h0', bag }, { id: 'h1', bag: [] }] });
    const packed = ['revive', 'potion', 'potion', 'food'];
    const st = await page.evaluate((v) => (window as any).__coopTower.entry(v), view('R1', packed));
    expect(st).toMatchObject({ revive: 0, potion: 0, food: 0, full_restore: 1, full_revival: 1 });
    const bal = () => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls')!).balance);
    expect(await bal()).toBe(3200);
    await page.evaluate((v) => (window as any).__coopTower.entry(v), view('R1', packed));                        // a resync: nothing twice
    expect(await bal()).toBe(3200);
    // a win: what is left comes home (once)
    expect(await page.evaluate((v) => (window as any).__coopTower.settle({ won: true }, v), view('R1', ['potion', 'food']))).toEqual({ won: true, left: ['potion', 'food'] });
    await page.evaluate((v) => (window as any).__coopTower.settle({ won: true }, v), view('R1', ['potion', 'food']));
    expect(await page.evaluate(() => (window as any).__coopTower.stock())).toMatchObject({ potion: 1, food: 1, revive: 0 });
    // a wipe: the rest is lost
    await page.evaluate((v) => (window as any).__coopTower.entry(v), view('R2', ['potion', 'food']));
    expect(await page.evaluate((v) => (window as any).__coopTower.settle({ won: false }, v), view('R2', ['food']))).toEqual({ won: false, left: ['food'] });
    expect(await page.evaluate(() => (window as any).__coopTower.stock())).toMatchObject({ potion: 0, food: 0 });
    expect(await bal()).toBe(3100);
  });

  test("a friend's invite: JOIN packs the bag first, with the gate's toll; too few souls and ENTER is locked", async ({ page }) => {
    await boot(page, 0);
    await page.evaluate(() => (window as any).__coopTower.pack(1, { code: 'ROOM7', from: { alias: 'julius' }, floor: 1 }));
    await expect(page.locator('#arena-body .ct-pack .tw-hl')).toContainText('Gate 1');
    await expect(page.locator('#arena-body .ct-risk')).toContainText('Toll: 100 souls');
    await expect(page.locator('#arena-body .ct-note')).toHaveText('No supplies yet.');
    await setSouls(page, 60);
    await page.evaluate(() => (window as any).__coopTower.pack(1, { code: 'ROOM7', from: { alias: 'julius' }, floor: 1 }));
    await expect(page.locator('#arena-body [data-ct="enter"]')).toHaveClass(/locked/);
    await expect(page.locator('#arena-body .ct-pack .ct-err')).toContainText('You need 100 souls for the toll.');
  });
});

// W1488 — owner 2026-12-07, after a Gate run: "a lot of things are missing in the co-op such as sound, music, the hit
// animations are all the same slash, no ultimate cut scene going through ... I wish it replicated the ascent battles but
// just in co-op mode". The Ascent's own pieces now play in the co-op stage.
const BOTH_UP = Object.assign({}, DOWN, {
  hunters: [Object.assign({}, DOWN.hunters[0], { alone: undefined, ult: 'Hellfire', ultId: 'hellfire', surge: 1 }),
    Object.assign({}, DOWN.hunters[1], { hp: 200, alive: true, down: 0, ult: 'Reaper', ultId: 'reaper', avatar: 'avatar-skin-vanguard.png' })] });
const watchStage = (page: Page) => page.evaluate(() => {
  const w = window as any; w.__seen = [];
  const mo = new MutationObserver((ms) => ms.forEach((m) => {
    const el = m.target as HTMLElement;
    if (m.type === 'attributes' && el.id && el.id.indexOf('ct-stand-') === 0 && /ct-atk-/.test(el.className)) w.__seen.push(el.id + ':' + el.className);
    if (m.type === 'childList') m.addedNodes.forEach((n: any) => {
      if (n.classList && n.classList.contains('pkb-strike')) w.__seen.push('strike:' + n.className);
      if (n.classList && n.classList.contains('ct-slash')) w.__seen.push('slash');
    });
  }));
  mo.observe(document.getElementById('ct-stage')!, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
});
const seenNow = (page: Page) => page.evaluate(() => (window as any).__seen as string[]);
const cuesNow = (page: Page) => page.evaluate(() => (window as any).__audState().cues as string[]);
test.describe('W1488 — co-op plays like the Ascent', () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test("a strike per weapon, the hunter's motion by its family, the hit sound by its weapon; the boss's blow lands heavy", async ({ page }) => {
    await boot(page);
    await page.evaluate((v) => (window as any).__coopTower.render(v), BOTH_UP);
    await expect(page.locator('#ct-stand-h1')).toBeVisible();
    await page.waitForFunction(() => { const i = document.querySelector('#ct-foes .ct-spr img') as HTMLImageElement; return !!i && i.complete; });
    await watchStage(page);
    await page.evaluate(() => (window as any).__coopTower.play([
      { t: 'hit', who: 'h0', target: 'f0', amt: 40, hp: 660, moveId: 'flurry', move: 'Flurry', crit: false },
      { t: 'hit', who: 'h1', target: 'f0', amt: 50, hp: 610, moveId: 'arcanebolt', move: 'Arcane Bolt', crit: false },
      { t: 'hit', who: 'h0', target: 'f0', amt: 30, hp: 580, moveId: 'snapshot', move: 'Snap Shot', crit: false },
      { t: 'hit', who: 'f0', target: 'h1', amt: 60, hp: 140, moveId: 'oathstrike', move: 'The Gate Falls', crit: false },
    ]));
    await expect.poll(() => seenNow(page).then((s) => s.filter((x) => x.indexOf('strike:') === 0).length), { timeout: 12_000 }).toBeGreaterThanOrEqual(4);
    const seen = await seenNow(page);
    const strikes = seen.filter((x) => x.indexOf('strike:') === 0);
    expect(strikes[0]).toMatch(/fx-dagger/);
    expect(strikes[1]).toMatch(/fx-arcane/);
    expect(strikes[2]).toMatch(/fx-arrow/);
    expect(strikes[3]).toMatch(/fx-sword.*down-fx/);   // the boss strikes down onto the hunter
    expect(strikes.slice(0, 3).every((x) => !/down-fx/.test(x))).toBe(true);
    expect(seen).not.toContain('slash');   // the one generic cut is gone
    expect(seen.some((x) => /^ct-stand-h0:.*ct-atk-fast/.test(x))).toBe(true);
    expect(seen.some((x) => /^ct-stand-h1:.*ct-atk-magic/.test(x))).toBe(true);
    expect(seen.some((x) => /^ct-stand-h0:.*ct-atk-ranged/.test(x))).toBe(true);
    const cues = await cuesNow(page);
    for (const c of ['hit_slice', 'hit_magic', 'hit_arrow', 'hit_heavy', 'lunge']) expect(cues).toContain(c);
    expect(cues).not.toContain('hit_normal');
    await expect(page.locator('[id^="ct-fp-"] .num').first()).toContainText('580');
    // the effects sit on the bodies: the boss's anchor is over its picture, the hunter's over the stand (measured at the
    // blow, while the figure recoils, so a little slack)
    const box = await page.evaluate(() => {
      const r = (el: Element | null) => el ? el.getBoundingClientRect() : null;
      return { fs: r(document.getElementById('ct-fxs-f_f0')), fi: r(document.querySelector('#ct-foes .ct-spr')), hs: r(document.getElementById('ct-fxs-h1')), hi: r(document.querySelector('#ct-stand-h1 .ct-fig')) };
    });
    for (const [a, b] of [[box.fs, box.fi], [box.hs, box.hi]] as any[]) {
      expect(a.width).toBeGreaterThan(20);
      expect(a.left).toBeGreaterThanOrEqual(b.left - 16); expect(a.right).toBeLessThanOrEqual(b.right + 16);
      expect(a.top).toBeGreaterThanOrEqual(b.top - 16); expect(a.bottom).toBeLessThanOrEqual(b.bottom + 16);
    }
  });

  test("an ultimate: the cut-in with the hunter's portrait and its name, then the execute; the ally's names them", async ({ page }) => {
    await boot(page);
    await page.evaluate((v) => (window as any).__coopTower.render(v), BOTH_UP);
    await expect(page.locator('#ct-stand-h1')).toBeVisible();
    await watchStage(page);
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'hit', who: 'h0', target: 'f0', amt: 300, hp: 400, moveId: 'ultimate', move: 'Hellfire', crit: false, ult: true }]));
    const cut = page.locator('#arena-body .ct-bt .pkb2-cutin');
    await expect(cut).toBeVisible();
    await expect(cut.locator('.name .n')).toHaveText('Hellfire');
    await expect(cut.locator('.name .k')).toHaveText('ULTIMATE · FIRE');
    await expect(cut.locator('.por img')).toHaveCount(1);
    await expect(cut).toHaveCount(0, { timeout: 5_000 });
    await expect.poll(() => seenNow(page).then((s) => s.some((x) => /^strike:.*fx-execute/.test(x))), { timeout: 5_000 }).toBe(true);
    expect((await seenNow(page)).some((x) => /^ct-stand-h0:.*ct-atk-exe/.test(x))).toBe(true);
    await expect.poll(() => cuesNow(page)).toContain('hit_execute');
    expect(await cuesNow(page)).toContain('finisher_stop');
    await expect(page.locator('[id^="ct-fp-"] .num').first()).toContainText('400');
    // your ally's: their name on it and their own look
    await page.waitForTimeout(1400);
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'hit', who: 'h1', target: 'f0', amt: 200, hp: 200, moveId: 'ultimate', move: 'Reaper', crit: false, ult: true }]));
    await expect(cut).toBeVisible();
    await expect(cut.locator('.name .k')).toContainText('BARTHOLOMEW · ULTIMATE');
    await expect(cut.locator('.name .n')).toHaveText('Reaper');
    await expect(cut.locator('.por img')).toHaveAttribute('src', 'avatar-skin-vanguard.png');
  });

  test("the fight has the Gatewarden's own theme; a boss turning plays the Ascent's phase sound; its own win theme (W1530)", async ({ page }) => {
    await boot(page);
    await page.evaluate((v) => (window as any).__coopTower.render(v), BOTH_UP);
    await expect(page.locator('#ct-stand-h1')).toBeVisible();
    await expect.poll(() => page.evaluate(() => { const a = (window as any).__audState(); return a.playing ? a.slot : a.want; }), { timeout: 15_000 }).toBe('gate1_loop');   // W1530 — its own (was the floor 90 theme)
    await expect.poll(() => page.evaluate(() => { const a = (window as any).__audState(); return a.playing ? a.slot : null; }), { timeout: 20_000 }).toBe('gate1_loop');
    // a resync re-renders the fight: the song carries on, not from the top
    const lp = await page.evaluate(() => (window as any).__audState().lastPlay);
    await page.evaluate((v) => (window as any).__coopTower.message({ type: 'state', view: v }), BOTH_UP);
    expect(await page.evaluate(() => (window as any).__audState().lastPlay)).toBe(lp);
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'form', who: 'f0', form: 2, name: 'Unbarred' }]));
    await expect.poll(() => cuesNow(page)).toContain('phase_shift');
    await expect(page.locator('.pkb2-phase')).toHaveCount(0, { timeout: 5_000 });   // the beat is over (the QA play() never calls the finish itself)
    await page.evaluate(() => (window as any).__coopTower.message({ type: 'end', won: true, floor: 1, rewards: {} }));
    await expect.poll(() => page.evaluate(() => (window as any).__audState().lastPlay), { timeout: 10_000 }).toMatch(/gate1_win: started/);   // W1530
    expect(await page.evaluate(() => (window as any).Arena._battle.music.now())).toMatchObject({ slot: 'gate1_win', loop: true });
  });

  test('W1530 — a gate fight opens on its entrance (once, no shared boom), then its theme; a loss plays its loss theme', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.open());
    await expect.poll(() => page.evaluate(() => (window as any).Arena._battle.music.decoded().includes('gate1_intro')), { timeout: 20_000 }).toBe(true);
    const v1 = Object.assign({}, BOTH_UP, { round: 1, code: 'QA1' });
    await page.evaluate((v) => (window as any).__coopTower.render(v), v1);
    await expect.poll(() => page.evaluate(() => (window as any).Arena._battle.music.now().slot), { timeout: 5_000 }).toBe('gate1_intro');
    expect(await cuesNow(page)).not.toContain('boss_intro');
    await page.evaluate((v) => (window as any).__coopTower.message({ type: 'state', view: v }), v1);   // a resync mid-entrance: it carries on
    expect(await page.evaluate(() => (window as any).Arena._battle.music.now().slot)).toBe('gate1_intro');
    await expect.poll(() => page.evaluate(() => { const n = (window as any).Arena._battle.music.now(); return n.on ? n.slot : n.want; }), { timeout: 30_000 }).toBe('gate1_loop');
    await page.evaluate(() => (window as any).__coopTower.message({ type: 'end', won: false, floor: 1, rewards: {} }));
    await expect.poll(() => page.evaluate(() => (window as any).__audState().lastPlay), { timeout: 10_000 }).toMatch(/gate1_lose: started/);
  });
});

test.describe('W1434 — Co-op Gates, screenshots', () => {
  test.skip(!SHOTS, 'CT_SHOTS=1 to save them');
  test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  test("the Gatewarden's three stances", async ({ page }) => {
    test.skip(!SHOTS, 'screenshots only');
    await boot(page, 0);
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await page.waitForTimeout(900);
    await shot(page, '6e-stance-planted');
    await playRound(page, 'guard');
    await page.waitForTimeout(1500);
    await shot(page, '6c-stance-thrust');
    await playRound(page, 'cover');
    await page.waitForTimeout(1500);
    await shot(page, '6d-stance-slam');
  });

  test('every screen, from the mock room', async ({ page }) => {
    await boot(page, 0);
    await toHome(page);
    await page.waitForTimeout(500);
    await shot(page, '1-home-tile');
    await tapTile(page);
    await expect(page.locator('#ct-hero')).toBeVisible();
    await page.waitForTimeout(900);
    await shot(page, '2-gates');
    await page.evaluate(() => {   // something in the stock to pack
      localStorage.setItem('hb_ct_stock_v1', JSON.stringify({ food: 2, potion: 3, revive: 1, atk_tonic: 1, full_restore: 1, full_revival: 1 }));
      localStorage.setItem('hb_ct_pack_v1', JSON.stringify(['revive', 'potion', 'potion', 'food', 'atk_tonic']));
    });
    await page.locator('#arena-body [data-ct="store"]').first().click();
    await expect(page.locator('#arena-body .ct-srow')).toHaveCount(7);
    await page.waitForTimeout(900);
    await shot(page, '2b-store');
    await page.locator('#arena-body [data-ct="storeback"]').click();
    await page.locator('#arena-body [data-ct="invite"]').click();
    await expect(page.locator('#arena-body .ct-slot.full')).toHaveCount(5);
    await page.waitForTimeout(900);
    await shot(page, '2c-bag');
    await page.locator('#arena-body [data-ct="enter"]').click();
    await expect(page.locator('#arena-body .ct-fr').first()).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, '3-friend-picker');
    await page.evaluate(() => (window as any).__coopTower.lobby('julius', 1));
    await page.waitForTimeout(700);
    await shot(page, '4-lobby');
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'MOCKINV', from: { alias: 'julius' }, floor: 1 }));
    await page.waitForTimeout(700);
    await shot(page, '5-invite-card');
    await page.evaluate(() => document.getElementById('ct-inv')!.remove());
    await page.evaluate(() => (window as any).__coopTower.mockRoom({ fast: true }));
    await expect(page.locator('#ct-partner')).toContainText('Locked: Cleave');
    await page.locator('#ct-moves [data-mv="guard"]').click();
    await page.waitForTimeout(600);
    await shot(page, '6-battle-target-call');
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await page.waitForTimeout(400);
    await shot(page, '6b-battle-bag-open');
    await page.locator('#ct-moves .ct-mback').click();
    await page.locator('#ct-moves [data-mv="guard"]').click();
    await page.locator('#ct-moves .ct-lock').click();
    await page.waitForFunction(() => (window as any).__coopTower.state().view.round === 2 && !(window as any).__coopTower.state().playing);
    for (const mv of ['cover', 'slash', 'lunge']) await playRound(page, mv);
    await expect(page.locator('#ct-partner')).toContainText('Locked: Link Strike');
    await page.locator('#ct-moves [data-mv="link"]').click();
    await page.waitForTimeout(600);
    await shot(page, '7-battle-link-strike-ready');
    await page.locator('#ct-moves .ct-lock').click();
    await expect(page.locator('#ct-res')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(900);
    await shot(page, '8-result');
    // an ally down, you alone, the Revive in your bag
    await page.evaluate((v) => (window as any).__coopTower.render(v), DOWN);
    await page.waitForTimeout(900);
    await shot(page, '9-ally-down');
    await page.locator('#ct-moves [data-ct="bag"]').click();
    await page.waitForTimeout(400);
    await shot(page, '10-ally-down-bag');
    await page.evaluate((v) => (window as any).__coopTower.render(v), ME_DOWN);
    await page.waitForTimeout(900);
    await shot(page, '11-you-down');
    // the boss turns at half
    await page.evaluate((v) => (window as any).__coopTower.render(Object.assign({}, v, { hunters: [Object.assign({}, v.hunters[0], { alone: undefined }), Object.assign({}, v.hunters[1], { hp: 200, alive: true, down: 0 })], foes: [Object.assign({}, v.foes[0], { form: 1, hp: 1001 })] })), DOWN);
    await page.waitForTimeout(700);
    await page.evaluate(() => (window as any).__coopTower.play([{ t: 'form', who: 'f0', form: 2, name: 'Unbarred' }]));
    await page.waitForTimeout(450);
    await shot(page, '12-phase-two');
    await page.waitForTimeout(1800);
    await page.evaluate(() => (window as any).__coopTower.result({ won: false, rounds: 23, floor: 1, bond: { level: 2, gained: 0 } }));
    await page.waitForTimeout(900);
    await shot(page, '13-defeat');
  });

  test('W1435 — the loot: the drop table, a kill with every drop, the title, the gate shadow', async ({ page }) => {
    await boot(page, 0);
    await toHome(page);
    await tapTile(page);
    await expect(page.locator('#ct-dt')).toBeVisible();
    await page.waitForTimeout(900);
    await page.evaluate(() => document.getElementById('ct-dt')!.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    await shot(page, '14-drop-table');
    await page.evaluate(() => (window as any).__coopTower.result({ won: true, rounds: 13, floor: 1, bond: { level: 6, gained: 1 }, rewards: { souls: 1500, xp: 0, tier: 'A', kills: 21,
      loot: [{ kind: 'helm', id: 'gatewarden_helm' }, { kind: 'shadow', id: 'gate_gatewarden' }, { kind: 'relic', id: 'grips_of_the_third_night' }] } }));
    await page.waitForTimeout(1400);
    await shot(page, '15-result-drops');
    await page.evaluate(() => (window as any).__coopTower.result({ won: true, rounds: 15, floor: 1, bond: { level: 30, gained: 1 }, rewards: { souls: 1500, xp: 0, tier: 'A', kills: 52,
      loot: [{ kind: 'bg', id: 'bg-gatewarden' }] } }));
    await page.waitForTimeout(1400);
    await shot(page, '16-result-background');
    await page.evaluate(() => (window as any).__coopTower.result({ won: true, rounds: 11, floor: 1, bond: { level: 31, gained: 1 }, rewards: { souls: 1500, xp: 0, tier: 'A', kills: 53, loot: [] } }));
    await page.waitForTimeout(1400);
    await shot(page, '17-result-no-drop');
  });
});

// W1435 — Gate 1's loot (owner 2026-12-03: "build all the gate 1 loot", rates from the economy sim). The server rolls it
// (seeded, written once with the win); the phone shows it and gives it once per room code. Pinned here without a server:
//   - the drop table under the boss: the helm 1 in 20, his shadow 1 in 4, an S relic 1 in 4 (five of them), his card
//     background 1 in 50 (W1439, "a bit more generous"), the title at 50 kills, 1,500 souls every kill; the once-ever ones read OWNED when you have them;
//   - a won end pays its souls and every drop once (the same room code again pays nothing): the relic, the helm fully
//     upgraded (every mythic comes maxed), the background, the shadow waiting for its ceremony; the 50th kill earns the title;
//   - /me's owned list gives back what a lost save dropped, once;
//   - the result screen: DROPS with the kill count, "No drop this kill." when the roll gave nothing, nothing on a loss.
test.describe('W1435 — Gate 1 loot', () => {
  test.use({ viewport: { width: 393, height: 852 } });
  const inv = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_inventory') || '{"cards":{}}').cards || {});
  const shadows = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_shadows_v1') || '{}'));
  const souls = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls') || '{}').balance);

  test('the drop table under the boss: the odds, the souls, OWNED once you have it', async ({ page }) => {
    await boot(page, 0);
    await toHome(page);
    await tapTile(page);
    const dt = page.locator('#ct-dt');
    await expect(dt).toBeVisible();
    await expect(dt.locator('.ct-dt-hd')).toContainText('1,500 every kill');
    await expect(dt.locator('.ct-dt-row')).toHaveCount(5);
    await expect(dt.locator('.ct-dt-row.mythic')).toContainText("The Gatewarden’s Helm");
    await expect(dt.locator('.ct-dt-row.mythic .od')).toHaveText('1 in 20');
    await expect(dt.locator('.ct-dt-row.shadow .od')).toHaveText('1 in 4');
    await expect(dt.locator('.ct-dt-row.ultra .od')).toHaveText('1 in 4');
    await expect(dt.locator('.ct-dt-row.ultra .x')).toHaveText('5');
    await expect(dt.locator('.ct-dt-row.bg .od')).toHaveText('1 in 50');
    await expect(dt.locator('.ct-dt-row.title')).toContainText('GOAT');
    await expect(dt.locator('.ct-dt-row.title .od')).toHaveText('0 / 50 kills');
    await expect(dt.locator('.ct-dt-row.title .gem')).toHaveClass(/ttl-p19/);   // W1559 — a goat, not the red diamond
    expect(await dt.locator('.ct-dt-row.title .gem').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('title-icons.webp');
    expect(await page.evaluate(() => (window as any).__coopTower.rates())).toMatchObject({ souls: 1500, helm: 20, shadow: 4, relic: 4, bg: 50, title: 50 });
    // you have the helm and the background: they read OWNED
    await page.evaluate(() => (window as any).__coopTower.restore(['helm', 'bg']));
    await page.locator('#arena-body [data-ct="board"]').click();
    await page.locator('#arena-body [data-ct="tower"]').click();
    await expect(dt.locator('.ct-dt-row.mythic .od')).toHaveText('Owned');
    await expect(dt.locator('.ct-dt-row.mythic')).toHaveClass(/have/);
    await expect(dt.locator('.ct-dt-row.bg .od')).toHaveText('Owned');
    await expect(dt.locator('.ct-dt-row.shadow .od')).toHaveText('1 in 4');
  });

  test('a won end pays its souls and every drop once; the 50th kill earns the title', async ({ page }) => {
    await boot(page, 0);
    const before = await souls(page);
    const end = { won: true, floor: 1, rounds: 14, rewards: { first: false, souls: 1500, xp: 0, tier: 'A', kills: 50,
      loot: [{ kind: 'shadow', id: 'gate_gatewarden' }, { kind: 'helm', id: 'gatewarden_helm' }, { kind: 'bg', id: 'bg-gatewarden' }, { kind: 'relic', id: 'grips_of_the_third_night' },
        { kind: 'relic', id: 'not_a_relic' }, { kind: 'pet', id: 'x' }] } };
    const g = await page.evaluate((e) => (window as any).__coopTower.grant(e, 'ROOMA'), end);
    expect(g.souls).toBe(1500);
    expect(g.kills).toBe(50);
    expect(g.loot.map((x: any) => x.kind + ':' + x.id)).toEqual(['shadow:gate_gatewarden', 'helm:gatewarden_helm', 'bg:bg-gatewarden', 'relic:grips_of_the_third_night']);   // unknown ids dropped
    expect(g.title && g.title.id).toBe('gate_blood_red');
    expect(await souls(page)).toBe(before + 1500);
    const c = await inv(page);
    expect(c.grips_of_the_third_night.count).toBe(1);
    expect(c.gatewarden_helm.count).toBe(1);
    expect(c.gatewarden_helm.upgrade_level).toBe(3);   // every mythic comes fully upgraded
    expect(await page.evaluate(() => (window as any).__coopTower.owned())).toEqual(expect.arrayContaining(['helm', 'bg', 'shadow']));
    expect((await shadows(page)).pending.gate_gatewarden).toBeGreaterThan(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_ct_me_v1') || '{}').clears)).toBe(50);
    // the same room's end again (a reconnect, a second frame): nothing more
    const g2 = await page.evaluate((e) => (window as any).__coopTower.grant(e, 'ROOMA'), end);
    expect(g2.souls).toBe(1500);
    expect(await souls(page)).toBe(before + 1500);
    expect((await inv(page)).grips_of_the_third_night.count).toBe(1);
    // the next kill's relic is a second copy; the helm never comes twice
    await page.evaluate((e) => (window as any).__coopTower.grant(Object.assign({}, e, { rewards: Object.assign({}, e.rewards, { kills: 51 }) }), 'ROOMB'), end);
    const c2 = await inv(page);
    expect(c2.grips_of_the_third_night.count).toBe(2);
    expect(c2.gatewarden_helm.count).toBe(1);
    expect(await souls(page)).toBe(before + 3000);
  });

  test("the helm's reveal names the gate, not the Ascent's summit", async ({ page }) => {
    await boot(page, 0);
    await page.evaluate(() => (window as any).__coopTower.grant({ won: true, floor: 1, rewards: { souls: 1500, kills: 3, loot: [{ kind: 'helm', id: 'gatewarden_helm' }] } }, 'ROOMH'));
    const stage = page.locator('#sigil-bloom-stage');
    await expect(stage.locator('.mega-wordmark-kicker')).toHaveText('GATE 1 BROKEN', { timeout: 15_000 });
    await expect(stage.locator('.rc-source')).toHaveText(/^DEFEATED: THE GATEWARDEN/);
    await expect(stage.locator('.fm-label')).toHaveText('CO-OP GATE 1');
    await expect(stage.locator('.fm-stamp')).toContainText('GATE 1');
    await expect(stage.locator('.fm-copy')).toHaveText('Taken from the gate, with your ally.');
    expect(await stage.innerText()).not.toMatch(/SUMMIT|FLOOR|undefined/);
  });

  test("/me's owned list gives back what a lost save dropped, once", async ({ page }) => {
    await boot(page, 0);
    expect((await page.evaluate(() => (window as any).__coopTower.restore(['helm', 'bg', 'shadow', 'junk']))).sort()).toEqual(['bg', 'helm', 'shadow']);
    expect((await page.evaluate(() => (window as any).__coopTower.restore(['helm', 'bg', 'shadow']))).sort()).toEqual(['bg', 'helm', 'shadow']);
    const c = await inv(page);
    expect(c.gatewarden_helm.count).toBe(1);
    expect(c.gatewarden_helm.upgrade_level).toBe(3);
    expect(Object.keys((await shadows(page)).pending || {})).toEqual(['gate_gatewarden']);
  });

  test('the result screen: DROPS with the kill count; No drop this kill; nothing on a loss', async ({ page }) => {
    await boot(page, 0);
    await page.evaluate(() => (window as any).__coopTower.result({ won: true, rounds: 12, floor: 1, bond: { level: 4, gained: 1 }, rewards: { souls: 1500, xp: 0, tier: 'A', kills: 21,
      loot: [{ kind: 'helm', id: 'gatewarden_helm' }, { kind: 'shadow', id: 'gate_gatewarden' }, { kind: 'relic', id: 'crown_of_eternal_night' }, { kind: 'bg', id: 'bg-gatewarden' }] } }));
    const res = page.locator('#ct-res');
    await expect(res.locator('.ct-drops')).toBeVisible();
    await expect(res.locator('.ct-kc')).toHaveText('Kill 21');
    await expect(res.locator('.ct-drop')).toHaveCount(4);
    await expect(res.locator('.ct-drop.mythic')).toContainText('Mythic');
    await expect(res.locator('.ct-drop.shadow')).toContainText('Shadow of The Gatewarden');
    await expect(res.locator('.ct-drop.ultra')).toContainText('Crown of Eternal Night');
    await expect(res.locator('.ct-drop.bg')).toContainText('Card background');
    await expect(res).toContainText('+1,500');
    await page.evaluate(() => (window as any).__coopTower.result({ won: true, rounds: 12, floor: 1, rewards: { souls: 1500, kills: 22, loot: [] } }));
    await expect(page.locator('#ct-res .ct-nodrop')).toHaveText('No drop this kill.');
    await page.evaluate(() => (window as any).__coopTower.result({ won: false, rounds: 18, floor: 1, rewards: { souls: 0, kills: 0, loot: [] } }));
    await expect(page.locator('#ct-res')).toBeVisible();
    await expect(page.locator('#ct-res .ct-drops')).toHaveCount(0);
  });
});

// W1456 — owner 2026-12-04: invites that closed before the friend could answer; "players currently online"; "Yes hide the
// inactive ones"; "there needs to be a loading screen or something to let the user know that this person is setting up".
test.describe('W1456 — the invite: who is on, the waiting screen, the friend packing', () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test('the picker: in the app now first; a friend away 30+ days is left out; the server list beats the old hint', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => (window as any).__coopTower.me({ ready: ['u1', 'u2', 'u3'], online: ['u3'], recent: ['u1', 'u3'] }));
    await page.evaluate(() => (window as any).__coopTower.picker(1));
    const rows = page.locator('#arena-body .ct-fr');
    await expect(rows).toHaveCount(2);                                   // galilea: not on in 30 days
    await expect(page.locator('#arena-body .ct-grp')).toHaveText(['Friends in the app now', 'Other friends']);
    await expect(rows.nth(0).locator('.nm')).toHaveText('rendell');
    await expect(rows.nth(0).locator('.ct-on')).toHaveCount(1);
    await expect(rows.nth(1).locator('.nm')).toHaveText('julius');
    await expect(rows.nth(1).locator('.ct-on')).toHaveCount(0);          // a fresh rank stamp is not "in the app"
    // no one in the app: no headers
    await page.evaluate(() => (window as any).__coopTower.me({ online: [] }));
    await page.evaluate(() => (window as any).__coopTower.picker(1));
    await expect(page.locator('#arena-body .ct-grp')).toHaveCount(0);
    await expect(rows).toHaveCount(2);
    // everyone away
    await page.evaluate(() => (window as any).__coopTower.me({ recent: [], online: [] }));
    await page.evaluate(() => (window as any).__coopTower.picker(1));
    await expect(rows).toHaveCount(0);
    await expect(page.locator('#arena-body .ct-note')).toHaveText('None of your friends have been on lately.');
  });

  test('the waiting host follows the friend: sent -> their app has it -> looking -> packing, and the time left', async ({ page }) => {
    await boot(page);
    const now = await page.evaluate(() => Date.now());
    const inv = { createdAt: now, expiresAt: now + 15 * 60_000, deliveredAt: null, seenAt: null, packingAt: null };
    await page.evaluate((inv) => (window as any).__coopTower.lobby('julius', 1, inv, false), inv);
    const st = page.locator('#ct-lstat');
    await expect(st.locator('.ct-wait')).toHaveText('Invite sent to julius');
    await expect(st.locator('.ct-wsub')).toHaveText('julius gets a notification.');
    await expect(st.locator('.ct-steps li')).toHaveText(['Sent', 'Seen', 'Packing']);
    await expect(st.locator('.ct-steps li.done')).toHaveText(['Sent']);
    await expect(st.locator('.ct-steps li.cur')).toHaveText(['Seen']);
    await expect(st.locator('.ct-left')).toContainText(/Invite open 1[45]:\d\d/);
    await expect(page.locator('#arena-body .ct-cancel')).toHaveText('Cancel invite');
    const t0 = await st.locator('#ct-left').innerText();
    await page.waitForTimeout(1300);
    expect(await st.locator('#ct-left').innerText()).not.toBe(t0);     // the clock runs
    await page.evaluate((inv) => (window as any).__coopTower.lobby('julius', 1, inv, true), inv);
    await expect(st.locator('.ct-wsub')).toHaveText('julius is in the app now.');
    const on = (o: any) => page.evaluate((v) => (window as any).__coopTower.onState({ code: 'ROOM9', phase: 'lobby', you: 0, floor: 1, invite: v }), Object.assign({}, inv, o));
    await on({ deliveredAt: now + 2000 });
    await expect(st.locator('.ct-wait')).toHaveText("julius's app has your invite");
    await on({ deliveredAt: now + 2000, seenAt: now + 3000 });
    await expect(st.locator('.ct-wait')).toHaveText('julius is looking at your invite');
    await expect(st.locator('.ct-steps li.done')).toHaveText(['Sent', 'Seen']);
    await expect(st.locator('.ct-steps li.cur')).toHaveText(['Packing']);
    await on({ deliveredAt: now + 2000, seenAt: now + 3000, packingAt: now + 6000 });
    await expect(st.locator('.ct-wait')).toHaveText('julius is packing supplies');
    await expect(st.locator('.ct-wsub')).toHaveText('The fight starts when they enter the gate.');
    await expect(st.locator('.ct-steps li.done')).toHaveCount(3);
    await expect(st.locator('.ct-steps li.cur')).toHaveCount(0);
    await expect(page.locator('#ct-pav')).toHaveClass(/near/);
    expect(await page.evaluate(() => (window as any).__coopTower.lobbyMode())).toEqual({ mode: 'waiting', step: 3 });
    // they backed out of packing: back to "looking"
    await on({ deliveredAt: now + 2000, seenAt: now + 3000, packingAt: null });
    await expect(st.locator('.ct-wait')).toHaveText('julius is looking at your invite');
  });

  test("the friend: the card tells the host it is seen; JOIN says packing (with the host's clock); Back says unpacked", async ({ page }) => {
    await boot(page);
    const now = await page.evaluate(() => Date.now());
    await page.evaluate((now) => {
      const w = window as any; w.__said = [];
      w.__coopTower.net.guest = (code: string, status: string) => { w.__said.push(code + ':' + status); return Promise.resolve({ ok: true, phase: 'lobby', hostAlias: 'julius', expiresAt: now + 10 * 60_000 }); };
    }, now);
    await page.evaluate((now) => (window as any).__coopTower.invite({ code: 'ROOM77', floor: 1, fromAlias: 'julius', from: { alias: 'julius' }, createdAt: now - 5 * 60_000 }), now);
    const card = page.locator('#ct-inv');
    await expect(card).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as any).__said)).toEqual(['ROOM77:seen']);
    await page.waitForTimeout(400);
    await card.locator('.ct-inv-join').click();
    await expect(page.locator('#arena-body .ct-pack')).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as any).__said)).toEqual(['ROOM77:seen', 'ROOM77:packing']);
    await expect(page.locator('#arena-body .ct-hostw')).toContainText(/julius is waiting · (10:00|9:5\d)/);
    await page.locator('#arena-body [data-ct="packquit"]').click();
    await expect(page.locator('#ct-hero')).toBeVisible();
    expect(await page.evaluate(() => (window as any).__said)).toEqual(['ROOM77:seen', 'ROOM77:packing', 'ROOM77:unpacked']);
  });

  test('the friend taps JOIN after the host cancelled: told at once, no packing', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => {
      const w = window as any;
      w.__coopTower.net.guest = (_c: string, status: string) => Promise.resolve(status === 'seen' ? { ok: true, phase: 'lobby', hostAlias: 'julius' } : { ok: true, phase: 'cancelled', reason: 'cancelled', hostAlias: 'julius' });
    });
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'ROOM78', floor: 1, fromAlias: 'julius', from: { alias: 'julius' } }));
    await page.waitForTimeout(400);
    await page.locator('#ct-inv .ct-inv-join').click();
    await expect(page.locator('#ct-hero')).toBeVisible();
    await expect(page.locator('.habit-toast').last()).toContainText('julius cancelled the invite.');
    // a card still on screen when the host cancels comes down
    await page.evaluate(() => { (window as any).__coopTower.net.guest = () => Promise.resolve({ ok: true, phase: 'cancelled', reason: 'expired', hostAlias: 'julius' }); });
    await page.evaluate(() => (window as any).__coopTower.invite({ code: 'ROOM79', floor: 1, fromAlias: 'julius', from: { alias: 'julius' } }));
    await expect(page.locator('#ct-inv')).toHaveCount(0);
    await expect(page.locator('.habit-toast').last()).toContainText('The invite ran out of time.');
  });
});
// W1457 — a fight with the solo kit: four moves and Reckoning (the finisher), Dawnbreaker on the Surge bar
function kitView(o: any = {}) {
  const cd = o.cd || {}, L: any = { cleave: 'attack', oathstrike: 'attack', immolate: 'attack', bulwark: 'guard', reckoning: 'attack' };
  const moves: any[] = Object.keys(L).filter((id) => !(cd[id] > 0)).map((id) => ({ id, kind: L[id], cd: 0, targets: L[id] === 'attack' ? ['f0'] : undefined }));
  if (!o.noGuards) moves.push({ id: 'cover', name: 'Cover', kind: 'cover', cd: 2 }, { id: 'hold', name: 'Hold', kind: 'hold', cd: 3 });
  if ((o.surge || 0) >= 1) moves.push({ id: 'ultimate', name: 'Dawnbreaker', kind: 'ultimate', cd: 0, targets: ['f0'] });
  return { code: 'QA', floor: 1, phase: 'active', round: o.round || 3, you: 0, link: 35, linkMax: 100, deadlineMs: 0,
    hunters: [{ id: 'h0', name: 'maximiliana', hp: 150, max: 240, alive: true, cd, status: ST, doom: null, connected: true, bag: ['potion'], down: 0, hold: 0, surge: o.surge || 0, ult: 'Dawnbreaker', ultId: 'dawnbreaker' },
      Object.assign({ id: 'h1', name: 'bartholomew', hp: 200, max: 260, alive: true, cd: {}, status: ST, doom: null, connected: true, bag: [], down: 0, hold: 0, surge: 0.3, ult: 'Feast' }, o.ally || {})],
    foes: [{ id: 'f0', kind: 'main', name: 'The Gatewarden', art: 'assets/arena/boss_g1b.webp', hp: o.bossHp || 1400, max: 2000, alive: true, status: ST, form: 1, forms: 2 }],
    intent: [{ foe: 0, foeId: 'f0', moveId: 'oathstrike', badge: 'STRIKE', name: 'Cut', target: 1 }], moves,
    partner: Object.assign({ round: o.round || 3, picked: false, locked: false, connected: true }, o.partner || {}) };
}
test.describe('W1457 — Dawnbreaker and Reckoning in their places; one guard at a time', () => {
  test.use({ viewport: { width: 393, height: 852 } });
  const render = (page: Page, o: any) => page.evaluate((v) => (window as any).__coopTower.render(v), kitView(o));

  test('the Surge bar is always there; full, it names Dawnbreaker and UNLEASH picks it', async ({ page }) => {
    await boot(page);
    await render(page, { surge: 0.6 });
    const sg = page.locator('.ct-band #ct-surge');
    await expect(sg).toBeVisible();
    await expect(sg.locator('.sv')).toHaveText('60%');
    await expect(sg).not.toHaveClass(/full/);
    await expect(sg).toBeDisabled();
    expect(await sg.locator('.seg i').nth(2).evaluate((el) => (el as HTMLElement).style.width)).toBe('100%');
    expect(parseFloat(await sg.locator('.seg i').nth(3).evaluate((el) => (el as HTMLElement).style.width))).toBe(0);
    await expect(page.locator('#ct-moves [data-mv="ultimate"]')).toHaveCount(0);   // never a card in the grid
    await render(page, { surge: 1 });
    await expect(sg).toHaveClass(/full/);
    await expect(sg.locator('.ult .n')).toHaveText('Dawnbreaker');
    await expect(page.locator('#ct-line')).toHaveText('Your Surge is full. Unleash Dawnbreaker.');
    await expect(page.locator('#ct-moves .ct-lock')).toBeDisabled();
    await sg.click();
    expect((await ct(page)).pick).toEqual({ moveId: 'ultimate', target: undefined });
    await expect(sg).toHaveClass(/sel/);
    await expect(page.locator('#ct-moves .ct-lock')).toBeEnabled();
    await page.locator('#ct-moves [data-mv="cleave"]').click();   // another pick takes it back
    await expect(sg).not.toHaveClass(/sel/);
    expect(await offSide(page)).toEqual([]);
  });

  test('Reckoning is the full-width finisher strip under the 2x2 kit; it ignites at 30% and below', async ({ page }) => {
    await boot(page);
    await render(page, { surge: 0.2 });
    const cards = page.locator('#ct-moves .ct-grid > .ar-bmove');
    await expect(cards).toHaveCount(5);
    const exe = page.locator('#ct-moves .ar-bmove.exe');
    await expect(exe).toHaveAttribute('data-mv', 'reckoning');
    await expect(cards.nth(4)).toHaveClass(/exe/);   // last, after the four
    await expect(exe.locator('.stat .val')).toHaveText('105 ×2');
    await expect(exe.locator('.stat .c')).toHaveText('≤30%');
    await expect(exe).not.toHaveClass(/exe-ready/);
    const w = await page.evaluate(() => { const g = document.querySelector('#ct-moves .ct-grid')!.getBoundingClientRect(), e = document.querySelector('#ct-moves .ar-bmove.exe')!.getBoundingClientRect(), k = document.querySelector('#ct-moves .ct-grid > .ar-bmove')!.getBoundingClientRect(); return [Math.round(e.width - g.width), k.width < g.width * 0.6]; });
    expect(w).toEqual([0, true]);
    await render(page, { surge: 0.2, bossHp: 600 });   // 30%
    await expect(exe).toHaveClass(/exe-ready/);
    await expect(exe.locator('.stat .c')).toHaveText('IGNITED');
    await exe.click();
    expect((await ct(page)).pick.moveId).toBe('reckoning');
    await expect(exe).toHaveClass(/sel/);
    await render(page, { surge: 0.2, bossHp: 600, cd: { reckoning: 2 } });   // resting: greyed, its turns left
    await expect(exe).toHaveClass(/cd/);
    await expect(exe.locator('.stat .c')).toHaveText('2 TURNS');
    await expect(exe).toBeDisabled();
  });

  test('one guard at a time: your ally holds or picked a guard -> yours are greyed and say why; the server refusing a second one', async ({ page }) => {
    await boot(page);
    await render(page, { ally: { hold: 2 } });
    await expect(page.locator('#ct-moves .ct-mcover')).toBeDisabled();
    await expect(page.locator('#ct-moves .ct-mcover .desc')).toHaveText('bartholomew holds');
    await expect(page.locator('#ct-moves .ct-mhold')).toBeDisabled();
    await render(page, { partner: { picked: true, guard: 'cover' } });
    await expect(page.locator('#ct-partner')).toContainText('Picked Cover');
    await expect(page.locator('#ct-moves .ct-mcover .desc')).toHaveText('bartholomew covers you');
    await expect(page.locator('#ct-moves .ct-mhold')).toBeDisabled();
    await render(page, {});   // free again
    await expect(page.locator('#ct-moves .ct-mcover')).toBeEnabled();
    await expect(page.locator('#ct-moves .ct-mcover .tag')).toHaveText('COVER');   // the call is on your ally: Cover is the answer again
    await expect(page.locator('#ct-partner')).toContainText('Choosing');
    await page.locator('#ct-moves [data-mv="hold"]').click();
    await page.evaluate(() => (window as any).__coopTower.message({ type: 'error', code: 'PARTNER_GUARDS', round: 3 }));
    await expect(page.locator('#ct-line')).toHaveText('bartholomew is already guarding you.');
    expect((await ct(page)).pick).toBeNull();
    await expect(page.locator('#ct-moves .ct-mhold')).toBeDisabled();
  });

  test('an ally out or down reads Out / Down, never Choosing', async ({ page }) => {
    await boot(page);
    await render(page, { noGuards: true, ally: { hp: 0, alive: false, out: true } });
    await expect(page.locator('#ct-partner')).toHaveText('bartholomewOut');
    await render(page, { noGuards: true, ally: { hp: 0, alive: false, down: 2 } });
    await expect(page.locator('#ct-partner')).toHaveText('bartholomewDown · 2 rounds to lift');
    await expect(page.locator('#ct-moves .ct-mcover, #ct-moves .ct-mhold')).toHaveCount(0);
    expect(await page.locator('#ct-partner b').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});
