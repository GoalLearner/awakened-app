/**
 * W1694 (owner 2026-12-29: "if a close friend wants to play I can just give them ... access to founders for life") — the
 * owner's row on a hunter's card, and what the friend sees. No code box: Apple refuses apps with their own unlock codes.
 */
import { test, expect, Page } from '@playwright/test';

const FRIEND = { alias: 'Close Friend', rankTier: 'E', rankLabel: 'E RANK', avatarId: 'avatar-skin-shadowborn.png', power: 120, bossesSlain: 2, avgStepsPerDay: 5000, netWorth: 100, bestFloor: 1, founderSeq: 0 };
async function boot(page: Page, o: { me?: string; w?: number; h?: number; lang?: string } = {}) {
  await page.setViewportSize({ width: o.w || 390, height: o.h || 844 });
  await page.addInitScript(([lang, me]) => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_bosses_engagement_migrated', 'hb_v4_letter', 'hb_board_consent_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_crown_roster_v1', JSON.stringify({ at: Date.now(), list: [{ alias: 'richie', role: 'owner' }, { alias: 'modder', role: 'mod' }] }));
    localStorage.setItem('hb_hunter_name', me);
    if (lang) localStorage.setItem('hb_lang', lang);
  }, [o.lang || '', o.me || 'Richie']);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__pcRender && !!document.querySelector('[data-tab="profile"]'));
  await page.evaluate((me) => {
    const A = (window as any).Auth, w = window as any; w.__asks = []; w.__answer = null;
    A.getCurrentUser = () => ({ jwt: 'e2e', alias: me });
    A.giftFounder = async (alias: string, remove: boolean) => { w.__asks.push([alias, !!remove]); return w.__answer || (remove ? { ok: true, removed: true } : { ok: true, founder_seq: 1001 }); };
    document.getElementById('awakened-splash')?.remove();
  }, o.me || 'Richie');
}
const card = (page: Page, extra: Record<string, unknown> = {}, own = false) => page.evaluate(([d, o]) => (window as any).__pcRender(d, o), [{ ...FRIEND, ...extra }, own] as any);
const row = (page: Page) => page.locator('#pc-body [data-pcgift]');
const asks = (page: Page) => page.evaluate(() => (window as any).__asks);

test('two taps make a friend a Founder for life; two more take it back', async ({ page }) => {
  await boot(page); await card(page);
  await expect(row(page)).toHaveText('Make Founder');
  await row(page).click();
  await expect(row(page)).toHaveText('Tap again: member for life');
  expect(await asks(page)).toEqual([]);   // one tap gives nothing
  await row(page).click();
  await expect(row(page)).toHaveText('Founder for life');
  await row(page).click();
  await expect(row(page)).toHaveText('Tap again to take it back');
  await row(page).click();
  await expect(row(page)).toHaveText('Make Founder');
  expect(await asks(page)).toEqual([['Close Friend', false], ['Close Friend', true]]);
});

test('one tap and a wait changes nothing; a refusal says why and stays as it was', async ({ page }) => {
  await boot(page); await card(page);
  await row(page).click();
  await expect(row(page)).toHaveText('Make Founder', { timeout: 6000 });
  expect(await asks(page)).toEqual([]);
  await page.evaluate(() => { (window as any).__answer = { ok: false, code: 'TWO_HUNTERS', detail: 'Two hunters share that name.' }; });
  await row(page).click(); await row(page).click();
  await expect(page.locator('.habit-toast').filter({ hasText: 'Two hunters share that name.' })).toHaveCount(1);
  await expect(row(page)).toHaveText('Make Founder');
});

test('nobody else has the row: a moderator, a hunter; nor the own card, nor a Founder who earned it', async ({ page }) => {
  await boot(page);
  await card(page, { founderSeq: 7 }); await expect(row(page)).toHaveCount(0);
  await card(page, { alias: 'Richie' }, true); await expect(row(page)).toHaveCount(0);
  await card(page, { founderSeq: 1003 }); await expect(row(page)).toHaveText('Founder for life');
  for (const me of ['Modder', 'Somebody']) {
    await page.evaluate((m) => { (window as any).Auth.getCurrentUser = () => ({ jwt: 'e2e', alias: m }); localStorage.setItem('hb_hunter_name', m); }, me);
    await card(page); await expect(page.locator('#pc-body .pcc-hero')).toBeVisible(); await expect(row(page)).toHaveCount(0);
  }
});

for (const [lang, title, body] of [['', 'Founder', 'You are a member for life.'], ['es', 'Fundador', 'Eres miembro de por vida.']]) {
  test('the friend hears of it once, and C rank and up is open' + (lang ? ' (' + lang + ')' : ''), async ({ page }) => {
    await boot(page, { me: 'Close Friend', lang });
    const ask = () => page.evaluate(async () => {
      const A = (window as any).Auth;
      A.fetchEntitlements = async () => { A._memberAnswer({ premium: false, live: true, founder_seq: 1001 }); return { ok: true, skins: [], member: true, founderSeq: 1001 }; };
      await (window as any).__skins.refresh();
    });
    await page.mouse.click(5, 5);
    await ask();
    const c = page.locator('#big-win').filter({ hasText: title });   // W1703 — a full screen, was a small card
    await expect(c).toHaveCount(1); await expect(c).toContainText(body); await expect(c).not.toContainText('1001');
    expect(await page.evaluate(() => (window as any).Auth.isMember())).toBe(true);
    await expect(c).toHaveClass(/bw-done/, { timeout: 8000 });
    await c.locator('[data-bw-on]').click(); await expect(c).toHaveCount(0);
    await ask(); await page.waitForTimeout(700);
    await expect(c).toHaveCount(0);
  });
}

test('the row fits and is a full tap high at 320 and 430', async ({ page }) => {
  await boot(page);
  for (const [w, h] of [[320, 568], [430, 932]]) {
    await page.setViewportSize({ width: w, height: h }); await card(page); await row(page).click();
    const r = await row(page).evaluate((e) => { const b = e.getBoundingClientRect(), t = e.querySelector('.pcc-frt')!.getBoundingClientRect(); return { h: b.height >= 44, l: t.left >= b.left + 8, r: t.right <= b.right - 8, one: t.height < 30 }; });
    expect([w, r]).toEqual([w, { h: true, l: true, r: true, one: true }]);
    if (process.env.GIFT_SHOTS) { await row(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await page.screenshot({ path: process.env.GIFT_SHOTS + '/gift-' + w + '.png' }); }
  }
});

test('the owner, a member for life, can turn the thank you over to the offer and try a purchase; nobody else can', async ({ page }) => {
  for (const me of ['Richie', 'modder']) {
    await boot(page, { me });
    await page.evaluate(() => {
      const w = window as any, A = w.Auth; w.__bought = [];
      A.iapAvailable = () => true; A.isPaid = () => true; A.founderSeq = () => 1; A.getPremiumPrices = async () => ({ ok: false });
      A.purchasePremium = async (id: string, trying?: boolean) => { w.__bought.push(id + (trying ? ' try' : '')); return { ok: true, member: true }; };
      w.__openFounder();
    });
    const sheet = page.locator('#founder-sheet'), offer = page.locator('[data-premium-offer]');
    await expect(sheet).toContainText('Member for life');
    if (me === 'modder') { await expect(offer).toHaveCount(0); continue; }
    await offer.click();
    await expect(page.locator('[data-premium-buy]')).toHaveCount(2);
    if (process.env.SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: '.t/offer.png' }); }
    await page.locator('[data-premium-buy="yearly"]').click();
    await expect(page.locator('#mb-stage')).toContainText('Welcome, member');   // W1701
    await page.locator('#mb-stage .mb-go').click();
    await page.evaluate(() => (window as any).__openFounder());
    await expect(sheet).toContainText('Member for life');   // back to the thank you
    if (process.env.SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: '.t/receipt.png' }); }
    expect(await page.evaluate(() => (window as any).__bought)).toEqual(['com.goallearner.awakened.premium.yearly try']);
  }
});
