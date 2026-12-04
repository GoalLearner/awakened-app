/**
 * Awakened -- the quote on a player card (W1362).
 *
 * Owner 2026-11-30: "An ability to add a quote to your player card", then "Instead of putting your own quotes...the users can
 * only select from the list of quotes that are here". One of the app's own quotes, chosen from the list; only its id is
 * stored and published, so nothing anyone types is ever shown.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
const DATA = { alias: 'Richie', rankTier: 'S', avatarId: 'avatar-skin-shadowborn.png', power: 6359, bossesSlain: 539, avgStepsPerDay: 4501, ultraRareDrops: 28, bestFloor: 101, arenaTitle: 'beyond_the_king' };

async function boot(page: Page, extra: Record<string, string> = {}) {
  await page.addInitScript((ls) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__cq')) return; sessionStorage.setItem('__cq', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem(k, v));
  }, extra);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__pcRender && !!(window as any).__openQuotesSheet);
}
const show = (page: Page, own: boolean, extra: Record<string, unknown> = {}) => page.evaluate(([d, o]) => (window as any).__pcRender(d, o), [{ ...DATA, ...extra }, own] as [Record<string, unknown>, boolean]);
const quote = (page: Page) => page.locator('#pc-body .pcc-quote');
const list = (page: Page) => page.locator('#dq-sheet-overlay');
const saved = (page: Page) => page.evaluate(() => localStorage.getItem('hb_card_quote'));
// The list as the app has it: what the header's own sheet shows, in order.
const all = (page: Page) => page.evaluate(() => {
  (window as any).__openQuotesSheet();
  const out = [].map.call(document.querySelectorAll('#dq-sheet-overlay > div > div:last-child > div'), (d: any) => [d.children[0].textContent, d.children[1].textContent]) as string[][];
  document.getElementById('dq-sheet-overlay')!.remove();
  return out;
});

test.describe('W1362 -- choosing your quote', () => {
  test('Add a quote opens the list; a tap wears it, saves it and closes the list', async ({ page }) => {
    await boot(page); await show(page, true);
    await expect(quote(page)).toHaveText('Add a quote');
    const quotes = await all(page);
    expect(quotes.length).toBe(100);   // W1444 — owner 2026-12-03: "I want a 100 total quotes that people can select from"
    await quote(page).click();
    await expect(list(page)).toContainText('Choose a quote');
    const rows = list(page).locator('.dq-pick');
    await expect(rows).toHaveCount(quotes.length + 1);                // every quote in the header's list, and No quote
    await expect(rows.first()).toHaveText('No quote');
    await expect(rows.first()).toHaveAttribute('aria-pressed', 'true');
    await rows.filter({ hasText: 'The supreme art of war' }).click();
    await expect(list(page)).toHaveCount(0);
    await expect(quote(page).locator('.pcc-qtext')).toHaveText('\u201CThe supreme art of war is to subdue the enemy without fighting.\u201D');
    await expect(quote(page).locator('.pcc-qby')).toContainText('Sun Tzu');
    expect(await saved(page)).toMatch(/^q\d+$/);
    await page.reload(); await page.waitForFunction(() => !!(window as any).__pcRender);
    await show(page, true);
    await expect(quote(page)).toContainText('The supreme art of war');
  });

  test('the one worn is at the top; another replaces it; No quote takes it off; closing changes nothing', async ({ page }) => {
    await boot(page, { hb_card_quote: 'q50' }); await show(page, true);
    const worn = await quote(page).locator('.pcc-qtext').textContent();
    await quote(page).click();
    const cur = list(page).locator('[aria-pressed="true"]');
    await expect(cur).toHaveCount(1);
    await expect(cur).toContainText(worn!);
    await expect(list(page).locator('.dq-pick').nth(1)).toHaveAttribute('data-dq', 'q50');
    await list(page).locator('[aria-label="Close"]').click();
    await expect(quote(page).locator('.pcc-qtext')).toHaveText(worn!);
    await quote(page).click();
    await list(page).locator('.dq-pick[data-dq="q1"]').click();
    await expect(quote(page).locator('.pcc-qtext')).not.toHaveText(worn!);
    expect(await saved(page)).toBe('q1');
    await quote(page).click();
    await list(page).locator('.dq-pick[data-dq=""]').click();
    await expect(quote(page)).toHaveText('Add a quote');
    expect(await saved(page)).toBe('');
  });

  test('a new phone shows the published one; taking it off there wins over what is published', async ({ page }) => {
    await boot(page); await show(page, true, { cardQuoteId: 'q2' });
    await expect(quote(page).locator('.pcc-qby')).toContainText('Mike Murdock');
    await quote(page).click();
    await list(page).locator('.dq-pick[data-dq=""]').click();
    await show(page, true, { cardQuoteId: 'q2' });
    await expect(quote(page)).toHaveText('Add a quote');
  });

  test('a new order every time it opens, with every quote in it once', async ({ page }) => {
    await boot(page, { hb_card_quote: 'q7' }); await show(page, true);
    const seen: string[] = [], firsts = new Set<string>();
    for (let i = 0; i < 8; i++) {
      await quote(page).click();
      const ids = await list(page).locator('.dq-pick').evaluateAll((l) => l.map((x) => x.getAttribute('data-dq')!));
      expect(ids.slice(0, 2)).toEqual(['', 'q7']);
      expect([...ids.slice(1)].sort()).toEqual(Array.from({ length: ids.length - 1 }, (_, k) => 'q' + (k + 1)).sort());
      seen.push(ids.join()); firsts.add(ids[2]);
      await list(page).locator('[aria-label="Close"]').click();
    }
    expect(new Set(seen).size).toBe(8);
    expect(firsts.size).toBeGreaterThan(2);
    const before = await all(page); expect(await all(page)).toEqual(before);   // the header's own list keeps its order
  });

  test('every quote has its own number, and the first sixty are where they were', async ({ page }) => {
    await boot(page); await show(page, true); await quote(page).click();
    const ids = await list(page).locator('.dq-pick').evaluateAll((l) => l.map((x) => x.getAttribute('data-dq')));
    expect(new Set(ids).size).toBe(ids.length);
    for (const [id, has] of [['q1', 'We are what we repeatedly do'], ['q16', 'Waste no more time'], ['q30', 'Discipline equals freedom'], ['q53', 'The supreme art of war'], ['q60', 'It does not matter how slowly'], ['q61', 'A journey of a thousand miles'], ['q100', 'Arise, awake, and stop not']]) {
      await expect(list(page).locator('.dq-pick[data-dq="' + id + '"]')).toContainText(has);   // an id is worn by hunters: it never moves
    }
  });

  test('nothing can be typed, and the header list stays a list', async ({ page }) => {
    await boot(page); await show(page, true); await quote(page).click();
    await expect(list(page).locator('input, textarea, [contenteditable]')).toHaveCount(0);
    await list(page).locator('[aria-label="Close"]').click();
    await page.evaluate(() => (window as any).__openQuotesSheet());
    await expect(list(page)).toContainText('WORDS TO LIVE BY');
    await expect(list(page).locator('.dq-pick')).toHaveCount(0);
  });
});

test.describe('W1362 -- another hunter\u2019s quote', () => {
  test('their quote and who said it, not yours to change; nothing for none, an unknown id, words or a bot', async ({ page }) => {
    await boot(page, { hb_card_quote: 'q1' });
    await show(page, false, { cardQuoteId: 'q53' });
    await expect(quote(page)).toContainText('The supreme art of war');
    await expect(quote(page)).toContainText('Sun Tzu');
    expect(await quote(page).evaluate((e) => e.tagName)).toBe('DIV');
    for (const none of [{}, { cardQuoteId: null }, { cardQuoteId: 'q9999' }, { cardQuoteId: '<b>hi</b>' }, { cardQuote: 'typed words' }, { cardQuoteId: 'q53', _sim: true }]) {
      await show(page, false, none);
      await expect(quote(page)).toHaveCount(0);
    }
  });

  for (const w of [320, 375, 430]) {
    test('every quote fits the card at ' + w + ' points', async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await boot(page);
      const n = (await all(page)).length;
      for (let i = 1; i <= n; i++) {
        await show(page, true, { cardQuoteId: 'q' + i });
        const r = await page.evaluate(() => {
          const t = document.querySelector('#pc-body .pcc-qtext')!.getBoundingClientRect(), p = document.querySelector('#pc-body .pcc-quote svg')!.getBoundingClientRect(), rec = document.querySelector('#pc-body .pcc-rec')!.getBoundingClientRect(), by = document.querySelector('#pc-body .pcc-qby')!.getBoundingClientRect();
          return { left: t.left, gap: p.left - t.right, over: innerWidth - p.right, below: rec.top - by.bottom, lines: Math.round(t.height / 23.4) };
        });
        expect(r.left, 'q' + i).toBeGreaterThanOrEqual(0);
        expect(r.gap, 'q' + i).toBeGreaterThan(0);
        expect(r.over, 'q' + i).toBeGreaterThanOrEqual(0);
        expect(r.below, 'q' + i).toBeGreaterThan(8);
        expect(r.lines, 'q' + i).toBeLessThanOrEqual(w < 350 ? 5 : 4);
      }
    });
  }
});
