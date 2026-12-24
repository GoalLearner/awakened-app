import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isProfaneJa } from './profanity-ja';
import { textIsClean, junkReason } from './handlers/board';

describe('W1592 — the board reads Japanese', () => {
  it.each(['死ね', '死ねよ雑魚', '死 ね', '死・ね', 'お前なんか氏ね', 'しね！！', 'お前を殺す', '殺すぞ', '自殺しろ', 'キチガイ', 'ガイジかよ', 'チョン公', 'ジャップは帰れ',
    'マンコ', 'ﾏﾝｺ', 'ま〇こ', 'チ○コ見せて', 'おちんちん、ちんこ', 'セックスしたい', 'レイプ', '巨乳好き', 'クソ野郎', 'クソ女', 'パパ活しよ', '黒んぼ', 'ナチス万歳', '頑張って！死ね'])('refuses %s', (t) => {
    expect(isProfaneJa(t)).toBe(true); expect(textIsClean(t)).toBe(false);
  });
  it.each(['ボスを殺した！', '次こそあのボスを殺す', 'まだ死ねない', 'ここでは死ねません', '死ねば終わり', '楽しみだしね', '明日もあるしね', 'シネマ', 'パチンコ', 'ぱちんこ', 'ロマンコメディ', 'ヒューマンコンディション',
    'ユニセックス', 'ガイジンの友達', '本土人', 'クソゲーじゃない、神ゲー', 'くそ、負けた', 'バカみたいに強い', '竜殺しの称号', 'ポルノグラフィティを聴きながら歩く', 'グレイプ', 'ナチュラル', 'アナログ', 'アナルイズ',
    '我慢これ大事', 'がまんこれだいじ', '覚醒した！', '影の軍勢が強すぎる', '100階の攻略法を教えてください', '一緒に共闘しませんか？', 'うちんこの犬', 'ファックス送った', 'こんにちは。', 'チョンボした', 'Hello everyone', ''])('allows %s', (t) => {
    expect(isProfaneJa(t)).toBe(false); expect(textIsClean(t)).toBe(true);
  });
  it('full-width English is read as English', () => { expect(textIsClean('ｆｕｃｋ you')).toBe(false); expect(textIsClean('お前fuckだな')).toBe(false); });
  it('a short Japanese reply is long enough; one word of nothing is not', () => {
    expect(['ありがとう', '参加します', '了解です'].map((t) => junkReason(t, 'body'))).toEqual([null, null, null]);
    expect(['うん', 'www', '！！！！！！！！', 'thanks'].map((t) => junkReason(t, 'body')?.code)).toEqual(['TOO_SHORT', 'TOO_SHORT', 'TOO_SHORT', 'TOO_SHORT']);
  });
  it('says nothing about any of the app’s own Japanese lines', () => {
    const src = readFileSync(join(__dirname, '../../lang/ja.js'), 'utf8');
    const lines = Object.values(JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1)) as Record<string, string>);
    expect(lines.length).toBeGreaterThan(5900);
    expect(lines.filter((l) => isProfaneJa(l))).toEqual([]);
  });
});
