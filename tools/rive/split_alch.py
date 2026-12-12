"""W1529 — floor 104, the Alchemist: the layers of his six rigs, cut from the paintings for build_rig.py (rigs in
alch_rigs.py).

    py -3.12 tools/rive/split_alch.py               (all six)
    py -3.12 tools/rive/split_alch.py boss_104_4

  boss_104         Act I, the Alchemist (half-mutated, a cane in his near hand, a vial in the mutated one)
  boss_104_hitter  Act I, the Hitter (two great fists)
  boss_104_shield  Act I, the Shield (horned, a curled claw-arm on each side)
  boss_104_2       Act II, the Venom Form (a tail, a dripping claw, venom at the mouth)
  boss_104_3       Act II at half, the Many-Armed Form (six loose arms)
  boss_104_4       Act III, the Last Vial Form (the vial in his chest as a core, white-hot cracks)

Each picture is cut like the bosses of floors 10-90 (split_foes.py): the parts that move, and the body with the gaps
behind them painted in. Then, for this floor:
  * the four Alchemist paintings are cut flat at the bottom (the canvas ends there). Their layers that touch the bottom
    row are carried 60 px further down (the last row repeated), past the artboard's bottom where the canvas clips them,
    so a lean or a sag never lifts that edge into view (layout.json "ext")
  * gl_<part>: the painted glow of a part (the orange cracks, the veins, the vial's liquid, the eyes), lifted toward
    white-hot and nothing drawn around it. The rig fades it in and out over the part (a pulse of heat, not a glow blob)
  * dk_<part> (the Last Vial Form only): the same pixels, burnt out to near black, for his death (the core goes dark)
  * core (the Last Vial Form): a copy of the vial in his chest with a soft edge, scaled by the heartbeat over the
    painting's own (identical) pixels, so it can beat without opening a seam
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import split_layers as SL   # noqa: E402
from split_foes import close_holes_solid   # noqa: E402

ROOT = SL.ROOT
EXT = 60

RIGS = {
    # Act I: the Alchemist. Near arm (toward the hunter, on the left): the purple sleeve, the gauntlet and the cane.
    # Far arm: the mutated one, the vial in its claws, molten liquid dripping. Spiked tendrils off his far shoulder.
    'boss_104': dict(
        parts={
            'drips': [(668, 690), (870, 690), (870, 870), (668, 870)],
            'arm_f': [(640, 345), (700, 330), (745, 395), (790, 440), (805, 520), (835, 560), (890, 555), (890, 720), (840, 730), (760, 724),
                      (700, 705), (650, 690), (648, 640), (700, 600), (690, 520), (660, 470), (630, 420)],
            'arm_n': [(150, 232), (250, 216), (272, 300), (252, 420), (206, 470), (180, 560), (174, 640), (150, 692), (132, 702), (128, 900),
                      (58, 900), (64, 702), (10, 690), (0, 620), (18, 560), (58, 450), (88, 350), (118, 272)],
            'head': [(345, 60), (370, 25), (430, 12), (482, 28), (508, 70), (512, 130), (502, 190), (472, 232), (430, 242), (392, 228), (360, 190), (345, 130)],
            'tendrils': [(545, 0), (875, 0), (875, 440), (800, 440), (745, 330), (735, 252), (700, 205), (650, 186), (600, 180), (562, 150)],
            'coat': [(196, 612), (300, 598), (336, 606), (352, 900), (150, 900), (176, 760)],
        },
        priority=['drips', 'arm_f', 'arm_n', 'head', 'tendrils', 'coat'],
        fill=['arm_f', 'arm_n', 'head', 'tendrils', 'coat'],
        pivot={'drips': (760, 690), 'arm_f': (655, 360), 'arm_n': (205, 240), 'head': (432, 236), 'tendrils': (640, 205), 'coat': (260, 606), 'body': (430, 560)},
        glow=['body', 'arm_f', 'drips', 'tendrils', 'head'],
        flat=True,
    ),
    # Act I: the Hitter. Fists like boulders; a vial set in his back.
    'boss_104_hitter': dict(
        parts={
            'arm_n': [(140, 140), (205, 118), (252, 160), (254, 262), (236, 332), (246, 402), (226, 472), (206, 560), (188, 640), (178, 722), (132, 744),
                      (60, 736), (8, 694), (0, 600), (18, 520), (28, 420), (58, 360), (108, 300), (136, 222)],
            'arm_f': [(600, 196), (652, 186), (704, 218), (744, 278), (784, 318), (834, 336), (862, 420), (865, 520), (842, 604), (806, 702), (784, 766),
                      (700, 786), (616, 764), (598, 682), (636, 602), (656, 500), (636, 420), (606, 340)],
            'head': [(286, 112), (330, 88), (404, 92), (446, 118), (458, 182), (444, 246), (402, 282), (338, 282), (296, 246), (280, 182)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        pivot={'arm_n': (192, 196), 'arm_f': (652, 236), 'head': (370, 276), 'body': (430, 520)},
        glow=['body', 'arm_n', 'arm_f', 'head'],
        flat=False,
    ),
    # Act I: the Shield. A curled claw-arm each side; vials set in his shoulders.
    'boss_104_shield': dict(
        parts={
            'arm_n': [(58, 362), (118, 330), (170, 368), (212, 418), (222, 482), (194, 542), (164, 600), (152, 652), (132, 722), (114, 800), (104, 852),
                      (58, 834), (16, 764), (0, 690), (8, 600), (38, 522), (48, 440)],
            'arm_f': [(598, 330), (680, 296), (762, 286), (792, 380), (794, 520), (792, 702), (762, 804), (700, 846), (618, 826), (576, 762),
                      (598, 702), (638, 640), (618, 560), (598, 462)],
            'head': [(236, 18), (300, 28), (332, 42), (400, 30), (472, 16), (504, 60), (474, 122), (454, 182), (412, 224), (350, 228), (308, 202),
                     (278, 150), (248, 90)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        pivot={'arm_n': (120, 360), 'arm_f': (640, 330), 'head': (372, 226), 'body': (397, 520)},
        glow=['body', 'arm_n', 'arm_f', 'head'],
        flat=False,
    ),
    # Act II: the Venom Form. A tail out of his back on the near side, the claw dripping, venom at his mouth.
    'boss_104_2': dict(
        parts={
            'drips': [(680, 690), (860, 690), (860, 870), (680, 870)],
            'arm_f': [(626, 345), (686, 330), (730, 395), (775, 440), (795, 520), (835, 556), (860, 590), (860, 700), (790, 712), (720, 706), (690, 690),
                      (686, 620), (690, 540), (660, 470), (620, 420)],
            'arm_n': [(150, 232), (250, 216), (272, 300), (252, 420), (206, 470), (180, 560), (174, 640), (150, 692), (132, 702), (128, 900),
                      (58, 900), (64, 702), (10, 690), (0, 620), (18, 560), (58, 450), (88, 350), (118, 272)],
            'tail': [(0, 20), (275, 18), (275, 172), (205, 178), (150, 168), (96, 236), (60, 312), (54, 440), (80, 560), (140, 636), (206, 684),
                     (262, 712), (250, 770), (176, 748), (106, 694), (40, 604), (6, 500), (0, 400)],
            'head': [(345, 60), (370, 25), (430, 12), (482, 28), (508, 70), (512, 130), (502, 190), (472, 250), (430, 262), (392, 242), (360, 190), (345, 130)],
            'tendrils': [(545, 0), (864, 0), (864, 440), (790, 440), (735, 330), (725, 252), (690, 205), (640, 186), (590, 180), (555, 150)],
        },
        priority=['drips', 'arm_f', 'arm_n', 'tail', 'head', 'tendrils'],
        fill=['arm_f', 'arm_n', 'head', 'tendrils'],
        pivot={'drips': (770, 690), 'arm_f': (640, 360), 'arm_n': (205, 240), 'tail': (230, 740), 'head': (432, 250), 'tendrils': (630, 205), 'body': (430, 560)},
        glow=['body', 'arm_f', 'drips', 'tail', 'head', 'tendrils'],
        flat=True,
    ),
    # Act II at half: the Many-Armed Form. Six loose arms (L1 top, L2 middle, L4 low; R the same on the far side).
    'boss_104_3': dict(
        parts={
            'l1': [(15, 55), (70, 35), (140, 50), (200, 35), (262, 14), (312, 28), (342, 80), (346, 150), (322, 186), (300, 160), (284, 102), (240, 96),
                   (192, 110), (166, 140), (152, 196), (110, 202), (50, 196), (20, 140)],
            'r1': [(562, 182), (590, 120), (620, 60), (650, 8), (702, 8), (742, 60), (792, 78), (842, 78), (882, 118), (892, 192), (862, 242), (822, 238),
                   (792, 192), (750, 140), (702, 112), (662, 92), (642, 140), (622, 202), (600, 222)],
            'l2': [(0, 318), (40, 298), (88, 278), (128, 238), (168, 184), (212, 188), (262, 204), (302, 214), (332, 250), (332, 300), (302, 312),
                   (240, 288), (192, 272), (152, 332), (122, 402), (112, 472), (92, 528), (40, 512), (0, 452)],
            'r2': [(642, 298), (700, 268), (762, 268), (802, 288), (832, 328), (862, 378), (892, 418), (896, 482), (862, 542), (820, 562), (800, 522),
                   (820, 472), (790, 422), (760, 352), (720, 332), (680, 346), (652, 342)],
            'l4': [(58, 600), (100, 558), (150, 518), (170, 468), (200, 418), (250, 388), (302, 358), (334, 400), (322, 470), (292, 520), (262, 560),
                   (222, 620), (200, 660), (196, 705), (188, 742), (160, 786), (120, 804), (80, 762), (48, 700)],   # W1529: not the cloth below
            'r4': [(620, 380), (680, 398), (732, 420), (762, 470), (782, 560), (802, 640), (832, 690), (852, 762), (822, 802), (760, 802), (720, 772),
                   (700, 702), (720, 652), (700, 560), (680, 500), (640, 460)],
            'head': [(350, 60), (380, 28), (430, 22), (472, 34), (502, 70), (506, 130), (492, 190), (462, 230), (420, 242), (390, 226), (366, 190), (350, 130)],
        },
        priority=['l1', 'r1', 'l2', 'r2', 'l4', 'r4', 'head'],
        fill=['l1', 'r1', 'l2', 'r2', 'l4', 'r4', 'head'],
        pivot={'l1': (322, 160), 'r1': (598, 200), 'l2': (322, 268), 'r2': (652, 320), 'l4': (312, 400), 'r4': (652, 422), 'head': (430, 236), 'body': (450, 560)},
        glow=['body', 'l1', 'r1', 'l2', 'r2', 'l4', 'r4', 'head'],
        flat=True,
    ),
    # Act III: the Last Vial Form. Four arms hanging (outer and inner each side), the vial in his chest, horns.
    'boss_104_4': dict(
        parts={
            'lo': [(52, 452), (90, 418), (132, 420), (152, 470), (142, 540), (122, 600), (108, 660), (104, 720), (98, 800), (72, 856), (28, 862), (0, 822),
                   (0, 700), (18, 640), (28, 560), (38, 500)],
            'li': [(128, 560), (158, 500), (184, 466), (206, 478), (198, 560), (188, 620), (184, 690), (190, 760), (172, 814), (128, 806), (112, 744),
                   (118, 682), (124, 620)],
            'ri': [(522, 460), (560, 428), (588, 478), (602, 560), (608, 640), (614, 700), (604, 772), (578, 814), (542, 804), (536, 742), (542, 680),
                   (538, 600), (522, 540)],
            'ro': [(598, 418), (650, 398), (692, 440), (716, 520), (726, 600), (729, 700), (722, 800), (692, 854), (640, 846), (608, 764), (612, 690),
                   (628, 620), (618, 540), (598, 480)],
            'head': [(228, 18), (300, 8), (430, 8), (502, 28), (504, 100), (464, 140), (434, 200), (404, 244), (330, 244), (298, 202), (268, 140), (228, 100)],
        },
        priority=['lo', 'li', 'ri', 'ro', 'head'],
        fill=['lo', 'li', 'ri', 'ro', 'head'],
        pivot={'lo': (112, 440), 'li': (190, 476), 'ri': (548, 452), 'ro': (640, 420), 'head': (366, 244), 'body': (365, 560)},
        glow=['body', 'lo', 'li', 'ri', 'ro', 'head'],
        dark=['body', 'lo', 'li', 'ri', 'ro', 'head'],
        core=dict(c=(381, 368), r=(78, 86)),   # the vial in his chest (centre, half-size of its soft ellipse)
        flat=True,
    ),
}


def emissive(lay):
    """how much each pixel is painted glow (0..1): orange-hot, or white-hot with warmth in it"""
    rgb = lay[..., :3].astype(np.float32) / 255.0
    a = lay[..., 3].astype(np.float32) / 255.0
    hsv = cv2.cvtColor(np.ascontiguousarray(lay[..., :3]), cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s, v = hsv[..., 0] * 2.0, hsv[..., 1] / 255.0, hsv[..., 2] / 255.0
    warm = ((h <= 48) | (h >= 345)).astype(np.float32)
    orange = warm * np.clip((v - 0.52) / 0.3, 0, 1) * np.clip((s - 0.42) / 0.3, 0, 1)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    white = np.clip((v - 0.84) / 0.1, 0, 1) * np.clip((r - b - 0.06) / 0.12, 0, 1)
    # W1529: the white-hot core of a crack (the Last Vial Form's are pure white); not the cool, bluish shine on his skin
    white = np.maximum(white, np.clip((v - 0.86) / 0.08, 0, 1) * np.clip((r - b + 0.02) / 0.06, 0, 1) * np.clip((0.3 - s) / 0.1, 0, 1))
    m = np.maximum(orange, white) * a
    return m


def glow_of(lay, m):
    """the part's glow, lifted toward white-hot; only where it is painted (a touch of softness, nothing around it)"""
    rgb = lay[..., :3].astype(np.float32)
    hot = np.array([255, 226, 172], np.float32)
    col = rgb * 0.5 + hot * 0.5   # W1529: keeps the painting's own detail (a flat wash reads as a blob)
    al = cv2.GaussianBlur(m, (0, 0), 0.9)
    al = np.clip(np.maximum(al, m) * 1.05, 0, 1) * (lay[..., 3] > 0)
    o = np.zeros_like(lay)
    o[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    o[..., 3] = (al * 255).astype(np.uint8)
    return o


def dark_of(lay, m):
    """the same glow burnt out: near black with a little ember red"""
    rgb = lay[..., :3].astype(np.float32)
    col = rgb * 0.06 + np.array([24, 13, 13], np.float32)
    # W1529: covers the glow fully (a part-covered glow pixel reads as brown, not burnt out)
    md = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    al = np.clip(np.maximum(cv2.GaussianBlur(md, (0, 0), 1.2), m) * 2.4, 0, 1) * (lay[..., 3] / 255.0)
    o = np.zeros_like(lay)
    o[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    o[..., 3] = (al * 255).astype(np.uint8)
    return o


def extend(lay, n):
    """carry a layer cut flat at the bottom n rows further down (its last opaque row repeated)"""
    H, W = lay.shape[:2]
    out = np.zeros((H + n, W, 4), lay.dtype)
    out[:H] = lay
    last = lay[H - 1:H].copy()
    if (last[..., 3] > 0).any():
        out[H:] = np.repeat(last, n, axis=0)
    return out


def cut(cid):
    cfg = RIGS[cid]
    D = os.path.join(SL.OUT, cid)
    os.makedirs(D, exist_ok=True)
    src_rel = 'assets/arena/%s.webp' % cid
    src = np.array(Image.open(os.path.join(ROOT, src_rel)).convert('RGBA'))
    H, W = src.shape[:2]
    names = cfg['priority'] + ['body']
    parts = dict(cfg['parts'], body=[(0, 0), (W - 1, 0), (W - 1, H - 1), (0, H - 1)])
    SL.split(cid + '/_cut', {
        'src': src_rel, 'parts': parts, 'priority': names, 'fill': {'body': cfg['fill']}, 'pivot': cfg['pivot'],
        'parent': {k: None for k in names},
    }, False)
    sd = os.path.join(D, '_cut')
    lay = json.load(open(os.path.join(sd, 'layout.json')))
    ext = EXT if cfg.get('flat') else 0
    layout = {'character': cid, 'source': src_rel, 'size': [W, H], 'ext': ext, 'order_back_to_front': [], 'layers': {}}
    arrs = {n: np.array(Image.open(os.path.join(sd, n + '.png')).convert('RGBA')) for n in lay['order_back_to_front']}
    # a piece of a part that its polygon missed (a claw tip, a tendril's end) would be left on the body and stay behind
    # when the part moves: every piece of the body not joined to its main mass goes to the nearest part
    body = arrs['body']
    nb, lab, stats, _ = cv2.connectedComponentsWithStats((body[..., 3] > 8).astype(np.uint8), connectivity=8)
    if nb > 2:
        main = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        dist = {p: cv2.distanceTransform((arrs[p][..., 3] <= 8).astype(np.uint8), cv2.DIST_L2, 3) for p in cfg['priority']}
        for k in range(1, nb):
            if k == main or stats[k, cv2.CC_STAT_AREA] > stats[main, cv2.CC_STAT_AREA] * 0.08:
                continue
            m = lab == k
            near = min(cfg['priority'], key=lambda p: float(dist[p][m].min()))
            if float(dist[near][m].min()) > 40:
                continue
            arrs[near][m] = src[m]
            body[m] = 0
        for p in cfg['priority']:
            Image.fromarray(arrs[p]).save(os.path.join(sd, p + '.png'))
        Image.fromarray(body).save(os.path.join(sd, 'body.png'))
    for n in lay['order_back_to_front']:
        arr = arrs[n]
        if n == 'body':
            front = np.zeros(src.shape[:2], bool)
            for f in cfg['priority']:
                front |= np.array(Image.open(os.path.join(sd, f + '.png')).convert('RGBA'))[..., 3] > 0
            p = os.path.join(D, n + '.png')
            Image.fromarray(arr).save(p)
            close_holes_solid(p, 61, front, src[..., 3])
            arr = np.array(Image.open(p).convert('RGBA'))
            # the paint filled in under a part is kept only inside the body's own outline (closed over small gaps):
            # where a part hung over air, air stays behind it when it moves, not a smear
            own = ((arr[..., 3] >= 128) & ~front).astype(np.uint8)
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))
            hull = cv2.morphologyEx(own, cv2.MORPH_CLOSE, k)
            fl = np.pad(1 - hull, 1, constant_values=1).astype(np.uint8)
            mk = np.zeros((fl.shape[0] + 2, fl.shape[1] + 2), np.uint8)
            cv2.floodFill(fl, mk, (0, 0), 2)
            hull = (hull > 0) | (fl[1:-1, 1:-1] != 2)
            soft = cv2.GaussianBlur(hull.astype(np.float32), (0, 0), 2.0)
            arr[..., 3] = np.where(front, (arr[..., 3] * np.clip(soft * 2 - 1, 0, 1)).astype(np.uint8), arr[..., 3])
            Image.fromarray(arr).save(p)
        arrs[n] = arr

    def put(name, arr, base=None):
        if ext:
            arr = extend(arr, ext)
        arr = arr.copy()
        arr[arr[..., 3] == 0, :3] = 0   # nothing stored under clear pixels (a glow layer is mostly clear: 400 KB to a tenth)
        Image.fromarray(arr).save(os.path.join(D, name + '.png'), optimize=True)
        a = arr[..., 3] > 8
        ys, xs = np.nonzero(a)
        box = {'x0': int(xs.min()), 'x1': int(xs.max()), 'y0': int(ys.min()), 'y1': int(ys.max())}
        src_l = lay['layers'][base or name]
        layout['layers'][name] = {'file': name + '.png', 'box': box, 'pivot': src_l['pivot'], 'parent': None}
        layout['order_back_to_front'].append(name)

    order = lay['order_back_to_front']   # back to front: body first
    for n in order:
        put(n, arrs[n])
        if n in cfg.get('glow', ()):
            m = emissive(arrs[n])
            if n in cfg.get('dark', ()):
                put('dk_' + n, dark_of(arrs[n], m), base=n)
            put('gl_' + n, glow_of(arrs[n], m), base=n)
        if n == 'body' and cfg.get('core'):
            c, r = cfg['core']['c'], cfg['core']['r']
            yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
            d = np.sqrt(((xx - c[0]) / r[0]) ** 2 + ((yy - c[1]) / r[1]) ** 2)
            fall = np.clip((1.0 - d) / 0.35, 0, 1)
            core = src.copy()
            core[..., 3] = (src[..., 3].astype(np.float32) * fall).astype(np.uint8)
            put('core', core, base='body')
            put('gl_core', glow_of(core, emissive(core) * (fall > 0)), base='body')
    with open(os.path.join(D, 'layout.json'), 'w') as f:
        json.dump(layout, f, indent=2)
    # a map of the cut: each part tinted over the picture, to check the polygons by eye
    tint = src.copy().astype(np.float32)
    cols = [(255, 80, 80), (80, 200, 255), (120, 255, 120), (255, 220, 60), (220, 120, 255), (255, 140, 40), (60, 255, 220), (255, 90, 200)]
    for i, n in enumerate(cfg['priority']):
        a = np.array(Image.open(os.path.join(sd, n + '.png')).convert('RGBA'))[..., 3] > 0
        tint[a, :3] = tint[a, :3] * 0.45 + np.array(cols[i % len(cols)], np.float32) * 0.55
    bg = Image.new('RGBA', (W, H), (40, 60, 40, 255))
    bg.alpha_composite(Image.fromarray(tint.astype(np.uint8)))
    bg.convert('RGB').save(os.path.join(D, '_map.png'))
    print('[%s]' % cid, len(layout['layers']), 'layers:', ' '.join(layout['order_back_to_front']))


if __name__ == '__main__':
    for c in (sys.argv[1:] or list(RIGS)):
        cut(c)
