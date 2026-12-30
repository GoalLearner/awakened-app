import { describe, expect, it, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PUSH_NAMES, PUSH_ROWS, pushInLang, type PushLang } from './push-lang';
import { heraldPush } from './awakened-herald';
import { flameRiskNotif } from './pact-flame-risk';
import { UPDATE_PUSH_NOTIF } from './update-push';
import { winBackCopy } from './win-back';
import { COOP_BOSS_NAMES } from '../handlers/coop-boss';
import { COOP_FLOORS } from '../coop/coop-core.js';

const LANGS: PushLang[] = ['es', 'fr', 'de', 'ja', 'ko', 'pt', 'tl', 'it'];
const SRC = join(__dirname, '..');
const files = (readdirSync(SRC, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('/push-lang.ts') && !f.endsWith('/apns.ts'));
const code = new Map(files.map((f) => [f, readFileSync(join(SRC, f), 'utf8').replace(/\r\n/g, '\n')]));
/** Text people wrote, the moderators' notices and the owner's own one-off messages: sent as written. */
const AS_WRITTEN = ['board_reply', 'board_report', 'board_spam'];

function calls(): { at: string; src: string }[] {
  const out: { at: string; src: string }[] = [];
  for (const [f, s] of code) for (const m of s.matchAll(/notifyUser\(env,/g)) {
    let d = 0, j = m.index! + 10;
    for (; ; j++) { if ('({['.includes(s[j]!)) d++; if (')}]'.includes(s[j]!) && --d === 0) break; }
    out.push({ at: `${f}:${s.slice(0, m.index).split('\n').length}`, src: s.slice(m.index!, j + 1) });
  }
  return out;
}
/** The fixed words of a string: what is left between its moving parts. */
const chunks = (s: string, hole: RegExp) => s.split(hole).map((x) => x.replace(/\\'/g, "'").trim()).filter((x) => /[A-Za-z]{3}/.test(x));

describe('every message the server sends', () => {
  it('has a row, or is one we send as written', () => {
    const all = calls();
    expect(all.length).toBeGreaterThan(35);
    const lost: string[] = [];
    for (const c of all) {
      const type = /type: '([a-z_]+)'/.exec(c.src)?.[1];
      if (!type || AS_WRITTEN.includes(type)) continue;
      const rows = PUSH_ROWS[type];
      if (!rows) { lost.push(`${c.at}: type ${type}`); continue; }
      const english = rows.map((r) => r[0]);
      const text = c.src.slice(c.src.indexOf('title:'), c.src.search(/type: '/));
      const said = [...text.matchAll(/`((?:[^`\\]|\\.)*)`|'((?:[^'\\]|\\.)*)'|"([^"]*)"/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
      for (const s of said) for (const k of chunks(s, /\$\{[^}]*\}+/)) {
        if (!english.some((e) => e.includes(k)) && !Object.keys(PUSH_NAMES).some((n) => n.includes(k))) lost.push(`${c.at}: ${k}`);
      }
    }
    expect(lost).toEqual([]);
  });

  it('is still written the way its row says', () => {
    const whole = [...code.values()].join('\n').replace(/\\'/g, "'");
    const stale: string[] = [];
    for (const [type, rows] of Object.entries(PUSH_ROWS)) for (const r of type === 'awakened_summit' ? [] : rows)   // built from pieces: checked below
      for (const k of chunks(r[0], /\{\w+\}/)) if (!whole.includes(k)) stale.push(`${type}: ${k}`);
    expect(stale).toEqual([]);
  });

  it('is complete in every language, with the same moving parts', () => {
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [type, rows] of Object.entries(PUSH_ROWS)) for (const r of rows) {
      expect(r.length, type).toBe(LANGS.length + 1);
      for (const v of r.slice(1)) { expect(v.trim(), r[0]).not.toBe(''); expect(slots(v), r[0] + ' => ' + v).toBe(slots(r[0])); }
    }
  });

  it('calls every boss and Co-op Gate by the name the app uses', () => {
    for (const n of [...Object.values(COOP_BOSS_NAMES), ...COOP_FLOORS.map((f: { name: string }) => f.name)]) expect(PUSH_NAMES[n], n).toHaveLength(LANGS.length);
    LANGS.forEach((l, i) => {
      const win: { AW_PHRASES?: Record<string, string> } = {};
      new Function('window', readFileSync(join(SRC, '../../lang', l + '.js'), 'utf8'))(win);
      for (const n of Object.keys(PUSH_NAMES)) if (/^The [A-Z]/.test(n) && win.AW_PHRASES![n]) expect(PUSH_NAMES[n]![i], n).toBe(win.AW_PHRASES![n]);
    });
  });
});

describe('pushInLang', () => {
  const joined = (body: string, title = 'Raid Party Found') => ({ title, body, type: 'coop_joined' });
  it('says it whole, with names, numbers and goals in place', () => {
    const n = joined('The Grinning God: you and 3 hunters have 48 hours for 40,000 steps and 50 flights together.');
    expect(pushInLang(n, 'es').body).toBe('El Dios Sonriente: tú y 3 cazadores tienen 48 horas para sumar 40,000 pasos y 50 tramos entre todos.');
    expect(pushInLang(n, 'fr').body).toContain('40\u202f000 pas et 50 étages');
    expect(pushInLang(n, 'de').body).toContain('40.000 Schritte und 50 Stockwerke');
    expect(pushInLang(n, 'ja').body).toContain('40,000歩と50階分');
    expect(pushInLang(n, 'ko').body).toBe('웃는 신: 당신과 헌터 3명이 48시간 안에 함께 40,000걸음과 50층을 채워야 합니다.');
    expect(pushInLang(n, 'pt').body).toBe('O Deus Sorridente: você e 3 caçadores têm 48 horas para somar 40.000 passos e 50 lances juntos.');
    expect(pushInLang(n, 'it').body).toBe('Il Dio Ghignante: tu e 3 cacciatori avete 48 ore per fare 40.000 passi e 50 rampe insieme.');
    expect(pushInLang(n, 'tl').body).toBe('The Grinning God: ikaw at 3 hunter, may 48 oras kayo para sa 40,000 hakbang at 50 hagdan nang magkakasama.');
    const gate = (g: number) => pushInLang({ title: 'Co-op Gates', body: `Kai invites you to Gate ${g} · The Gatewarden`, type: 'coop_tower_invite' }, 'ko').body;
    expect([gate(1), gate(2), gate(3), gate(10)].map((x) => /게이트 \d+(?:으로|로) /.exec(x)?.[0])).toEqual(['게이트 1로 ', '게이트 2로 ', '게이트 3으로 ', '게이트 10으로 ']);
  });
  it('sends English to an English, old or unknown app, and for anything it does not know', () => {
    const n = joined('The Grinning God: something new.');
    for (const l of [null, undefined, '', 'en', 'nl', 'constructor']) expect(pushInLang(joined('You joined a forming raid party.', 'Party Found'), l).title).toBe('Party Found');
    expect(pushInLang(n, 'es')).toBe(n);   // never a Spanish title over an English body
    const own = { title: 'System Update', body: 'Hello', type: 'notice' };
    expect(pushInLang(own, 'fr')).toBe(own);
    const boss = joined('Some New Boss: you and 3 hunters have 48 hours for 40,000 steps together.');
    expect(pushInLang(boss, 'de')).toBe(boss);
  });
  it('leaves a hunter\'s name alone, whatever is in it', () => {
    for (const who of ['Rose and Thorn', '$& {who} $1', 'a: b', 'wants to join your guild.', '獅子'])
      expect(pushInLang({ title: 'Guild Request', body: `${who} wants to join your guild.`, type: 'friend_request' }, 'es').body).toBe(`${who} quiere unirse a tu gremio.`);
    const names = ['Rose and Thorn', 'Kai'];
    expect(pushInLang({ title: 'Hunt Complete', body: `You and ${names.join(' and ')} brought down your S-rank quarry.`, type: 'coop_complete', names }, 'es').body)
      .toBe('Tú y Rose and Thorn y Kai vencieron a su presa de rango S.');
  });
  it('knows the messages that are built elsewhere', () => {
    const back = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id) => winBackCopy(id, 'Kai', 'S', 3));
    expect(new Set(back.map((n) => n.body)).size).toBe(3);   // all three variants
    const all = [
      { ...heraldPush('Kai', 1), type: 'awakened_summit' }, { ...heraldPush('Kai', 4), type: 'awakened_summit' }, { ...heraldPush('', 21), type: 'awakened_summit' },
      flameRiskNotif('Kai', 12), UPDATE_PUSH_NOTIF, winBackCopy('a', 'Kai', 'E', 0), ...back,
    ];
    for (const n of all) for (const l of LANGS) {
      const t = pushInLang({ ...n }, l);
      expect(t.title, n.title + ' ' + l).not.toBe(n.title); expect(t.body, n.body + ' ' + l).not.toBe(n.body);
      expect(t.title + t.body).not.toMatch(/\{\w+\}/);
    }
    expect(pushInLang({ ...heraldPush('Kai', 3), type: 'awakened_summit' }, 'fr').title).toBe('Le Troisième Éveillé');
  });
});

describe('notifyUser', () => {
  afterEach(() => vi.unstubAllGlobals());
  async function send(lang: string | null, noColumn = false): Promise<{ title: string; body: string; extra: unknown; queries: number }> {
    const { notifyUser } = await import('./apns');
    const key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', key.privateKey) as ArrayBuffer).toString('base64');
    let sent: { aps: { alert: { title: string; body: string } }; names?: unknown } | null = null, queries = 0;
    vi.stubGlobal('fetch', async (_u: string, init: { body: string }) => { sent = JSON.parse(init.body); return new Response('', { status: 200 }); });
    const env = {
      APNS_AUTH_KEY: `-----BEGIN PRIVATE KEY-----\n${der}\n-----END PRIVATE KEY-----`, APNS_KEY_ID: 'K', APPLE_TEAM_ID: 'T', APPLE_BUNDLE_ID: 'b',
      DB: { prepare: (sql: string) => ({ bind: () => ({
        all: async () => {
          queries++;
          if (noColumn && sql.includes('o.lang')) throw new Error('no such column: o.lang');
          return { results: [{ token: 'a'.repeat(64), environment: 'production', bundle_id: 'b', ...(noColumn ? {} : { lang }) }] };
        }, run: async () => ({}), first: async () => null }) }) },
    };
    await notifyUser(env as never, 'u1', { title: 'Guild Request', body: 'Kai wants to join your guild.', type: 'friend_request', names: ['Kai'] });
    expect(sent).not.toBeNull();
    return { ...sent!.aps.alert, extra: sent!.names, queries };
  }
  it('sends it in the hunter\'s language, in one query, and keeps the name list to itself', async () => {
    expect(await send('ja')).toEqual({ title: 'ギルド申請', body: 'Kaiがギルドへの参加を希望しています。', extra: undefined, queries: 1 });
  });
  it('still sends, in English, before migration 0091 or from an old app', async () => {
    expect((await send(null, true)).title).toBe('Guild Request');
    expect((await send(null)).title).toBe('Guild Request');
  });
});
