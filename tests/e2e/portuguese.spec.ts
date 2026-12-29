/**
 * Awakened — the app in Brazilian Portuguese. What every language shares is pinned in spanish.spec.ts; this is what Portuguese does its own way.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, lang?: string) {
  await page.addInitScript((lang) => {
    if (sessionStorage.getItem('__pt')) return; sessionStorage.setItem('__pt', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
    if (lang) localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('#tab-profile'));
}

test.describe('a phone set to Brazilian Portuguese', () => {
  test.use({ locale: 'pt-BR' });
  test('starts in Portuguese, with only the Portuguese phrases loaded', async ({ page }) => {
    const asked: string[] = []; page.on('request', (r) => { const m = /lang\/(\w\w)\.js/.exec(r.url()); if (m) asked.push(m[1]); });
    await boot(page);
    await expect(page.locator('#tab-habits')).toContainText('Caçadas');
    await expect(page.locator('h1.awakened-wordmark')).toHaveText('Awakened');
    expect(asked).toEqual(['pt']);
  });
});

test('dates, times, numbers and names the Portuguese way', async ({ page }) => {
  await boot(page, 'pt');
  const say: Record<string, string> = {
    'Dec 20 – 26': '20 – 26 dez', 'Sat, Dec 26': 'sáb, 26 dez', '7:00 PM': '19:00', '3h 20m left': 'Faltam 3h 20min', '5m ago': 'há 5 min',
    '12,400 steps': '12.400 passos', 'S-RANK SHADOW · +1.25%': 'SOMBRA DE RANK S · +1,25%', 'E Rank': 'Rank E', '4.0.11': '4.0.11',
    'Shadow of The Steel Wolf': 'Sombra do Lobo de Aço', 'The Steel Wolf hits you for 1,250': 'O Lobo de Aço acerta você: 1.250',
    'Drops from Erebus in Co-op Gate 3 and from The Worldspine': 'Cai de Érebo no Portal co-op 3 e da Espinha do Mundo',
    'A line nobody has put into Portuguese, and the day is long': 'A line nobody has put into Portuguese, and the day is long',
  };
  expect(await page.evaluate((k) => k.map((s) => (window as any).AWLang.t(s)), Object.keys(say))).toEqual(Object.values(say));
});

test('no name is left with its article beside another small word', async ({ page }) => {
  await boot(page, 'pt');
  const r = await page.evaluate(() => {
    const w = window as any, left: string[] = [];
    for (const k of Object.keys(w.AW_PHRASES)) if (/(?:^| )(?:de|em|por|a) \{\d\}/i.test(w.AW_PHRASES[k])) for (const v of ['The Steel Wolf', 'The Hollow Crown', 'The Bound Kings']) {
      const t = w.AWLang.t(k.replace(/\{\d\}/g, v)); if (/(?:^| )(?:de|em|por) (?:O|A|Os|As) [A-Z]/i.test(t) && / (?:O|A|Os|As) (?:Lobo|Coroa|Reis)/.test(t)) left.push(k + ' => ' + t);
    }
    return left;
  });
  expect(r).toEqual([]);
});

test('names, posts and the word to type stay as written; a Portuguese post is not foreign, a Spanish one is', async ({ page }) => {
  await boot(page, 'pt');
  const r = await page.evaluate(async () => {
    const d = document.createElement('div');
    d.innerHTML = '<p class="board-ptext">Close 2h</p><span class="lb-rank-name">Friends</span><i class="y">2h ago</i>';
    document.body.appendChild(d); await new Promise((r) => setTimeout(r, 50));
    return [d.querySelector('.board-ptext')!.textContent, d.querySelector('.lb-rank-name')!.textContent, d.querySelector('.y')!.textContent, (document.querySelector('#da-confirm-input') as HTMLInputElement).placeholder];
  });
  expect(r).toEqual(['Close 2h', 'Friends', 'há 2 h', 'DELETE']);
  expect(await page.evaluate(() => ['Consegui 8.000 passos hoje, obrigado galera', 'Não consigo vencer esse chefe', 'Hoy hice 8.000 pasos, gracias a todos', 'How do I beat this boss?'].map((t) => (window as any).__board.foreign(t)))).toEqual([false, false, true, true]);
});
