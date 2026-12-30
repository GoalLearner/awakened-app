/**
 * W1676 — the free climb. Owner, 2026-12-28: "complete everything until the end of D1 ... cap out the XP and stats for all free
 * users right before CIII. But they can participate and use the app everyday until then." XP past it is held until they join.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, o: { points?: number; paid?: string | null; founder?: number; bank?: object; on?: boolean; lang?: string } = {}) {
  await page.addInitScript((o) => {
    const w = window as any;
    w.__freeCapOn = o.on !== false;
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_v4_letter',
      'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
    ].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_tier_xp_v3', '0');
    localStorage.setItem('hb_v4', JSON.stringify({ at: 1, wins: 0, xp: 0 }));
    localStorage.setItem('hb_points', String(o.points ?? 1180));
    if (o.lang) localStorage.setItem('hb_lang', o.lang);
    if (o.paid !== null) localStorage.setItem('hb_paid_member', o.paid ?? '0');
    if (o.founder) localStorage.setItem('hb_founder_seq', String(o.founder));
    if (o.bank) localStorage.setItem('hb_xp_bank', JSON.stringify(o.bank));
  }, o as any);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => { const A = (window as any).Auth; A.iapAvailable = () => true; A.getPremiumPrices = async () => ({ ok: false }); });
}
const win = (page: Page, id: string, rank = 'D') => page.evaluate((a) => (window as any).__v4.payWin('multi', a[0], a[1]), [id, rank]);
const state = (page: Page) => page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('hb_stats') || '{}');
  return { xp: Number(localStorage.getItem('hb_points')), bank: JSON.parse(localStorage.getItem('hb_xp_bank') || 'null')?.xp || 0, str: Number(st.STR?.pts) || 0 };
});
const join = (page: Page) => page.evaluate(() => { localStorage.setItem('hb_founder_seq', '0'); const A = (window as any).Auth; A.isPaid = () => true; window.dispatchEvent(new Event('aw-membership')); });

test.describe('W1676 — free ends at D I', () => {
  test('XP and stats stop at 1,199, and what is won past it is held', async ({ page }) => {
    await boot(page);
    const a = await state(page);
    expect(await win(page, 'the_cloven_titan')).toBe(25);
    const b = await state(page);
    expect(b.xp).toBe(1199);
    expect(b.bank).toBeGreaterThanOrEqual(6);
    expect(await win(page, 'the_steel_wolf')).toBe(25);
    const c = await state(page);
    expect(c.xp).toBe(1199);
    expect(c.bank).toBe(b.bank + 25);
    expect(c.str).toBe(b.str);            // full: nothing trains
    expect(b.str).toBeGreaterThan(a.str); // the part that counted did
  });

  test('joining pays all of it: XP and stats', async ({ page }) => {
    await boot(page, { points: 1199, bank: { xp: 640, tr: { balanced: 640 } } });
    expect((await state(page)).xp).toBe(1199);
    const was = (await state(page)).str;
    await join(page);
    await expect.poll(async () => (await state(page)).bank).toBe(0);
    const s = await state(page);
    expect(s.xp).toBeGreaterThanOrEqual(1839);
    expect(s.str).toBeGreaterThan(was + 200);
    await join(page);   // never twice
    expect((await state(page)).xp).toBe(s.xp);
  });

  test('a paying member and a Founder are never held', async ({ page }) => {
    await boot(page, { paid: '0', founder: 7 });
    await win(page, 'the_cloven_titan');
    const s = await state(page);
    expect(s.xp).toBeGreaterThanOrEqual(1205);
    expect(s.bank).toBe(0);
  });

  test('a hunter already past D I keeps every point; new XP waits', async ({ page }) => {
    await boot(page, { points: 5000 });
    await win(page, 'the_cloven_titan');
    const s = await state(page);
    expect(s.xp).toBe(5000);
    expect(s.bank).toBeGreaterThan(0);
  });

  test('before the server has answered XP is held but nothing is sold', async ({ page }) => {
    await boot(page, { points: 1199, paid: null });
    await page.evaluate(() => { (window as any).Auth.paidKnown = () => false; });
    await win(page, 'the_cloven_titan');
    await page.waitForTimeout(3500);
    expect((await state(page)).xp).toBe(1199);
    await expect(page.locator('#founder-sheet')).toBeHidden();
  });

  test('the sheet opens by itself once, with the price, the terms and the XP waiting', async ({ page }) => {
    await boot(page, { points: 1199, bank: { xp: 615, tr: {} } });
    const calm = () => page.evaluate(() => document.getElementById('fa-coachmark-overlay')?.classList.add('hidden'));   // a first-days card: the sheet waits behind it
    const t = setInterval(() => { calm().catch(() => {}); }, 400);
    await win(page, 'the_cloven_titan');
    const sh = page.locator('#founder-sheet');
    await expect(sh).toBeVisible({ timeout: 15_000 });
    await expect(sh).toContainText('You reached the end of D I.');
    await expect(sh).toContainText('640 XP saved');
    await expect(sh).toContainText('$3.99/month');
    await expect(sh).toContainText('$24.99/year · SAVE 47%');
    await expect(sh).toContainText('renews automatically');
    await expect(sh).toContainText('Terms of Use');
    await expect(sh).toContainText('Privacy Policy');
    await expect(sh).toContainText('Restore Purchases');
    await page.locator('#founder-close').click();
    await win(page, 'the_steel_wolf');
    await page.waitForTimeout(3500);
    clearInterval(t);
    await expect(sh).toBeHidden();
  });

  test('the rank sheet says it and leads to the membership', async ({ page }) => {
    await boot(page, { points: 1199, bank: { xp: 640, tr: {} } });
    await page.evaluate(() => { localStorage.setItem('hb_free_cap_seen', '1'); (document.querySelector('.metric-card--rank') as HTMLElement)?.click(); });
    await expect(page.locator('#rp-tonext')).toHaveText('Free ends at D I');
    await expect(page.locator('#rp-division-next')).toHaveText('640 XP saved');
    await page.evaluate(() => (document.querySelector('.rp-join') as HTMLElement).click());
    await expect(page.locator('#founder-sheet')).toBeVisible();
  });

  test('every language has the sheet', async ({ page }) => {
    for (const [lang, w] of [['ko', 'D I의 끝에 도달했습니다.'], ['pt', 'Você chegou ao fim de D I.'], ['es', 'Llegaste al final de D I.'], ['ja', 'D Iの終わりに到達しました。'], ['fr', 'Tu as atteint la fin de D I.'], ['de', 'Du hast das Ende von D I erreicht.']]) {
      const p = await page.context().newPage();
      await p.addInitScript(() => sessionStorage.clear());
      await boot(p, { points: 1199, bank: { xp: 640, tr: {} }, lang });
      await p.evaluate(() => (window as any).__openFounder());
      await expect(p.locator('#founder-body')).toContainText(w);
      const t = await p.locator('#founder-body').innerText();
      expect(t, lang).not.toMatch(/\((?:月|월)\)|lun|seg,|Mo, |XP saved|Stats grow|renews automatically|Monthly|Yearly|Yours the/);
      await p.close();
    }
  });
});
