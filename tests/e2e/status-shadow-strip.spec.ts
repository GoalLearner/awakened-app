/**
 * Awakened — the Shadow Army strip on the Status card (W1119).
 *
 * Owner, 2026-10-31: "get rid of these words on the status tab and replace it with the shadow army."
 * The class flavor line is gone for every awakened class, and the strip moved here from Co-op. A
 * Civilian keeps the line, because it says how to awaken a class. No shadows, no strip.
 */
import { test, expect, Page } from '@playwright/test';

const PALADIN = "Unbreakable. You do what others won't on the days they can't.";

async function openStatus(page: Page, opts: { cls?: string; shadows?: string[] }) {
  await page.addInitScript((o) => {
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed',
        'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
      ].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      if (o.cls) localStorage.setItem('hb_class', o.cls);
      if (o.shadows) {
        const extracted: Record<string, unknown> = {};
        o.shadows.forEach((id) => { extracted[id] = { at: Date.now(), name: 'Shadow of ' + id }; });
        localStorage.setItem('hb_shadows_v1', JSON.stringify({ extracted, active: o.shadows, windows: {}, pending: {} }));
      }
    } catch (_) {}
  }, opts);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.reload();   // a first launch settles the class back to Civilian; the second keeps the seed
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => document.getElementById('tab-profile')!.click());
  await expect(page.locator('#status-content .sc-identity-strip')).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => localStorage.getItem('hb_class') || 'CIVILIAN')).toContain(opts.cls || 'CIVILIAN');   // W1668: kept, never shown
}

test.describe('The Shadow Army strip sits on the Status card (W1119)', () => {
  test('an awakened hunter sees the strip and not the flavor line; a tap opens the roster', async ({ page }) => {
    await openStatus(page, { cls: 'WILL', shadows: ['the_carouser', 'the_steel_wolf'] });
    const card = page.locator('#status-content .sc-card--profile');
    await expect(card.locator('#shadow-strip')).toContainText(/Shadow Army (2|\d+ \/ 2) \+/);   // W1330 — marching (of raised) and the power
    await expect(card.locator('#shadow-strip')).not.toHaveClass(/hidden/);
    await expect(card).not.toContainText(PALADIN);
    await expect(card.locator('.sc-awakening-msg')).toHaveCount(0);
    await expect(page.locator('#quests-panel #shadow-strip')).toHaveCount(0);
    await page.evaluate(() => (document.getElementById('shadow-strip') as HTMLElement).click());
    await expect(page.locator('#shadow-roster .shr-row')).toHaveCount(2);
  });

  // W1338 — owner 2026-11-26: "arrange these in order instead of randomly placed". Strongest rank first, A to Z inside a
  // rank, and a row never moves when it is rested or marched.
  test('the roster runs S to E, A to Z inside a rank, and a tap never moves a row', async ({ page }) => {
    await openStatus(page, { cls: 'WILL', shadows: ['the_carouser', 'the_worldspine', 'the_glass_strider', 'the_steel_wolf', 'the_patient_flame', 'the_marathon_wraith', 'the_ascendant_colossus'] });
    await page.evaluate(() => (document.getElementById('shadow-strip') as HTMLElement).click());
    const order = ['the_worldspine', 'the_patient_flame', 'the_ascendant_colossus', 'the_marathon_wraith', 'the_glass_strider', 'the_carouser', 'the_steel_wolf'];
    const ids = () => page.locator('#shadow-roster .shr-toggle').evaluateAll((els) => els.map((e) => e.getAttribute('data-shadow-toggle')));
    await expect.poll(ids).toEqual(order);
    await expect(page.locator('#shadow-roster .shr-sub').first()).toContainText('S-Rank');
    await expect(page.locator('#shadow-roster .shr-sub').last()).toContainText('E-Rank');
    await page.locator('#shadow-roster .shr-toggle[data-shadow-toggle="the_glass_strider"]').click();
    await expect.poll(ids).toEqual(order);
  });

  test('the strip waits for the first shadow', async ({ page }) => {
    await openStatus(page, { cls: 'WILL' });
    await expect(page.locator('#shadow-strip')).toHaveClass(/hidden/);
    await expect(page.locator('#status-content .sc-card--profile')).not.toContainText(PALADIN);
  });

  // W1667 — owner 2026-12-28: "remove these titles from the game ... move Final Boss title to that place instead"
  test('no class name on Status: the rank stands alone, or with the title the hunter wears', async ({ page }) => {
    await openStatus(page, { cls: 'CIVILIAN' });
    await expect(page.locator('.sc-identity-strip')).toBeVisible();
    await expect(page.locator('#status-content .sc-card--profile')).not.toContainText(/Civilian|awaken your class/);
    await expect(page.locator('.sc-identity-class, .sc-identity-sep, #class-detail-sheet, #class-popup')).toHaveCount(0);
  });
});

// W1586 — owner 2026-12-23: "Why aren't these shadow pictures showing?" The roster drew every row from a full painting.
test('the whole army shows its pictures, each from a small copy (W1586)', async ({ page }) => {
  await openStatus(page, { cls: 'WILL', shadows: ['the_carouser'] });
  const all: string[] = await page.evaluate(() => {
    const w = window as any, ids = w.__shadowSoloIds().concat(w.__shadowGateIds());
    const st = JSON.parse(localStorage.getItem('hb_shadows_v1')!);
    ids.forEach((id: string) => { st.extracted[id] = { at: Date.now(), name: 'Shadow of ' + id }; });
    localStorage.setItem('hb_shadows_v1', JSON.stringify(st));
    return ids;
  });
  await page.evaluate(() => (document.getElementById('shadow-strip') as HTMLElement).click());
  const arts = page.locator('#shadow-roster .shr-art');
  await expect(arts).toHaveCount(all.length);
  await expect.poll(() => arts.evaluateAll((els) => els.filter((e) => {
    const i = e as HTMLImageElement;
    return !(i.complete && i.naturalWidth > 0 && i.naturalWidth <= 132 && i.src.includes('/sh-') && i.offsetWidth === 50);
  }).map((e) => (e as HTMLImageElement).src))).toEqual([]);
  // W1650 — the forge sheet: the X stays put, the list scrolls, and a toggle far down keeps its place
  const list = page.locator('#shadow-roster .shr-list');
  const T = page.locator('#shadow-roster [data-shadow-toggle="the_carouser"]');   // the one that marches: an E-Rank, near the end
  await page.waitForFunction(() => { const e = document.getElementById('awakened-splash'); return !e || getComputedStyle(e).display === 'none' || getComputedStyle(e).pointerEvents === 'none' || getComputedStyle(e).visibility === 'hidden'; });   // the opening splash is gone: it was taking the taps
  await page.locator('#shadow-roster .sw-window').evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished.catch(() => 0))));   // the sheet has slid up
  await T.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const y0 = await list.evaluate((e) => e.scrollTop); expect(y0).toBeGreaterThan(600);
  for (const [w, on] of [['Resting', 'false'], ['Marching', 'true']]) {
    const r = (await T.boundingBox())!; await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);   // a plain tap: click() scrolls the list itself when it retries
    await expect(T).toHaveText(w); await expect(T).toHaveAttribute('aria-pressed', on);
    expect(await list.evaluate((e) => e.scrollTop)).toBe(y0);
  }
  expect(await list.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  await page.locator('#shadow-roster .sw-close').click();
  await expect(page.locator('#shadow-roster')).toHaveCount(0);
  if (process.env.SH_SHOT) { await page.locator('#shadow-roster .sw-close').scrollIntoViewIfNeeded(); await page.waitForTimeout(600); await page.screenshot({ path: process.env.SH_SHOT }); }
});
