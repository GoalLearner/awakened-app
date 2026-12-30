// W1643 — item, reply and reveal lines in every language: a label that went from capitals to normal case kept its English once
import { test, expect } from '@playwright/test';

const LINES = ['\u2694 Special attack unlocked:', 'Helm · Slot empty', 'Next: +1 Strength +2 Defense +1 Speed · need 6,350 more', '+2 Strength +1 Defense', '+2 Strength +1 Speed', '+2 Defense +1 Speed',
  'Earned Dec 1, 2026', '3 new', '12 replies · seen by 40', 'Replying takes A rank · you are E', 'Beat Ascent floor 100', 'Preview a Mega-Rare drop', 'All six mythics, one after another · nothing is saved',
  'Replace Boots of the Sixty-Day March', 'Mega-rare drop', 'Dropped from Erebus, the Shadow Sovereign, The Calorie Colossus and every weekly boss', 'Drops from Erebus in Co-op Gate 3 and from The Worldspine'];

for (const lang of ['es', 'fr', 'de', 'ja', 'ko', 'pt', 'tl', 'it']) {
  test(`W1643 — no English is left in the item lines: ${lang}`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem('hb_lang', l), lang);
    await page.goto('/');
    await page.waitForFunction(() => (window as any).AWLang && (window as any).AW_PHRASES);
    const out: string[] = await page.evaluate((a) => a.map((s) => (window as any).AWLang.t(s)), LINES);
    const kept = lang === 'tl' ? / Erebus, the Shadow Sovereign, The Calorie Colossus|Boots of the Sixty-Day March|special attack|Mega-Rare drop/gi : /^$/;   // Filipino keeps names and game words
    out.forEach((t, i) => expect(t.replace(kept, ''), LINES[i]).not.toMatch(/\b(Special|Slot empty|Strength|Defense|Speed|Earned|new|seen|Replying|rank · you|Beat|Preview a|mythics|Replace|Mega-rare drop|Dropped|Drops|and|from|every)\b/));
    const day = await page.evaluate(async () => { const d = document.createElement('span'); d.innerHTML = '<b>1</b> day streak'; document.body.appendChild(d); await new Promise((r) => setTimeout(r, 100)); return d.textContent; });
    expect(day).toBe({ es: '1 día de racha', fr: '1 jour de série', de: '1 Tag in Serie', ja: '1 日連続', ko: '1일 연속', pt: '1 dia seguido', tl: '1 day streak', it: '1 giorno di fila' }[lang]);
    if (lang === 'ja') expect(out[15]).toBe('闇の支配者エレボス、カロリーの巨像とすべての週間ボスからドロップ');   // the ending comes last, once
  });
}
