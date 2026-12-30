/**
 * Awakened — the Collection Log adds up, for every hunter (W1360).
 *
 * Owner 2026-11-29: "this collection log specifically for C tier items says 15/16 but there's still so many other items
 * undiscovered" → "fix it all and make sure that this bug doesn't repeat in other phones". Five bosses that share their
 * gate's drops listed its commons as well, badged RARE. Pinned here for several kinds of hunter, at every gate:
 *   - no common is listed, and every badge is its relic's own rarity;
 *   - a gate's number is its distinct relics, so the distinct question marks inside it are exactly what it says is missing;
 *   - owning every relic and no common is a Full Clear of every boss and a cleared gate.
 */
import { test, expect, Page } from '@playwright/test';

const BADGE: Record<string, string> = { rare: 'Rare', ultra_rare: 'Ultra', mythic: 'Mythic', legendary: 'Legendary' };
const SHARED = ['The Sweat Imp', 'The Ember Glutton', 'The Burn Warden', 'The Gray Pilgrim', 'The Furnace Hydra'];   // the five that listed commons
type Own = 'nothing' | 'commons only' | 'all but the Greaves' | 'every relic, no common' | 'everything' | 'every other relic';

async function open(page: Page, own: Own) {
  await page.addInitScript(() => {
    const css = '#fa-coachmark-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_dev_pdx_open'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Drops && !!(window as any).renderCollectionLog && !!document.getElementById('cl-dungeons'));
  return page.evaluate((how) => {
    const w = window as any, C = w.Drops.CARDS, st = w.Drops.state;
    let n = 0;
    for (const id in C) {
      const c = C[id], common = c.rarity === 'common';
      if (!common) n++;
      const has = how === 'everything' || (how === 'commons only' && common) || (how === 'every relic, no common' && !common)
        || (how === 'all but the Greaves' && id !== 'greaves_of_the_endless_road' && id !== 'cinderplate_harness') || (how === 'every other relic' && !common && n % 2 === 0);
      st.cards[id] = { count: has ? 1 : 0, discovered: has, first_acquired_date: has ? '2026-11-29' : null, upgrade_level: 0 };
    }
    w.renderCollectionLog();
    const byName: Record<string, string> = {};
    for (const id in C) byName[C[id].name] = C[id].rarity;
    return [].map.call(document.querySelectorAll('#cl-dungeons .cl-dungeon'), (d: any) => {
      const [have, total] = (d.querySelector('.cl-dfrac').textContent as string).split('/').map((x) => parseInt(x, 10));
      return {
        gate: d.querySelector('.cl-dname').textContent as string, locked: d.classList.contains('cl-locked'), done: d.classList.contains('cl-done'), have, total,
        bosses: [].map.call(d.querySelectorAll('.cl-boss'), (b: any) => ({
          name: (b.querySelector('.cl-bname') as any).textContent as string, id: b.getAttribute('data-cl-boss') as string, full: b.classList.contains('cl-done'),
          kind: (() => { let k = b.previousElementSibling; while (k && !k.classList.contains('cl-kind')) k = k.previousElementSibling; return k ? k.textContent as string : ''; })(),
          goal: b.querySelector('.cl-goal').textContent as string,
          odds: [].map.call(b.querySelectorAll('.cl-gp'), (g: any) => ((g.querySelector('em') || {}).textContent || '') + ':' + g.querySelectorAll('.cl-it').length) as string[],
          frac: (b.querySelector('.cl-bfrac') || { textContent: '' }).textContent as string,
          tiles: [].map.call(b.querySelectorAll('.cl-it'), (t: any) => {
            const owned = !t.classList.contains('cl-mystery'); const card = C[t.getAttribute('data-cl-card')], nm = card.name as string;
            return { owned, name: owned ? nm : '', rarity: owned ? byName[nm] : '', badge: t.classList.contains('cl-r-mythic') ? 'Mythic' : t.classList.contains('cl-r-ultra') ? 'Ultra' : t.classList.contains('cl-r-rare') ? 'Rare' : '' as string };
          }),
        })),
      };
    });
  }, own) as Promise<any[]>;
}

test.describe('W1360 — the Collection Log adds up', () => {
  for (const own of ['nothing', 'commons only', 'all but the Greaves', 'every other relic', 'every relic, no common', 'everything'] as Own[]) {
    test('a hunter with ' + own + ': no commons, true badges, true numbers', async ({ page }) => {
      const gates = await open(page, own);
      expect(gates.length).toBeGreaterThanOrEqual(6);
      for (const g of gates) {
        const names = new Set<string>();
        for (const b of g.bosses) {
          expect(b.tiles.length, g.gate + ' ' + b.name).toBeGreaterThan(0);
          for (const t of b.tiles) {
            expect(Object.values(BADGE), g.gate + ' ' + b.name + ' badge').toContain(t.badge);
            if (t.owned) { expect(t.rarity, b.name + ' ' + t.name).not.toBe('common'); expect(t.badge, b.name + ' ' + t.name).toBe(BADGE[t.rarity]); names.add(t.name); }
          }
          const have = b.tiles.filter((t: any) => t.owned).length;
          if (b.frac) expect(b.frac).toBe(have + '/' + b.tiles.length);
        }
        expect(names.size, g.gate + ' counts each relic once').toBe(g.have);   // a locked gate too: the market sells its relics at any rank
        if (own === 'nothing' || own === 'commons only') expect(names.size, g.gate).toBe(0);
        if (own === 'every relic, no common' || own === 'everything') expect(names.size, g.gate + ' lists exactly the relics it counts').toBe(g.total);
      }
    });
  }

  test("the owner's screen: one relic short, and the only question marks are that relic", async ({ page }) => {
    const gates = await open(page, 'all but the Greaves');
    const c = gates.find((g) => g.gate === 'C-Rank Gate')!;
    expect(c.total).toBe(16);
    const missing = c.bosses.flatMap((b: any) => b.tiles.filter((t: any) => !t.owned).map((t: any) => b.name + ' ' + t.badge));
    expect(missing.sort()).toEqual(['The Burn Warden Ultra', 'The Gray Pilgrim Ultra', 'The Lullaby Wraith Ultra', 'The Marathon Wraith Ultra', 'The Wayfarer Knight Ultra']);   // W1654 — the C weekly bosses drop them too
    for (const n of ['The Burn Warden', 'The Gray Pilgrim']) expect(c.bosses.find((b: any) => b.name === n).frac).toBe('5/6');
  });

  test('W1447 — every relic is in the log, the earned ones too: the Signet under the First Awakened, the Helm under the Gatewarden', async ({ page }) => {
    const gates = await open(page, 'every relic, no common');
    const relics = await page.evaluate(() => { const C = (window as any).Drops.CARDS; return Object.keys(C).filter((id) => C[id].rarity !== 'common').length; });
    expect(relics).toBeGreaterThanOrEqual(76);
    expect(gates.reduce((t, g) => t + g.total, 0), 'the gates add up to every relic').toBe(relics);
    const s = gates.find((g) => g.gate === 'S-Rank Gate')!;
    for (const [boss, relic] of [['The First Awakened', 'Signet of the Second Awakened'], ['The Gatewarden', 'The Gatewarden’s Helm'], ['8K Challenge', 'Boots of the Sixty-Day March']]) {
      const b = s.bosses.find((x: any) => x.name === boss);
      expect(b, boss + ' is in the S-Rank Gate').toBeTruthy();
      expect(b.tiles.map((t: any) => t.name)).toEqual([relic]);
    }
  });

  test('W1654 — every weekly boss is at its gate with what it can drop, and the Helm names both bosses that drop it', async ({ page }) => {
    const gates = await open(page, 'every relic, no common');
    const want = await page.evaluate(() => {
      const w = window as any, B = w.Bosses.BOSSES;
      return Object.keys(B).filter((id) => B[id].poolOfRank).map((id) => ({ id, name: B[id].name, rank: B[id].rank, table: B[id].dropTable }));
    });
    expect(want.length).toBe(10);
    for (const b of want) {
      const node = gates.find((g) => g.gate === b.rank + '-Rank Gate')!.bosses.find((x: any) => x.name === b.name);
      expect(node, b.name + ' is in the ' + b.rank + '-Rank Gate').toBeTruthy();
      for (const t of node.tiles) if (t.rarity !== 'mythic') expect(b.table[t.rarity], b.name + ' can drop ' + t.name).toBeGreaterThan(0);
      expect(node.kind).toBe('Weekly');
    }
    const s = gates.find((g) => g.gate === 'S-Rank Gate')!;
    expect(s.total, 'shared relics are not counted twice').toBe(15);
    expect(s.bosses.find((x: any) => x.name === 'The Sevenfold Colossus').odds).toEqual(['30%:3', '9%:3', '5%:1', '1%:1']);   // W1660 — its set, the jackpot's Sovereign set, the Helm, Vigil
    expect(s.bosses.find((x: any) => x.name === 'The Seventh Night').odds).toEqual(['30%:3', '9%:3', '1%:1']);
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await page.locator('#cl-lens [data-mode="collection"]').click();
    // found or not, a tap on the Helm says who drops it
    for (const own of [true, false]) {
      await page.evaluate((has) => {
        const w = window as any; w.Drops.state.cards.gatewarden_helm.discovered = has; w.renderCollectionLog();
        (document.querySelector('[data-cl-boss="the_sevenfold_colossus"] [data-cl-card="gatewarden_helm"]') as HTMLElement).click();
      }, own);
      const card = page.locator(own ? '#carddetail-source' : '#mystery-card-source');
      await expect(card).toContainText('The Gatewarden');
      await expect(card).toContainText('The Sevenfold Colossus');
      await page.keyboard.press('Escape');
    }
  });

  // W1660 — owner 2026-12-28: "Let's go over it and organize it" (Solo, Weekly, Co-op, Earned; the goal and the odds on every boss)
  test('W1660 — the S gate in four parts; every boss has its goal, and its odds are the kill\u2019s own', async ({ page }) => {
    const gates = await open(page, 'nothing');
    const s = gates.find((g) => g.gate === 'S-Rank Gate')!;
    expect(s.bosses.map((b: any) => [b.kind, b.name])).toEqual([
      ['Solo', 'Erebus, the Shadow Sovereign'], ['Solo', 'The Calorie Colossus'], ['Solo', 'The Horizon Eater'], ['Solo', 'The Worldspine'], ['Solo', 'The Starved Sentinel'],
      ['Weekly', 'The Sevenfold Colossus'], ['Weekly', 'The Seventh Night'],
      ['Co-op', 'The Bound Kings'], ['Co-op', 'The Halved Seraph'], ['Co-op', 'The Myrmidon King'], ['Co-op', 'The Grinning God'], ['Co-op', 'The Gatewarden'],
      ['Earned', '8K Challenge'], ['Earned', 'The First Awakened'],
    ]);
    const odds = (n: string) => s.bosses.find((b: any) => b.name === n).odds;
    expect(odds('Erebus, the Shadow Sovereign')).toEqual(['30%:3', '1%:1']);
    expect(odds('The Horizon Eater')).toEqual(['7%:6', '1%:3']);
    expect(odds('The Myrmidon King')).toEqual(['45%:9', '1%:3']);
    expect(odds('The Grinning God')).toEqual(['1% · MVP 2%:3']);
    expect(odds('The Gatewarden')).toEqual(['5%:1']);
    for (const g of gates) for (const b of g.bosses) {
      expect(b.goal.length, b.name + ' says how it is beaten').toBeGreaterThan(5);
      expect(b.goal).not.toContain('expires');
      if (b.kind !== 'Earned') for (const o of b.odds) expect(o, g.gate + ' ' + b.name + ' has odds on every relic').toMatch(/^\d/);
    }
  });

  test('W1660 — it fits a 320 phone and never scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, 'everything');
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    await page.locator('#cl-lens [data-mode="collection"]').click();
    const over = await page.evaluate(() => {
      document.querySelectorAll('#cl-dungeons .cl-dungeon').forEach((d) => d.classList.add('cl-open'));
      const r = document.getElementById('cl-dungeons')!.getBoundingClientRect();
      return [...document.querySelectorAll('#cl-dungeons .cl-boss, #cl-dungeons .cl-it, #cl-dungeons .cl-bname, #cl-dungeons .cl-bfrac')].filter((e) => { const b = e.getBoundingClientRect(); return b.right > r.right + 1 || b.left < r.left - 1; }).length;
    });
    expect(over).toBe(0);
  });

  test('every relic and no common: every boss is a Full Clear', async ({ page }) => {
    const gates = await open(page, 'every relic, no common');
    const open_ = gates.filter((g) => !g.locked);
    expect(open_.length).toBeGreaterThan(0);
    for (const g of open_) { expect(g.done, g.gate).toBe(true); for (const b of g.bosses) expect(b.full, b.name).toBe(true); }
    const all = gates.flatMap((g) => g.bosses);
    for (const n of SHARED) { const b = all.find((x: any) => x.name === n); expect(b, n + ' is still listed').toBeTruthy(); expect(b.tiles.every((t: any) => t.owned), n).toBe(true); }
  });
});
