"""Co-op Gate 1's boss, The Gatewarden: the layers of his rig, cut from his three stance pictures for build_rig.py.

    py -3.12 tools/rive/split_gw.py

The gate shows the stance of the move he is about to make (that is his tell), so the rig holds all three:
  a  (assets/arena/boss_g1a.webp)  Warden's Thrust (slash): sword low in his right hand
  b  (assets/arena/boss_g1b.webp)  The Gate Falls (oathstrike), and at rest: hands on the pommel, sword planted
  c  (assets/arena/boss_g1c.webp)  Gate Slam (cleave): sword held across his chest

The three are placed on one artboard (840 x 1000) with their chests on one line, so a change of stance does not slide
him sideways (the pictures, each centred on its own width, did). Each stance is cut into its parts (prefix a_, b_, c_):
body, head, cape, and what moves for its strike (a: the sword arm and the sword; b: the hands and the planted sword;
c: the sword on its own, which turns in his grip, and the hands in front of it).

His second form ("Unbarred") has no painting of its own. The rig makes it from these layers:
  * dk_<layer>: the armour of a part, darkened toward black-crimson (the steel of the swords is left as it is)
  * eyes_<stance>: the red of his eyes, lifted (only the eye pixels; nothing is drawn around them)
  * his capes tear away when he turns
Plus two dust clouds (Kenney's smoke particles, CC0) for the strikes that hit the ground.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import split_layers as SL   # noqa: E402

ROOT = SL.ROOT
CID = 'gatewarden'
D = os.path.join(SL.OUT, CID)
W, H = 840, 1000
# where each stance's picture sits on the artboard (its chest on x = 420; 100 px of headroom for raised swords)
OFF = {'a': (5, 100), 'b': (215, 100), 'c': (215, 100)}
KENNEY = os.path.expanduser('~/Downloads/kenney_smoke-particles/PNG')


def P(s, pts):
    dx, dy = OFF[s]
    return [(x + dx, y + dy) for x, y in pts]


def blade(p, q, w):
    """a sword's blade as a polygon: the line p -> q, w px wide"""
    (x0, y0), (x1, y1) = p, q
    L = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
    nx, ny = -(y1 - y0) / L * w / 2, (x1 - x0) / L * w / 2
    return [(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)]


EVERYTHING = [(0, 0), (W - 1, 0), (W - 1, H - 1), (0, H - 1)]

STANCES = {
  'a': dict(
    parts={
      'sword': blade((185, 452), (2, 802), 30),
      'arm': [(232, 248), (300, 258), (284, 330), (256, 420), (228, 470), (206, 500), (168, 508), (146, 472), (154, 422), (178, 360), (202, 300)],
      'head': [(396, 12), (505, 12), (507, 118), (493, 178), (450, 196), (410, 178), (398, 120)],
      'cape': [(566, 482), (606, 478), (644, 560), (676, 660), (684, 700), (668, 742), (600, 722), (562, 652), (548, 560)],
    },
    priority=['sword', 'arm', 'head', 'cape'],
    fill={'body': ['arm', 'sword']},
    pivot={'sword': (185, 462), 'arm': (290, 252), 'head': (450, 185), 'cape': (580, 485), 'body': (420, 420)},
  ),
  'b': dict(
    parts={
      'grip': [(158, 322), (252, 322), (256, 372), (238, 404), (222, 414), (221, 454), (274, 456), (278, 484), (217, 486),
               (219, 900), (192, 900), (191, 486), (138, 484), (141, 456), (189, 454), (187, 414), (168, 402), (154, 370)],
      'head': [(145, 10), (265, 10), (268, 120), (258, 178), (232, 194), (180, 194), (152, 178), (142, 120)],
      'capel': [(0, 398), (86, 398), (96, 560), (108, 792), (0, 806)],
      'caper': [(316, 398), (376, 380), (376, 806), (300, 806), (312, 560)],
    },
    priority=['grip', 'head', 'capel', 'caper'],
    fill={'body': ['grip', 'head']},
    pivot={'grip': (205, 380), 'head': (205, 186), 'capel': (45, 400), 'caper': (345, 400), 'body': (205, 520)},
  ),
  'c': dict(
    parts={
      'hands': [(112, 284), (168, 278), (205, 296), (206, 330), (186, 350), (140, 352), (110, 330)],
      'head': [(150, 15), (260, 15), (262, 118), (250, 178), (205, 194), (162, 178), (150, 118)],
      'cape': [(386, 228), (452, 290), (540, 398), (612, 500), (625, 620), (592, 694), (500, 634), (412, 602), (396, 480)],
      'capel': [(0, 205), (58, 205), (72, 400), (92, 600), (102, 738), (40, 702), (0, 652)],
    },
    priority=['hands', 'sword', 'head', 'cape', 'capel'],
    fill={'body': ['sword', 'head', 'hands']},
    pivot={'hands': (160, 318), 'sword': (160, 318), 'head': (205, 186), 'cape': (400, 240), 'capel': (35, 210), 'body': (205, 430)},
  ),
}
# the crossguard of c's sword sits across the blade near the hands: add it to the blade polygon
STANCES['c']['parts']['sword'] = blade((84, 390), (458, 53), 30)
GUARD_C = [(178, 286), (214, 278), (232, 300), (222, 318), (196, 312)]
GUARD_A = [(150, 438), (222, 452), (220, 470), (150, 458)]


def placed(s):
    src = np.array(Image.open(os.path.join(ROOT, 'assets/arena/boss_g1%s.webp' % s)).convert('RGBA'))
    out = np.zeros((H, W, 4), np.uint8)
    dx, dy = OFF[s]
    h, w = src.shape[:2]
    out[dy:dy + h, dx:dx + w] = src
    return out


def darken(lay):
    """the armour of a layer, darkened toward black-crimson, its painted detail kept; the steel (grey) left out"""
    rgb = lay[..., :3].astype(np.float32)
    hsv = cv2.cvtColor(np.ascontiguousarray(lay[..., :3]), cv2.COLOR_RGB2HSV).astype(int)
    armour = (lay[..., 3] > 0) & (hsv[..., 1] > 55)
    dk = np.clip(rgb * np.array([0.62, 0.36, 0.4], np.float32), 0, 255)
    o = np.zeros_like(lay)
    o[armour, :3] = dk[armour].astype(np.uint8)
    o[armour, 3] = lay[armour, 3]
    return o


def close_holes(path, reach=45):
    """a body layer keeps no hole where a part in front of it was cut out (the hands, a blade across the chest): the
    gap is painted in from the armour around it, a little darker, so a part that moves away shows armour, not the
    stage. A gap counts where there is body on both sides of it (a closing wider than a blade); a blade that reaches
    past his outline leaves only air behind it."""
    lay = np.array(Image.open(path).convert('RGBA'))
    solid = (lay[..., 3] > 0).astype(np.uint8)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach))
    closed = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, k)
    flood = np.pad(1 - solid, 1, constant_values=1).astype(np.uint8)
    mask = np.zeros((flood.shape[0] + 2, flood.shape[1] + 2), np.uint8)
    cv2.floodFill(flood, mask, (0, 0), 2)
    enclosed = (flood[1:-1, 1:-1] != 2) & (solid == 0)
    hole = ((closed > 0) & (solid == 0)) | enclosed
    if not hole.any():
        return
    filled = cv2.inpaint(np.ascontiguousarray(lay[..., :3]), hole.astype(np.uint8) * 255, 15, cv2.INPAINT_TELEA)
    lay[hole, :3] = (filled[hole].astype(np.float32) * 0.8).astype(np.uint8)
    lay[hole, 3] = 255
    Image.fromarray(lay).save(path, optimize=True)


def eyes_of(lay):
    hsv = cv2.cvtColor(np.ascontiguousarray(lay[..., :3]), cv2.COLOR_RGB2HSV).astype(int)
    Hh, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    red = ((Hh < 10) | (Hh > 170)) & (S > 140) & (V > 150) & (lay[..., 3] > 0)
    o = np.zeros_like(lay)
    o[red, :3] = (255, 70, 48)
    o[red, 3] = 255
    return o


def dust(name, out_name):
    im = Image.open(os.path.join(KENNEY, name)).convert('RGBA')
    a = np.array(im.resize((220, 220), Image.LANCZOS))
    lum = a[..., :3].astype(np.float32).mean(axis=2, keepdims=True) / 255.0
    tint = np.array([118, 102, 92], np.float32) * (0.55 + 0.6 * lum)
    a[..., :3] = np.clip(tint, 0, 255).astype(np.uint8)
    a[..., 3] = (a[..., 3].astype(np.float32) * 0.85).astype(np.uint8)
    return a


def main():
    os.makedirs(D, exist_ok=True)
    layout = {'character': CID, 'source': 'assets/arena/boss_g1a/b/c.webp', 'size': [W, H], 'order_back_to_front': [], 'layers': {}}
    extra = []
    for s, cfg in STANCES.items():
        im = placed(s)
        src = os.path.join(D, '_src_%s.png' % s)
        Image.fromarray(im).save(src, optimize=True)
        parts = {k: P(s, v) for k, v in cfg['parts'].items()}
        names = cfg['priority'] + ['body']
        parts['body'] = EVERYTHING
        if s == 'c':   # the guard goes with the sword
            g = P(s, GUARD_C)
            parts['sword'] = cv2.convexHull(np.array(parts['sword'] + g, np.float32)).reshape(-1, 2).tolist()
        if s == 'a':
            g = P(s, GUARD_A)
            parts['sword'] = cv2.convexHull(np.array(parts['sword'] + g, np.float32)).reshape(-1, 2).tolist()
        sub = '_cut_' + s
        SL.split(os.path.join(CID, sub), {
            'src': os.path.relpath(src, ROOT), 'parts': parts, 'priority': names,
            'fill': cfg['fill'], 'pivot': {k: P(s, [v])[0] for k, v in cfg['pivot'].items()},
            'parent': {k: None for k in names},
        }, False)
        sd = os.path.join(D, sub)
        lay_s = json.load(open(os.path.join(sd, 'layout.json')))
        for n in lay_s['order_back_to_front']:
            arr = np.array(Image.open(os.path.join(sd, n + '.png')).convert('RGBA'))
            name = '%s_%s' % (s, n)
            Image.fromarray(arr).save(os.path.join(D, name + '.png'), optimize=True)
            if n == 'body':
                close_holes(os.path.join(D, name + '.png'), 45 if s != 'a' else 9)   # a: no blade crosses him; seams only
                arr = np.array(Image.open(os.path.join(D, name + '.png')).convert('RGBA'))
            layout['layers'][name] = dict(lay_s['layers'][n], file=name + '.png')
            layout['order_back_to_front'].append(name)
            if n != 'sword' and not n.startswith('cape'):
                extra.append(('dk_' + name, darken(arr), lay_s['layers'][n]['pivot']))
            if n == 'head':
                extra.append(('eyes_' + s, eyes_of(arr), lay_s['layers'][n]['pivot']))
    extra.append(('dust_a', dust('Black smoke/blackSmoke08.png', 'dust_a'), [110, 110]))
    extra.append(('dust_b', dust('White puff/whitePuff05.png', 'dust_b'), [110, 110]))
    for name, arr, piv in extra:
        if name.startswith('dust'):
            full = np.zeros((H, W, 4), np.uint8); full[0:220, 0:220] = arr; arr = full
        Image.fromarray(arr).save(os.path.join(D, name + '.png'), optimize=True)
        m = arr[..., 3] > 0
        xs = np.nonzero(m.any(0))[0]; ys = np.nonzero(m.any(1))[0]
        box = {'x0': int(xs[0]), 'x1': int(xs[-1]), 'y0': int(ys[0]), 'y1': int(ys[-1])} if m.any() else {'x0': 0, 'x1': 0, 'y0': 0, 'y1': 0}
        layout['layers'][name] = {'file': name + '.png', 'box': box, 'pivot': [float(piv[0]), float(piv[1])], 'parent': None}
        layout['order_back_to_front'].append(name)
    with open(os.path.join(D, 'layout.json'), 'w') as f:
        json.dump(layout, f, indent=2)
    print('[gatewarden]', len(layout['layers']), 'layers:', ' '.join(layout['order_back_to_front']))


if __name__ == '__main__':
    main()
