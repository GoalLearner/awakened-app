/**
 * profanity-ja.ts — W1592. Japanese for the Community board (owner 2026-12-23). profanity.ts reads a-z only, one word at a
 * time; Japanese has no spaces, so this looks through the whole post.
 *
 * It blocks slurs, sexual words, and "die" said to a person. It lets through what players say about a game: ボスを殺した,
 * まだ死ねない, クソゲー, バカ. Words that hide inside ordinary ones (パチンコ, ロマンコメディ, ユニセックス) must stand alone.
 */
const K = 'ァ-ヺー';
/** A katakana word only when no other katakana touches it. */
const alone = (words: string): RegExp => new RegExp('(?<![' + K + '])(?:' + words + ')(?![' + K + '])');

// what holds a blocked piece but is fine; taken out first
const BENIGN = /死ね(?:な[いくかけ]|る|ば|ま[すせ]|ず|ん|た[らい]?)|ガイジン|外人|(?:本|郷|風|国)土人/g;

const RULES: ReadonlyArray<RegExp> = [
  // "die", and threats
  /死ね|氏ね|タヒね|シネよ|自殺しろ|自害しろ|首(?:を)?吊れ|(?:お前|おまえ|てめ[えぇー]|貴様|あんた|君)(?:ら|たち)?(?:を|は|も)?(?:ぶっ)?(?:殺す|殺して|ころす)|(?:殺|ころ)すぞ/,
  // slurs
  /チョン公|チョンども|バカチョン|(?:糞|クソ)チョン|チャンコロ|支那人|シナ畜|黒んぼ|くろんぼ|クロンボ|土人|穢多|部落民|キチガイ|きちがい|気違い|気狂い|ガイジ|知恵遅れ|知的障害者?(?:か|かよ|め)/,
  alone('ニガー|ニグロ|ジャップ|オカマ|カタワ|ホモ野郎'),
  /(?:クソ|くそ|糞)(?:野郎|やろう|ヤロウ|女|おんな|ババア|ばばあ|ジジイ|じじい|ビッチ)/,
  // sexual
  alone('オ?マンコ|オ?チンコ|オ?チンポコ?|セックス|オナニー|フェラチオ?|レイプ|ポルノ|ペニス|クンニ|セフレ|ビッチ|ファック|ファッキン|ファックユー|ロリコン|ヤリマン|ヤリチン|デリヘル|ソープ嬢|オッパイ|パイズリ|アナル|ザーメン|ペドフィリア?'),
  /おまんこ|(?<![がひじいえう])まんこ|おちんこ|(?<![ぱうい])ちんこ(?!い)|ちんぽ(?!ん)|(?:ま|マ|チ|ち)[○〇◯●*×x](?:こ|コ|ぽ|ポ)|おっぱい|巨乳|爆乳|中出し|中だし|手コキ|淫乱|淫売|売春|援交|援助交際|パパ活|肉便器|性奴隷|強姦|輪姦|獣姦|死姦|近親相姦|児童ポルノ|勃起|射精|精液|陰茎|膣|自慰|乳首/,
  // hate
  /ハイルヒトラー|ハーケンクロイツ/,
  alone('ナチ|ナチス|ヒトラー'),
];
// the kana spelling is far too common inside sentences (だしね, 楽しみだしね): only when it is the whole post
const WHOLE = /^(?:しね|シネ|しねよ|しねや|ころす|コロス)+$/;

/** True when the text holds a Japanese word the board does not allow. */
export function isProfaneJa(text: string): boolean {
  // one shape for every letter (half-width katakana, full-width marks), then close up 死 ね / 死・ね. Sentence ends stay.
  const s = String(text || '').normalize('NFKC');
  if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)) return false;
  const tight = s.replace(/[ \t\u200b-\u200f\u2060\ufeff・･.\-_~'"/|]+/g, '');
  for (const form of tight === s ? [s] : [s, tight]) {
    const t = form.replace(BENIGN, '〓');
    if (RULES.some((r) => r.test(t))) return true;
  }
  return WHOLE.test(tight.replace(/[!?。、…wー\s]/g, ''));
}
