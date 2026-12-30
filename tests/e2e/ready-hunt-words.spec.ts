/**
 * W1619 — the notification the phone writes while Awakened is closed ("A hunt is ready") is in the app's language. The app hands
 * its watcher (native/readyhunt/ReadyHuntWatcher.swift) whole sentences to fill in; this fills them the way the Swift does.
 */
import { test, expect, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function boot(page: Page, lang: string) {
  await page.addInitScript((lang) => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_lang', lang);
  }, lang);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!(window as any).__readyHunt && !!(window as any).__readyHunt.watch);
}
type Words = Record<string, any>;
const fill = (s: string, p: string[]) => p.reduce((a, x, i) => a.split('{' + i + '}').join(x), s);
/** ReadyHuntCopy.title / bodyInWords, line for line. */
function swift(w: Words, metric: string, value: number, count: number, lead: string) {
  let kind = metric; const p: string[] = [];
  if (metric === 'sleep') { const m = Math.floor(value * 60 + 1e-6); p.push(String(Math.floor(m / 60))); if (m % 60) p.push(String(m % 60)); else kind = 'sleepWhole'; }
  else p.push(Math.round(value).toLocaleString('en-US').split(',').join(w.comma));
  if (count === 1) p.push(lead); if (count > 2) p.push(String(count));
  return { title: count === 1 ? w.title : fill(w.titleMany, [String(count)]), body: fill(w[kind][Math.min(count, 3) - 1], p) };
}
const FIRST: Record<string, { title: string; body: string }> = {
  es: { title: 'Hay una cacería lista', body: '10,412 pasos hoy. A tu alcance: El Lobo de Acero.' },
  fr: { title: 'Une chasse est prête', body: '10\u00a0412 pas aujourd’hui. À ta portée : Le Loup d’acier.' },
  de: { title: 'Eine Jagd ist bereit', body: '10.412 Schritte heute. In deiner Reichweite: Der Stahlwolf.' },
  tl: { title: 'May hunt na handa na', body: '10,412 hakbang ngayon. Sa iyo na ang Steel Wolf.' },
  ja: { title: '討伐の準備ができました', body: '今日10,412歩。鋼の狼を討てます。' },
};
const SAY: [string, number, number][] = [['steps', 10412, 1], ['steps', 900, 2], ['flights', 12, 3], ['flights', 6, 1], ['workout', 45, 1], ['workout', 30, 2], ['sleep', 7 + 40 / 60, 1], ['sleep', 7.5, 4], ['sleep', 8, 1], ['sleep', 8, 2]];

for (const lang of Object.keys(FIRST)) test(`the phone's own notification, in ${lang}`, async ({ page }) => {
  await boot(page, lang);
  const r = await page.evaluate((say) => {
    const w = window as any, p = w.__readyHunt.watch();
    return { words: p.words, hunts: p.hunts, wolf: w.AWLang.t('The Steel Wolf').replace(w.AWLang.lang === 'tl' ? /^The / : /^$/, ''), wraith: w.AWLang.t('The Marathon Wraith'),
      names: p.hunts.map((h: any) => /^The /.test(h.name)),
      app: say.map(([m, v, n]: any) => { const t = w.__readyHunt.noteText(m, v, n, 'The Steel Wolf'); return { title: w.AWLang.t(t.title), body: w.AWLang.t(t.body) }; }) };
  }, SAY);
  expect(r.hunts.length).toBeGreaterThan(0);
  expect(r.names).not.toContain(true);
  expect(swift(r.words, 'steps', 10412, 1, r.wolf)).toEqual(FIRST[lang]);
  const phone = SAY.map(([m, v, n]) => swift(r.words, m, v, n, r.wolf));
  expect(phone).toEqual(r.app);   // the words the app itself would use
  expect(JSON.stringify(phone).replace(/Isang tap/g, '')).not.toMatch(/\{\d\}|undefined|\b(today|night|tap|yours)\b/);
});

test('in English, or with one sentence missing, the watcher uses its own English', async ({ page }) => {
  await boot(page, 'en');
  expect(await page.evaluate(() => 'words' in (window as any).__readyHunt.watch())).toBe(false);
  await page.evaluate(() => localStorage.setItem('hb_lang', 'es'));
  const p = await page.context().newPage(); await boot(p, 'es');
  const r = await p.evaluate(() => { const w = window as any; delete w.AW_PHRASES['{0} h last night. One tap takes both.']; const x = w.__readyHunt.watch(); return { words: 'words' in x, name: x.hunts[0].name }; });
  expect(r.words).toBe(false); expect(r.name).toMatch(/^The /);
});

test('the watcher reads the kinds the app writes', () => {
  const s = readFileSync('native/readyhunt/ReadyHuntWatcher.swift', 'utf8');
  expect(s).toContain('static let kinds: [String] = ["steps", "flights", "workout", "sleep", "sleepWhole"]');
  for (const k of ['title', 'titleMany', 'comma']) expect(s).toContain(`raw["${k}"]`);
});
