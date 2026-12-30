import { describe, expect, it } from 'vitest';
import { handleRecapText } from './recap';

describe('POST /v1/recap/text (W1697)', () => {
  it('answers an old app with no text, so it shows its own sentence', async () => {
    const r = handleRecapText();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, text: null, source: 'none' });
  });
});
