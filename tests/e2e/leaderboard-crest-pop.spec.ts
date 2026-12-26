/**
 * Awakened — the board's crests pop (W1449).
 *
 * Owner 2026-12-04, on the social-post edit of the Steps board ("I kind of like this leaderboard style...any way we can
 * implement this into the next update?"): bigger avatars, a dark drop shadow, a glow in the ring's own tier colour, and
 * a little more of each hunter's card art showing. Pinned here on a stubbed Steps board:
 *   - row crests are 56px (were 48) and the #1 crest 68px (was 60), and the rows did not grow to hold them
 *     (halfway between the old crest and the first try, 62 / 75: "a bit smaller ... in the middle of before and after");
 *   - every board crest carries a glow in its ring colour (--rc), the leader keeps its gold halo;
 *   - the small pinned-you footer crest stays small.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.LB_SHOTS || '';
test.use({ deviceScaleFactor: SHOTS ? 3 : 1 });   // pictures at iPhone sharpness
const row = (rank: number, alias: string, steps: number, avatar: string, tier: string, bg: string | null, extra: object = {}) =>
  Object.assign({ rank, alias, current_value: steps, avatar_id: 'avatar-skin-' + avatar + '.png', rankTier: tier, card_bg: bg, founderSeq: 0, prestige: 0 }, extra);

const BOARD = {
  ok: true, final: false, week: null, me: null,
  top: [
    row(1, 'Vesper', 123527, 'tempest', 'E', 'bg-god'),
    row(2, 'Orin', 120095, 'thirdblade', 'C', 'bg-arena', { founderSeq: 12 }),
    row(3, 'Lyra', 80792, 'violetqueen', 'S', 'bg-sgate', { founderSeq: 40 }),
    row(4, 'Doran', 73390, 'stardust', 'S+', 'bg-splus', { founderSeq: 7, prestige: 2 }),
    row(5, 'Mira', 67677, 'shadowborn', 'S', 'bg-boss500', { founderSeq: 88 }),
    row(6, 'Tal', 61204, 'ascendant', 'C', null, { founderSeq: 140 }),
    row(7, 'Sable', 52011, 'frostweaver', 'D', 'bg-dgate'),
  ],
};

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed',
      'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
    ].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}

async function openBoard(page: Page, result: unknown) {
  await page.evaluate((res) => {
    const A = (window as any).Auth;
    A.fetchLeaderboardTop = async () => res;
    A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] });
    A.fetchStep100kClub = async () => ({ ok: true, members: [] });
    A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
    (window as any).openLeaderboardRanking('step_total');
  }, result);
  await expect(page.locator('#lb-rank-sheet')).toBeVisible();
}

test.describe('W1449 — the board crests pop', () => {
  test('bigger crests with a ring-coloured glow, rows the same height', async ({ page }) => {
    await boot(page);
    await openBoard(page, BOARD);
    const sheet = page.locator('#lb-rank-sheet');
    await expect(sheet.locator('.lb-rank-row').filter({ hasText: /orin/i }).locator('.lb-crest-frame')).toHaveCount(1);
    // the bust art is loaded before any picture is taken
    await page.evaluate(() => Promise.all([...document.querySelectorAll('#lb-rank-sheet .lb-crest-por')].map((el) => new Promise<void>((res) => {
      const u = getComputedStyle(el).backgroundImage.match(/url\("(.+?)"\)/); if (!u) return res();
      const i = new Image(); i.onload = i.onerror = () => res(); i.src = u[1];
    }))));
    await page.waitForTimeout(700);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/board-crest-pop.png' });

    const geo = await page.evaluate(() => {
      const q = (s: string) => document.querySelector(s) as HTMLElement;
      const orin = [...document.querySelectorAll('#lb-rank-sheet .lb-rank-row')].find((r) => /orin/i.test(r.textContent || '')) as HTMLElement;
      const rowCrest = orin.querySelector('.lb-crest-frame') as HTMLElement;
      const leadCrest = q('#lb-rank-sheet .lb-crest-frame--leader');
      const rows = [...document.querySelectorAll('#lb-rank-sheet .lb-rank-row')].filter((r) => r.querySelector('.lb-crest-frame')) as HTMLElement[];
      return {
        row: rowCrest.getBoundingClientRect().width,
        lead: leadCrest.getBoundingClientRect().width,
        heights: rows.map((r) => Math.round(r.getBoundingClientRect().height)),
        rowShadow: getComputedStyle(rowCrest).boxShadow,
        leadShadow: getComputedStyle(leadCrest).boxShadow,
        leadCard: Math.round(q('#lb-rank-sheet .lb-rank-leader').getBoundingClientRect().height),
        // what the glow colours compute to here (color-mix serializes as color(srgb ...) in Chromium)
        glowC: (() => { const d = document.createElement('div'); d.style.color = 'color-mix(in srgb, #34d399 60%, transparent)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
        glowE: (() => { const d = document.createElement('div'); d.style.color = 'color-mix(in srgb, #8b5cf6 55%, transparent)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
        founder: (rowCrest.querySelector('.lb-crest-founder') as HTMLElement | null)?.getBoundingClientRect().width || 0,
      };
    });
    expect(geo.row).toBeCloseTo(56, 0);
    expect(geo.lead).toBeCloseTo(74, 0);   // W1608 — the gold #1 card is taller, and so is its face
    // the bigger crest overhangs its row's padding instead of stretching the row (66px min-height + border)
    for (const h of geo.heights) expect(h).toBeLessThanOrEqual(74);
    expect(geo.leadCard).toBeLessThanOrEqual(130);
    // the glow takes the ring's own colour: Orin's row is C rank (#34d399)
    expect(geo.rowShadow).toContain(geo.glowC);
    // the leader keeps its gold halo and gains the glow of its ring (E rank, #8b5cf6)
    expect(geo.leadShadow).toMatch(/rgba?\(245, 184, 66/);
    expect(geo.leadShadow).toContain(geo.glowE);
    expect(geo.founder).toBeCloseTo(19, 0);
  });
});
