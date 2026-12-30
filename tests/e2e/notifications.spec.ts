import { test, expect } from '@playwright/test';
/** W1679 -- notifications: our sound, the relic or boss as the picture, plain words (owner 2026-12-28: "Yes add the notification upgrade to build 833"). */
test.use({ serviceWorkers: 'block' });
async function open(page: any, lang = 'en') {
  await page.route(/workers\.dev|googleapis|gstatic/, (r: any) => r.abort());
  await page.addInitScript((l: string) => { localStorage.setItem('hb_onboarded', '1'); localStorage.setItem('hb_lang', l); }, lang);
  await page.goto('/'); await page.waitForFunction(() => !!(window as any).__note);
  await page.evaluate(() => {
    const w = window as any; w.__w = []; w.__n = []; w.__bad = false;
    w.Capacitor = { isNativePlatform: () => true, Plugins: {
      Filesystem: { writeFile: async (o: any) => { w.__w.push({ path: o.path, dir: o.directory, len: o.data.length, data: o.data }); }, getUri: async (o: any) => ({ uri: 'file:///cache/' + o.path }) },
      LocalNotifications: { schedule: async (o: any) => { if (w.__bad && o.notifications[0].attachments) throw new Error('no picture'); w.__n.push(o.notifications[0]); } } } };
  });
}
const send = (page: any, card: any, from?: string) => page.evaluate(async ([c, f]: any) => { const w = window as any, d = w.__note.drop(c, f); await w.__note.send(w.Capacitor.Plugins.LocalNotifications, { id: 1, title: d.title, body: d.body, sound: d.sound }, d.pic, d.glow); return w.__n[w.__n.length - 1]; }, [card, from]);
const CROWN = { name: 'Crown of Deep Rest', rarity: 'ultra_rare', art_path: 'assets/items/aetherspire-staff.webp' };
test('the two sounds are put where iOS looks, once', async ({ page }) => {
  await open(page); await page.evaluate(() => localStorage.removeItem('hb_note_sounds'));
  expect(await page.evaluate(() => (window as any).__note.keep())).toBe(true);
  const w = await page.evaluate(() => (window as any).__w.map((x: any) => [x.path, x.dir, x.len > 100000, atob(x.data.slice(0, 16)).slice(0, 4)]));
  expect(w).toEqual([['Sounds/note_hunt.wav', 'LIBRARY', true, 'RIFF'], ['Sounds/note_drop.wav', 'LIBRARY', true, 'RIFF']]);
  expect(await page.evaluate(() => (window as any).__note.keep())).toBe(false);
});
test('a drop: the relic by name, where it came from, its picture and sound', async ({ page }) => {
  await open(page); const n = await send(page, CROWN, 'The Dream Tyrant');
  expect(n).toMatchObject({ title: 'Crown of Deep Rest', body: 'Ultra-Rare drop from The Dream Tyrant', sound: 'note_drop.wav' });
  expect(n.attachments[0].url).toMatch(/^file:\/\/\/cache\/note-\d+-\d+\.jpg$/);
  const pic = await page.evaluate(() => (window as any).__w.pop()); expect(pic.dir).toBe('CACHE'); expect(pic.data.slice(0, 4)).toBe('/9j/');   // a JPEG
  expect((await send(page, { ...CROWN, rarity: 'mythic' }, 'The Grinning God')).body).toBe('Mega-Rare drop from The Grinning God');
});
test('a picture iOS refuses, or one that is missing, never costs the words', async ({ page }) => {
  await open(page); await page.evaluate(() => { (window as any).__bad = true; });
  let n = await send(page, CROWN, 'The Dream Tyrant'); expect(n.title).toBe('Crown of Deep Rest'); expect(n.attachments).toBeUndefined();
  n = await send(page, { ...CROWN, art_path: 'assets/items/nope.webp' }); expect(n.body).toBe('Ultra-Rare drop'); expect(n.attachments).toBeUndefined();
});
for (const [l, body] of [['de', 'Ultraseltener Drop · Der Traumtyrann'], ['es', 'Botín ultrarraro del Tirano de los Sueños'], ['fr', 'Butin ultra-rare du Tyran des rêves'], ['ja', '夢の暴君のウルトラレアドロップ'], ['ko', '꿈의 폭군의 초희귀 드롭'], ['pt', 'Drop Ultrarraro do Tirano dos Sonhos'], ['tl', 'Ultra-Rare drop mula sa Dream Tyrant'], ['it', 'Drop Ultra-Raro dal Tiranno dei Sogni']])
  test('in ' + l, async ({ page }) => { await open(page, l); await page.waitForFunction((x) => document.documentElement.lang === x, l); expect((await send(page, CROWN, 'The Dream Tyrant')).body).toBe(body); });
