/**
 * W1656 — the boss page and the co-op hunt page in the forge look (owner 2026-12-28: "Yes looks good, build it"). One
 * framed painting, then what to do: goal, bar and clock in one panel. Rare drops are a list with their odds. The old stats
 * grid is gone. Everything fits, in every language, on the smallest iPhone.
 */
import { test, expect, Page } from '@playwright/test';

const H = 3_600_000;
type Hunt = Record<string, unknown> | null;

async function boot(page: Page, o: { w?: number; h?: number; lang?: string; bosses?: Record<string, unknown>; hunt?: Hunt } = {}) {
  await page.setViewportSize({ width: o.w || 430, height: o.h || 932 });
  await page.addInitScript((a: any) => {
    (window as any).__holidayOff = true; (window as any).__shadowDice = () => 1;
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_v4_letter', 'hb_bosses_engagement_migrated', 'hb_healthkit_prompted', 'hb_notif_perm_requested', 'hb_tour_welcome_back_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_name', 'Kael'); localStorage.setItem('hb_lang', a.lang); localStorage.setItem('hb_bosses', JSON.stringify(a.bosses));
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#toast,[class*=toast],#awakened-splash,#upd-banner,#daily-insight-overlay,#daily-insight-sheet{display:none!important}'; document.head.appendChild(s); });
    if (!a.hunt) return;
    let real: any;
    const patch = (au: any) => {
      if (!au || au.__p) return; au.__p = true;
      au.getBackendUserId = () => 'me'; au.isMember = () => true;
      au.coopBossList = async () => ({ ok: true, instances: [a.hunt], auto_off: [] }); au.coopBossGet = async () => ({ ok: true, instance: a.hunt });
      au.coopBossResolve = async () => ({ ok: true, resolved: false, instance: a.hunt }); au.submitVerifiedEvents = async () => ({ ok: true });
      au.coopPacts = async () => ({ ok: true, day: '', pacts: {} }); au.coopBossEmote = async () => ({ ok: true });
    };
    Object.defineProperty(window, 'Auth', { configurable: true, get() { return real; }, set(v) { real = v; try { patch(v); } catch (_) { /* noop */ } } });
  }, { lang: o.lang || 'en', bosses: o.bosses || {}, hunt: o.hunt || null });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).openBossFullScreen && !!(window as any).__coopOpenDashboard, null, { timeout: 15_000 });
}
const open = async (page: Page, id: string) => { await page.evaluate((b) => (window as any).openBossFullScreen(b), id); await expect(page.locator('#boss-fs-overlay')).toBeVisible({ timeout: 8000 }); };
const hunting = () => ({ the_steel_wolf: { engaged: true, engaged_at: new Date(Date.now() - 9 * H).toISOString(), hunt_started_at: Date.now() - 9 * H, hunt_expires_at: Date.now() + 15 * H, kill_count: 0, streak: 0, step_progress: 1240 } });
const beaten = () => ({ the_steel_wolf: { engaged: false, kill_count: 2, streak: 0, last_defeated_at: new Date(Date.now() - 26 * H).toISOString() } });
/** Words that leave the screen, are cut by their own box, or are too small to read. */
const wrong = (page: Page, sel: string) => page.evaluate((q) => {
  const s = document.querySelector(q) as HTMLElement, out: string[] = [];
  if (s.scrollWidth > s.clientWidth) out.push('slides sideways');
  const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement!; if (!(n.textContent || '').trim() || !p.getClientRects().length || getComputedStyle(p).visibility === 'hidden') continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (!b.width) continue;
    if (b.left < -0.5 || b.right > innerWidth + 0.5) out.push('off the screen: ' + n.textContent);
    if (parseFloat(getComputedStyle(p).fontSize) < 14) out.push('too small: ' + n.textContent);
    const box = p.closest('button'); if (box) { const c = box.getBoundingClientRect(); if (b.top < c.top - 0.5 || b.bottom > c.bottom + 0.5 || b.left < c.left || b.right > c.right) out.push('out of its button: ' + n.textContent); }
  }
  return out;
}, sel);

test('hunting: the goal, the count and the clock share one panel, and the hunt can be stopped', async ({ page }) => {
  await boot(page, { bosses: hunting() });
  await open(page, 'the_steel_wolf');
  const goal = page.locator('.bfs-section--goal');
  await expect(goal.locator('.bfs-progress-label')).toHaveText('1,240 / 2,000 steps');
  await expect(goal.locator('#bfs-engage-since')).toHaveText(/^Ends in 1[45]h/);
  expect(await goal.locator('.bfs-bar i').evaluate((e) => (e as HTMLElement).style.width)).toBe('62.0%');
  const [a, b] = await Promise.all([goal.locator('.bfs-progress-label').boundingBox(), goal.locator('#bfs-engage-since').boundingBox()]);
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(4);   // one line
  await expect(page.locator('#bfs-engage-btn')).toBeHidden();
  await expect(page.locator('#bfs-disengage-btn')).toBeVisible();
  // the frame and the crest are the forge's; the old stats grid is gone
  expect(await page.locator('.bfs-hero-fade').first().evaluate((e) => getComputedStyle(document.querySelector('#boss-fs-overlay .bfs-hero-fade')!).borderImageSource)).toContain('frame-gold');
  expect(await page.locator('#bfs-rank-pill').evaluate((e) => getComputedStyle(e).backgroundImage)).toContain('crest-e');
  await expect(page.locator('#boss-fs-overlay .bfs-stats')).toHaveCount(0);
  await page.locator('#bfs-back').click();
  await expect(page.locator('#boss-fs-overlay')).toBeHidden();
});

test('not hunted, then a rank away: the button with its price, no empty bar; a locked boss names its rank', async ({ page }) => {
  await boot(page);
  await open(page, 'the_carouser');
  await expect(page.locator('#bfs-engage-btn')).toHaveText('Hunt this boss · first hunt free');
  await expect(page.locator('#bfs-souls-balance')).toBeHidden();   // free: no souls beside it
  await expect(page.locator('#bfs-progress')).toBeHidden();
  await expect(page.locator('#bfs-drops-list .bfs-drop').first()).toHaveText(/^Its shadow, \+[\d.]+% Ascent1 in 5$/);
  expect(await page.locator('#bfs-drops-list .bfs-drop').count()).toBeGreaterThan(3);
  await open(page, 'the_iron_warden');
  await expect(page.locator('#bfs-engage-preview-label')).toHaveText('Reach D rank to hunt it');
  await expect(page.locator('#bfs-rank-label')).toHaveText('D-rank boss · Aggressor');
  await expect(page.locator('#bfs-engage-btn')).toBeHidden();
});

test('beaten: one grey painting, hunt again with its price, and share', async ({ page }) => {
  await boot(page, { bosses: beaten() });
  await open(page, 'the_steel_wolf');
  await expect(page.locator('#bfs-rank-label')).toHaveText('E-rank boss · Beaten yesterday');
  await expect(page.locator('#bfs-defeated-hunt-again')).toHaveText(/^Hunt again · \d+ souls$/);
  await expect(page.locator('#bfs-defeated-share')).toBeVisible();
  await expect(page.locator('#boss-fs-overlay img[src*="steel"]')).toHaveCount(1);
  expect(await page.locator('#bfs-hero-img').evaluate((e) => getComputedStyle(e).filter)).toContain('grayscale');
  await open(page, 'the_carouser');   // the next boss is not grey
  expect(await page.locator('#bfs-hero-img').evaluate((e) => getComputedStyle(e).filter)).toBe('none');
});

const party = (n: number) => {
  const p = [{ user_id: 'me', alias: 'kael', role: 'challenger', steps: 8210, flights: 12, joined: true }, { user_id: 'm1', alias: 'wwwwwwwwwwwwwwwwwwww', role: 'ally', steps: 7380, flights: 20, joined: true }, { user_id: 'm2', alias: 'galilea', role: 'ally', steps: 3220, flights: 9, joined: true }].slice(0, n);
  return { id: 'h1', boss_id: 'the_coursing_dread', boss_rank: 'C', metric: 'both', status: 'active', result: null, role: 'challenger', auto: false, goal_steps: 20000, goal_flights: 75, reward_souls: 400, party_size: n, party: p,
    combined_steps: 18600, combined_flights: 41, part_cap: 8000, challenger: p[0], partner: p[1], starts_at: new Date(Date.now() - 7 * H).toISOString(), ends_at: new Date(Date.now() + 17 * H).toISOString(), time_remaining_ms: 17 * H, resolved_at: null, created_at: '2026-12-02 15:00:00', updated_at: '2026-12-02 15:00:00' };
};
const openCoop = async (page: Page) => { await page.evaluate(() => (window as any).__coopOpenDashboard()); await page.locator('[data-coop-hunt="h1"]').dispatchEvent('click'); await expect(page.locator('.chd-battle')).toBeVisible({ timeout: 10_000 }); };

for (const [lang, w, h] of [['en', 430, 932], ['de', 375, 667], ['fr', 375, 667], ['es', 320, 568], ['ja', 375, 667]] as const) {
  test(`both pages fit: ${lang} at ${w}x${h}`, async ({ page }) => {
    test.slow();
    await boot(page, { w, h, lang, bosses: { ...hunting(), the_carouser: { engaged: false, kill_count: 1, streak: 0, last_defeated_at: new Date(Date.now() - 50 * H).toISOString() } }, hunt: party(3) });
    const bad: Record<string, string[]> = {};
    for (const id of ['the_steel_wolf', 'the_carouser', 'the_sweat_imp', 'the_iron_warden', 'the_patient_flame', 'the_sevenfold_colossus', 'the_footsore_herald']) {
      await open(page, id); await page.waitForTimeout(250);
      const x = await wrong(page, '#boss-fs-overlay'); if (x.length) bad[id] = x;
    }
    await page.locator('#bfs-back').click();
    await openCoop(page); await page.waitForTimeout(400);
    const x = await wrong(page, '#coop-fs-overlay'); if (x.length) bad.coop = x;
    expect(bad).toEqual({});
  });
}

test('the co-op hunt under way wears the forge; before the hunt, its page is as it was', async ({ page }) => {
  await boot(page, { hunt: party(2) });
  await openCoop(page);
  const look = () => page.evaluate(() => { const c = (q: string) => getComputedStyle(document.querySelector('#coop-fs-overlay ' + q)!); return { frame: c('.bfs-hero').borderImageSource, crest: c('.bfs-rank-pill').backgroundImage }; });
  expect((await look()).frame).toContain('frame-gold'); expect((await look()).crest).toContain('crest-c');
  await expect(page.locator('.chd-row')).toHaveCount(2);
  await expect(page.locator('.chd-emote')).toHaveCount(6);
  await expect(page.locator('.chd-strike')).toBeVisible();
  await expect(page.locator('#coop-fs-body [data-coop-action="cancel"]')).toHaveText('Leave hunt');
  await page.evaluate(() => document.getElementById('coop-fs-overlay')!.classList.remove('coop-overlay--battle'));
  expect((await look()).frame).toBe('none');
});
