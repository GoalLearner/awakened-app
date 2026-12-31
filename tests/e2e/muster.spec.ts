/**
 * Awakened — The Muster (W1255): the Worldgate and the Raids in one sheet.
 *
 * Owner 2026-11-20: "It would also be cool if there was a tab here that has the world gate boss and another tab that
 * you can see raid performance per teams because these two are big team battles" → the Claude Design handoff
 * "The Muster - Worldgate + Raids" → "yes port the muster". Pinned here:
 *   - two tabs; Home's world boss bar opens Worldgate, the Raid gate opens Raids, the last tab is remembered;
 *   - Raids: your team first (pace bars, the six, one tag each, the left-behind line), the others ranked by progress,
 *     a team card opens into its members, recently finished raids;
 *   - not in a raid: the next draw counts real opens; no raids: the quiet card.
 */
import { test, expect, Page } from '@playwright/test';

// this week's gate, by the Pacific day as the app counts it (_wgThisWeek): CI runs in UTC, where Sunday starts at 4 PM PST on Saturday
const SUN = (() => { const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()).split('-').map(Number); const d = new Date(Date.UTC(y, m - 1, day)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); })();
const WG = { at: Date.now(), week: SUN, hp: 1061723, pool: 658268, status: 'open', my: 14862, floor: 15000, souls: 200,
  hunters: 29, guild: { steps: 96412, hunters: 3 }, my_rank: 4, top: [{ alias: 'Kestrel', steps: 41880, rank_tier: 'S' }],
  wall: [], wall_count: 0, recent: [{ alias: 'Thane', steps: 1204 }], rallied: false, kill: null, days_needed: 0, my_days: 3, waiting: 0 };

async function boot(page: Page) {
  await page.addInitScript(([wg]: [Record<string, unknown>]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const st = document.createElement('style'); st.id = 'e2e-splash-kill'; st.textContent = css; root.appendChild(st); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__mu')) return; sessionStorage.setItem('__mu', '1');
      ['hb_onboarding_seen_v2', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_bosses_engagement_migrated', 'hb_welcomed'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_name', 'Richie');
      localStorage.setItem('hb_habits', JSON.stringify([{ id: 'mu-read', name: 'Read', emoji: '•', difficulty: 'easy', type: 'build' }]));
      const d = new Date();
      localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
      localStorage.setItem('hb_worldgate_v1', JSON.stringify({ ...wg, at: Date.now() }));
      localStorage.setItem('hb_crown_roster_v1', JSON.stringify({ at: Date.now(), list: [{ alias: 'Richie', role: 'owner' }, { alias: 'RenDIESEL', role: 'mod' }] }));   // W1256
    } catch (_) { /* noop */ }
  }, [WG] as [Record<string, unknown>]);
  await page.goto('/');
  await expect(page.locator('#tab-habits')).toBeVisible({ timeout: 15_000 });
}

const H = 3_600_000;
function feed(kind: 'in' | 'out' | 'none', waiting = false) {
  const now = Date.now(), starts = new Date(now - 41 * H).toISOString(), ends = new Date(now + 39 * H).toISOString();
  const m = (alias: string, rank: string, steps: number, flights: number, x: Record<string, unknown> = {}) => ({ alias, rank, steps, flights, ...x });
  const raids = kind === 'none' ? [] : [
    { id: 'kestrel', mine: false, starts_at: starts, ends_at: ends, banked_steps: 0, banked_flights: 0, ...(waiting ? { waiting: true } : {}),
      members: [m('Kestrel', 'S', 46395, 26), m('Oriel', 'A', 11177, 14), m('Thane', 'B', 9189, 8), m('Vey', 'C', 0, 0), m('Lumen', 'D', 0, 0), m('Sable', 'B', 0, 0)] },
    { id: 'mine', mine: kind === 'in', starts_at: starts, ends_at: ends, banked_steps: 4210, banked_flights: 0, ...(waiting ? { waiting: true } : {}),
      members: [m('Richie', 'B', 10281, 12, kind === 'in' ? { me: true } : {}), m('Marrow', 'A', 8171, 10), m('Pike', 'C', 5143, 6),
        m('Ashby', 'D', 0, 0, { away: true }), m('Corin', 'B', 0, 0, { sub: true }), m('Wren', 'E', 0, 0)] },
  ];
  return { ok: true, boss_id: 'the_grinning_god', goal_steps: 200000, goal_flights: 200, window_hours: 80, raids,
    finished: [{ won: true, hours: 61, mvp: 'Kestrel', pct: 100, at: '2026-11-17T20:00:00Z' }, { won: false, hours: null, mvp: null, pct: 74, at: '2026-11-15T08:00:00Z' }],
    draw: { opens: 3, need: 5, days: [true, false, true, false, false, false, true], in_raid: kind === 'in' } };
}
async function stubRaids(page: Page, kind: 'in' | 'out' | 'none', waiting = false) {
  await page.evaluate((f) => { (window as any).Auth.coopRaidsLive = async () => f; }, feed(kind, waiting));
}

test.describe('W1255 — Team Battles (the handoff named it The Muster)', () => {
  test('two tabs: Home\'s world boss bar opens Worldgate; switching shows Raids; the last tab is remembered', async ({ page }) => {
    await boot(page);
    await stubRaids(page, 'in');
    await page.evaluate(() => (window as any).__worldgate.open());
    const frame = page.locator('.mu-wrap .mu-frame');
    await expect(frame).toHaveAttribute('data-tab', 'wg');
    await expect(page.locator('.mu-eye')).toContainText('Team Battles');
    await expect(page.locator('[data-pane="wg"] .mu-foe h2')).not.toBeEmpty();
    await expect(page.locator('[data-pane="wg"] .mu-clock')).toContainText(/New boss/);   // W1325 — was "A new boss rises"
    await expect(page.locator('[data-pane="wg"] .mu-share .mu-sv')).toContainText('Walk 138 more for the Kill Wall');   // the true 15,000 rule
    await expect(page.locator('.mu-tab[data-mu-go="wg"] em')).toHaveText('62%');
    await page.locator('.mu-tab[data-mu-go="raids"]').click();
    await expect(frame).toHaveAttribute('data-tab', 'raids');
    await expect(page.locator('.mu-tab[data-mu-go="raids"] em')).toContainText('2 live');
    expect(await page.evaluate(() => localStorage.getItem('hb_muster_tab'))).toBe('raids');
    await page.locator('.mu-x').click();
    await expect(page.locator('.mu-wrap')).toHaveCount(0);
    // the Raid gate opens Raids
    await page.evaluate(() => (window as any).__openMembersHall());
    await expect(page.locator('.mu-wrap .mu-frame')).toHaveAttribute('data-tab', 'raids');
  });

  test('Raids, in a raid: your team first, its pace, its six with one tag each and what left; the others ranked; a card opens', async ({ page }) => {
    await boot(page);
    await stubRaids(page, 'in');
    await page.evaluate(() => (window as any).__muster.open('raids'));
    const team = page.locator('[data-pane="raids"] .mu-team');
    await expect(team).toBeVisible({ timeout: 8_000 });
    await expect(team.locator('.mu-tk')).toHaveText('Your team');
    await expect(team.locator('.mu-tr')).toHaveText('2nd of 2 teams');
    await expect(team.locator('.mu-tl b')).toHaveText('39h left');
    await expect(team.locator('.mu-pace.steps .mu-tag')).toHaveText('Behind');
    await expect(team.locator('.mu-pace.steps .mu-pv')).toContainText('27,805 / 200,000');   // 23,595 walked + 4,210 left behind
    await expect(team.locator('.mu-mem')).toHaveCount(6);
    await expect(team.locator('.mu-mt.mvp')).toHaveCount(1);
    await expect(team.locator('.mu-mem').filter({ hasText: 'ashby' }).locator('.mu-mt.away')).toHaveText('Away');
    await expect(team.locator('.mu-mem').filter({ hasText: 'corin' }).locator('.mu-mt.sub')).toHaveText('Stand-in');
    await expect(team.locator('.mu-left')).toContainText('From hunters who left: 4,210 steps');
    const card = page.locator('[data-pane="raids"] .mu-tc');
    await expect(card).toHaveCount(1);
    await expect(card.locator('.mu-tn')).toHaveText("kestrel's team");
    await expect(card.locator('.mu-mk')).toHaveCount(6);
    await card.click();
    await expect(card).toHaveClass(/is-open/);
    await expect(card.locator('.mu-tbody .mu-mem')).toHaveCount(6);
    await card.click();
    await expect(card).not.toHaveClass(/is-open/);
    const fins = page.locator('[data-pane="raids"] .mu-fin');
    await expect(fins).toHaveCount(2);
    await expect(fins.first()).toContainText('Won');
    await expect(fins.first()).toContainText('61h');
    await expect(fins.nth(1)).toContainText('Time ran out');
    await expect(fins.nth(1)).toContainText('74%');
    const text = await page.locator('[data-pane="raids"]').innerText();
    expect(text).not.toMatch(/\bfell(ed)?\b/i);
  });

  test('Raids, not in a raid: the next draw counts real opens and every raid stays watchable; no raids: the quiet card', async ({ page }) => {
    await boot(page);
    await stubRaids(page, 'out');
    await page.evaluate(() => (window as any).__muster.open('raids'));
    const draw = page.locator('[data-pane="raids"] .mu-draw');
    await expect(draw).toBeVisible({ timeout: 8_000 });
    await expect(draw.locator('.mu-dn')).toContainText('3');
    await expect(draw.locator('.mu-dn')).toContainText('of 5 opens');
    await expect(draw.locator('.mu-days i.on')).toHaveCount(3);
    await expect(draw.locator('.mu-dc')).toHaveText('5 opens in 7 days gets you drawn.');   // W1326
    // W1326 — owner 2026-11-26: fewer words on the Raids tab
    const rp = page.locator('[data-pane="raids"]');
    for (const gone of ['Raid boss', 'ranked by progress', 'under way ·', 'MVP so far', 'Pace ·', 'Hall of Fame']) await expect(rp).not.toContainText(gone);
    await expect(rp.locator('.mu-live')).toContainText('hunters in raids');
    await expect(page.locator('[data-pane="raids"] .mu-team')).toHaveCount(0);
    await expect(page.locator('[data-pane="raids"] .mu-tc')).toHaveCount(2);
    await page.locator('.mu-x').click();
    await expect(page.locator('.mu-wrap')).toHaveCount(0);
    await stubRaids(page, 'none');
    await page.evaluate(() => { localStorage.removeItem('hb_muster_raids_v1'); });
    await page.evaluate(() => (window as any).__muster.open('raids'));
    await expect(page.locator('[data-pane="raids"] .mu-quiet')).toContainText('Next raid forms at 6 free hunters.', { timeout: 8_000 });   // W1326
    await expect(page.locator('.mu-tab[data-mu-go="raids"] em')).toHaveText('0 live');
  });

  // W1256 — owner 2026-11-20: "Make sure that me and rendisel have our crowns on these new screens as well"
  test('the owner and the moderator wear their crowns on every name on both tabs; nobody else does', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('hb_worldgate_v1')!);
      c.top = [{ alias: 'RenDIESEL', steps: 30112, rank_tier: 'A' }, { alias: 'Kestrel', steps: 18220, rank_tier: 'S' }];
      c.recent = [{ alias: 'Richie', steps: 900 }, { alias: 'Kestrel', steps: 400 }];
      c.wall = [{ alias: 'RenDIESEL' }, { alias: 'Kestrel' }]; c.wall_count = 2;
      localStorage.setItem('hb_worldgate_v1', JSON.stringify(c));
    });
    const f = feed('in') as any;
    f.raids[0].members[0].alias = 'RenDIESEL';   // the other team's leading walker
    f.finished[0].mvp = 'RenDIESEL';
    await page.evaluate((x) => { (window as any).Auth.coopRaidsLive = async () => x; }, f);
    await page.evaluate(() => (window as any).__worldgate.open());
    const wg = page.locator('[data-pane="wg"]');
    const crowns = (loc: any) => loc.locator('.name-crown').count();
    await expect(wg.locator('.mu-row').first()).toBeVisible({ timeout: 8_000 });
    expect(await crowns(wg.locator('.mu-row').filter({ hasText: 'richie' }))).toBe(1);   // Recent strikes
    expect(await crowns(wg.locator('.mu-row').filter({ hasText: 'kestrel' }))).toBe(0);
    await page.locator('[data-wg-tab="rank"]').click();
    await expect(wg.locator('.mu-hrow').first()).toBeVisible();
    expect(await crowns(wg.locator('.mu-hrow').filter({ hasText: 'rendiesel' }))).toBe(1);   // Top hunters
    expect(await crowns(wg.locator('.mu-hrow').filter({ hasText: 'kestrel' }))).toBe(0);
    await page.locator('[data-wg-tab="kill"]').click();
    expect(await crowns(wg.locator('.mu-wn').filter({ hasText: 'rendiesel' }))).toBe(1);   // the Kill Wall
    expect(await crowns(wg.locator('.mu-wn').filter({ hasText: 'kestrel' }))).toBe(0);
    await page.locator('.mu-tab[data-mu-go="raids"]').click();
    const rd = page.locator('[data-pane="raids"]');
    await expect(rd.locator('.mu-team')).toBeVisible({ timeout: 8_000 });
    expect(await crowns(rd.locator('.mu-team .mu-mem').filter({ hasText: 'richie' }))).toBe(1);   // your team
    expect(await crowns(rd.locator('.mu-team .mu-mem').filter({ hasText: 'marrow' }))).toBe(0);
    const card = rd.locator('.mu-tc');
    expect(await crowns(card.locator('.mu-tn'))).toBe(1);   // "rendiesel[crown]'s team"
    await expect(card.locator('.mu-tn')).toHaveText("rendiesel's team");
    await card.click();
    expect(await crowns(card.locator('.mu-tbody .mu-mem').filter({ hasText: 'rendiesel' }))).toBe(1);
    expect(await crowns(card.locator('.mu-tbody .mu-mem').filter({ hasText: 'oriel' }))).toBe(0);
    expect(await crowns(rd.locator('.mu-fin').first())).toBe(1);   // MVP rendiesel on a finished raid
    expect(await crowns(rd.locator('.mu-fin').nth(1))).toBe(0);
  });
});

// W1263 — owner 2026-11-20: short teams wait for hunters instead of closing (server W1262 sends waiting: true).
test.describe('W1263 — a team waiting for hunters', () => {
  test('your team and another team say they are waiting; the clock is stopped', async ({ page }) => {
    await boot(page);
    await stubRaids(page, 'in', true);
    await page.evaluate(() => (window as any).__muster.open('raids'));
    const team = page.locator('[data-pane="raids"] .mu-team');
    await expect(team).toBeVisible({ timeout: 8_000 });
    await expect(team.locator('.mu-tl b')).toHaveText('Waiting');
    await expect(team.locator('.mu-tl span')).toHaveText(/Clock stopped · 39h left/i);
    await expect(team.locator('.mu-wait')).toHaveText('Needs more hunters.');   // W1326 — "Clock stopped" above says the rest
    const card = page.locator('[data-pane="raids"] .mu-tc');
    await expect(card.locator('.mu-ttl')).toHaveText(/^Waiting$/i);   // W1326
  });
  test('a running team shows its hours, never the waiting label', async ({ page }) => {
    await boot(page);
    await stubRaids(page, 'in');
    await page.evaluate(() => (window as any).__muster.open('raids'));
    await expect(page.locator('[data-pane="raids"] .mu-team .mu-tl b')).toHaveText('39h left', { timeout: 8_000 });
    await expect(page.locator('[data-pane="raids"] .mu-wait')).toHaveCount(0);
    await expect(page.locator('[data-pane="raids"] .mu-ttl.is-wait')).toHaveCount(0);
  });
});

// W1354 — the Hall of Fame podium (Claude Design handoff 14, "Hall of Fame · The Grinning God"; owner 2026-11-28), in place of
// W1282's "Fastest clears" rows. HOF_SHOTS=<dir> saves phone-size screenshots for the owner.
test.describe('W1354 — the Grinning God Hall of Fame podium', () => {
  const SHOTS = process.env.HOF_SHOTS || '';
  const DAY = 24 * H;
  const crew = (list: [string, number, Record<string, unknown>?][]) => list.map(([alias, pct, x], i) => ({ alias, rank: 'A', pct, ...(i ? {} : { mvp: true }), ...(x || {}) }));
  const A = crew([['Galilea', 26], ['Ky22', 21], ['Kestrel', 20], ['Thane', 14], ['Wren', 10], ['Zara', 9]]);
  const Bm = crew([['Marrow', 26], ['Lynne', 23], ['Richie', 19, { me: true }], ['Pike', 15], ['Corin', 11], ['Ashby', 6]]);
  const C = crew([['Brannoc', 25], ['Ilse', 22], ['Dorran', 20], ['Quill', 16], ['Hesper', 10], ['Rook', 7]]);
  const cl = (id: string, hh: number, mm: number, ago: number, members: unknown[]) => ({ id, ms: hh * H + mm * 60_000, at: new Date(Date.now() - ago).toISOString(), members });
  const FULL = (ago = 2 * DAY + H) => ({ hall: [cl('g', 65, 12, ago, A), cl('m', 72, 5, 9 * DAY, Bm), cl('b', 73, 30, 5 * DAY, C)], hall_clears: 9, throne: { alias: 'Marrow', ms: 72 * H + 5 * 60_000 } });
  async function open(page: Page, x: Record<string, unknown>, shot?: string, kind: 'in' | 'out' = 'out') {
    await page.evaluate((f) => { (window as any).Auth.coopRaidsLive = async () => f; }, { ...feed(kind), ...x });
    await page.evaluate(() => (window as any).__muster.open('raids'));
    const tb = page.locator('[data-pane="raids"] .mu-podium');
    await expect(tb).toBeVisible({ timeout: 8_000 });
    if (shot && SHOTS) {
      await page.waitForTimeout(1800);
      await tb.evaluate((e) => e.scrollIntoView({ block: 'end' }));
      await page.waitForTimeout(500);
      await page.locator('.mu-wrap').screenshot({ path: SHOTS + '/' + shot + '.png' });
    }
    return tb;
  }
  const sec = (page: Page) => page.locator('[data-pane="raids"] .mu-hf-sec');
  const seen = (page: Page) => page.evaluate(() => localStorage.getItem('hb_mu_throne_seen_v1'));
  const noFell = async (page: Page) => expect(await page.locator('[data-pane="raids"]').innerText()).not.toMatch(/\bfell(ed)?\b/i);

  test('no clears yet: the throne is unclaimed and all three plinths wait', async ({ page }) => {
    await boot(page);
    const tb = await open(page, { hall: [], hall_clears: 0, throne: null }, 'hof-1-empty');
    await expect(sec(page)).toHaveText(/Hall of Fame\s*No clears yet/i);
    await expect(tb.locator('.mu-podium-unc')).toHaveText('Unclaimed');
    expect(await tb.locator('.mu-podium-unc').evaluate((e) => getComputedStyle(e).marginTop)).toBe('14px');
    await expect(tb.locator('.mu-podium-col.is-un')).toHaveCount(3);
    await expect(tb.locator('.mu-hf-from')).toHaveText('No team has cleared the Grinning God. The fastest clear inside 80 hours takes the throne.');
    await expect(page.locator('[data-pane="raids"] .mu-fin')).toHaveCount(0);
    await expect(page.locator('[data-pane="raids"] .mu-sec').filter({ hasText: /Fastest clears/i })).toHaveCount(0);
  });
  test('first clear: #1 is claimed, #2 and #3 stay open, the floor gives the time to beat', async ({ page }) => {
    await boot(page);
    const tb = await open(page, { hall: [cl('m', 72, 5, 2 * DAY + H, Bm)], hall_clears: 1, throne: null }, 'hof-2-first');
    await expect(sec(page)).toHaveText(/1 clear$/i);
    await expect(tb.locator('.mu-podium-col.p1 .mu-hf-t')).toHaveText('72h05m');
    await expect(tb.locator('.mu-podium-col.p1 .mu-podium-tn')).toHaveText("marrow's team");
    await expect(tb.locator('.mu-podium-col.p1 .mu-podium-held')).toHaveText('Held 2 days');
    await expect(tb.locator('.mu-podium-col.is-un .mu-podium-tn')).toHaveText(['Unclaimed', 'Unclaimed']);
    await expect(tb.locator('.mu-hf-from')).toHaveText('First to clear it. Beat 72h 05m to take the throne.');
    await expect(tb).not.toHaveAttribute('data-mu-throne', /.*/);   // nothing was taken, nothing plays
  });
  test('two clears: the first team dropped to #2 and is named on the floor; #3 is open', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => localStorage.setItem('hb_mu_throne_seen_v1', 'g'));
    const f = FULL();
    const tb = await open(page, { ...f, hall: f.hall.slice(0, 2), hall_clears: 2 }, 'hof-3-two');
    await expect(tb.locator('.mu-podium-col.is-un')).toHaveCount(1);
    await expect(tb.locator('.mu-podium-col.p3')).toHaveClass(/is-un/);
    await expect(tb.locator('.mu-hf-from')).toHaveText(/Took the throne from marrow's team\s*72h 05m/);
  });
  test('full podium: 2 · 1 · 3, six names each by share, the MVP first and stamped, you in gold, the crowns', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => localStorage.setItem('hb_mu_throne_seen_v1', 'g'));
    const tb = await open(page, FULL(), 'hof-4-full', 'in');
    await expect(sec(page)).toHaveText(/9 clears$/i);
    expect(await tb.locator('.mu-podium-ord').allTextContents()).toEqual(['2', '1', '3']);
    expect(await tb.locator('.mu-hf-t').allTextContents()).toEqual(['72h05m', '65h12m', '73h30m']);
    for (const p of ['p1', 'p2', 'p3']) {
      const n = tb.locator('.mu-podium-col.' + p + ' .mu-podium-n');
      await expect(n).toHaveCount(6);
      await expect(n.first().locator('.mu-hf-stamp')).toHaveText('MVP');
      await expect(tb.locator('.mu-podium-col.' + p + ' .mu-hf-stamp')).toHaveCount(1);
      const pct = (await n.locator('b').allTextContents()).map((t) => parseInt(t, 10));
      expect(pct.reduce((a, b) => a + b, 0)).toBe(100);
      expect(pct).toEqual([...pct].sort((a, b) => b - a));
    }
    const you = tb.locator('.mu-podium-n.you');
    await expect(you).toHaveCount(1);
    await expect(you).toContainText(/richie/i);
    expect(await you.locator('em').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(245, 184, 66)');
    await expect(you.locator('.name-crown')).toHaveCount(1);
    await expect(tb.locator('.name-crown')).toHaveCount(1);
    await expect(tb).not.toHaveClass(/is-play/);   // already watched
    expect(await tb.locator('.mu-hf-from').evaluate((e) => getComputedStyle(e).padding)).toBe('12px 14px 13px');   // the frame's p reset must not flatten it
    await noFell(page);
    // nothing spills out of a plinth (the six fit)
    const over = await tb.locator('.mu-podium-pl').evaluateAll((els) => els.map((e) => e.scrollHeight - e.clientHeight));
    expect(Math.max(...over)).toBeLessThanOrEqual(0);
  });
  test('the six still fit at 375 and 320 wide with long names', async ({ page }) => {
    const long = crew([['Christopherson_the_2nd', 26], ['Cra3ysexycool', 21], ['Anthony-Edwards', 20], ['Nightfall_Hunter99', 14], ['ABCDEFGHIJKLMNOPQRST', 10], ['Zara', 9]]);
    for (const w of [375, 320]) {
      await page.setViewportSize({ width: w, height: 700 });
      await boot(page);
      await page.evaluate(() => localStorage.setItem('hb_mu_throne_seen_v1', 'g'));
      const tb = await open(page, { ...FULL(), hall: [cl('g', 65, 12, 2 * DAY + H, long), cl('m', 72, 5, 9 * DAY, long), cl('b', 73, 30, 5 * DAY, long)] });
      const over = await tb.locator('.mu-podium-pl').evaluateAll((els) => els.map((e) => e.scrollHeight - e.clientHeight));
      expect(Math.max(...over)).toBeLessThanOrEqual(0);
      expect(await tb.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    }
  });
  test('throne taken: waits until the podium is on screen, counts down, lands, and plays once', async ({ page }) => {
    await boot(page);
    await page.setViewportSize({ width: 390, height: 560 });   // the podium starts below the fold
    await page.evaluate((f) => { (window as any).Auth.coopRaidsLive = async () => f; }, { ...feed('in'), ...FULL(3 * H) });
    await page.evaluate(() => (window as any).__muster.open('raids'));
    const tb = page.locator('[data-pane="raids"] .mu-podium'), time = tb.locator('.mu-podium-col.p1 .mu-hf-t');
    await expect(tb).toHaveClass(/is-wait/, { timeout: 8_000 });
    await expect(time).toHaveText('72h05m');   // the old record
    await page.waitForTimeout(1200);
    await expect(tb).toHaveClass(/is-wait/);
    expect(await seen(page)).toBeNull();
    await tb.evaluate((e) => e.scrollIntoView({ block: 'end' }));
    await expect(tb).not.toHaveClass(/is-wait/, { timeout: 3_000 });
    await expect(time).toHaveText('65h12m', { timeout: 5_000 });
    await expect(tb.locator('.mu-hf-new')).toHaveText('New record');   // under 24 hours old
    await expect(tb).not.toHaveClass(/is-play/, { timeout: 5_000 });
    expect(await seen(page)).toBe('g');
    if (SHOTS) await page.locator('.mu-wrap').screenshot({ path: SHOTS + '/hof-5-taken.png' });
    await page.locator('.mu-wrap [data-wg-close]').first().click();
    await page.waitForTimeout(900);
    await page.evaluate(() => (window as any).__muster.open('raids'));
    await expect(time).toHaveText('65h12m', { timeout: 8_000 });
    await page.waitForTimeout(600);
    await expect(tb).not.toHaveClass(/is-play/);   // once per hunter
  });
  test('reduced motion: the new time is there at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page);
    const tb = await open(page, FULL(3 * H));
    await expect(tb.locator('.mu-podium-col.p1 .mu-hf-t')).toHaveText('65h12m');
    await tb.evaluate((e) => e.scrollIntoView({ block: 'end' }));
    await expect.poll(() => seen(page), { timeout: 6_000 }).toBe('g');
  });
  // owner 2026-11-28: "MVP is most contributed by % - flights + steps" — the live teams follow it too (was the most steps)
  test('a live team MVP and its name go by share of steps and flights', async ({ page }) => {
    await boot(page);
    const f = feed('out') as any;
    f.raids[0].members = f.raids[0].members.map((m: any) => ({ ...m, steps: m.alias === 'Kestrel' ? 60000 : m.alias === 'Oriel' ? 40000 : 0, flights: m.alias === 'Oriel' ? 150 : 0 }));
    await page.evaluate((x) => { (window as any).Auth.coopRaidsLive = async () => x; }, f);
    await page.evaluate(() => (window as any).__muster.open('raids'));
    const card = page.locator('[data-pane="raids"] .mu-tc').first();
    await expect(card.locator('.mu-tn')).toHaveText("oriel's team", { timeout: 8_000 });
    await card.click();
    await expect(card.locator('.mu-mem').filter({ has: page.locator('.mu-mt.mvp') })).toContainText(/oriel/i);
    await expect(card.locator('.mu-mt.mvp')).toHaveCount(1);
  });
  test('your team: the hours label sits under its marker inside the box, and the "who left" line has room', async ({ page }) => {
    await boot(page);
    for (const w of [390, 320]) {
      await page.setViewportSize({ width: w, height: 844 });
      await stubRaids(page, 'in');
      await page.evaluate(() => (window as any).__muster.open('raids'));
      const team = page.locator('[data-pane="raids"] .mu-team');
      await expect(team.locator('.mu-left')).toBeVisible({ timeout: 8_000 });
      await page.waitForTimeout(1400);
      const g = await team.evaluate((t) => {
        const r = (q: string) => t.querySelector(q)!.getBoundingClientRect(), box = r('.mu-bars'), cap = r('.mu-pcap'), mark = r('.mu-pm'), left = r('.mu-left'), span = r('.mu-left span'), tr = t.getBoundingClientRect();
        return { under: box.bottom - cap.bottom, off: Math.abs((cap.left + cap.right) / 2 - (mark.left + mark.right) / 2), above: span.top - left.top, below: tr.bottom - span.bottom };
      });
      expect(g.under).toBeGreaterThanOrEqual(10);
      expect(g.off).toBeLessThanOrEqual(2);
      expect(g.above).toBeGreaterThanOrEqual(8);
      expect(g.below).toBeGreaterThanOrEqual(10);
      if (SHOTS && w === 390) { await team.evaluate((e) => e.scrollIntoView({ block: 'end' })); await page.waitForTimeout(300); await page.locator('.mu-wrap').screenshot({ path: SHOTS + '/hof-6-spacing.png' }); }
      await page.locator('.mu-wrap [data-wg-close]').first().click();
      await page.waitForTimeout(700);
    }
  });
  test('a feed from before the server update still draws (no shares, no floor line)', async ({ page }) => {
    await boot(page);
    const old = (m: any[]) => m.map(({ pct, ...x }) => x).reverse();
    const tb = await open(page, { hall: [{ ms: 65 * H, at: new Date().toISOString(), members: old(A) }, { ms: 72 * H, at: new Date().toISOString(), members: old(Bm) }] });
    await expect(tb.locator('.mu-podium-col.p1 .mu-podium-n').first()).toContainText(/galilea/i);   // the MVP still leads
    await expect(tb.locator('.mu-podium-n b')).toHaveCount(0);
    await expect(tb.locator('.mu-hf-from')).toHaveCount(0);
    await expect(sec(page)).toHaveText(/2 clears$/i);
  });
});

// W1283 — owner 2026-11-22: "I want to have the world gate do the steps + flights HP bar + Sleep total ... So this worldgate will
// have all of these to complete to kill it", "the kill wall has to be % damage" and the bounty's 1% / 0.5% relic rolls.
test.describe('W1283 — the three-bar Worldgate', () => {
  const WG3 = {
    ...WG, hp: 1500000, pool: 600000, my: 12000, hunters: 31, my_rank: 4,
    guild: { steps: 50000, hunters: 2, pct: 3.1 },
    top: [{ alias: 'Kestrel', steps: 90000, flights: 200, sleep: 3000, pct: 9.4, rank_tier: 'S' }, { alias: 'RenDIESEL', steps: 70000, flights: 40, sleep: 2400, pct: 4.6, rank_tier: 'A' }],
    wall: [{ alias: 'Kestrel', steps: 90000, pct: 9.4 }], wall_count: 1, my_days: 3,
    bars: { steps: { hp: 1500000, pool: 600000, my: 12000 }, flights: { hp: 1500, pool: 420, my: 30 }, sleep: { hp: 36000, pool: 9000, my: 1200 } },
    pct3: 31.0, my_pct: 1.6, wall_pct: 0.5, wait_f: 0, wait_s: 0, odds: { s_tier: 0.01, mythic: 0.005 },
  };
  async function boot3(page: Page, extra: Record<string, unknown> = {}) {
    await boot(page);
    await page.evaluate((c) => { localStorage.setItem('hb_worldgate_v1', JSON.stringify({ ...c, at: Date.now() })); (window as any).__worldgate(); }, { ...WG3, ...extra });
  }
  // W1323 — owner 2026-11-25: "the sleep shouldn't be at 313h / 300h. It should hit the 300h and stop". The server caps it
  // now; the sheet caps it too (a kill frozen before W1323 can still carry a bar past its HP).
  test('a bar past its HP reads its HP: 300h / 300h, DONE', async ({ page }) => {
    await boot3(page, { bars: { steps: { hp: 1274068, pool: 675875, my: 18139 }, flights: { hp: 750, pool: 663, my: 27 }, sleep: { hp: 18000, pool: 18780, my: 0 } } });
    await page.evaluate(() => (window as any).__muster.open('wg'));
    const wg = page.locator('[data-pane="wg"]');
    await expect(wg.locator('.mu-wgbar.sleep .mu-pv')).toHaveText('300h / 300h', { timeout: 8_000 });
    await expect(wg.locator('.mu-wgbar.sleep .mu-tag')).toContainText(/done/i);
    await expect(wg.locator('.mu-wgbar.steps .mu-pv')).toHaveText('675,875 / 1,274,068');
  });
  test('three bars, the gate\'s damage and yours, every list by damage, the Kill tab in % with the bounty\'s odds', async ({ page }) => {
    await boot3(page);
    await page.evaluate(() => (window as any).__muster.open('wg'));
    const wg = page.locator('[data-pane="wg"]');
    await expect(wg.locator('.mu-wgbar')).toHaveCount(3, { timeout: 8_000 });
    await expect(wg.locator('.mu-wgbar.steps .mu-pv')).toHaveText('600,000 / 1,500,000');
    await expect(wg.locator('.mu-wgbar.flights .mu-pv')).toHaveText('420 / 1,500');
    await expect(wg.locator('.mu-wgbar.sleep .mu-pv')).toHaveText('150h / 600h');
    await expect(wg.locator('.mu-wgbar.flights .mu-tag')).toHaveText('28%');
    await expect(wg.locator('.mu-bars-n')).toHaveCount(0);   // W1325 — the rule above says it
    await expect(wg.locator('.mu-total .mu-big b')).toHaveText('31.0%');
    await expect(wg.locator('.mu-total .mu-lab')).toHaveText('31 hunters');   // W1325 — no "Damage dealt ·"
    await expect(wg.locator('.mu-rule')).toContainText('from every hunter strike it');
    await expect(wg.locator('.mu-hpn')).toContainText('69.0% HP left');
    await expect(wg.locator('.mu-hpn')).not.toContainText('down');   // the big number says it
    await expect(wg.locator('.mu-share .mu-rv b')).toHaveText('1.6%');
    await expect(wg.locator('.mu-share .mu-sv')).toHaveText('On the Kill Wall.');
    await expect(wg.locator('.mu-sparts')).toHaveText('12,000 steps · 30 flights · 20h sleep');
    await page.locator('[data-wg-tab="rank"]').click();
    await expect(wg.locator('.mu-hrow').first().locator('.a')).toHaveText('9.4%');
    await page.locator('[data-wg-tab="kill"]').click();
    await expect(wg.locator('.mu-kill')).toContainText('0.5% of the damage by Sunday.');
    await expect(wg.locator('.mu-kill')).toContainText('1% S-rank relic · 0.5% mythic weapon');
    await expect(wg.locator('.mu-kill')).toContainText('Top 3 by damage.');
    // W1325 — owner 2026-11-26: "delete a lot of over explained text and just keep the important information in"
    const sheet = page.locator('.mu-frame');
    for (const gone of ['No hunter walks alone', 'Your part of the kill', 'top 3 are MVPs', 'World boss', '/ 100%', 'Damage dealt', 'All three bars', 'All hunters']) {
      await expect(sheet).not.toContainText(gone);
    }
    await expect(wg.locator('.mu-leg .o')).toHaveText('Others');   // the segment is everyone but you and your guild
    await expect(page.locator('#wg-pulse .wg-pulse-pct')).toHaveText('31.0%');
    const text = await wg.innerText();
    expect(text).not.toMatch(/\bfell(ed)?\b/i);
  });
  // W1290 — owner 2026-11-23: "Richie struck the gate +4,186 steps and +7 flights / Ricin ... +7,000 steps, +2 flights,
  // 7 hours of sleep / Karen +500 steps" — and no sleep for a hunter without sleep data
  test('each strike says what it hit with; a part that is 0 is left out', async ({ page }) => {
    await boot3(page, { recent: [
      { alias: 'Richie', steps: 4186, flights: 7, sleep: 0 },
      { alias: 'ricin', steps: 7000, flights: 2, sleep: 420 },
      { alias: 'Karen', steps: 500, flights: 0, sleep: 0 },
      { alias: 'owl', steps: 1, flights: 1, sleep: 45 },
      { alias: 'Thane', steps: 1204 },   // a kill frozen before W1290: steps only
    ] });
    await page.evaluate(() => (window as any).__muster.open('wg'));
    const rows = page.locator('[data-pane="wg"] .mu-row');
    await expect(rows).toHaveCount(5, { timeout: 8_000 });
    await expect(rows.nth(0).locator('.mu-hit')).toHaveText('+4,186 steps and +7 flights');
    await expect(rows.nth(1).locator('.mu-hit')).toHaveText('+7,000 steps, +2 flights, 7 hours of sleep');
    await expect(rows.nth(2).locator('.mu-hit')).toHaveText('+500 steps');
    await expect(rows.nth(3).locator('.mu-hit')).toHaveText('+1 step, +1 flight, 45 min of sleep');
    await expect(rows.nth(4).locator('.mu-hit')).toHaveText('+1,204 steps');
    await expect(rows.nth(1)).not.toContainText('struck the gate');   // W1325 — the tab says what a row is
    expect(await page.evaluate(() => (window as any).__wgStrikeHit({ steps: 9000, sleep: 465 }))).toBe('+9,000 steps and 7.8 hours of sleep');
  });
  // W1291 — owner 2026-11-23: "have the R colored the color of the person's rank" and "flights and steps and sleep had
  // different colors differentiating the three"
  test('a strike circle wears the rank colour; steps, flights and sleep each wear their bar colour', async ({ page }) => {
    await boot3(page, { recent: [
      { alias: 'ricin', steps: 7000, flights: 2, sleep: 420, rank_tier: 'C' },
      { alias: 'galilea', steps: 8339, rank_tier: 'A' },
      { alias: 'Thane', steps: 1204 },   // no rank sent: the E colour
      { alias: 'Richie', steps: 4186, flights: 6, rank_tier: 'S+' },
      { alias: 'nicole', steps: 12460, rank_tier: 'D' },
      { alias: 'anthony', steps: 15702, rank_tier: 'B' },
    ] });
    await page.evaluate(() => (window as any).__muster.open('wg'));
    const rows = page.locator('[data-pane="wg"] .mu-row');
    await expect(rows).toHaveCount(6, { timeout: 8_000 });
    const rc = (i: number) => rows.nth(i).locator('.mu-av').evaluate((el) => getComputedStyle(el).color);
    expect(await rc(0)).toBe('rgb(52, 211, 153)');    // C
    expect(await rc(1)).toBe('rgb(239, 68, 68)');     // A, the leaderboard's red
    expect(await rc(2)).toBe('rgb(139, 92, 246)');    // E
    const hit = rows.nth(0).locator('.mu-hit');
    await expect(hit).toHaveText('+7,000 steps, +2 flights, 7 hours of sleep');
    await expect(hit.locator('.mu-h-steps')).toHaveText('+7,000 steps');
    await expect(hit.locator('.mu-h-flights')).toHaveText('+2 flights');
    await expect(hit.locator('.mu-h-sleep')).toHaveText('7 hours of sleep');
    const col = (sel: string) => hit.locator(sel).evaluate((el) => getComputedStyle(el).color);
    expect(await col('.mu-h-steps')).toBe('rgb(74, 222, 128)');
    expect(await col('.mu-h-flights')).toBe('rgb(245, 158, 11)');
    expect(await col('.mu-h-sleep')).toBe('rgb(167, 139, 250)');
    await expect(rows.nth(1).locator('.mu-hit b')).toHaveCount(1);   // steps only: no flights or sleep part
    if (process.env.LB_SHOTS) { await rows.nth(0).scrollIntoViewIfNeeded(); await page.waitForTimeout(900); await page.screenshot({ path: process.env.LB_SHOTS + '/wg-strike-colours.png' }); }
  });
  test('under 0.5% the card says what is left; under two days everything waits', async ({ page }) => {
    await boot3(page, { my_pct: 0.2, my_rank: 20 });
    await page.evaluate(() => (window as any).__muster.open('wg'));
    const wg = page.locator('[data-pane="wg"]');
    await expect(wg.locator('.mu-share .mu-sv')).toHaveText('Reach 0.5% for the Kill Wall.', { timeout: 8_000 });   // W1325 — the ring shows the 0.2%
    await page.evaluate(() => (window as any).__muster.close && (window as any).__muster.close());
    await page.evaluate((c) => { localStorage.setItem('hb_worldgate_v1', JSON.stringify({ ...c, at: Date.now(), days_needed: 2, my_days: 1, my_pct: 0, waiting: 4200, wait_f: 12, wait_s: 840 })); }, WG3);
    await page.evaluate(() => (window as any).__muster.open('wg'));
    await expect(wg.locator('.mu-share .mu-sv')).toContainText('Counts after 2 app days.', { timeout: 8_000 });
    await expect(wg.locator('.mu-share .mu-sv')).toContainText('4,200 steps, 12 flights, 14h sleep waiting');
    await expect(wg.locator('.mu-share button')).toHaveText('Counts from day 2');
  });
  test('sleep counts one source per night; the S-rank pool has no mythic; a bounty roll grants the relic', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const w = (window as any).__wg3;
      const t0 = Date.parse('2026-11-30T08:00:00Z');
      const s = (src: string, startH: number, hours: number) => ({ startDate: new Date(t0 + startH * 3600e3).toISOString(), duration: hours, sleepState: 'Asleep', sourceBundleId: src });
      const samples = [s('com.apple.health.watch', 0, 7), s('com.ouraring.oura', 0, 8), s('com.apple.health.watch', 20, 3)];
      const night = w.sleepMin(samples, t0 - 2 * 3600e3, t0 + 10 * 3600e3);   // Apple's 7h, not 15h, not Oura's 8h
      const clipped = w.sleepMin(samples, t0 + 5 * 3600e3, t0 + 10 * 3600e3);   // 2h of the watch's night left inside
      const pool = w.sTierPool();
      const got = w.grant('mythic');
      const s1 = w.grant('s_tier');
      return { night, clipped, pool, got: got && got.id, rarity: got && got.rarity, s1: s1 && s1.id, s1r: s1 && s1.rarity };
    });
    expect(r.night).toBe(7 * 60);
    expect(r.clipped).toBe(2 * 60);
    expect(r.pool.length).toBeGreaterThan(5);
    for (const id of ['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow']) expect(r.pool).not.toContain(id);
    expect(['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow']).toContain(r.got);
    expect(r.rarity).toBe('mythic');
    expect(r.pool).toContain(r.s1);
    expect(['rare', 'ultra_rare']).toContain(r.s1r);
  });
});
