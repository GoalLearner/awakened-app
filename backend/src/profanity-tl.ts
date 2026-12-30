/**
 * profanity-tl.ts — Filipino for the Community board. Whole words only: gagawin, gagamba and puting all hold one. Mild or friendly
 * words stay (bobo, tanga, bwisit, leche, hayop, loko, pucha, bakla), and so do words with an everyday meaning in another language
 * the app speaks (titi, puke, kiki).
 */
import { foldEs } from './profanity-es';

const WORDS = new RegExp('^(?:' + [
  // obscenities and insults
  '(?:mga)?(?:putang?|potang?|put|tang|tng|ptang)(?:ina|inang|inamo|inaka|inanyo|inamoka)', 'putangi+na', 'ptngina|tngina(?:mo)?|pukinginamo|pukinangina', '(?:am|ham)puta', 'gag[oa](?:ng|han)?', 'kagaguhan|ginago|gaguhin', 'ulol|olol', 'tarantad[oa](?:ng)?', 'punyeta(?:ng)?', 'kupal(?:in)?', 'pak(?:yu|shet|syet)', 'hinayupak', 'ungas',
  // sexual
  'kant(?:ot|utan|utin|otan|otin|otero|utero)|kinantot|nakikipagkantutan', 'hindot|hindutan|hinindot', 'iyot|iyutan|inyot', 'jakol(?:in)?|nagjajakol|magjakol', 'nagsasalsal|magsalsal|salsal', 'burat', 'tite', 'puki|pukeng?ina', 'pekpek|pepek', 'chupain|tsupa(?:in)?|chinupa', 'pokpok', 'libog|malibog|nalilibugan', 'gahasa(?:in)?|ginahasa|manggagahasa',
].join('|') + ')$');
const PHRASES = /\b(?:putang?|potang?|tang|puking?|pukeng?)\s*(?:ng\s+)?ina\b|\banak\s+(?:ka\s+)?ng\s+(?:puta|pokpok)\b|\b(?:pa)?patayin\s+(?:kita|kayo)\b|\bmagpakamatay\s+(?:ka|kayo)\b|\bmamatay\s+(?:ka|kayo)\s+(?:na|sana)\b|\bsana\s+mamatay\s+(?:ka|kayo)\b|\b(?:titi|puke)\s+(?:ko|mo)\b/;

const LEET: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
/** True when one word is a Filipino obscenity. */
export function isProfaneTlWord(token: string): boolean {
  const f = foldEs(token);
  if (!/[a-z]/.test(f)) return false;
  const plain = f.replace(/[^a-z]/g, ''), leet = f.replace(/[013457@$]/g, (c) => LEET[c] ?? c).replace(/[^a-z]/g, '');
  for (const w of [plain, leet]) if (WORDS.test(w) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1'))) return true;   // "gagoooo"
  return false;
}
export function isProfaneTl(text: string): boolean {
  if (PHRASES.test(foldEs(text).replace(/\s+/g, ' '))) return true;
  return text.split(/[\s/.,;:!?()"“”…—-]+/).some((w) => !!w && isProfaneTlWord(w));
}
