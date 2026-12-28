"""W1645: The First Awakened in the owner's new art (Midjourney, 2026-12-27): the three paintings cut from their dark
backgrounds onto the 600x600 canvas his pictures and his rigs share.

    py -3.12 tools/rive/cut_fa.py <folder with guide.png, fight.png, fire.png>

  guide -> assets/coach/first-awakened-idle.png      (hands folded)
  fight -> assets/coach/first-awakened-speaking.png  (both arms open: he speaks, and he stands like this on floor 100)
  fire  -> assets/coach/first-awakened-unbound.png   (phase 2)

All three were painted from one another, so head, belt and feet sit on the same pixels; one scale and one offset keep
it that way (the transformation fades one into the next). The robe is nearly as dark as the background: the cut is made
on a brightened copy (GrabCut between a hand-traced outside and a hand-traced inside), the ground shadow is left out,
and the picture itself is lifted a little so he reads on the app's dark screens.
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'coach')
SCALE, OX, OY = 0.52, 71, -13      # source pixel -> canvas pixel: x * SCALE + OX, y * SCALE + OY
SIZE = 600

FEET = [(745, 1112), (668, 1116), (668, 1160), (572, 1160), (572, 1140), (556, 1128), (500, 1136), (470, 1120), (455, 1122), (400, 1124), (340, 1136), (280, 1132)]
# always him, whatever the colours say: the dark shoes (all three stand on the same spot) and the fire form's black horns
SHOES = [[(290, 1126), (330, 1098), (372, 1084), (454, 1090), (456, 1114), (392, 1121), (345, 1130), (296, 1130)],
         [(584, 1138), (592, 1108), (612, 1098), (654, 1100), (659, 1138), (640, 1145), (602, 1147)]]
HORNS = [[(587, 188), (603, 205), (611, 235), (607, 262), (575, 262), (596, 238)], [(638, 188), (653, 208), (654, 235), (640, 262), (614, 250), (636, 228)],
         [(319, 220), (314, 238), (326, 256), (350, 262), (345, 288), (318, 288), (305, 262), (307, 234)]]
SHAPES = {
    'guide': dict(
        outer=[(385, 80), (500, 76), (545, 190), (610, 215), (672, 290), (695, 380), (700, 480), (726, 630), (712, 750), (672, 790), (690, 900),
               (722, 1060), *FEET, (258, 1080), (262, 960), (250, 910), (268, 830), (296, 760), (270, 680), (285, 610), (232, 580), (262, 430), (278, 360), (308, 280), (385, 215)],
        inner=[(415, 110), (490, 110), (510, 210), (560, 225), (640, 290), (665, 370), (670, 480), (695, 600), (640, 640), (655, 700), (620, 720), (650, 870),
               (690, 1070), (510, 1105), (440, 1080), (330, 1075), (290, 1060), (310, 930), (285, 900), (320, 760), (315, 620), (290, 540), (290, 430), (330, 330), (395, 250)]),
    'fight': dict(
        outer=[(385, 80), (500, 76), (545, 190), (610, 215), (672, 290), (695, 380), (725, 430), (775, 455), (775, 525), (755, 545), (760, 600), (735, 640), (722, 740),
               (672, 790), (690, 900), (722, 1060), *FEET, (258, 1080), (262, 960), (250, 910), (268, 830), (296, 760), (270, 680), (232, 540), (140, 568), (105, 545), (105, 495),
               (180, 468), (220, 445), (265, 420), (278, 360), (308, 280), (385, 215)],
        inner=[(415, 110), (490, 110), (510, 210), (560, 225), (640, 290), (665, 370), (690, 440), (740, 480), (700, 520), (730, 580), (690, 610), (690, 700), (620, 720), (650, 870),
               (690, 1070), (510, 1105), (440, 1080), (330, 1075), (290, 1060), (310, 930), (285, 900), (320, 760), (300, 690), (255, 540), (240, 505), (170, 510), (240, 470), (300, 410), (330, 330), (395, 250)]),
    'fire': dict(
        outer=[(385, 80), (500, 76), (545, 165), (590, 172), (655, 175), (672, 260), (700, 320), (705, 390), (735, 480), (728, 640), (712, 750),
               (672, 790), (690, 900), (735, 1080), *FEET, (258, 1090), (262, 960), (250, 910), (268, 830), (296, 760), (270, 680), (232, 575), (150, 580), (150, 520),
               (225, 495), (215, 445), (260, 405), (275, 355), (290, 210), (345, 205), (385, 180)],
        inner=[(415, 110), (490, 110), (510, 210), (570, 205), (640, 290), (670, 370), (690, 450), (700, 560), (690, 700), (620, 720), (650, 870),
               (690, 1070), (510, 1105), (440, 1080), (330, 1065), (290, 1050), (310, 930), (285, 900), (320, 760), (300, 690), (255, 570), (240, 530), (185, 535), (240, 500), (300, 420), (325, 330), (395, 250)]),
}


def poly(shape, pts):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(pts, np.int32)], 1)
    return m > 0


def plate(rgb, outside):
    """the painted background as a smooth surface (cubic in x and y), fitted on the pixels outside him"""
    H, W = outside.shape
    yy, xx = np.mgrid[:H, :W].astype(np.float32)
    x, y = xx / W - 0.5, yy / H - 0.5
    T = np.stack([x ** i * y ** j for i in range(4) for j in range(4 - i)], -1)
    keep = outside & (yy < 1080)
    idx = np.flatnonzero(keep.ravel())[::7]
    A = T.reshape(-1, T.shape[-1])
    return np.stack([(A @ np.linalg.lstsq(A[idx], rgb[..., c].reshape(-1)[idx], rcond=None)[0]).reshape(H, W) for c in range(3)], -1)


def cut(src, shape):
    im = np.array(Image.open(src).convert('RGB'))
    H, W = im.shape[:2]
    rgb = im.astype(np.float32) / 255
    outer, inner = poly((H, W), shape['outer']), poly((H, W), shape['inner'])
    for extra in SHOES + (HORNS if shape is SHAPES['fire'] else []):
        inner |= poly((H, W), extra)
    bg = plate(rgb, ~outer)
    diff = np.abs(rgb - bg).max(-1)
    lum, chroma = rgb.mean(-1), rgb.max(-1) - rgb.min(-1)
    # what GrabCut sees: the picture brightened, its colour exaggerated (blue-black robe against grey-black air)
    gam = np.clip(rgb * 1.6, 0, 1) ** 0.45
    mean = gam.mean(-1, keepdims=True)
    see = (np.clip(mean + (gam - mean) * 3, 0, 1) * 255).astype(np.uint8)
    gc = np.full((H, W), cv2.GC_BGD, np.uint8)
    gc[outer] = cv2.GC_PR_BGD
    gc[outer & ((diff > 0.05) | (chroma > 0.06))] = cv2.GC_PR_FGD
    gc[inner] = cv2.GC_FGD
    cv2.grabCut(see[..., ::-1].copy(), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    m = (gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)
    # the ground shadow: grey, darker than the air, below the hem
    yy = np.arange(H)[:, None]
    m &= ~((yy > 1085) & (chroma < 0.045) & (lum < 0.2) & ~inner)
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    m = lab == int(np.argmax(st[1:, cv2.CC_STAT_AREA])) + 1
    holes = cv2.connectedComponentsWithStats((~m).astype(np.uint8), connectivity=4)
    for k in range(1, holes[0]):
        if holes[2][k, cv2.CC_STAT_AREA] < 500:
            m[holes[1] == k] = True
    a = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.1)
    a = np.clip((a - 0.35) / 0.5, 0, 1)
    # hair and sparks: bright pixels just past the edge keep a part of themselves
    near = cv2.dilate(m.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
    wisp = np.clip((diff - 0.12) / 0.3, 0, 1) * (near & outer & (yy < 1085))
    a = np.maximum(a, wisp)
    # take the background out of the part-clear pixels
    al = a[..., None]
    col = np.where(al > 0.02, np.clip((rgb - bg * (1 - al)) / np.maximum(al, 0.02), 0, 1), 0)
    # W1645: lifted in the shadows only (the lit face, gold and fire stay as painted)
    L = col.mean(-1, keepdims=True)
    col = np.clip(col * (1 + 0.55 * np.clip(1 - L / 0.45, 0, 1)), 0, 1)
    return np.dstack([col, a]).astype(np.float32)


def place(rgba):
    """onto the canvas, scaled with the colour premultiplied (no dark fringe)"""
    pm = rgba.copy(); pm[..., :3] *= pm[..., 3:]
    h, w = pm.shape[:2]
    sm = cv2.resize(pm, (round(w * SCALE), round(h * SCALE)), interpolation=cv2.INTER_AREA)
    out = np.zeros((SIZE, SIZE, 4), np.float32)
    x0, y0 = OX, OY
    sx, sy = max(0, -x0), max(0, -y0)
    ww, hh = min(sm.shape[1] - sx, SIZE - max(0, x0)), min(sm.shape[0] - sy, SIZE - max(0, y0))
    out[max(0, y0):max(0, y0) + hh, max(0, x0):max(0, x0) + ww] = sm[sy:sy + hh, sx:sx + ww]
    al = out[..., 3:]
    out[..., :3] = np.where(al > 0.004, out[..., :3] / np.maximum(al, 0.004), 0)
    res = (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)
    res[res[..., 3] < 6] = 0
    return res


def one(job):
    d, k, name = job
    r = place(cut(os.path.join(d, k + '.png'), SHAPES[k]))
    Image.fromarray(r).save(os.path.join(OUT, 'first-awakened-%s.png' % name), optimize=True)
    ys, xs = np.nonzero(r[..., 3])
    return name, 'box', int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def main():
    d = sys.argv[1]
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(one, [(d, 'guide', 'idle'), (d, 'fight', 'speaking'), (d, 'fire', 'unbound')]):
            print(*r)


if __name__ == '__main__':
    main()
