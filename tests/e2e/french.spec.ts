/**
 * Awakened — the app in French (W1594). What every language shares is pinned in spanish.spec.ts; this is what French does its own way.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__fr')) return; sessionStorage.setItem('__fr', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

test.describe('a phone set to French', () => {
  test.use({ locale: 'fr-CA' });
  test('starts in French, with only the French phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    await expect(page.locator('#tab-habits')).toContainText('Chasses');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['fr']);
  });
});

test('dates, times, numbers and quotes the French way', async ({ page }) => {
  await boot(page, 'fr');
  const N = '\u00a0';
  const say: Record<string, string> = {
    'Dec 20 – 26': '20 – 26 déc.', 'Jan 1': '1er janv.', '7:00 PM': `19${N}h`, '12:30 AM PST': `0${N}h${N}30 PST`, '12:00 PM': `12${N}h`,
    '12,400 steps': `12${N}400 pas`, '2,000 steps in a day': `2${N}000 pas en un jour`, '14,000 / 21,000': `14${N}000 / 21${N}000`, '1.25%': '1,25%', '4.0.11': '4.0.11', '5m ago': `il y a 5${N}min`,
    'E-RANK SHADOW · +0.75%': 'OMBRE DE RANG E · +0,75%', 'Drops from The Erebus': 'Tombe d’Érèbe', 'Shadow of The Steel Wolf': 'Ombre du Loup d’acier', 'You passed Julius': 'Tu as dépassé Julius',
    '+1 STRENGTH +2 SPEED from upgrades': '+1 FORCE +2 VITESSE grâce aux améliorations', '/ 300h': `/ 300${N}h`,
    'Restore': 'Restaurer', 'A line nobody has put into French, 1,000 days long': 'A line nobody has put into French, 1,000 days long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('nothing is saved in French, and the goals fit their cards on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 760 });
  await boot(page, 'fr');
  for (const t of ['habits', 'quests', 'items', 'social', 'profile']) { await page.evaluate((t) => document.getElementById('tab-' + t)!.click(), t); await page.waitForTimeout(300); }
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /Chasse|Étage|Loup d|Rang [A-S]/.test(localStorage.getItem(k) || '')))).toEqual([]);
  await page.evaluate(() => document.getElementById('tab-items')!.click()); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const b = document.querySelector('.pdx-sortbtn'); return b ? Math.round(b.getBoundingClientRect().right) : 0; });
  expect(r).toBeLessThanOrEqual(350);
});
