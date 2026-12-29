import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isProfaneKo } from './profanity-ko';
import { textIsClean, junkReason } from './handlers/board';

describe('the board reads Korean', () => {
  it.each(['씨발', '시발', '아 시발 졌네', '씨 발', '시.발', '시 발', '씨1발', '씨발놈아', '씨팔', 'ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅄ', 'ㅈㄹ하네', '병신', '병 신', '병신아', '개새끼', '개 새 끼', '이 새끼가', '새끼야', '미친놈', '미친 새끼', '좆같네', '존나 어렵다', '지랄하지 마', '닥쳐',
    '느금마', '니애미', '니 에미', '엠창', '너 죽어라', '널 죽일거야', '나가 죽어', '자살해라', '뒈져라', '짱깨', '쪽바리', '깜둥이', '게이 새끼', '한남충', '섹스', '섹 스', '야동 추천', '강간', '창녀', '니보지', '보지', '자지', '히틀러 만세', '열심히 하자! 병신'])
    ('refuses %s', (t) => { expect(isProfaneKo(t)).toBe(true); expect(textIsClean(t)).toBe(false); });
  it.each(['보스를 죽였다', '다음엔 저 보스를 꼭 죽인다', '다시 발견했다', '다시 발로 뛰자', '서울역 시발점', '10시발 열차', '새끼 늑대의 두건', '이 새끼 늑대 귀엽다', '강철 늑대 새끼', '새끼손가락', '포기하지 말고 보지 않은 층까지', '아직 결과를 보지 못했어요', '자지 않고 걸었다', '일찍 자지 않으면 진다', '번개 보지 못함',
    '위기가 닥쳐온다', '졸라 어렵다', '바보같이 졌네', '감사합니다 ㄱㅅ', 'ㅋㅋㅋㅋ', 'ㅎㅇ', '죽어라 걸었다', '너 죽어도 포기하지 마', '시바견 산책', '10개년 계획', '이년 동안 걸었다', '재기해서 돌아왔다', '가방을 뒤져 봤다', '유니섹스 티셔츠', '각성했다!', '그림자 군대가 너무 세다', '100층 공략 좀 알려 주세요', '같이 협동하실 분?', '불꽃이 꺼졌어요', 'Hello everyone', ''])
    ('allows %s', (t) => { expect(isProfaneKo(t)).toBe(false); expect(textIsClean(t)).toBe(true); });
  it('a short Korean reply is long enough; one word of nothing is not', () => {
    expect(['감사합니다', '참가할게요', '알겠습니다'].map((t) => junkReason(t, 'body'))).toEqual([null, null, null]);
    expect(['네', 'ㅋㅋㅋ', '!!!!!!!!'].map((t) => junkReason(t, 'body')?.code)).toEqual(['TOO_SHORT', 'TOO_SHORT', 'TOO_SHORT']);
  });
});
