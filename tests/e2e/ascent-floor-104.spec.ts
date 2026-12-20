/**
 * Awakened — Ascent floor 104, the Alchemist (W1525 engine stage, W1526 the script on the screen). No rewards yet.
 *
 * Pinned here:
 *   - floor 104 opens once floor 103 is beaten: the tower then leads with it; the matchup says THREE VIALS and CHALLENGE;
 *   - Act I: three plates (the Alchemist and his two Brutes); the Alchemist is the key: when he falls Act II is one foe
 *     (the Venom Form) on a fresh bar;
 *   - W1537 (owner 2026-12-11: "the brutes must be killed first before the alchemist"): while a Brute stands he cannot be
 *     picked (his spot and plate read GUARDED; a tap shakes him and says why) or hurt; the fight opens on a Brute; one Brute
 *     down moves you to the other; both down, he is the target, and his fall says "The Alchemist falls." and opens Act II;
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
 *   - W1527: the scenes between the lines: the Brutes crumble (W1537: each at its own fall, before him); A (the first vial: Venom Form), B (the second:
 *     Many-Armed), C (the last: the dark, his two lines over it, his bar refilled, yours not) and the cracking at the
 *     end; each ends in its act's state, a tap past its first 300 ms jumps there, reduced motion plays the crossfades,
 *     and nothing of a scene (nodes or timers) is left after the fight or after EXIT in the middle of one; the Act I
 *     layout (the Alchemist in front and largest, the Brutes behind him, clear of you, their badges apart).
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
  // W1529 — the line can finish between the check and that tap (floor 104's rigs make a headless page slower), and
  // then that tap already went on: the box is leaving, and a second tap has nothing to land on
  if (await page.locator(DLG + ':not(.bye)').count()) await page.locator(DLG + ':not(.bye)').click({ timeout: 4_000 }).catch(() => {});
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
  await expect(page.locator(B + ' .mx')).toContainText('Win: the title HIM. or HER.');   // W1532 — the pair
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
  await expect(page.locator(DLG + '.is-card .dlg-tip')).toHaveText('Bring down his Brutes first. While they stand, he can\'t be touched.');   // W1537
  await expect(page.locator(MOVES)).toHaveCount(0);
  await nextBox(page);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  await calm(page);

  // Act I: three plates, the Alchemist first; W1537 — the fight opens on a Brute (the Hitter), he is GUARDED
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate')).toHaveCount(3);
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate .nm').first()).toHaveText('The Alchemist');
  expect((await A(page)).act).toBe(1);
  expect(await sess(page, 'Arena._live.sess().target')).toBe(1);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="1"]')).toHaveClass(/\btgt\b/);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="0"]')).toHaveClass(/\bwalled\b/);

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

  // W1537 — the Brutes first (each blow takes the target down), then the key member: Act II is one foe on a fresh bar (20 tries: he dodges, mends and blinds, and a run of misses used up 8)
  for (let i = 0; i < 20 && (await A(page)).act === 1; i++) { await blow(page, 0); await settle(page); await calm(page); }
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

  // he falls: the top of the tower, kept in beyondCleared; the title pair HIM. / HER. (W1532), no ultimate; the board hears 104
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
  await expect(page.locator(B + ' .pkb2-result')).toContainText('NEW TITLE');   // W1532 — one row for the pair
  await expect(page.locator(B + ' .pkb2-result')).toContainText('HIM. or HER.');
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
  expect(log.indexOf('The Alchemist falls.')).toBeGreaterThan(-1);   // W1537 — the narrator, then his line (a first hit's line can come between)
  expect(log.indexOf('The Alchemist falls.')).toBeLessThan(log.indexOf('Not yet. I saved three for myself.'));
  expect(log.filter((x) => x === 'Drink it in.').length).toBeLessThanOrEqual(1);   // The Last Vial's line: the first time only
  expect(log.filter((x) => /^Again\. Let us run an experiment\. Pick one\.$/.test(x)).length).toBe(1);   // Act II's vial
  expect(log.indexOf('VIALS')).toBeGreaterThan(log.indexOf('Again. Let us run an experiment. Pick one.'));   // the offer before the picker
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => ((window as any).__lbSent || []).some((x: [string, number]) => x[0] === 'floor_best' && x[1] === 104))).toBe(true);   // W1532
  // W1532 — the row opens the titles: both halves are there to wear, and the hunter wears one
  await page.locator(B + ' .pkb2-result [data-ar="titles"]').click();
  const r104 = page.locator('#arena-overlay .tm-row').filter({ has: page.locator('.at', { hasText: /^F104$/ }) });
  await expect(r104).toHaveCount(2);
  expect(await r104.locator('.nm').allTextContents()).toEqual(['HIM.', 'HER.']);
  await r104.nth(1).click();
  await expect(page.locator('#arena-overlay .tm-row--worn .nm')).toHaveText('HER.');
  expect(await page.evaluate(() => localStorage.getItem('hb_arena_title'))).toBe('beyond_her');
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

// ─── W1537 — the wall: his Brutes first ───────────────────────────────────────────────────────────────────────────
test('W1537 — floor 104: his Brutes first; while one stands the Alchemist cannot be picked or hurt; both down he can, and his fall opens Act II', async ({ page }) => {
  test.setTimeout(240_000);
  LOG.length = 0;
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 103);
  await openTower(page);
  await startFight(page);
  await page.locator(B + ' .pkb2-intro').click();
  await settle(page);
  expect(LOG).toContain('CARD Act I|The Maker|Bring down his Brutes first. While they stand, he can\'t be touched.');   // the new tip
  await calm(page);
  const T = () => sess(page, 'JSON.stringify((({ target, _fi, foes, bHP }) => ({ target, hp: foes.map((x, i) => (i === _fi ? bHP : x.bHP)), dead: foes.map((x) => !!x.dead) }))(Arena._live.sess()))').then((x) => JSON.parse(x as string));
  const AL = B + ' .pkb-spot.duo[data-fi="0"]', ALP = B + ' .pkb-plate.duo[data-fi="0"]';
  // the default target is a Brute (the Hitter); he reads as guarded, on the stage and on his plate
  let t = await T();
  expect(t.target).toBe(1);
  const hp0 = t.hp[0];
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="1"]')).toHaveClass(/\btgt\b/);
  await expect(page.locator(AL)).toHaveClass(/\bwalled\b/);
  await expect(page.locator(ALP)).toHaveClass(/\bwalled\b/);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#arena-body .pkb-plate.duo[data-fi="0"] .pkb2-bname') as Element, '::after').content)).toBe('"GUARDED"');
  // a tap on his plate, then on him: not picked; he shakes and the line says why
  await page.locator(ALP).click();
  await expect(page.locator(ALP)).toHaveClass(/\bnope\b/);
  await expect(page.locator(B + ' #pkb-text-line')).toHaveText('His Brutes guard him. Bring them down first.');
  await page.locator(AL).dispatchEvent('click');
  t = await T();
  expect(t.target).toBe(1);
  await expect(page.locator(ALP)).not.toHaveClass(/\btgt\b/);
  await expect(page.locator(AL)).not.toHaveClass(/\btgt\b/);
  expect(await sess(page, 'Arena._battle.target(Arena._live.sess(), 0)')).toBe(false);   // the engine refuses him too
  // a round with him asked for as the target: the blow goes to the Brute, he is untouched
  await sess(page, '(() => { const s = Arena._live.sess(); s.__atk = s.m.player.attack; s.m.player.attack *= 3; })()');
  await sess(page, 'Arena._battle.target(Arena._live.sess(), 0)');
  await tapMove(page);
  await sess(page, '(() => { const s = Arena._live.sess(); if (s.__atk) { s.m.player.attack = s.__atk; delete s.__atk; } })()');
  await settle(page);
  await calm(page);
  expect((await T()).hp[0]).toBe(hp0);
  // the Hitter down: you move to the Shield, never to him; he is still guarded and whole
  for (let i = 0; i < 6 && !(await T()).dead[1]; i++) { await blow(page, 0); await settle(page); await calm(page); }
  t = await T();
  expect([t.dead, t.target, t.hp[0]]).toEqual([[false, true, false], 2, hp0]);
  await expect(page.locator(AL)).toHaveClass(/\bwalled\b/);
  expect(LOG).toContain('Wasteful. I will make another.');
  // the Shield down: the wall is gone and he is the target
  for (let i = 0; i < 6 && !(await T()).dead[2]; i++) { await blow(page, 0); await settle(page); await calm(page); }
  t = await T();
  expect([t.dead, t.target]).toEqual([[false, true, true], 0]);
  expect(LOG).toContain('Fine. I will do it myself.');
  expect((await A(page)).act).toBe(1);                                                        // a Brute's fall never ends the act
  await expect(page.locator(AL)).not.toHaveClass(/\bwalled\b/);
  await expect(page.locator(ALP)).not.toHaveClass(/\bwalled\b/);
  await expect(page.locator(ALP)).toHaveClass(/\btgt\b/);
  expect(await sess(page, 'Arena._battle.target(Arena._live.sess(), 0)')).toBe(true);
  // his fall: the narrator says it plainly, then his line, and Act II is one foe on a fresh bar
  for (let i = 0; i < 6 && (await A(page)).act === 1; i++) { await blow(page, 0); await settle(page); await calm(page); }
  const a2 = await A(page);
  expect([a2.act, a2.duo, a2.bHP]).toEqual([2, false, a2.bMax]);
  expect(LOG.indexOf('The Alchemist falls.')).toBeGreaterThan(-1);   // the narrator, then his line (his first-hit line can come between)
  expect(LOG.indexOf('The Alchemist falls.')).toBeLessThan(LOG.indexOf('Not yet. I saved three for myself.'));
  expect(LOG).not.toContain('The Alchemist falls. His Brutes collapse with him.');
  expect(LOG.filter((x) => x === 'You would strike the maker? Bold.').length).toBe(1);
  expect(errs).toEqual([]);
});

// ─── W1527 — the scenes ─────────────────────────────────────────────────────────────────────────────────────────────
const CINE = B + ' .alch-cine';
const cine = (page: Page) => sess(page, 'JSON.stringify(Arena._live.cine())').then((x) => JSON.parse(x as string));
// tap through boxes and vials until the scene of this kind is up (true), or control comes back (false)
const toScene = async (page: Page, kind: string) => {
  for (let i = 0; i < 40; i++) {
    await Promise.race([waitAny(page), page.locator(CINE + '.k-' + kind).waitFor({ timeout: 30_000 }).catch(() => {})]);
    if (await page.locator(CINE + '.k-' + kind).count()) return true;
    if (await page.locator(DLG).count()) { LOG.push((await page.locator(DLG + '.is-card').count()) ? await cardText(page) : ((await boxLine(page).textContent()) || '')); await nextBox(page); await page.waitForTimeout(150); continue; }
    if (await page.locator(B + ' .alch-vials:not(.picked) .alch-vial').count()) { await page.waitForTimeout(200); await page.locator(B + ' .alch-vials .alch-vial').first().click(); continue; }
    if (await page.locator(CINE).count()) { await page.waitForTimeout(150); continue; }   // another scene still playing
    return false;
  }
  return false;
};
const toAct1 = async (page: Page) => {
  await boot(page, 103);
  await openTower(page);
  await startFight(page);
  await page.locator(B + ' .pkb2-intro').click();
  await settle(page);
  await calm(page);
};
// a blow, again until the scene of this kind is up
const blowTo = async (page: Page, frac: number, kind: string, hp = 1) => {
  for (let i = 0; i < 10; i++) {   // W1537 — Act I is three kills now (the Brutes first), and a blow can miss
    await calm(page, hp);
    await blow(page, frac);
    await page.locator(MOVES).first().waitFor({ state: 'detached', timeout: 3_000 }).catch(() => {});   // the round has begun
    if (await toScene(page, kind)) return;
  }
  throw new Error('no scene ' + kind);
};
const tag = (page: Page) => page.locator(B + ' #pkb-plate-b .pkb2-tag');
const art = (page: Page) => page.locator(B + ' #pkb-spot-b .spr img');

test.describe('W1527 — floor 104 scenes', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Act I: the Alchemist in front and largest, the Brutes behind him and clear of you, the badges apart; the matchup shows all three', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 103);
    await openTower(page);
    await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="104"]').click();
    await expect(page.locator(B + ' .mx-portrait.foe.alch .mx-alch img')).toHaveCount(3);
    await expect(page.locator(B + ' .mx-portrait.foe.alch .mx-alch img.m')).toHaveAttribute('src', /boss_104\.webp/);
    await page.locator(B + ' [data-ar="introgo"]').click();
    await page.locator(B + ' .pkb2-intro').click();
    await settle(page);
    await page.waitForTimeout(700);
    const g = JSON.parse(await page.evaluate(() => {
      const drawn = (spot: Element | null) => { const im = spot && spot.querySelector('.spr img') as HTMLImageElement; if (!im || !im.naturalWidth) return null; const b = im.getBoundingClientRect(); const a = im.naturalWidth / im.naturalHeight; let w = b.width, h = b.height; if (w / h > a) w = h * a; else h = w / a; return { x: b.left + (b.width - w) / 2, y: b.bottom - h, w, h }; };
      const R = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
      return JSON.stringify({
        you: drawn(document.querySelector('#arena-body .pkb-spot.you')),
        foes: [0, 1, 2].map((i) => drawn(document.querySelector('#arena-body .pkb-spot.duo[data-fi="' + i + '"]'))),
        badges: Array.from(document.querySelectorAll('#arena-body .pkb2-intent:not(.hidden)')).map(R),
        exit: R(document.getElementById('arena-close') as Element), vw: innerWidth, vh: innerHeight,
      });
    }) as string);
    type Box = { x: number; y: number; w: number; h: number };
    const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const [al, h1, h2] = g.foes as Box[];
    expect(al && h1 && h2).toBeTruthy();
    for (const f of [al, h1, h2]) expect(f.x + f.w).toBeGreaterThan(0);                        // all three on the screen
    expect(al.w * al.h).toBeGreaterThan(h1.w * h1.h);                                          // he is the largest
    expect(al.w * al.h).toBeGreaterThan(h2.w * h2.h);
    expect(h1.y).toBeLessThan(al.y); expect(h2.y).toBeLessThan(al.y);                          // the Brutes stand behind (higher)
    for (const f of [al, h1, h2]) expect(hit(f, g.you)).toBe(false);                           // none over you
    expect(g.badges.length).toBe(3);
    for (const b of g.badges as Box[]) {
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(g.vw); expect(b.y + b.h).toBeLessThanOrEqual(g.vh);
      expect(hit(b, g.exit)).toBe(false);
    }
    const bs = g.badges as Box[];
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) expect(hit(bs[i], bs[j])).toBe(false);
  });

  test('the scenes play at their moments and end in their act: Venom, Many-Armed, the Last Vial on a full bar (yours kept), then the cracking', async ({ page }) => {
    test.setTimeout(300_000);
    LOG.length = 0;
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await toAct1(page);
    // W1537 — the Brutes crumble first, each at its own fall; then the Alchemist goes down; his line; then scene A
    await page.evaluate(() => {   // count the Brutes that crumble
      const w = window as any; w.__crumbled = new Set();
      const mo = new MutationObserver(() => document.querySelectorAll('#arena-body .pkb-spot.duo.crumble').forEach((x) => w.__crumbled.add(x.getAttribute('data-fi'))));
      mo.observe(document.getElementById('arena-body') as HTMLElement, { attributes: true, attributeFilter: ['class'], subtree: true });
    });
    await blowTo(page, 0, 'a');
    expect(await page.evaluate(() => Array.from((window as any).__crumbled).sort())).toEqual(['1', '2']);   // both Brutes, before him
    expect(LOG).toContain('The Alchemist falls.');   // W1528 — a tap box now, not a passing line · W1537 — nobody left to collapse with him
    expect(LOG).not.toContain('The Alchemist falls. His Brutes collapse with him.');
    expect(LOG[LOG.length - 1]).toBe('Not yet. I saved three for myself.');
    await expect(page.locator(CINE + ' .ac-lb')).toHaveCount(2);                                  // the letterbox
    await expect(page.locator(CINE + ' .ac-art.a1')).toHaveAttribute('src', /boss_104\.webp/);   // his Act I art, then...
    const pA = (await A(page)).pHP;
    await expect(page.locator(CINE + '.broke')).toHaveCount(1, { timeout: 4_000 });             // the glass breaks in his hand
    await expect(page.locator(CINE + '.swapped')).toHaveCount(1, { timeout: 4_000 });           // ...the Venom Form
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 4_000 });
    await expect(page.locator(DLG + '.is-card .dlg-num')).toHaveText('Act II');                  // then the card
    await expect(tag(page)).toHaveText('VENOM FORM');
    await expect(art(page)).toHaveAttribute('src', /boss_104_2\.webp/);
    expect((await A(page)).pHP).toBe(pA);
    expect((await cine(page)).timers).toBe(0);
    await settle(page);

    // scene B at the seal: the Many-Armed Form
    await blowTo(page, 0.5, 'b');
    expect(LOG[LOG.length - 1]).toBe('More. I need more.');
    await expect(page.locator(CINE + '.swapped')).toHaveCount(1, { timeout: 5_000 });
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 4_000 });
    await expect(page.locator(DLG + '.is-card .dlg-title')).toHaveText('The Second Vial');
    await expect(tag(page)).toHaveText('MANY-ARMED FORM');
    await expect(art(page)).toHaveAttribute('src', /boss_104_3\.webp/);
    await settle(page);

    // scene C at 0: the dark, one flask, his two lines over it; then he rises on a full bar; yours is kept
    await blowTo(page, 0, 'c', 0.5);
    const pC = (await A(page)).pHP;
    await expect(page.locator(CINE + '.k-c .ac-vial')).toHaveCount(1);
    await expect(boxLine(page)).toHaveText('You thought I would leave one unused?', { timeout: 6_000 });
    await expect(page.locator(CINE + '.k-c')).toHaveCount(1);                                    // the dark stays under the box
    await nextBox(page);
    await expect(boxLine(page)).toHaveText('This one, I made for you.');
    await nextBox(page);
    await expect(page.locator(CINE + '.k-c.core')).toHaveCount(1, { timeout: 4_000 });          // the flask in his chest
    await expect(page.locator(B + ' #pkb-plate-b.alch-refill')).toHaveCount(1, { timeout: 6_000 });   // his bar fills before your eyes
    await expect(page.locator(DLG + '.is-card .dlg-num')).toHaveText('Act III', { timeout: 6_000 });
    await expect(page.locator(DLG + '.is-card .dlg-tip')).toHaveText('His health is full again. Yours is not.');
    const a3 = await A(page);
    expect([a3.act, a3.bHP, a3.pHP]).toEqual([3, a3.bMax, pC]);
    await expect(page.locator(B + ' #pkb-num-b')).toContainText(String(Math.round(a3.bMax)));
    await expect(tag(page)).toHaveText('LAST VIAL FORM');
    await expect(art(page)).toHaveAttribute('src', /boss_104_4\.webp/);
    await expect(page.locator(CINE)).toHaveCount(0);
    await settle(page);

    // the killing blow: his core cracks, he sinks, his last words, the result; nothing of the scenes is left
    await blowTo(page, 0, 'v');
    await expect(page.locator(B + ' .alch-vic')).toHaveCount(1, { timeout: 2_000 });
    await expect(boxLine(page)).toHaveText('The Architect... will not be so kind.', { timeout: 6_000 });
    for (let i = 0; i < 8 && !(await page.locator(B + ' .pkb2-result').count()); i++) {
      if (await page.locator(B + ' [data-ar="next"]').count()) { await page.locator(B + ' [data-ar="next"]').click(); continue; }
      await settle(page);
    }
    await expect(page.locator(B + ' .pkb2-result')).toContainText('FLOOR CLEARED', { timeout: 30_000 });
    expect(await cine(page)).toEqual({ on: false, kind: '', timers: 0, nodes: 0 });
    await expect(page.locator(B + ' .alch-vic, ' + CINE)).toHaveCount(0);
    expect(errs).toEqual([]);
  });

  test('a tap past the first 300 ms jumps to the end; reduced motion plays the crossfades', async ({ page }) => {
    test.setTimeout(300_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await toAct1(page);
    // A: reduced motion; a tap the moment it shows does nothing, a tap after 300 ms ends it in the Venom Form
    await page.evaluate(() => {
      const mo = new MutationObserver(() => { const c = document.querySelector('#arena-body .alch-cine') as HTMLElement; if (!c) return; mo.disconnect(); c.click(); (window as any).__early = !!document.querySelector('#arena-body .alch-cine'); });
      mo.observe(document.getElementById('arena-body') as HTMLElement, { childList: true, subtree: true });
    });
    await blowTo(page, 0, 'a');
    expect(await page.evaluate(() => (window as any).__early)).toBe(true);
    await expect(page.locator(CINE + '.rm')).toHaveCount(1);
    await page.waitForTimeout(320);
    await page.locator(CINE).click({ position: { x: 20, y: 300 } });
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 500 });
    await expect(page.locator(DLG + '.is-card .dlg-num')).toHaveText('Act II');
    await expect(tag(page)).toHaveText('VENOM FORM');
    await expect(art(page)).toHaveAttribute('src', /boss_104_2\.webp/);
    expect((await cine(page)).timers).toBe(0);
    await settle(page);
    // B: reduced motion, left to play: a crossfade, no flash, done in under 3 s
    await blowTo(page, 0.5, 'b');
    await expect(page.locator(CINE + '.rm')).toHaveCount(1);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('#arena-body .alch-cine .ac-flash') as Element).animationName)).toBe('none');
    const t0 = Date.now();
    await expect(page.locator(CINE)).toHaveCount(0, { timeout: 4_000 });
    expect(Date.now() - t0).toBeLessThan(3_200);
    await expect(tag(page)).toHaveText('MANY-ARMED FORM');
    await settle(page);
    // C: a tap in the dark goes to his lines; a tap after them ends it: his bar full, yours kept
    await blowTo(page, 0, 'c', 0.5);
    const pC = (await A(page)).pHP;
    await page.waitForTimeout(350);
    // W1529 — on a loaded test machine the dark can be over by now (his first line already up, over the scene): no tap then
    if (!(await boxLine(page).count())) await page.locator(CINE).click({ position: { x: 20, y: 300 }, timeout: 2_000 }).catch(() => {});
    await expect(boxLine(page)).toHaveText('You thought I would leave one unused?', { timeout: 2_000 });
    await nextBox(page);
    await expect(boxLine(page)).toHaveText('This one, I made for you.');
    await nextBox(page);
    await page.waitForTimeout(350);
    await page.locator(CINE).click({ position: { x: 20, y: 300 } });
    await expect(page.locator(DLG + '.is-card .dlg-num')).toHaveText('Act III', { timeout: 2_000 });
    await expect(page.locator(CINE)).toHaveCount(0);
    const a3 = await A(page);
    expect([a3.act, a3.bHP, a3.pHP]).toEqual([3, a3.bMax, pC]);
    await expect(tag(page)).toHaveText('LAST VIAL FORM');
    expect((await cine(page)).timers).toBe(0);
    expect(errs).toEqual([]);
  });

  test('EXIT in the middle of a scene leaves nothing behind', async ({ page }) => {
    test.setTimeout(180_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('dialog', (d) => d.accept());
    await toAct1(page);
    await blowTo(page, 0, 'a');
    await page.waitForTimeout(900);
    expect((await cine(page)).timers).toBeGreaterThan(0);
    await page.evaluate(() => (document.getElementById('arena-close') as HTMLElement).click());
    await expect(page.locator(B + ' #tw-hero')).toBeVisible({ timeout: 10_000 });
    expect(await cine(page)).toEqual({ on: false, kind: '', timers: 0, nodes: 0 });
    await page.waitForTimeout(4_500);                                                            // past where the scene would have ended
    await expect(page.locator(CINE + ', ' + B + ' .alch-vic, ' + B + ' .dlg')).toHaveCount(0);
    await expect(page.locator(B + ' #tw-hero')).toBeVisible();
    expect(errs).toEqual([]);
  });
});
