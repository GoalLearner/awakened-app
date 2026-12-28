"""Floor 100's two rigs: the layers of The First Awakened (the robed sage, phase 1) and of The First Awakened,
Unbound (phase 2), cut from his pictures for build_rig.py. W1645: the owner's new paintings (2026-12-27, cut_fa.py).

    py -3.12 tools/rive/split_fa.py

Both pictures show the same man in the same stance, both arms held away from him, so both rigs are cut the same way:
arms (sleeve, cuff, hand), the hanging part of each sleeve on its own (it swings after the arm), the two shoulder
plates (they stay on the body and cover the shoulder), beard, head, torso, robe, shoes (they stay on the ground).
The Unbound rig also gets the layers its fire and its transformation need:
  * fire_l / fire_r / fire_l2 / fire_r2: flame tongues over his forearms, painted fire lifted from the owner's first
    fire painting of him (_art/flames.png: fire over plain air)
  * shards_a / shards_b / shards_c: sparks and cinders from the same painting, in three groups that drift apart
  * ember_<part>: the burning cracks of that part, lifted toward white. The rig fades them up and down, so the cracks
    flare and cool in the art itself (no glow is drawn around him)
  * sage, sage_dark: the phase 1 picture, and its silhouette in near-black, for the start of the transformation
  * veil_0 .. veil_7: his own silhouette in near-black, each from its own radius outward. The transformation fades
    them out one after another, so the fire spreads from his chest to the edges
"""
import json
import os
import sys
from multiprocessing import Process

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import split_layers as SL   # noqa: E402
from cut_fa import SCALE, OX, OY, SHOES   # noqa: E402
from split_alch import emissive, glow_of   # noqa: E402

ROOT = SL.ROOT
OUT = SL.OUT
DARK = (20, 8, 14)          # the silhouette's colour: near-black, a little crimson
VEILS = 8


def C(x, y):
    """a point of the painting (960x1200) on the 600x600 canvas"""
    return (int(round(x * SCALE + OX)), int(round(y * SCALE + OY)))


def P(*pts):
    return [C(*p) for p in pts]


HEART = C(490, 400)         # where the fire starts (the chest)
PRIORITY = ['paul_l', 'paul_r', 'arm_l', 'arm_r', 'drape_l', 'drape_r', 'beard', 'head', 'torso', 'feet', 'robe']
FILL = {'torso': ['arm_l', 'arm_r', 'drape_l', 'drape_r', 'beard', 'head', 'paul_l', 'paul_r'],
        'robe': ['arm_l', 'arm_r', 'drape_l', 'drape_r'], 'arm_l': ['paul_l'], 'arm_r': ['paul_r'],
        'drape_l': ['arm_l'], 'drape_r': ['arm_r'], 'head': ['beard'], 'feet': ['robe']}
PIVOT = {'torso': C(455, 530), 'head': C(455, 215), 'beard': C(450, 200), 'arm_l': C(330, 365), 'arm_r': C(625, 365),
         'drape_l': C(300, 500), 'drape_r': C(650, 480), 'paul_l': C(345, 320), 'paul_r': C(590, 300), 'robe': C(455, 530), 'feet': C(455, 1130)}
PARENT = {'torso': None, 'robe': None, 'feet': None, 'head': 'torso', 'beard': 'head', 'arm_l': 'torso', 'arm_r': 'torso',
          'drape_l': 'arm_l', 'drape_r': 'arm_r', 'paul_l': 'torso', 'paul_r': 'torso'}
COMMON = {
    'beard': P((392, 205), (402, 196), (428, 197), (440, 204), (462, 199), (480, 206), (502, 200), (516, 225), (512, 265), (500, 300), (475, 322),
               (448, 336), (420, 325), (400, 305), (388, 275), (386, 235)),
    'head': P((380, 75), (520, 75), (545, 185), (532, 204), (505, 212), (380, 212)),
    'torso': P((285, 165), (705, 165), (705, 531), (285, 531)),
    'robe': P((230, 531), (740, 531), (740, 1150), (230, 1150)),
}


def cfg(src, parts):
    return {'src': src, 'parts': {**COMMON, 'feet': None, **parts}, 'priority': PRIORITY, 'fill': FILL, 'pivot': PIVOT, 'parent': PARENT}


SAGE = cfg('assets/coach/first-awakened-speaking.png', {
    'paul_l': P((390, 230), (400, 255), (392, 300), (380, 322), (350, 337), (296, 382), (286, 374), (316, 330), (314, 288), (350, 258)),
    'paul_r': P((500, 292), (512, 240), (520, 203), (560, 200), (612, 222), (664, 285), (664, 302), (688, 352), (682, 378), (655, 364), (625, 360), (580, 370),
                (552, 324), (540, 320)),
    'arm_l': P((288, 384), (322, 335), (352, 342), (364, 380), (358, 450), (346, 480), (345, 590), (318, 582), (288, 545), (262, 502), (235, 524), (205, 532), (150, 568),
               (102, 550), (102, 488), (175, 462), (215, 442), (250, 422), (270, 402)),
    'arm_r': P((546, 345), (560, 372), (600, 365), (684, 370), (697, 405), (722, 438), (770, 450), (775, 525), (718, 552), (690, 524), (662, 496), (648, 474), (628, 502),
               (608, 560), (602, 604), (588, 592), (578, 520), (568, 460), (550, 420)),
    'drape_l': P((226, 512), (262, 488), (290, 520), (345, 585), (342, 640), (322, 724), (286, 706), (255, 630)),
    'drape_r': P((598, 604), (606, 555), (628, 498), (648, 470), (692, 505), (700, 540), (742, 535), (755, 600), (738, 628), (704, 652), (718, 700), (702, 750), (668, 738),
                 (625, 690), (600, 640)),
})
UNBOUND = cfg(None, {
    'paul_l': P((388, 190), (402, 200), (402, 300), (385, 322), (352, 345), (345, 372), (290, 402), (276, 380), (290, 330), (312, 295), (296, 215), (345, 205)),
    'paul_r': P((500, 300), (508, 240), (520, 200), (545, 165), (600, 165), (660, 178), (672, 260), (690, 310), (700, 390), (650, 388), (595, 392), (565, 372), (548, 335)),
    'arm_l': P((284, 402), (322, 372), (352, 345), (364, 385), (358, 455), (345, 480), (345, 600), (322, 580), (302, 520), (285, 510), (242, 552), (215, 582), (152, 582),
               (152, 520), (222, 495), (215, 445), (260, 410)),
    'arm_r': P((558, 372), (595, 388), (690, 384), (712, 420), (732, 480), (722, 520), (704, 500), (686, 502), (686, 545), (678, 566), (662, 574), (644, 572), (627, 556), (612, 538),
               (613, 512), (614, 488), (600, 510), (594, 545), (592, 600), (578, 600), (575, 520), (566, 460), (552, 420)),
    'drape_l': P((230, 548), (285, 500), (308, 520), (325, 580), (345, 600), (335, 660), (322, 725), (288, 706), (255, 630)),
    'drape_r': P((582, 600), (594, 540), (612, 490), (640, 470), (700, 490), (728, 510), (728, 640), (704, 748), (668, 742), (630, 690), (590, 635)),
})

# the flame tongues: (outline in flames.png, the point they rise from, where that point sits on his painting, scale, mirrored)
FIRE = {
    'fire_l': ([(150, 545), (140, 470), (165, 425), (190, 375), (225, 320), (268, 325), (262, 375), (240, 420), (262, 455), (232, 478), (205, 520), (188, 552)],
               (185, 548), (232, 524), 1.4, False),
    'fire_r': ([(712, 350), (760, 330), (770, 262), (806, 258), (835, 330), (842, 400), (838, 470), (815, 512), (778, 518), (752, 488), (752, 440), (715, 418)],
               (775, 512), (672, 524), 1.3, False),
    'fire_l2': ([(175, 860), (182, 800), (205, 720), (225, 700), (250, 640), (288, 640), (282, 690), (262, 730), (248, 780), (235, 815), (212, 850), (215, 890), (190, 905)],
                (200, 895), (262, 500), 0.95, True),
    'fire_r2': ([(665, 700), (690, 690), (735, 700), (762, 735), (748, 795), (722, 798), (738, 745), (700, 722)],
                (735, 795), (632, 500), 1.6, True),
}


def save(cid, name, arr):
    Image.fromarray(arr).save(os.path.join(OUT, cid, name + '.png'), optimize=True)


def box_of(mask):
    if not mask.any():
        return {'x0': 0, 'x1': 0, 'y0': 0, 'y1': 0}
    xs = np.nonzero(mask.any(0))[0]; ys = np.nonzero(mask.any(1))[0]
    return {'x0': int(xs[0]), 'x1': int(xs[-1]), 'y0': int(ys[0]), 'y1': int(ys[-1])}


def seal_waist(cid, rows=12):
    """The torso (on the spine) and the robe (on the hips) meet at the belt. When he bends, a thin gap opened between
    them; the torso also carries the robe's top rows, drawn over the robe, so the two always overlap."""
    d = os.path.join(OUT, cid)
    t = np.array(Image.open(os.path.join(d, 'torso.png')).convert('RGBA'))
    r = np.array(Image.open(os.path.join(d, 'robe.png')).convert('RGBA'))
    top = C(0, 531)[1]
    band = np.zeros(t.shape[:2], bool); band[top:top + rows] = True
    add = band & (r[..., 3] > 0) & (t[..., 3] == 0)
    t[add] = r[add]
    Image.fromarray(t).save(os.path.join(d, 'torso.png'), optimize=True)


# how far the painted-in part of the torso and the robe may reach
SHAPE = {'torso': P((300, 150), (690, 150), (690, 380), (578, 440), (564, 545), (352, 545), (350, 440), (300, 400)),
         'robe': P((340, 525), (606, 525), (672, 790), (740, 1150), (230, 1150), (250, 900), (318, 740))}


def tidy(cid, src_rel):
    """each part in one piece: islands cut off from it are dropped (a painted-in patch would float when the part in front
    moves), and any pixel of the picture that then belongs to no part goes to the part next to it"""
    d = os.path.join(OUT, cid)
    src = np.array(Image.open(os.path.join(ROOT, src_rel)).convert('RGBA'))
    lays = {p: np.array(Image.open(os.path.join(d, p + '.png')).convert('RGBA')) for p in PRIORITY}
    for p, l in lays.items():
        n, lab, st, _ = cv2.connectedComponentsWithStats((l[..., 3] > 0).astype(np.uint8), connectivity=8)
        keep = 2 if p == 'feet' else 1
        for k in np.argsort(-st[1:, cv2.CC_STAT_AREA])[keep:]:
            l[lab == k + 1] = 0
    if cid == 'first_awakened_unbound':
        # his far fist hangs before his own dark sleeve: the dark between the two stays with the sleeve
        a, dr = lays['arm_r'], lays['drape_r']
        zone = SL.poly_mask(a.shape[:2], P((600, 500), (730, 500), (730, 590), (600, 590)))
        lit = cv2.morphologyEx(((a[..., :3].max(-1) > 58) & zone & (a[..., 3] > 0)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
        gone = zone & (a[..., 3] > 0) & ~lit
        dr[gone] = a[gone]; a[gone] = 0
    miss = (src[..., 3] > 0) & ~np.any([l[..., 3] > 0 for l in lays.values()], axis=0)
    names = [p for p in PRIORITY if p != 'torso']
    near = np.argmin([cv2.distanceTransform((lays[p][..., 3] == 0).astype(np.uint8), cv2.DIST_L2, 3) for p in names], axis=0)
    for i, p in enumerate(names):
        m = miss & (near == i)
        lays[p][m] = src[m]
    for p, l in lays.items():
        # what was painted in behind another part stays in shadow (a bright rim smeared under the sleeve showed as a speck)
        owned = (np.abs(l[..., :3].astype(int) - src[..., :3]).max(-1) < 3) & (src[..., 3] > 0)
        lum = l[..., :3].mean(-1)
        painted = (l[..., 3] > 0) & ~owned
        if p in SHAPE:       # ... and inside his own outline: past the waist it showed as a dark lump once the sleeve lifted
            l[painted & ~SL.poly_mask(lum.shape, SHAPE[p])] = 0
            n, lab, st, _ = cv2.connectedComponentsWithStats((l[..., 3] > 0).astype(np.uint8), connectivity=8)
            l[(lab > 0) & (lab != 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA])))] = 0
        if p != 'head':      # (behind the beard it is his own cheek and hair)
            dim = painted & (lum > 46)
            l[dim, :3] = (l[dim, :3] * (46 / lum[dim])[:, None]).astype(np.uint8)
        if p == 'feet':      # the ankles, in the dark under the hem, for when the hem lifts
            up = np.zeros(lum.shape, np.uint8)
            m = (l[..., 3] > 128).astype(np.uint8)
            for k in range(1, 19):
                up[:-k] |= m[k:]
            up = (up > 0) & (l[..., 3] < 255) & (np.arange(600)[:, None] < C(0, 1118)[1])
            xs = np.arange(600)[None, :]
            up &= ((xs > C(368, 0)[0]) & (xs < C(452, 0)[0])) | ((xs > C(598, 0)[0]) & (xs < C(652, 0)[0]))
            l[up] = (16, 12, 13, 255)
        Image.fromarray(l).save(os.path.join(d, p + '.png'), optimize=True)
    lp = os.path.join(d, 'layout.json'); lay = json.load(open(lp))
    for p, l in lays.items():
        lay['layers'][p]['box'] = box_of(l[..., 3] > 0)
    json.dump(lay, open(lp, 'w'), indent=2)


def split(cid, spec):
    """SL.split, with the shoes given as one mask of two outlines"""
    keep = SL.poly_mask
    shoes = [np.array(P(*s), np.int32) for s in SHOES]

    def pm(shape, pts):
        if pts is not None:
            return keep(shape, pts)
        m = np.zeros(shape, np.uint8)
        for s in shoes:
            cv2.fillPoly(m, [s], 255)
        m = cv2.dilate(m, np.ones((5, 5), np.uint8))
        m[:C(0, 1092)[1]] = 0
        return m > 0
    SL.poly_mask = pm
    try:
        SL.split(cid, spec, False)
    finally:
        SL.poly_mask = keep
    tidy(cid, spec['src'])
    seal_waist(cid)


def fire_matte(rgb):
    """painted fire over grey air: how much of each pixel is fire, and its colour without the air"""
    air = cv2.GaussianBlur(np.median(rgb[:, list(range(0, 40)) + list(range(920, 960))], axis=1, keepdims=True).repeat(rgb.shape[1], 1), (0, 0), 8)
    up = np.clip(rgb - air, 0, 1)
    a = np.clip((up[..., 0] - 0.07) / 0.42, 0, 1)
    a = a * np.clip((rgb[..., 0] - rgb[..., 2] - 0.08) / 0.14, 0, 1)
    al = np.maximum(a[..., None], 0.02)
    return np.clip((rgb - air * (1 - al)) / al, 0, 1), a


def put(col, a, frm, to, scale, flip):
    """a cut of flames.png onto the canvas: `frm` (its pixels) lands on `to` (his painting's pixels)"""
    s = scale * SCALE * (-1 if flip else 1)
    tx, ty = to[0] * SCALE + OX, to[1] * SCALE + OY
    M = np.array([[s, 0, tx - s * frm[0]], [0, abs(s), ty - abs(s) * frm[1]]], np.float32)
    pm = np.dstack([col * a[..., None], a]).astype(np.float32)
    pm = cv2.GaussianBlur(pm, (0, 0), 0.6)
    o = cv2.warpAffine(pm, M, (600, 600), flags=cv2.INTER_AREA)
    al = np.maximum(o[..., 3:], 0.004)
    r = np.dstack([np.clip(o[..., :3] / al, 0, 1), np.clip(o[..., 3], 0, 1)])
    r = (r * 255 + 0.5).astype(np.uint8)
    r[r[..., 3] < 8] = 0
    return r


def sage():
    split('first_awakened', SAGE)


def unbound():
    cid = 'first_awakened_unbound'
    d = os.path.join(OUT, cid)
    os.makedirs(d, exist_ok=True)
    src_rel = 'assets/coach/first-awakened-unbound.png'
    im = np.array(Image.open(os.path.join(ROOT, src_rel)).convert('RGBA'))
    H, W = im.shape[:2]
    split(cid, dict(UNBOUND, src=src_rel))
    lay_path = os.path.join(d, 'layout.json')
    layout = json.load(open(lay_path))
    extra = []   # (name, mask, pivot, parent), drawn on top of the parts in this order (back to front)

    # the fire over his arms, and the sparks
    fl = np.array(Image.open(os.path.join(d, '_art', 'flames.png')).convert('RGB')).astype(np.float32) / 255
    col, a = fire_matte(fl)
    used = np.zeros(a.shape, bool)
    for name, (pts, frm, to, scale, flip) in FIRE.items():
        m = SL.poly_mask(a.shape, pts)
        used |= m
        soft = np.clip(cv2.GaussianBlur(m.astype(np.float32), (0, 0), 5) * 2 - 1, 0, 1)
        cloth = np.clip((col[..., 1] / np.maximum(col[..., 0], 0.05) - 0.2) / 0.12, 0, 1)   # (the red ribbon behind the flames is no fire)
        lay = put(col, a * soft * cloth, frm, to, scale, flip)
        save(cid, name, lay); extra.append((name, lay[..., 3] > 0, list(C(*to)), None))
    # sparks: the small bright islands floating clear of him
    solid = (a > 0.25).astype(np.uint8)
    n, lab, st, cen = cv2.connectedComponentsWithStats(solid, connectivity=8)
    spots = []
    warm = col[..., 0] - col[..., 2]   # (a loose grey hair is no spark)
    for k in range(1, n):
        x, y, w, h, area = st[k]
        if 4 <= area <= 260 and max(w, h) < 40 and not used[int(cen[k][1]), int(cen[k][0])] and (cen[k][0] < 270 or cen[k][0] > 700 or cen[k][1] < 200) and cen[k][1] < 1000 and warm[lab == k].mean() > 0.32:
            spots.append((k, area))
    spots = sorted(spots, key=lambda t: -t[1])[:39]
    rng = np.random.default_rng(100)
    groups = {'shards_a': np.zeros((H, W, 4), np.uint8), 'shards_b': np.zeros((H, W, 4), np.uint8), 'shards_c': np.zeros((H, W, 4), np.uint8)}
    sil = im[..., 3] > 20
    clear = cv2.distanceTransform((~sil).astype(np.uint8), cv2.DIST_L2, 3)
    for i, (k, area) in enumerate(spots):
        g = ('shards_a', 'shards_b', 'shards_c')[i % 3]
        x, y, w, h, _ = st[k]
        for _try in range(200):
            cx = {'shards_a': rng.uniform(70, 230), 'shards_b': rng.uniform(400, 545), 'shards_c': rng.choice([rng.uniform(80, 190), rng.uniform(440, 540)])}[g]
            cy = rng.uniform(40, 330) if g != 'shards_c' else rng.uniform(300, 520)
            if 8 < clear[int(cy), int(cx)] < 75:
                break
        pad = 3
        cut = np.zeros(a.shape, np.float32)
        cut[max(0, y - pad):y + h + pad, max(0, x - pad):x + w + pad] = 1
        s = float(np.clip(8.0 / max(w, h), 0.9, 1.6)) * float(rng.uniform(0.6, 1.3))
        lay = put(np.clip(col * np.array([1.0, 1.0, 0.7]) + np.array([0.12, 0.2, 0.02]), 0, 1), np.clip(a * cut * 1.6, 0, 1), (x + w / 2, y + h / 2), ((cx - OX) / SCALE, (cy - OY) / SCALE), s, bool(rng.integers(2)))
        m = lay[..., 3] > groups[g][..., 3]
        groups[g][m] = lay[m]
    for g, lay in groups.items():
        save(cid, g, lay); extra.append((g, lay[..., 3] > 0, list(HEART), None))

    # the burning cracks of each part, lifted toward white (the rig fades them in to make the fire flare)
    yy, xx = np.mgrid[:H, :W]
    face = (yy < C(0, 215)[1]) & (xx > C(395, 0)[0]) & (xx < C(520, 0)[0])
    eyes = face & (yy > C(0, 150)[1]) & (yy < C(0, 176)[1])
    hand_l = (xx < C(238, 0)[0]) & (yy > C(0, 500)[1])
    hand_r = SL.poly_mask((H, W), P((608, 505), (684, 505), (690, 575), (606, 575)))
    for part in ['robe', 'torso', 'arm_l', 'arm_r', 'drape_l', 'drape_r', 'paul_l', 'paul_r', 'head']:
        lay = np.array(Image.open(os.path.join(d, part + '.png')).convert('RGBA'))
        m = emissive(lay)
        m[(face & ~eyes) | hand_l | hand_r] = 0
        e = glow_of(lay, m)
        e[e[..., 3] < 10] = 0
        save(cid, 'ember_' + part, e)
        extra.append(('ember_' + part, e[..., 3] > 0, layout['layers'][part]['pivot'], part))

    # the sage and his dark silhouette (the transformation starts from him)
    sage = np.array(Image.open(os.path.join(ROOT, SAGE['src'])).convert('RGBA'))
    save(cid, 'sage', sage); extra.append(('sage', sage[..., 3] > 8, list(C(455, 530)), None))
    sd = np.zeros_like(sage); sd[..., :3] = DARK; sd[..., 3] = sage[..., 3]
    save(cid, 'sage_dark', sd); extra.append(('sage_dark', sage[..., 3] > 8, list(C(455, 530)), None))

    # the veil: his silhouette in near-black, rings from the heart outward
    body = im[..., 3] > 8
    dist = np.hypot(xx - HEART[0], yy - HEART[1])
    dmax = float(dist[body].max()) + 1
    for k in range(VEILS):
        # each veil covers everything past its own radius, with a soft inner edge: lifted one after another, the dark
        # draws back from his chest outward with no seam and no hard rim
        soft = np.clip((dist - dmax * k / VEILS) / 30 + (1 if k == 0 else 0), 0, 1)
        ring = body & (soft > 0)
        v = np.zeros_like(im); v[..., :3] = DARK; v[..., 3] = (im[..., 3] * soft * body).astype(np.uint8)
        save(cid, 'veil_%d' % k, v); extra.append(('veil_%d' % k, ring, list(HEART), None))

    for name, m, piv, par in extra:
        layout['layers'][name] = {'file': name + '.png', 'box': box_of(m), 'pivot': list(piv), 'parent': par}
        layout['order_back_to_front'].append(name)
    with open(lay_path, 'w') as f:
        json.dump(layout, f, indent=2)
    print('[extra]', cid, [e[0] for e in extra], 'sparks', len(spots))


if __name__ == '__main__':
    ps = [Process(target=f) for f in (sage, unbound)]
    [q.start() for q in ps]; [q.join() for q in ps]
    sys.exit(max(q.exitcode for q in ps))
