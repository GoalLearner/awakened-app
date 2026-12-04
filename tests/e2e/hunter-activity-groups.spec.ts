/**
 * Awakened — Hunter Activity, organized like an opened hunter (W1352).
 *
 * Owner 2026-11-28, the HUNTER view beside an opened hunter in ALL: "The hunter activity updates needs to be just as
 * organized". Each day of your own activity lists by kind under the same small labels: Shadows, Milestones, Bosses,
 * Drops, Souls, Health, Guild; a label shows only when the day has more than one kind.
 * HF_SHOTS=<dir> saves a phone-size screenshot for the owner.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.HF_SHOTS || '';

async function boot(page: Page, rows: unknown[], souls: unknown[]) {
  await page.addInitScript(([rows, souls]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__hf')) return; sessionStorage.setItem('__hf', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const now = Date.now(), at = (m: number) => now - m * 60_000;
      localStorage.setItem('hb_guild_activity', JSON.stringify((rows as any[]).map((r) => ({ ...r, ts: at(r.m) }))));
      localStorage.setItem('hb_souls_ledger', JSON.stringify((souls as any[]).map((s) => ({ ...s, ts: at(s.m) }))));
      // today's daily bonus already taken, so the day holds only the rows above
      const d = new Date(), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('hb_souls', JSON.stringify({ balance: 100, lastDailyBonusDate: ymd, totalEarned: 100, totalSpent: 0 }));
    } catch (_) { /* noop */ }
  }, [rows, souls] as [unknown[], unknown[]]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).renderGuildActivity && !!document.getElementById('tab-social'));
  await page.evaluate(() => {
    document.getElementById('tab-social')!.click();
    (document.querySelector('[data-cm-pane="friends"]') as HTMLElement).click();
    document.getElementById('guildhall-filter-hunter')!.click();
  });
  await expect(page.locator('.guildhall-activity-filter.seg')).toHaveAttribute('data-mode', 'hunter');
}
const DAY = '#guildhall-activity-body .guildhall-activity-date-group[data-expanded="true"] .guildhall-activity-date-body';
const HEAD = '#guildhall-activity-body .guildhall-activity-date-group[data-expanded="true"] .guildhall-activity-date-count';
const labels = (page: Page) => page.locator(DAY + ' .fa-sec span').allTextContents();

// one day of the owner's own kinds (minutes ago, so they all land today)
const ROWS = [
  { m: 5,  type: 'friend_added', payload: { alias: 'julius' } },
  { m: 8,  type: 'shadow_drop', payload: { shadowName: 'Shadow of The Wayfarer Knight', pct: 0.0125 } },
  { m: 12, type: 'card_drop', payload: { cardName: 'Mantle of Kept Hours', sourceBossName: 'The Twin Maw', rarity: 'rare' } },
  { m: 14, type: 'ultra_rare_drop', payload: { cardName: 'Crown of Quiet Hours' } },
  { m: 20, type: 'boss_kill', payload: { bossName: 'The Insomniac' } },
  { m: 22, type: 'boss_kill', payload: { bossName: 'The Footsore Herald' } },
  { m: 30, type: 'rank_up', payload: { toRank: 'S' } },
  { m: 40, type: 'sleep_quality_7h', payload: { hours: 7.4 } },
];
const SOULS = [
  { m: 6, id: 's1', type: 'daily_login', delta: 15, label: 'Daily login' },
  { m: 9, id: 's2', type: 'merchant', delta: 40, label: 'Merchant bonus' },
];

test('W1352 — a day of your own activity lists by kind, in the ALL order, each under its label', async ({ page }) => {
  await boot(page, ROWS, SOULS);
  await expect(page.locator(DAY + ' .fa-sec')).toHaveCount(7);
  expect(await labels(page)).toEqual(['Shadows', 'Milestones', 'Bosses', 'Drops', 'Souls', 'Health', 'Guild']);
  // W1353 — a label counts what happened, as in ALL: two wins in a day are one row ("defeated 2 bosses") but BOSSES 2;
  // Souls wears no number (its row already reads "2 gains")
  const heads = await page.locator(DAY + ' .fa-sec').evaluateAll((els) => els.map((el) => [el.querySelector('span')!.textContent, el.querySelector('b') ? el.querySelector('b')!.textContent : null]));
  expect(heads).toEqual([['Shadows', '1'], ['Milestones', '1'], ['Bosses', '2'], ['Drops', '2'], ['Souls', null], ['Health', '1'], ['Guild', '1']]);
  await expect(page.locator(DAY + ' .hf-grp--bs .guildhall-boss-group')).toContainText('2 bosses');
  await expect(page.locator(HEAD)).toHaveText('8 activities');   // 1+1+2+2+1+1, the labels added up (Souls adds none)
  // drops: the ultra-rare leads its group, though the rare one is newer
  const drops = page.locator(DAY + ' .hf-grp--it .guildhall-activity-row');
  await expect(drops.first()).toContainText('Crown of Quiet Hours');
  await expect(drops.nth(1)).toContainText('Mantle of Kept Hours');
  await expect(page.locator(DAY + ' .hf-grp--gd')).toContainText('julius joined your Guild');
  if (SHOTS) {
    await page.locator(DAY).scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/hunter-activity.png' });
  }
});

test('W1353 — a lone win reads BOSSES 1; a big day counts every boss', async ({ page }) => {
  const drop = { m: 3, type: 'card_drop', payload: { cardName: 'Embergrip Gauntlets', sourceBossName: 'The Twin Maw', rarity: 'rare' } };
  await boot(page, [drop, { m: 5, type: 'boss_kill', payload: { bossName: 'The Insomniac' } }], []);
  await expect(page.locator(DAY + ' .fa-sec--bs b')).toHaveText('1');
  const many = Array.from({ length: 14 }, (_, i) => ({ m: 5 + i / 10, type: 'boss_kill', payload: { bossName: 'The Insomniac' } }));
  await page.evaluate(([rows]) => {
    const now = Date.now();
    localStorage.setItem('hb_guild_activity', JSON.stringify((rows as any[]).map((r) => ({ ...r, ts: now - r.m * 60_000 }))));
    (window as any).renderGuildActivity();
  }, [[drop, ...many]]);
  await expect(page.locator(DAY + ' .fa-sec--bs b')).toHaveText('14');
  await expect(page.locator(DAY + ' .hf-grp--bs .guildhall-boss-group')).toContainText('14 bosses');
  await expect(page.locator(HEAD)).toHaveText('15 activities');   // 14 bosses + 1 drop
});

test('W1353 — a day with only souls still counts its row', async ({ page }) => {
  await boot(page, [], SOULS);
  await expect(page.locator(HEAD)).toHaveText('1 activity');
  await expect(page.locator(DAY + ' .fa-sec')).toHaveCount(0);
});

test('W1352 — a day with one kind needs no label', async ({ page }) => {
  await boot(page, [{ m: 5, type: 'card_drop', payload: { cardName: 'Embergrip Gauntlets', sourceBossName: 'The Twin Maw', rarity: 'rare' } },
    { m: 7, type: 'card_drop', payload: { cardName: 'Mantle of Kept Hours', sourceBossName: 'The Twin Maw', rarity: 'rare' } }], []);
  await expect(page.locator(DAY + ' .guildhall-activity-row')).toHaveCount(2);
  await expect(page.locator(DAY + ' .fa-sec')).toHaveCount(0);
});

// W1426 — owner 2026-12-02, after 15 wins showed only their souls ("25 / 100 XP today"): "maybe include the xp gained next
// to the souls here to keep track". Every win records what it paid; the feed puts it beside the souls, per boss and for the
// day. A win from before the record shows no XP, and then neither does its day's total.
test('W1426 — each win shows its XP beside its souls, and the day its total', async ({ page }) => {
  await boot(page, [], []);
  const paid = await page.evaluate(() => {
    const p = (window as any).__v4.payWin;
    return [p('daily', 'the_steel_wolf', 'E'), p('coop', 'the_twin_maw', 'E', '', 0.5), p('weekly', 'the_footsore_herald', 'E')];
  });
  expect(paid).toEqual([25, 13, 60]);   // an E hunter: own rank 25; half a co-op 13; a week's E boss 20 x 3, outside the 100
  const feed = async (extra: unknown[]) => page.evaluate((extra) => {
    const now = Date.now();
    localStorage.setItem('hb_guild_activity', JSON.stringify([
      { type: 'boss_kill', ts: now, payload: { bossId: 'the_steel_wolf', bossName: 'The Steel Wolf' } },
      { type: 'boss_kill', ts: now, payload: { bossId: 'the_footsore_herald', bossName: 'The Footsore Herald' } },
      ...(extra as any[]).map((r) => ({ ...r, ts: now - 120_000 })),
    ]));
    localStorage.setItem('hb_souls_ledger', JSON.stringify([
      { id: 'k1', type: 'boss_kill', ref_id: 'the_steel_wolf', delta: 50, label: 'Defeated The Steel Wolf', ts: now },
      { id: 'k2', type: 'coop_kill', ref_id: 'the_twin_maw', delta: 25, label: 'Cleared The Twin Maw', ts: now },
      { id: 'k3', type: 'boss_kill', ref_id: 'the_footsore_herald', delta: 50, label: 'Defeated The Footsore Herald', ts: now },
    ]));
    (window as any).renderGuildActivity();
  }, extra);
  const group = page.locator(DAY + ' .guildhall-boss-group');
  const subs = () => page.locator(DAY + ' .guildhall-boss-sub-row').evaluateAll((els) => els.map((el) => [
    el.querySelector('.guildhall-boss-sub-name')!.textContent!.replace(/CO-OP$/, '').replace(/^[A-Z]/, '').trim(),
    (el.querySelector('.guildhall-boss-sub-xp') || { textContent: null }).textContent,
    (el.querySelector('.guildhall-boss-sub-souls') || { textContent: null }).textContent,
  ]).sort());

  await feed([]);
  await expect(group).toContainText('3 bosses');
  await expect(group).toContainText('+125 souls · +38 XP · +60 on top');   // W1437 — the week's boss is outside the day's 100
  expect(await subs()).toEqual([
    ['The Footsore Herald', '+60 on top', '+50'],
    ['The Steel Wolf', '+25 XP', '+50'],
    ['The Twin Maw', '+13 XP', '+25'],
  ]);
  if (SHOTS) { await group.click(); await page.locator(DAY).scrollIntoViewIfNeeded(); await page.screenshot({ path: SHOTS + '/hunter-activity-xp.png' }); }

  // a win paid before the record: its row has no XP, and the day shows no total it cannot add up
  await feed([{ type: 'boss_kill', payload: { bossId: 'the_carouser', bossName: 'The Carouser' } }]);
  await expect(group).toContainText('4 bosses');
  await expect(group).not.toContainText('XP');
  expect((await subs()).find((r) => r[0] === 'The Carouser')).toEqual(['The Carouser', null, null]);
  expect((await subs()).find((r) => r[0] === 'The Steel Wolf')).toEqual(['The Steel Wolf', '+25 XP', '+50']);
});

test('W1426 — a lone win reads its XP after its souls', async ({ page }) => {
  await boot(page, [], []);
  await page.evaluate(() => {
    (window as any).__v4.payWin('daily', 'the_steel_wolf', 'E');
    const now = Date.now();
    localStorage.setItem('hb_guild_activity', JSON.stringify([{ type: 'boss_kill', ts: now, payload: { bossId: 'the_steel_wolf', bossName: 'The Steel Wolf' } }]));
    localStorage.setItem('hb_souls_ledger', JSON.stringify([{ id: 'k1', type: 'boss_kill', ref_id: 'the_steel_wolf', delta: 50, label: 'Defeated The Steel Wolf', ts: now }]));
    (window as any).renderGuildActivity();
  });
  await expect(page.locator(DAY + ' .guildhall-activity-row').filter({ hasText: 'The Steel Wolf' })).toContainText('The Steel Wolf · +50 souls · +25 XP');
});

// W1437 — owner 2026-12-03, the Hunter tab read +26 XP while the header read 17 / 100: "I see that can be confusing to a
// user ... Maybe just put it in the hunter tab". A win outside the day's 100 (a week's boss, a multi-day hunt, the raid)
// reads "on top"; the day's line splits the two, so its XP adds up to the header.
test('W1437 — XP outside the day\'s 100 reads "on top", apart from the day\'s', async ({ page }) => {
  await boot(page, [], []);
  const seed = (wins: [string, string, number, number, boolean][]) => page.evaluate((wins) => {
    const now = Date.now();
    const act: unknown[] = [], souls: unknown[] = [], xp: unknown[] = [];
    wins.forEach(([id, name, soul, x, coop], i) => {
      const ts = now - i * 300_000;
      if (!coop) act.push({ type: 'boss_kill', ts, payload: { bossId: id, bossName: name } });
      souls.push({ id: 'k' + i, type: coop ? 'coop_kill' : 'boss_kill', ref_id: id, delta: soul, label: (coop ? 'Cleared ' : 'Defeated ') + name, ts });
      xp.push({ id, xp: x, ts });
    });
    localStorage.setItem('hb_guild_activity', JSON.stringify(act));
    localStorage.setItem('hb_souls_ledger', JSON.stringify(souls));
    localStorage.setItem('hb_win_xp_log', JSON.stringify(xp));
    (window as any).renderGuildActivity();
  }, wins);
  const group = page.locator(DAY + ' .guildhall-boss-group');
  const subXp = () => page.locator(DAY + ' .guildhall-boss-sub-row').evaluateAll((els) => els.map((el) => [
    el.querySelector('.guildhall-boss-sub-name')!.textContent!.replace(/CO-OP$/, '').replace(/^[A-Z]/, '').trim(),
    el.querySelector('.guildhall-boss-sub-xp')!.textContent,
    el.querySelector('.guildhall-boss-sub-xp')!.classList.contains('guildhall-boss-sub-xp--top'),
  ]).sort());

  // the owner's day: two day bosses (17 of the 100) and the week's Milestone Hound (+9 on top)
  await seed([
    ['the_steel_wolf', 'The Steel Wolf', 250, 8, false],
    ['the_carouser', 'The Carouser', 200, 9, false],
    ['the_milestone_hound', 'The Milestone Hound', 125, 9, false],
  ]);
  await expect(group).toContainText('+575 souls · +17 XP · +9 on top');
  expect(await subXp()).toEqual([
    ['The Carouser', '+9 XP', false],
    ['The Milestone Hound', '+9 on top', true],
    ['The Steel Wolf', '+8 XP', false],
  ]);
  // the header's day record from the same wins: 17 of the 100, 9 on top; the two read alike
  await page.evaluate(() => {
    const d = new Date(), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('hb_win_ledger', JSON.stringify({ [ymd]: { raw: 17, co: {}, top: 9 } }));
    (window as any).__xpStrip();
  });
  await expect(page.locator('#xp-strip .today-strip-value')).toHaveText('17');
  await expect(page.locator('#xp-strip .xp-strip-top')).toHaveText('+9 on top');
  if (SHOTS) { await group.click(); await page.screenshot({ path: SHOTS + '/hunter-activity-on-top.png' }); }

  // co-op: a one-day hunt counts toward the 100; a two-day hunt is on top
  await seed([
    ['the_twin_maw', 'The Twin Maw', 25, 13, true],
    ['the_unresting_march', 'The Unresting March', 50, 20, true],
  ]);
  await expect(group).toContainText('+75 souls · +13 XP · +20 on top');
  expect(await subXp()).toEqual([
    ['The Twin Maw', '+13 XP', false],
    ['The Unresting March', '+20 on top', true],
  ]);

  // a day of only on-top wins: no "+0 XP", the total reads on top
  await seed([
    ['the_milestone_hound', 'The Milestone Hound', 125, 9, false],
    ['the_footsore_herald', 'The Footsore Herald', 50, 60, false],
  ]);
  await expect(group).toContainText('+175 souls · +69 XP on top');
  await expect(group).not.toContainText('+0');

  // a lone win from the week reads on top
  await seed([['the_footsore_herald', 'The Footsore Herald', 50, 60, false]]);
  await expect(page.locator(DAY + ' .guildhall-activity-row').filter({ hasText: 'The Footsore Herald' })).toContainText('The Footsore Herald · +50 souls · +60 XP on top');
});
