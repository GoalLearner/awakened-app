/**
 * W1689 - a fighter must never stay blurred after a move (owner 2026-12-29, a spar on his iPhone: Ricin used Reckoning and
 * stood there as a smear while it was already "Your move"). The dash moves faded the attacker out with a blur() filter; the
 * pose ended on time, but iOS could keep the blurred layer on screen. No pose uses blur() now: the fade alone hides the step.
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
    // a socket the test speaks through
    w.WebSocket = class { static OPEN = 1; readyState = 1; addEventListener(t: string, f: any) { if (t === 'open') setTimeout(() => f({}), 0); if (t === 'message') w.__push = (m: any) => f({ data: JSON.stringify(m) }); } close() {} send() {} };
    w.__state = () => state();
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

test('the foe is sharp again after Reckoning, and is never blurred on the way', async ({ page }) => {
  await boot(page);
  await spar(page);
  await page.locator('.ed-fight').click();
  await expect(page.locator('#pvp-status')).toContainText('Your move');
  const log = await page.evaluate(async () => {
    const w = window as any, spot = document.getElementById('pkb-spot-b')!, spr = spot.querySelector('.spr') as HTMLElement;
    const st = Object.assign(w.__state(), { type: 'turn_result', turn: 2 });
    st.events = [{ t: 'hit', side: 'b', dmg: 90, crit: false, moveId: 'reckoning', gl: 'sword', eff: 1, hpP: 510, text: 'Galilea — Reckoning for 90!' }];
    st.me = Object.assign({}, st.me, { hp: 510 });
    w.__push(st);
    const seen = { vanish: false, blur: [] as string[], at: 0, cls: '', filter: '', opacity: '' };
    const t0 = performance.now();
    while (performance.now() - t0 < 9000) {
      const cs = getComputedStyle(spr);
      if (/mp-vanish/.test(spot.className)) seen.vanish = true;
      if (/blur\(/.test(cs.filter) && !/blur\(0px\)/.test(cs.filter)) seen.blur.push(Math.round(performance.now() - t0) + ' ' + cs.filter.slice(0, 40));
      if (seen.vanish && /Your move/.test(document.getElementById('pvp-status')!.textContent || '')) { seen.at = performance.now() - t0; seen.cls = spot.className; seen.filter = cs.filter; seen.opacity = cs.opacity; break; }
      await new Promise((r) => requestAnimationFrame(r));
    }
    return seen;
  });
  expect(log.vanish).toBe(true);                       // the move really played
  expect(log.blur).toEqual([]);
  expect(log.cls).not.toMatch(/\bm[pg]-/);             // his turn: the pose is over
  expect(Number(log.opacity)).toBe(1);
});

test('no fighter pose uses a blur filter', async ({ page }) => {
  await page.goto('/');
  const bad = await page.evaluate(() => { const out: string[] = []; for (const s of Array.from(document.styleSheets)) { let r: any; try { r = s.cssRules; } catch (_) { continue; } for (const x of Array.from(r) as any[]) if (x.selectorText && /\.pkb-spot\.m[pgr]-[^ ]* \.spr/.test(x.selectorText) && /blur\(/.test(x.style.filter)) out.push(x.selectorText); } return out; });
  expect(bad).toEqual([]);
});
