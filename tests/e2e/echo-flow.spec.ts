/**
 * Awakened — an Echo battle from the friend's card and back (W1556). Owner 2026-12-19: "don't need music when it is
 * summoning", "the victory screen was bugging out .. it kept animating", "there is no arena anymore and there is no rated
 * duel anymore so I want this screen to be removed". His picks: results, then their card; how the fight went; no reward.
 * The server is faked here: no socket ever opens, so the app runs on its HTTP poll, as on a phone with a dropped line.
 */
import { test, expect, Page } from '@playwright/test';

type Opts = { end?: 'win' | 'loss' | 'draw'; noTally?: boolean; summon?: 'ok' | 'fail' | 'slow' };

async function boot(page: Page, o: Opts = {}) {
  await page.addInitScript((opts) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
      'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    const w = window as any;
    w.__srv = { phase: 'active', polls: 0, summons: 0, forfeits: 0 };
    // no socket: the app falls back to its poll
    w.WebSocket = class { static OPEN = 1; readyState = 3; addEventListener(t: string, f: any) { if (t === 'close' || t === 'error') setTimeout(() => f({}), 0); } close() {} send() {} };
    const st = { guard: 0, dodge: 0, stun: 0, mods: [] };
    const kit = [{ id: 'slash', name: 'Slash', gl: 'sword', power: 1, acc: 0.95, cd: 0, desc: 'A clean cut.' }];
    const state = () => {
      const s = w.__srv, ended = s.phase === 'ended', e = opts.end || 'win';
      const tally = (dealt: number, best: number) => (opts.noTally ? {} : { tally: { dealt, best } });
      return {
        code: 'ECHO01', phase: s.phase, ranked: false, you: 'p', turn: ended ? 6 : 1, deadlineMs: null, youSubmitted: false, oppSubmitted: false, oppConnected: true,
        ...(opts.noTally ? {} : { turns: ended ? 6 : 0 }),
        me: { alias: 'Richie', hp: ended ? (e === 'win' ? 241.6 : 0) : 600, maxHP: 600, eff: 1, status: st, kit, cd: {}, surge: 0, ultId: 'signature', shadows: 0, weaponName: 'Duskforge', ...tally(618, 207) },
        opp: { alias: 'Galilea', avatar: 'avatar-skin-violetqueen.png', isBot: true, hp: ended ? (e === 'loss' ? 266 : 0) : 618, maxHP: 618, eff: 1, status: st, surge: 0, ultId: 'rain', shadows: 0, weaponName: 'Vigil', ...tally(391, 118) },
        result: ended ? { winnerSide: e === 'win' ? 'p' : e === 'loss' ? 'b' : 'draw', reason: e === 'draw' ? 'mutual_ko' : 'ko' } : null, rating: null,
      };
    };
    const real = w.fetch.bind(w);
    const reply = (b: any) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    w.fetch = async (u: any, i: any) => {
      const url = String((u && u.url) || u);
      if (url.includes('/v1/pvp/echo-friend')) {
        w.__srv.summons++; w.__srv.phase = 'active';
        if (opts.summon === 'slow') await new Promise((r) => { w.__srv.release = r; });
        if (opts.summon === 'fail') return reply({ error: 'NO_ECHO' });
        return reply({ ok: true, code: 'ECHO01', vsBot: true, friendEcho: true, state: state(), opponent: { alias: 'Galilea', avatar: 'avatar-skin-violetqueen.png', weaponName: 'Vigil' } });
      }
      if (url.includes('/v1/pvp/state')) { w.__srv.polls++; return reply({ ok: true, state: state() }); }
      if (url.includes('/v1/pvp/forfeit')) { w.__srv.forfeits++; return reply({ ok: true }); }
      return real(u, i);
    };
  }, o);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!(window as any).__pcRender && !!(window as any).Auth && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate(() => {
    const A = (window as any).Auth;
    A.getCurrentUser = () => ({ id: 'u1', alias: 'Richie' });
    A.fetchFriends = async () => ({ ok: true, friends: [{ alias: 'Galilea' }] });
  });
}
// the friend's card, then its Spar their Echo row
const spar = (page: Page) => page.evaluate(() => {
  const row = document.createElement('button');
  row.setAttribute('data-pcecho', '1'); row.setAttribute('data-pcecho-alias', 'Galilea'); row.setAttribute('data-pcecho-avatar', 'avatar-skin-violetqueen.png');
  const body = document.getElementById('pc-body')!;
  (window as any).__pcRender({ alias: 'Galilea', avatarId: 'avatar-skin-violetqueen.png' }, false);
  body.appendChild(row); row.click();
});
const finish = (page: Page) => page.evaluate(() => { (window as any).__srv.phase = 'ended'; });
const polls = (page: Page) => page.evaluate(() => (window as any).__srv.polls as number);

test('the result plays once, however often the server says the fight is over', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {   // every time the overlay is given a result word
    (window as any).__words = 0;
    new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (/VICTORY/.test((n as HTMLElement).textContent || '') && (n as HTMLElement).querySelector) (window as any).__words++; })))
      .observe(document.getElementById('arena-body')!, { childList: true });
  });
  await spar(page);
  await page.locator('.ed-fight').click();
  await finish(page);
  await expect(page.locator('#arena-body')).toContainText('VICTORY');
  await page.waitForTimeout(5000);   // three more polls' worth
  expect(await page.evaluate(() => (window as any).__words)).toBe(1);
});

const pill = (page: Page) => page.evaluate(() => getComputedStyle(document.getElementById('arena-close')!).visibility);
const music = (page: Page) => page.evaluate(() => { const a = (window as any).__audState(); return a.playing ? a.slot : null; });
const cardOpen = (page: Page) => page.evaluate(() => !document.getElementById('pc-sheet')!.classList.contains('hidden') && document.getElementById('arena-overlay')!.classList.contains('hidden'));
const tower = async (page: Page) => {
  await page.evaluate(() => (document.querySelector('[data-tab="profile"]') as HTMLElement).click());
  await page.waitForSelector('#sc-arena-btn', { state: 'attached' });
  await page.evaluate(() => (document.getElementById('sc-arena-btn') as HTMLElement).click());
};
const OLD = /The Arena|Unrated|Rated|rating|Gold|Silver|Bronze|ELO|Placement/i;

test('the whole way round: summon, matchup, fight, result, and back to the friend\'s card', async ({ page }) => {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, { summon: 'slow' });
  await spar(page);
  const body = page.locator('#arena-body');
  await expect(page.locator('.es .es-t')).toHaveText('Summoning galilea’s Echo');
  await expect(body).not.toContainText(OLD);
  expect(await pill(page)).toBe('hidden');
  await page.evaluate(() => (window as any).__srv.release());
  await expect(page.locator('.ed-fight')).toHaveText('FIGHT');
  expect(await pill(page)).toBe('visible');
  await page.locator('.ed-fight').click();
  await finish(page);
  const er = page.locator('.er');
  await expect(er.locator('.er-word')).toHaveText('VICTORY');
  await expect(er.locator('.er-sub')).toHaveText('Won in 6 turns');
  await expect(er.locator('.ed-names > div')).toHaveText(['Richie', 'galilea']);
  await expect(er.locator('.ed-row .k')).toHaveText(['DAMAGE DEALT', 'BIGGEST HIT', 'HEALTH LEFT']);
  await expect(er.locator('.ed-row > .y')).toHaveText(['618', '207', '242']);
  await expect(er.locator('.ed-row > .f')).toHaveText(['391', '118', '0']);
  await expect(er.locator('.ed-hero .p.f')).toHaveClass(/lost/);
  await expect(er.locator('.ed-hero .p.y')).not.toHaveClass(/lost/);
  await expect(body).not.toContainText(OLD);
  expect(await pill(page)).toBe('hidden');
  // the fight is over: the app stops asking about it
  const n = await polls(page); await page.waitForTimeout(3500); expect(await polls(page)).toBe(n);
  // Spar again goes straight into a new fight with the same friend
  await er.locator('.ed-fight').click();
  await expect(page.locator('.es')).toBeVisible();
  await page.evaluate(() => (window as any).__srv.release());
  await expect(page.locator('.ed-fight')).toHaveText('FIGHT');
  await page.locator('.ed-fight').click();
  await finish(page);
  await page.locator('.er .ed-quiet').click();
  expect(await cardOpen(page)).toBe(true);
  expect(await pill(page)).toBe('visible');   // the tower gets its EXIT back
  expect(errs).toEqual([]);
});

test('a loss, a draw, and a server that does not count yet', async ({ page, context }) => {
  for (const [o, word, sub, lost] of [[{ end: 'loss' }, 'DEFEAT', 'Lost in 6 turns', 'y'], [{ end: 'draw' }, 'DRAW', 'Even after 6 turns', ''], [{ noTally: true }, 'VICTORY', '', 'f']] as const) {
    const p = await context.newPage();
    await boot(p, o as Opts);
    await spar(p);
    await p.locator('.ed-fight').click();
    await finish(p);
    await expect(p.locator('.er-word')).toHaveText(word);
    if (sub) await expect(p.locator('.er-sub')).toHaveText(sub); else await expect(p.locator('.er-sub')).toHaveCount(0);
    await expect(p.locator('.ed-hero .lost')).toHaveCount(lost ? 1 : 0);
    if (lost) await expect(p.locator('.ed-hero .p.' + lost)).toHaveClass(/lost/);
    await expect(p.locator('.er .ed-row')).toHaveCount(sub ? 3 : 1);
    await p.close();
  }
});

test('no music while it is summoning, even when the tower was playing', async ({ page }) => {
  await boot(page, { summon: 'slow' });
  await page.mouse.click(5, 5);   // the first tap unlocks audio
  await tower(page);
  await expect.poll(() => music(page), { timeout: 30_000 }).toMatch(/^tower_loop_/);   // W1583
  await spar(page);
  await expect(page.locator('.es')).toBeVisible();
  await expect.poll(() => music(page)).toBe(null);
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(250); expect(await music(page)).toBe(null); }
  await page.evaluate(() => (window as any).__srv.release());
  await expect.poll(() => music(page), { timeout: 30_000 }).toBe('duel_vs_loop');
});

test('Cancel goes back to the card, and the late answer starts nothing', async ({ page }) => {
  await boot(page, { summon: 'slow' });
  await spar(page);
  await page.locator('.es .ed-quiet').click();
  expect(await cardOpen(page)).toBe(true);
  await page.evaluate(() => (window as any).__srv.release());
  await expect.poll(() => page.evaluate(() => (window as any).__srv.forfeits)).toBe(1);
  await page.waitForTimeout(600);
  expect(await cardOpen(page)).toBe(true);
  await expect(page.locator('.ed-fight')).toHaveCount(0);
});

test('an Echo that cannot come says why, over the friend\'s card', async ({ page }) => {
  await boot(page, { summon: 'fail' });
  await spar(page);
  await expect(page.locator('#aw-notice')).toContainText('This hunter needs to open the latest version of the app first.');
  expect(await cardOpen(page)).toBe(true);
});

test('EXIT in a fight asks once and goes back to the card', async ({ page }) => {
  await boot(page);
  await spar(page);
  await page.locator('.ed-fight').click();
  let asked = '';
  page.once('dialog', (d) => { asked = d.message(); d.accept(); });
  await page.locator('#arena-close').click();
  expect(asked).toBe('Leave this fight?');
  expect(await cardOpen(page)).toBe(true);
});

test('nothing opens the old Arena', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    const body = document.getElementById('arena-body')!;
    (window as any).__old = () => ['duel', 'pvplobby', 'pvpfind', 'pvpfriend', 'pvpfriendecho', 'pvpcreate', 'pvpladder', 'pvphistory'].map((a) => {
      const b = document.createElement('button'); b.setAttribute('data-ar', a); body.appendChild(b); b.click(); b.remove();
      return !!document.querySelector('.pvp-hub, .pvp-lobby, .pvp-host');
    });
  });
  await tower(page);
  expect(await page.evaluate(() => (window as any).__old())).toEqual(Array(8).fill(false));
  await expect(page.locator('#arena-body #tw-hero, #arena-body .tw-scroll, #arena-body #tw-scroll').first()).toBeAttached();
});
