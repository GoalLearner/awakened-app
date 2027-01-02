/**
 * W1661 — owner 2026-12-28, on the onboarding: "the caret is on the username", "Remove the skip button on all onboarding
 * screens", "Onboarding should have more sounds/short music/anything audio aesthetic".
 */
import { test, expect, Page } from '@playwright/test';

async function open(page: Page, store: Record<string, string> = {}, status0 = false) {
  await page.addInitScript(([st, zero]) => {
    if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); localStorage.setItem('hb_cloud_restore_dismissed', '1'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); Object.keys(st as any).forEach((k) => localStorage.setItem(k, (st as any)[k])); }
    // the iPhone answers a bundled file with status 0 and ok = false
    if (zero) { const real = window.fetch; window.fetch = async (u: any, o?: any) => { const r = await real(u, o); if (!String(u).includes('assets/audio/')) return r; const b = await r.arrayBuffer(); return { ok: false, status: 0, arrayBuffer: async () => b } as any; }; }
  }, [store, status0] as const);
  await page.goto('/');
  await expect(page.locator('#cin-onboarding .ob4-s-name')).toHaveClass(/is-on/, { timeout: 15_000 });
  await page.addStyleTag({ content: '#awakened-splash{display:none!important}' });
  await page.evaluate(() => {
    const w = window as any;
    w.Health.isAvailable = () => true; w.Health.permissionStatus = () => 'granted'; w.Health.requestPermissions = async () => 'granted';
    w.Health.getStepsBetween = async () => 48210; w.Health.getStepsToday = async () => 7240; w.Auth.reportAppOpen = () => {};
    w.Auth.coopBossList = async () => ({ ok: true, instances: [] });
  });
}
const go = (page: Page, n: string) => page.evaluate((n) => (window as any).__ob.go(n), n);
const song = (page: Page) => page.evaluate(() => (window as any).__ob.mus.slot);
const plays = (page: Page, s: string | null) => expect.poll(() => song(page), { timeout: 15_000 }).toBe(s);

test('the caret waits in the Username field, never on the license; a tap on the license opens the field', async ({ page }) => {
  await open(page);
  const caret = () => page.locator('.ob4-s-name .ob4-field').evaluate((e) => getComputedStyle(e, '::before').content);
  await expect(page.locator('.ob4-caret')).toHaveCount(0);
  await page.locator('#cin-nameField').fill(''); await page.locator('#cin-nameField').blur();   // the test build arrives with a name
  expect(await caret()).toBe('""');
  await page.locator('.ob4-s-name .ob4-lic-name').click();
  await expect(page.locator('#cin-nameField')).toBeFocused();
  expect(await caret()).toBe('none');   // the field's own caret takes over
  await page.keyboard.type('Kael'); await page.locator('#cin-nameField').blur();
  expect(await caret()).toBe('none');
  await page.locator('#cin-nameField').fill(''); await page.locator('#cin-nameField').blur();
  expect(await caret()).toBe('""');
});

test('the score follows the screens, on a phone that answers status 0, and ends with the Gate', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, {}, true);
  await page.locator('.ob4-s-name .ob4-title').click();   // the first touch
  await plays(page, 'onb_gate');
  await go(page, 'witness'); await page.locator('#cn-healthBtn').click();
  await expect(page.locator('#cn-strikeOne')).toBeEnabled({ timeout: 9_000 });
  await plays(page, 'onb_gate');
  await page.locator('#cn-strikeOne').click();
  await plays(page, 'onb_wolf');
  await page.locator('#cn-wolf').click();
  await expect(page.locator('.ob4-s-wolf')).toHaveAttribute('data-outcome', 'beaten', { timeout: 6_000 });
  await plays(page, 'onb_gate');
  await go(page, 'hunt'); await plays(page, 'onb_gate');
  await go(page, 'ascent'); await plays(page, 'onb_tower');
  await go(page, 'source');
  const log = (await page.evaluate(() => (window as any).__ob.fxLog)) as string[];
  for (const s of ['tap', 'step', 'count', 'hit', 'burst', 'arrive']) expect(log).toContain('snd:' + s);
  await page.locator('.ob4-s-source [data-v="friend"] .ob4-src-lab').click();
  await page.evaluate(() => { (window as any).__m = (window as any).__ob.mus; });
  await page.locator('#cn-srcCont').click();
  await expect(page.locator('.ob4-s-goal')).toHaveClass(/is-on/, { timeout: 8_000 }); await plays(page, 'onb_tower'); await page.locator('#cn-goalSet').click();   // W1708
  await expect.poll(() => page.evaluate(() => [(window as any).__m.over, (window as any).__m.slot]), { timeout: 8_000 }).toEqual([true, null]);
});

test('the note turns the music off and on; Music off in the settings stays quiet', async ({ page }) => {
  await open(page);
  const note = page.locator('#cin-onboarding .ob4-mus');
  await page.locator('.ob4-s-name .ob4-title').click(); await plays(page, 'onb_gate');
  await note.click(); await plays(page, null);
  await expect(note).toHaveAttribute('aria-pressed', 'false');
  await go(page, 'ascent'); await page.waitForTimeout(800); expect(await song(page)).toBe(null);
  await note.click(); await plays(page, 'onb_tower');
});

test('Music off in the settings stays quiet, and the short sounds still play', async ({ page }) => {
  await open(page, { hb_music: 'off' });
  await page.locator('.ob4-s-name .ob4-title').click(); await go(page, 'ascent'); await page.waitForTimeout(1200);
  expect(await song(page)).toBe(null); await expect(page.locator('#cin-onboarding .ob4-mus')).toHaveClass(/off/);
  expect(await page.evaluate(() => (window as any).__ob.fxLog)).toContain('snd:step');
});
