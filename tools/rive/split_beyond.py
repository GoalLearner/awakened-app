"""Beyond the Summit (floors 101-103): the layers of each boss rig, cut from its picture for build_rig.py
(rigs and animations in beyond_rigs.py).

    py -3.12 tools/rive/split_beyond.py              (every rig below)
    py -3.12 tools/rive/split_beyond.py boss_101a

The same cut as split_foes.py (body = whatever no part claims, the parts painted back in underneath where body lies
behind, weapons over air erased from the body), plus:
  * src: the picture to cut, when it is not assets/arena/<id>.webp (floor 102's three heads share one picture)
  * box: (x0, y0, x1, y1), the window of the picture that is the rig's artboard. Floor 102 shows each head as its own
    window of the one dragon (app.js ASCENT_DRAGON_LOOK.cuts), so each head's rig is cut from exactly that window.
  * hclose: a horizontal closing that wide over the erased weapons (a broad blade leaves a wider hole than the
    round 61 px closing of split_foes.py reaches)
  * fill_more: a part other than the body painted in under what lies over it (a cloak under the bow string)
  * join: parts drawn into another layer (keep_*: a piece claimed before a moving part, so it stays in the body)
  * back: parts that hang behind the body (a cape): never painted back into it

Floor 101, The Two Claimants: boss_101a The Usurper (crowned knight, sword planted point-down in both fists, a torn
cape), boss_101b The Pretender (masked archer: bow held low across him, a flaming arrow in the drawing hand, a cloak).
Floor 103, The Eternal Juggernaut: one rig per form picture. boss_103 / _2 / _3 kneel in one pose (the near fist raised
with its broken chain, the far fist low with its chain on the ground), so they share one cut; boss_103_4 stands square
to us, both fists out, the chains hanging from them.
Floor 102, The King Black Dragon: one picture, three windows (app.js ASCENT_DRAGON_LOOK.cuts 0.36 / 0.62 of 900 px):
boss_102_fire (x 0-324, the left head breathing fire, the left wing), boss_102_fang (324-558, the middle head on its long
neck), boss_102_smoke (558-900, the right head in its smoke, the right wing). The head and its neck to the window's
edge are one part (a mesh: the neck bends, its root stays at the body); the wings hang behind; the body never moves, so
the three windows still meet as one dragon.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import split_layers as SL   # noqa: E402
import cv2   # noqa: E402
from split_foes import stroke   # noqa: E402

ROOT = SL.ROOT


BEYOND = {
    # The Usurper: the sword (pommel, both fists, his far gauntlet on the grip, the guard and the broad blade) is one part
    # that turns in his fists; the crowned, horned helm; the two sides of the cape behind him
    'boss_101a': dict(
        parts={
            'sword': [(220, 212), (252, 212), (256, 256), (285, 272), (308, 282), (312, 306), (302, 332), (262, 336), (258, 380), (250, 400),
                      (312, 398), (318, 412), (308, 436), (310, 452), (306, 520), (305, 600), (303, 700), (303, 820), (294, 870), (285, 898),
                      (275, 875), (262, 830), (252, 760), (246, 680), (238, 600), (230, 562), (216, 520), (208, 470), (210, 440), (192, 434),
                      (184, 418), (188, 402), (226, 400), (226, 380), (204, 376), (195, 345), (198, 300), (204, 262), (216, 254)],
            'head': [(195, 0), (400, 0), (400, 90), (372, 105), (352, 122), (348, 160), (332, 192), (300, 202), (270, 198), (254, 176),
                     (248, 140), (244, 112), (220, 104), (195, 90)],
            'cape_l': [(150, 392), (182, 402), (178, 470), (170, 560), (162, 640), (150, 700), (132, 760), (112, 820), (70, 870), (0, 870), (0, 560),
                       (40, 540), (78, 520), (105, 480), (125, 430)],
            'cape_r': [(470, 288), (497, 298), (512, 380), (527, 470), (537, 560), (540, 660), (540, 760), (540, 870), (500, 868), (466, 832),
                       (456, 760), (450, 660), (446, 560), (442, 470), (446, 380), (456, 320)],
        },
        priority=['sword', 'head', 'cape_l', 'cape_r'],
        fill=['sword', 'head'],
        erase=['sword'],
        back=['cape_l', 'cape_r'],
        hclose=121,   # the blade is up to 100 px wide: the legs behind it are closed across, never the 140 px between the boots
        pivot={'sword': (238, 318), 'head': (295, 195), 'cape_l': (150, 395), 'cape_r': (476, 300), 'body': (300, 520)},
    ),
    # The Pretender: the flaming arrow turns in the drawing hand (and flies); the masked head; the two sides of the cloak.
    # The bow stays in the body: its string runs from tip to tip across him, so a bow that turned would leave it behind.
    'boss_101b': dict(
        parts={
            # the bow limb where the arrow crosses it stays in the body (claimed first, joined back into the body)
            'keep_bow': stroke([(2, 267), (20, 271), (50, 287), (75, 314), (100, 340), (125, 364), (150, 385), (175, 401), (200, 415), (225, 428),
                                (250, 440), (275, 452), (300, 462), (330, 470), (380, 479), (430, 480), (480, 476), (530, 467), (580, 457),
                                (610, 450), (635, 450), (650, 458)], 14),
            'keep_str': stroke([(4, 268), (262, 319)], 7),
            'keep_str_r': stroke([(302, 333), (642, 452)], 7),
            'arrow': [(257, 288), (285, 283), (302, 300), (302, 330), (296, 345), (282, 352), (283, 390), (262, 470), (245, 500), (238, 488),
                      (240, 560), (236, 612), (222, 658), (200, 660), (176, 630), (168, 590), (176, 540), (196, 492), (215, 470), (232, 470),
                      (250, 420), (260, 378), (258, 346), (256, 312)],
            'head': [(270, 14), (284, 0), (340, 0), (396, 4), (406, 50), (402, 85), (386, 110), (370, 128), (350, 136), (325, 131), (308, 114),
                     (290, 108), (276, 96), (268, 60)],
            'cloak_l': [(255, 135), (262, 180), (250, 250), (245, 330), (245, 420), (240, 520), (238, 620), (232, 700), (180, 706), (100, 702),
                        (40, 770), (20, 770), (46, 696), (60, 600), (90, 500), (130, 400), (180, 300), (225, 200)],
            'cloak_r': [(392, 95), (440, 140), (480, 200), (505, 300), (525, 400), (548, 500), (575, 600), (584, 700), (572, 768), (520, 768),
                        (472, 742), (442, 702), (430, 600), (420, 500), (405, 400), (398, 300), (386, 200), (380, 130)],
        },
        priority=['keep_bow', 'keep_str', 'keep_str_r', 'arrow', 'head', 'cloak_l', 'cloak_r'],
        fill=['arrow', 'head'],
        erase=['arrow'],
        back=['cloak_l', 'cloak_r'],
        join={'body': ['keep_bow', 'keep_str', 'keep_str_r']},
        fill_more={'cloak_l': ['keep_bow', 'keep_str', 'arrow'], 'cloak_r': ['keep_bow', 'keep_str_r']},   # the cloak painted on under the bow
        pivot={'keep_bow': (330, 500), 'keep_str': (330, 500), 'keep_str_r': (330, 500), 'arrow': (280, 316), 'head': (345, 134), 'cloak_l': (252, 160), 'cloak_r': (394, 110), 'body': (330, 500)},
    ),
}

# The Juggernaut kneeling (forms 1-3): the raised near arm (fist, bracer and the pauldron's edge) turns at the shoulder;
# its chain hangs from the cuff; the far arm from under its pauldron; its chain from the cuff along the ground; the helm
_JUGG_KNEEL = dict(
    parts={
        'chain_n': [(0, 118), (190, 118), (190, 165), (150, 200), (128, 235), (112, 330), (152, 395), (157, 560), (140, 650), (100, 790), (0, 790)],
        'arm_n': [(105, 25), (330, 25), (340, 165), (375, 190), (365, 345), (320, 378), (175, 365), (125, 312), (112, 236), (150, 200), (190, 165)],
        'head': [(370, 8), (700, 8), (700, 205), (585, 228), (572, 300), (520, 318), (448, 300), (438, 228), (370, 200)],
        'arm_f': [(640, 385), (725, 375), (770, 440), (805, 470), (805, 612), (765, 728), (645, 728), (632, 640), (645, 480)],
        'chain_f': [(760, 612), (900, 612), (900, 889), (760, 889)],
    },
    priority=['chain_n', 'arm_n', 'head', 'arm_f', 'chain_f'],
    fill=['arm_n', 'head', 'arm_f'],
    pivot={'chain_n': (168, 146), 'arm_n': (335, 255), 'head': (510, 300), 'arm_f': (690, 410), 'chain_f': (781, 628), 'body': (470, 540)},
)
for _cid in ('boss_103', 'boss_103_2', 'boss_103_3'):
    BEYOND[_cid] = dict(_JUGG_KNEEL)
# The Ultimate form: square to us, both forearms out from under the pauldrons, a short chain under each fist
BEYOND['boss_103_4'] = dict(
    parts={
        'chain_n': [(126, 570), (185, 570), (185, 708), (112, 708), (112, 600)],
        'arm_n': [(95, 330), (255, 330), (280, 380), (275, 470), (235, 545), (185, 565), (110, 612), (20, 612), (0, 560), (0, 470), (60, 450)],
        'head': [(300, 10), (610, 10), (610, 190), (535, 205), (510, 285), (455, 300), (400, 285), (375, 205), (300, 190)],
        'arm_f': [(650, 330), (805, 330), (850, 450), (900, 470), (900, 612), (790, 612), (715, 565), (665, 545), (625, 470), (620, 380)],
        'chain_f': [(716, 570), (772, 570), (790, 600), (790, 712), (716, 712)],
    },
    priority=['chain_n', 'arm_n', 'head', 'arm_f', 'chain_f'],
    fill=['arm_n', 'head', 'arm_f'],
    pivot={'chain_n': (150, 595), 'arm_n': (250, 370), 'head': (455, 290), 'arm_f': (650, 370), 'chain_f': (750, 595), 'body': (450, 560)},
)



def _win(x0, polys):
    """polygons drawn on the whole dragon -> its window's own coordinates"""
    return {k: [(x - x0, y) for x, y in v] for k, v in polys.items()}


BEYOND['boss_102_fire'] = dict(
    src='assets/arena/boss_102.webp', box=(0, 0, 324, 900),
    parts=_win(0, {
        'head': [(95, 420), (118, 350), (160, 300), (185, 278), (240, 298), (300, 280), (324, 300), (324, 470), (290, 480), (255, 520),
                 (228, 560), (205, 618), (140, 618), (128, 560), (98, 500)],
        'wing': [(0, 0), (345, 0), (345, 70), (300, 110), (276, 300), (240, 298), (185, 278), (160, 300), (118, 350), (95, 420), (98, 500),
                 (128, 560), (125, 625), (85, 690), (62, 810), (0, 840)],
    }),
    priority=['head', 'wing'], fill=['head'], back=['wing'], fill_more={'wing': ['head']},
    pivot={'head': (324, 400), 'wing': (260, 300), 'body': (300, 600)},
)
BEYOND['boss_102_fang'] = dict(
    src='assets/arena/boss_102.webp', box=(324, 0, 558, 900),
    parts=_win(324, {
        'head': [(326, 130), (360, 85), (410, 66), (558, 66), (558, 300), (520, 335), (488, 365), (474, 432),
                 (418, 432), (400, 385), (355, 360), (338, 300), (326, 230)],
    }),
    priority=['head'], fill=['head'],
    pivot={'head': (121, 430), 'body': (121, 600)},
)
BEYOND['boss_102_smoke'] = dict(
    src='assets/arena/boss_102.webp', box=(558, 0, 900, 900),
    parts=_win(558, {
        'head': [(558, 375), (610, 350), (660, 332), (725, 338), (792, 378), (815, 440), (810, 560), (795, 625), (772, 675), (718, 675),
                 (688, 622), (648, 565), (612, 505), (575, 470), (558, 460)],
        'wing': [(558, 0), (900, 0), (900, 835), (858, 835), (828, 720), (800, 650), (800, 560), (815, 440), (792, 378), (725, 338),
                 (660, 332), (610, 350), (558, 375)],
    }),
    priority=['head', 'wing'], fill=['head'], back=['wing'], fill_more={'wing': ['head']},
    pivot={'head': (17, 400), 'wing': (60, 60), 'body': (100, 600)},
)


def close_holes(path, reach, front, src_alpha, hfront=None, hreach=0, thr=128):
    """split_foes.close_holes_solid, plus a horizontal closing (hreach px wide) inside hfront: a broad blade's hole is
    closed across from the body on its two sides, where a round closing that wide would also fill the air between
    the horns or the boots"""
    lay = np.array(Image.open(path).convert('RGBA'))
    lay[front & (src_alpha < thr), 3] = 0
    solid = (lay[..., 3] >= thr).astype(np.uint8)
    closed = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach)))
    flood = np.pad(1 - solid, 1, constant_values=1).astype(np.uint8)
    mask = np.zeros((flood.shape[0] + 2, flood.shape[1] + 2), np.uint8)
    cv2.floodFill(flood, mask, (0, 0), 2)
    enclosed = (flood[1:-1, 1:-1] != 2) & (solid == 0)
    hole = (((closed > 0) & (solid == 0)) | enclosed) & front
    if hfront is not None and hreach:
        hc = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((1, hreach), np.uint8))
        hole |= (hc > 0) & (solid == 0) & hfront
    if hole.any():
        filled = cv2.inpaint(np.ascontiguousarray(lay[..., :3]), hole.astype(np.uint8) * 255, 15, cv2.INPAINT_TELEA)
        lay[hole, :3] = (filled[hole].astype(np.float32) * 0.8).astype(np.uint8)
        lay[hole, 3] = 255
    Image.fromarray(lay).save(path, optimize=True)


def cut(cid):
    cfg = BEYOND[cid]
    D = os.path.join(SL.OUT, cid)
    os.makedirs(D, exist_ok=True)
    src_rel = cfg.get('src', 'assets/arena/%s.webp' % cid)
    box = cfg.get('box')
    if box:   # the rig's artboard is a window of the picture: cut from a copy of just that window
        win = Image.open(os.path.join(ROOT, src_rel)).convert('RGBA').crop(box)
        os.makedirs(os.path.join(D, '_cut'), exist_ok=True)
        win_rel = os.path.relpath(os.path.join(D, '_cut', '_window.png'), ROOT).replace('\\', '/')
        win.save(os.path.join(ROOT, win_rel))
        src_rel = win_rel
    W, H = Image.open(os.path.join(ROOT, src_rel)).size
    names = cfg['priority'] + ['body']
    parts = dict(cfg['parts'], body=[(0, 0), (W - 1, 0), (W - 1, H - 1), (0, H - 1)])
    SL.split(cid + '/_cut', {
        'src': src_rel, 'parts': parts, 'priority': names, 'fill': dict(cfg.get('fill_more', {}), body=cfg['fill']), 'pivot': cfg['pivot'],
        'parent': {k: None for k in names},
    }, False)
    sd = os.path.join(D, '_cut')
    lay = json.load(open(os.path.join(sd, 'layout.json')))
    src_a = np.array(Image.open(os.path.join(ROOT, src_rel)).convert('RGBA'))[..., 3]
    joined = {m for ms in cfg.get('join', {}).values() for m in ms}
    layout = {'character': cid, 'source': cfg.get('src', 'assets/arena/%s.webp' % cid), 'box': list(box) if box else None,
              'size': [W, H], 'order_back_to_front': [], 'layers': {}}
    for n in lay['order_back_to_front']:
        if n in joined:
            continue
        arr = np.array(Image.open(os.path.join(sd, n + '.png')).convert('RGBA'))
        for m in cfg.get('join', {}).get(n, ()):   # parts that move as one: drawn into one layer
            add = np.array(Image.open(os.path.join(sd, m + '.png')).convert('RGBA'))
            on = add[..., 3] > 0
            arr[on] = add[on]
        if n == 'body':
            front = np.zeros(src_a.shape, bool)
            for f in cfg['priority']:
                if f in cfg.get('back', ()):
                    continue
                front |= np.array(Image.open(os.path.join(sd, f + '.png')).convert('RGBA'))[..., 3] > 0
            hfront = np.zeros(src_a.shape, bool)
            for e in cfg.get('erase', ()):   # a weapon over air: taken out of the body, patched only where body lies behind
                em = np.array(Image.open(os.path.join(sd, e + '.png')).convert('RGBA'))[..., 3] > 0
                arr[em, 3] = 0
                hfront |= em
            Image.fromarray(arr).save(os.path.join(D, n + '.png'), optimize=True)
            close_holes(os.path.join(D, n + '.png'), cfg.get('reach', 61), front, src_a, hfront, cfg.get('hclose', 0))
        else:
            Image.fromarray(arr).save(os.path.join(D, n + '.png'), optimize=True)
        L = dict(lay['layers'][n], file=n + '.png')
        if n in cfg.get('join', {}):
            a = arr[..., 3] > 0
            L['box'] = {'x0': int(np.nonzero(a.any(0))[0][0]), 'x1': int(np.nonzero(a.any(0))[0][-1]),
                        'y0': int(np.nonzero(a.any(1))[0][0]), 'y1': int(np.nonzero(a.any(1))[0][-1])}
        layout['layers'][n] = L
        layout['order_back_to_front'].append(n)
    with open(os.path.join(D, 'layout.json'), 'w') as f:
        json.dump(layout, f, indent=2)
    print('[%s]' % cid, len(layout['layers']), 'layers:', ' '.join(layout['order_back_to_front']))


if __name__ == '__main__':
    for c in (sys.argv[1:] or list(BEYOND)):
        cut(c)
