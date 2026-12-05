"""Phase 2 art: split a painted fighter into rig layers for the Rive editor (assets/rive-src/<characterId>/).

  py -3.12 tools/rive/split_layers.py            (both characters)
  py -3.12 tools/rive/split_layers.py --check    (also writes a posed test: arms swung, to show no holes)

The art already has a clean alpha, so no background removal is needed. Each part is a hand-placed polygon on the
source art (coordinates below, in the art's own pixels); a pixel belongs to the first part that claims it, in
PRIORITY order. Every layer is the full canvas size, so they stack in place in the editor with no offsets.

Gap fill: where a front part (an arm, a chain) covers a back part (the torso, the legs), the back part is painted
in under it (OpenCV Telea inpainting from the back part's own pixels, inside the back part's convex hull), so a
limb that swings never shows a hole. layout.json lists each layer's box, its pivot (where its bone starts) and
its parent, for the bones.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'rive-src')

CHARS = {
    # floor 103: the four form pictures share one rig (the .riv's `form` input swaps the art)
    'eternal_juggernaut': {
        'src': 'assets/arena/boss_103.webp',
        'parts': {
            'chain_l': [(0, 130), (175, 130), (175, 200), (60, 440), (0, 450)],
            'arm_l': [(115, 35), (325, 35), (335, 165), (372, 190), (362, 335), (300, 350), (175, 335), (128, 300), (112, 150)],
            'chain_r': [(760, 615), (900, 615), (900, 860), (760, 860)],
            'arm_r': [(640, 385), (725, 375), (770, 440), (805, 470), (805, 645), (765, 728), (645, 728), (632, 640), (645, 480)],
            'head': [(370, 10), (690, 10), (690, 205), (585, 228), (572, 300), (520, 318), (448, 300), (438, 228), (370, 200)],
            'cape': [(360, 545), (565, 545), (575, 800), (360, 800)],   # the loincloth
            'torso': [(300, 160), (445, 150), (452, 300), (520, 322), (572, 302), (585, 218), (630, 225), (712, 255), (770, 330), (772, 405),
                      (705, 425), (655, 480), (650, 565), (320, 565), (330, 340)],
            'legs': [(120, 500), (720, 500), (720, 889), (120, 889)],
        },
        'priority': ['chain_l', 'arm_l', 'chain_r', 'arm_r', 'head', 'cape', 'torso', 'legs'],
        'rest': lambda x, y: 'torso' if y < 540 else 'legs',
        'fill': {'torso': ['arm_l', 'arm_r', 'head'], 'legs': ['cape', 'arm_r']},
        'pivot': {'torso': (520, 520), 'head': (510, 300), 'arm_l': (345, 260), 'chain_l': (175, 160), 'arm_r': (690, 410),
                  'chain_r': (770, 640), 'cape': (460, 548), 'legs': (470, 540)},
        'parent': {'torso': None, 'legs': None, 'head': 'torso', 'arm_l': 'torso', 'arm_r': 'torso', 'cape': 'torso',
                   'chain_l': 'arm_l', 'chain_r': 'arm_r'},
    },
    # the default hunter (avatar-base.png); a skin with the same pose can reuse these polygons
    'avatar-base': {
        'src': 'avatar-base.png',
        'parts': {
            'weapon': [(40, 255), (128, 255), (130, 410), (40, 410)],   # the satchel (a sword skin would put its blade here)
            'arm_l': [(94, 192), (142, 186), (158, 240), (162, 334), (128, 338), (112, 292), (98, 240)],
            'arm_r': [(248, 203), (302, 198), (312, 262), (310, 334), (284, 348), (268, 302), (254, 250)],
            'head': [(158, 28), (196, 20), (242, 36), (252, 108), (226, 126), (174, 126), (158, 100)],
            'cape': [(92, 104), (312, 104), (318, 214), (92, 214)],   # the mantle over the shoulders
            'torso': [(130, 120), (285, 120), (290, 400), (128, 400)],
            'legs': [(110, 388), (310, 388), (310, 600), (110, 600)],
        },
        'priority': ['weapon', 'arm_l', 'arm_r', 'head', 'cape', 'torso', 'legs'],
        'rest': lambda x, y: 'torso' if y < 395 else 'legs',
        'fill': {'torso': ['arm_l', 'arm_r', 'weapon'], 'cape': ['head']},
        'pivot': {'torso': (205, 390), 'head': (205, 120), 'arm_l': (122, 200), 'arm_r': (278, 208), 'weapon': (118, 262),
                  'cape': (205, 110), 'legs': (205, 392)},
        'parent': {'torso': None, 'legs': None, 'head': 'torso', 'arm_l': 'torso', 'arm_r': 'torso', 'cape': 'torso', 'weapon': 'arm_l'},
    },
}


def poly_mask(shape, pts):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 255)
    return m > 0


def split(cid, cfg, check):
    im = np.array(Image.open(os.path.join(ROOT, cfg['src'])).convert('RGBA'))
    H, W = im.shape[:2]
    solid = im[..., 3] > 8
    owner = np.full((H, W), '', dtype=object)
    for name in cfg['priority']:
        m = poly_mask((H, W), cfg['parts'][name]) & solid & (owner == '')
        owner[m] = name
    # pixels no polygon claimed go to the nearest part (an arm's outline just past its polygon stays with the arm;
    # handing it to the torso left a sliver floating in the air once the arm swung away)
    left = solid & (owner == '')
    if left.any():
        names = cfg['priority']
        dist = np.stack([cv2.distanceTransform((~poly_mask((H, W), cfg['parts'][n])).astype(np.uint8), cv2.DIST_L2, 3) for n in names])
        near = np.argmin(dist, axis=0)
        ys, xs = np.nonzero(left)
        for y, x in zip(ys, xs):
            owner[y, x] = names[near[y, x]]
    out_dir = os.path.join(OUT, cid)
    os.makedirs(out_dir, exist_ok=True)
    layers, layout = {}, {'character': cid, 'source': cfg['src'], 'size': [W, H], 'order_back_to_front': list(reversed(cfg['priority'])), 'layers': {}}
    rgb = im[..., :3].copy()
    for name in cfg['priority']:
        mine = owner == name
        lay = np.zeros_like(im)
        lay[mine] = im[mine]
        fronts = cfg['fill'].get(name)
        if fronts and mine.any():
            pts = cv2.findNonZero(mine.astype(np.uint8))
            hull = np.zeros((H, W), np.uint8)
            cv2.fillPoly(hull, [cv2.convexHull(pts)], 255)
            front = np.isin(owner, fronts)
            zone = (hull > 0) & front
            zone = cv2.dilate(zone.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            zone &= hull > 0
            # only near the part's own pixels: a raised fist inside the hull must not leave a painted smear in the air
            zone &= cv2.dilate(mine.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0
            src = rgb.copy()
            src[~mine] = 0
            filled = cv2.inpaint(src, (~mine).astype(np.uint8) * 255, 9, cv2.INPAINT_TELEA)
            add = zone & ~mine
            lay[add, :3] = filled[add]
            lay[add, 3] = 255
            # soften the painted-in patch a touch so it reads as shadowed (it sits behind a limb)
            lay[add, :3] = (lay[add, :3].astype(np.float32) * 0.82).astype(np.uint8)
        # drop specks: islands of the layer cut off from its body (polygon corners, stray background pixels). Hidden at
        # rest, they show as floating bits the moment the part in front of them moves.
        a8 = (lay[..., 3] > 0).astype(np.uint8)
        n, lab, stats, _ = cv2.connectedComponentsWithStats(a8, connectivity=8)
        if n > 2:
            big = stats[1:, cv2.CC_STAT_AREA].max()
            for k in range(1, n):
                if stats[k, cv2.CC_STAT_AREA] < max(60, big * 0.004):
                    lay[lab == k] = 0
        layers[name] = lay
        Image.fromarray(lay).save(os.path.join(out_dir, name + '.png'), optimize=True)
        a = lay[..., 3] > 0
        bb = [int(v) for v in (np.nonzero(a.any(0))[0][[0, -1]].tolist() + np.nonzero(a.any(1))[0][[0, -1]].tolist())] if a.any() else [0, 0, 0, 0]
        layout['layers'][name] = {'file': name + '.png', 'box': {'x0': bb[0], 'x1': bb[1], 'y0': bb[2], 'y1': bb[3]},
                                  'pivot': list(cfg['pivot'][name]), 'parent': cfg['parent'][name]}
    with open(os.path.join(out_dir, 'layout.json'), 'w') as f:
        json.dump(layout, f, indent=2)
    # exploded sheet: every layer on its own tile, for a quick look
    tiles = [Image.fromarray(layers[n]) for n in layout['order_back_to_front']]
    tw = W // 3
    th = H // 3
    sheet = Image.new('RGBA', (tw * len(tiles), th + 18), (24, 22, 38, 255))
    for i, t in enumerate(tiles):
        sheet.alpha_composite(t.resize((tw, th)), (i * tw, 18))
    sheet.save(os.path.join(out_dir, '_sheet.png'))
    if check:
        posed(cid, cfg, layers, layout, out_dir)
    print('[layers]', cid, {n: layout['layers'][n]['box'] for n in layout['layers']})


def posed(cid, cfg, layers, layout, out_dir):
    """The arms swung 18 degrees out about their pivots, the head tipped: holes would show as background."""
    H, W = layers['torso'].shape[:2]
    canvas = Image.new('RGBA', (W, H), (40, 40, 60, 255))
    angles = {'arm_l': 18, 'arm_r': -18, 'head': 6, 'chain_l': 18, 'chain_r': -18, 'weapon': 18}
    for name in layout['order_back_to_front']:
        lay = Image.fromarray(layers[name])
        ang = angles.get(name, 0)
        piv = tuple(cfg['pivot'].get(cfg['parent'].get(name) if name.startswith('chain') or name == 'weapon' else name, cfg['pivot'][name]))
        if ang:
            lay = lay.rotate(ang, resample=Image.BICUBIC, center=piv)
        canvas.alpha_composite(lay)
    canvas.convert('RGB').save(os.path.join(out_dir, '_posed_check.png'))


if __name__ == '__main__':
    check = '--check' in sys.argv
    for cid, cfg in CHARS.items():
        split(cid, cfg, check)
