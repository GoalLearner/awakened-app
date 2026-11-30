/**
 * Awakened — the quote on a player card (W1362).
 *
 * Owner 2026-11-30: "An ability to add a quote to your player card ... Creating your own bio", "Yes build the rest using those
 * rules". The server's side (filter, reports, moderators, blocks) is backend/src/handlers/card-quote.itest.test.ts; here the
 * card and its taps, with the server's answers stubbed.
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
const DATA = { alias: 'Richie', rankTier: 'S', avatarId: 'avatar-skin-shadowborn.png', power: 6359, bossesSlain: 539, avgStepsPerDay: 4501, ultraRareDrops: 28, bestFloor: 101, arenaTitle: 'beyond_the_king' };
const Q = 'I walk at five so the rest of the day is mine.';

async function boot(page: Page, consented = true) {
  await page.addInitScript((yes) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    if (yes) localStorage.setItem('hb_board_consent_v1', '1');
  }, consented);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__pcRender && !!(window as any).Auth && typeof (window as any).Auth.saveCardQuote === 'function');
  await page.evaluate(() => {
    const w = window as any; w.__calls = []; w.__next = { ok: true };
    const stub = (n: string) => { w.Auth[n] = (...a: unknown[]) => { w.__calls.push([n, ...a]); const r = typeof w.__next === 'function' ? w.__next(n, a) : w.__next; return Promise.resolve(r); }; };
    ['saveCardQuote', 'reportCardQuote', 'moderateCardQuote', 'boardBlockAlias', 'boardConsent'].forEach(stub);
  });
}
const show = (page: Page, own: boolean, extra: Record<string, unknown> = {}) => page.evaluate(([d, o]) => (window as any).__pcRender(d, o), [{ ...DATA, ...extra }, own] as [Record<string, unknown>, boolean]);
const answer = (page: Page, r: unknown) => page.evaluate((x) => { (window as any).__next = x; }, r);
const calls = (page: Page) => page.evaluate(() => (window as any).__calls);
const quote = (page: Page) => page.locator('#pc-body .pcc-quote');
const editor = (page: Page) => page.locator('#pcq-overlay');

test.describe('W1362 — your own quote', () => {
  test('add one: the card says Add a quote, the editor saves it, the card shows it', async ({ page }) => {
    await boot(page); await show(page, true);
    await expect(quote(page)).toHaveText('Add a quote');
    await quote(page).click();
    const ta = editor(page).locator('textarea');
    await expect(ta).toBeFocused();
    await ta.fill('  ' + Q);
    await expect(editor(page).locator('[data-pcq-count]')).toHaveText((Q.length + 2) + ' / 80');
    await answer(page, { ok: true, quote: Q });
    await editor(page).locator('.pcq-btn--go').click();
    await expect(editor(page)).toHaveCount(0);
    await expect(quote(page).locator('.pcc-qtext')).toHaveText('\u201C' + Q + '\u201D');
    expect(await calls(page)).toEqual([['saveCardQuote', Q]]);
  });

  test('edit it: the editor opens with it; Cancel changes nothing; an empty one takes it down', async ({ page }) => {
    await boot(page); await show(page, true, { cardQuote: Q });
    await quote(page).click();
    await expect(editor(page).locator('textarea')).toHaveValue(Q);
    await editor(page).locator('textarea').fill('Something else');
    await editor(page).locator('[data-pcq-cancel]').click();
    await expect(quote(page)).toContainText(Q);
    expect(await calls(page)).toEqual([]);
    await quote(page).click();
    await editor(page).locator('textarea').fill('');
    await answer(page, { ok: true, quote: '' });
    await editor(page).locator('.pcq-btn--go').click();
    await expect(quote(page)).toHaveText('Add a quote');
  });

  test('it is one line of eighty: Enter and pasted breaks become spaces, the rest is cut', async ({ page }) => {
    await boot(page); await show(page, true);
    await quote(page).click();
    const ta = editor(page).locator('textarea');
    await ta.evaluate((el: HTMLTextAreaElement) => { el.value = 'One\n\nmore\r\nrep'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(ta).toHaveValue('One more rep');
    await ta.fill(''); await ta.pressSequentially('a'.repeat(90));
    expect((await ta.inputValue()).length).toBe(80);
  });

  test('refused words stay in the editor with the reason; nothing on the card changes', async ({ page }) => {
    await boot(page); await show(page, true, { cardQuote: Q });
    for (const [code, detail, says] of [['PROFANITY', 'Choose different words. Other hunters read this.', /different words/], ['MUTED', 'You are muted.', /muted/], ['NETWORK', '', /connection/], ['QUOTE_REMOVED', 'That quote was taken down. Write a different one.', /taken down/]] as [string, string, RegExp][]) {
      await quote(page).click();
      await editor(page).locator('textarea').fill('words');
      await answer(page, { ok: false, code, detail });
      await editor(page).locator('.pcq-btn--go').click();
      await expect(editor(page).locator('.pcq-err')).toHaveText(says);
      await expect(editor(page).locator('textarea')).toHaveValue('words');
      await editor(page).locator('[data-pcq-cancel]').click();
      await expect(quote(page)).toContainText(Q);
    }
  });

  test('the Community rules come first, once', async ({ page }) => {
    await boot(page, false); await show(page, true);
    await quote(page).click();
    await expect(page.locator('.board-sheet--rules')).toBeVisible();
    await expect(editor(page)).toHaveCount(0);
    await page.waitForTimeout(450);
    await answer(page, { ok: true });
    await page.locator('[data-board-agree]').click();
    await expect(editor(page)).toBeVisible();
    await editor(page).locator('[data-pcq-cancel]').click();
    await expect(page.locator('.board-sheet--rules')).toHaveCount(0);
    await quote(page).click();
    await expect(editor(page)).toBeVisible();
  });

  test('rules the server has not seen: the rules open, and the words are kept', async ({ page }) => {
    await boot(page); await show(page, true);
    await quote(page).click();
    await editor(page).locator('textarea').fill(Q);
    await answer(page, { ok: false, code: 'CONSENT_REQUIRED' });
    await editor(page).locator('.pcq-btn--go').click();
    await expect(page.locator('.board-sheet--rules')).toBeVisible();
    await page.waitForTimeout(450);
    await answer(page, { ok: true });
    await page.locator('[data-board-agree]').click();
    await expect(editor(page).locator('textarea')).toHaveValue(Q);
  });

  test('a hidden quote says so to its hunter, and has no flag', async ({ page }) => {
    await boot(page); await show(page, true, { cardQuote: Q, cardQuoteHidden: true });
    await expect(quote(page).locator('.pcc-qnote')).toHaveText('Hidden. Write a different one.');
    await expect(quote(page).locator('.pcc-qflag')).toHaveCount(0);
  });
});

test.describe('W1362 — another hunter\u2019s quote', () => {
  test('shows the words as text, never as markup; no quote, no line; a bot has none', async ({ page }) => {
    await boot(page); await show(page, false, { cardQuote: '<img src=x onerror="window.__x=1"> & "rise"' });
    await expect(quote(page).locator('.pcc-qtext')).toHaveText('\u201C<img src=x onerror="window.__x=1"> & "rise"\u201D');
    expect(await page.evaluate(() => (window as any).__x)).toBeUndefined();
    await expect(quote(page).locator('img')).toHaveCount(0);
    for (const none of [{}, { cardQuote: null }, { cardQuote: '  ' }, { cardQuote: Q, _sim: true }]) { await show(page, false, none); await expect(quote(page)).toHaveCount(0); }
    await show(page, false, { cardQuote: Q });
    await expect(quote(page)).not.toHaveAttribute('data-pcquote', '1');   // not yours to edit
  });

  test('the flag opens Report; one tap reports, and a quote hidden by it leaves', async ({ page }) => {
    await boot(page); await show(page, false, { cardQuote: Q });
    const menu = quote(page).locator('[data-pcqmenu]'), flag = quote(page).locator('.pcc-qflag');
    await expect(menu).toBeHidden();
    await flag.click(); await expect(menu).toBeVisible();
    await flag.click(); await expect(menu).toBeHidden();
    await flag.click();
    await expect(menu).not.toContainText('Moderator');
    await answer(page, { ok: true, already: false, auto_hidden: false });
    await menu.locator('[data-pcqreason="offensive"]').click();
    await expect(menu).toBeHidden();
    await expect(quote(page)).toContainText(Q);
    await flag.click();
    await answer(page, { ok: true, auto_hidden: true });
    await menu.locator('[data-pcqreason="harassment"]').click();
    await expect(quote(page)).toHaveCount(0);
    expect(await calls(page)).toEqual([['reportCardQuote', 'Richie', 'offensive'], ['reportCardQuote', 'Richie', 'harassment']]);
  });

  test('Block takes two taps and closes the card', async ({ page }) => {
    await boot(page); await show(page, false, { cardQuote: Q });
    await quote(page).locator('.pcc-qflag').click();
    const b = quote(page).locator('[data-pcqblock]');
    await expect(b).toHaveText('Block Richie');
    await b.click(); await expect(b).toHaveText('Tap again to block');
    expect(await calls(page)).toEqual([]);
    await b.click();
    await expect(page.locator('#pc-sheet')).toBeHidden();
    expect(await calls(page)).toEqual([['boardBlockAlias', 'Richie']]);
  });

  test('a moderator sees the reports, removes it and restores it', async ({ page }) => {
    await boot(page); await show(page, false, { cardQuote: Q, cardQuoteMod: true, cardQuoteReports: 2 });
    await expect(quote(page).locator('.pcc-qnote')).toHaveText('2 reports');
    await quote(page).locator('.pcc-qflag').click();
    const rm = quote(page).locator('[data-pcqmod="remove"]');
    await answer(page, { ok: true, hidden: true, muted: false });
    await rm.click(); await rm.click();
    await expect(quote(page).locator('.pcc-qnote')).toHaveText('Hidden');
    await quote(page).locator('.pcc-qflag').click();
    await answer(page, { ok: true, hidden: false });
    await quote(page).locator('[data-pcqmod="restore"]').click();
    await expect(quote(page).locator('.pcc-qnote')).toHaveCount(0);
    expect(await calls(page)).toEqual([['moderateCardQuote', 'Richie', 'remove', 0], ['moderateCardQuote', 'Richie', 'restore', 0]]);
  });

  for (const w of [320, 375, 430]) {
    test('the longest quote and its menu fit at ' + w + ' points', async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await boot(page);
      for (const words of ['W'.repeat(80), 'Every floor I climb is a promise I kept to the version of me who could not yet.']) {
        await show(page, false, { cardQuote: words, cardQuoteMod: true, cardQuoteReports: 3 });
        await quote(page).locator('.pcc-qflag').click();
        await page.waitForTimeout(300);
        const off = await page.evaluate(() => [].filter.call(document.querySelectorAll('#pc-body .pcc-quote, #pc-body .pcc-quote *'), (e: any) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).length);
        expect(off, words.slice(0, 12)).toBe(0);
        const gap = await page.evaluate(() => { const t = document.querySelector('#pc-body .pcc-qtext')!.getBoundingClientRect(), f = document.querySelector('#pc-body .pcc-qflag svg')!.getBoundingClientRect(); return f.left - t.right; });
        expect(gap).toBeGreaterThan(0);   // the flag never sits on the words
      }
    });
  }
});
