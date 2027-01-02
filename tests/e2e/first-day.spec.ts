/**
 * Awakened -- a new hunter's first day (W1558).
 *
 * Owner, 2026-12-19: "Yes let's do 1 and 2" (2 = make the first day clearer for new hunters). 28 of the 69 newest hunters
 * never beat a first boss, and most of those walked far past the Steel Wolf's 2,000 steps: nothing told them.
 *   - the phone may announce the first hunt while it is running (it never mentioned a running hunt);
 *   - the Wolf counts the whole of its first day even when the app is next opened tomorrow;
 *   - the notification ask says how far the Wolf is;
 *   - the end of setup, and the screen a hunter left it on, are reported at once.
 */
import { test, expect, Page } from '@playwright/test';

type Sample = { day: number; h: number; n: number };   // n steps at h o'clock, `day` days ago

async function quiet(page: Page) {
  await page.addInitScript(() => {
    (window as any).__holidayOff = true;
    const css = '#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
  });
}
/** Apple Health as samples in time, so a range read returns only what was walked inside it. */
async function walked(page: Page, samples: Sample[]) {
  await page.evaluate((list) => {
    const H = (window as any).Health;
    const at = (d: number, h: number) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, 0, 0, 0); return t.getTime(); };
    const sum = (a: number, b: number) => list.reduce((t, x) => { const k = at(x.day, x.h); return t + (k >= a && k <= b ? x.n : 0); }, 0);
    H.isAvailable = () => true; H.permissionStatus = () => 'granted'; H.requestPermissions = async () => 'granted';
    H.getStepsBetween = async (s: string, e: string) => sum(new Date(s).getTime(), new Date(e).getTime());
    H.getStepsToday = async () => sum(at(0, 0), Date.now());
  }, samples);
}

/** A hunter who struck the Wolf in setup yesterday at 6 PM and opens the app again today. */
async function nextDay(page: Page, wolf: Record<string, unknown> = {}, claimed = false) {
  await quiet(page);
  await page.addInitScript(([wolf, claimed]) => {
    if (sessionStorage.getItem('__fd')) return; sessionStorage.setItem('__fd', '1');
    const y = new Date(); y.setDate(y.getDate() - 1); y.setHours(18, 0, 0, 0);
    const ymd = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1', 'hb_v4_letter', 'hb_notif_perm_requested', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_healthkit_prompted', 'hb_first_hunt_free_used'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_v4', '{"at":1,"fresh":1}'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', ymd);
    localStorage.setItem('hb_bosses', JSON.stringify({ the_steel_wolf: Object.assign({ engaged: true, kill_count: 0, streak: 0, engaged_at: y.toISOString(), hunt_started_at: y.getTime(), hunt_expires_at: y.getTime() + 24 * 3600e3 }, wolf) }));
    if (claimed) localStorage.setItem('hb_kill_reward_the_steel_wolf_' + ymd, '1');
  }, [wolf, claimed] as [Record<string, unknown>, boolean]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__v4 && !!(window as any).Health && !!(window as any).resolveBossHuntsAcrossWindow);
}
const wolfOf = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_bosses') || '{}').the_steel_wolf);
const resolve = (page: Page) => page.evaluate(() => (window as any).resolveBossHuntsAcrossWindow());

/** The first run, from the name to the last question, walked the way a thumb does. */
async function setup(page: Page, today: number, week: number) {
  await quiet(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__fd')) return; sessionStorage.setItem('__fd', '1');
    localStorage.setItem('hb_cloud_restore_dismissed', '1'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.removeItem('hb_habits');
  });
  await page.goto('/');
  await expect(page.locator('#cin-onboarding .ob4-s-name')).toHaveClass(/is-on/, { timeout: 15_000 });
  await page.evaluate(([today, week]) => {
    const w = window as any;
    w.Health.isAvailable = () => true; w.Health.permissionStatus = () => 'granted'; w.Health.requestPermissions = async () => 'granted';
    w.Health.getStepsBetween = async (s: string, e: string) => ((new Date(e).getTime() - new Date(s).getTime()) / 864e5 > 1.5 ? week : today);
    w.Health.getStepsToday = async () => today;
    w.Auth.fetchLeaderboardTop = async () => ({ ok: true, metric: 'step_total', me: null, top: [] });
    w.__pings = [];
    w.Auth.reportAppOpen = (o: any) => { w.__pings.push({ force: !!(o && o.force), queue: JSON.parse(localStorage.getItem('hb_funnel_queue') || '[]').map((x: any) => x.e + (x.d ? ':' + x.d : '')) }); };
  }, [today, week]);
  await page.locator('#cin-nameField').fill('Richie');
  await page.locator('#cin-nameConfirm').click();
  await onScreen(page, 'witness');
  await page.locator('#cn-healthBtn').click();
  await onScreen(page, 'reveal');
  await expect(page.locator('#cn-strikeOne')).not.toHaveClass(/is-off/, { timeout: 9_000 });
}
const onScreen = (page: Page, name: string) => expect.poll(() => page.evaluate(() => { const o = (window as any).__ob; return o && o.cur && o.cur.name; }), { timeout: 12_000 }).toBe(name);
async function strike(page: Page) {
  await page.locator('#cn-strikeOne').click();
  await onScreen(page, 'wolf');
  await page.locator('#cn-wolf').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#cn-wolfNext')).toBeEnabled({ timeout: 9_000 });
}
async function toAsk(page: Page) {
  await page.evaluate(() => (window as any).__ob.go('ascent'));
  await page.locator('#cn-ascentNext').dispatchEvent('click');
  await onScreen(page, 'source');
  await page.locator('.ob4-s-source [data-v="search"] .ob4-src-lab').dispatchEvent('click'); await page.locator('#cn-srcCont').dispatchEvent('click');
  await expect(page.locator('.ob4-s-goal')).toHaveClass(/is-on/, { timeout: 8_000 }); await page.locator('#cn-goalSet').dispatchEvent('click');   // W1708 — the daily goal is last
  await expect(page.locator('#notif-explain-enable')).toBeVisible({ timeout: 12_000 });
}
const ask = (page: Page) => page.locator('.notif-explain-body.v4-only');
const landed = (page: Page) => expect.poll(() => page.evaluate(() => localStorage.getItem('hb_onboarding_first_xp_awarded_v1')), { timeout: 12_000 }).toBe('1');

test.describe('the Wolf counts the whole of its first day', () => {
  test('640 steps before setup and 1,400 after: opened the next day, it is beaten', async ({ page }) => {
    await nextDay(page);
    await walked(page, [{ day: 1, h: 9, n: 640 }, { day: 1, h: 20, n: 1400 }]);
    await resolve(page);
    expect(await wolfOf(page)).toMatchObject({ engaged: false, kill_count: 1, last_hunt_outcome: 'defeated' });
  });
  test('a day that came up short is not a win, and two short days are never added together', async ({ page }) => {
    await nextDay(page);
    await walked(page, [{ day: 1, h: 9, n: 640 }, { day: 1, h: 20, n: 900 }, { day: 0, h: 0, n: 900 }]);
    await resolve(page);
    expect((await wolfOf(page)).kill_count).toBe(0);
  });
  test('a day whose win was already paid is not counted twice', async ({ page }) => {
    await nextDay(page, { kill_count: 1 }, true);
    await walked(page, [{ day: 1, h: 9, n: 2600 }, { day: 1, h: 20, n: 300 }, { day: 0, h: 0, n: 100 }]);
    await resolve(page);
    expect((await wolfOf(page)).kill_count).toBe(1);
    expect((await wolfOf(page)).last_hunt_outcome).not.toBe('defeated');
  });
});

test.describe('setup ends with the Wolf still standing', () => {
  test('the ask says how far it is, the phone has it at once, and the end of setup is reported', async ({ page }) => {
    test.slow();
    await setup(page, 640, 18400);
    // nine Wolves in the week: five heads and the count, all of it on the screen
    const right = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('.ob4-wolves > *')).map((e) => e.getBoundingClientRect().right)));
    expect(right).toBeLessThanOrEqual(await page.evaluate(() => innerWidth - 8));
    await expect(page.locator('.ob4-wolves')).toContainText('9');
    await strike(page);
    await toAsk(page);
    await expect(ask(page)).toHaveText('1,360 more steps and the Steel Wolf is yours. We will tell you then, when a friend hunts with you, and when your streak ends tonight.');
    await page.locator('#notif-explain-enable').click();
    await landed(page);
    const w = await page.evaluate(() => (window as any).__readyHunt.watch());
    expect([w.on, w.hold]).toEqual([true, '']);
    expect(w.seen).not.toContain('the_steel_wolf');
    expect(w.hunts.find((h: any) => h.id === 'the_steel_wolf')).toMatchObject({ metric: 'steps', bar: 2000, beaten: '', until: 0 });   // running, and the phone may say it
    const last = await page.evaluate(() => (window as any).__pings.filter((p: any) => p.force && p.queue.some((e: string) => e.indexOf('onboarding_complete') === 0)));
    expect(last.length).toBeGreaterThan(0);
    // the sentence goes back for the next screen that asks
    expect(await ask(page).textContent()).toBe('When a hunt is ready, when a friend hunts with you, and when your streak ends tonight.');
  });
  test('a hunter who beat it in setup reads the plain ask, and the phone is held for the day', async ({ page }) => {
    test.slow();
    await setup(page, 5200, 31000);
    await strike(page);
    await toAsk(page);
    await expect(ask(page)).toHaveText('When a hunt is ready, when a friend hunts with you, and when your streak ends tonight.');
    await page.locator('#notif-explain-enable').click();
    await landed(page);
    const w = await page.evaluate(() => (window as any).__readyHunt.watch());
    expect(w.hold).toBe(w.seenDay);
  });
  test('leaving in the middle of setup reports the screen, once', async ({ page }) => {
    await setup(page, 640, 18400);
    const left = () => page.evaluate(() => JSON.parse(localStorage.getItem('hb_funnel_queue') || '[]').filter((x: any) => x.e === 'ob_left').map((x: any) => x.d));
    const hide = (v: string) => page.evaluate((v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await hide('hidden'); await hide('visible'); await hide('hidden');
    expect(await left()).toEqual(['reveal']);
    expect(await page.evaluate(() => (window as any).__pings.some((p: any) => p.force && p.queue.includes('ob_left:reveal')))).toBe(true);
  });
});

test('a tap on "The Steel Wolf is yours" ends in the win, not an empty screen', async ({ page }) => {
  await nextDay(page);
  await page.evaluate(() => {   // struck an hour ago, or at midnight if the day is younger than that
    const b = JSON.parse(localStorage.getItem('hb_bosses')!), m = new Date(); m.setHours(0, 0, 1, 0);
    b.the_steel_wolf.hunt_started_at = Math.max(m.getTime(), Date.now() - 3600e3); b.the_steel_wolf.hunt_expires_at = b.the_steel_wolf.hunt_started_at + 24 * 3600e3;
    localStorage.setItem('hb_bosses', JSON.stringify(b));
  });
  await walked(page, [{ day: 0, h: 0, n: 2104 }]);
  expect(await page.evaluate(() => (window as any).__readyHunt.open('the_steel_wolf'))).toBe(true);
  await expect.poll(async () => (await wolfOf(page)).kill_count, { timeout: 10_000 }).toBe(1);
  await expect(page.locator('#boss-result-overlay')).toBeVisible({ timeout: 10_000 });
});

test('a relic won today says today on the boss page, whatever the hour', async ({ page }) => {
  await nextDay(page);
  await walked(page, [{ day: 1, h: 9, n: 640 }, { day: 1, h: 20, n: 1400 }]);
  await page.evaluate(() => { (window as any).Bosses && 0; const r = Math.random; Math.random = () => 0; (window as any).__r = r; });   // the drop roll lands
  await resolve(page);
  await page.evaluate(() => { Math.random = (window as any).__r; const o = document.getElementById('boss-result-overlay'); if (o) o.remove(); (window as any).openBossFullScreen('the_steel_wolf'); });
  await expect(page.locator('.bfs-hunt-history-row-when').first()).toHaveText(/^today$/i, { timeout: 8_000 });
});

test('the Co-op guide sends a new hunter to the right tab for daily hunts', async ({ page }) => {
  await nextDay(page);
  await page.evaluate(() => localStorage.removeItem('hb_tour_quests_v1'));
  await page.locator('#tab-quests').click();
  await expect(page.locator('body')).toContainText('Your daily hunts are on the Hunts tab.', { timeout: 8_000 });
});

// W1581 — owner 2026-12-22: "I also want the new users to see that they've matched up with their first co-op boss"
for (const [w, h] of [[393, 852], [375, 667], [320, 568]] as const) {
  test(`W1581 — the co-op screen of setup names the partner the server gave them (${w}x${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await setup(page, 1200, 9000);
    await page.evaluate(() => {
      const w = window as any, now = Date.now();
      w.Auth.coopBossList = async () => ({ ok: true, instances: [{ id: 'g1', boss_id: 'the_twin_maw', boss_rank: 'E', status: 'active', auto: 1, matched: 1, goal_steps: 2000,
        part_cap: 1200, viewer_role: 'partner', challenger: { user_id: 'l', alias: 'Lynne', steps: 900 }, partner: { user_id: 'me', alias: 'Richie', steps: 0 },
        starts_at: new Date(now - 36e5).toISOString(), ends_at: new Date(now + 216e5).toISOString() }] });
      w.Auth.fetchPublicProfile = async () => ({ ok: true, alias: 'Lynne', rankTier: 'A', avatarId: 'avatar-skin-raven.png' });
      w.__ob.go('hunt');
    });
    const box = page.locator('#cn-match');
    await expect(box).toBeVisible();
    await expect(box).toContainText('Lynne');
    await expect(box).toContainText('A-rank');
    await expect(box.locator('img')).toHaveCount(2);
    await expect(page.locator('#cn-mawLine')).toHaveText('2,000 steps together today. The relic drops for both.');
    await page.waitForTimeout(1100);
    await page.screenshot({ path: `test-results/w1581-${w}.png` });
    // everything still fits: the relics end above the button, and the button is on the screen
    const fit = await page.evaluate(() => {
      const b = (q: string) => document.querySelector(q)!.getBoundingClientRect();
      return { relics: b('#cn-drops').bottom, btn: b('#cn-huntAlone').top, end: b('#cn-huntAlone').bottom, h: innerHeight };
    });
    expect(fit.relics).toBeLessThanOrEqual(fit.btn);
    expect(fit.end).toBeLessThanOrEqual(fit.h);
    await page.locator('#cn-huntAlone').click();
    await onScreen(page, 'ascent');
  });
}
