/**
 * Awakened — key-screens render pass (W746, vibe-code audit item 7).
 *
 * "Screenshot tests on your five most important pages catch what your eyes
 * skip." The smoke suite covers Status / Habits / Leaderboard / Boss detail;
 * the two top-traffic surfaces it did NOT cover are exactly the ones with
 * recent churn:
 *   V. Armory sheet (W741 gear-power math + W742 tappable breakdown shipped
 *      this week) — opens from the Items tab, GEAR POWER pill renders a
 *      number, the W742 "How Gear Power works" popup opens on tap.
 *   W. Settings sheet — opens from the header ⚙️, renders, closes clean
 *      (a stranded overlay here would brick every subsequent tap).
 *
 * Boot/gate seeding + the overlay neutralizer are copied from smoke.spec.ts
 * (they are deliberately self-contained there; a shared helper module would
 * couple the suites' failure modes).
 */
import { test, expect, Page } from '@playwright/test';

// Same full-screen-overlay neutralizer as smoke.spec.ts (splash + Friday
// challenge + Monday update banner intercept clicks on CI runners).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) {
        const s = document.createElement('style');
        s.id = 'e2e-splash-kill';
        s.textContent = css;
        root.appendChild(s);
      }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
  });
});

async function freshApp(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('hb_onboarding_seen_v2', '1');
      localStorage.setItem('hb_welcomed', '1');
      localStorage.setItem('hb_hunter_name_claimed', '1');
      localStorage.setItem('hb_cloud_restore_dismissed', '1');
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      const d = new Date();
      const ymd = d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
      localStorage.setItem('hb_fri_banner_' + ymd, '1'); localStorage.setItem('hb_fri_banner_' + new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()), '1');   // the app keys it by the PT date (CI runs in UTC)
    } catch (_) {}
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page
    .locator('#awakened-splash')
    .waitFor({ state: 'detached', timeout: 6_000 })
    .catch(() => { /* tolerated */ });
  await page.evaluate(() => {
    const splash = document.getElementById('awakened-splash');
    if (splash) splash.remove();
    const ids = ['wn-overlay', 'wn-modal', 'modal-overlay', 'welcome-overlay', 'fri-challenge-modal', 'cin-onboarding'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
    });
  });
}

// ─────────────────────────────────────────────────────────────
// V. Armory sheet — W741 gear power + W742 breakdown popup
// ─────────────────────────────────────────────────────────────
test.describe('V · Armory sheet (W741/W742)', () => {
  test('opens from Items tab; GEAR POWER pill numeric; breakdown popup opens', async ({ page }) => {
    await freshApp(page);
    // The Armory entry lives on the Items tab (Relic Archive CTA).
    await page.locator('#tab-items').click();
    await expect(page.locator('#tab-items.active')).toBeVisible();
    const openBtn = page.locator('#armory-open-btn');
    await expect(openBtn).toBeVisible({ timeout: 10_000 });
    // DOM-level click (smoke-suite precedent, spec D): a first-run coachmark
    // pointer can hover the Items tab and intercept the hit-test even though
    // the button is visible/enabled — the app's own handler runs either way.
    await page.evaluate(() => document.getElementById('armory-open-btn')!.click());

    // Armory mounted: the W741 GEAR POWER pill renders a plain number
    // (0 for a fresh user with nothing equipped — numeric either way).
    const gp = page.locator('#armory-gear-power');
    await expect(gp).toBeVisible({ timeout: 10_000 });
    await expect(gp).toHaveText(/^\d+$/);

    // W742 — tapping the pill opens the "How Gear Power works" breakdown
    // (shared notice card). DOM-level click again: the sheet's slide-in
    // animation keeps the pill "not stable" for Playwright's hit-test.
    await page.evaluate(() => document.getElementById('armory-gp-pill')!.click());
    await expect(page.getByText(/how gear power works/i).first()).toBeVisible({ timeout: 5_000 });
  });
});

// ─────────────────────────────────────────────────────────────
// W. Settings sheet — open + close without stranding the overlay
// ─────────────────────────────────────────────────────────────
test.describe('W · Settings sheet', () => {
  test('opens from the header gear, renders, closes clean', async ({ page }) => {
    await freshApp(page);
    await page.locator('#settings-btn').click();
    const sheet = page.locator('#settings-sheet');
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Settings').first()).toBeVisible();

    // Close must fully dismiss the sheet AND its overlay — a stranded
    // overlay silently swallows every subsequent tap (same failure class
    // as the smoke suite's Edit-Habit-modal regression).
    await page.locator('#settings-close').click();
    await expect(sheet).toBeHidden({ timeout: 5_000 });
    const overlayBlocks = await page.evaluate(() => {
      const ov = document.getElementById('settings-overlay');
      return !!ov && !ov.classList.contains('hidden');
    });
    expect(overlayBlocks).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// X. W927 — the comparison window + EQUIP at the relic reveal
// ─────────────────────────────────────────────────────────────
test.describe('X · Reveal compare + equip (W927)', () => {
  // NOTE: init scripts are serialized — the worn id must travel as the argument, not a closure.
  const seed = (worn: string | null) => {
    try {
      localStorage.setItem('hb_inventory', JSON.stringify({
        cards: {
          ember_anvil_circlet: { discovered: true, count: 1, first_acquired_date: '2026-09-01', upgrade_level: 0 },
          the_famished_circlet: { discovered: true, count: 1, first_acquired_date: '2026-09-01', upgrade_level: 0 },
          milestone_cowl: { discovered: true, count: 1, first_acquired_date: '2026-09-08', upgrade_level: 0 },
        },
        reveal_queue: ['milestone_cowl'],
      }));
      localStorage.setItem('hb_hunter_build', JSON.stringify({ slots: [worn, null, null, null, null, null, null, null], updated_at: new Date().toISOString() }));
    } catch (_) {}
  };
  async function openReveal(page: Page, worn: string | null) {
    await page.emulateMedia({ reducedMotion: 'reduce' });   // the sigil bloom reveals the card at once
    await freshApp(page);
    await page.addInitScript(seed, worn);   // registered AFTER freshApp's script so it wins on the reload
    await page.reload();
    await expect(page.locator('#tab-habits')).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => { const s = document.getElementById('awakened-splash'); if (s) s.remove(); (window as any).__loadInventory(); (window as any).__processRevealQueue(); });
    await expect(page.locator('#reveal-overlay.reveal-overlay--showing')).toBeVisible({ timeout: 10_000 });
  }

  test('a stronger drop reads EQUIP · +7 with the stat deltas, and EQUIP wears it', async ({ page }) => {
    // W1112 — a B common helm (9) under the D rare cowl (16): STR down, VIT FOCUS WILL up.
    await openReveal(page, 'ember_anvil_circlet');
    await expect(page.locator('#reveal-equip')).toHaveText('Equip · +7');
    await expect(page.locator('#reveal-keep')).toHaveText('Later');   // W1706
    await expect(page.locator('#reveal-compare .rcmp-stat--up')).toHaveCount(2);   // 4.0 — Defense (VIT) and Speed (FOCUS + WILL)
    await expect(page.locator('#reveal-compare .rcmp-stat--down')).toHaveCount(1);
    await page.evaluate(() => document.getElementById('reveal-equip')!.click());
    await expect(page.locator('#reveal-overlay')).toBeHidden({ timeout: 5_000 });
    const slot0 = await page.evaluate(() => JSON.parse(localStorage.getItem('hb_hunter_build') || '{}').slots[0]);
    expect(slot0).toBe('milestone_cowl');
  });

  test('a weaker drop defaults to KEEP the worn relic, with EQUIP ANYWAY beside it', async ({ page }) => {
    await openReveal(page, 'the_famished_circlet');
    await expect(page.locator('#reveal-equip')).toHaveText(/^Keep /);
    await expect(page.locator('#reveal-keep')).toHaveText('Equip anyway');
    await page.evaluate(() => document.getElementById('reveal-equip')!.click());
    await expect(page.locator('#reveal-overlay')).toBeHidden({ timeout: 5_000 });
    const slot0 = await page.evaluate(() => JSON.parse(localStorage.getItem('hb_hunter_build') || '{}').slots[0]);
    expect(slot0).toBe('the_famished_circlet');
  });
});

// ─────────────────────────────────────────────────────────────
// Y. W928 — equip in one tap: a filled slot opens the SWAP picker
// ─────────────────────────────────────────────────────────────
test.describe('Y · Armory swap picker (W928)', () => {
  test('filled slot → SWAP HELM picker with the worn relic pinned; one tap swaps; SWAP/UNEQUIP on the worn tile', async ({ page }) => {
    await freshApp(page);
    await page.addInitScript(() => {
      try {
        localStorage.setItem('hb_inventory', JSON.stringify({
          cards: {
            pups_hood: { discovered: true, count: 1, first_acquired_date: '2026-09-01', upgrade_level: 0 },
            milestone_cowl: { discovered: true, count: 1, first_acquired_date: '2026-09-08', upgrade_level: 0 },
          },
          reveal_queue: [],
        }));
        localStorage.setItem('hb_hunter_build', JSON.stringify({ slots: ['pups_hood', null, null, null, null, null, null, null], updated_at: new Date().toISOString() }));
      } catch (_) {}
    });
    await page.reload();
    await expect(page.locator('#tab-habits')).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => { const s = document.getElementById('awakened-splash'); if (s) s.remove(); document.getElementById('tab-items')!.click(); });
    await expect(page.locator('#tab-items.active')).toBeVisible();
    await page.evaluate(() => document.getElementById('armory-open-btn')!.click());
    await expect(page.locator('#armory-gear-power')).toHaveText('3', { timeout: 10_000 });   // W1112 — an E common
    await expect(page.locator('.gear-card--locked')).toHaveCount(0);
    // the filled HELM slot opens the picker in SWAP mode
    await page.evaluate(() => (document.querySelector('.gear-card[data-slot-index="0"]') as HTMLElement).click());
    await expect(page.locator('#build-picker-title')).toHaveText('Swap Helm');
    const first = page.locator('#build-picker-grid .build-picker-tile').first();
    await expect(first).toHaveAttribute('data-card-id', 'pups_hood');
    await expect(first.locator('.build-picker-tile-badge')).toHaveText('Equipped');
    await expect(page.locator('.build-picker-tile[data-card-id="milestone_cowl"] .pdx-delta--up')).toHaveText('▲ +13 vs Equipped');
    // one tap swaps
    await page.evaluate(() => (document.querySelector('.build-picker-tile[data-card-id="milestone_cowl"]') as HTMLElement).click());
    await expect(page.locator('#build-picker-sheet')).toBeHidden();
    await expect(page.locator('#armory-gear-power')).toHaveText('16');
    await expect(page.locator('#archive-armory-cta-sub')).toContainText('Gear Power 16');
    // the worn tile → detail sheet with SWAP + UNEQUIP; SWAP returns to the picker
    await page.evaluate(() => (document.querySelector('.gear-card[data-slot-index="0"]') as HTMLElement).click());
    await page.evaluate(() => (document.querySelector('.build-picker-tile[data-card-id="milestone_cowl"]') as HTMLElement).click());
    await expect(page.locator('#build-detail-sheet')).toBeVisible();
    await expect(page.locator('#build-picker-sheet')).toBeHidden();
    await page.evaluate(() => document.getElementById('build-detail-swap')!.click());
    await expect(page.locator('#build-picker-sheet')).toBeVisible();
    await expect(page.locator('#build-detail-sheet')).toBeHidden();
    await page.evaluate(() => (document.querySelector('.build-picker-tile[data-card-id="milestone_cowl"]') as HTMLElement).click());
    await page.evaluate(() => document.getElementById('build-detail-unequip')!.click());
    await expect(page.locator('#armory-gear-power')).toHaveText('0');
  });
});
