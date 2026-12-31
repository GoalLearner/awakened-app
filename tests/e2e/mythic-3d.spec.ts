/**
 * Awakened — the mythics' 3D relics (W1471).
 *
 * Owner 2026-12-06: "I would want it to replace the question mark and actually users can see it and preview it
 * but obviously can't equip or own it until they get the drop." Then: "Now do all mythics".
 * Pinned here:
 *   - every mythic not owned shows its 3D relic turning where the "?" was, with its name; no equip, the chip stays;
 *   - tapping it opens the preview: the big turn and the name, the sources as before; closing lets the loop go;
 *   - an owned mythic keeps its painted art; other rarities keep the "?";
 *   - reduced motion gets the still.
 */
import * as fs from 'fs';
import * as path from 'path';
import { test, expect, Page } from '@playwright/test';

const MYTHICS = ['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow', 'signet_of_the_second_awakened', 'gatewarden_helm', 'boots_of_the_sixty_day_march'];

async function boot(page: Page, cleared: number) {
  await page.addInitScript((c: number) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#fa-coachmark-overlay{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__m3d')) return; sessionStorage.setItem('__m3d', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_dev_pdx_open'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_arena_v2_migrated', '1');
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: Math.min(100, c + 1), highestCleared: c, wins: c, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, cleared);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Drops && !!document.querySelector('[data-tab="profile"]'));
}
const items = async (page: Page) => {
  await page.evaluate(() => document.getElementById('tab-items')!.click());
  await expect(page.locator('#pokedex-sections .pokedex-section--mythic')).toBeVisible({ timeout: 10_000 });
};
const tile = (page: Page, id: string) => page.locator('#pokedex-sections .pokedex-section--mythic .pokedex-card[data-card-id="' + id + '"]');

test.describe('W1471 — the mythics in 3D', () => {
  test('every mythic not owned turns in 3D where the "?" was, named, still drop-only; other rarities keep the "?"', async ({ page }) => {
    await boot(page, 0);
    await items(page);
    for (const id of MYTHICS) {
      const t = tile(page, id);
      await expect(t).toHaveClass(/pokedex-card--3d/);
      await expect(t.locator('.archive-mystery-mark')).toHaveCount(0);
      const img = t.locator('.pdx-3d img');
      await expect(img).toHaveAttribute('src', 'assets/relics3d/' + id + '-sm.webp');
      await expect.poll(() => img.evaluate((n) => (n as HTMLImageElement).naturalWidth), { timeout: 10_000 }).toBe(300);
      const name = await page.evaluate((i) => (window as any).CARDS?.[i]?.name || (window as any).Drops?.CARDS?.[i]?.name || null, id);
      if (name) await expect(t.locator('.archive-mystery-name')).toHaveText(name);
      else await expect(t.locator('.archive-mystery-name')).not.toBeEmpty();
    }
    const sec = page.locator('#pokedex-sections .pokedex-section--mythic');
    await expect(sec.locator('.pokedex-section-count')).toHaveText('0 / 6');
    await expect(sec.locator('.market-trade:not([disabled])')).toHaveCount(0);   // nothing to buy, sell or equip
    await expect(sec.locator('.pokedex-card--equipped')).toHaveCount(0);
    await expect(page.locator('#pokedex-sections .pokedex-section--ultra_rare .archive-mystery-mark').first()).toHaveText('?');
    await expect(page.locator('#pokedex-sections .pokedex-section:not(.pokedex-section--mythic) .pdx-3d')).toHaveCount(0);
  });

  test('tapping one opens the preview: the big turn and its name; closing lets it go', async ({ page }) => {
    await boot(page, 0);
    await items(page);
    await tile(page, 'nightfall_blade').evaluate((n) => (n as HTMLElement).click());
    const modal = page.locator('#mystery-card-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveClass(/mystery-card-modal--3d/);
    const big = page.locator('#mystery-card-3d img');
    await expect(big).toHaveAttribute('src', 'assets/relics3d/nightfall_blade.webp');
    await expect.poll(() => big.evaluate((n) => (n as HTMLImageElement).naturalWidth), { timeout: 10_000 }).toBe(600);
    await expect(page.locator('#mystery-card-title')).not.toHaveText('Unknown relic');
    await expect(modal.locator('.mystery-card-mark')).toBeHidden();
    await expect(page.locator('#mystery-card-source .mcs-src').first()).toBeVisible();
    await page.locator('#mystery-card-cancel').click();
    await expect(modal).toBeHidden();
    await expect(page.locator('#mystery-card-3d img')).toHaveCount(0);
    // a relic with no 3D still opens the old sheet
    await page.locator('#pokedex-sections .pokedex-section--ultra_rare .archive-mystery-card').first().evaluate((n) => (n as HTMLElement).click());
    await expect(modal).toBeVisible();
    await expect(modal).not.toHaveClass(/mystery-card-modal--3d/);
    await expect(page.locator('#mystery-card-title')).toHaveText('Unknown relic');
    await expect(modal.locator('.mystery-card-mark')).toBeVisible();
    await expect(page.locator('#mystery-card-3d')).toBeHidden();
  });

  test('an owned mythic turns in 3D as well, as owned (stats, no DROP ONLY); the rest still turn locked', async ({ page }) => {
    await boot(page, 100);   // floor 100 gives the Signet
    await expect.poll(() => page.evaluate(() => (window as any).Drops.state.cards.signet_of_the_second_awakened.count), { timeout: 15_000 }).toBe(1);
    await items(page);
    const ring = tile(page, 'signet_of_the_second_awakened');
    await expect(ring).not.toHaveClass(/pokedex-card--undiscovered/);
    await expect(ring.locator('.pdx-3d img')).toHaveAttribute('src', /assets\/relics3d\/signet_of_the_second_awakened-sm\.webp$/);
    await expect(ring.locator('.pokedex-card-art-img')).toHaveCount(0);
    await expect(ring.locator('.pdx-pwr')).toHaveCount(1);   // still the owned card: PWR, level, the build
    await expect(tile(page, 'nightfall_blade').locator('.pdx-3d img')).toHaveCount(1);
  });

  // W1476 — owner on build 753: "when clicking in the item just has the picture"
  test("an owned mythic's sheet turns it in 3D, large, in place of the painting", async ({ page }) => {
    await boot(page, 100);
    await expect.poll(() => page.evaluate(() => (window as any).Drops.state.cards.signet_of_the_second_awakened.count), { timeout: 15_000 }).toBe(1);
    await items(page);
    await tile(page, 'signet_of_the_second_awakened').evaluate((n) => (n as HTMLElement).click());
    const art = page.locator('#carddetail-overlay .carddetail-art');
    await expect(art).toBeVisible();
    await expect(art).toHaveClass(/carddetail-art--3d/);
    await expect(art.locator('.cd3d-pic img')).toHaveAttribute('src', 'assets/relics3d/signet_of_the_second_awakened.webp');
    await expect(art.locator('.cd3d-pic img')).toBeVisible();
    await expect(page.locator('#carddetail-card-art-img')).toBeHidden();
    await expect(art.locator('.cd3d-pic')).toHaveCount(1);
  });

  test('reduced motion gets the still', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, 0);
    await items(page);
    const img = tile(page, 'vigil_bow').locator('.pdx-3d img');
    await expect.poll(() => img.evaluate((n) => (n as HTMLImageElement).currentSrc), { timeout: 10_000 }).toMatch(/vigil_bow-still\.webp$/);
  });
});

// W1475 — builds 751-752 shipped without assets/relics3d: the app builds those URLs itself, so only the build's copy list
// carries them. Every asset folder the app names must be one the build copies.
test('the build copies every asset folder the app names (relics3d included)', () => {
  const root = path.join(__dirname, '..', '..');
  const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
  const libs = fs.readdirSync(path.join(root, 'lib')).filter((f) => f.endsWith('.js')).map((f) => 'lib/' + f);
  const used = new Set<string>();
  for (const f of ['app.js', 'styles.css', 'index.html', ...libs]) for (const m of read(f).matchAll(/assets\/([a-z0-9_-]+)\//g)) used.add(m[1]);
  const copied = new Set([...read('scripts/prep-local-build.sh').matchAll(/www\/assets\/([a-z0-9_-]+)/g)].map((m) => m[1]));
  expect([...used].filter((d) => !copied.has(d))).toEqual([]);
  expect(copied.has('relics3d')).toBe(true);
});
