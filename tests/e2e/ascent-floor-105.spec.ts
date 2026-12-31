/**
 * Awakened — Ascent floor 105, the Architect (W1545): the tower's last floor. Its fight is inspired by a classic
 * RPG final boss's shape (owner 2026-12-13): the ideas only, our own names, look and lines.
 *
 * Pinned here:
 *   - floor 105 opens once floor 104 is beaten; the matchup says THE FINAL FLOOR and the title it gives;
 *   - the engine, act by act (Arena._battle, no screen):
 *       Act I: three spots (the Architect, the key; his Foundry; a Construct's spot, empty at first); no wall: he can be hit
 *       from the first turn; every 3 turns, while the Foundry stands and the spot is empty, a Construct is cast; once the
 *       Foundry is broken no more come; his fall ends the act;
 *       Act II: two spots (the Crown, the key, and the Frame); the Crown changes form every 3 turns and keeps its damage;
 *       with the Frame down it is locked in its form; the Frame rises 2 turns later, burning, on 60% of its bar; Siege's
 *       Ruin Shot reads HEAVY; the Vault unmakes your wards and boosts but never Eternal Form; the Crown at a quarter ends
 *       the act;
 *       Act III: one foe on a fresh bar (yours is not refilled), hotter every turn; its fall wins the floor;
 *   - the screen, start to end: the intro card, his four lines and the Act I card; the Construct's spot empty until the
 *     first is cast; the fall of the floor (scene x1) and Act II's two plates with the Crown's kind; the Crown turning
 *     (its name across the stage); the Frame's LOCKED; the burning (scene x2, his two lines over the dark); the end
 *     (scene x3), his last words, the tower's last card; FLOOR CLEARED, the clear kept (105) and the title.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, beyond: number) {
  await page.addInitScript((beyond) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#aw-notice{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__f105')) return; sessionStorage.setItem('__f105', '1');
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
const boxLine = (page: Page) => page.locator(DLG + ':not(.is-card) .dlg-box .dlg-line');
const cardText = async (page: Page) => 'CARD ' + [await page.locator(DLG + ' .dlg-num').textContent(), await page.locator(DLG + ' .dlg-title').textContent()].join('|');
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
const LOG: string[] = [];
// control back: tap through every box (logged); the scenes play by themselves
const settle = async (page: Page) => {
  for (let i = 0; i < 40; i++) {
    await waitAny(page);
    if (await page.locator(DLG).count()) {
      LOG.push((await page.locator(DLG + '.is-card').count()) ? await cardText(page) : ((await boxLine(page).textContent()) || ''));
      await nextBox(page);
      await page.waitForTimeout(220);
      continue;
    }
    return;
  }
};
// every foe hits for 1 (Burning grows: set it again before each tap)
const calm = (page: Page) => sess(page, `(() => { const s = Arena._live.sess(); s.m.bot.attack = 1; (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack = 1; });
  s.pHP = s.pMax; s.pS.stun = 0; Arena._live.paint(); })()`);
// the hunter's blows land for almost nothing (turns pass, nobody falls)
const soft = (page: Page, on: boolean) => sess(page, `(() => { const s = Arena._live.sess(); if (${on}) { if (s.__a == null) s.__a = s.m.player.attack; s.m.player.attack = 1; } else if (s.__a != null) { s.m.player.attack = s.__a; delete s.__a; } })()`);
// the loaded foe just over a mark (or at 1 HP), nothing up, and one big blow for this tap only. A blow can miss (the
// game's own roll): then the turn plays out and it swings again, until its foe falls or the act turns (4 tries).
const blow = async (page: Page, frac: number) => {
  for (let k = 0; k < 4; k++) {
    const before = JSON.parse(await sess(page, 'JSON.stringify((({ _alch, target }) => ({ act: _alch.act, fi: target }))(Arena._live.sess()))') as string);
    await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
      s.__b = s.m.player.attack; s.m.player.attack = Math.max(s.m.player.attack, 1) * 400; Arena._live.paint(); })()`);
    await tapMove(page);
    await sess(page, `(() => { const s = Arena._live.sess(); if (s.__b != null) { s.m.player.attack = s.__b; delete s.__b; } })()`);
    const took = await sess(page, `(() => { const s = Arena._live.sess(); return s.done || s._alch.act !== ${before.act} || !!(s.foes && s.foes[${before.fi}] && s.foes[${before.fi}].dead); })()`);
    if (took) return;
    await settle(page);
    if (k < 3) await calm(page);
  }
};
const A = (page: Page) => sess(page, 'JSON.stringify((({ _alch: a, _duo, foes, bHP, bMax, pHP, pMax, turn, target, m }) => ({ act: a.act, duo: !!_duo, n: (foes || []).length, dead: (foes || []).map((f) => !!f.dead), form: a.archi.form, bHP, bMax, pHP, pMax, turn, target, key: m.bot.formKey || m.bot.duoKey }))(Arena._live.sess()))').then((x) => JSON.parse(x as string));

test('W1545 — floor 105 waits for floor 104; the matchup is the final floor and names its title', async ({ page }) => {
  await boot(page, 103);
  const locked = await sess(page, 'JSON.stringify([Arena.floorInfo(105).locked, Arena.floorInfo(105).isArchi, Arena.floorInfo(105).isAlch, Arena.floorInfo(104).isArchi])');
  expect(JSON.parse(locked as string)).toEqual([true, true, true, false]);
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('hb_arena_v2') || '{}'); st.beyondCleared = 104; localStorage.setItem('hb_arena_v2', JSON.stringify(st)); });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
  expect(await sess(page, 'Arena.floorInfo(105).locked')).toBe(false);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('Beyond the Summit · Floor 105');
  await expect(page.locator(B + ' #tw-hero .tw-fname')).toHaveText('The Architect');
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="105"]').click();
  await expect(page.locator(B + ' .mx-ribbon')).toHaveText('Floor 105The final floor');
  await expect(page.locator(B + ' [data-ar="introgo"]')).toContainText('Challenge');
  await expect(page.locator(B + ' .mx')).toContainText('Win: the title Final Boss');
  await expect(page.locator(B + ' .mx-portrait.foe.alch img')).toHaveCount(3);   // him, the Foundry and a Construct
});

test('W1545 — floor 105\'s engine: the Foundry casts, the Crown turns and keeps its wounds, the Frame locks it, the Vault spares Eternal Form, Burning', async ({ page }) => {
  await boot(page, 104);
  const r = await page.evaluate(() => {
    const AR = (window as any).Arena, out: Record<string, unknown> = {};
    const m = AR.matchup(105), s = AR._battle.start(m, 11);
    const mv = () => s.pMoves.find((x: any) => (x.power || 0) > 0).id;
    const turn = () => AR._battle.turn(s, mv());
    const calm = () => { s.m.player.attack = 1; s.foes.forEach((sl: any) => { if (sl.bot) sl.bot.attack = 1; }); s.m.bot.attack = 1; s.pHP = s.pMax; s.pS.stun = 0; };
    const hit = (fi: number, frac: number) => { AR._battle.setTarget ? AR._battle.setTarget(s, fi) : null; s.target = fi; };
    out.act1 = { archi: !!s._alch.archi, n: s.foes.length, empty: !!s.foes[2].dead, target: s.target, key: !!s.foes[0].bot.alchKey || !!s.m.bot.alchKey };
    calm(); turn(); calm(); turn();
    out.beforeCast = s.foes[2].dead;
    calm(); const ev3 = turn();
    out.cast = { alive: !s.foes[2].dead, event: ev3.some((e: any) => e.t === 'spawn' && e.fi === 2) };
    return out;
  });
  expect(r).toEqual({ act1: { archi: true, n: 3, empty: true, target: 0, key: true }, beforeCast: true, cast: { alive: true, event: true } });

  // the rest runs on the live helpers the screen uses (Arena._live.sess after a real start)
  const r2 = await page.evaluate(() => {
    const AR = (window as any).Arena, out: Record<string, unknown> = {};
    const m = AR.matchup(105), s = AR._battle.start(m, 12);
    const mv = () => s.pMoves.find((x: any) => (x.power || 0) > 0).id;
    const calm = () => { s.m.player.attack = 1; (s.foes || []).forEach((sl: any) => { if (sl.bot) sl.bot.attack = 1; }); s.m.bot.attack = 1; s.pHP = s.pMax; s.pS.stun = 0; };
    // a blow on slot i that finishes it (the loaded slot is the target)
    const kill = (i: number) => { AR.setTarget(s, i); s.bHP = 1; s.bS.guard = 0; s.bS.mods = []; const a = s.m.player.attack; s.m.player.attack = 1e7; const ev = AR._battle.turn(s, mv()); s.m.player.attack = a; return ev; };
    const turn = () => { calm(); return AR._battle.turn(s, mv()); };
    // the Foundry broken: no Construct is ever cast
    kill(1);
    out.foundry = !!s.foes[1].dead;
    for (let k = 0; k < 7; k++) turn();
    out.noCast = !!s.foes[2].dead && (s._alch.archi.spawns | 0) === 0;
    // his fall: Act II, the Crown and the Frame
    const ev = kill(0);
    out.act2 = { act: s._alch.act, duo: !!s._duo, n: s.foes.length, crown: s.foes[0].bot ? s.foes[0].bot.duoKey : s.m.bot.duoKey, card: ev.some((e: any) => e.t === 'act' && e.act === 2) };
    // the Crown keeps its wounds through a change
    AR.setTarget(s, 0); s.bHP = Math.round(s.bMax * 0.8);
    const hp0 = s.bHP, f0 = s._alch.archi.form;
    let changed = false;
    for (let k = 0; k < 4 && !changed; k++) { calm(); s.m.player.attack = 0.0001; AR._battle.turn(s, mv()); changed = s._alch.archi.form !== f0; }
    AR.setTarget(s, 0);
    out.turned = { changed, kept: Math.abs(s.bHP - hp0) / s.bMax < 0.2, kind: !!s.m.bot.kind };
    // the Frame down: the Crown is locked while it stays down; it rises burning on 60%
    const fLock = s._alch.archi.form;
    kill(1);
    const downAt = s.turn;
    out.frameDown = !!s.foes[1].dead;
    let same = true;
    for (let k = 0; k < 2; k++) { calm(); s.m.player.attack = 0.0001; AR._battle.turn(s, mv()); if (!s.foes[1].dead) break; if (s._alch.archi.form !== fLock) same = false; }
    const fr = s.foes[1];
    out.locked = same;
    out.rose = { up: !fr.dead, enraged: !!fr.enraged, share: Math.round((fr === s.foes[s._fi] ? s.bHP / s.bMax : fr.bHP / fr.bMax) * 10) / 10, turns: s.turn - downAt };
    return out;
  });
  expect(r2.foundry).toBe(true);
  expect(r2.noCast).toBe(true);
  expect(r2.act2).toEqual({ act: 2, duo: true, n: 2, crown: 'crown', card: true });
  expect((r2.turned as any).changed).toBe(true);
  expect((r2.turned as any).kept).toBe(true);
  expect((r2.turned as any).kind).toBe(true);
  expect(r2.frameDown).toBe(true);
  expect(r2.locked).toBe(true);
  expect(r2.rose).toEqual({ up: true, enraged: true, share: 0.6, turns: 2 });

  // the Siege's Ruin Shot is a HEAVY; the Vault unmakes wards and boosts, never Eternal Form; a quarter ends Act II
  const r3 = await page.evaluate(() => {
    const AR = (window as any).Arena, out: Record<string, unknown> = {};
    const crowns = AR.archiCrowns();
    out.ruin = AR._battle.moveWord(Object.assign({ id: 'ruinshot' }, crowns.find((F: any) => F.key === 'siege').kitMoves.find((x: any) => x.id === 'ruinshot')), 1);
    const m = AR.matchup(105), s = AR._battle.start(m, 13);
    const mv = () => s.pMoves.find((x: any) => (x.power || 0) > 0).id;
    const kill = (i: number) => { AR.setTarget(s, i); s.bHP = 1; s.bS.guard = 0; s.bS.mods = []; const a = s.m.player.attack; s.m.player.attack = 1e7; const ev = AR._battle.turn(s, mv()); s.m.player.attack = a; return ev; };
    kill(0);
    s._eternal = true;
    s.pS.mods.push({ k: 'atk', kind: 'focus', mag: 0.3, dur: 3 }, { k: 'def', kind: 'guard', mag: -0.4, dur: 3 });
    const ev = AR.archiArrive(s, 'vault');
    out.vault = { eternal: s._eternal === true, mods: s.pS.mods.length, event: ev.some((e: any) => e.t === 'unmake' && e.had) };
    // the Crown at a quarter: Act III, one foe, a fresh bar; yours is not refilled
    AR.setTarget(s, 0);
    s.pHP = Math.round(s.pMax * 0.5);
    s.bHP = Math.round(s.bMax * 0.25) + 2; s.bS.guard = 0; s.bS.mods = [];
    const a = s.m.player.attack; s.m.player.attack = Math.max(1, a) * 3;
    s.m.bot.attack = 1; s.foes.forEach((sl: any) => { if (sl.bot) sl.bot.attack = 1; });
    let guard = 0;
    while (s._alch.act === 2 && guard++ < 20) AR._battle.turn(s, mv());
    s.m.player.attack = a;
    out.act3 = { act: s._alch.act, duo: !!s._duo, fresh: s.bHP === s.bMax, form: s.m.bot.formKey, mine: s.pHP < s.pMax };
    // hotter every turn
    const atk0 = s.m.bot.attack;
    const d0 = s.m.player.defense; s.m.player.defense = 1e9; for (let k = 0; k < 3; k++) { s.pHP = s.pMax; s.m.player.attack = 1; AR._battle.turn(s, mv()); } s.m.player.defense = d0;
    out.hotter = s.m.bot.attack > atk0;
    // its fall wins the floor
    s.bHP = 1; s.bS.guard = 0; s.bS.mods = []; s.m.player.attack = 1e7; AR._battle.turn(s, mv());
    out.won = !!(s.done && s.won);
    return out;
  });
  expect(r3.ruin).toBe('HEAVY');
  expect(r3.vault).toEqual({ eternal: true, mods: 0, event: true });
  expect(r3.act3).toEqual({ act: 3, duo: false, fresh: true, form: 'burning', mine: true });
  expect(r3.hotter).toBe(true);
  expect(r3.won).toBe(true);
});

test('W1545 — floor 105 on the screen: his lines, the Construct cast, the floor gives way, the Crown turns and locks, the burning, the end and the tower\'s last card', async ({ page }) => {
  test.setTimeout(300_000);
  LOG.length = 0;
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && /UR /.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { window.addEventListener('unhandledrejection', (e: any) => console.error('UR ' + (e.reason && e.reason.stack || e.reason))); });
  await boot(page, 104);
  await openTower(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="105"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();

  // the intro card, then his four lines and the Act I card
  await expect(page.locator(B + ' .pkb2-intro .kick')).toHaveText(/FLOOR 105 · THE FINAL FLOOR/);
  await expect(page.locator(B + ' .pkb2-intro .ttl')).toHaveText('The Architect');
  expect(await page.evaluate(() => localStorage.getItem('hb_archi_attempts_v1'))).toBe('1');
  await page.locator(B + ' .pkb2-intro').click();
  await expect(boxLine(page)).toHaveText('So. The one who climbed my tower.');
  await expect(page.locator(DLG + ' .dlg-name')).toHaveText('The Architect');
  await settle(page);
  expect(LOG.slice(0, 5)).toEqual(['So. The one who climbed my tower.', 'I drew every stair you bled on. Every beast you killed, I gave a room.',
    'The Alchemist filled it. I built it. And what I build, I can unmake.', 'Come. Let me show you how a tower is made.', 'CARD Act I|The Foundry']);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });

  // Act I: three plates; the Construct's spot is empty; he is the target from the start (no wall)
  await expect(page.locator(B + ' .pkb2--archi')).toHaveCount(1);
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate')).toHaveCount(3);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="2"]')).toHaveClass(/archi-empty/);
  await expect(page.locator(B + ' .pkb-spot.duo[data-fi="2"]')).toHaveClass(/archi-empty/);
  expect((await A(page)).target).toBe(0);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="0"]')).toHaveClass(/\btgt\b/);

  // three soft turns: on the third the Foundry casts a Construct (its spot and plate appear)
  await soft(page, true);
  for (let k = 0; k < 3; k++) { await calm(page); await tapMove(page); await settle(page); }
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="2"]')).not.toHaveClass(/archi-empty/);
  await expect(page.locator(B + ' .pkb-spot.duo[data-fi="2"]')).not.toHaveClass(/archi-empty/);
  expect((await A(page)).dead).toEqual([false, false, false]);
  expect(LOG).toContain('From the mold. Cast, cooled, sent.');

  // his fall: the narrator, the fall of the floor (scene x1), the Act II card; two plates, the Crown's kind on its plate
  await soft(page, false);
  LOG.length = 0;
  await blow(page, 0);
  let sawFall = false;
  for (let i = 0; i < 300 && !sawFall; i++) { sawFall = !!(await sess(page, 'Arena._live.cine().kind === "x1"')); if (!sawFall) await page.waitForTimeout(100); if (await page.locator(DLG).count()) { LOG.push((await page.locator(DLG + '.is-card').count()) ? await cardText(page) : ((await boxLine(page).textContent()) || '')); await nextBox(page); } }
  if (!sawFall) console.log("LOG", JSON.stringify(LOG), JSON.stringify(await A(page)), JSON.stringify(errs));
  expect(sawFall).toBe(true);
  await settle(page);
  expect(LOG).toContain('Enough.');
  expect(LOG).toContain('You want to see what holds this tower up? Look down.');
  expect(LOG).toContain('CARD Act II|The True Form');
  expect(LOG).toContain('This is what I am. Every stone of it remembers you.');
  expect(LOG.indexOf('You want to see what holds this tower up? Look down.')).toBeLessThan(LOG.indexOf('CARD Act II|The True Form'));
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  let a = await A(page);
  expect([a.act, a.duo, a.n]).toEqual([2, true, 2]);
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate')).toHaveCount(2);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="0"] .archi-kind')).toHaveCount(1);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="1"] .nm')).toHaveText('The Frame');
  expect(await sess(page, 'Arena._live.cine().nodes')).toBe(0);

  // the Crown turns on its own clock: the reveal across the stage, the plate's name and kind change
  const name0 = await page.locator(B + ' .pkb-plate.duo[data-fi="0"] .nm').textContent();
  await soft(page, true);
  let turned = false;
  for (let k = 0; k < 4 && !turned; k++) {
    await calm(page); await tapMove(page);
    for (let i = 0; i < 150 && !turned; i++) { turned = (await page.locator(B + ' .archi-reveal').count()) > 0; if (!turned) await page.waitForTimeout(100); }
    await settle(page);
  }
  expect(turned).toBe(true);
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="0"] .nm')).not.toHaveText(name0 || '');

  // the Frame down: LOCKED on the Crown's plate until it stands again
  await soft(page, false);
  await page.locator(B + ' .pkb-plate.duo[data-fi="1"]').click();
  expect((await A(page)).target).toBe(1);
  await calm(page);
  await blow(page, 0);
  await settle(page);
  await expect(page.locator(B + ' .pkb-plate.duo[data-fi="0"]')).toHaveClass(/archi-locked/);
  expect((await A(page)).dead).toEqual([false, true]);

  // the Crown at a quarter: the burning (scene x2), his two lines over the dark, Act III's card; one foe on a fresh bar
  LOG.length = 0;
  expect((await A(page)).target).toBe(0);
  await calm(page);
  await blow(page, 0.25);
  let sawBurn = false;
  for (let i = 0; i < 300 && !sawBurn; i++) { sawBurn = !!(await sess(page, 'Arena._live.cine().kind === "x2"')); if (!sawBurn) await page.waitForTimeout(100); if (!sawBurn && await page.locator(DLG).count()) { LOG.push(await boxLine(page).textContent() || ''); await nextBox(page); } }
  expect(sawBurn).toBe(true);
  await settle(page);
  expect(LOG).toContain('You broke every form I drew.');
  expect(LOG).toContain('Then I will burn the plans. And you with them.');
  expect(LOG).toContain('CARD Act III|Burning');
  await page.locator(MOVES).first().waitFor({ timeout: 15_000 });
  a = await A(page);
  expect([a.act, a.duo, a.key, a.bHP === a.bMax]).toEqual([3, false, 'burning', true]);
  await expect(page.locator(B + ' .pkb2-duoplates')).toHaveCount(0);

  // the end: scene x3, his last words, the tower's last card, then the result
  LOG.length = 0;
  await calm(page);
  await blow(page, 0);
  let sawEnd = false;
  for (let i = 0; i < 300 && !sawEnd; i++) { sawEnd = !!(await sess(page, 'Arena._live.cine().kind === "x3"')); if (!sawEnd) await page.waitForTimeout(100); if (!sawEnd && await page.locator(DLG).count()) { LOG.push(await boxLine(page).textContent() || ''); await nextBox(page); } }
  expect(sawEnd).toBe(true);
  await settle(page);
  expect(LOG).toEqual(expect.arrayContaining(['The tower... is yours.', 'Build something better.']));
  await expect(page.locator(B + ' .archi-end .ae-t')).toHaveText('The Tower Is Yours');
  await page.waitForTimeout(1000);
  await page.locator(B + ' .archi-end').click();
  await page.locator(B + ' [data-ar="next"], ' + B + ' .pkb2-result').first().waitFor({ timeout: 20_000 });
  if (await page.locator(B + ' [data-ar="next"]').count()) await page.locator(B + ' [data-ar="next"]').click();
  await expect(page.locator(B + ' .pkb2-result')).toContainText('Floor Cleared', { timeout: 20_000 });
  await expect(page.locator(B + ' .pkb2-result .alch-card')).toHaveText('The Tower Is Yours');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('hb_arena_v2') || '{}').beyondCleared);
  expect(st).toBe(105);
  expect(await sess(page, 'Arena.unlockedTitles().map((t) => t.id || t).indexOf("beyond_architect") !== -1')).toBe(true);
  // W1703 — the first time, the end of the game fills the screen over the result; Continue goes back to the tower
  const win = page.locator('#big-win'); await expect(win).toHaveClass(/bw-floor105/); await expect(win).toHaveClass(/bw-done/, { timeout: 10_000 });
  await win.locator('[data-bw-on]').click(); await expect(win).toHaveCount(0);
  await expect(page.locator(B + ' #tw-hero')).toBeVisible({ timeout: 10_000 });
  expect(await sess(page, 'Arena._live.cine().nodes')).toBe(0);
  expect(errs).toEqual([]);
});

test('W1562 — the Architect is 5% tankier: his own bar in all three acts, and nothing else', async ({ page }) => {
  await boot(page, 104);
  const r = await page.evaluate(() => {
    const AR = (window as any).Arena;
    const run = (hp: number | null) => {
      if (hp != null) AR._battle.tune({ ARCHI_HP: hp });
      const m = AR.matchup(105), s = AR._battle.start(m, 21), out: Record<string, number> = { shown: m.bot.power };
      const mv = () => s.pMoves.find((x: any) => (x.power || 0) > 0).id;
      // one blow at 1e7 attack on the loaded slot, foes calm and the hunter whole, until the act turns
      const until = (act: number, ready: () => void) => {
        for (let k = 0; k < 30 && s._alch.act < act; k++) {
          (s.foes || []).forEach((sl: any) => { if (sl.bot) sl.bot.attack = 1; }); s.m.bot.attack = 1; s.pHP = s.pMax; s.pS.stun = 0;
          AR.setTarget(s, 0); ready(); s.bS.guard = 0; s.bS.mods = [];
          const a = s.m.player.attack; s.m.player.attack = 1e7; AR._battle.turn(s, mv()); s.m.player.attack = a;
        }
      };
      const h0 = s.bHP, burn = () => { s.bS.mods = [{ k: 'dot', kind: 'burn', mag: 0.05, dur: 1, src: 'p' }]; };
      s.foes.forEach((sl: any) => { if (sl.bot) sl.bot.attack = 1; }); s.m.bot.attack = 1; burn();
      const ev = AR._battle.turn(s, mv());   // the same seed, so the same blow: it costs him the same health either way
      out.blow = (ev.find((e: any) => e.side === 'p' && e.t === 'hit') || {}).dmg || 0; out.burn = (ev.find((e: any) => e.side === 'p' && e.t === 'dot') || {}).dmg || 0; out.lost = h0 - s.foes[0].bHP;
      out.architect = s.foes[0].bMax; out.foundry = s.foes[1].bMax; out.construct = s.foes[2].bMax;
      until(2, () => { s.bHP = 1; });
      out.crown = s.foes[0].bMax; out.frame = s.foes[1].bMax;
      until(3, () => { s.bHP = Math.round(s.bMax * 0.25) + 1; });
      out.burning = s.bMax; out.act = s._alch.act;
      return out;
    };
    const now = run(null), before = run(1);
    AR._battle.tune({ ARCHI_HP: 1.05 });
    return { now, before };
  });
  expect([r.now.act, r.before.act]).toEqual([3, 3]);
  for (const k of ['architect', 'crown', 'burning']) expect(r.now[k] / r.before[k], k).toBeCloseTo(1.05, 2);
  expect(r.now.blow).toBeGreaterThan(0); expect(r.now.burn).toBeGreaterThan(0);
  for (const k of ['foundry', 'construct', 'frame', 'shown', 'blow', 'burn']) expect(r.now[k], k).toBe(r.before[k]);
});
