/**
 * Awakened — Ascent floor 104, the Alchemist (W1525 engine stage, W1526 the script on the screen). No rewards yet.
 *
 * Pinned here:
 *   - floor 104 opens once floor 103 is beaten: the tower then leads with it; the matchup says THREE VIALS and CHALLENGE;
 *   - Act I: three plates (the Alchemist and his two Brutes); the Alchemist is the key: when he falls the Brutes collapse
 *     and Act II is one foe (the Venom Form) on a fresh bar;
 *   - a vial waits at the start of an act's second turn: three sealed vials, one tap, it lands at once;
 *   - Act II: the seal at 50% stops the blow and becomes the Many-Armed Form (plate and portrait change);
 *   - Act III: at 0 he rises as the Last Vial Form on a FRESH bar; your health is not refilled;
 *   - beating him: FLOOR CLEARED, "Floor 104 Conquered", the clear kept in beyondCleared (104), never rated; no title, no
 *     ultimate (rewards come in a later stage), and the Highest Floor board never hears more than 103 (the server's cap);
 *   - W1526: every line he says is its own box and nothing moves on until a tap (no round runs, the moves cannot be
 *     reached); the intro card waits for a tap and carries no lines; the first attempt gets his three intro lines, every
 *     later one (counted at the start, so leaving early counts) one line; the act cards; an act change says its lines in
 *     order around its card; the vial offer box comes before the picker; after a pick all three contents show, then his
 *     answer and what it did; his last words before the result.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, beyond: number) {
  await page.addInitScript((beyond) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__f104')) return; sessionStorage.setItem('__f104', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, beyond);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const DLG = B + ' .dlg';
const sess = (page: Page, fn: string) => page.evaluate(fn);
const MOVES = B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]';
const tapMove = (page: Page) => page.locator(MOVES).first().click();
const openTower = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
const startFight = async (page: Page) => {
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="104"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await expect(page.locator(B + ' .pkb2-intro .kick')).toHaveText(/FLOOR 104 · THREE VIALS/);
};
const attempts = (page: Page) => page.evaluate(() => localStorage.getItem('hb_alch_attempts_v1'));
const INTRO = ['So you are the one breaking my work.', 'The Architect built this tower. I filled it.', 'Meet my finest. They were men, once.'];
// the box (not a card) and its line: the whole line is in the box from the start (the part still to come is hidden)
const boxLine = (page: Page) => page.locator(DLG + ':not(.is-card) .dlg-box .dlg-line');
const cardText = async (page: Page) => 'CARD ' + [await page.locator(DLG + ' .dlg-num').textContent(), await page.locator(DLG + ' .dlg-title').textContent(), await page.locator(DLG + ' .dlg-tip').textContent()].join('|');
// one box: past its tap guard, finish the line if it is still typing, then go on
const nextBox = async (page: Page) => {
  await page.waitForTimeout(180);
  if (!(await page.locator(DLG + '.ready').count())) await page.locator(DLG).click();
  await page.locator(DLG).click();
};
// whatever comes next: control, a box, the vials, CONTINUE (W1501) or the result
const waitAny = (page: Page) => Promise.race([
  page.locator(MOVES).first().waitFor({ timeout: 30_000 }),
  page.locator(DLG).waitFor({ timeout: 30_000 }),
  page.locator(B + ' .alch-vials:not(.picked) .alch-vial').first().waitFor({ timeout: 30_000 }),
  page.locator(B + ' [data-ar="next"]').waitFor({ timeout: 30_000 }),
  page.locator(B + ' .pkb2-result').waitFor({ timeout: 30_000 }),
]).catch(() => {});
// control back: tap through every box (logged) and drink any vial offered on the way (the first one)
const LOG: string[] = [];
const settle = async (page: Page) => {
  for (let i = 0; i < 40; i++) {
    await waitAny(page);
    if (await page.locator(DLG).count()) {
      LOG.push((await page.locator(DLG + '.is-card').count()) ? await cardText(page) : ((await boxLine(page).textContent()) || ''));
      await nextBox(page);
      await page.waitForTimeout(220);
      continue;
    }
    if (await page.locator(B + ' .alch-vials:not(.picked) .alch-vial').count()) {
      LOG.push('VIALS');
      await page.waitForTimeout(200);
      await page.locator(B + ' .alch-vials .alch-vial').first().click();
      continue;
    }
    return;
  }
};
// three entries in a row, somewhere in the log
const inOrder = (log: string[], seq: (string | RegExp)[]) => log.some((_, k) => seq.every((x, j) => typeof x === 'string' ? log[k + j] === x : x.test(log[k + j] || '')));
// every foe hits for 1 (the flail and the venom are shares of your health: set it again before each tap)
const calm = (page: Page, hp = 1) => sess(page, `(() => { const s = Arena._live.sess(); s.m.bot.attack = 1; (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack = 1; });
  s.pHP = Math.round(s.pMax * ${hp}); s.pS.stun = 0; Arena._live.paint(); })()`);
// the loaded foe just over a mark (or at 1 HP), nothing up, and one big blow for this tap only
const blow = async (page: Page, frac: number) => {
  await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
    s.__atk = s.m.player.attack; s.m.player.attack *= 50; Arena._live.paint(); })()`);
  await tapMove(page);
  await sess(page, `(() => { const s = Arena._live.sess(); if (s.__atk) { s.m.player.attack = s.__atk; delete s.__atk; } })()`);
};
const A = (page: Page) => sess(page, 'JSON.stringify((({ _alch: a, _duo, _jugg, bHP, bMax, pHP, pMax, _vialLog, turn }) => ({ act: a.act, duo: !!_duo, stage: _jugg ? _jugg.stage : 0, bHP, bMax, pHP, pMax, vials: (_vialLog || []).length, turn }))(Arena._live.sess()))').then((x) => JSON.parse(x as string));
// while a box is up the fight waits: the moves are locked and under the box's layer, and no round runs
const assertPaused = async (page: Page) => {
  const turn = (await A(page)).turn;
  await expect(page.locator(MOVES)).toHaveCount(0);
  const top = await page.evaluate(() => { const m = document.querySelector('#pkb-moves') as HTMLElement; const r = m.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 4, r.top + r.height / 3) as HTMLElement; return !!(e && e.closest('.dlg')); });
  expect(top).toBe(true);
  await page.waitForTimeout(1200);
  expect((await A(page)).turn).toBe(turn);
  expect(await page.locator(DLG).count()).toBe(1);   // it did not move on by itself
};

test('W1525 — floor 104 waits for floor 103: the tower leads with 103 until it is beaten', async ({ page }) => {
  await boot(page, 102);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('BEYOND THE SUMMIT · FLOOR 103');
  const locked = await sess(page, 'JSON.stringify([Arena.floorInfo(104).locked, Arena.floorInfo(103).locked, Arena.floorInfo(104).isAlch])');
  expect(JSON.parse(locked as string)).toEqual([true, false, true]);
});

test('W1525 · W1526 — floor 104: three acts, his script one box at a time, the vials, a fresh bar for him only; no rewards yet', async ({ page }) => {
  test.setTimeout(300_000);
  LOG.length = 0;
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 103);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('BEYOND THE SUMMIT · FLOOR 104');
  await expect(page.locator(B + ' #tw-hero .tw-fname')).toHaveText('The Alchemist');
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="104"]').click();
  await expect(page.locator(B + ' .mx-ribbon')).toHaveText('FLOOR 104 · THREE VIALS');
  await expect(page.locator(B + ' [data-ar="introgo"]')).toContainText('CHALLENGE');
  await expect(page.locator(B + ' .mx')).toContainText('Win: the top of the tower');   // no title in this stage
  await page.locator(B + ' [data-ar="introgo"]').click();

  // the intro card: his name and the floor, no lines on it; it waits for the tap; this attempt is counted already
  await expect(page.locator(B + ' .pkb2-intro .kick')).toHaveText(/FLOOR 104 · THREE VIALS/);
  await expect(page.locator(B + ' .pkb2-intro .ttl')).toHaveText('The Alchemist');
  await expect(page.locator(B + ' .pkb2-intro .quote')).toHaveCount(0);
  await expect(page.locator(B + ' .pkb2-intro .alch-tip')).toHaveCount(0);
  expect(await attempts(page)).toBe('1');
  await page.waitForTimeout(4200);
  await expect(page.locator(B + ' .pkb2-intro')).toHaveCount(1);
  await page.locator(B + ' .pkb2-intro').click();

  // his three intro lines, each in its own box: it types in, a tap shows it whole, the next tap goes on
  await expect(boxLine(page)).toHaveText(INTRO[0]);
  await expect(page.locator(DLG + ' .dlg-name')).toHaveText('The Alchemist');
  await expect(page.locator(DLG + ':not(.ready)')).toHaveCount(1);   // still typing
  await page.waitForTimeout(200);
  await page.locator(DLG).click();
  await expect(page.locator(DLG + '.ready')).toHaveCount(1);
  await expect(boxLine(page)).toHaveText(INTRO[0]);                  // the first tap only finished the line
  await assertPaused(page);
  await page.locator(DLG).click();
  await expect(boxLine(page)).toHaveText(INTRO[1]);
  await page.locator(DLG + '.ready').waitFor();
  await page.waitForTimeout(1500);
  await expect(boxLine(page)).toHaveText(INTRO[1]);                  // nothing moves on without a tap
  await nextBox(page);
  await expect(boxLine(page)).toHaveText(INTRO[2]);
  await nextBox(page);
  // the Act I card and its tip, then the fight
  await expect(page.locator(DLG + '.is-card .dlg-num')).toHaveText('Act I');
  await expect(page.locator(DLG + '.is-card .dlg-title')).toHaveText('The Maker');
  await expect(page.locator(DLG + '.is-card .dlg-tip')).toHaveText('Bring down the Alchemist to end the act. His Brutes will guard him.');
  await expect(page.locator(MOVES)).toHaveCount(0);
  await nextBox(page);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  await calm(page);

  // Act I: three plates, the Alchemist first
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate')).toHaveCount(3);
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate .nm').first()).toHaveText('The Alchemist');
  expect((await A(page)).act).toBe(1);

  // turn 1; the round's lines, then his offer (its own box, before any vial shows); the fight waits on each box
  await tapMove(page);
  let offered = false, paused = false;
  for (let i = 0; i < 6 && !offered; i++) {
    await page.locator(DLG).waitFor({ timeout: 30_000 });
    const t = (await boxLine(page).textContent()) || '';
    LOG.push(t);
    if (t === 'Let us run an experiment. Pick one.') {
      offered = true;
      await expect(page.locator(B + ' .alch-vials')).toHaveCount(0);
      expect(await sess(page, 'Arena.vialPending(Arena._live.sess())')).toBe(true);
    }
    if (!paused) { paused = true; await page.locator(DLG + '.ready').waitFor(); await assertPaused(page); }
    await nextBox(page);
    await page.waitForTimeout(220);
  }
  expect(offered).toBe(true);

  // the picker: three identical sealed vials under "One cures. Two curse.", his offer still in the box
  await expect(page.locator(B + ' .alch-vials .alch-vial')).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator(B + ' .alch-vials .av-h')).toHaveText('One cures. Two curse.');
  await expect(page.locator(B + ' .alch-vials .dlg-box .dlg-line')).toHaveText('Let us run an experiment. Pick one.');
  expect((await page.locator(B + ' .alch-vial .av-lbl').allTextContents()).join('')).toBe('');
  await expect(page.locator(MOVES)).toHaveCount(0);
  const turn = (await A(page)).turn;
  await page.waitForTimeout(200);
  await page.locator(B + ' .alch-vials .alch-vial').nth(1).click();
  // it breaks; then all three show what they held (one cures, two curse)
  await expect(page.locator(B + ' .alch-vial.is-picked.broke')).toHaveCount(1, { timeout: 5_000 });
  await expect(page.locator(B + ' .alch-vials.seen')).toHaveCount(1, { timeout: 10_000 });
  const kinds = await page.locator(B + ' .alch-vial .av-lbl').allTextContents();
  expect(kinds.slice().sort()).toEqual(['ELIXIR', 'ROT', 'VENOM']);
  const picked = kinds[1];
  expect(JSON.parse(await sess(page, 'JSON.stringify(Arena._live.sess()._vialLog)') as string)[0].kind.toUpperCase()).toBe(picked);
  // his answer, and under it what it did
  const ANS: Record<string, [string, string, RegExp]> = {
    ELIXIR: ['Hm. Lucky.', 'Healed 25% · Your hits land 20% harder for 3 turns', /ATK\+/],
    VENOM: ['Ah. That one burns.', "Venom for 3 turns · It can't be cleansed", /VENOM/],
    ROT: ['Feel your strength leave you?', 'Your hits land 20% weaker for 3 turns', /ATK−/],
  };
  await expect(boxLine(page)).toHaveText(ANS[picked][0], { timeout: 10_000 });
  await page.locator(DLG + '.ready').waitFor();
  await expect(page.locator(DLG + ' .dlg-note')).toHaveText(ANS[picked][1]);
  await expect(page.locator(B + ' .alch-vials')).toHaveCount(1);     // the picker stays until the answer is tapped
  await nextBox(page);
  await expect(page.locator(B + ' .alch-vials')).toHaveCount(0);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  expect(await sess(page, 'Arena.vialPending(Arena._live.sess())')).toBe(false);
  expect((await A(page)).turn).toBe(turn);   // no round was spent
  expect((await A(page)).vials).toBe(1);
  await expect(page.locator(B + ' #pkb-chips-p')).toContainText(ANS[picked][2]);
  await calm(page);

  // the key member: the Alchemist falls, the Brutes collapse, Act II is one foe on a fresh bar
  for (let i = 0; i < 6 && (await A(page)).act === 1; i++) { await blow(page, 0); await settle(page); await calm(page); }
  const a2 = await A(page);
  expect([a2.act, a2.duo, a2.stage]).toEqual([2, false, 1]);
  await expect(page.locator(B + ' .pkb2-duoplates')).toHaveCount(0);
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('VENOM FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_2\.webp/);

  // Act II: the seal at 50% stops the blow and becomes the Many-Armed Form
  for (let i = 0; i < 6 && (await A(page)).stage === 1; i++) { await blow(page, 0.5); await settle(page); await calm(page); }
  const s2 = await A(page);
  expect(s2.stage).toBe(2);
  expect(Math.abs(s2.bHP - s2.bMax * 0.5)).toBeLessThan(1e-6);
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('MANY-ARMED FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_3\.webp/);

  // Act III: at 0 he rises on a fresh bar; your health is not refilled
  for (let i = 0; i < 6 && (await A(page)).act === 2; i++) { await calm(page, 0.5); await blow(page, 0); await settle(page); }
  const a3 = await A(page);
  expect(a3.act).toBe(3);
  expect(a3.bHP).toBe(a3.bMax);
  expect(a3.pHP).toBeLessThanOrEqual(Math.round(a3.pMax * 0.5));
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('LAST VIAL FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_4\.webp/);
  await calm(page);

  // he falls: the top of the tower, kept in beyondCleared; no title, no ultimate; the board never hears more than 103
  await page.evaluate(() => { const w = window as any; w.__lbSent = []; w.Auth.submitLeaderboardSnapshot = async (m: string, v: number) => { w.__lbSent.push([m, v]); return { ok: true, metric: m, current_value: Math.min(v, 100), best_value: Math.min(v, 100), best_beyond: v > 100 ? v : 0 }; }; });
  for (let i = 0; i < 8 && !(await page.locator(B + ' .pkb2-result').count()); i++) {
    if (await page.locator(B + ' [data-ar="next"]').count()) { LOG.push('NEXT'); await page.locator(B + ' [data-ar="next"]').click(); continue; }   // W1501 — the KO waits for CONTINUE
    await blow(page, 0);
    await settle(page);
    if (!(await page.locator(B + ' .pkb2-result').count()) && !(await page.locator(B + ' [data-ar="next"]').count())) await calm(page);
  }
  await expect(page.locator(B + ' .pkb2-result')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(B + ' .pkb2-result')).toContainText('FLOOR CLEARED');
  await expect(page.locator(B + ' .pkb2-result')).toContainText('The Alchemist falls');
  await expect(page.locator(B + ' .pkb2-result .alch-card')).toHaveText('Floor 104 Conquered');
  await expect(page.locator(B + ' .pkb2-result')).not.toContainText('NEW TITLE');
  await expect(page.locator(B + ' .pkb2-result')).not.toContainText('NEW ULTIMATE');
  const st = JSON.parse(await page.evaluate(() => localStorage.getItem('hb_arena_v2') || '{}'));
  expect([st.highestCleared, st.beyondCleared, st.wins]).toEqual([100, 104, 100]);

  // the script, in order: each act change says its lines around its card; his last words come before the result
  const log = LOG.slice();
  expect(inOrder(log, ['Not yet. I saved three for myself.', 'CARD Act II|The First Vial|', 'Oh... that is better.'])).toBe(true);
  expect(inOrder(log, ['More. I need more.', 'CARD |The Second Vial|', 'Six hands. Six times the work.'])).toBe(true);
  expect(inOrder(log, ['You thought I would leave one unused?', 'This one, I made for you.', 'CARD Act III|The Last Vial|His health is full again. Yours is not.'])).toBe(true);
  expect(inOrder(log, ['The Architect... will not be so kind.', 'NEXT'])).toBe(true);
  expect(log.filter((x) => x === 'You would strike the maker? Bold.').length).toBe(1);
  expect(log.filter((x) => x === 'Drink it in.').length).toBeLessThanOrEqual(1);   // The Last Vial's line: the first time only
  expect(log.filter((x) => /^Again\. Let us run an experiment\. Pick one\.$/.test(x)).length).toBe(1);   // Act II's vial
  expect(log.indexOf('VIALS')).toBeGreaterThan(log.indexOf('Again. Let us run an experiment. Pick one.'));   // the offer before the picker
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => ((window as any).__lbSent || []).some((x: [string, number]) => x[0] === 'floor_best' && x[1] > 103))).toBe(false);
  expect(errs).toEqual([]);
});

test('W1526 — floor 104: a later attempt opens on one line, and an attempt left early still counts', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page, 103);
  await openTower(page);
  await startFight(page);
  expect(await attempts(page)).toBe('1');
  await page.locator(B + ' .pkb2-intro').click();
  await expect(boxLine(page)).toHaveText(INTRO[0]);
  // leave in the middle of his first line (the app closes), then come back (with reduced motion: whole lines at once)
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
  await openTower(page);
  await startFight(page);
  expect(await attempts(page)).toBe('2');
  await page.locator(B + ' .pkb2-intro').click();
  await page.locator(DLG).waitFor();
  expect(await page.evaluate(() => (document.querySelector('#arena-body .dlg') as HTMLElement).classList.contains('ready'))).toBe(true);   // no typing under reduced motion
  await expect(boxLine(page)).toHaveText('Back for another dose?');
  await nextBox(page);
  await expect(page.locator(DLG + '.is-card .dlg-title')).toHaveText('The Maker');   // straight to the Act I card
  await nextBox(page);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
});

test('W1526 — floor 104: his line when he wins, then the result', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page, 103);
  await openTower(page);
  await startFight(page);
  await page.locator(B + ' .pkb2-intro').click();
  LOG.length = 0;
  await settle(page);
  await sess(page, `(() => { const s = Arena._live.sess(); s.pHP = 1; s.pS.mods = []; s.pS.guard = 0; s.pS.dodge = 0;
    (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack *= 50; }); s.m.bot.attack *= 50; Arena._live.paint(); })()`);
  for (let i = 0; i < 4 && !(await page.locator(B + ' [data-ar="next"]').count()); i++) { await tapMove(page); await settle(page); }
  expect(LOG).toContain('A fine specimen. I will keep what is left.');
  await page.locator(B + ' [data-ar="next"]').click();
  await expect(page.locator(B + ' .pkb2-result .alch-card')).toHaveText('The Alchemist Endures', { timeout: 30_000 });
});
