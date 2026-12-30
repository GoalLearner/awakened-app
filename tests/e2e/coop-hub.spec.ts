/**
 * W1612 -- the Co-op tab, the header and the Hunger (owner 2026-12-26).
 *
 * "Ideally, I don't want to have to scroll up or down to see what I need to see on the co-op tab": the six gates, Holiday, Raid
 * and The Pacts all stand on one screen, on every iPhone size. "Yes remove the hunger and build it". "I dont want this feature
 * anymore the up arrow and the quotes, we will just keep it standard across all screens": one header, the same on every tab.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, w: number, h: number, st: number, sb: number, ls: Record<string, string> = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(([ls, st, sb]) => {
    const css = ':root{--safe-top:' + st + 'px!important;--safe-bottom:' + sb + 'px!important}#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__p')) return; sessionStorage.setItem('__p', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_tour_quests_v1',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    Object.entries(ls as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, [ls, st, sb] as [Record<string, string>, number, number]);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).renderQuestsPanel === 'function');
  await page.waitForTimeout(700);
}
const coop = async (page: Page) => { await page.evaluate(() => document.getElementById('tab-quests')!.click()); await page.waitForTimeout(400); };

const PHONES: [string, number, number, number, number][] = [['SE', 375, 667, 20, 0], ['13 mini', 375, 812, 50, 34], ['16', 393, 852, 59, 34], ['16 Pro Max', 440, 956, 62, 34]];
for (const [name, w, h, st, sb] of PHONES) for (const lang of ['en', 'de', 'ja', 'ko', 'pt', 'tl', 'it']) test(`iPhone ${name}, ${lang}: every gate, Holiday, Raid and The Pacts stand on one screen`, async ({ page }) => {
  await boot(page, w, h, st, sb, { hb_lang: lang });
  await page.evaluate(() => {   // the world boss's bar shows for most hunters, and it takes room
    const p = document.getElementById('wg-pulse')!; if (p.classList.contains('hidden')) { p.innerHTML = '<span class="wg-pulse-live"><i></i></span><span class="wg-pulse-name">Team Battles</span>'; p.classList.remove('hidden'); }
  });
  await coop(page);
  await page.evaluate(() => { document.getElementById('wg-pulse')!.classList.remove('hidden'); document.querySelector('#pacts-entry .pe-standing')!.innerHTML = '<span class="live-dot"></span><b>9 hunts live</b><span class="sep">·</span>next ends 10h 50m'; });
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const q = document.getElementById('quests-panel')!, b = q.getBoundingClientRect();
    const seen = [...q.querySelectorAll('.gate-cell, #pacts-entry')].map((e) => { const r = e.getBoundingClientRect(); return r.height > 40 && r.top >= b.top && r.bottom <= b.bottom + 0.5 && r.left >= 0 && r.right <= innerWidth; });
    return { scroll: q.scrollHeight - q.clientHeight, sideways: q.scrollWidth - q.clientWidth, n: seen.length, all: seen.every(Boolean) };
  });
  expect(m).toEqual({ scroll: 0, sideways: 0, n: 9, all: true });
});

test('a gate still opens its dungeon, which scrolls, and Back returns to the gates', async ({ page }) => {
  await boot(page, 393, 852, 59, 34); await coop(page);
  await page.locator('.gate-cell[data-gate-rank="E"]').click();
  await expect(page.locator('#quests-dungeon-view')).toBeVisible();
  await expect(page.locator('#quests-gate-view')).toBeHidden();
  expect(await page.evaluate(() => { const q = document.getElementById('quests-panel')!; q.scrollTop = 300; return q.scrollTop; })).toBeGreaterThan(0);
  await page.evaluate(() => document.getElementById('quests-dungeon-back')!.click());
  await expect(page.locator('#quests-gate-view')).toBeVisible();
});

test('the Hunger is gone: no banner on the hub, no chip in any gate', async ({ page }) => {
  await boot(page, 393, 852, 59, 34, { hb_points: '60000' }); await coop(page);
  await expect(page.locator('#hunger-hub')).toHaveCount(0);
  for (const r of ['E', 'D', 'C', 'B', 'A', 'S']) {
    const t = await page.evaluate((r) => { (window as any).__test_setDungeonRank(r); (window as any).__test_renderBossesPanel(r); return document.getElementById('bosses-list')!.textContent; }, r);
    expect(t!.length).toBeGreaterThan(20);
    expect(t).not.toMatch(/HUNGERS/);
  }
});

test('one header: no arrow, no quote, the same height on every tab', async ({ page }) => {
  await boot(page, 393, 852, 59, 34);
  await expect(page.locator('#header-collapse-btn')).toHaveCount(0);
  await expect(page.locator('#daily-quote')).toHaveCount(0);
  const hs: number[] = [];
  for (const id of ['tab-profile', 'tab-habits', 'tab-quests', 'tab-items', 'tab-social']) {
    await page.evaluate((id) => document.getElementById(id)!.click(), id); await page.waitForTimeout(250);
    await page.evaluate(() => document.getElementById('wg-pulse')!.classList.add('hidden'));
    hs.push(await page.evaluate(() => (document.querySelector('#app > header') as HTMLElement).offsetHeight));
  }
  expect(new Set(hs).size).toBe(1);
});

test('a co-op hunt begun against the week\u2019s Hunger boss before this build still pays its double; one begun after does not', async ({ page }) => {
  const at = (s: string) => String(Date.parse(s));
  await boot(page, 393, 852, 59, 34, { hb_hunger_end: at('2026-12-26T22:00:00Z') });
  const owed = (id: string, starts: string) => page.evaluate(([id, s]) => (window as any).__hungerOwed({ boss_id: id, starts_at: s }), [id, starts]);
  expect(await owed('the_unresting_march', '2026-12-24 18:00:00')).toBe(true);    // the boss of the week of 12/20, as the old build picked it
  expect(await owed('the_twin_maw', '2026-12-24 18:00:00')).toBe(false);
  expect(await owed('the_unresting_march', '2026-12-26 23:00:00')).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('hb_hunger_end'))).toBe(at('2026-12-26T22:00:00Z'));   // set once, never moved
});

// W1624 — owner 2026-12-26, a recording of build 819: "Why do gate borders blink like that?" The touched gate grew and the
// iPhone redrew the gates round it with their frames missing. A framed tile only dims now; it never moves or fades.
test('a touched gate, header tile or pact stays put: it only dims, at once', async ({ page }) => {
  await boot(page, 430, 932, 59, 34);
  await coop(page);
  for (const sel of ['.gate-cell[data-gate-rank="C"]', '.gate-cell[data-gate-special="holiday"]', '#pacts-entry', '#steps-card', '#xp-strip']) {
    const b = (await page.locator(sel).boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    const css = () => page.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return [s.transform, s.transitionDuration, s.opacity]; });
    expect(await css(), sel + ' under a finger').toEqual(['none', '0s', '1']);
    await page.mouse.down();
    expect(await css(), sel + ' pressed').toEqual(['none', '0s', '0.82']);
    await page.mouse.move(2, 2); await page.mouse.up();
  }
});
