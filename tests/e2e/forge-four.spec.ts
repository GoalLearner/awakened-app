/**
 * W1629 -- the rank card, Souls, Settings and the daily briefing in the forge look (owner 2026-12-27: "It looks good, build
 * all four", "translate all in every language and make sure that all functions work as normal").
 * Every number and button the old pages had is still there and still works, in five languages, with nothing cut off.
 */
import { test, expect, Page } from '@playwright/test';
const SHOTS = process.env.F4_SHOTS || '';
test.use({ timezoneId: 'America/Los_Angeles' });

async function boot(page: Page, w = 430, h = 932, ls: Record<string, string> = {}) {
  await page.clock.install({ time: new Date('2026-12-27T20:00:00Z') });
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript((ls) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner,.arise-overlay,#boss-result-overlay,#reveal-overlay{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('f4')) return; sessionStorage.setItem('f4', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_tour_quests_v1',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_leaderboard', JSON.stringify({ steps_daily: { '2026-12-20': 4810, '2026-12-21': 11807, '2026-12-22': 873, '2026-12-23': 3130, '2026-12-24': 545, '2026-12-25': 998, '2026-12-26': 4701 } }));
    const R: [string, string, string, number][] = [['u1', 'RenDIESEL', 'S+', 61], ['u2', 'Galilea', 'S III', 57], ['u3', 'Ricin', 'A II', 37], ['u4', 'Julius', 'D II', 2]], P: Record<string, unknown> = {};
    R.forEach((r) => { P[r[0]] = { streak: r[3], best: r[3], total: 5, daysBonded: r[3], lastDay: '2026-12-27', firstWonAt: 1, lastWonAt: 1 }; });
    localStorage.setItem('hb_friends_cache_v1', JSON.stringify({ ts: Date.now(), friends: R.map((r) => ({ user_id: r[0], alias: r[1], rankLabel: r[2] })) }));
    localStorage.setItem('hb_coop_pacts', JSON.stringify(P));
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v));
  }, ls);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__tb && !!(window as any).openSoulsInfoModal && !!(window as any).Health);
  await page.waitForTimeout(600);
}
const rank = async (page: Page) => { await page.evaluate(() => (document.querySelector('#rank-badge') as HTMLElement).click()); await expect(page.locator('#rank-popup')).toBeVisible(); await page.waitForTimeout(500); };
const settings = async (page: Page) => { await page.evaluate(() => (document.querySelector('.settings-btn') as HTMLElement).click()); await expect(page.locator('#settings-sheet')).toHaveClass(/ss-open/); await page.waitForTimeout(500); };
const brief = async (page: Page) => {
  await page.evaluate(() => {
    const H = (window as any).Health; H.isAvailable = () => true; H.permissionStatus = () => 'granted';
    H.getStepsBetween = async () => 14701; H.getFlightsClimbedBetween = async () => 15; H.getActiveEnergyBetween = async () => 1123; H.getSleepBetween = async () => ({ byDate: { '2026-12-27': { totalAsleepHours: 7.89 } } });
    localStorage.removeItem('hb_daily_insight_last_shown'); (window as any).__tb.show({});
  });
  await page.waitForTimeout(1600);
};
/** Words wider than the box that cuts them off, inside one page. */
const cut = (page: Page, root: string) => page.evaluate((root) => {
  const R = document.querySelector(root)!, out: string[] = [], b = R.getBoundingClientRect();
  const w = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const e = w.currentNode.parentElement!; if (!w.currentNode.nodeValue!.trim()) continue;
    const r = document.createRange(); r.selectNodeContents(w.currentNode); const q = r.getBoundingClientRect(); if (!q.width || getComputedStyle(e).visibility === 'hidden') continue;
    if (e.closest('.tb4-nm,.tb4-ft,.tb4-avg,.tb4-tl em')) continue;   // these shorten on purpose
    if (q.left < b.left - 1 || q.right > b.right + 1) { out.push(w.currentNode.nodeValue!.trim()); continue; }
    for (let p: HTMLElement | null = e; p && p !== R; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX !== 'visible') { const k = p.getBoundingClientRect(); if (q.right > k.right + 2 || q.left < k.left - 2) out.push(w.currentNode.nodeValue!.trim()); break; } }
  }
  return out;
}, root);

test('rank card at the top: the crown, the whole climb E to S+, the total, the week and the day; the cross and the shade close it', async ({ page }) => {
  await boot(page, 430, 932, { hb_points: '36661' }); await rank(page);
  const p = page.locator('#rank-popup');
  await expect(p.locator('.rp-badge')).toHaveText('S+');
  await expect(p.locator('.rp-climb i')).toHaveText(['E', 'D', 'C', 'B', 'A', 'S', 'S+']);
  await expect(p.locator('.rp-climb i.on')).toHaveText('S+');
  await expect(p.locator('#rp-tonext')).toHaveText('Max rank reached');
  await expect(p).toContainText(/[\d,]+ XP total/); await expect(p).toContainText('Last 7 days'); await expect(p).toContainText('A day'); await expect(p).toContainText('You are the best of the best.');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/rank.png' });
  await page.locator('#rank-popup-close').click(); await expect(p).toBeHidden();
  await rank(page); await page.mouse.click(215, 60); await expect(p).toBeHidden();
});
test('rank card on the way up: the bar, the XP left, this rank\'s divisions and the pace', async ({ page }) => {
  await boot(page, 375, 667, { hb_points: '330' }); await rank(page);
  const p = page.locator('#rank-popup');
  await expect(p.locator('.rp-climb')).toHaveCount(0);
  await expect(p.locator('.rp-ladder-node')).toHaveCount(4);
  await expect(p.locator('#rp-tonext')).toContainText(/XP to C Rank/);
  await page.waitForTimeout(700);
  const f = await p.locator('.rp-bar-fill').evaluate((e) => e.getBoundingClientRect().width / e.parentElement!.getBoundingClientRect().width);
  expect(f).toBeGreaterThan(0.05); expect(f).toBeLessThan(0.95);
});
test('Souls: six ranks with what a kill earns and a hunt costs; the Marketplace, the transactions and the cross still open and close', async ({ page }) => {
  await boot(page); const open = () => page.evaluate(() => (window as any).openSoulsInfoModal()), m = page.locator('#souls-info-modal');
  await open(); await expect(m).toBeVisible();
  await expect(m.locator('.souls-econ-row')).toHaveCount(6);
  await expect(m.locator('.souls-econ-earn')).toHaveText(['+50', '+100', '+200', '+400', '+800', '+1,600']);
  await expect(m.locator('.souls-econ-cost')).toHaveCount(6);
  await expect(m).toContainText('Wagers are non-refundable');
  const fits = await page.locator('#souls-info-ledger-btn').evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector('#souls-info-modal')!.getBoundingClientRect().bottom);
  expect(fits).toBe(true);
  await page.locator('#souls-info-close').click(); await expect(m).toBeHidden();
  await open(); await page.locator('#souls-info-ledger-btn').click(); await expect(page.locator('#souls-ledger-modal, #souls-ledger-sheet').first()).toBeVisible();
  await page.reload(); await page.waitForFunction(() => !!(window as any).openSoulsInfoModal); await page.waitForTimeout(500);
  await open(); await page.locator('#souls-info-market-btn').click(); await expect(m).toBeHidden(); 
});
test('Souls on an iPhone SE scrolls to its last button', async ({ page }) => {
  await boot(page, 375, 667); await page.evaluate(() => (window as any).openSoulsInfoModal());
  await page.locator('#souls-info-ledger-btn').scrollIntoViewIfNeeded(); await expect(page.locator('#souls-info-ledger-btn')).toBeInViewport({ ratio: 0.99 });
});
test('Settings: every row opens and closes, the switches switch, the volume moves, the danger rows ask first, the cross closes', async ({ page }) => {
  await boot(page); await settings(page);
  for (const k of ['account', 'rem-section', 'health', 'sound', 'help', 'board', 'legal']) {
    const t = page.locator('#settings-' + k + '-toggle'), body = page.locator('#' + await t.evaluate((e) => (e.parentElement!.querySelector('.settings-collapsible-body') as HTMLElement).id));
    await t.click(); await expect(t).toHaveAttribute('aria-expanded', 'true'); await expect(body).toBeVisible();
    expect(await body.evaluate((e) => e.scrollWidth - e.clientWidth), k).toBeLessThanOrEqual(0);
    if (k === 'sound') for (const s of await body.locator('.settings-toggle').all()) { const was = await s.getAttribute('aria-checked'); await s.click(); await expect(s).not.toHaveAttribute('aria-checked', was!); await s.click(); await expect(s).toHaveAttribute('aria-checked', was!); }
    if (k === 'sound') { const v = body.locator('input[type="range"]').first(); await v.fill('80'); expect(await v.inputValue()).toBe('80'); }
    if (k === 'help') { for (const x of ['Field Manual', 'Report a problem', 'Credits & licenses', "What's New", 'Rate Awakened', 'Version']) await expect(body).toContainText(x); }
    await t.click(); await expect(t).toHaveAttribute('aria-expanded', 'false'); await expect(body).toBeHidden();
  }
  await page.locator('#reset-open-btn').click(); await expect(page.locator('#reset-modal, #reset-confirm-modal, .reset-modal').first()).toBeVisible();
  await page.reload(); await page.waitForFunction(() => !!(window as any).__tb); await page.waitForTimeout(500);
  await settings(page); await page.locator('#settings-close').click(); await expect(page.locator('#settings-sheet')).toBeHidden();
});
test('Settings: the language list is whole and picks a language', async ({ page }) => {
  await boot(page, 375, 667); await settings(page);
  await page.locator('#settings-sheet .aw-lang-btn').click();
  const m = page.locator('#settings-sheet .aw-lang-menu'); await expect(m).toBeVisible(); await expect(m.locator('button')).toHaveCount(9);
  await m.locator('[data-lang="tl"]').scrollIntoViewIfNeeded(); await expect(m.locator('[data-lang="tl"]')).toBeInViewport({ ratio: 1 });
  await m.locator('[data-lang="de"]').scrollIntoViewIfNeeded(); await m.locator('[data-lang="de"]').click();
  await page.waitForFunction(() => document.documentElement.lang === 'de' && !!(window as any).__tb); await page.waitForTimeout(500);
  await settings(page); await expect(page.locator('#settings-sheet')).toContainText('Hilfe und Infos');
});
test('Settings: the guest and membership banners sit inside the sheet', async ({ page }) => {
  await boot(page, 375, 812); await settings(page);
  const over = await page.evaluate(() => { const o: number[] = []; for (const id of ['settings-guest-claim', 'settings-founder-row']) { const e = document.getElementById(id)!; e.classList.remove('hidden'); e.style.display = ''; for (let p = e.parentElement; p && p.id !== 'settings-sheet'; p = p.parentElement) p.classList.remove('hidden'); const r = e.getBoundingClientRect(); o.push(r.width > 200 && r.left >= 0 && r.right <= 375 && e.scrollWidth <= e.clientWidth + 1 ? 0 : 1); } return o; });
  if (SHOTS) await page.screenshot({ path: SHOTS + '/banners.png' });
  expect(over).toEqual([0, 0]);
});
test('Briefing: the day, the pacts, the fact, last week, the review arrow and four stats; letting go early keeps it, a full hold stamps the day and closes it', async ({ page }) => {
  await boot(page); await brief(page); const r = page.locator('#tb-root');
  await expect(r.locator('.tb-date')).toHaveText('Sun · Dec 27'); await expect(r.locator('.tb4-bond')).toHaveCount(3); await expect(r).toContainText('+1 more');
  await expect(r.locator('.tb4-bars i')).toHaveCount(7); await expect(r.locator('.tb-ydc')).toHaveCount(4); await expect(r).toContainText('14,701');
  await expect(r.locator('[data-tile="review"] .tb4-nt svg').last()).toBeVisible();
  const box = (await r.locator('.tb-seal').boundingBox())!, hold = async (ms: number) => { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); if (SHOTS) await page.screenshot({ path: SHOTS + '/hold-' + ms + '.png' }); await page.mouse.up(); };
  await expect(r.locator('.tb-prog')).toBeVisible();   // the ring that fills while you hold
  await hold(300); await page.waitForTimeout(700); await expect(page.locator('#daily-insight-overlay')).not.toHaveClass(/hidden/);
  await hold(1500); await expect(r).toHaveClass(/tb-stamped/); if (SHOTS) await page.screenshot({ path: SHOTS + '/stamped.png' });
  await expect(page.locator('#daily-insight-overlay')).toHaveClass(/hidden/, { timeout: 8000 });
});
test('Briefing: the fact opens and closes; a day at the goal is gold; "Set a goal" opens the goal', async ({ page }) => {
  await boot(page); await brief(page); const r = page.locator('#tb-root');
  await r.locator('[data-tile="board"]').click(); await expect(page.locator('.tb4-fc')).toBeVisible(); await page.waitForTimeout(400);
  await page.locator('.tb4-fcx').click(); await expect(page.locator('.tb4-fc')).toBeHidden();
  await r.locator('.tb4-ask').click(); await page.waitForTimeout(700);
  expect(await page.evaluate(() => [...document.querySelectorAll('[class*="goal"],[id*="goal"]')].some((e) => { const q = e.getBoundingClientRect(); return q.width > 200 && q.height > 100; }))).toBe(true);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/goal.png' });
});
for (const [lang, w, h] of [['en', 375, 812], ['de', 375, 812], ['es', 375, 812], ['fr', 375, 812], ['ja', 375, 812], ['de', 430, 932], ['fr', 430, 932], ['es', 430, 932], ['ja', 430, 932], ['ko', 375, 812], ['ko', 430, 932], ['pt', 375, 812], ['pt', 430, 932], ['tl', 375, 812], ['tl', 430, 932], ['it', 375, 812], ['it', 430, 932]] as [string, number, number][])
  test(`all four pages in ${lang} at ${w}: in that language, nothing cut off, nothing sideways`, async ({ page }) => {
    await boot(page, w, h, { hb_points: '330', hb_lang: lang });
    await rank(page); expect(await cut(page, '#rank-popup')).toEqual([]); if (lang !== 'en') await expect(page.locator('#rank-popup')).not.toContainText(/Last 7 days|A day|XP to\b/); await page.locator('#rank-popup-close').click();
    await page.evaluate(() => (window as any).openSoulsInfoModal()); await page.waitForTimeout(300); expect(await cut(page, '#souls-info-modal')).toEqual([]); if (lang !== 'en') await expect(page.locator('#souls-info-modal')).not.toContainText(lang === 'tl' ? /Kill earns|Engage cost|View transactions/ : /Souls|Kill earns|Engage cost|View transactions/); await page.locator('#souls-info-close').click();
    await settings(page); expect(await cut(page, '#settings-sheet')).toEqual([]);
    expect(await page.locator('#settings-sheet').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    if (lang !== 'en') await expect(page.locator('#settings-sheet')).not.toContainText(/Help & About|Danger zone/);
    await page.locator('#settings-close').click(); await page.waitForTimeout(500);
    await brief(page); expect(await cut(page, '#tb-root')).toEqual([]);
    expect(await page.locator('#tb-root .tb-sheet').evaluate((s) => s.scrollHeight - s.clientHeight)).toBeLessThanOrEqual(0);
    if (lang !== 'en') { await expect(page.locator('#tb-root')).not.toContainText(lang === 'tl' ? /Last week|Write a review|Sleep|Hold to/ : /Pact flames|Last week|Write a review|Sleep|Hold to/); await expect(page.locator('#tb-root .tb-date')).toHaveText(({ de: 'So, 27.\u00a0Dez.', es: 'dom 27 dic', fr: 'dim. 27 déc.', ja: '12月27日(日)', ko: '12월 27일(일)', pt: 'dom, 27 dez', tl: 'Lin, Dis 27', it: 'dom 27 dic' } as Record<string, string>)[lang]); }
  });
