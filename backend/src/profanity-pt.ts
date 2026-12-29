/**
 * profanity-pt.ts — Brazilian Portuguese for the Community board (owner 2026-12-28: "I want Brazil Portuguese language to be
 * added"). Whole words only: computador, disputa and reputação all hold one. Mild or friendly words stay (droga,
 * bunda, saco, louco, trouxa, burro, idiota, desgraçado, maldito)), and so do words with an everyday meaning (pau, rola, pinto, gozar,
 * veado the deer, preto, macaco, cacete, vara, galinha, vaca, xana).
 */
import { foldEs } from './profanity-es';

const WORDS = new RegExp('^(?:' + [
  // obscenities and insults
  'put(?:a|as|o|os|inha|inhas|ona|aria|eiro|eiros)', 'fdps?', 'filh[oa]s?d[ae]puta', 'fdputa', 'pqp', 'putaquep[ao]riu', 'merd(?:a|as|inha|eiro)', 'bost(?:a|as|eiro)', 'caralh(?:o|os|ada|udo)', 'krl|krlh|crl|crlh', 'porras?', 'cuz(?:ao|inho|oes)', 'cuzud[oa]', 'fod(?:er|a|as|e|em|eu|ase|asse|ido|ida|idos|idas|endo|ao|ona)', 'foderam', 'fudid[oa]s?', 'fud(?:er|eu|endo|e)', 'phoda', 'vsf|vtnc|vtmnc|tnc|tmnc|vaitomarnocu|tomarnocu', 'arrombad[oa]s?', 'babacas?', 'escrot[oa]s?', 'corn[oa]s?', 'cornud[oa]s?', 'vadias?',
  // sexual
  'bucet(?:a|as|uda|inha)', 'xoxot(?:a|as|inha)', 'xerec(?:a|as|uda)', 'piroc(?:a|as|ao|uda|udo)', 'punhet(?:a|as|eiro|eira|ar|ando)', 'boquet(?:e|es|eira|eiro)', 'siririca', 'pornos?', 'pornografia', 'masturb(?:ar|acao|ando|ador)', 'estupr(?:o|ar|ador|adores|ada|ei|ou)', 'pedofil(?:o|os|ia)', 'prostitut[oa]s?', 'suruba', 'peitud[oa]s?', 'tes(?:ao|uda|udo)',
  // slurs
  'viad(?:o|os|inho|inhos|agem|ao)', 'bich(?:ona|onas)', 'boiol(?:a|as)', 'baitol(?:a|as)', 'sapatao', 'traveco', 'crioul[oa]s?', 'mongol(?:oide|oides)', 'retardad[oa]s?', 
  // "die", said to a person
  'suicidese', 'sematem',
].join('|') + ')$');
const PHRASES = /\bfilh[oa]s?\s+d[aeou]\s+(?:uma?\s+)?(?:puta|egua|rapariga)\b|\btomar?\s+no\s+(?:cu|rabo|olho\s+do\s+cu)\b|\b(?:seu|teu|no|do|meu|dar\s+o|da\s+o)\s+cu\b|\bchup[ae]r?\s+(?:meu|minha|o\s+meu|a\s+minha)\s+(?:pau|rola|pinto|piroca)\b|\bse\s+mate\b(?!\s+(?:al?|a\s+el)\b)|\bvai\s+se\s+matar\b|\bvou\s+(?:te|voce|vc)\s+(?:matar|estuprar)\b|\btomara\s+que\s+(?:voce|vc|tu)\s+morra\b/;

const LEET: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
/** True when one word is a Portuguese obscenity or slur. */
export function isProfanePtWord(token: string): boolean {
  const f = foldEs(token);
  if (!/[a-z]/.test(f)) return false;
  const plain = f.replace(/[^a-z]/g, ''), leet = f.replace(/[013457@$]/g, (c) => LEET[c] ?? c).replace(/[^a-z]/g, '');
  for (const w of [plain, leet]) {
    if (WORDS.test(w) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1')) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1$1'))) return true;   // "merdaaaa", "porrrra"
  }
  return false;
}
export function isProfanePt(text: string): boolean {
  if (PHRASES.test(foldEs(text).replace(/\s+/g, ' '))) return true;
  return text.split(/[\s/.,;:!?()"“”…—-]+/).some((w) => !!w && isProfanePtWord(w));
}
