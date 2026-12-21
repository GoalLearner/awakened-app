"""W1545 — floor 105, the Architect: the layers of his nine rigs, cut from the paintings for build_rig.py (rigs in
arch_rigs.py). Made the way floor 104's were (split_alch.py). Cut from the NEW paintings (2026-12-13).

    py -3.12 tools/rive/split_arch.py                 (all nine)
    py -3.12 tools/rive/split_arch.py boss_105_vault

  boss_105            the Architect: gaunt, silver hair, gold eyes, the robe lined with blueprints; a ring of gold
                      drafting tools behind his shoulders (two set squares, a ruler, a plumb bob); a gold compass in his
                      lowered near hand, a small glowing gold tower over his raised far hand
  boss_105_foundry    the Foundry: a legless forge-titan; crane arms, a crucible pouring molten gold into molds, a barred
                      furnace belly, a gold mask face
  boss_105_construct  the Construct: a cast-iron soldier, molten gold seams, a gold mask, a great cleaver in its near hand
  boss_105_frame      the Frame: a headless iron-girder giant, a glowing gold ribcage, a small flame in its empty collar,
                      long clawed arms
  boss_105_siege      a Crown: him in black-and-gold siege armour, a huge cannon for a near arm (its mouth red-hot), smoke
  boss_105_vault      a Crown: him in pale steel vault armour, open-visor helm, a vault dial on his chest, a tower shield
  boss_105_oracle     a Crown: him levitating, a third eye, violet arcane circles at both hands, floating shards
  boss_105_reliquary  a Crown: him holding an open chest at his chest, a green-and-violet swirl inside, vials hanging
  boss_105_burning    him burning: screaming, cracked skin with fire in it, the robe burning, the tools molten

Each picture is cut like floor 104's (split_alch.py): the parts that move, and the body with the gaps behind them
painted in. Five of the paintings (the Architect, the Frame, the Vault, the Reliquary, Burning) are cut at the knees and
fade out over their last ~40 px: nothing is carried below the canvas (the fade is clear), and the rigs never move their
foot line (arch_rigs.py's `fade`: a sink becomes a squash about the feet), so the fade never lifts or gets clipped. The
layout says so ("fade": true).
  * gl_<part>: the painted glow of a part, brightened in its own hue and nothing drawn around it. What counts as glow is
    the part's own `kinds`: lines (the blueprint lines and the bright gold: the tower, the compass point, the eyes),
    metal (all the gold of a drafting tool), molten (molten gold and its light), fire (split_alch's orange and white-hot),
    red (the Siege's cannon), violet (the Oracle's circles and eyes), green (the Reliquary's swirl). The rig fades it in
    and out over the part
  * dk_<part>: the glow burnt out to near black, for a death: Burning's cracks inside the robe (the flame tongues over air
    are left out: a black flame reads as a hole); the Foundry's furnace and crucible (its fire and molten gold only)
"""
import json
import math
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import split_layers as SL   # noqa: E402
from split_foes import close_holes_solid   # noqa: E402
from split_alch import emissive as fire_emissive, glow_of as fire_glow_of, dark_of   # noqa: E402

ROOT = SL.ROOT


def circle(c, r, n=48):
    return [(int(round(c[0] + r * math.cos(2 * math.pi * k / n))), int(round(c[1] + r * math.sin(2 * math.pi * k / n)))) for k in range(n)]


RIGS = {
    # W1570: the owner's Midjourney painting (2026-12-20), full body, feet on the canvas: no fade. The compass raised in
    # his near hand toward the hunter, the far hand open; the drafting tools hang at his belt (they stay on the body)
    'boss_105': dict(
        parts={
            # the near arm: the sleeve from the cape's shoulder, the gloved hand and the whole compass it holds up
            'arm_n': [(0, 0), (172, 0), (172, 70), (112, 72), (84, 80), (110, 100), (148, 118), (156, 124), (156, 168), (120, 165),
                      (90, 145), (62, 120), (58, 100), (30, 86), (10, 76), (0, 60)],
            # the far arm: the sleeve from the cape's edge, the open hand
            'arm_f': [(448, 205), (470, 195), (492, 150), (500, 128), (578, 128), (578, 182), (540, 197), (505, 211), (482, 226),
                      (455, 248), (448, 252)],
            'head': [(250, 40), (258, 12), (282, 2), (310, 6), (325, 25), (324, 60), (318, 90), (305, 112), (290, 118), (270, 112),
                     (262, 98), (258, 70)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        clear={'arm_n': [(0, 0), (150, 0), (150, 120), (0, 120)], 'arm_f': [(470, 120), (578, 120), (578, 240), (470, 240)]},
        refill=['head'],
        pivot={'arm_n': (158, 146), 'arm_f': (450, 228), 'head': (288, 118), 'body': (290, 600)},
        glow=['body', 'arm_n', 'head'],
        kinds={'body': ['lines'], 'arm_n': ['metal'], 'head': ['lines']},
    ),
    # W1570: the owner's painting (2026-12-20): him burning, screaming, both burning claws raised, the robe aflame at
    # the hem and the sleeves, the gold cracked with fire
    'boss_105_burning': dict(
        parts={
            'arm_n': [(0, 80), (55, 75), (80, 95), (100, 130), (150, 165), (160, 190), (145, 215), (110, 212), (70, 195), (40, 175), (15, 150),
                      (0, 125)],
            'arm_f': [(470, 165), (500, 140), (530, 115), (540, 78), (595, 72), (595, 140), (580, 160), (555, 185), (520, 205), (485, 210),
                      (468, 195)],
            'head': [(256, 20), (268, 0), (300, 0), (330, 4), (345, 0), (370, 0), (370, 30), (348, 42), (346, 72), (330, 96), (315, 106), (295, 112),
                     (275, 105), (262, 80), (254, 50)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        clear={'arm_n': [(0, 60), (110, 60), (110, 200), (0, 200)], 'arm_f': [(500, 60), (595, 60), (595, 200), (500, 200)],
               'head': [(240, 0), (380, 0), (380, 72), (240, 72)]},
        refill=['head'],
        pivot={'arm_n': (150, 190), 'arm_f': (470, 185), 'head': (292, 110), 'body': (297, 560)},
        glow=['body', 'arm_n', 'arm_f', 'head'],
        dark=['body', 'head'],
        kinds=['fire'],
    ),
    # W1570: the owner's painting (2026-12-20): a furnace on four feet, a crane on its back holding the crucible over its
    # chimney, the pour falling into it, a gold mask, two heavy mechanical arms
    'boss_105_foundry': dict(
        parts={
            # the molten stream from the crucible's lip down into the chimney
            'pour': [(298, 120), (318, 120), (318, 158), (302, 158)],
            # the crucible and the hook it hangs from
            'bucket': [(256, 62), (275, 60), (290, 56), (310, 72), (325, 92), (330, 112), (318, 135), (300, 140), (280, 145), (268, 140),
                       (258, 124), (248, 108), (255, 96), (262, 80)],
            'arm_n': [(0, 500), (60, 495), (120, 520), (170, 560), (215, 600), (225, 660), (200, 710), (150, 730), (90, 720), (50, 690),
                      (10, 640), (0, 590)],
            'arm_f': [(482, 530), (520, 535), (560, 560), (593, 600), (593, 660), (570, 700), (548, 752), (515, 748), (492, 712), (482, 660)],
        },
        priority=['pour', 'bucket', 'arm_n', 'arm_f'],
        fill=['pour', 'bucket', 'arm_n', 'arm_f'],
        clear={'bucket': None, 'pour': None},
        fill_hull=True,   # the near arm hides a deep stretch of the body that opens onto air
        pivot={'pour': (308, 120), 'bucket': (286, 58), 'arm_n': (165, 575), 'arm_f': (485, 580), 'body': (300, 600)},
        glow=['body', 'pour', 'bucket', 'arm_n', 'arm_f'],
        kinds={'body': ['fire', 'molten', 'lines'], 'pour': ['fire', 'molten'], 'bucket': ['fire', 'molten'], 'arm_n': ['lines'], 'arm_f': ['lines']},
        dark=['body', 'bucket'], dark_kinds=['fire', 'molten'], dark_inner=False,
    ),
    # W1570: the owner's painting (2026-12-20): an iron giant, molten gold cracks, a gold slit mask, the great cleaver
    # held upright in its near fist, its blade down by the near leg
    'boss_105_construct': dict(
        parts={
            # the near forearm from the elbow, the fist and the whole cleaver
            'arm_n': [(0, 178), (48, 176), (55, 262), (100, 262), (160, 262), (175, 275), (178, 330), (165, 345), (110, 352), (110, 372),
                      (150, 400), (160, 470), (170, 560), (230, 590), (232, 640), (200, 700), (186, 790), (214, 866), (160, 894), (90, 890),
                      (60, 740), (20, 600), (0, 450)],
            # the far forearm from the elbow and the fist
            'arm_f': [(455, 340), (520, 325), (560, 330), (585, 360), (570, 410), (545, 425), (540, 470), (500, 478), (455, 465), (440, 420),
                      (445, 380)],
            'head': [(300, 30), (308, 8), (325, 0), (345, 6), (353, 28), (352, 70), (345, 95), (325, 102), (305, 95), (300, 70)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        clear={'arm_n': [(0, 150), (165, 150), (165, 900), (0, 900)]},   # left of the leg the cleaver hung over air
        pivot={'arm_n': (172, 300), 'arm_f': (528, 335), 'head': (326, 100), 'body': (300, 520)},
        glow=['body', 'arm_n', 'arm_f', 'head'],
        kinds=['molten', 'lines'],   # the cracks are thin pale gold: 'lines' finds them
    ),
    # W1570: the owner's painting (2026-12-20): a headless girder skeleton on stilt legs, a gold halo floating over its
    # empty collar, both long arms held out, gold claws
    'boss_105_frame': dict(
        islands=False,   # the girders are thin: a strut that only touches an arm at one end stays on the body
        parts={
            'halo': [(284, 0), (372, 0), (372, 62), (284, 62)],
            'arm_n': [(232, 104), (262, 134), (240, 152), (192, 228), (100, 272), (62, 316), (0, 318), (0, 204), (32, 202), (94, 238),
                      (150, 208), (178, 192)],
            'arm_f': [(386, 124), (410, 132), (452, 226), (542, 298), (600, 298), (642, 322), (642, 402), (590, 398), (540, 344), (448, 272),
                      (408, 204), (378, 160)],
        },
        priority=['halo', 'arm_n', 'arm_f'],
        fill=['arm_n', 'arm_f'],
        clear={'halo': None, 'arm_n': None, 'arm_f': None},   # open girders: air behind the arms, nothing painted in
        pivot={'halo': (328, 32), 'arm_n': (245, 125), 'arm_f': (395, 140), 'body': (322, 520)},
        glow=['body', 'halo', 'arm_n', 'arm_f'],
        kinds={'body': ['metal', 'lines'], 'halo': ['metal', 'lines'], 'arm_n': ['metal', 'fire'], 'arm_f': ['metal', 'fire']},
    ),
    # W1570: the owner's painting (2026-12-20): him crowned in black-and-gold siege armour, the far arm a huge cannon
    # raised beside his head (its mouth red-hot, toward us), the near fist hanging
    'boss_105_siege': dict(
        parts={
            'cannon': [(380, 40), (420, 20), (480, 0), (611, 0), (611, 300), (580, 370), (520, 400), (450, 405), (400, 380), (375, 330),
                       (370, 260), (355, 220), (380, 180), (370, 120)],
            'arm_n': [(40, 315), (90, 305), (140, 320), (150, 370), (130, 430), (100, 450), (95, 520), (70, 545), (25, 540), (5, 500),
                      (10, 430), (20, 380)],
            'head': [(222, 30), (272, 30), (275, 70), (300, 95), (298, 130), (285, 150), (250, 160), (215, 148), (205, 120), (205, 90),
                     (222, 70)],
        },
        priority=['cannon', 'arm_n', 'head'],
        fill=['cannon', 'arm_n', 'head'],
        clear={'cannon': [(420, 0), (611, 0), (611, 420), (420, 420)], 'arm_n': [(0, 300), (60, 300), (60, 560), (0, 560)],
               'head': [(200, 0), (300, 0), (300, 80), (200, 80)]},
        refill=['head'],
        thin_off=[[(0, 290), (160, 290), (160, 570), (0, 570)], [(395, 220), (480, 220), (480, 420), (395, 420)]],
        pivot={'cannon': (345, 190), 'arm_n': (100, 318), 'head': (250, 158), 'body': (300, 500)},
        glow=['body', 'cannon', 'head'],
        kinds={'body': ['lines'], 'cannon': ['red', 'fire'], 'head': ['lines']},
    ),
    # W1570: the owner's painting (2026-12-20): him in pale steel, crowned helm, a gear on his belly, a huge gauntlet
    # for the near arm, the far fist gripping a tall tower shield (the blueprint of a cathedral on it)
    'boss_105_vault': dict(
        parts={
            'dial': circle((198, 422), 30),
            # the shield, with the far fist and forearm that grip it
            'shield': [(345, 60), (400, 0), (450, 0), (500, 70), (543, 120), (543, 640), (520, 720), (470, 830), (420, 862), (378, 832),
                       (364, 700), (362, 400), (332, 360), (330, 290), (350, 270)],
            'arm_n': [(10, 318), (90, 312), (112, 340), (142, 470), (136, 522), (100, 548), (60, 548), (28, 522), (4, 450)],
            'head': [(215, 95), (230, 75), (245, 45), (258, 75), (272, 100), (274, 150), (262, 186), (240, 196), (220, 186), (210, 150)],
        },
        priority=['dial', 'shield', 'arm_n', 'head'],
        fill=['dial', 'shield', 'arm_n', 'head'],
        clear={'shield': [(400, 0), (543, 0), (543, 900), (400, 900)], 'arm_n': [(0, 300), (40, 300), (40, 560), (0, 560)]},
        refill=['head'],
        thin_off=[[(320, 250), (400, 250), (400, 880), (320, 880)]],
        pivot={'dial': (198, 422), 'shield': (440, 500), 'arm_n': (60, 318), 'head': (240, 194), 'body': (240, 520)},
        glow=['body', 'shield', 'head'],
        kinds=['lines'],
    ),
    # W1570: the owner's painting (2026-12-20): him standing tall in violet-black robes to the floor, a third eye, both
    # palms open, a violet circle floating over each
    'boss_105_oracle': dict(
        parts={
            'ring_l': [(0, 252), (58, 252), (58, 302), (0, 302)],
            'ring_r': [(515, 260), (578, 260), (578, 310), (515, 310)],
            'hand_l': [(0, 308), (30, 310), (60, 318), (80, 330), (74, 356), (50, 370), (15, 372), (0, 364)],
            'hand_r': [(510, 330), (524, 316), (560, 312), (588, 316), (588, 370), (555, 374), (518, 362)],
            'head': [(250, 40), (262, 10), (285, 0), (305, 5), (318, 30), (318, 70), (310, 92), (292, 102), (272, 96), (258, 75)],
        },
        priority=['ring_l', 'ring_r', 'hand_l', 'hand_r', 'head'],
        fill=['hand_l', 'hand_r', 'head'],
        clear={'ring_l': None, 'ring_r': None, 'hand_l': [(0, 300), (55, 300), (55, 380), (0, 380)],
               'hand_r': [(530, 300), (588, 300), (588, 380), (530, 380)]},
        refill=['head'],
        pivot={'ring_l': (28, 278), 'ring_r': (546, 285), 'hand_l': (70, 340), 'hand_r': (516, 342), 'head': (288, 100), 'body': (290, 520)},
        glow=['body', 'ring_l', 'ring_r', 'head'],
        kinds=['violet'],
    ),
    # W1570: the owner's painting (2026-12-20): him crowned, in gold-and-black robes to the floor, an open gold chest held
    # out on his near hand (a green-and-violet swirl inside), the far hand open
    'boss_105_reliquary': dict(
        parts={
            # the chest and the hand under it
            'chest': [(25, 210), (60, 205), (180, 205), (200, 215), (215, 250), (220, 320), (222, 380), (210, 400), (160, 415), (60, 410),
                      (10, 400), (5, 380), (15, 320), (25, 280)],
            'arm_f': [(340, 250), (360, 235), (395, 225), (412, 232), (405, 270), (385, 290), (355, 292), (340, 280)],
            'head': [(185, 10), (225, 10), (238, 40), (242, 90), (235, 125), (215, 140), (195, 138), (180, 115), (175, 70)],
        },
        priority=['chest', 'arm_f', 'head'],
        fill=['chest', 'arm_f', 'head'],
        fill_hull=True,   # the chest hides a deep stretch of the robe
        clear={'chest': [(0, 190), (100, 190), (100, 420), (0, 420)], 'arm_f': [(370, 210), (449, 210), (449, 300), (370, 300)]},
        refill=['head'],
        pivot={'chest': (110, 400), 'arm_f': (345, 270), 'head': (212, 138), 'body': (225, 560)},
        glow=['body', 'chest', 'head'],
        kinds={'body': ['lines'], 'chest': ['green', 'violet'], 'head': ['lines']},
    ),
}


def kind_mask(lay, kind):
    """how much each pixel is painted glow of one kind (0..1)"""
    if kind == 'fire':
        return fire_emissive(lay)
    a = lay[..., 3].astype(np.float32) / 255.0
    rgb = lay[..., :3].astype(np.float32) / 255.0
    hsv = cv2.cvtColor(np.ascontiguousarray(lay[..., :3]), cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s, v = hsv[..., 0] * 2.0, hsv[..., 1] / 255.0, hsv[..., 2] / 255.0
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    if kind == 'lines':
        # the blueprint lines (thin, light, gold-ish, on dark cloth: not the broad gold trim) and the bright gold (the
        # tower, the compass point, the eyes: near white, warm, in a blob of its own light)
        goldh = ((h >= 26) & (h <= 66)).astype(np.float32)
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
        th = v - cv2.morphologyEx(v, cv2.MORPH_OPEN, k)
        lines = goldh * np.clip((th - 0.1) / 0.12, 0, 1) * np.clip((s - 0.1) / 0.1, 0, 1)
        trim = cv2.blur((goldh * (s > 0.35) * (v > 0.45)).astype(np.float32), (13, 13))
        lines = lines * np.clip((0.35 - trim) / 0.2, 0, 1)
        bright = goldh * np.clip((v - 0.9) / 0.06, 0, 1) * np.clip((s - 0.15) / 0.1, 0, 1)
        bright = bright * np.clip((cv2.blur(bright, (21, 21)) - 0.15) / 0.15, 0, 1)
        m = np.maximum(lines, bright)
    elif kind == 'metal':
        hue = ((h >= 28) & (h <= 64)).astype(np.float32)
        m = hue * np.clip((v - 0.4) / 0.25, 0, 1) * np.clip((s - 0.2) / 0.2, 0, 1)
        m = np.maximum(m, np.clip((v - 0.86) / 0.08, 0, 1) * np.clip((r - b - 0.12) / 0.12, 0, 1))
    elif kind == 'molten':
        hue = ((h >= 14) & (h <= 62)).astype(np.float32)
        m = hue * np.clip((v - 0.72) / 0.15, 0, 1) * np.clip((s - 0.3) / 0.2, 0, 1)
        m = np.maximum(m, np.clip((v - 0.9) / 0.06, 0, 1) * np.clip((r - b - 0.1) / 0.12, 0, 1))
    elif kind == 'red':
        hue = ((h <= 32) | (h >= 340)).astype(np.float32)
        m = hue * np.clip((v - 0.45) / 0.25, 0, 1) * np.clip((s - 0.5) / 0.2, 0, 1)
    elif kind == 'violet':
        hue = ((h >= 255) & (h <= 330)).astype(np.float32)
        m = hue * np.clip((v - 0.45) / 0.25, 0, 1) * np.clip((s - 0.2) / 0.15, 0, 1)
        # the circles' white-hot ink: near white with violet in it
        m = np.maximum(m, np.clip((v - 0.82) / 0.1, 0, 1) * np.clip((b - g - 0.04) / 0.08, 0, 1) * np.clip((r - g - 0.02) / 0.06, 0, 1))
    elif kind == 'green':
        hue = ((h >= 85) & (h <= 175)).astype(np.float32)
        m = hue * np.clip((v - 0.45) / 0.25, 0, 1) * np.clip((s - 0.25) / 0.2, 0, 1)
    else:
        raise ValueError(kind)
    return m * a


def kinds_of(cfg, part):
    k = cfg.get('kinds', ['lines'])
    if isinstance(k, dict):
        return k.get(part, k.get('body', ['lines']))
    return k


def emissive(lay, kinds):
    m = np.zeros(lay.shape[:2], np.float32)
    for k in kinds:
        m = np.maximum(m, kind_mask(lay, k))
    return m


def glow_of(lay, m, kinds):
    """the part's glow, brightened in its own hue; only where it is painted (a touch of softness, nothing around it)"""
    if kinds == ['fire']:
        return fire_glow_of(lay, m)
    rgb = lay[..., :3].astype(np.float32)
    hot = rgb * (255.0 / np.maximum(rgb.max(axis=2, keepdims=True), 1.0))
    hot = hot * 0.75 + 255.0 * 0.25
    col = rgb * 0.4 + hot * 0.6   # keeps the painting's own detail (a flat wash reads as a blob)
    al = cv2.GaussianBlur(m, (0, 0), 0.9)
    al = np.clip(np.maximum(al, m) * 1.05, 0, 1) * (lay[..., 3] > 0)
    o = np.zeros_like(lay)
    o[..., :3] = np.clip(col, 0, 255).astype(np.uint8)
    o[..., 3] = (al * 255).astype(np.uint8)
    return o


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
    layout = {'character': cid, 'source': src_rel, 'size': [W, H], 'ext': 0, 'fade': bool(cfg.get('fade')), 'order_back_to_front': [], 'layers': {}}
    arrs = {n: np.array(Image.open(os.path.join(sd, n + '.png')).convert('RGBA')) for n in lay['order_back_to_front']}
    # W1545: `give` [(from, to, alpha below, polygon)] — the see-through haze a part's polygon took (the tower's halo
    # between the fingers) goes to the part it belongs to, so a halo is never cut in two (a seam opens when they move)
    for fr, to, amax, poly in cfg.get('give', ()):
        m = (arrs[fr][..., 3] > 0) & (src[..., 3] < amax) & SL.poly_mask((H, W), poly)
        arrs[to][m] = src[m]
        arrs[fr][m] = 0
        for n in (fr, to):
            Image.fromarray(arrs[n]).save(os.path.join(sd, n + '.png'))
    # split_layers drops small islands as specks; here a thin island is often meant (the halo's ring between the
    # instruments, a free shard, a chain link): every painted pixel no layer kept goes back, to the part whose polygon
    # holds it, else the body
    covered = np.zeros((H, W), bool)
    for n in arrs:
        covered |= arrs[n][..., 3] > 0
    lost = (src[..., 3] > 8) & ~covered
    if lost.any():
        for p in cfg['priority']:
            m = lost & SL.poly_mask((H, W), cfg['parts'][p])
            arrs[p][m] = src[m]
            lost &= ~m
        # just outside a polygon (a cape's outline, the compass's haze): the nearest part, so no sliver stays behind
        dist = np.stack([cv2.distanceTransform((~SL.poly_mask((H, W), cfg['parts'][p])).astype(np.uint8), cv2.DIST_L2, 3) for p in cfg['priority']])
        near, dmin = np.argmin(dist, axis=0), dist.min(axis=0)
        for i, p in enumerate(cfg['priority']):
            m = lost & (near == i) & (dmin <= 14)
            arrs[p][m] = src[m]
            lost &= ~m
        arrs['body'][lost] = src[lost]
        for n in arrs:
            Image.fromarray(arrs[n]).save(os.path.join(sd, n + '.png'))
    # a piece of a part that its polygon missed (a fingertip, a chain link) would be left on the body and stay behind
    # when the part moves: every small piece of the body not joined to its main mass goes to the nearest part
    body = arrs['body']
    nb, lab, stats, _ = cv2.connectedComponentsWithStats((body[..., 3] > 8).astype(np.uint8), connectivity=8)
    if nb > 2:
        main = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        dist = {p: cv2.distanceTransform((arrs[p][..., 3] <= 8).astype(np.uint8), cv2.DIST_L2, 3) for p in cfg['priority']}
        for k in range(1, nb):
            if k == main or stats[k, cv2.CC_STAT_AREA] > stats[main, cv2.CC_STAT_AREA] * 0.02:
                continue
            m = lab == k
            near = min(cfg['priority'], key=lambda p: float(dist[p][m].min()))
            if float(dist[near][m].min()) > 24:
                continue
            # islands=False (the halo's ring, the Oracle's free shards): only a sliver that lies along a part (an
            # outline just past its polygon) goes with it; an arc or a shard that only touches one at an end stays
            if not cfg.get('islands', True) and float((dist[near][m] <= 4).mean()) < 0.3:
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
            # where a part hung over air (an instrument, a chain, a charm), air stays behind it when it moves
            own = ((arr[..., 3] >= 128) & ~front).astype(np.uint8)
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))
            hull = cv2.morphologyEx(own, cv2.MORPH_CLOSE, k)
            fl = np.pad(1 - hull, 1, constant_values=1).astype(np.uint8)
            mk = np.zeros((fl.shape[0] + 2, fl.shape[1] + 2), np.uint8)
            cv2.floodFill(fl, mk, (0, 0), 2)
            hull = (hull > 0) | (fl[1:-1, 1:-1] != 2)
            soft = cv2.GaussianBlur(hull.astype(np.float32), (0, 0), 2.0)
            arr[..., 3] = np.where(front, (arr[..., 3] * np.clip(soft * 2 - 1, 0, 1)).astype(np.uint8), arr[..., 3])
            if cfg.get('fill_hull'):
                # a part as big as the Siege's cannons hides a whole stretch of the body that opens onto air at its
                # ends: paint it in up to the body's own convex outline, so a recoil shows stone, not air
                ownp = cv2.findNonZero(((arr[..., 3] >= 128) & ~front).astype(np.uint8))
                hz = np.zeros((H, W), np.uint8)
                cv2.fillPoly(hz, [cv2.convexHull(ownp)], 1)
                hole = (hz > 0) & front & (arr[..., 3] < 128)
                if hole.any():
                    base = arr.copy()
                    base[arr[..., 3] < 128, :3] = 0
                    filled = cv2.inpaint(np.ascontiguousarray(base[..., :3]), ((arr[..., 3] < 128).astype(np.uint8) * 255), 15, cv2.INPAINT_TELEA)
                    arr[hole, :3] = (filled[hole].astype(np.float32) * 0.8).astype(np.uint8)
                    arr[hole, 3] = 255
            # W1545: `clear` — parts that hung over air (the ring's tools, the tower): nothing is painted in behind them,
            # the air stays (a ring arc behind a ruler just has a gap there). {part: None | polygon it applies inside}
            for cp, poly in (cfg.get('clear') or {}).items():
                pm = np.array(Image.open(os.path.join(sd, cp + '.png')).convert('RGBA'))[..., 3] > 0
                pm |= SL.poly_mask((H, W), cfg['parts'][cp])   # split_layers paints in under the whole polygon
                pm = cv2.dilate(pm.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))) > 0
                if poly:
                    lim = np.zeros((H, W), np.uint8)
                    cv2.fillPoly(lim, [np.array(poly, np.int32)], 1)
                    pm &= lim > 0
                arr[pm, 3] = 0
            # W1570: `thin_off` [polygons] — inside them, the thin outline scraps a cut part left on the body (they would float
            # when the part moves): whatever a 7 px opening wipes out goes, the body's own thick edge stays
            for poly in cfg.get('thin_off') or ():
                lim = SL.poly_mask((H, W), poly)
                solid = (arr[..., 3] > 8).astype(np.uint8)
                kept = cv2.dilate(cv2.morphologyEx(solid, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))),
                                  cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
                arr[lim & (solid > 0) & (kept == 0), 3] = 0
            # `refill` — parts over painted cloth (the compass over the cape): the paint behind them painted in again
            # from the cloth right round them only (a small reach: the thin legs leave thin strips, not a smear)
            for rp in cfg.get('refill') or ():
                pm = np.array(Image.open(os.path.join(sd, rp + '.png')).convert('RGBA'))[..., 3] > 0
                pm |= SL.poly_mask((H, W), cfg['parts'][rp])   # split_layers paints in under the whole polygon
                pm = cv2.dilate(pm.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
                # colour and cover both painted in (premultiplied): over air the cover comes out ~0, so air stays air
                known = ~(front | pm)
                al = np.where(known, arr[..., 3], 0).astype(np.float32) / 255.0
                pre = (arr[..., :3].astype(np.float32) * al[..., None]).astype(np.uint8)
                msk = (~known).astype(np.uint8) * 255
                fp = cv2.inpaint(np.ascontiguousarray(pre), msk, 4, cv2.INPAINT_NS).astype(np.float32)
                fa = cv2.inpaint((al * 255).astype(np.uint8), msk, 4, cv2.INPAINT_NS).astype(np.float32) / 255.0
                fa = np.clip((fa - 0.35) / 0.4, 0, 1)   # a firm edge: half-covered strips read as smears
                rgb = np.clip(fp / np.maximum(cv2.inpaint((al * 255).astype(np.uint8), msk, 4, cv2.INPAINT_NS)[..., None].astype(np.float32) / 255.0, 1e-3), 0, 255)
                arr[pm, :3] = rgb[pm].astype(np.uint8)
                arr[pm, 3] = (fa[pm] * 255).astype(np.uint8)
            # leftover paint in the air: a small island of the body that is mostly painted-in fill (behind a blade's
            # edge) would float when the part in front of it moves
            nb2, lab2, st2, _ = cv2.connectedComponentsWithStats((arr[..., 3] > 8).astype(np.uint8), connectivity=8)
            if nb2 > 2:
                main2 = 1 + int(np.argmax(st2[1:, cv2.CC_STAT_AREA]))
                for k2 in range(1, nb2):
                    if k2 == main2 or st2[k2, cv2.CC_STAT_AREA] > st2[main2, cv2.CC_STAT_AREA] * 0.05:
                        continue
                    mm = lab2 == k2
                    if float(front[mm].mean()) > 0.6:
                        arr[mm] = 0
            Image.fromarray(arr).save(p)
        arrs[n] = arr

    def put(name, arr, base=None):
        arr = arr.copy()
        arr[arr[..., 3] == 0, :3] = 0   # nothing stored under clear pixels (a glow layer is mostly clear)
        Image.fromarray(arr).save(os.path.join(D, name + '.png'), optimize=True)
        a = arr[..., 3] > 8
        ys, xs = np.nonzero(a)
        box = {'x0': int(xs.min()), 'x1': int(xs.max()), 'y0': int(ys.min()), 'y1': int(ys.max())}
        src_l = lay['layers'][base or name]
        layout['layers'][name] = {'file': name + '.png', 'box': box, 'pivot': src_l['pivot'], 'parent': None}
        layout['order_back_to_front'].append(name)

    for n in lay['order_back_to_front']:   # back to front: body first
        put(n, arrs[n])
        if n in cfg.get('glow', ()):
            kinds = kinds_of(cfg, n)
            m = emissive(arrs[n], kinds)
            if n in cfg.get('dark', ()):
                md = emissive(arrs[n], cfg['dark_kinds']) if cfg.get('dark_kinds') else m
                if cfg.get('dark_inner', True):
                    # only the cracks inside the robe: a flame tongue over air would burn out to a black shape
                    inner = cv2.erode((arrs[n][..., 3] > 128).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))
                    md = md * cv2.GaussianBlur(inner.astype(np.float32), (0, 0), 3.0)
                put('dk_' + n, dark_of(arrs[n], md), base=n)
            g = glow_of(arrs[n], m, kinds)
            if (g[..., 3] > 8).sum() < 30:
                print('  [%s] no painted glow on %s (%s): no gl_ layer' % (cid, n, '+'.join(kinds)))
                continue
            put('gl_' + n, g, base=n)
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
