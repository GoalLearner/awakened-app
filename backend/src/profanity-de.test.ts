import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { textIsClean } from './handlers/board';

describe('W1595 — the board reads German', () => {
  it.each(['Scheiße', 'scheisse', 'SCHEISSBOSS', 'so ein Scheiß', 'Arschloch', 'du Arsch', 'Hurensohn', 'Hurensöhne', 'Fotze', 'Wichser', 'wixxer', 'ficken', 'fick dich', 'verfickter Boss', 'Schlampe', 'Nutte', 'Missgeburt', 'Miststück', 'Miststueck', 'Schwuchtel', 'Neger', 'Kanake', 'Zigeuner', 'Spasti', 'Titten', 'halt die Fresse', 'halts Maul', 'leck mich', 'verpiss dich',
    'bring dich um', 'töte dich', 'häng dich auf', 'geh sterben', 'ich bring dich um', 'Heil Hitler', 'Judensau', 'bist du behindert', 'f1cken', 'Sch3isse', 'fiiiicken', 'F.i.c.k.e.n', 'f i c k', 'deine Mutter ist eine Hure', 'Scheiße/Boss', 'the niger'])
    ('refuses %s', (t) => expect(textIsClean(t)).toBe(false));
  it.each(['weniger Schritte als gestern', 'Einiger Jäger', 'ein sonniger Tag', 'das macht mehr oder weniger Sinn', 'wenigere Treppen', 'der Reiniger', 'einigermaßen gut', 'ein dickes Relikt', 'dicke Rüstung', 'zu dick', 'im Dickicht', 'Marsch durch Warschau', 'der Barsch', 'harsch', 'der Schwanz des Drachen', 'das Maul der Bestie', 'verdammt schwer', 'so ein Mist', 'Mein Bein ist behindert',
    'Ich habe den Boss getötet', 'wir töten den Boss', 'der Boss stirbt', 'Stirb, Boss!', 'die Mutter aller Bosse', 'die Glocke', 'der Klang', 'bring dich in Form', 'geh schlafen', 'eine Verzweigung', 'Wichtig: heute 8.000 Schritte', 'en transe', 'Raubtier', 'Analyse', 'huso horario', 'fickle weather', 'the March of the Titans'])
    ('allows %s', (t) => expect(textIsClean(t)).toBe(true));
  it('says nothing about any of the app’s own German lines', () => {
    const src = readFileSync(join(__dirname, '../../lang/de.js'), 'utf8');
    const lines = Object.values(JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1)) as Record<string, string>);
    expect(lines.length).toBeGreaterThan(5900);
    expect(lines.filter((x) => !textIsClean(x))).toEqual([]);
  });
});
