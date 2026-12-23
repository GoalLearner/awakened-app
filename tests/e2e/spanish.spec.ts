/**
 * Awakened — the app in Spanish (W1588).
 *
 * Owner, 2026-12-23: "allow users to select their language while simultaneously interacting with other users in the same
 * exact server/world/app."
 *
 * Pinned here:
 *   - in English nothing changes and the Spanish phrases are never even loaded;
 *   - Settings has English / Español; a tap opens the app again in that language, and the pick is kept;
 *   - a phone set to Spanish starts in Spanish, unless the hunter picked English;
 *   - what players wrote (names, board posts) and the app's own name are never translated;
 *   - nothing saved on the phone is in Spanish: saves, ids and the server stay the same for everyone.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__es')) return; sessionStorage.setItem('__es', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await ready(page);
}
const ready = (page: Page) => page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
const label = (page: Page) => page.locator('#tab-habits');

test('English: no Spanish is loaded and nothing on screen changes', async ({ page }) => {
  const asked: string[] = []; page.on('request', (r) => { if (/lang\/es\.js/.test(r.url())) asked.push(r.url()); });
  await boot(page);
  await expect(label(page)).toContainText('Hunts');
  expect(await page.evaluate(() => [document.documentElement.lang, (window as any).AWLang.t('Hunts'), !!(window as any).AW_PHRASES])).toEqual(['en', 'Hunts', false]);
  expect(asked).toEqual([]);
});

test('Settings: Español opens the app in Spanish and it stays; English brings it back', async ({ page }) => {
  await boot(page);
  await expect(page.locator('#settings-lang [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => (document.querySelector('#settings-lang [data-lang="es"]') as HTMLElement).click());
  await expect(label(page)).toContainText('Cacerías', { timeout: 15_000 });
  await ready(page);
  await expect(page.locator('#settings-lang [data-lang="es"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#settings-lang')).toHaveText(/English\s*Español/);   // each language in its own words
  await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
  await page.reload(); await ready(page);
  await expect(label(page)).toContainText('Cacerías');
  await page.evaluate(() => (document.querySelector('#settings-lang [data-lang="en"]') as HTMLElement).click());
  await expect(label(page)).toContainText('Hunts', { timeout: 15_000 });
});

test.describe('a phone set to Spanish', () => {
  test.use({ locale: 'es-MX' });
  test('starts in Spanish', async ({ page }) => { await boot(page); await expect(label(page)).toContainText('Cacerías'); });
  test('but the hunter\'s own pick of English wins', async ({ page }) => { await boot(page, 'en'); await expect(label(page)).toContainText('Hunts'); });
});

test('names and posts stay as their owners wrote them; the app around them is Spanish', async ({ page }) => {
  await boot(page, 'es');
  const r = await page.evaluate(async () => {
    const w = window as any; w.__dn('Shadow');   // a hunter called Shadow is on screen somewhere
    const d = document.createElement('div');
    d.innerHTML = '<p class="board-ptext">Close</p><div class="board-tl">Settings</div><span class="lb-rank-name">Friends</span><b class="x">Shadow</b><i class="y">Settings</i><u class="z">Dec 23</u>';
    document.body.appendChild(d); await new Promise((r) => setTimeout(r, 50));
    const t = (s: string) => d.querySelector(s)!.textContent;
    return [t('.board-ptext'), t('.board-tl'), t('.lb-rank-name'), t('.y'), t('.z'), w.AWLang.t('Settings'), w.AWLang.t(w.AWLang.t('Settings'))];
  });
  expect(r).toEqual(['Close', 'Settings', 'Friends', 'Ajustes', '23 dic', 'Ajustes', 'Ajustes']);
});

test('nothing saved is in Spanish', async ({ page }) => {
  await boot(page, 'es');
  for (const t of ['habits', 'quests', 'items', 'social', 'profile']) { await page.evaluate((t) => document.getElementById('tab-' + t)!.click(), t); await page.waitForTimeout(300); }
  const bad = await page.evaluate(() => Object.keys(localStorage).filter((k) => /Cacer|Ejército|Piso |Rango |Portal del|Lobo de Acero|botín/i.test(localStorage.getItem(k) || '')));
  expect(bad).toEqual([]);
});

test('a sentence is put into Spanish whole, or left as it is', async ({ page }) => {
  await boot(page, 'es');
  const t = await page.evaluate(() => ['The Bleak Shade used CLEAVE!', 'You take 22 from venom.', 'Drops from The Insomniac +2', 'Dec 20 – 26', 'A line nobody has put into Spanish, and the day is long'].map((s) => (window as any).AWLang.t(s)));
  expect(t).toEqual(['¡El Espectro Lúgubre usó HENDIDURA!', 'Recibes 22 por veneno.', 'Cae del Insomne +2', '20 – 26 dic', 'A line nobody has put into Spanish, and the day is long']);
});
