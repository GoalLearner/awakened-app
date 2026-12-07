"""Floor 100's two rigs: the layers of The First Awakened (the robed sage, phase 1) and of The First Awakened,
Unbound (phase 2), cut from their portraits for build_rig.py.

    py -3.12 tools/rive/split_fa.py

The plain parts (arms, head, beard, torso, robe) are cut the way split_layers.py cuts every fighter. The Unbound
rig also gets the layers its fire and its transformation need:
  * shards_a / shards_b / shards_c: the floating red shards around him (every island of the picture that is not
    his body), in three groups so they drift apart
  * ember_<part>: the burning cracks of that part, lifted toward white. The rig fades them up and down, so the
    cracks flare and cool in the art itself (no glow is drawn around him)
  * sage, sage_dark: the phase 1 portrait, and its silhouette in near-black, for the start of the transformation
  * veil_0 .. veil_9: his own silhouette in near-black, cut in rings from the heart outward. The transformation
    fades them out one after another, so the fire spreads from his chest to the edges

The Unbound portrait carries an image generator's mark at its bottom right corner; it is cleared here.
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
OUT = SL.OUT
DARK = (20, 8, 14)          # the silhouette's colour: near-black, a little crimson
HEART = (310, 250)          # where the fire starts (the chest)
VEILS = 8

SAGE = {
    'src': 'assets/coach/first-awakened-idle.png',
    'parts': {
        'arm_l': [(148, 175), (185, 150), (215, 160), (250, 215), (290, 275), (302, 300), (262, 345), (222, 382), (195, 378), (160, 338), (146, 270)],
        'arm_r': [(372, 170), (400, 156), (426, 175), (442, 260), (440, 322), (426, 368), (398, 370), (386, 330), (377, 260)],
        'beard': [(262, 98), (285, 108), (330, 104), (352, 110), (362, 150), (354, 196), (346, 216), (324, 214), (290, 176), (268, 140)],
        'head': [(248, 28), (346, 28), (352, 75), (347, 106), (330, 113), (300, 119), (270, 111), (254, 100), (246, 70)],
        'torso': [(145, 120), (452, 120), (452, 345), (145, 345)],
        'robe': [(125, 318), (465, 318), (465, 595), (125, 595)],
    },
    'priority': ['arm_l', 'arm_r', 'beard', 'head', 'torso', 'robe'],
    'rest': lambda x, y: 'torso' if y < 335 else 'robe',
    'fill': {'torso': ['arm_l', 'arm_r', 'beard', 'head'], 'robe': ['arm_l', 'arm_r']},
    'pivot': {'torso': (305, 335), 'head': (300, 115), 'beard': (300, 105), 'arm_l': (190, 165), 'arm_r': (395, 170), 'robe': (305, 335)},
    'parent': {'torso': None, 'robe': None, 'head': 'torso', 'beard': 'head', 'arm_l': 'torso', 'arm_r': 'torso'},
}

UNBOUND = {
    'src': None,   # written below: the portrait without its corner mark and without the shards
    'parts': {
        'arm_l': [(55, 125), (150, 122), (206, 162), (242, 222), (238, 292), (216, 348), (186, 388), (130, 398), (66, 392), (50, 300)],
        'arm_r': [(398, 232), (442, 222), (492, 236), (545, 242), (545, 390), (474, 384), (424, 348), (403, 300)],
        'beard': [(265, 104), (300, 124), (345, 117), (400, 128), (462, 126), (457, 152), (422, 177), (382, 197), (336, 207), (300, 202), (274, 170)],
        'head': [(252, 26), (348, 26), (357, 80), (352, 116), (336, 128), (300, 134), (268, 128), (252, 100)],
        'torso': [(135, 115), (485, 115), (485, 352), (135, 352)],
        'robe': [(110, 330), (495, 330), (495, 595), (110, 595)],
    },
    'priority': ['arm_l', 'arm_r', 'beard', 'head', 'torso', 'robe'],
    'rest': lambda x, y: 'torso' if y < 340 else 'robe',
    'fill': {'torso': ['arm_l', 'arm_r', 'beard', 'head'], 'robe': ['arm_l', 'arm_r']},
    'pivot': {'torso': (310, 340), 'head': (305, 135), 'beard': (300, 125), 'arm_l': (215, 190), 'arm_r': (415, 245), 'robe': (310, 340)},
    'parent': {'torso': None, 'robe': None, 'head': 'torso', 'beard': 'head', 'arm_l': 'torso', 'arm_r': 'torso'},
}


def save(cid, name, arr):
    Image.fromarray(arr).save(os.path.join(OUT, cid, name + '.png'), optimize=True)


def box_of(mask):
    if not mask.any():
        return {'x0': 0, 'x1': 0, 'y0': 0, 'y1': 0}
    xs = np.nonzero(mask.any(0))[0]; ys = np.nonzero(mask.any(1))[0]
    return {'x0': int(xs[0]), 'x1': int(xs[-1]), 'y0': int(ys[0]), 'y1': int(ys[-1])}


def hot_mask(im):
    """The burning cracks (and the eyes): saturated red-orange, or near-white with a red cast. The face's own skin is
    orange too, so inside the face only the red eyes count."""
    hsv = cv2.cvtColor(np.ascontiguousarray(im[..., :3]), cv2.COLOR_RGB2HSV).astype(int)
    H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    red = (H < 16) | (H > 165)
    hot = (red & (S > 150) & (V > 140)) | ((V > 215) & (S < 140) & (im[..., 0] > 215) & (im[..., 2] < 235))
    yy, xx = np.mgrid[:im.shape[0], :im.shape[1]]
    face = (xx > 258) & (xx < 352) & (yy > 48) & (yy < 138)
    eyes = face & red & (S > 140) & (V > 200) & (yy < 100)
    return ((hot & ~face) | eyes) & (im[..., 3] > 8)


def seal_waist(cid, rows=14):
    """The torso (on the spine) and the robe (on the hips) meet at the belt. When he bends, a thin gap opened between
    them; the torso now also carries the robe's top rows, drawn over the robe, so the two always overlap."""
    d = os.path.join(OUT, cid)
    t = np.array(Image.open(os.path.join(d, 'torso.png')).convert('RGBA'))
    r = np.array(Image.open(os.path.join(d, 'robe.png')).convert('RGBA'))
    top = int(np.nonzero((r[..., 3] > 0).any(1))[0][0])
    band = np.zeros(t.shape[:2], bool); band[top:top + rows] = True
    add = band & (r[..., 3] > 0) & (t[..., 3] == 0)
    t[add] = r[add]
    Image.fromarray(t).save(os.path.join(d, 'torso.png'), optimize=True)


def main():
    # ---- phase 1: the sage
    SL.split('first_awakened', SAGE, False)
    seal_waist('first_awakened')

    # ---- phase 2: the Unbound
    cid = 'first_awakened_unbound'
    d = os.path.join(OUT, cid)
    os.makedirs(d, exist_ok=True)
    im = np.array(Image.open(os.path.join(ROOT, 'assets/coach/first-awakened-unbound.png')).convert('RGBA'))
    H, W = im.shape[:2]
    im[548:, 548:] = 0                                   # the generator's mark in the corner
    solid = (im[..., 3] > 8).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
    body_id = int(np.argmax(st[1:, cv2.CC_STAT_AREA])) + 1
    body = lab == body_id
    # every other island is a shard; three groups by where it floats
    groups = {'shards_a': np.zeros((H, W), bool), 'shards_b': np.zeros((H, W), bool), 'shards_c': np.zeros((H, W), bool)}
    for k in range(1, n):
        if k == body_id or st[k, cv2.CC_STAT_AREA] < 4:
            continue
        cx = st[k, cv2.CC_STAT_LEFT] + st[k, cv2.CC_STAT_WIDTH] / 2
        cy = st[k, cv2.CC_STAT_TOP] + st[k, cv2.CC_STAT_HEIGHT] / 2
        g = 'shards_a' if cx < HEART[0] and cy < 330 else 'shards_b' if cx >= HEART[0] and cy < 330 else 'shards_c'
        groups[g] |= lab == k
    src = im.copy()
    src[~body] = 0
    src_path = os.path.join(d, '_src.png')
    Image.fromarray(src).save(src_path, optimize=True)
    cfg = dict(UNBOUND, src=src_path)
    SL.split(cid, cfg, False)
    seal_waist(cid)
    # the beard's tip streams out over empty air: the torso painted in behind it would show as a patch in the air the
    # moment the beard lifts, so nothing of the torso stays behind the beard right of his shoulder
    t = np.array(Image.open(os.path.join(d, 'torso.png')).convert('RGBA'))
    bm = np.array(Image.open(os.path.join(d, 'beard.png')).convert('RGBA'))[..., 3] > 0
    bm = cv2.dilate(bm.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    xx = np.arange(W)[None, :].repeat(H, 0)
    t[bm & (xx > 385)] = 0
    Image.fromarray(t).save(os.path.join(d, 'torso.png'), optimize=True)
    lay_path = os.path.join(d, 'layout.json')
    layout = json.load(open(lay_path))

    extra = []   # (name, mask, pivot, parent), drawn on top of the parts in this order (back to front)
    for g, m in groups.items():
        a = np.zeros_like(im); a[m] = im[m]
        save(cid, g, a); extra.append((g, m, list(HEART), None))

    # the burning cracks of each part, lifted toward white (the rig fades them in to make the fire flare)
    hot = hot_mask(src)
    hot = cv2.dilate(hot.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    lift = np.array([255, 222, 150], np.float32)
    for part in ['robe', 'torso', 'arm_l', 'arm_r', 'head']:
        lay = np.array(Image.open(os.path.join(d, part + '.png')).convert('RGBA'))
        mine = (lay[..., 3] > 8) & hot
        e = np.zeros_like(lay)
        e[mine, :3] = (lay[mine, :3].astype(np.float32) * 0.4 + lift * 0.6).astype(np.uint8)
        e[mine, 3] = 255
        e[..., 3] = cv2.GaussianBlur(e[..., 3], (3, 3), 0)   # soft edges, still inside the crack (no halo outside it)
        e[..., 3][~cv2.dilate(mine.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)] = 0
        save(cid, 'ember_' + part, e)
        extra.append(('ember_' + part, e[..., 3] > 0, layout['layers'][part]['pivot'], part))

    # the sage and his dark silhouette (the transformation starts from him)
    sage = np.array(Image.open(os.path.join(ROOT, SAGE['src'])).convert('RGBA'))
    save(cid, 'sage', sage); extra.append(('sage', sage[..., 3] > 8, [305, 335], None))
    sd = np.zeros_like(sage); sd[..., :3] = DARK; sd[..., 3] = sage[..., 3]
    save(cid, 'sage_dark', sd); extra.append(('sage_dark', sage[..., 3] > 8, [305, 335], None))

    # the veil: his silhouette in near-black, rings from the heart outward
    sil = body.copy()
    yy, xx = np.mgrid[:H, :W]
    dist = np.hypot(xx - HEART[0], yy - HEART[1])
    dmax = float(dist[sil].max()) + 1
    for k in range(VEILS):
        # each ring reaches 3 px into its neighbours, so no seam of light shows between two rings that are both still dark
        ring = sil & (dist >= dmax * k / VEILS - 3) & (dist < dmax * (k + 1) / VEILS + 3)
        v = np.zeros_like(im); v[..., :3] = DARK; v[ring, 3] = im[ring, 3]
        save(cid, 'veil_%d' % k, v); extra.append(('veil_%d' % k, ring, list(HEART), None))

    for name, m, piv, par in extra:
        layout['layers'][name] = {'file': name + '.png', 'box': box_of(m), 'pivot': piv, 'parent': par}
        layout['order_back_to_front'].append(name)
    layout['source'] = 'assets/coach/first-awakened-unbound.png'
    with open(lay_path, 'w') as f:
        json.dump(layout, f, indent=2)
    print('[extra]', cid, [e[0] for e in extra])


if __name__ == '__main__':
    main()
