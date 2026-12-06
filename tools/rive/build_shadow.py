"""Writes the ARISE effects rig (`shadow`) as an RML project for the Rive CLI, the same scripted route as the reward
rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every timing, colour and size is a number below.

    py -3.12 tools/rive/build_shadow.py                                -> assets/rive-src/shadow/rig/
    py -3.12 tools/rive/build_shadow.py --preview arise --bg --out <dir>
        a copy whose state machine plays `arise` on load (the CLI can capture that; it cannot fire triggers), with a
        black backdrop so headless captures read as the app's overlay

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png --advance=96

shadow  (artboard 600 x 800, state machine "Arise", transparent, 60 fps)
  The boss picture stays HTML: it is the violet silhouette the ARISE screen darkens with CSS. This rig is the effects
  layer that plays BEHIND it. The silhouette sits in a centred 360 x 420 box whose bottom edge (the feet) is at
  y = 560; the word "ARISE." sits below it at about y = 640.
  trigger rise     plays the sequence once (the entry state draws nothing)
  events  impact   frame 96 (1.6 s): the burst; the app slams the word and fires the heavy haptic on it
          settled  frame 180 (3.0 s): the rig rests on a faint ground mist and a low halo; the app may stop it there
  0.0 s   shadow smoke pools on the ground under the feet and spreads
  0.3 s   dark tendrils curl up around the figure as it rises; violet rings gather inward, the halo pulses twice
  1.6 s   burst: a ground shock ring, a violet flash behind the figure, tendrils and ground wisps flung outward, embers
  1.6-3 s it all thins and settles to the mist and the halo, which hold still
  No feathers (the web runtime draws a feather hard): glows and rings are radial gradients that fade to clear by
  themselves (soft_disc, soft_ring), and tendrils, veins and wisps are nested layers, dense and narrow inside faint and
  wide outside, sharing one geometry and animation.
"""
import argparse, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT  # noqa: E402

W, H = 600, 800
CX, FEET_Y = 300, 560
BOX_W, BOX_H = 360, 420
CORE_Y = FEET_Y - BOX_H // 2 - 10            # the halo / flash centre: the figure's chest
DUR, IMPACT = 180, 96

SMOKE_DEEP, SMOKE, SMOKE_LIT = '1A0F2E', '2A1650', '4A2A8A'
VIOLET, LILAC = '8B5CF6', 'B79CFF'

# ground smoke: (x, y, radius, squash, spread direction, pushed out at the burst by, rest opacity)
SMOKE_BLOBS = [
    (300, 572, 150, 0.30, 0, 30, 0.55),
    (210, 566, 120, 0.34, -1, 70, 0.45),
    (390, 566, 120, 0.34, 1, 70, 0.45),
    (130, 580, 110, 0.32, -1, 85, 0.35),
    (470, 580, 110, 0.32, 1, 85, 0.35),
    (250, 592, 130, 0.28, -1, 55, 0.40),
    (350, 592, 130, 0.28, 1, 55, 0.40),
    (300, 548, 120, 0.30, 0, 0, 0.30),
]
# tendrils: (base x, base y, height, side -1 left / 1 right, bow, curl, start frame, width)
TENDRILS = [
    (134, 584, 360, -1, 0.8, 0.55, 14, 30),
    (100, 596, 280, -1, 1.1, 0.75, 26, 24),
    (164, 600, 230, -1, 0.4, 0.95, 38, 20),
    (66, 590, 200, -1, 1.4, 0.6, 48, 18),
    (466, 584, 370, 1, 0.8, 0.6, 20, 30),
    (502, 596, 270, 1, 1.0, 0.8, 32, 24),
    (436, 600, 220, 1, 0.5, 0.9, 44, 20),
    (536, 590, 190, 1, 1.3, 0.65, 52, 18),
]
# smoke rising around the figure while it gathers: (x, y, radius, rise, start frame)
PUFFS = [(96, 580, 70, 200, 10), (150, 590, 60, 260, 30), (504, 580, 70, 210, 18), (452, 590, 60, 250, 38)]
# ground wisps flung at the burst: (side, y, length, lift (radians up), reach, delay)
WISPS = [(-1, 572, 170, 0.10, 250, 0), (-1, 588, 140, 0.22, 210, 3), (-1, 560, 120, 0.40, 190, 5),
         (1, 574, 170, 0.12, 250, 1), (1, 586, 140, 0.20, 215, 4), (1, 562, 120, 0.38, 185, 6)]
# embers: (x, y, radius, rise, drift, delay, life)
EMBERS = [(108, 580, 4.0, 260, -14, 0, 70), (152, 590, 3.0, 200, 10, 4, 60), (82, 566, 2.6, 300, 18, 9, 76),
          (176, 574, 3.4, 330, -8, 2, 78), (492, 580, 4.0, 270, 14, 1, 72), (448, 592, 3.0, 210, -10, 5, 62),
          (520, 566, 2.6, 290, -18, 8, 74), (424, 574, 3.4, 320, 8, 3, 80), (268, 600, 3.0, 140, -20, 6, 56),
          (334, 602, 3.0, 150, 22, 7, 58)]
# soft edges without feathers (the web runtime draws a feather hard): nested layers, dense and narrow inside faint and
# wide outside, sharing the same geometry and animation
VEIN_LAYERS = [(1.4, '44'), (3.6, '1A')]                                       # tendril vein: (stroke width, alpha)
BODY_LAYERS = [(16, 4.0, '14'), (10, 3.0, '27'), (4, 2.0, '3B'), (-2, 1.2, '55'), (-8, 0.6, '73')]  # tendril body: (width change, tip, alpha)
GLOW_LAYERS = [(4, 2, '10'), (14, 6, '0F'), (26, 11, '0C'), (40, 16, '09'), (58, 24, '06')]  # tendril glow, additive: same
WISP_CORE = [(3, 0.4, '80'), (6, 0.6, '40'), (10, 1.0, '1C')]                                      # ground wisp's lit core, additive
WISP_BODY = [(12, 0.8, 'B8'), (20, 1.2, '60'), (30, 2.0, '26')]                   # ground wisp's smoke


def stops_xml(stops):
    return ''.join('<GradientStop colorValue="%s" position="%s" name="s%d"/>' % (c, fmt(p), i) for i, (c, p) in enumerate(stops))


def soft_disc(d, L, pad, key, x, y, r, stops, squash=1.0, additive=False, opacity=0.0):
    """a round radial-gradient blob; `squash` flattens it on an inner node so the gradient stays soft all round"""
    node_open(d, L, pad, key, x, y, opacity=opacity)
    L.append('%s  <Node x="0" y="0" scaleX="1" scaleY="%s" name="squash">' % (pad, fmt(squash)))
    L.append('%s    <Shape name="disc"><Ellipse width="%s" height="%s" name="e"/><Fill%s name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(2 * r), fmt(2 * r), ' blendModeValue="12"' if additive else '', fmt(r), stops_xml(stops)))
    L.append('%s  </Node>' % pad)
    L.append('%s</Node>' % pad)


def soft_ring(d, L, pad, key, x, y, r, argb, core, fall, squash=1.0):
    """a soft ring of radius r with no feather (the web runtime draws a feather hard): a disc whose radial gradient is
    clear except for a band at r, full colour `core` px either side of r and easing to clear over `fall` px more"""
    node_open(d, L, pad, key, x, y, opacity=0)
    L.append('%s  <Node x="0" y="0" scaleX="1" scaleY="%s" name="squash">' % (pad, fmt(squash)))
    ro = float(r + core + fall)
    a0, rgb = int(argb[:2], 16), argb[2:]
    col = lambda m: '%02X%s' % (int(round(a0 * m)), rgb)
    side = [(1.0, 0.0), (0.75, 0.16), (0.5, 0.45), (0.25, 0.8)]    # (fraction of `fall` past the core, alpha multiplier)
    stops = [(col(0), 0)]
    stops += [(col(m), (r - core - fall * o) / ro) for o, m in side]
    stops += [(col(1), (r - core) / ro)] + ([(col(1), (r + core) / ro)] if core > 0 else [])
    stops += [(col(m), (r + core + fall * o) / ro) for o, m in side[::-1]]
    L.append('%s    <Shape name="ring"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(2 * ro), fmt(2 * ro), fmt(ro), stops_xml(stops)))
    L.append('%s  </Node>' % pad)
    L.append('%s</Node>' % pad)


def curve(h, side, bow, curl, n=26):
    """a centreline that leaves the ground straight up, bows outward, then hooks back over the figure at its tip"""
    pts, x, y = [(0.0, 0.0)], 0.0, 0.0
    step = h / (n - 1)
    for i in range(1, n):
        t = i / (n - 1.0)
        head = (-math.pi / 2 + side * bow * 0.55 * math.sin(math.pi * t)
                + side * 0.22 * math.sin(2 * math.pi * 1.4 * t + bow * 2)
                - side * curl * 2.0 * (max(0.0, t - 0.45) / 0.55) ** 2)
        x += math.cos(head) * step; y += math.sin(head) * step
        pts.append((x, y))
    return pts


def ribbon(pts, w0, w1=0.8, cap=0.0):
    """a closed tapered outline around a centreline: w0 wide at the root, w1 at the tip; `cap` > 0 rounds the root
    into a half-ellipse that deep (as a fraction of the half width), so nested layers fade out at the root too"""
    left, right, n = [], [], len(pts)
    for i, (x, y) in enumerate(pts):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, n - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / ln, dx / ln
        t = i / (n - 1.0)
        hw = (w0 * (1 - t) ** 0.85 + w1 * t) / 2
        left.append((x + nx * hw, y + ny * hw)); right.append((x - nx * hw, y - ny * hw))
    out = left + right[::-1]
    if cap > 0:   # from the root's right edge round the back to its left edge
        (x0, y0), (x1, y1) = pts[0], pts[1]
        ln = math.hypot(x1 - x0, y1 - y0) or 1.0
        ux, uy = (x1 - x0) / ln, (y1 - y0) / ln
        nx, ny, hw = -uy, ux, w0 / 2.0
        for k in range(1, 8):
            ph = -math.pi / 2 + math.pi * k / 8.0
            out.append((x0 + nx * hw * math.sin(ph) - ux * hw * cap * math.cos(ph),
                        y0 + ny * hw * math.sin(ph) - uy * hw * cap * math.cos(ph)))
    return out


def build(preview=None, backdrop=False):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="shadow" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="impact" id="%s"/>' % d.id('ev:impact'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', 0, 0, opacity=0)
    Q = P + '  '
    # draw order: the first declared paints on top
    # embers
    for i, (x, y, r, _, _, _, _) in enumerate(EMBERS):
        node_open(d, L, Q, 'ember%d' % i, x, y, opacity=0)
        # one shape: a hot lilac core inside a violet glow
        L.append('%s  <Shape name="e"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
                 '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
                 % (Q, fmt(8 * r), fmt(8 * r), fmt(4 * r),
                    stops_xml([('FF' + LILAC, 0), ('EE' + LILAC, 0.18), ('77' + VIOLET, 0.3), ('00' + VIOLET, 1)])))
        L.append('%s</Node>' % Q)
    # ground wisps flung outward
    for i, (side, y, ln, lift, _, _) in enumerate(WISPS):
        node_open(d, L, Q, 'wisp%d' % i, CX + side * 40, y, opacity=0, sx=side * 0.3, rot=0)
        pts = [(ln * t, -ln * 0.16 * math.sin(math.pi * t) - ln * 0.10 * t * t) for t in [k / 15.0 for k in range(16)]]
        # (no feather: the web runtime draws a feather hard. Nested ribbons, dense and narrow inside faint and wide)
        for j, (w0, tip, al) in enumerate(WISP_CORE):
            L.append('%s  <Shape name="core%d">' % (Q, j)); poly_path(L, Q + '    ', ribbon(pts, w0, tip, cap=0.6))
            L.append('%s    <Fill blendModeValue="12" name="f"><SolidColor colorValue="%s%s" name="c"/></Fill>' % (Q, al, LILAC))
            L.append('%s  </Shape>' % Q)
        for j, (w0, tip, al) in enumerate(WISP_BODY):
            L.append('%s  <Shape name="w%d">' % (Q, j)); poly_path(L, Q + '    ', ribbon(pts, w0, tip, cap=0.6))
            L.append('%s    <Fill name="f"><SolidColor colorValue="%s%s" name="c"/></Fill>' % (Q, al, SMOKE_LIT))
            L.append('%s  </Shape>' % Q)
        L.append('%s</Node>' % Q)
    # the shock rings on the ground
    soft_ring(d, L, Q, 'shock', CX, FEET_Y + 8, 100, 'A0' + LILAC, 1.5, 6, squash=0.24)
    soft_ring(d, L, Q, 'shock2', CX, FEET_Y + 8, 100, '6A' + VIOLET, 2.5, 13, squash=0.24)
    # tendrils: a dark body over a soft violet glow
    for i, (bx, by, h, side, bow, cu, _, wd) in enumerate(TENDRILS):
        pts = curve(h, side, bow, cu)
        node_open(d, L, Q, 'tendril%d' % i, bx, by, opacity=0, sx=0.6, sy=0.05)
        # a thin lit vein along the spine, drawn on with a trim (one per layer, keyed alike); the dark body; a violet
        # rim glow under it. No feathers (the web runtime draws them hard): nested layers, dense and narrow inside
        L.append('%s  <Shape name="vein">' % Q); poly_path(L, Q + '    ', pts[:-2], closed=False)
        for j, (th, al) in enumerate(VEIN_LAYERS):
            vk = 'vein%d' % i + ('_%d' % j if j else '')
            L.append('%s    <Stroke thickness="%s" cap="round" join="round" blendModeValue="12" name="s%d"><SolidColor colorValue="%s%s" name="c"/>'
                     '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, fmt(th), j, al, LILAC, d.id(vk)))
            d.rest(vk, 'end', 0.0); d.rest(vk, 'start', 0.0)
        L.append('%s  </Shape>' % Q)
        for j, (dw, tip, al) in enumerate(BODY_LAYERS):
            L.append('%s  <Shape name="body%d">' % (Q, j)); poly_path(L, Q + '    ', ribbon(pts, max(3.0, wd + dw), tip, cap=0.7))
            L.append('%s    <Fill name="f"><SolidColor colorValue="%s%s" name="c"/></Fill>' % (Q, al, SMOKE))
            L.append('%s  </Shape>' % Q)
        for j, (dw, tip, al) in enumerate(GLOW_LAYERS):
            L.append('%s  <Shape name="glow%d">' % (Q, j)); poly_path(L, Q + '    ', ribbon(pts, wd + dw, tip, cap=0.7))
            L.append('%s    <Fill blendModeValue="12" name="f"><SolidColor colorValue="%s%s" name="c"/></Fill>' % (Q, al, VIOLET))
            L.append('%s  </Shape>' % Q)
        L.append('%s</Node>' % Q)
    for i, (x, y, r, _, _) in enumerate(PUFFS):
        soft_disc(d, L, Q, 'puff%d' % i, x, y, r, [('C0' + SMOKE_LIT, 0), ('60' + SMOKE, 0.5), ('00' + SMOKE, 1)], squash=1.3)
    # the violet light under the smoke, then the smoke
    soft_disc(d, L, Q, 'underglow', CX, FEET_Y + 6, 230, [('AA' + VIOLET, 0), ('44' + VIOLET, 0.5), ('00' + VIOLET, 1)], squash=0.22, additive=True)
    for i, (x, y, r, sq, _, _, _) in enumerate(SMOKE_BLOBS):
        soft_disc(d, L, Q, 'smoke%d' % i, x, y, r, [('F0' + SMOKE, 0), ('B0' + SMOKE_DEEP, 0.5), ('00' + SMOKE_DEEP, 1)], squash=sq)
    # rings that gather inward before the burst
    soft_ring(d, L, Q, 'gather0', CX, CORE_Y, 150, '58' + VIOLET, 8, 26)
    soft_ring(d, L, Q, 'gather1', CX, CORE_Y, 150, '40' + LILAC, 4, 14)
    # the flash and the halo behind the figure
    soft_disc(d, L, Q, 'flash', CX, CORE_Y + 20, 340, [('FF' + LILAC, 0), ('AA' + VIOLET, 0.42), ('00' + VIOLET, 1)], squash=1.08, additive=True)
    soft_disc(d, L, Q, 'halo', CX, CORE_Y, 330, [('99' + VIOLET, 0), ('44' + VIOLET, 0.5), ('00' + VIOLET, 1)], squash=1.12, additive=True)
    L.append('%s</Node>' % P)
    if backdrop:   # preview captures only: the app's black overlay, under everything
        L.append('%s<Shape name="backdrop" x="%d" y="%d"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="FF000000" name="c"/></Fill></Shape>'
                 % (P, W // 2, H // 2, W, H))

    # ---------------------------------------------------------------- animations
    LY = 'Arise'
    idle = Anim(d, 'idle', 1, LY)
    idle.hold('stage', 'opacity', 0)
    a = Anim(d, 'arise', DUR, LY)
    a.hold('stage', 'opacity', 1)
    I = IMPACT
    # smoke pools from the first frame, spreads, is shoved out by the burst, then thins to a low mist
    for i, (x, y, r, sq, side, push, rest) in enumerate(SMOKE_BLOBS):
        k = 'smoke%d' % i
        f_in = 6 + 4 * i
        a.k(k, 'opacity', [(0, 0, 'out'), (f_in + 26, 0.95, 'io'), (I, 1.0, 'out'), (I + 20, 0.9, 'io'), (DUR, rest, 'hold')])
        a.k(k, 'scaleX', [(0, 0.35, 'out'), (I - 6, 1.0, 'io'), (I, 1.0, 'out'), (I + 40, 1.3, 'io'), (DUR, 1.38, 'hold')])
        a.k(k, 'scaleY', [(0, 0.5, 'out'), (I - 6, 1.0, 'io'), (I, 1.0, 'out'), (I + 40, 0.85, 'io'), (DUR, 0.8, 'hold')])
        a.k(k, 'x', [(0, CX + (x - CX) * 0.5, 'out'), (I, x + side * 10, 'out'), (I + 44, x + side * push, 'io'), (DUR, x + side * (push + 8), 'hold')])
        a.k(k, 'y', [(0, y, 'io'), (I, y - 6, 'out'), (I + 44, y + 4, 'io'), (DUR, y + 6, 'hold')])
    a.k('underglow', 'opacity', [(0, 0, 'io'), (40, 0.25, 'io'), (I - 2, 0.55, 'hold'), (I, 1.0, 'out'), (I + 36, 0.45, 'io'), (DUR, 0.32, 'hold')])
    a.k('underglow', 'scaleX', [(0, 0.5, 'out'), (I, 1.0, 'out'), (I + 30, 1.35, 'io'), (DUR, 1.2, 'hold')])
    a.k('underglow', 'scaleY', [(0, 0.5, 'out'), (I, 1.0, 'out'), (I + 30, 1.35, 'io'), (DUR, 1.2, 'hold')])
    for i, (x, y, r, rise, f0) in enumerate(PUFFS):
        k = 'puff%d' % i
        a.k(k, 'opacity', [(0, 0, 'hold'), (f0, 0, 'io'), (f0 + 30, 0.8, 'io'), (I + 10, 0, 'hold')])
        a.k(k, 'y', [(0, y, 'hold'), (f0, y, 'out'), (I + 10, y - rise, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k(k, p, [(0, 0.6, 'hold'), (f0, 0.6, 'out'), (I + 10, 1.5, 'hold')])
    # tendrils curl up around the figure, sway, and are flung outward by the burst
    for i, (bx, by, h, side, bow, cu, f0, wd) in enumerate(TENDRILS):
        k = 'tendril%d' % i
        grow = 54
        a.k(k, 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 24, 0.9, 'hold'), (I, 0.9, 'out'), (I + 34, 0, 'hold')])
        a.k(k, 'scaleY', [(0, 0.3, 'hold'), (f0, 0.3, 'out'), (f0 + grow, 1.0, 'io'), (I, 1.04, 'out'), (I + 30, 1.3, 'hold')])
        a.k(k, 'scaleX', [(0, 0.6, 'hold'), (f0, 0.6, 'out'), (f0 + grow, 1.0, 'hold'), (I, 1.0, 'out'), (I + 30, 1.25, 'hold')])
        sway = 0.07 * (1 if i % 2 else -1)
        a.k(k, 'rotation', [(0, side * 0.12, 'hold'), (f0, side * 0.12, 'io'), (f0 + grow, -side * 0.02 + sway, 'io'), (I, 0, 'out'), (I + 30, side * 0.42, 'hold')])
        a.k(k, 'y', [(0, by + 40, 'hold'), (f0, by + 40, 'out'), (f0 + grow, by, 'hold'), (I, by, 'out'), (I + 30, by - 26, 'hold')])
        a.k(k, 'x', [(0, bx, 'hold'), (I, bx, 'out'), (I + 30, bx + side * 34, 'hold')])
        for vk in ['vein%d' % i] + ['vein%d_%d' % (i, j) for j in range(1, len(VEIN_LAYERS))]:
            a.k(vk, 'end', [(0, 0, 'hold'), (f0 + 6, 0, 'io'), (f0 + grow + 6, 1, 'hold')])
            a.k(vk, 'start', [(0, 0, 'hold'), (I, 0, 'out'), (I + 26, 1, 'hold')])
    # the gathering: two rings close in on the figure while the halo pulses twice
    for j, (s0, s1) in enumerate(((36, 74), (60, I))):
        k = 'gather%d' % j
        a.k(k, 'opacity', [(0, 0, 'hold'), (s0, 0, 'io'), (s0 + 12, 0.55, 'in'), (s1, 0, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k(k, p, [(0, 2.3, 'hold'), (s0, 2.3, 'in'), (s1, 0.6, 'hold')])
    a.k('halo', 'opacity', [(0, 0, 'hold'), (24, 0, 'io'), (52, 0.38, 'io'), (64, 0.24, 'io'), (78, 0.55, 'io'), (88, 0.4, 'in'), (I, 1.0, 'out'),
                            (I + 34, 0.55, 'io'), (DUR, 0.36, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('halo', p, [(0, 0.75, 'io'), (I - 4, 0.95, 'in'), (I, 1.0, 'out'), (I + 20, 1.16, 'io'), (DUR, 1.04, 'hold')])
    # the burst
    a.k('flash', 'opacity', [(0, 0, 'hold'), (I, 0.95, 'out'), (I + 30, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flash', p, [(0, 0.7, 'hold'), (I, 0.7, 'out'), (I + 30, 1.15, 'hold')])
    for k, end, life, peak in (('shock', 3.6, 36, 1.0), ('shock2', 4.6, 52, 0.8)):
        a.k(k, 'opacity', [(0, 0, 'hold'), (I, peak, 'out'), (I + life, 0, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k(k, p, [(0, 0.3, 'hold'), (I, 0.3, 'out'), (I + life, end, 'hold')])
    for i, (side, y, ln, lift, reach, dl) in enumerate(WISPS):
        k = 'wisp%d' % i
        f = I + dl
        a.k(k, 'opacity', [(0, 0, 'hold'), (f, 0.95, 'in'), (f + 40, 0, 'hold')])
        a.k(k, 'x', [(0, CX + side * 40, 'hold'), (f, CX + side * 40, 'out'), (f + 40, CX + side * reach, 'hold')])
        a.k(k, 'scaleX', [(0, side * 0.3, 'hold'), (f, side * 0.3, 'out'), (f + 40, side * 1.25, 'hold')])
        a.k(k, 'scaleY', [(0, 1, 'hold'), (f, 1, 'out'), (f + 40, 0.6, 'hold')])
        a.k(k, 'rotation', [(0, 0, 'hold'), (f, -side * lift * 0.4, 'out'), (f + 40, -side * lift, 'hold')])
    for i, (x, y, r, rise, drift, dl, life) in enumerate(EMBERS):
        k = 'ember%d' % i
        f = I + dl
        end = min(DUR, f + life)
        a.k(k, 'opacity', [(0, 0, 'hold'), (f, 0, 'out'), (f + 8, 1, 'io'), (end - 18, 0.8, 'in'), (end, 0, 'hold')])
        a.k(k, 'y', [(0, y, 'hold'), (f, y, 'out'), (end, y - rise, 'hold')])
        a.k(k, 'x', [(0, x, 'hold'), (f, x, 'io'), (end, x + drift, 'hold')])
    a.callback('ev:impact', I)
    # the rest pose: every track's last value, held
    rest = Anim(d, 'rest', 1, LY)
    for (key, prop, kind), keys in a.tracks.items():
        rest.k(key, prop, [(0, keys[-1][1], 'hold')], kind)

    L.append('<StateMachine name="Arise" id="%s">' % sm)
    L.append('  <StateMachineTrigger name="rise" id="%s"/>' % d.id('in:rise'))
    L.append('  <StateMachineLayer name="Arise" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="900" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:arise'), d.id('in:rise')))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="500" y="0" animationId="%s" id="%s">' % (d.id('anim:arise'), d.id('st:arise')))
    if not preview:
        L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest'))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="750" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
    L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', choices=['arise', 'rest', 'idle'], help='a state to enter on load (a copy for CLI captures)')
    ap.add_argument('--bg', action='store_true', help='preview only: a black backdrop under the effects')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/shadow/rig)')
    a = ap.parse_args()
    if a.bg and not a.out:
        ap.error('--bg is for preview copies; give --out')
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'shadow', 'rig')
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(a.preview, a.bg))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: shadow\noutput:\n  dir: build\n')
    if not a.out:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
