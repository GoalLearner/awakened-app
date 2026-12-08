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

import cv2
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


# Batches B and C: the bosses of floors 10 to 90 (assets/arena/boss_N.webp; the rig id is the picture's name)
BOSSES = {
    # a knight with a red war banner on its pole in his near hand, a sword low in his far hand
    'boss_10': dict(
        parts={
            'sword_f': stroke([(398, 462), (430, 525), (470, 600), (505, 665), (542, 716)], 18),
            'arm_f': [(385, 250), (420, 258), (434, 300), (430, 340), (432, 400), (437, 440), (434, 476), (400, 484), (380, 462), (378, 420), (383, 380), (378, 330), (370, 290)],
            'head': [(236, 72), (258, 36), (298, 24), (340, 38), (364, 88), (358, 122), (334, 142), (320, 162), (282, 168), (254, 152), (236, 112)],
            'banner': [(76, 0), (104, 0), (110, 86), (150, 92), (205, 116), (208, 250), (190, 330), (162, 362), (136, 352), (128, 420), (112, 470), (102, 560),
                       (98, 618), (80, 606), (64, 520), (52, 420), (46, 300), (48, 180), (42, 98), (72, 88)],
            'pole': stroke([(124, 340), (150, 500), (176, 700), (198, 866)], 14),
        },
        priority=['sword_f', 'arm_f', 'head', 'banner', 'pole'],
        fill=['arm_f', 'head', 'banner'],
        erase=['sword_f', 'pole'],
        pivot={'sword_f': (405, 455), 'arm_f': (395, 255), 'head': (300, 160), 'banner': (118, 318), 'pole': (118, 318), 'body': (300, 500)},
    ),
    # a pale knight behind a great see-through shield, one hand lit blue, a cloak streaming behind
    'boss_20': dict(
        parts={
            'hand': [(262, 262), (300, 255), (335, 268), (345, 290), (330, 320), (300, 330), (278, 318), (262, 295)],
            'shield': [(95, 120), (150, 88), (200, 100), (250, 140), (292, 180), (290, 260), (275, 330), (258, 420), (240, 520), (215, 610), (180, 670),
                       (140, 700), (115, 690), (100, 600), (92, 480), (90, 330), (92, 200)],
            'head': [(255, 40), (275, 18), (310, 12), (340, 25), (352, 60), (348, 100), (330, 118), (290, 122), (262, 105), (252, 75)],
            'cloak': [(400, 470), (450, 500), (500, 560), (530, 620), (560, 700), (578, 800), (540, 810), (490, 790), (450, 760), (420, 700), (400, 600), (390, 520)],
        },
        priority=['hand', 'shield', 'head', 'cloak'],
        fill=['hand', 'shield', 'head'],
        pivot={'hand': (320, 290), 'shield': (200, 400), 'head': (300, 120), 'cloak': (400, 480), 'body': (300, 480)},
    ),
    # a hulking iron golem, a huge fist hanging on the near side, a bare skeletal far arm
    'boss_30': dict(
        parts={
            'arm_n': [(10, 205), (60, 175), (115, 195), (150, 250), (162, 330), (160, 420), (152, 500), (156, 560), (132, 588), (60, 584), (18, 552), (4, 480), (0, 380), (0, 280)],
            'arm_f': [(372, 250), (420, 234), (446, 290), (476, 350), (502, 410), (534, 488), (538, 562), (500, 578), (462, 562), (456, 500), (438, 452), (408, 392), (380, 334), (364, 292)],
            'head': [(318, 12), (360, 0), (402, 18), (422, 70), (416, 120), (380, 138), (340, 128), (318, 82)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        pivot={'arm_n': (80, 200), 'arm_f': (405, 255), 'head': (370, 130), 'body': (260, 480)},
    ),
    # a hooded wraith in violet mist, a long blade held low toward the hunter
    'boss_40': dict(
        parts={
            'sword': stroke([(305, 392), (270, 428), (230, 470), (180, 520), (130, 568), (80, 610)], 18),
            'hand': [(252, 392), (300, 380), (312, 420), (290, 445), (258, 440)],
            'head': [(262, 30), (290, 5), (330, 0), (370, 30), (382, 90), (378, 130), (340, 150), (290, 150), (262, 110)],
            'arm_f': [(398, 300), (420, 330), (432, 400), (436, 470), (410, 475), (400, 420), (392, 360)],
        },
        priority=['sword', 'hand', 'head', 'arm_f'],
        fill=['hand', 'head', 'arm_f'],
        erase=['sword'],
        pivot={'sword': (280, 415), 'hand': (280, 415), 'head': (320, 150), 'arm_f': (405, 305), 'body': (300, 500)},
    ),
    # a warrior of cracked ember-lit stone, a head of fire, a greatsword held low across him
    'boss_50': dict(
        parts={
            'sword': stroke([(470, 384), (424, 438), (370, 488), (306, 540), (210, 622), (116, 706), (3, 806)], 36),
            'arm_f': [(350, 200), (385, 215), (400, 300), (398, 380), (395, 460), (392, 510), (345, 512), (345, 450), (352, 380), (350, 300)],
            'head': [(198, 120), (204, 60), (240, 36), (292, 34), (318, 0), (404, 0), (404, 42), (330, 92), (310, 140), (292, 194), (250, 204), (212, 175)],
        },
        priority=['sword', 'arm_f', 'head'],
        fill=['arm_f', 'head'],
        erase=['sword'],
        pivot={'sword': (365, 490), 'arm_f': (370, 210), 'head': (260, 190), 'body': (290, 480)},
    ),
    # a gaunt figure bound in burning script, a ring of light at his head, one arm pointing at the hunter
    'boss_60': dict(
        parts={
            'arm_n': [(0, 272), (40, 268), (90, 262), (150, 250), (210, 235), (245, 250), (248, 290), (200, 305), (150, 315), (100, 320), (60, 330), (30, 330), (0, 320)],
            'head': [(214, 90), (225, 45), (258, 14), (290, 6), (320, 15), (338, 50), (345, 95), (335, 135), (318, 165), (290, 176), (258, 168), (232, 145)],
        },
        priority=['arm_n', 'head'],
        fill=['arm_n', 'head'],
        pivot={'arm_n': (225, 255), 'head': (290, 165), 'body': (300, 500)},
    ),
    # a crowned knight in gold filigree, a sun disc behind him, a greatsword point-down in his near hand, a long train
    'boss_70': dict(
        parts={
            'sword': stroke([(215, 298), (200, 350), (185, 400), (175, 440), (160, 480), (130, 580), (100, 680), (70, 780), (40, 885)], 22),
            'guard': [(105, 430), (150, 440), (200, 460), (235, 480), (230, 495), (190, 490), (150, 475), (110, 445)],
            'hand': [(160, 400), (200, 400), (210, 440), (190, 450), (160, 440)],
            'head': [(245, 60), (255, 20), (280, 40), (300, 60), (325, 40), (345, 80), (355, 120), (345, 170), (330, 200), (300, 215), (275, 200), (250, 160), (240, 110)],
            'cape': [(400, 560), (430, 600), (470, 680), (520, 760), (580, 830), (592, 880), (520, 890), (470, 880), (430, 850), (410, 760), (400, 650)],
        },
        priority=['hand', 'sword', 'guard', 'head', 'cape'],
        fill=['hand', 'guard', 'head'],
        erase=['sword'],
        pivot={'sword': (185, 425), 'guard': (185, 425), 'hand': (185, 425), 'head': (300, 210), 'cape': (405, 560), 'body': (300, 500)},
    ),
    # an armoured warden, a pointed helm before a great ring of light, a heavy gauntlet at his side
    'boss_80': dict(
        parts={
            'arm_n': [(175, 365), (215, 355), (255, 380), (265, 440), (262, 500), (258, 560), (250, 605), (210, 610), (180, 580), (172, 520), (168, 450)],
            'head': [(250, 20), (268, 8), (290, 60), (320, 100), (358, 120), (372, 170), (360, 220), (320, 250), (280, 245), (255, 200), (245, 140), (250, 80)],
        },
        priority=['arm_n', 'head'],
        fill=['arm_n', 'head'],
        pivot={'arm_n': (215, 365), 'head': (300, 245), 'body': (290, 500)},
    ),
    # a hooded harbinger in violet rags, a lit lantern hanging from his near hand, a crooked staff
    'boss_90': dict(
        parts={
            'lantern': [(25, 135), (62, 135), (70, 190), (95, 212), (98, 392), (5, 402), (0, 232), (18, 200)],
            'crook': [(345, 30), (372, 5), (422, 0), (452, 20), (464, 60), (452, 110), (432, 142), (402, 172), (388, 226), (366, 232), (360, 200), (380, 150),
                      (396, 120), (382, 62), (350, 46)],
            'head': [(150, 40), (185, 10), (240, 0), (290, 10), (320, 40), (322, 100), (300, 150), (260, 200), (210, 215), (180, 190), (165, 130)],
        },
        priority=['lantern', 'crook', 'head'],
        fill=['head'],
        erase=['crook'],
        pivot={'lantern': (44, 140), 'crook': (378, 215), 'head': (240, 230), 'body': (250, 500)},
    ),
}
FOES.update(BOSSES)


def close_holes_solid(path, reach, front, src_alpha, thr=128):
    """close_holes for a picture with a soft glow around it (the bosses of 60 to 90): only paint counts as body, the
    faint haze around it is air. A part cut from over air leaves air (no painted smear where a loose outline went
    round a head), and a gap is closed only between solid paint."""
    lay = np.array(Image.open(path).convert('RGBA'))
    lay[front & (src_alpha < thr), 3] = 0
    solid = (lay[..., 3] >= thr).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach))
    closed = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, k)
    flood = np.pad(1 - solid, 1, constant_values=1).astype(np.uint8)
    mask = np.zeros((flood.shape[0] + 2, flood.shape[1] + 2), np.uint8)
    cv2.floodFill(flood, mask, (0, 0), 2)
    enclosed = (flood[1:-1, 1:-1] != 2) & (solid == 0)
    hole = (((closed > 0) & (solid == 0)) | enclosed) & front
    if hole.any():
        filled = cv2.inpaint(np.ascontiguousarray(lay[..., :3]), hole.astype(np.uint8) * 255, 15, cv2.INPAINT_TELEA)
        lay[hole, :3] = (filled[hole].astype(np.float32) * 0.8).astype(np.uint8)
        lay[hole, 3] = 255
    Image.fromarray(lay).save(path, optimize=True)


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
        if n == 'body' and cid.startswith('boss_'):
            src_a = np.array(Image.open(os.path.join(ROOT, src_rel)).convert('RGBA'))[..., 3]
            front = np.zeros(src_a.shape, bool)
            for f in cfg['priority']:
                front |= np.array(Image.open(os.path.join(sd, f + '.png')).convert('RGBA'))[..., 3] > 0
            for e in cfg.get('erase', ()):   # a weapon over air: taken out of the body, patched only where body lies behind
                arr[np.array(Image.open(os.path.join(sd, e + '.png')).convert('RGBA'))[..., 3] > 0, 3] = 0
            Image.fromarray(arr).save(os.path.join(D, n + '.png'), optimize=True)
            close_holes_solid(os.path.join(D, n + '.png'), 61, front, src_a)
        elif n == 'body':
            close_holes(os.path.join(D, n + '.png'), 31)
        layout['layers'][n] = dict(lay['layers'][n], file=n + '.png')
        layout['order_back_to_front'].append(n)
    with open(os.path.join(D, 'layout.json'), 'w') as f:
        json.dump(layout, f, indent=2)
    print('[%s]' % cid, len(layout['layers']), 'layers:', ' '.join(layout['order_back_to_front']))


if __name__ == '__main__':
    for c in (sys.argv[1:] or list(FOES)):
        cut(c)
