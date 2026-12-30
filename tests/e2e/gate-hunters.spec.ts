/**
 * W1692 (owner 2026-12-29: "Co-op gates should be not only with friends but with whoever is online and CAPABLE at full total
 * power ... strangers can play with other strangers", and "add that everyone's activity ONLY to me")
 * the gate's picker, the invite card, the switch in Settings, and the owner's Everyone tab.
 */
import { test, expect, Page } from '@playwright/test';

const FRIENDS = [
  { id: 'f1', user_id: 'u1', alias: 'julius', status: 'accepted', rankTier: 'B' },
  { id: 'f2', user_id: 'u2', alias: 'galilea', status: 'accepted', rankTier: 'S' },
];
const ME = { ok: true, bestFloor: 0, openFloor: 1, clears: [], floors: [{ floor: 1, recPower: 1450, pairMin: 15000 }], online: ['u2'], recent: ['u1', 'u2'], ready: ['u1', 'u2'],
  hunters: [{ alias: 'rivalwithaverylongname', tier: 'A', power: 8572 }, { alias: 'mira', tier: 'B', power: 4720 }], friendPower: { u1: 1995, u2: 11038 }, myPower: 10694, invitesOn: true };

async function boot(page: Page, o: { w?: number; h?: number; me?: any; lang?: string; owner?: boolean } = {}) {
  await page.setViewportSize({ width: o.w || 430, height: o.h || 932 });
  await page.addInitScript(([me, friends, lang, owner]) => {
    const css = '#awakened-splash,#aw-notice,#daily-insight-sheet,#daily-insight-overlay,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__gh')) return; sessionStorage.setItem('__gh', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_first_completion_bonus_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
      'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_v4_letter', 'hb_ascent_opening_seen_v1', 'hb_board_consent_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_hunter_name', 'maximiliana');
    localStorage.setItem('hb_friends_cache_v1', JSON.stringify({ ts: Date.now(), friends }));
    localStorage.setItem('hb_ct_me_v1', JSON.stringify(Object.assign({ at: Date.now() }, me as any)));
    if (lang) localStorage.setItem('hb_lang', lang as string);
    if (owner) localStorage.setItem('hb_crown_roster_v1', JSON.stringify({ at: Date.now(), list: [{ alias: 'maximiliana', role: 'owner' }] }));
  }, [o.me || ME, FRIENDS, o.lang || '', !!o.owner] as any);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__coopTower && !!(window as any).renderGuildActivity);
}
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const picker = (page: Page) => page.evaluate(() => (window as any).__coopTower.picker(1));

test('the picker: friends in the app, then hunters strong enough with you, then other friends; the pair\'s power under each name', async ({ page }) => {
  await boot(page); await picker(page);
  await expect(page.locator('#arena-body .ct-grp')).toHaveText(['Friends in the app now', 'Hunters in the app now', 'Other friends']);
  const rows = page.locator('#arena-body .ct-fr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Together 21,732 PWR');
  await expect(rows.nth(1)).toContainText('Together 19,266 PWR');
  await expect(rows.nth(1)).toHaveAttribute('data-ct', 'hunter');
  await expect(rows.nth(1)).toHaveAttribute('data-uid', '');   // named by alias only
  await expect(rows.nth(3)).toContainText('Together 12,689 PWR');   // a friend is never held to the strength
  await page.screenshot({ path: '.t/pics/gh-pick-430.png' });
});
test('no one strong enough: it says so; an older server shows friends only', async ({ page }) => {
  await boot(page, { me: { ...ME, hunters: [] } }); await picker(page);
  await expect(page.locator('#arena-body .ct-none')).toHaveText('No one strong enough right now.');
  await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('hb_ct_me_v1')!); delete m.hunters; delete m.friendPower; localStorage.setItem('hb_ct_me_v1', JSON.stringify(m)); });
  await page.reload(); await page.waitForFunction(() => !!(window as any).__coopTower); await picker(page);
  await expect(page.locator('#arena-body .ct-grp')).toHaveText(['Friends in the app now', 'Other friends']);
  await expect(page.locator('#arena-body .ct-fr small')).toHaveCount(0);
});
for (const [w, h, lang] of [[375, 667, 'en'], [320, 640, 'de'], [320, 640, 'ja'], [430, 932, 'es'], [375, 812, 'fr'], [375, 812, 'pt'], [320, 640, 'tl'], [320, 640, 'it'], [375, 812, 'ko']] as const)
  test(`the picker fits ${w} in ${lang}`, async ({ page }) => {
    await boot(page, { w, h, lang }); await picker(page);
    await expect(page.locator('#arena-body .ct-fr')).toHaveCount(4);
    await page.waitForTimeout(500);
    expect(await wide(page)).toBeLessThanOrEqual(0);
    for (const b of await page.locator('#arena-body .ct-fr').all()) { const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(w); expect(r.height).toBeGreaterThanOrEqual(44); }
    for (const s of await page.locator('#arena-body .ct-fr small').all()) expect(await s.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right - e.parentElement!.getBoundingClientRect().right; })).toBeLessThanOrEqual(1);
    if (lang !== 'en') expect(await page.locator('#arena-body').innerText()).not.toMatch(/in the app|Together|Invite |friends/i);
    await page.screenshot({ path: `.t/pics/gh-pick-${w}-${lang}.png` });
  });
test('the invite card: a hunter you do not know says how strong; a friend does not', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => (window as any).__coopTower.invite({ code: 'ABCDEF', floor: 1, fromAlias: 'mira', stranger: true, fromTier: 'B', fromPower: 4720 }));
  const c = page.locator('#ct-inv');
  await expect(c.locator('.ct-inv-who')).toContainText('B-Rank');
  await expect(c.locator('.ct-inv-who')).toContainText('Together 15,414 PWR');
  await page.waitForTimeout(600);
  await page.screenshot({ path: '.t/pics/gh-card.png' });
  await page.evaluate(() => document.getElementById('ct-inv')!.remove());
  await page.evaluate(() => (window as any).__coopTower.invite({ code: 'ABCDEG', floor: 1, fromAlias: 'galilea' }));
  await expect(c.locator('.ct-inv-who')).toHaveCount(0);
});
test('the switch in Settings: sends the choice, goes back when the server does not answer', async ({ page }) => {
  await boot(page);
  let ok = true; const sent: any[] = [];
  await page.route('**/v1/coop-tower/prefs', (r) => { sent.push(r.request().postDataJSON()); return ok ? r.fulfill({ json: { ok: true, invitesOn: r.request().postDataJSON().invites } }) : r.abort(); });
  await page.evaluate(() => { (window as any).__coopTower.prefPaint(); });
  const t = page.locator('#settings-gate-toggle'), tap = () => t.dispatchEvent('click');
  await expect(page.locator('#settings-gate-row')).not.toHaveClass(/hidden/);
  await expect(t).toHaveAttribute('aria-checked', 'true');
  ok = false; await tap(); await expect(t).toBeEnabled(); await expect(t).toHaveAttribute('aria-checked', 'true');
});

const day = 86_400_000;
const EV = (i: number, alias: string, at: number, x: any = {}) => ({ id: 'e' + i, alias, rankLabel: 'B-Rank', eventType: 'boss_kill', eventKey: 'steel_wolf', eventLabel: 'defeated The Steel Wolf', eventValue: 1, rarity: 'E', createdAt: new Date(at).toISOString(), ...x });
async function feed(page: Page, o: any = {}) {
  await boot(page, { owner: true, ...o });
  await page.evaluate((day) => {
    (window as any).__asked = [];
    (window as any).Auth.getCurrentUser = () => ({ alias: 'maximiliana', user_id: 'me' });
    (window as any).Auth.fetchEveryonesActivity = async (from: number, to: number) => {
      (window as any).__asked.push([from, to]);
      if ((window as any).__fail) return { ok: false, code: 'NETWORK' };
      const n = (window as any).__asked.length, mk = (i: number, alias: string, at: number) => ({ id: 'e' + n + '-' + i, alias, rankLabel: 'B-Rank', eventType: 'boss_kill', eventKey: 'steel_wolf', eventLabel: 'defeated The Steel Wolf', eventValue: 1, rarity: 'E', createdAt: new Date(at).toISOString() });
      return { ok: true, more: n < 2, joined: { stranger1: new Date(2026, 6, 21, 12).getTime() }, events: [mk(1, 'stranger1', to - 61_000), mk(2, 'stranger2', to - 61_500), mk(3, 'stranger3', from + 1000)] };
    };
    document.getElementById('tab-social')!.click(); (document.querySelector('[data-cm-pane="friends"]') as HTMLElement).click(); (window as any).renderGuildActivity();
  }, day);
}
test('Everyone: the owner has three tabs; every hunter by day, no likes; Show older brings two more days', async ({ page }) => {
  await feed(page);
  const seg = page.locator('.guildhall-activity-filter .seg-btn');
  await expect(seg).toHaveText(['Hunter', 'Friends', 'Everyone']);
  await page.locator('#guildhall-filter-everyone').click();
  const body = page.locator('#guildhall-activity-body');
  await expect(body.locator('.fa-day')).toHaveCount(2);
  await expect(body.locator('.fa-dh-h')).toHaveText(['Today', 'Yesterday']);
  await expect(body.locator('[data-fa-like]')).toHaveCount(0);
  await page.locator('#guildhall-activity-section').scrollIntoViewIfNeeded();
  await body.locator('[data-fa-day]').first().click();
  await expect(body.locator('.fa-joined').first()).toHaveText('Jul 21, 2026');   // W1693
  await page.screenshot({ path: '.t/pics/gh-everyone.png' });
  await page.locator('[data-fa-older]').click();
  await expect(body.locator('.fa-day')).toHaveCount(4);
  await expect(page.locator('[data-fa-older]')).toHaveCount(0);
  const asked = await page.evaluate(() => (window as any).__asked);
  expect(asked[1][1]).toBe(asked[0][0]);   // no gap and no overlap between the windows
  expect(await page.evaluate(() => Object.values(localStorage).some((v) => String(v).includes('stranger1')))).toBe(false);   // never on disk
  await page.locator('#guildhall-filter-guild').click();
  await expect(body).not.toContainText('stranger1');
});
test('Everyone: a failed load says so and tries again', async ({ page }) => {
  await feed(page);
  await page.evaluate(() => { (window as any).__fail = true; });
  await page.locator('#guildhall-filter-everyone').click();
  await expect(page.locator('#guildhall-activity-body .nb')).toContainText('No connection');
  await page.evaluate(() => { (window as any).__fail = false; });
  await page.locator('#guildhall-activity-body [data-nb-retry]').click();
  await expect(page.locator('#guildhall-activity-body .fa-day').first()).toBeVisible();
});
test('any other hunter: no Everyone tab, and the mode cannot be forced', async ({ page }) => {
  await feed(page, { owner: false });
  await expect(page.locator('#guildhall-filter-everyone')).toBeHidden();
  await expect(page.locator('#guildhall-filter-guild')).toHaveText('All');
  await page.evaluate(() => (document.getElementById('guildhall-filter-everyone') as HTMLElement).click());
  expect(await page.evaluate(() => (window as any).getGuildActivityFilter())).toBe('guild');
  expect(await page.evaluate(() => (window as any).__asked.length)).toBe(0);
});
for (const [w, lang] of [[320, 'de'], [320, 'fr'], [375, 'ja'], [375, 'en']] as const)
  test(`the three tabs fit ${w} in ${lang}`, async ({ page }) => {
    await feed(page, { w, h: 667, lang });
    await page.locator('#guildhall-filter-everyone').click();
    expect(await wide(page)).toBeLessThanOrEqual(0);
    for (const b of await page.locator('.guildhall-activity-filter .seg-btn').all()) expect(await b.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
    await page.locator('#guildhall-activity-section').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.t/pics/gh-tabs-${w}-${lang}.png` });
  });
