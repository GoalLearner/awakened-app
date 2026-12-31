import { test, expect, Page } from '@playwright/test';

/* W1633 — Settings › "Preview a Mega-Rare drop": the real reveal of each of the six mythics, nothing granted or saved. */
async function boot(page: Page, role: string | null) {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.addInitScript((r) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,#fa-coachmark-overlay,#coop-invite-banner{display:none!important}';
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); });
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen',
      'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (r) localStorage.setItem('hb_board_cache_v1', JSON.stringify({ me: { role: r } }));
  }, role);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__previewMegaRare);
  await page.waitForFunction(() => !(window as any).__stage.busy());
}
const saved = (page: Page) => page.evaluate(() => Object.keys(localStorage)
  .filter((k) => /invent|relic|card|guild|achiev|activity|nonce|feed|souls/i.test(k)).sort().map((k) => k + '=' + localStorage.getItem(k)));

test('the row plays all six reveals in turn and saves nothing', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page, 'owner');
  await page.evaluate(() => (document.getElementById('settings-btn') as HTMLElement).click());
  const row = page.locator('#settings-preview-mega');
  await expect(row).not.toHaveClass(/hidden/);
  const before = await saved(page);
  await row.evaluate((el: HTMLElement) => { const b = document.getElementById('settings-help-toggle'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); el.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: test.info().outputPath('row.png') });
  await row.click();
  const ov = page.locator('#reveal-overlay');
  const names = await page.evaluate(() => ['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow', 'signet_of_the_second_awakened', 'gatewarden_helm', 'boots_of_the_sixty_day_march'].map((id) => (window as any).Drops.CARDS[id].name));
  for (let i = 0; i < 6; i++) {
    await expect(page.locator('#reveal-card-name')).toHaveText(names[i], { timeout: 8000 });
    await expect(ov).toHaveClass(/reveal-overlay--mythic/);
    await page.waitForTimeout(13_500);   // each plays through: nothing skips it (W1635)
    await page.screenshot({ path: test.info().outputPath('drop' + i + '.png') });
    await ov.click({ position: { x: 200, y: 820 } });
  }
  await page.waitForTimeout(1200);
  await expect(ov).toHaveClass(/hidden/);
  expect(await saved(page)).toEqual(before);
});

test('other hunters never see the row', async ({ page }) => {
  await boot(page, null);
  await page.evaluate(() => (document.getElementById('settings-btn') as HTMLElement).click());
  await expect(page.locator('#settings-preview-mega')).toHaveClass(/hidden/);
});

/* W1634/W1635 — the Mega-Rare score: the song's hit is at 6.42 s, on the strike; it always plays; closing ends it. */
const score = (page: Page) => page.evaluate(() => (window as any).__megaReveal.score());
const atStrike = (page: Page) => page.evaluate(() => new Promise<number>((res) => {
  const st = document.getElementById('sigil-bloom-stage')!;
  new MutationObserver((_, o) => { if (st.classList.contains('is-strike-2')) { o.disconnect(); const s = (window as any).__megaReveal.score(); res(s ? s.at : -1); } }).observe(st, { attributes: true });
}));
const play = (page: Page) => page.evaluate(() => (window as any).__previewMegaRare());

test('the song keeps time with the reveal, with the app sound off too, and ends with the screen', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => { localStorage.setItem('hb_sound', 'off'); localStorage.setItem('hb_music', 'off'); });
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await play(page);
  expect(Math.abs(await atStrike(page) - 6.42)).toBeLessThan(0.2);
  await page.waitForTimeout(6500);
  expect((await score(page)).len).toBeGreaterThan(40);   // it plays on while the card is read
  await page.locator('#reveal-overlay').click({ position: { x: 200, y: 820 } });
  await expect.poll(async () => { const s = await score(page); return !s || s.at < 5; }).toBe(true);   // gone, or the next weapon's own has begun
});

test('a phone that wants a touch before sound is asked for one, and the reveal waits for it', async ({ page }) => {
  await boot(page, 'owner');
  await page.evaluate(async () => {   // a strict phone: the context stays silent until a touch
    const w = window as any, native = AudioContext.prototype.resume; let touched = false;
    document.addEventListener('pointerdown', () => { touched = true; }, true);
    w.__bloomCtx = w.__bloomCtx || new AudioContext(); await w.__bloomCtx.suspend();
    AudioContext.prototype.resume = function () { return touched ? native.call(this) : new Promise(() => {}); };
  });
  await play(page);
  const ask = page.locator('#sigil-bloom-stage .mega-ask');
  await expect(ask).toBeVisible();
  await expect(page.locator('#sigil-bloom-stage')).not.toHaveClass(/is-mega-phase/);
  await page.screenshot({ path: test.info().outputPath('ask.png') });
  await page.locator('#reveal-overlay').click({ position: { x: 200, y: 820 } });
  await expect(ask).toHaveCount(0);
  expect(Math.abs(await atStrike(page) - 6.42)).toBeLessThan(0.2);
});

test('no song file: the reveal still plays, and still ends', async ({ page }) => {
  await page.route('**/mythic_score.m4a', (r) => r.abort());
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await play(page);
  expect(await atStrike(page)).toBe(-1);
});

/* W1636 — the forging: each mythic is made in its own shape between 4.2 s and 8.3 s, over the plain one. */
const MYTHICS = ['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow', 'signet_of_the_second_awakened', 'gatewarden_helm', 'boots_of_the_sixty_day_march'];
const reveal = (page: Page, id: string) => page.evaluate((i) => (window as any).__openCardReveal(i), id);
test('every mythic is forged in its own shape, then its card is there and the forging is gone', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  const all = await page.evaluate(() => { const c = (window as any).Drops.CARDS; return Object.keys(c).filter((k) => c[k].rarity === 'mythic').sort(); });
  expect(all).toEqual([...MYTHICS].sort());   // a new mythic needs its pictures: tools/build_mega_forge.py
  for (const id of MYTHICS) {
    await reveal(page, id);
    await expect.poll(() => page.evaluate(() => { const l = (window as any).MegaForge._live; return l && l.frames > 0 ? l.id : null; }), { timeout: 12_000 }).toBe(id);
    await atStrike(page);
    await page.screenshot({ path: test.info().outputPath('strike-' + id + '.png') });
    await expect(page.locator('.mega-forge')).toHaveCount(0, { timeout: 6000 });
    await expect(page.locator('#megaBladeArt')).toBeVisible();
    await page.waitForTimeout(5200);
    await page.locator('#reveal-overlay').click({ position: { x: 200, y: 820 } });
    await expect(page.locator('#reveal-overlay')).toHaveClass(/hidden/, { timeout: 6000 });
  }
});

/* W1667 — a phone slow to open the song: past 2.5 s the reveal begins without it, and the song comes in where it should be. */
test('the song is late: it joins the reveal in time for the strike', async ({ page }) => {
  await page.route('**/mythic_score.m4a', async (r) => { await new Promise((f) => setTimeout(f, 4500)); await r.continue(); });
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await reveal(page, 'nightfall_blade');
  expect(Math.abs(await atStrike(page) - 6.42)).toBeLessThan(0.35);
});

test('no forging pictures: the reveal plays as it did before', async ({ page }) => {
  await page.route('**/relics3d/*-hot.webp', (r) => r.abort());
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await reveal(page, 'nightfall_blade');
  expect(Math.abs(await atStrike(page) - 6.42)).toBeLessThan(0.2);
  await expect(page.locator('.mega-forge')).toHaveCount(0);
  await expect(page.locator('#sigil-bloom-stage')).toHaveClass(/is-aftermath/, { timeout: 8000 });
});

test('less motion asked for: no forging', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await reveal(page, 'nightfall_blade');
  await expect(page.locator('#sigil-bloom-stage')).toHaveClass(/is-revealed/, { timeout: 20_000 });
  await expect(page.locator('.mega-forge')).toHaveCount(0);
});

/* W1637 — owner 2026-12-27: the words went by too quickly to read. */
test('both lines of words can be read: over three seconds each, above the forging', async ({ page }) => {
  await boot(page, 'owner');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await reveal(page, 'boots_of_the_sixty_day_march');
  const seen = await page.evaluate(() => new Promise<any>((res) => {
    const out: any = { kicker: 0, whisper: 0, over: false }; let last = performance.now();
    (function f(now: number) {
      const st = document.getElementById('sigil-bloom-stage')!, w = st.querySelector('.mega-wordmark') as HTMLElement | null;
      if (w) for (const k of ['kicker', 'whisper']) if (+getComputedStyle(w).opacity > 0.8 && +getComputedStyle(w.querySelector('.mega-wordmark-' + k)!).opacity > 0.8) out[k] += now - last;
      const c = st.querySelector('.mega-forge'); if (w && c && +getComputedStyle(w).zIndex > +getComputedStyle(c).zIndex) out.over = true;
      last = now;
      if (st.classList.contains('is-revealed')) { out.left = +getComputedStyle(w!).opacity; res(out); } else requestAnimationFrame(f);
    })(last);
  }));
  expect(seen.kicker).toBeGreaterThan(4000); expect(seen.whisper).toBeGreaterThan(3000);
  expect(seen.over).toBe(true); expect(seen.left).toBeLessThan(0.1);
});

/* W1658 — owner 2026-12-28, on his iPhone: "There's no music or sound playing on the mega rare reveal". The app's own files
   arrive there without a status: audio reads 0, not 200. */
test('on an iPhone, where a bundled song answers with status 0, the song plays', async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.fetch;
    window.fetch = (async (u: any, o: any) => {
      const r = await real(u, o); if (!/assets\/audio\//.test(String((u && u.url) || u))) return r;
      return { ok: false, status: 0, arrayBuffer: () => r.arrayBuffer() } as any;
    }) as any;
  });
  await boot(page, 'owner');
  await play(page);
  expect(await atStrike(page)).toBeGreaterThan(6);
});
