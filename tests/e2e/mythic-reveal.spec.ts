/**
 * Awakened — the mythic reveal never leaves a hunter on a black screen (W1359).
 *
 * Owner 2026-11-29, build 705: a black screen with one gold speck on opening the app ("I just don't want to happen again").
 * Its "lights out" layer had sat over the whole cinematic since W296: 6.2 black seconds on every mythic, taps ignored.
 * The old checks looked at classes and at the last frame; these look at the screen itself.
 */
import { test, expect, Page } from '@playwright/test';

const MYTHICS = ['signet_of_the_second_awakened', 'nightfall_blade', 'sunbreaker_mantle', 'vigil_bow'];
// the iPhone app lets sound start without a touch; the browser is told to as well
test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

async function open(page: Page, id: string) {
  await page.addInitScript((cardId: string) => {
    (window as any).__t0 = 0;
    new MutationObserver(() => { const o = document.getElementById('reveal-overlay'); if (o && o.classList.contains('reveal-overlay--showing') && !(window as any).__t0) (window as any).__t0 = performance.now(); })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
      'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_dev_pdx_open'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_inventory', JSON.stringify({ cards: { [cardId]: { count: 1, discovered: true, first_acquired_date: '2026-11-29', upgrade_level: 0 } }, reveal_queue: [cardId] }));
  }, id);
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__t0 > 0, null, { timeout: 25_000, polling: 20 });
}
const at = (page: Page, ms: number) => page.waitForFunction((a) => performance.now() - (window as any).__t0 >= a, ms, { polling: 20, timeout: 30_000 });
const stage = (page: Page) => page.locator('#sigil-bloom-stage');
const overlay = (page: Page) => page.locator('#reveal-overlay');
const cardShown = (page: Page) => page.evaluate(() => { const g = document.querySelector('#sigil-bloom-stage .reveal-group'); return !!g && parseFloat(getComputedStyle(g).opacity) > 0.9; });

test.describe('W1359 — the mythic reveal', () => {
  for (const id of MYTHICS) {
    test(id + ': the screen is never black for more than 1.5 s', async ({ page }) => {
      test.setTimeout(90_000);
      await open(page, id);
      const shots: { t: number; b64: string }[] = [];
      for (;;) {
        const b64 = (await page.screenshot()).toString('base64');
        const t = await page.evaluate(() => Math.round(performance.now() - (window as any).__t0));
        shots.push({ t, b64 });
        if (t > 9000) break;
        await page.waitForTimeout(200);
      }
      expect(shots.length).toBeGreaterThan(6);
      const lit = await page.evaluate(async (list: string[]) => {
        const out: number[] = [];
        for (const b of list) {
          const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode();
          const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
          const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
          for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 90) n++;
          out.push(n);
        }
        return out;
      }, shots.map((s) => s.b64));
      let from = -1, worst = 0;   // the owner's speck was a couple of dozen lit pixels; the thinnest beat of the cinematic, its gold line, is hundreds
      shots.forEach((s, i) => { if (lit[i] < 120) { if (from < 0) from = s.t; worst = Math.max(worst, s.t - from); } else from = -1; });
      expect(worst, shots.map((s, i) => s.t + ':' + lit[i]).join(' ')).toBeLessThan(1500);
    });
  }

  test('nothing skips it: taps, Escape and buttons wait until the card has settled (W1635)', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page, MYTHICS[0]);
    for (const ms of [500, 2000, 4500, 6600, 8500, 10_500]) {
      await at(page, ms);
      await page.mouse.dblclick(200, 700); await page.keyboard.press('Escape');
      await page.evaluate(() => (document.getElementById('reveal-keep') as HTMLElement).click());
      await expect(overlay(page)).toHaveClass(/reveal-overlay--showing/);
      if (ms < 6000) await expect(stage(page)).not.toHaveClass(/is-revealed/);
    }
    await at(page, 13_500);
    expect(await cardShown(page)).toBe(true);
    await page.mouse.click(200, 90);   // beside the card: Share (W1703) sits at the bottom
    await expect(overlay(page)).toHaveClass(/hidden/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hb_inventory')!).reveal_queue)).toEqual([]);
  });

  test('left alone, it plays to the end and a tap closes it', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page, MYTHICS[0]);
    await at(page, 5500);
    await expect(stage(page)).not.toHaveClass(/is-revealed/);
    await at(page, 13_500);
    expect(await cardShown(page)).toBe(true);
    const share = page.locator('[data-mega-share]');
    await expect(share).toBeInViewport();
    await page.evaluate(() => { (navigator as any).share = async () => {}; (navigator as any).canShare = () => true; });
    await share.click();
    await page.waitForTimeout(800);
    await expect(overlay(page)).toHaveClass(/reveal-overlay--showing/);   // sharing keeps the card up
    await page.mouse.click(200, 90);
    await expect(overlay(page)).toHaveClass(/hidden/);
  });

  test('a reveal that is not running closes on a tap (a dark screen always has a way out)', async ({ page }) => {
    await open(page, MYTHICS[0]);
    await page.evaluate(() => (window as any).__megaReveal.teardown());   // what a thrown error leaves: the overlay up, nothing running
    await expect(overlay(page)).toHaveClass(/reveal-overlay--showing/);
    await page.mouse.click(200, 90);   // beside the card: Share (W1703) sits at the bottom
    await expect(overlay(page)).toHaveClass(/hidden/);
  });
});
