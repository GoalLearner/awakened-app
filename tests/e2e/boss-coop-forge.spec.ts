/**
 * W1656 — the boss page and the co-op hunt page in the forge look (owner 2026-12-28: "Yes looks good, build it"). One
 * framed painting, then what to do: goal, bar and clock in one panel. Rare drops are a list with their odds. The old stats
 * grid is gone. Everything fits, in every language, on the smallest iPhone.
 */
import { test, expect, Page } from '@playwright/test';

const H = 3_600_000;
type Hunt = Record<string, unknown> | null;

async function boot(page: Page, o: { w?: number; h?: number; lang?: string; bosses?: Record<string, unknown>; hunt?: Hunt } = {}) {
  await page.setViewportSize({ width: o.w || 430, height: o.h || 932 });
  await page.addInitScript((a: any) => {
    (window as any).__holidayOff = true; (window as any).__shadowDice = () => 1;
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_v4_letter', 'hb_bosses_engagement_migrated', 'hb_healthkit_prompted', 'hb_notif_perm_requested', 'hb_tour_welcome_back_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_name', 'Kael'); localStorage.setItem('hb_lang', a.lang); localStorage.setItem('hb_bosses', JSON.stringify(a.bosses));
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#toast,[class*=toast],#awakened-splash,#upd-banner,#daily-insight-overlay,#daily-insight-sheet{display:none!important}'; document.head.appendChild(s); });
    if (!a.hunt) return;
    let real: any;
    const patch = (au: any) => {
      if (!au || au.__p) return; au.__p = true;
      au.getBackendUserId = () => 'me'; au.isMember = () => true;
      au.coopBossList = async () => ({ ok: true, instances: [a.hunt], auto_off: [] }); au.coopBossGet = async () => ({ ok: true, instance: a.hunt });
      au.coopBossResolve = async () => ({ ok: true, resolved: false, instance: a.hunt }); au.submitVerifiedEvents = async () => ({ ok: true });
      au.coopPacts = async () => ({ ok: true, day: '', pacts: {} }); au.coopBossEmote = async () => ({ ok: true });
    };
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) { real = v; try { patch(v); } catch (_) { /* noop */ } } });
  }, { lang: o.lang || 'en', bosses: o.bosses || {}, hunt: o.hunt || null });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).openBossFullScreen && !!(window as any).__coopOpenDashboard, null, { timeout: 15_000 });
}
const open = async (page: Page, id: string) => { await page.evaluate((b) => (window as any).openBossFullScreen(b), id); await expect(page.locator('#boss-fs-overlay')).toBeVisible({ timeout: 8000 }); };
const hunting = () => ({ the_steel_wolf: { engaged: true, engaged_at: new Date(Date.now() - 9 * H).toISOString(), hunt_started_at: Date.now() - 9 * H, hunt_expires_at: Date.now() + 15 * H, kill_count: 0, streak: 0, step_progress: 1240 } });
const beaten = () => ({ the_steel_wolf: { engaged: false, kill_count: 2, streak: 0, last_defeated_at: new Date(Date.now() - 26 * H).toISOString() } });
/** Words that leave the screen, are cut by their own box, or are too small to read. */
const wrong = (page: Page, sel: string) => page.evaluate((q) => {
  const s = document.querySelector(q) as HTMLElement, out: string[] = [];
  if (s.scrollWidth > s.clientWidth) out.push('slides sideways');
  const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement!; if (!(n.textContent || '').trim() || !p.getClientRects().length || getComputedStyle(p).visibility === 'hidden' || p.closest('.hidden-compat')) continue;
    const r = document.createRange(); r.selectNodeContents(n); const cut = getComputedStyle(p).textOverflow === 'ellipsis' && getComputedStyle(p).overflowX === 'hidden';   // a long name ends in …
    const b = (cut ? p : r).getBoundingClientRect(); if (!b.width) continue;
    if (b.left < -0.5 || b.right > innerWidth + 0.5) out.push('off the screen: ' + n.textContent);
    if (parseFloat(getComputedStyle(p).fontSize) < 14) out.push('too small: ' + n.textContent);
    const box = p.closest('button'); if (box) { const c = box.getBoundingClientRect(); if (b.top < c.top - 0.5 || b.bottom > c.bottom + 0.5 || b.left < c.left || b.right > c.right) out.push('out of its button: ' + n.textContent); }
  }
  return out;
}, sel);

test('hunting: the goal, the count and the clock share one panel, and the hunt can be stopped', async ({ page }) => {
  await boot(page, { bosses: hunting() });
  await open(page, 'the_steel_wolf');
  const goal = page.locator('.bfs-section--goal');
  await expect(goal.locator('.bfs-progress-label')).toHaveText('1,240 / 2,000 steps');
  await expect(goal.locator('#bfs-engage-since')).toHaveText(/^Ends in 1[45]h/);
  expect(await goal.locator('.bfs-bar i').evaluate((e) => (e as HTMLElement).style.width)).toBe('62%');
  const [a, b] = await Promise.all([goal.locator('.bfs-progress-label').boundingBox(), goal.locator('#bfs-engage-since').boundingBox()]);
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(4);   // one line
  await expect(page.locator('#bfs-engage-btn')).toBeHidden();
  await expect(page.locator('#bfs-disengage-btn')).toBeVisible();
  // the frame and the crest are the forge's; the old stats grid is gone
  expect(await page.locator('.bfs-hero-fade').first().evaluate((e) => getComputedStyle(document.querySelector('#boss-fs-overlay .bfs-hero-fade')!).borderImageSource)).toContain('frame-gold');
  expect(await page.locator('#bfs-rank-pill').evaluate((e) => getComputedStyle(e).backgroundImage)).toContain('crest-e');
  await expect(page.locator('#boss-fs-overlay .bfs-stats')).toHaveCount(0);
  await page.locator('#bfs-back').click();
  await expect(page.locator('#boss-fs-overlay')).toBeHidden();
});

test('not hunted, then a rank away: the button with its price, no empty bar; a locked boss names its rank', async ({ page }) => {
  await boot(page);
  await open(page, 'the_carouser');
  await expect(page.locator('#bfs-engage-btn')).toHaveText('Hunt this boss · first hunt free');
  await expect(page.locator('#bfs-souls-balance')).toBeHidden();   // free: no souls beside it
  await expect(page.locator('#bfs-progress')).toBeHidden();
  await expect(page.locator('#bfs-drops-list .bfs-drop').first()).toHaveText(/^Its shadow, \+[\d.]+% Ascent1 in 5$/);
  expect(await page.locator('#bfs-drops-list .bfs-drop').count()).toBeGreaterThan(3);
  await open(page, 'the_iron_warden');
  await expect(page.locator('#bfs-engage-preview-label')).toHaveText('Reach D rank to hunt it');
  await expect(page.locator('#bfs-rank-label')).toHaveText('D-rank boss · Aggressor');
  await expect(page.locator('#bfs-engage-btn')).toBeHidden();
});

test('beaten: one grey painting, hunt again with its price, and share', async ({ page }) => {
  await boot(page, { bosses: beaten() });
  await open(page, 'the_steel_wolf');
  await expect(page.locator('#bfs-rank-label')).toHaveText('E-rank boss · Beaten yesterday');
  await expect(page.locator('#bfs-defeated-hunt-again')).toHaveText(/^Hunt again · \d+ souls$/);
  await expect(page.locator('#bfs-defeated-share')).toBeVisible();
  await expect(page.locator('#boss-fs-overlay img[src*="steel"]')).toHaveCount(1);
  expect(await page.locator('#bfs-hero-img').evaluate((e) => getComputedStyle(e).filter)).toContain('grayscale');
  await open(page, 'the_carouser');   // the next boss is not grey
  expect(await page.locator('#bfs-hero-img').evaluate((e) => getComputedStyle(e).filter)).toBe('none');
});

const party = (n: number) => {
  const p = [{ user_id: 'me', alias: 'kael', role: 'challenger', steps: 8210, flights: 12, joined: true }, { user_id: 'm1', alias: 'wwwwwwwwwwwwwwwwwwww', role: 'ally', steps: 7380, flights: 20, joined: true }, { user_id: 'm2', alias: 'galilea', role: 'ally', steps: 3220, flights: 9, joined: true }].slice(0, n);
  return { id: 'h1', boss_id: 'the_coursing_dread', boss_rank: 'C', metric: 'both', status: 'active', result: null, role: 'challenger', auto: false, goal_steps: 20000, goal_flights: 75, reward_souls: 400, party_size: n, party: p,
    combined_steps: 18600, combined_flights: 41, part_cap: 8000, challenger: p[0], partner: p[1], starts_at: new Date(Date.now() - 7 * H).toISOString(), ends_at: new Date(Date.now() + 17 * H).toISOString(), time_remaining_ms: 17 * H, resolved_at: null, created_at: '2026-12-02 15:00:00', updated_at: '2026-12-02 15:00:00' };
};
const openCoop = async (page: Page) => { await page.evaluate(() => (window as any).__coopOpenDashboard()); await page.locator('[data-coop-hunt="h1"]').dispatchEvent('click'); await expect(page.locator('.chd-battle')).toBeVisible({ timeout: 10_000 }); };

for (const [lang, w, h] of [['en', 430, 932], ['de', 375, 667], ['fr', 375, 667], ['es', 320, 568], ['ja', 375, 667], ['ko', 320, 568], ['pt', 320, 568], ['tl', 320, 568], ['it', 320, 568]] as const) {
  test(`both pages fit: ${lang} at ${w}x${h}`, async ({ page }) => {
    test.slow();
    await boot(page, { w, h, lang, bosses: { ...hunting(), the_carouser: { engaged: false, kill_count: 1, streak: 0, last_defeated_at: new Date(Date.now() - 50 * H).toISOString() } }, hunt: party(3) });
    const bad: Record<string, string[]> = {};
    for (const id of ['the_steel_wolf', 'the_carouser', 'the_sweat_imp', 'the_iron_warden', 'the_patient_flame', 'the_sevenfold_colossus', 'the_footsore_herald']) {
      await open(page, id); await page.waitForTimeout(250);
      const x = await wrong(page, '#boss-fs-overlay'); if (x.length) bad[id] = x;
    }
    await page.locator('#bfs-back').click();
    await openCoop(page); await page.waitForTimeout(400);
    const x = await wrong(page, '#coop-fs-overlay'); if (x.length) bad.coop = x;
    expect(bad).toEqual({});
  });
}

test('the co-op hunt under way wears the forge', async ({ page }) => {
  await boot(page, { hunt: party(2) });
  await openCoop(page);
  const look = await page.evaluate(() => { const c = (q: string) => getComputedStyle(document.querySelector('#coop-fs-overlay ' + q)!); return { frame: c('.bfs-hero').borderImageSource, crest: c('.bfs-rank-pill').backgroundImage }; });
  expect(look.frame).toContain('frame-gold'); expect(look.crest).toContain('crest-c');
  await expect(page.locator('.chd-row')).toHaveCount(2);
  await expect(page.locator('.chd-emote')).toHaveCount(6);
  await expect(page.locator('.chd-strike')).toBeVisible();
  await expect(page.locator('#coop-fs-body [data-coop-action="cancel"]')).toHaveText('Leave hunt');
  await expect(page.locator('#coop-fs-overlay')).not.toHaveClass(/coop-overlay--pre/);
});

// W1657 — the pages before a hunt (owner 2026-12-28: "Yes perfect do this build it")
const SHOTS = process.env.HF_SHOTS || '';
const FR = [['r1', 'rhea', 'S+'], ['r2', 'dorn', 'A'], ['r3', 'mika', 'S'], ['r4', 'tovin', 'C'], ['r5', 'wwwwwwwwwwwwwwwwwwww', 'B'], ['r6', 'orin', 'A']].map(([user_id, alias, rankTier]) => ({ user_id, alias, rankTier }));
const pend = (boss: string, rank: string, o: Record<string, unknown>) => ({ id: 'p1', boss_id: boss, boss_rank: rank, metric: 'steps', status: 'pending', result: null, role: 'challenger', auto: false, created_at: '2026-12-02 15:00:00', updated_at: '2026-12-02 15:00:00', viewer_joined: true, my_joined: true, ...o });
const seat = (n: number, role: string, joined: boolean) => ({ ...FR[n], role, joined });
const ME = { user_id: 'me', alias: 'kael', role: 'challenger', joined: true };
const PRE: Record<string, { boss: string; list?: unknown[]; pick?: string[]; queue?: number; points?: number; souls?: number }> = {
  duo: { boss: 'the_coursing_dread' }, raid: { boss: 'the_grinning_god' }, trio: { boss: 'the_threefold_court' }, sleep: { boss: 'the_hollow_monarch' },
  locked: { boss: 'the_coursing_dread', points: 0 }, broke: { boss: 'the_coursing_dread', souls: 3 },
  pick: { boss: 'the_grinning_god', pick: ['r1', 'r2', 'r3'], list: [pend('the_grinning_god', 'S', { party_size: 2, party: [ME, seat(5, 'ally', false)], challenger: ME, partner: seat(5, 'ally', false) })] },
  fill: { boss: 'the_grinning_god', list: [pend('the_grinning_god', 'S', { party_size: 4, fill_target: 6, party: [ME, seat(0, 'ally', true), seat(1, 'ally', true), seat(4, 'ally', true)] })] },
  unanswered: { boss: 'the_grinning_god', list: [pend('the_grinning_god', 'S', { party_size: 3, fill_target: 6, party: [ME, seat(0, 'ally', true), seat(4, 'ally', false)] })] },
  wait: { boss: 'the_twin_maw', list: [pend('the_twin_maw', 'E', { goal_steps: 4000, party_size: 2, challenger: ME, partner: seat(1, 'ally', false) })] },
  wait3: { boss: 'the_threefold_court', list: [pend('the_threefold_court', 'C', { goal_steps: 9000, party_size: 3, party: [ME, seat(0, 'ally', true), seat(4, 'ally', false)] })] },
  invite: { boss: 'the_twin_maw', list: [pend('the_twin_maw', 'E', { role: 'partner', viewer_joined: false, my_joined: false, goal_steps: 4000, party_size: 2, challenger: { ...FR[0], joined: true }, partner: { ...ME, role: 'partner', joined: false } })] },
  queue: { boss: 'the_grinning_god', queue: 3 },
};
async function pre(page: Page, k: string, o: { w?: number; h?: number; lang?: string } = {}) {
  const s = PRE[k];
  await page.addInitScript((a: any) => {
    localStorage.setItem('hb_points', String(a.points)); localStorage.setItem('hb_souls', JSON.stringify({ balance: a.souls, totalEarned: 9400, totalSpent: 0, lastDailyBonusDate: '2999-01-01' }));
    (window as any).__calls = [];
    let real: any;
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) {
      real = v; if (!v || v.__q) return; v.__q = true;
      try {
        v.getBackendUserId = () => 'me'; v.isMember = () => false; v.fetchFriends = async () => ({ ok: true, friends: a.friends });
        v.coopBossList = async () => ({ ok: true, instances: a.list, auto_off: [] }); v.coopBossGet = async () => ({ ok: true, instance: a.list[0] }); v.submitVerifiedEvents = async () => ({ ok: true });
        v.raidQueueStatus = async () => (a.queue ? { ok: true, queued: true, boss_id: a.boss, waiting: a.queue } : { ok: true, queued: false });
        ['coopBossCreate', 'coopBossJoin', 'coopBossCancel', 'coopBossDecline'].forEach((n) => { if (typeof v[n] === 'function') v[n] = async (...x: unknown[]) => { (window as any).__calls.push([n, x]); return { ok: false, code: 'NETWORK' }; }; });
      } catch (_) { /* noop */ }
    } });
  }, { points: s.points ?? 60000, souls: s.souls ?? 4860, friends: FR, list: s.list || [], queue: s.queue || 0, boss: s.boss });
  await boot(page, o);
  await page.evaluate((b) => (window as any).openCoopSheet(b), s.boss);
  await expect(page.locator('#coop-fs-overlay')).toHaveClass(/coop-overlay--pre/);
  const body = page.locator('#coop-fs-body');
  if (s.pick) {
    await expect(body.locator('[data-coop-action]').first()).toBeAttached();
    await page.evaluate(() => { const x = document.createElement('button'); x.setAttribute('data-coop-action', 'invite'); document.getElementById('coop-fs-body')!.appendChild(x); x.click(); });
    for (const id of s.pick) await body.locator(`[data-user-id="${id}"]`).click();
  } else await expect(body.locator(k === 'queue' ? '.coop-finder-count' : '.coop-panel').first()).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(700);
  // the page starts under the painting's frame, never on it
  const [frame, first] = await Promise.all([page.locator('#coop-fs-overlay .bfs-hero').boundingBox(), body.locator('.coop-panel,.coop-call,.coop-finder-count').first().boundingBox()]);
  expect(first!.y).toBeGreaterThanOrEqual(frame!.y + frame!.height + 8);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${k}-${o.lang || 'en'}-${o.w || 430}.png` });
  return body;
}

test('before a hunt: goal, who and how long, reward, the button, then drops with odds', async ({ page }) => {
  const b = await pre(page, 'duo');
  await expect(b.locator('.coop-goal-big')).toHaveText('8,000'); await expect(b.locator('.coop-goal-unit')).toHaveText('steps together');
  await expect(b.locator('.coop-goal-sub')).toHaveText('Two hunters · 24 hours');
  await expect(b.locator('.coop-goal-card .coop-foot')).toHaveText(['Every hunter earns 100 souls and a chance at its relics when it falls.', 'Entrance: 50 souls each']);
  await expect(b.locator('[data-coop-action="invite"]')).toHaveText('Recruit a hunter');
  await expect(b.locator('.ah-btn1')).toBeVisible();   // Chase this boss
  await expect(b.locator('.bfs-drop').first()).toHaveText('Blood Moon background1 in 100');
  await expect(b.locator('.coop-lead')).toContainText('lives for the chase');
  await b.locator('[data-coop-action="invite"]').click();
  await expect(b.locator('.coop-friend')).toHaveCount(6);
  await b.locator('[data-coop-action="pick-cancel"]').click();
  await expect(b.locator('.coop-goal-big')).toBeVisible();
});

test('the raid: both goals, 4 to 6 hunters, the warning, and the finder', async ({ page }) => {
  const b = await pre(page, 'raid');
  await expect(b.locator('.coop-goal-row')).toHaveText(['200,000 steps', '200 flights']);
  await expect(b.locator('.coop-goal-sub')).toHaveText('Together · 4 to 6 hunters · 80 hours');
  await expect(b.locator('.coop-goal-warn')).toHaveText('Below a full party of 6 it is merciless. The goal never shrinks.');
  await expect(b.locator('[data-coop-action="invite"]')).toHaveText('Recruit your party');
  await expect(b.locator('[data-coop-action="find"]')).toHaveText('Find a party');
});

test('a rank away, and too few souls: the button says what is missing', async ({ page }) => {
  const b = await pre(page, 'locked');
  await expect(b.locator('.coop-cta')).toHaveText('Reach C rank to summon'); await expect(b.locator('.coop-cta')).toBeDisabled();
});
test('too few souls', async ({ page }) => {
  const b = await pre(page, 'broke');
  await expect(b.locator('.coop-cta')).toHaveText(/^Need \d+ more souls$/); await expect(b.locator('.coop-cta')).toBeDisabled();
});

test('choosing hunters: ticks, the seats left, why a friend cannot come, and what is sent', async ({ page }) => {
  const b = await pre(page, 'pick');
  await expect(b.locator('.coop-picker-head')).toHaveText('Select your allies · 3/5');
  await expect(b.locator('.coop-friend--selected')).toHaveCount(3);
  await expect(b.locator('.coop-friend--locked .coop-friend-need').last()).toHaveText('Waiting for orin to accept.');
  await expect(b.locator('.coop-foot').first()).toContainText('2 seats still open');
  await expect(b.locator('[data-coop-action="pick-confirm-fill"]')).toHaveText('Summon and fill the rest');
  await b.locator('[data-user-id="r3"]').click();
  await expect(b.locator('.coop-friend--selected')).toHaveCount(2);
});

test('waiting: who is in, who is not, start or cancel', async ({ page }) => {
  const b = await pre(page, 'fill');
  await expect(b.locator('.coop-picker-head')).toHaveText('Party 4/6');
  await expect(b.locator('.coop-in')).toHaveCount(4); await expect(b.locator('.coop-partner-row--open')).toHaveText('2 open seatsSearching…');
  await expect(b.locator('[data-coop-action="start"]')).toHaveText('Start with 4'); await expect(b.locator('[data-coop-action="start"]')).toBeEnabled();
  await expect(b.locator('[data-coop-action="cancel"]')).toHaveText('Cancel summons');
});
test('waiting with an unanswered seat: no search yet, no start', async ({ page }) => {
  const b = await pre(page, 'unanswered');
  await expect(b.locator('.coop-wait')).toHaveText(['Waiting']); await expect(b.locator('[data-coop-action="start"]')).toBeDisabled();
});
test('waiting for one friend, and for a trio', async ({ page }) => {
  const b = await pre(page, 'wait');
  await expect(b.locator('.coop-seat-name')).toHaveText(['You', 'dorn']); await expect(b.locator('.coop-picker-head')).toHaveText('Party 1/2');
  await expect(b.locator('[data-coop-action="cancel"]')).toHaveText('Cancel invite');
});

test('a summons: who calls, the goal, the fee; join and decline reach the server', async ({ page }) => {
  const b = await pre(page, 'invite');
  await expect(page.locator('#coop-fs-name')).toBeVisible(); await expect(page.locator('#coop-fs-rank')).toBeVisible();
  await expect(b.locator('.coop-call')).toHaveText('rhea summons you'); await expect(b.locator('.coopsm-cry')).toHaveText('“Stand with me against The Twin Maw.”');
  await expect(b.locator('.coop-goal-row')).toHaveText('4,000 steps together'); await expect(b.locator('.coop-goal-sub')).toHaveText('You and rhea · 24 hours from when you join');
  await expect(b.locator('.coop-foot')).toHaveText(/^Entrance fee: \d+ souls\.$/);
  await expect(b.locator('[data-coop-action="decline"]')).toHaveText('Decline');
  await b.locator('[data-coop-action="join"]').click();
  await expect.poll(() => page.evaluate(() => (window as any).__calls.length)).toBeGreaterThan(0);
});

test('the raid queue: how many of how many, and the way out', async ({ page }) => {
  const b = await pre(page, 'queue');
  await expect(b.locator('.coop-finder-count')).toHaveText('3 of 4'); await expect(b.locator('.coop-finder-seats i.on')).toHaveCount(3);
  await expect(b.locator('[data-coop-action="find-cancel"]')).toHaveText('Leave queue');
});

for (const [lang, w, h] of [['en', 430, 932], ['de', 375, 667], ['fr', 375, 667], ['es', 320, 568], ['ja', 375, 667], ['ko', 320, 568], ['pt', 320, 568], ['tl', 320, 568], ['it', 320, 568]] as const) for (const k of Object.keys(PRE)) {
  test(`before a hunt fits: ${k}, ${lang} at ${w}x${h}`, async ({ page }) => { await pre(page, k, { w, h, lang }); expect(await wrong(page, '#coop-fs-overlay')).toEqual([]);
    if (lang !== 'en') expect((await page.locator('#coop-fs-body').innerText()).replace(lang === 'tl' ? /\b(hunter|souls)\b/g : /^$/, '')).not.toMatch(/\b(hunters?|souls|every|together|summons?|seat|waiting|party|you|hours|chase|recruit|queue)\b/i); });
}
