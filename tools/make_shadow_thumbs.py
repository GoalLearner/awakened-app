# W1586: the Shadow Army list's small pictures (40 css px at 3x), so a phone never decodes the full paintings for them.
# usage: python tools/make_shadow_thumbs.py
import glob, os
from PIL import Image, ImageOps
S = 132
for f in sorted(glob.glob('assets/bosses/the-*.webp') + glob.glob('assets/bosses/erebus-*.webp')):
    n = os.path.basename(f)
    if n.endswith('-summons.webp'): continue
    im = Image.open(f).convert('RGBA')
    ImageOps.fit(im, (S, S), Image.LANCZOS, centering=(.5, 0 if 'horizon' in n else .5)).save('assets/bosses/sh-' + n, 'WEBP', quality=84)
# a boss whose portrait has not landed wears its gate's art (getBossArtPath)
for r in 'edcbas':
    im = Image.open(f'assets/gates/gate-{r}-rank.png').convert('RGBA')
    ImageOps.fit(im, (S, S), Image.LANCZOS).save(f'assets/bosses/sh-gate-{r}-rank.webp', 'WEBP', quality=84)
g = ImageOps.contain(Image.open('assets/arena/boss_g1b.webp').convert('RGBA'), (S, S), Image.LANCZOS)
g.save('assets/bosses/sh-gatewarden.webp', 'WEBP', quality=88)
