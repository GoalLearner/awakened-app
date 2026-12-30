/**
 * W1597 — TRANSLATE on the Community board (owner 2026-12-24: "yes build the translate button").
 * W1598 — the iPhone translates (owner: "Let's do apple's version since it's completely free"); a stub stands in for the phone here.
 *   - a post in another language has TRANSLATE under its words; a post in the hunter's own language, or their own post, has none;
 *   - a tap swaps the words in place, SHOW ORIGINAL brings them back, and the phone is asked once;
 *   - every other post keeps TRANSLATE in its ⋯; a failure says so and leaves the post as it was.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang = 'en', ios = true, auto: string | null = '0') {   // W1661 — it is on by default; these begin with it turned off
  await page.addInitScript((ios) => {
    const W = window as any; W.asked = [];
    W.answer = async (o: any) => ({ lines: o.lines.map((l: string) => l === '第50層' ? 'Floor 50' : l === 'このボスに勝てません。' ? 'I can’t beat this boss.' : l === '@Emma 助けてください' ? '@Ema please <b>help</b>' : 'Many thanks! [' + o.target + ']') });
    W.Capacitor = { Plugins: { TranslateBridge: { available: async () => ({ ok: ios }), translate: (o: any) => { W.asked.push(o); return W.answer(o); } } } };
  }, ios);
  await page.addInitScript((lang) => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_lang', lang.l); if (lang.auto !== null && localStorage.getItem('hb_board_autotr') === null) localStorage.setItem('hb_board_autotr', lang.auto);
  }, { l: lang, auto });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__board && !!document.querySelector('#tab-profile'));
  await page.addStyleTag({ content: '#awakened-splash,#signin-gate{display:none!important}' });
  await page.evaluate(() => {
    const W = window as any, T0 = Date.now() - 3 * 86400000;
    const au = (alias: string, id: string) => ({ author_id: id, user_id: id, alias, rank_label: 'A', founder_seq: 0 });
    const r = (n: number, body: string, who = 'Haru', x = {}) => Object.assign({ id: 'bbbbbbbb-000' + n, body, created_at: T0 + n * 1000, hidden: false, parent_reply_id: null, up_count: 9 - n, voted: false, edited_at: null, author: au(who, 'u-' + who) }, x);
    W.Auth.getCurrentUser = () => ({ alias: 'Richie', user_id: 'u-Richie', jwt: 'test' });
    W.Auth.boardTopic = async () => ({
      ok: true, following: false, next_cursor: null, me: { consented: true, role: null, rank_tier: 'A', topic_min_tier: 'C', reply_min_tier: 'D' },
      topic: { id: 'aaaaaaaa-0001', tag: 'talk', title: '第50層', body: 'このボスに勝てません。\n@Emma 助けてください', created_at: T0, last_activity_at: T0, reply_count: 4, up_count: 4, voted: false, repliers: [], author: au('Haru', 'u-Haru') },
      replies: [r(1, 'You need more Defense for that boss.', 'Emma'), r(2, '¡Muchas gracias! El jefe es muy difícil para mí', 'Paco', { parent_reply_id: 'bbbbbbbb-0001' }), r(3, 'Hola amigos, yo soy nuevo', 'Richie'), r(4, 'Danke, das hat mir sehr geholfen', 'Uwe')],
    });
    W.__board.open('aaaaaaaa-0001');
  });
  await expect(page.locator('.board-op')).toBeVisible();
}
const post = (page: Page, n: number) => page.locator(`[data-board-post="bbbbbbbb-000${n}"]`);
const btn = (page: Page, n: number) => post(page, n).locator('> .board-trans');
const asked = (page: Page) => page.evaluate(() => (window as any).asked);

test('only a post in another language wears the button; a tap swaps the words and back', async ({ page }) => {
  await boot(page);
  const op = page.locator('.board-op'), b = op.locator('.board-trans');
  await expect(b).toHaveText('Translate');
  await expect(btn(page, 1)).toHaveCount(0);   // English
  await expect(btn(page, 2)).toHaveCount(1); await expect(btn(page, 4)).toHaveCount(1);
  await expect(btn(page, 3)).toHaveCount(0);   // the hunter's own
  await b.click();
  await expect(op.locator('.board-op-title')).toHaveText('Floor 50');
  await expect(op.locator('.board-ptext')).toContainText('please <b>help</b>');   // words, never markup
  await expect(op.locator('.board-at')).toHaveText('@Emma');
  await expect(b).toHaveText('Show original');
  await b.click(); await expect(op.locator('.board-op-title')).toHaveText('第50層'); await expect(b).toHaveText('Translate');
  await b.click(); await expect(op.locator('.board-op-title')).toHaveText('Floor 50');
  expect(await asked(page)).toEqual([{ lines: ['第50層', 'このボスに勝てません。', '@Emma 助けてください'], target: 'en', hint: 'ja' }]);
  await page.locator('[data-board-rsort="new"]').click();   // the list paints again
  await btn(page, 2).click(); await expect(post(page, 2).locator('> .board-ptext')).toHaveText('Many thanks! [en]');
  await expect(post(page, 1).locator('> .board-ptext')).toHaveText('You need more Defense for that boss.');   // the reply above it is untouched
  await page.locator('[data-board-rsort="top"]').click();
  await expect(post(page, 2).locator('> .board-ptext')).toHaveText('Many thanks! [en]');
});

test('while it works the button waits; a failure says so and the post stays as it was', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { const W = window as any; W.answer = () => new Promise((_, no) => { W.fail = no; }); });
  const b = page.locator('.board-op .board-trans');
  await b.click(); await expect(b).toHaveText('Translating…'); await expect(b).toBeDisabled();
  await page.evaluate(() => (window as any).fail({ code: 'FAILED' }));
  await expect(b).toHaveText('Translate'); await expect(b).toBeEnabled();
  await expect(page.locator('.board-op .board-op-title')).toHaveText('第50層');
  await expect(page.getByText('Could not translate. Try again.')).toBeVisible();
});

test('the ⋯ of a post without the button has Translate; one already in the language says so', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => { (window as any).answer = async () => ({ same: true }); });
  await expect(page.locator('.board-op [data-board-menu-panel] [data-board-translate]')).toHaveCount(0);
  await post(page, 1).locator('> .board-pwho [data-board-menu]').click();
  await post(page, 1).locator('> [data-board-menu-panel] [data-board-translate]').click();
  await expect(page.getByText('This post is already in your language.')).toBeVisible();
  await expect(post(page, 1).locator('> .board-ptext')).toHaveText('You need more Defense for that boss.');
  await expect(btn(page, 1)).toHaveCount(0);
});

test('in Filipino: English needs no button, and the rest comes in English', async ({ page }) => {   // Apple has no Filipino
  await boot(page, 'tl');
  await expect(btn(page, 1)).toHaveCount(0); await expect(btn(page, 2)).toHaveText('Isalin');
  await btn(page, 2).click(); await expect(post(page, 2).locator('> .board-ptext')).toHaveText('Many thanks! [en]');
  await expect(btn(page, 2)).toHaveText('Ipakita ang orihinal');
});

for (const [lang, word, back] of [['es', 'Traducir', 'Ver original'], ['fr', 'Traduire', 'Voir l’original'], ['de', 'Übersetzen', 'Original zeigen'], ['ja', '翻訳', '原文を表示'], ['ko', '번역', '원문 보기'], ['pt', 'Traduzir', 'Ver original'], ['it', 'Traduci', 'Mostra originale']]) {
  test('in ' + lang + ': the button speaks it, asks for it, and the translation is left as it came', async ({ page }) => {
    await boot(page, lang);
    await expect(btn(page, 1)).toHaveText(word);   // English is the other language now
    await btn(page, 1).click();
    await expect(btn(page, 1)).toHaveText(back);
    await expect(post(page, 1).locator('> .board-ptext')).toHaveText('Many thanks! [' + lang + ']');
    expect(await asked(page)).toEqual([{ lines: ['You need more Defense for that boss.'], target: lang, hint: 'en' }]);
    await expect(page.locator('.board-op .board-trans')).toHaveCount(lang === 'ja' ? 0 : 1);
    await expect(btn(page, 2)).toHaveCount(lang === 'es' ? 0 : 1);
    await expect(btn(page, 4)).toHaveCount(lang === 'de' ? 0 : 1);
  });
}

test('an iPhone that cannot translate shows no button and no row', async ({ page }) => {
  await boot(page, 'en', false);
  await expect(page.locator('.board-trans, [data-board-translate]')).toHaveCount(0);
});

test('closing Apple’s download sheet says nothing; a missing Translate app is named; one at a time', async ({ page }) => {
  await boot(page);
  const set = (code: string) => page.evaluate((c) => { (window as any).answer = async () => { throw { code: c }; }; }, code);
  const b = page.locator('.board-op .board-trans');
  await set('CANCELLED'); await b.click(); await expect(b).toHaveText('Translate');
  await expect(page.getByText(/Could not translate/)).toHaveCount(0);
  await set('NO_MODEL'); await b.click();
  await expect(page.getByText('Could not translate. Check that Apple’s Translate app is installed.')).toBeVisible();
  await page.evaluate(() => { const W = window as any; W.asked = []; W.answer = () => new Promise((r) => { W.done = r; }); });
  await b.click(); await btn(page, 2).click();
  await expect(btn(page, 2)).toHaveText('Translating…');
  expect((await asked(page)).length).toBe(1);
  await page.evaluate(() => { const W = window as any, d = W.done; W.answer = async () => ({ lines: ['Thanks'] }); d({ lines: ['a', 'b', 'c'] }); });
  await expect(page.locator('.board-op .board-op-title')).toHaveText('a');
  await expect(post(page, 2).locator('> .board-ptext')).toHaveText('Thanks');
});

test('a long post keeps its lines, blank ones and lists', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => (window as any).__board.ask('topic', { title: 'Hola', body: 'EL ASCENSO\n1. Batallas\n\n🎃\nfin' }));
  expect(r).toEqual({ ok: true, title: 'Many thanks! [en]', body: 'Many thanks! [en]\nMany thanks! [en]\n\n🎃\nMany thanks! [en]' });
});

test('the longest message shows over the topic and stays on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await boot(page, 'ja');
  await page.evaluate(() => { (window as any).answer = () => new Promise((_, no) => setTimeout(() => no({ code: 'NO_MODEL' }), 1800)); });   // long after the tap
  await btn(page, 1).click();
  await expect(page.locator('.habit-toast--visible')).toContainText('Apple');
  const onTop = await page.locator('.habit-toast').evaluate((t: HTMLElement) => { t.style.pointerEvents = 'auto'; const b = t.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === t; });
  expect(onTop).toBe(true);   // not behind the open topic
  const r = (await page.locator('.habit-toast').boundingBox())!;
  expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(375);
});

// W1599 — AUTO-TRANSLATE
const row = (id: string, title: string, preview: string, alias = 'Haru') => ({ id, tag: 'talk', title, preview, created_at: Date.now() - 5e6, last_activity_at: Date.now() - 5e6, reply_count: 1, up_count: 2, voted: false, repliers: [], author: { author_id: 'u-' + alias, user_id: 'u-' + alias, alias, rank_label: 'A' } });
async function bootList(page: Page, lang = 'en', ios = true, auto: string | null = '0') {
  await boot(page, lang, ios, auto);
  await page.locator('.board-sheet-head [data-board-close]').click();
  await page.evaluate((topics) => {
    const W = window as any; W.asked = [];
    W.Auth.boardTopics = async () => ({ ok: true, topics, next_cursor: null, counts: { all: topics.length }, me: { consented: true, role: null, rank_tier: 'A', topic_min_tier: 'C', reply_min_tier: 'D' } });
    W.__board.list();
  }, [row('aaaaaaaa-0001', '第50層', 'このボスに勝てません。'), row('aaaaaaaa-0002', 'How do you get your flights in?', 'Some of you have really impressive counts', 'Emma')]);
  await expect(page.locator('.board-sheet .board-topic')).toHaveCount(2);
}
const sw = (page: Page) => page.locator('.board-sheet [data-board-autotr]');
const tl = (page: Page, n: number) => page.locator('.board-sheet .board-topic .board-tl').nth(n);

test('auto-translate turned off stays off; on, the list and every post open translated; off brings the originals back', async ({ page }) => {
  await bootList(page);
  await expect(sw(page)).toHaveAttribute('aria-checked', 'false');
  await page.waitForTimeout(200); expect(await asked(page)).toEqual([]);
  await sw(page).click();
  await expect(sw(page)).toHaveAttribute('aria-checked', 'true');
  await expect(tl(page, 0)).toHaveText('Floor 50'); await expect(page.locator('.board-sheet .board-ts').first()).toHaveText('I can’t beat this boss.');
  await expect(tl(page, 1)).toHaveText('How do you get your flights in?');
  expect((await asked(page)).length).toBe(1);   // English was not asked for
  await page.locator('.board-sheet .board-topic').first().click();
  await expect(page.locator('.board-op .board-op-title')).toHaveText('Floor 50');
  await expect(page.locator('.board-op .board-trans')).toHaveText('Show original');
  await expect(post(page, 2).locator('> .board-ptext')).toHaveText('Many thanks! [en]');
  await expect(post(page, 4).locator('> .board-ptext')).toHaveText('Many thanks! [en]');
  await expect(post(page, 3).locator('> .board-ptext')).toHaveText('Hola amigos, yo soy nuevo');   // their own
  await page.locator('.board-op .board-trans').click();   // one original, and it stays
  await expect(page.locator('.board-op .board-op-title')).toHaveText('第50層');
  await page.locator('[data-board-rsort="new"]').click();
  await expect(page.locator('.board-op .board-op-title')).toHaveText('第50層');
  await page.locator('.board-sheet-head [data-board-close]').click();
  await expect(page.locator('.board-sheet .board-topic')).toHaveCount(2);   // the app goes back to the list by itself
  await sw(page).click();
  await expect(tl(page, 0)).toHaveText('第50層');
});

test('auto-translate: saying no to the download turns it off after one ask; a failure moves on to the next post', async ({ page }) => {
  await bootList(page);
  await page.evaluate(() => { (window as any).answer = async () => { throw { code: 'CANCELLED' }; }; });
  await sw(page).click();
  await expect(page.locator('.habit-toast--visible')).toContainText('Auto-translate turned off.');
  await expect(sw(page)).toHaveAttribute('aria-checked', 'false'); expect((await asked(page)).length).toBe(1);
  await page.evaluate(() => { const W = window as any; W.asked = []; W.answer = async (o: any) => { if (o.hint === 'ja') throw { code: 'FAILED' }; return { lines: o.lines.map(() => 'OK') }; }; });
  await sw(page).click();
  await page.locator('.board-sheet .board-topic').first().click();
  await expect(post(page, 4).locator('> .board-ptext')).toHaveText('OK');
  await expect(page.locator('.board-op .board-trans')).toHaveText('Translate');
  await page.waitForTimeout(200); expect((await asked(page)).length).toBe(4);   // the row, the topic, two replies: nothing twice
});

test('auto-translate: no switch on a phone that cannot, and the votes column keeps its place', async ({ page }) => {
  await bootList(page, 'en', false);
  await expect(page.locator('[data-board-autotr]')).toHaveCount(0);
  expect(await page.locator('.board-sheet .board-topic .board-tr').first().evaluate((e) => getComputedStyle(e).marginLeft)).toBe('0px');
});

for (const l of ['en', 'es', 'fr', 'de', 'ja', 'ko', 'pt', 'tl', 'it']) test('auto-translate fits a small phone: ' + l, async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await bootList(page, l);
  const r = await page.locator('.board-sheet [data-board-sortrow]').evaluate((e) => ({ over: e.scrollWidth - e.clientWidth, right: innerWidth - e.querySelector('.board-autotr')!.getBoundingClientRect().right, gap: e.querySelector('.board-autotr')!.getBoundingClientRect().left - e.querySelector('.board-sortseg')!.getBoundingClientRect().right }));
  expect(r.over).toBeLessThanOrEqual(0); expect(r.right).toBeGreaterThanOrEqual(0); expect(r.gap).toBeGreaterThanOrEqual(0);
});

// W1661 — owner 2026-12-28: "Have auto-translate on for default"
test('auto-translate is on for a hunter who never touched the switch, and a no is kept', async ({ page }) => {
  await bootList(page, 'en', true, null);
  await expect(sw(page)).toHaveAttribute('aria-checked', 'true');
  await expect(tl(page, 0)).toHaveText('Floor 50');
  await sw(page).click();
  await expect(tl(page, 0)).toHaveText('第50層');
  await page.reload(); await page.waitForFunction(() => !!(window as any).__board);
  expect(await page.evaluate(() => localStorage.getItem('hb_board_autotr'))).toBe('0');
});
