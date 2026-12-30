import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { textIsClean } from './handlers/board';

describe('W1593 — the board reads Spanish', () => {
  it.each(['puta', 'PUTA madre', 'hijo de puta', 'hijueputa', 'hijoputa', 'puuuta', 'put4', 'p u t a', 'mierda', 'qué mierda de juego', 'cabrón', '¡cabrones!', 'coño', 'pendejo', 'gilipollas', 'chinga tu madre', 'a la verga', 'malparido', 'gonorrea',
    'culiao', 'concha de tu madre', 'CTM', 'follar', 'maricón', 'jotos', 'sudaca', 'mátate', 'ojalá te mueras', 'eres subnormal', 'joder', 'bien/puto', 'violador', 'coon', 'coooon', 'fuk', 'piss'])('refuses %s', (t) => expect(textIsClean(t)).toBe(false));
  it.each(['voy con mi amigo', 'CON todo', '¿Cuántos pasos hoy?', 'cuánto falta para el piso 100', 'encuéntralo', 'la computadora', 'la reputación', 'una disputa', 'diputado', 'el año nuevo', 'hace un ano', 'un cono', 'la concha marina', 'coger el arma',
    'el follaje', 'violar las reglas', 'maté al jefe', 'voy a matar al Lobo de Acero', 'güey, qué difícil', 'pinche jefe', 'marica, lo logré', 'está chingón', 'el servidor va retrasado', 'una zorra blanca', 'la perra del vecino', 'el autobús de Jote', 'capuchón', 'mamá me ayudó',
    'fukuoka', 'é um conto', 'Je cours avec des amis', 'the cocoon', 'Finish it', 'I wish it'])('allows %s', (t) => expect(textIsClean(t)).toBe(true));
  it('says nothing about any of the app’s own Spanish, French, German, Japanese, Korean, Portuguese, Filipino or Italian lines', () => {
    for (const l of ['es', 'fr', 'de', 'ja', 'ko', 'pt', 'tl', 'it']) {
      const src = readFileSync(join(__dirname, '../../lang/' + l + '.js'), 'utf8');
      const lines = Object.values(JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1)) as Record<string, string>);
      expect(lines.length).toBeGreaterThan(5900);
      expect(lines.filter((x) => !textIsClean(x))).toEqual([]);
    }
  });
});
