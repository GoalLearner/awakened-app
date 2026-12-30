/**
 * Awakened — the app in Italian. What every language shares is pinned in spanish.spec.ts; this is what Italian does its own way.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__it')) return; sessionStorage.setItem('__it', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

test.describe('a phone set to Italian', () => {
  test.use({ locale: 'it-IT' });
  test('starts in Italian, with only the Italian phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    await expect(page.locator('#tab-habits')).toContainText('Cacce');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['it']);
  });
});

test('dates, times, numbers and names the Italian way', async ({ page }) => {
  await boot(page, 'it');
  const say: Record<string, string> = {
    'Dec 20 – 26': '20 – 26 dic', 'Sat, Dec 26': 'sab 26 dic', '7:00 PM': '19:00', '3h 20m left': '3h 20min rimasti', '5m ago': '5min fa',
    '12,400 steps': '12.400 passi', 'S-RANK SHADOW · +1.25%': 'OMBRA DI RANGO S · +1,25%', 'E Rank': 'Rango E', '4.0.11': '4.0.11',
    'Shadow of The Steel Wolf': 'Ombra del Lupo d’Acciaio', 'The Steel Wolf hits you for 1,250': 'Il Lupo d’Acciaio ti colpisce per 1.250',
    'Drops from Erebus in Co-op Gate 3 and from The Worldspine': 'Drop da Erebo nel Portale Co-op 3 e dalla Spina del Mondo',
    'A line nobody has put into Italian, and the day is long': 'A line nobody has put into Italian, and the day is long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('no name is left with its article beside another small word', async ({ page }) => {
  await boot(page, 'it');
  const r = await page.evaluate(() => {
    const w = window as any, left: string[] = [];
    for (const k of Object.keys(w.AW_PHRASES)) if (/(?:^| )(?:di|a|da|in|su) \{\d\}/i.test(w.AW_PHRASES[k])) for (const v of ['The Steel Wolf', 'The Hollow Crown', 'The Bound Kings', 'The Ascent', 'The Chained Ascendants']) {
      const t = w.AWLang.t(k.replace(/\{\d\}/g, v)); if (/(?:^| )(?:di|a|da|in|su) (?:il|lo|la|i|gli|le|l’)(?: |(?<=’))[A-Z]/i.test(t) && /(?:il|lo|la|i|gli|le) (?:Lupo|Corona|Re|Ascesi)|l’Ascesa/i.test(t)) left.push(k + ' => ' + t);
    }
    return left;
  });
  expect(r).toEqual([]);
});

test('names, posts and the word to type stay as written; an Italian post is not foreign, a Spanish or Portuguese one is', async ({ page }) => {
  await boot(page, 'it');
  const r = await page.evaluate(async () => {
    const d = document.createElement('div');
    d.innerHTML = '<p class="board-ptext">Close 2h</p><span class="lb-rank-name">Friends</span><i class="y">2h ago</i>';
    document.body.appendChild(d); await new Promise((r) => setTimeout(r, 50));
    return [d.querySelector('.board-ptext')!.textContent, d.querySelector('.lb-rank-name')!.textContent, d.querySelector('.y')!.textContent, (document.querySelector('#da-confirm-input') as HTMLInputElement).placeholder];
  });
  expect(r).toEqual(['Close 2h', 'Friends', '2h fa', 'DELETE']);
  expect(await page.evaluate(() => ['Oggi ho fatto 8.000 passi, grazie a tutti', 'Non riesco a battere questo boss', 'Hoy hice 8.000 pasos, gracias a todos', 'Não consigo vencer esse chefe', 'How do I beat this boss?'].map((t) => (window as any).__board.foreign(t)))).toEqual([false, false, true, true, true]);
});
