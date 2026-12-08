"""Contact sheets of floor 100's rig animations, for checking by eye (Rive CLI headless captures).

    py -3.12 tools/rive/fa_preview.py <out-dir> first_awakened_unbound formChange 0,40,70,82,96,110,126,140,150,200
    py -3.12 tools/rive/fa_preview.py <out-dir> first_awakened mv_arrowvolley 0,14,17,23,29,44
    py -3.12 tools/rive/fa_preview.py <out-dir> gatewarden mv_slash 0,14,20,32 stance=1,aim=1

Writes <out-dir>/<rig>-<anim>.png: one tile per frame number, labelled.
"""
import os
import subprocess
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
RIVE = os.path.expanduser('~/.rive/bin/rive.exe')


def main():
    out, cid, anim, frames = sys.argv[1], sys.argv[2], sys.argv[3], [int(v) for v in sys.argv[4].split(',')]
    # the capture project sits next to the rig (the CLI reads the layer files by a path relative to the project)
    proj = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'assets', 'rive-src', cid, '_preview', anim)
    sets = sys.argv[5] if len(sys.argv) > 5 else ''   # number inputs to start with (the Gatewarden: stance=1,aim=1,form=2)
    if sets:
        proj += '_' + sets.replace('=', '').replace(',', '_').replace('@', '')
    subprocess.run([sys.executable, os.path.join(HERE, 'build_rig.py'), cid, '--preview', anim, '--out', proj, '--set', sets], check=True, capture_output=True)
    shots, cmds, at = [], [], 0
    for f in frames:
        if f > at:
            cmds.append('advance %d' % (f - at)); at = f
        p = os.path.join(proj, 'f%03d.png' % f).replace('\\', '/')
        cmds.append('screenshot %s' % p); shots.append((f, p))
    cmds.append('quit')
    r = subprocess.run([RIVE, proj, '--commands'], input='\n'.join(cmds) + '\n', capture_output=True, text=True, timeout=300)
    if r.returncode:
        print(r.stdout[-2000:], r.stderr[-2000:]); sys.exit(1)
    tiles = []
    for f, p in shots:
        im = Image.open(p).convert('RGBA')
        bg = Image.new('RGBA', im.size, (34, 30, 44, 255)); bg.alpha_composite(im)
        d = ImageDraw.Draw(bg); d.text((8, 6), '%s f%d' % (anim, f), fill=(255, 255, 255, 255))
        tiles.append(bg.resize((300, 300)))
    cols = min(5, len(tiles)); rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new('RGB', (300 * cols, 300 * rows), (0, 0, 0))
    for i, t in enumerate(tiles):
        sheet.paste(t.convert('RGB'), ((i % cols) * 300, (i // cols) * 300))
    dst = os.path.join(out, '%s-%s%s.png' % (cid, anim, ('-' + sets.replace('=', '').replace(',', '_').replace('@', '')) if sets else ''))
    sheet.save(dst)
    print(dst)


if __name__ == '__main__':
    main()
