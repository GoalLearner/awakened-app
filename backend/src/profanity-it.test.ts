import { describe, it, expect } from 'vitest';
import { isProfaneIt } from './profanity-it';
import { textIsClean } from './handlers/board';

describe('the board reads Italian', () => {
  it.each(['che cazzo', 'CAZZOOOO', 'c4zzo!', 'merda, ho perso', 'm3rda', 'vaffanculo', 'vai a fare in culo', 'va a cagare', 'stronzo', 'str0nzo', 'sei un coglione', 'figlio di puttana', 'puttana', 'troia', 'minchia', 'porco dio', 'porcodio', 'dio cane', 'porca madonna', 'frocio', 'sporco negro', 'sei un ritardato', 'terrone', 'pompino', 'figa', 'sborra', 'stupro', 'suicidati', 'ammazzati', 'ti ammazzo', 'devi morire', 'spero che tu muoia', 'boss di merda', 'fottiti', 'sono incazzato', 'suca', 'un’inculata'])
    ('refuses %s', (t) => { expect(isProfaneIt(t)).toBe(true); expect(textIsClean(t)).toBe(false); });
  it.each(['Oggi ho fatto 8.000 passi!', 'il mio computer si è bloccato', 'una bella disputa', 'ottima reputazione', 'ho ucciso il boss', 'domani uccido il Lupo d’Acciaio', 'che schifo, ho perso', 'maledetto boss, è difficile', 'dannazione', 'che sfiga', 'qualcuno gioca in co-op?', 'ho perso la serie', 'che palle questo boss', 'ho scopato il pavimento', 'pasta con finocchio', 'il porco selvatico', 'un cane nel bosco', 'Dio che bello', 'le segrete del castello', 'salite 10 rampe di scale', 'scudo e spada', 'l’analisi dei passi', 'che figo questo drop', 'il culto del Re Vuoto', 'oculista', 'calcolo e calcoli', 'la cultura della gilda', 'il passero vola', 'peperoncino', 'Assassino in arrivo', 'il re dei negromanti', 'recupera il ritmo', 'morire e risorgere', 'il boss muore stasera', 'il cavallo di Troia', 'la guerra di Troia', 'un attacco ritardato', 'el dragón negro', 'la bestia dio un golpe', 'c’è una crepa nel muro', 'suona il corno', 'corno di raccolta', 'segnalato per molestie'])
    ('allows %s', (t) => { expect(isProfaneIt(t)).toBe(false); expect(textIsClean(t)).toBe(true); });
});
