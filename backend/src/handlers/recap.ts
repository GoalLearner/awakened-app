// W1697 — the Monday recap is written on the phone now; DeepSeek is gone (owner 2026-12-30).
// Versions before 4.0.15 still ask here, and show their own sentence when there is no text.
// POST /v1/recap/text → 200 { ok: true, text: null, source: 'none' }

import { jsonOk } from '../lib/responses';

export function handleRecapText(): Response {
  return jsonOk({ ok: true, text: null, source: 'none' });
}
