/**
 * profanity-ko.ts — Korean for the Community board (owner 2026-12-28: "I want to fully translate this app into korean").
 *
 * Korean joins its small words on and leaves gaps between the rest, so this reads the post as written, not with the gaps closed:
 * "다시 발견" (found again) and "이 새끼 늑대" (this wolf pup) would each turn into a swear word. It lets through what players say
 * about a game (보스를 죽였다, 졸라 어렵다, 바보), and 보지 / 자지, which are mostly "see" and "sleep" ("자지 않고").
 */
const H = '가-힣';
// what holds a blocked piece but is fine; taken out first
const BENIGN = new RegExp([
  '시발(?:점|역|자|택시)', '새끼(?:손가락|발가락|줄|발톱)', '새끼\\s*(?:늑대|고양이|강아지|곰|호랑이|사자|용|새|돼지|양|염소|거북|여우|오리|동물|드래곤)',
  '(?:늑대|고양이|호랑이|사자|용|드래곤|여우|동물)(?:의)?\\s*새끼', '닥쳐(?:오|올|온|왔|옵)', '유니섹스',
].join('|'), 'g');

const RULES: ReadonlyArray<RegExp> = [
  // obscenities and insults
  /씨\s?1?발|씨1?팔|씨바|쓰발|쉬발|(?<![\d다역혹])시1?발|(?<![\d가-힣])시팔|[ㅅㅆ]ㅂ|ㅂㅅ|ㅄ|ㅈㄹ|ㅈㄴ|[ㄱㅆ]?ㅅㄲ|ㄴㄱㅁ/,
  /병\s?신|븅신|빙신|좆|좃같|존나|존내|조까|지랄|염병할|엿\s?먹어|닥쳐|썅|쌍[년놈]|걸레년|미친\s?(?:놈|년|새끼)|이년아|이놈새끼/,
  /(?:개|씹|씨발|병신|미친|호로|후레|썩을|한심한)\s?새끼|(?<![가-힣])(?:이|저|그)\s?새끼|새끼(?:야|들아|네)|개\s?쉐[이리]|개쓰레기같은|개객기/,
  /느금마|느그\s?(?:엄마|애미|어미)|니\s?애[미비]|니\s?에미|니미럴|니미씨|엠창|엄창|애미\s?(?:뒤|없)|애비\s?없/,
  // "die", and threats, said to a person
  /뒈져|뒈질|나가\s?(?:죽어|뒤져)|뒤져\s?(?:라|버려)|자살\s?(?:해라|하라|해\s?줘|추천)|목\s?매달아/,
  /(?<![가-힣])(?:너|니|널|네놈|니놈|너희)(?:를|은|는|도|가)?\s?(?:꼭|진짜|그냥)?\s?(?:죽인다|죽일|죽여|죽어라|죽어버려|강간)/,
  // slurs
  /짱깨|짱개|짱꼴라|쪽바리|쪽발이|깜둥이|검둥이|똥꼬충|(?:게이|호모|장애|애자)\s?새끼|정신병자|맘충|한남충|김치녀|된장녀|틀딱|급식충|일베충|병신년/,
  // sexual
  /섹\s?스|쎅스|섹파|야동|야설|포르노|오르가[즘슴]|딸딸이|딸쳤|대딸|강간|윤간|성폭행|성추행|성노예|창녀|창놈|매춘|성매매|원조교제|조건만남|몸캠|후장|젖탱이|빨통|슴가|발기부전|정액받이|로리콘/,
  /(?<!번)[개니]\s?보지(?!\s?(?:않|마|말|못))|보지(?:년|새끼|빨|털|구멍)|봊|보짓물|개자지|자지(?:빨|털)|자위(?:행위|하는|해)|펠라치오/,
  // hate
  /히틀러|나치\s?만세/,
];
// alone they can only be the noun
const WHOLE = /^(?:보지|자지|잠지|새끼|죽어|뒤져)+$/;

/** True when the text holds a Korean word the board does not allow. */
export function isProfaneKo(text: string): boolean {
  let s = String(text || '').normalize('NFC');   // not NFKC: it takes ㅅㅂ apart
  if (!/[ㄱ-ㅎ가-힣]/.test(s)) return false;
  // "시.발", "병-신", "개 새 끼": marks inside a word go, and letters set one by one are a word
  s = s.replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(new RegExp('([ㄱ-ㅎ' + H + '])[.·・*_~^\\-/|]+(?=[ㄱ-ㅎ' + H + '])', 'g'), '$1')
    .replace(new RegExp('(?<![ㄱ-ㅎ' + H + '])(?:[ㄱ-ㅎ' + H + '] ){1,}[ㄱ-ㅎ' + H + '](?![ㄱ-ㅎ' + H + '])', 'g'), (m) => m.replace(/ /g, ''));
  const t = s.replace(BENIGN, '〓');
  return RULES.some((r) => r.test(t)) || WHOLE.test(t.replace(/[^가-힣]/g, ''));
}
