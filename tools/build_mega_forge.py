"""W1636 - pictures and outlines for the Mega-Rare forging (lib/megaForge.js), from the mythics' 3D turns (assets/relics3d/<id>.webp).
<id>-hot.webp: the item white-hot and cooling, side by side, cut out. <id>-turn.webp: one full turn, 6 x 6. The outlines go into the lib."""
import json, re, random
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
D = 'assets/relics3d/'
IDS = ['nightfall_blade', 'sunbreaker_mantle', 'vigil_bow', 'signet_of_the_second_awakened', 'gatewarden_helm', 'boots_of_the_sixty_day_march']
PAIR = {'boots_of_the_sixty_day_march'}   # two pieces of dark leather: no holes in the metal, a pour for each
def one(i):
    lo, hi = 600, 0
    im = Image.open(D + i + '.webp'); sheet = Image.new('RGB', (6 * 384, 6 * 384))
    for k in range(36):
        im.seek(round(k * 240 / 36)); c = np.where((np.asarray(im.convert('RGB')).max(2) > 60).sum(0) > 2)[0]; lo, hi = min(lo, c.min()), max(hi, c.max()); sheet.paste(im.convert('RGB').resize((384, 384), Image.LANCZOS), (k % 6 * 384, k // 6 * 384))
    sheet.save(D + i + '-turn.webp', quality=78, method=6)
    im.seek(0); a = np.asarray(im.convert('RGB')).astype(float)
    m = np.clip((a.max(2) - 26) / 40, 0, 1)
    M = Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.MinFilter(11))
    m = np.asarray(M) / 255.
    if i in PAIR:
        solid = Image.fromarray(((np.pad(m, 1) > .35) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(9)); ImageDraw.floodfill(solid, (0, 0), 128)   # 128 = outside
        inside = Image.fromarray(((np.asarray(solid) != 128) * 255).astype('uint8')).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(1))
        m = np.maximum(m, np.asarray(inside)[1:-1, 1:-1] / 255.)
    l = np.clip((a @ [.3, .55, .35]) / 255 * 1.5, 0, 1) ** .75
    hot = np.dstack([l * 0 + 255, 105 + 150 * l, 22 + 215 * l * l]); dull = np.dstack([70 + 185 * l, 8 + 100 * l * l, 2 + 22 * l * l])
    out = np.zeros((600, 1200, 4)); out[:, :600, :3] = hot; out[:, 600:, :3] = dull; out[:, :600, 3] = out[:, 600:, 3] = m * 255
    Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(D + i + '-hot.webp', quality=82, method=6)
    ys, xs = np.where(m > .8); bb = [xs.min() / 600, ys.min() / 600, xs.max() / 600, ys.max() / 600]
    bb[0], bb[2] = min(bb[0], lo / 600), max(bb[2], hi / 600)   # as wide as it gets while it turns
    r = random.Random(7); pts = [(round(xs[k] / 600, 3), round(ys[k] / 600, 3)) for k in (r.randrange(len(xs)) for _ in range(90))]
    mid = []
    for q in range(17):
        y = bb[1] + (bb[3] - bb[1]) * q / 16; s = xs[abs(ys - y * 600) < 6]; mid.append(round(float(np.median(s)) / 600, 3) if len(s) else .5)
    if i in PAIR:   # each piece's own middle, top to bottom
        sides = [[], []]
        for q in range(17):
            y = int((bb[1] + (bb[3] - bb[1]) * q / 16) * 600); row = np.where((m[max(0, y - 6):y + 6] > .8).any(0))[0]
            runs = [r for r in np.split(row, np.where(np.diff(row) > 4)[0] + 1) if len(r) > 12]
            for k, r in enumerate((runs[0], runs[-1]) if len(runs) > 1 else ()): sides[k].append((q, float(r.mean()) / 600))
        full = [[round(float(np.interp(q, [p[0] for p in s], [p[1] for p in s])), 3) for q in range(17)] for s in sides]
        return i, dict(bb=[round(float(v), 3) for v in bb], mid=full[1], mid2=full[0], pts=pts)
    return i, dict(bb=[round(float(v), 3) for v in bb], mid=mid, pts=pts)
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex: got = dict(ex.map(one, IDS))
    p = 'lib/megaForge.js'; s = open(p, encoding='utf-8').read()
    s = re.sub(r'/\* shapes \*/.*?/\* end \*/', lambda _: '/* shapes */' + json.dumps(got, separators=(',', ':')) + '/* end */', s, flags=re.S)
    open(p, 'w', encoding='utf-8', newline='\n').write(s)
