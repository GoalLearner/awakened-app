/**
 * profanity-it.ts — Italian for the Community board (owner 2026-12-30: "I want to fully translate the app in Italian").
 * Whole words only: computer, disputa, reputazione, analisi and Scopello all hold one. Mild or friendly words stay (cavolo, cacca,
 * scemo, idiota, stupido, dannato, maledetto, schifo, sfiga), and so do words with an everyday meaning (pisello, uccello, fico, figo,
 * finocchio the vegetable, scopa and scopare the floor, cane, maiale, porco, balle,
 * palle, tette, seghe the saws, crepa). Every filter reads every post, so words that are plain in Spanish or Portuguese (negro, dio) are
 * refused only inside an insult, and Troia the city is let through after "di" (cavallo di Troia).
 */
import { foldEs } from './profanity-es';

const WORDS = new RegExp('^(?:' + [
  // obscenities and insults
  'cazz(?:o|i|ata|ate|one|oni|uto|uta|eggiare|aro)', 'stracazzo', 'kazz[oi]', 'c4zz[oi]', 'minchi(?:a|e|one|oni|ata|ate)', 'merd(?:a|e|oso|osa|osi|ose|accia|ina)', 'smerd(?:are|ato|ata)', 'stronz(?:o|a|i|e|ata|ate|one|oni|etto|etta)', 'str0nz[oa]',
  'vaffa', 'vaff', 'vaffancul(?:o|i)', 'affanculo', 'fanculo', 'fancul[oi]', 'nculo', 'incul(?:are|ato|ata|ati|ate|arsi|ami)', 'cul(?:o|i|one|oni|attone|attoni)', 'coglion(?:e|i|a|azzo|ata|ate|cello)', 'rincoglionit[oaie]', 'cojon[ei]',
  'puttan(?:a|e|ella|elle|iere|ieri|ata|ate|one|oni)', 'putane?', 'troi(?:one|oni|etta|ata|ate)', 'mignott(?:a|e|one)', 'zoccol(?:a|e|etta)', 'baldracc(?:a|he)', 'bagasci(?:a|e)', 'sgualdrin(?:a|e)', 'bastard(?:o|a|i|e|one)', 'fottut(?:o|a|i|e|amente)', 'fott(?:ere|iti|itevi|ersi|e|ono)', 'sfanculare', 'incazz(?:are|ato|ata|ati|ate|arsi|o|a)', 'scassacazz[oi]', 'rompicazz[oi]', 'rompicoglioni', 'testadicazzo', 'facciadiculo', 'figliodiputtana', 'figlidiputtana', 'pezzodimerda', 'mortacci', 'mannaggialamadonna',
  // blasphemy, an insult to many readers there
  'porcodio', 'porcoddio', 'porkodio', 'diocane', 'dioporco', 'dioboia', 'porcamadonna', 'madonnaputtana', 'diocan', 'orcodio', 'diobestia',
  // sexual
  'fig(?:a|he|hetta|ona|one)', 'fregna', 'sorca', 'pompin(?:o|i|ara|are|aro)', 'bocchin(?:o|i|ara|aro)', 'segaiol[oi]', 'sborr(?:a|e|are|ata|ate|ato|o)', 'chiavat(?:a|e)', 'trombat(?:a|e|ona)', 'ditalin[oi]', 'bucchin[oi]', 'tettone', 'pornograf(?:ia|ico|ica)', 'porn[oi]', 'masturb(?:are|arsi|azione|ato|ata|atore)', 'stupr(?:o|i|are|ato|ata|atore|atori|ata)', 'pedofil(?:o|a|i|ia)', 'prostitut(?:a|e|o|i)', 'orgi[ae]', 'capezzol[oi]', 'scopam(?:i|ica|ico)',
  // slurs
  'froc(?:io|i|ia|etto|ione|ioni)', 'finocchiacci[oa]', 'ricchion(?:e|i)', 'recchion(?:e|i)', 'culattin[oi]', 'checc(?:a|he)', 'negracci[oa]', 'zingaracci[oa]', 'terron(?:e|i|a|cello)', 'polenton[ei]', 'marocchin(?:acci|accio)', 'mongoloid[ei]', 'mongolospastico', 'handicappat[oaie]', 'spastic[oaie]', 'lesbicacc(?:ia|e)', 'travon[ei]', 'giudeacc(?:io|i)', 'musogiall[oi]',
  // "die", said to a person
  'suicidati', 'ammazzati', 'ucciditi', 'impiccati',
].join('|') + ')$');
const PHRASES = /(?<!\bd[ie]\s)\btroi[ae]\b|\b(?:sporc|brutt|lurid)\w\s+negr[oaie]\b|\bnegr[oaie]\s+di\s+merda\b|\b(?:sei\s+(?:un\s+)?|che\s+|quel\s+)ritardat[oaie]\b|\b(?:porco|porca|cane|boia|maiale)\s+(?:d+io|d+io\s+cane|madonna|gesu|cristo)\b|\b(?:dio|madonna|gesu|cristo)\s+(?:porco|porca|cane|boia|bestia|maiale|maiala|puttana|merda|bastardo)\b|\bfigli[oai]?\s+di\s+(?:una?\s+)?(?:puttana|troia|mignotta|cagna)\b|\b(?:va|vai|vatte\w*|andate)\s+a\s+(?:fare?\s+in\s+cul\w*|cagare|farti\s+fottere)\b|\bin\s+culo\b|\bfare?\s+in\s+cul\w*|\bsuca(?:mi|melo)?\b|\bsucchia(?:mi|melo)\b|\bti\s+(?:ammazzo|uccido|stupro|scopo)\b|\bvi\s+(?:ammazzo|stupro)\b|\bspero\s+che\s+(?:tu\s+)?(?:muoia|muori|crepi)\b|\b(?:devi|dovresti)\s+(?:morire|crepare|ammazzarti|ucciderti)\b|\bmuori\s+(?:male|ammazzat\w)\b/;

/** Plain Italian that another language's list would refuse: the rally horn (Portuguese "corno"), harassment as a word. */
export function itEveryday(text: string): string {
  return text.replace(/\bmolesti[ae]\b/gi, 'noia').replace(/\b(il|del|al|dal|sul|un|suona|suonare|suonato)\s+corno\b/gi, '$1 suono').replace(/\bcorno\s+(?=di\s+(?:raccolta|guerra|caccia|battaglia)\b)/gi, 'suono ');
}

const LEET: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' };
/** True when one word is an Italian obscenity or slur. */
export function isProfaneItWord(token: string): boolean {
  const f = foldEs(token);
  if (!/[a-z]/.test(f)) return false;
  const plain = f.replace(/[^a-z]/g, ''), leet = f.replace(/[013457@$]/g, (c) => LEET[c] ?? c).replace(/[^a-z]/g, '');
  const tail = /['’]([^'’]+)$/.exec(f)?.[1]?.replace(/[^a-z]/g, '') ?? '';   // "un'inculata", "l'inculata"
  for (const w of [plain, leet, tail]) {
    if (WORDS.test(w) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1')) || WORDS.test(w.replace(/(.)\1{2,}/g, '$1$1'))) return true;   // "merdaaaa", "cazzzzo"
  }
  return false;
}
export function isProfaneIt(text: string): boolean {
  if (PHRASES.test(foldEs(text).replace(/\s+/g, ' '))) return true;
  return text.split(/[\s/.,;:!?()"“”«»…—-]+/).some((w) => !!w && isProfaneItWord(w));
}
