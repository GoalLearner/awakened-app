// frames.mjs — render frames.html (App Store frames v2: boss art, a bigger phone, a lifted piece of the real screen)
// and write them at the three iPhone sizes App Store Connect asks for.
//   node marketing/aso-4.1/frames.mjs
//     -> out/frames/<nn>.png            1320×2868 (6.9")
//        out/frames/6.5-inch/<nn>.png   1284×2778
//        out/frames/6.3-inch/<nn>.png   1206×2622
//        out/frames/strip-preview.jpg
// 2026-12-04: owner "The screenshots need to be more captivating and enhanced .. it doesn't sell."
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const LANG = process.env.AWLANG || 'ja';
const IPAD = process.argv.includes('--ipad');   // node marketing/aso-4.1/frames.mjs --ipad -> out/frames/ipad-13/<nn>.png 2064×2752
const OUT = IPAD ? join(HERE, 'out', LANG, 'ipad-13') : join(HERE, 'out', LANG);
const FW = IPAD ? 2064 : 1320, FH = IPAD ? 2752 : 2868;
const PORT = Number(process.env.PORT || 8093);
const SIZES = IPAD ? [] : [['6.5-inch', 1284, 2778], ['6.3-inch', 1206, 2622]];
const sharp = createRequire(import.meta.url)(join(ROOT, 'node_modules', 'sharp'));

async function main() {
  for (const d of [OUT].concat(SIZES.map((s) => join(OUT, s[0])))) mkdirSync(d, { recursive: true });
  const server = spawn(process.execPath, [join(ROOT, 'serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 900));
  let browser;
  for (const channel of ['msedge', 'chrome', undefined]) {
    try { browser = await chromium.launch({ channel, headless: true }); break; } catch (_) { /* next */ }
  }
  try {
    const page = await browser.newPage({ viewport: { width: FW * 7, height: FH }, deviceScaleFactor: 1 });
    await page.goto(`http://localhost:${PORT}/marketing/aso-4.2/frames.html?lang=${LANG}${IPAD ? '&ipad' : ''}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => window.FRAME_COUNT);
    for (let i = 0; i < n; i++) {
      const file = `${String(i + 1).padStart(2, '0')}.png`;
      const full = join(OUT, file);
      await page.screenshot({ path: full, clip: { x: i * FW, y: 0, width: FW, height: FH } });
      for (const [dir, w, h] of SIZES) await sharp(full).resize(w, h, { fit: 'fill' }).png().toFile(join(OUT, dir, file));
      console.log('saved out/frames/' + file + ' (+ 6.5 and 6.3)');
    }
    await page.screenshot({ path: join(OUT, 'strip-preview.jpg'), type: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: FW * n, height: FH } });
  } finally {
    await browser.close();
    server.kill();
  }
}
main().catch((e) => { console.error('FRAMES FAILED:', e); process.exit(1); });
