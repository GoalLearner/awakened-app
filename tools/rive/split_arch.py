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
    'boss_105': dict(
        fade=True,
        islands=False,   # the ring's thin arcs between the tools stay on the body, whole
        parts={
            # the near arm: the forearm out of the sleeve, the hand, the compass (its two legs, not the cloth between)
            'arm_n': [(300, 392), (316, 425), (286, 455), (242, 478), (224, 500), (210, 540), (198, 584), (220, 584), (220, 614), (204, 616),
                      (254, 800), (242, 816), (222, 814), (180, 652), (168, 618), (150, 618), (140, 652), (122, 814), (98, 814), (104, 760),
                      (126, 614), (104, 614), (104, 584), (130, 582), (140, 540), (115, 530), (80, 541), (84, 500), (126, 465), (192, 442),
                      (252, 410), (282, 385)],
            # the far arm: the forearm out of the sleeve, the raised hand
            'arm_f': [(664, 336), (682, 300), (698, 252), (704, 214), (712, 180), (734, 160), (760, 142), (800, 138), (818, 150), (802, 190),
                      (782, 216), (754, 242), (732, 282), (720, 322), (706, 346)],
            # the tower with its whole halo, down between the fingers (the fingers go to arm_f first): a halo cut in two
            # opens a dark seam when the tower floats
            'tower': [(667, 0), (832, 0), (832, 205), (667, 205)],
            'tools_l': [(203, 112), (290, 58), (348, 53), (352, 100), (302, 146), (288, 224), (258, 228), (210, 200), (200, 150)],
            'tools_r': [(566, 84), (664, 96), (664, 142), (642, 144), (620, 142), (566, 124)],
            'pend': [(612, 137), (644, 137), (650, 238), (602, 238)],
            'head': [(408, 60), (425, 20), (455, 4), (500, 4), (525, 24), (535, 70), (532, 130), (522, 170), (505, 198), (475, 212), (445, 200),
                     (425, 175), (410, 130)],
        },
        priority=['arm_n', 'arm_f', 'tower', 'tools_l', 'pend', 'tools_r', 'head'],
        fill=['arm_n', 'arm_f', 'head', 'tools_l', 'tools_r', 'pend', 'tower'],
        clear={'tools_l': None, 'tools_r': None, 'pend': None, 'tower': None, 'arm_f': [(640, 0), (900, 0), (900, 300), (640, 300)]},
        refill=['arm_n', 'head'],
        give=[('arm_f', 'tower', 236, [(690, 100), (840, 100), (840, 205), (690, 205)])],
        pivot={'arm_n': (290, 410), 'arm_f': (695, 325), 'tower': (740, 150), 'tools_l': (280, 140), 'tools_r': (615, 112),
               'pend': (628, 138), 'head': (470, 212), 'body': (450, 560)},
        glow=['body', 'arm_n', 'arm_f', 'tower', 'tools_l', 'tools_r', 'pend', 'head'],
        kinds={'body': ['lines'], 'tools_l': ['metal'], 'tools_r': ['metal'], 'pend': ['metal'], 'tower': ['lines'], 'arm_n': ['lines', 'metal']},
    ),
    'boss_105_burning': dict(
        fade=True,
        islands=False,
        parts={
            'arm_n': [(300, 392), (316, 425), (286, 452), (240, 470), (226, 496), (214, 540), (200, 584), (222, 584), (222, 614), (206, 616),
                      (256, 800), (244, 816), (224, 814), (182, 652), (170, 618), (152, 618), (142, 652), (124, 814), (100, 814), (106, 760),
                      (128, 614), (106, 614), (106, 584), (132, 582), (142, 540), (118, 528), (104, 500), (122, 452), (160, 430), (210, 425),
                      (255, 405), (284, 390)],
            'arm_f': [(640, 360), (660, 320), (690, 280), (705, 240), (712, 190), (730, 150), (760, 135), (800, 138), (815, 155), (800, 200),
                      (782, 225), (758, 252), (740, 290), (720, 330), (700, 360), (672, 372)],
            'tools_l': [(198, 112), (290, 48), (344, 44), (350, 100), (302, 146), (290, 226), (258, 230), (206, 204), (195, 150)],
            'tools_r': [(564, 80), (666, 92), (666, 140), (644, 142), (620, 140), (564, 124)],
            'pend': [(610, 134), (646, 134), (652, 236), (600, 236)],
            'head': [(402, 60), (420, 18), (455, 0), (505, 0), (535, 22), (545, 70), (538, 130), (526, 172), (508, 200), (475, 214), (445, 202),
                     (424, 176), (406, 130)],
        },
        priority=['arm_n', 'arm_f', 'tools_l', 'pend', 'tools_r', 'head'],
        fill=['arm_n', 'arm_f', 'head', 'tools_l', 'tools_r', 'pend'],
        clear={'tools_l': None, 'tools_r': None, 'pend': None, 'arm_f': [(640, 0), (900, 0), (900, 300), (640, 300)],
               'head': [(396, 0), (570, 0), (570, 104), (396, 104)]},
        refill=['arm_n', 'head'],
        pivot={'arm_n': (290, 405), 'arm_f': (680, 350), 'tools_l': (280, 140), 'tools_r': (615, 110), 'pend': (628, 136),
               'head': (472, 214), 'body': (450, 560)},
        glow=['body', 'arm_n', 'arm_f', 'tools_l', 'tools_r', 'pend', 'head'],
        dark=['body', 'head'],
        kinds=['fire'],
    ),
    'boss_105_foundry': dict(
        parts={
            # the molten stream from the crucible's lip into the first mold (its foot stays in the mold)
            'pour': [(148, 522), (206, 522), (202, 600), (200, 702), (148, 702), (152, 600)],
            # the crucible, its handle and hook, the gauntlet gripping it
            'bucket': [(0, 395), (30, 372), (42, 335), (100, 322), (135, 322), (165, 340), (172, 372), (200, 388), (220, 420), (222, 520),
                       (200, 562), (150, 602), (70, 602), (20, 566), (0, 525)],
            'arm_f': [(688, 392), (758, 368), (812, 380), (852, 430), (862, 500), (872, 724), (826, 724), (828, 646), (792, 692), (720, 704),
                      (668, 692), (656, 620), (686, 560), (688, 480), (678, 432)],
            'hook_r': [(788, 36), (814, 36), (820, 236), (836, 282), (838, 330), (786, 332), (782, 282), (794, 236)],
            'head': [(338, 178), (370, 168), (420, 168), (450, 182), (452, 260), (440, 318), (420, 346), (370, 346), (350, 318), (338, 260)],
        },
        priority=['pour', 'bucket', 'arm_f', 'hook_r', 'head'],
        fill=['pour', 'bucket', 'arm_f', 'hook_r', 'head'],
        refill=['pour', 'bucket'],
        pivot={'pour': (176, 522), 'bucket': (212, 462), 'arm_f': (752, 400), 'hook_r': (801, 38), 'head': (395, 346), 'body': (455, 600)},
        glow=['body', 'pour', 'bucket', 'arm_f', 'head'],
        kinds={'body': ['fire', 'molten', 'lines'], 'pour': ['fire', 'molten'], 'bucket': ['fire', 'molten'], 'arm_f': ['lines'], 'head': ['lines']},
        # its death: the furnace and the crucible go dark (the pour itself just stops: arch_rigs.py fades it)
        dark=['body', 'bucket'], dark_kinds=['fire', 'molten'], dark_inner=False,
    ),
    'boss_105_construct': dict(
        parts={
            'arm_n': [(200, 172), (252, 192), (262, 250), (242, 330), (222, 400), (218, 450), (262, 480), (342, 520), (432, 558), (484, 600),
                      (474, 700), (484, 802), (462, 808), (400, 762), (300, 702), (200, 622), (158, 562), (162, 482), (140, 472), (108, 452),
                      (78, 412), (46, 388), (40, 358), (70, 350), (110, 378), (120, 330), (148, 262), (158, 200)],
            'arm_f': [(678, 148), (730, 138), (762, 180), (792, 260), (832, 330), (838, 390), (852, 430), (848, 472), (826, 508), (788, 508),
                      (758, 472), (738, 432), (742, 390), (718, 330), (698, 272), (682, 220)],
            'head': [(518, 30), (544, 4), (592, 4), (618, 30), (618, 100), (606, 150), (586, 176), (550, 182), (528, 152), (518, 100)],
        },
        priority=['arm_n', 'arm_f', 'head'],
        fill=['arm_n', 'arm_f', 'head'],
        refill=['arm_n', 'arm_f'],
        pivot={'arm_n': (228, 200), 'arm_f': (708, 170), 'head': (565, 182), 'body': (450, 520)},
        glow=['body', 'arm_n', 'arm_f', 'head'],
        kinds=['molten'],
    ),
    'boss_105_frame': dict(
        fade=True,
        parts={
            'flame': [(436, 0), (534, 0), (534, 112), (436, 112)],
            'pd_n': [(170, 150), (198, 104), (260, 86), (302, 94), (332, 140), (332, 210), (312, 250), (270, 256), (220, 236), (174, 206)],
            'pd_f': [(538, 150), (600, 138), (652, 174), (668, 230), (658, 292), (612, 302), (570, 292), (544, 252)],
            'arm_n': [(238, 214), (278, 240), (252, 282), (182, 332), (134, 382), (138, 420), (132, 560), (132, 640), (168, 664), (188, 760),
                      (172, 832), (152, 874), (100, 884), (40, 874), (0, 844), (0, 600), (4, 410), (14, 350), (50, 315), (100, 262), (150, 212),
                      (190, 190), (220, 200)],
            'arm_f': [(562, 288), (612, 282), (644, 330), (654, 440), (702, 518), (748, 598), (774, 628), (794, 680), (824, 760), (818, 854),
                      (760, 864), (700, 834), (668, 760), (672, 690), (688, 652), (648, 602), (598, 542), (568, 492), (558, 420)],
        },
        priority=['flame', 'pd_n', 'pd_f', 'arm_n', 'arm_f'],
        fill=['flame', 'arm_n', 'arm_f'],
        refill=['arm_n', 'arm_f'],
        pivot={'flame': (486, 114), 'pd_n': (252, 172), 'pd_f': (604, 222), 'arm_n': (256, 236), 'arm_f': (592, 298), 'body': (430, 520)},
        glow=['body', 'flame', 'arm_n', 'arm_f'],
        kinds={'body': ['molten', 'lines'], 'flame': ['molten', 'fire'], 'arm_n': ['lines'], 'arm_f': ['lines']},
    ),
    'boss_105_siege': dict(
        parts={
            'smoke': [(56, 26), (206, 26), (206, 196), (160, 206), (120, 214), (56, 214)],
            'cannon': [(52, 250), (98, 200), (160, 212), (240, 242), (300, 278), (380, 318), (440, 368), (500, 398), (530, 430), (548, 470), (532, 542),
                       (490, 562), (400, 562), (330, 532), (250, 502), (178, 482), (158, 442), (128, 412), (98, 332), (58, 322)],
            'arm_f': [(598, 248), (650, 198), (700, 228), (738, 168), (790, 156), (834, 172), (848, 220), (822, 302), (782, 352), (742, 402),
                      (700, 412), (650, 392), (618, 340)],
            'head': [(414, 40), (450, 4), (512, 0), (556, 30), (562, 90), (542, 142), (512, 162), (470, 162), (440, 142), (420, 100)],
        },
        priority=['smoke', 'cannon', 'arm_f', 'head'],
        fill=['cannon', 'arm_f', 'head'],
        refill=['cannon', 'arm_f'],
        pivot={'smoke': (130, 210), 'cannon': (300, 275), 'arm_f': (622, 282), 'head': (490, 165), 'body': (480, 500)},
        glow=['body', 'cannon', 'head'],
        kinds={'body': ['lines'], 'cannon': ['red', 'fire'], 'head': ['lines']},
    ),
    'boss_105_vault': dict(
        fade=True,
        parts={
            'dial': circle((290, 410), 72),
            'shield': [(486, 238), (560, 208), (640, 176), (700, 146), (762, 206), (808, 250), (812, 330), (802, 500), (810, 720),
                       (802, 800), (792, 900), (488, 900), (484, 700), (500, 500), (488, 300)],
            'arm_n': [(78, 300), (150, 288), (192, 330), (196, 420), (182, 520), (162, 600), (122, 700), (112, 782), (60, 792), (14, 762),
                      (8, 680), (28, 600), (38, 500), (54, 400)],
            'head': [(244, 40), (290, 4), (370, 0), (420, 30), (446, 100), (440, 160), (410, 200), (370, 226), (310, 226), (270, 200), (250, 140)],
        },
        priority=['dial', 'shield', 'arm_n', 'head'],
        fill=['dial', 'shield', 'arm_n', 'head'],
        refill=['shield', 'arm_n'],
        pivot={'dial': (290, 410), 'shield': (560, 520), 'arm_n': (130, 310), 'head': (340, 226), 'body': (300, 520)},
        glow=['body', 'shield', 'head'],
        kinds=['lines'],
    ),
    'boss_105_oracle': dict(
        islands=False,
        parts={
            'hand_l': [(8, 150), (25, 105), (60, 70), (95, 50), (120, 50), (150, 70), (180, 100), (196, 130), (200, 170), (196, 215), (212, 238),
                       (206, 262), (186, 266), (162, 258), (140, 240), (120, 280), (105, 294), (90, 270), (55, 255), (25, 225), (10, 190)],
            'hand_r': [(430, 0), (515, 0), (560, 12), (640, 40), (668, 110), (660, 170), (610, 200), (600, 240), (585, 268), (548, 272), (528, 250),
                       (520, 215), (505, 180), (490, 130), (484, 80), (430, 72)],
            'head': [(298, 40), (318, 8), (372, 4), (402, 30), (408, 80), (398, 122), (372, 152), (340, 158), (314, 132), (300, 90)],
            'sh_a': [(172, 22), (252, 22), (252, 98), (172, 98)],
            'sh_b': [(16, 248), (88, 248), (92, 398), (42, 398), (16, 332)],
            'sh_d': [(612, 148), (674, 148), (674, 302), (612, 302)],
            'sh_c': [(22, 548), (52, 548), (52, 690), (98, 690), (98, 752), (48, 752), (48, 628), (22, 628)],
            'sh_e': [(492, 712), (552, 712), (600, 698), (600, 792), (492, 792)],
        },
        priority=['hand_l', 'hand_r', 'head', 'sh_a', 'sh_b', 'sh_c', 'sh_d', 'sh_e'],
        fill=['hand_l', 'hand_r', 'head'],
        refill=['hand_l', 'hand_r'],
        pivot={'hand_l': (190, 250), 'hand_r': (552, 262), 'head': (350, 160), 'sh_a': (212, 60), 'sh_b': (52, 320), 'sh_c': (60, 650), 'sh_d': (642, 225),
               'sh_e': (543, 740), 'body': (345, 520)},
        glow=['body', 'hand_l', 'hand_r', 'head'],
        kinds={'body': ['violet'], 'hand_l': ['violet'], 'hand_r': ['violet', 'lines'], 'head': ['violet', 'lines']},   # the far circle is pale gold
    ),
    'boss_105_reliquary': dict(
        fade=True,
        parts={
            'v_r1': [(634, 485), (644, 485), (646, 520), (655, 535), (652, 565), (628, 565), (624, 535), (632, 520)],
            'v_r2': [(660, 485), (672, 485), (674, 540), (688, 560), (686, 594), (656, 596), (652, 565), (662, 540)],
            'v_r3': [(704, 466), (718, 466), (720, 520), (724, 530), (722, 588), (702, 588), (702, 530), (706, 520)],
            'v_m': [(482, 448), (492, 448), (496, 505), (502, 520), (500, 582), (478, 584), (478, 520), (484, 505)],
            'chest': [(428, 250), (448, 212), (600, 204), (660, 208), (700, 202), (738, 224), (732, 300), (762, 380), (762, 442), (742, 492),
                      (560, 502), (470, 482), (440, 422), (440, 340)],
            'v_l': [(372, 500), (392, 460), (406, 460), (400, 520), (390, 545), (400, 560), (398, 600), (380, 613), (352, 613), (336, 597), (322, 586), (325, 555), (338, 520), (355, 505)],
            'arm_n': [(98, 394), (128, 356), (170, 378), (230, 398), (292, 398), (302, 440), (262, 472), (210, 472), (160, 462), (118, 442)],
            'head': [(404, 60), (420, 24), (450, 4), (500, 4), (525, 24), (536, 70), (530, 130), (520, 170), (495, 200), (465, 206), (440, 190),
                     (420, 160), (410, 120)],
        },
        priority=['v_r1', 'v_r2', 'v_r3', 'v_m', 'chest', 'v_l', 'arm_n', 'head'],
        fill=['v_r1', 'v_r2', 'v_r3', 'v_m', 'chest', 'v_l', 'arm_n', 'head'],
        refill=['chest', 'v_l', 'v_m', 'v_r1', 'v_r2', 'v_r3', 'arm_n', 'head'],
        pivot={'v_r1': (639, 487), 'v_r2': (666, 487), 'v_r3': (711, 468), 'v_m': (487, 450), 'chest': (590, 470), 'v_l': (399, 462),
               'arm_n': (292, 425), 'head': (470, 206), 'body': (450, 560)},
        glow=['body', 'chest', 'v_l', 'v_r2', 'v_r3', 'head'],
        kinds={'body': ['lines'], 'chest': ['green', 'violet'], 'v_l': ['violet', 'green'], 'v_r2': ['violet', 'green'], 'v_r3': ['violet', 'green'],
               'head': ['lines']},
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
