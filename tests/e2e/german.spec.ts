/**
 * Awakened — the app in German (W1595). What every language shares is pinned in spanish.spec.ts; this is what German does its own way.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__de')) return; sessionStorage.setItem('__de', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

test.describe('a phone set to German', () => {
  test.use({ locale: 'de-AT' });
  test('starts in German, with only the German phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    await expect(page.locator('#tab-habits')).toContainText('Jagden');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['de']);
  });
});

test('dates, times, numbers, names and quotes the German way', async ({ page }) => {
  await boot(page, 'de');
  const N = '\u00a0';
  const say: Record<string, string> = {
    'Jan 2': `2.${N}Jan.`, 'Sat, Dec 26': `Sa, 26.${N}Dez.`, '7:00 PM': '19:00', '12:30 AM PST': '0:30 PST', '12:00 PM': '12:00',
    '12,400 steps': '12.400 Schritte', '14,000 / 21,000': '14.000 / 21.000', '1.25%': '1,25%', '4.0.11': '4.0.11', '233,999': '233.999',
    'The Bleak Shade used CLEAVE!': 'Der Trostlose Schemen setzt SPALTHIEB ein!', 'You passed Julius': 'Du hast Julius überholt', 'Drops from Erebus': 'Droppt bei: Erebus',
    '+1 STRENGTH +2 SPEED from upgrades': '+1 STÄRKE +2 TEMPO durch Aufwertungen', 'A line nobody has put into German, 1,000 days long': 'A line nobody has put into German, 1,000 days long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('the mark that bends a name never reaches the screen', async ({ page }) => {
  await boot(page, 'de');
  const left = await page.evaluate(() => (window as any).AWLang.t('Besiege The Iron Warden'));
  expect(left).not.toContain('@A');
  for (const t of ['habits', 'quests', 'items', 'social', 'profile']) { await page.evaluate((t) => document.getElementById('tab-' + t)!.click(), t); await page.waitForTimeout(250); expect(await page.evaluate(() => document.body.innerText.includes('@A'))).toBe(false); }
});

test('nothing is saved in German, and the goals fit their cards on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 760 });
  await boot(page, 'de');
  for (const t of ['habits', 'quests', 'items', 'social', 'profile']) { await page.evaluate((t) => document.getElementById('tab-' + t)!.click(), t); await page.waitForTimeout(300); }
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /Jagden|Etage|Stahlwolf|Rang [A-S]/.test(localStorage.getItem(k) || '')))).toEqual([]);
  await page.evaluate(() => document.getElementById('tab-items')!.click()); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const b = document.querySelector('.pdx-sortbtn'); return b ? Math.round(b.getBoundingClientRect().right) : 0; });
  expect(r).toBeLessThanOrEqual(350);
});
