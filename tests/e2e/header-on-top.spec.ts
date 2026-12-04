/**
 * Awakened -- the collapsed header shows "+N on top" (W1441).
 *
 * Owner 2026-12-03: "Also show +N on top in the collapsed header ... let me see a preview". The header opens collapsed on
 * every launch, and the collapsed header hid the label, so nobody saw it. Now it shows; the words "XP today" step aside for
 * it (as they already do under 360), and a day too full for one line puts the streak on a second line, never over the XP.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, w: number, raw: number, top: number, streak: number) {
  await page.setViewportSize({ width: w, height: 852 });
  await page.addInitScript(([raw, top, streak]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__p')) return; sessionStorage.setItem('__p', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    const d = new Date(), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.setItem('hb_win_ledger', JSON.stringify({ [ymd]: { raw, co: {}, top } }));
    localStorage.setItem('hb_day_streak_seed', JSON.stringify({ last: ymd, count: streak }));
    localStorage.setItem('hb_origin_beginning', JSON.stringify({ text: 'x', dateISO: '2026-01-01', dateDisplay: 'Jan 1' }));   // the briefing's sun shows, as on a real phone
  }, [raw, top, streak] as [number, number, number]);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).__xpStrip === 'function');
  await page.evaluate(() => (window as any).__xpStrip());
  await expect(page.locator('header').first()).toHaveClass(/header--compact/);
}
// the XP side and the streak side never overlap: side by side with room between, or the streak on a line of its own
const layout = (page: Page) => page.evaluate(() => {
  const st = document.getElementById('xp-strip')!, l = st.querySelector('.today-strip-left')!.getBoundingClientRect(), r = st.querySelector('.today-strip-right')!.getBoundingClientRect();
  return { oneLine: Math.abs(l.top - r.top) < l.height, clear: l.right <= r.left || r.top >= l.bottom - 1 };
});

for (const w of [430, 393, 375]) test(`a day with XP on top, ${w} wide: "+9 on top" beside the 28 / 100, the streak and the sun on the same line`, async ({ page }) => {
  await boot(page, w, 28, 9, 68);
  const st = page.locator('#xp-strip');
  await expect(st.locator('[data-hx-top]')).toBeVisible();
  await expect(st.locator('[data-hx-top]')).toHaveText('+9 on top');
  await expect(st.locator('.xp-strip-lab')).toBeHidden();
  await expect(st.locator('.xp-strip-stk')).toHaveText('68 day streak');
  await expect(st.locator('[data-xp-brief]')).toBeVisible();
  expect(await layout(page)).toEqual({ oneLine: true, clear: true });
});

test('nothing on top: "XP today" stays', async ({ page }) => {
  await boot(page, 393, 64, 0, 68);
  await expect(page.locator('#xp-strip .xp-strip-lab')).toBeVisible();
  await expect(page.locator('#xp-strip [data-hx-top]')).toBeHidden();
  expect(await layout(page)).toEqual({ oneLine: true, clear: true });
});

test('a day too full for one line on a small phone: the streak takes a second line, never over the XP', async ({ page }) => {
  await boot(page, 360, 100, 180, 123);
  await expect(page.locator('#xp-strip [data-hx-top]')).toHaveText('+180 on top');
  expect(await layout(page)).toEqual({ oneLine: false, clear: true });
});
