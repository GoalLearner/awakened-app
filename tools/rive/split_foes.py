"""The Ascent's foes: the layers of each one's rig, cut from its picture for build_rig.py (rigs in foe_rigs.py).

    py -3.12 tools/rive/split_foes.py              (every foe below)
    py -3.12 tools/rive/split_foes.py foe_trickster

Each foe is one picture (assets/arena/<id>.webp), cut into what moves:
  * body: everything not claimed by a part. It bends at the hips (a mesh on the legs and spine bones), so the parts
    cut out of it are painted back in underneath (close_holes, from split_gw.py): an arm that swings shows cloth
    or armour behind it, not the stage
  * head, the two arms (near = the one toward the hunter, on the left; far = on the right), the weapons each arm
    holds, a cape or coat tail, and what else a foe has (the Sentinel's shield, the Trickster's raised leg)
The artboard is the picture itself, so the rig stands exactly where the picture stood.

Batch A (the floors between the bosses): foe_aggressor (Strength), foe_sentinel (Sentinel), foe_trickster (Trickster).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import split_layers as SL   # noqa: E402
from split_gw import close_holes   # noqa: E402

ROOT = SL.ROOT


def stroke(pts, w):
    """a thin curved part (a blade) as a polygon: the polyline pts, w px wide"""
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        a = pts[max(0, i - 1)]; b = pts[min(len(pts) - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = max(1e-6, (dx * dx + dy * dy) ** 0.5)
        nx, ny = -dy / L * w / 2, dx / L * w / 2
        left.append((x + nx, y + ny)); right.append((x - nx, y - ny))
    return left + right[::-1]


def grow(pts, n):
    """a convex outline pushed out n px from its centre (a rim's last pixels must not stay behind on the body)"""
    cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
    out = []
    for x, y in pts:
        dx, dy = x - cx, y - cy
        L = max(1e-6, (dx * dx + dy * dy) ** 0.5)
        out.append((x + dx / L * n, y + dy / L * n))
    return out


FOES = {
    # a hooded swordsman, a curved blade in each hand, a red sash streaming to the right
    'foe_aggressor': dict(
        parts={
            'sword_n': stroke([(160, 418), (146, 466), (128, 516), (104, 566), (74, 608), (38, 638), (0, 658)], 32),
            'arm_n': [(176, 168), (224, 176), (224, 236), (208, 298), (194, 350), (190, 398), (180, 428), (146, 424), (146, 388), (160, 330), (170, 262)],
            'sword_f': stroke([(420, 428), (432, 470), (440, 530), (442, 600), (436, 660), (428, 692)], 18),
            'arm_f': [(340, 188), (386, 204), (412, 250), (430, 300), (442, 360), (448, 420), (448, 448), (402, 450), (396, 410), (392, 352), (376, 300), (350, 262)],
            'head': [(182, 8), (286, 0), (302, 60), (300, 126), (276, 160), (240, 174), (200, 162), (182, 122), (176, 60)],
            'cape': [(372, 236), (420, 238), (472, 278), (518, 328), (550, 398), (554, 470), (520, 540), (532, 618), (562, 680), (562, 752),
                     (500, 732), (440, 690), (398, 640), (374, 560), (360, 450), (358, 330)],
        },
        priority=['sword_n', 'arm_n', 'sword_f', 'arm_f', 'head', 'cape'],
        fill=['arm_n', 'arm_f', 'sword_f', 'head'],
        pivot={'sword_n': (165, 405), 'arm_n': (200, 185), 'sword_f': (424, 428), 'arm_f': (366, 205), 'head': (242, 170), 'cape': (380, 258), 'body': (262, 470)},
    ),
    # a knight in blue and gold: a great round shield on his far arm, a sword at his hip
    'foe_sentinel': dict(
        parts={
            'shield': grow([(318, 326), (382, 324), (434, 346), (474, 392), (500, 450), (506, 522), (498, 592), (474, 646), (434, 692), (384, 716),
                       (318, 720), (266, 704), (230, 668), (210, 612), (204, 540), (210, 470), (232, 410), (268, 360)], 12),
            'arm_f': [(318, 160), (372, 150), (420, 200), (438, 262), (428, 300), (380, 312), (330, 316), (282, 312), (262, 292), (282, 274), (330, 262), (352, 236), (330, 200)],
            'head': [(168, 2), (240, 0), (292, 22), (298, 90), (276, 134), (218, 146), (178, 124), (162, 60)],
        },
        priority=['arm_f', 'shield', 'head'],
        fill=['shield', 'arm_f', 'head'],
        pivot={'shield': (356, 522), 'arm_f': (380, 200), 'head': (230, 140), 'body': (232, 430)},
    ),
    # a hooded skirmisher in mid-leap: daggers in the near hand, violet fire in the far one, one knee drawn up
    'foe_trickster': dict(
        parts={
            'arm_n': [(0, 130), (112, 140), (160, 190), (204, 204), (244, 196), (254, 246), (206, 250), (160, 238), (124, 226), (98, 222), (52, 284), (20, 280), (40, 214), (0, 214)],
            'arm_f': [(392, 196), (432, 212), (470, 238), (512, 220), (566, 244), (572, 330), (582, 380), (582, 420), (552, 470), (516, 452), (490, 400),
                      (470, 348), (448, 302), (418, 272), (396, 250)],
            'head': [(262, 8), (352, 2), (368, 60), (362, 122), (332, 152), (290, 152), (266, 112), (258, 50)],
            'leg_n': [(146, 538), (214, 552), (258, 596), (300, 616), (298, 702), (272, 728), (252, 692), (232, 642), (192, 612), (156, 582)],
            'coat': [(404, 380), (470, 446), (540, 528), (582, 598), (582, 684), (522, 732), (470, 722), (430, 642), (402, 520)],
        },
        priority=['arm_n', 'arm_f', 'head', 'leg_n', 'coat'],
        fill=['arm_n', 'arm_f', 'head', 'leg_n'],
        pivot={'arm_n': (240, 215), 'arm_f': (400, 215), 'head': (312, 150), 'leg_n': (210, 560), 'coat': (410, 400), 'body': (330, 470)},
    ),
}


def cut(cid):
    cfg = FOES[cid]
    D = os.path.join(SL.OUT, cid)
    os.makedirs(D, exist_ok=True)
    src_rel = 'assets/arena/%s.webp' % cid
    W, H = Image.open(os.path.join(ROOT, src_rel)).size
    names = cfg['priority'] + ['body']
    parts = dict(cfg['parts'], body=[(0, 0), (W - 1, 0), (W - 1, H - 1), (0, H - 1)])
    SL.split(cid + '/_cut', {
        'src': src_rel, 'parts': parts, 'priority': names, 'fill': {'body': cfg['fill']}, 'pivot': cfg['pivot'],
        'parent': {k: None for k in names},
    }, False)
    sd = os.path.join(D, '_cut')
    lay = json.load(open(os.path.join(sd, 'layout.json')))
    layout = {'character': cid, 'source': src_rel, 'size': [W, H], 'order_back_to_front': [], 'layers': {}}
    for n in lay['order_back_to_front']:
        arr = np.array(Image.open(os.path.join(sd, n + '.png')).convert('RGBA'))
        Image.fromarray(arr).save(os.path.join(D, n + '.png'), optimize=True)
        if n == 'body':
            close_holes(os.path.join(D, n + '.png'), 31)
        layout['layers'][n] = dict(lay['layers'][n], file=n + '.png')
        layout['order_back_to_front'].append(n)
    with open(os.path.join(D, 'layout.json'), 'w') as f:
        json.dump(layout, f, indent=2)
    print('[%s]' % cid, len(layout['layers']), 'layers:', ' '.join(layout['order_back_to_front']))


if __name__ == '__main__':
    for c in (sys.argv[1:] or list(FOES)):
        cut(c)
