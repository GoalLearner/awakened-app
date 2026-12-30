import { describe, it, expect } from 'vitest';
import { isProfaneTl } from './profanity-tl';
import { textIsClean } from './handlers/board';

describe('the board reads Filipino', () => {
  it.each(['putangina', 'putang ina mo', 'PUTANGINA!', 'tangina naman', 'tang ina', 'potangina', 'tanginamo', 'gago ka', 'gagoooo', 'g4go', 'ang gagong boss', 'ulol', 'tarantado', 'punyeta', 'kupal ka', 'pakyu', 'kantot', 'hindot', 'jakol', 'burat', 'pekpek', 'pokpok', 'anak ng puta', 'papatayin kita', 'magpakamatay ka na', 'mamatay ka na', 'amputa'])
    ('refuses %s', (t) => { expect(isProfaneTl(t)).toBe(true); expect(textIsClean(t)).toBe(false); });
  it.each(['Kumusta kayong lahat!', 'Naka-8,000 hakbang ako ngayon', 'Paano talunin ang boss na ito?', 'papatayin ko ang Steel Wolf', 'patayin ang ilaw', 'gagawin ko bukas', 'nagawa ko na', 'may gagamba sa tore', 'puting kabayo', 'putik sa daan', 'ang bobo ko, nakalimutan ko', 'bwisit, talo na naman', 'ang tanga ko', 'hayop sa lakas ang boss', 'loko loko', 'sino ang gustong sumali sa co-op?', 'salamat sa tulong mo', 'mamatay ang apoy sa hatinggabi', 'maglakad tayo sa kanto', 'umakyat ako ng 10 hagdan', 'ang ina ko ay naglalakad din', 'kasama ko ang nanay ko', 'magandang umaga', 'natalo ko rin sa wakas', 'may titi monkey sa zoo', 'Pinoy pride!', 'ingat kayo palagi', 'sandata at depensa', 'tatakbo ako bukas'])
    ('allows %s', (t) => { expect(isProfaneTl(t)).toBe(false); expect(textIsClean(t)).toBe(true); });
});
