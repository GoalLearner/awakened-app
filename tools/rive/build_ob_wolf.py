"""Writes the `ob_wolf` rig (onboarding, the Steel Wolf screen: the new player's first fight) as an RML project for the
Rive CLI, the same scripted route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every
timing, colour, size and position is a number in the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_ob_wolf.py                          -> assets/rive-src/ob_wolf/rig/
    py -3.12 tools/rive/build_ob_wolf.py --preview strike_2 --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_ob_wolf.py --sheet <png>
        captures every animation's preview copy headless (over black and over white, for true alpha) and writes a
        contact sheet of the frames laid over the wolf's own picture

Then, in the rig folder:  rive . --verify   /   rive . --publish   (copy build/ob_wolf.riv to assets/rive/)

ob_wolf  (artboard 1000 x 1000, transparent, 60 fps; the SAME square as assets/bosses/the-steel-wolf.webp, 1254 x 1254,
          so artboard units = image pixels x 1000/1254. The app lays the artboard over the picture's rendered cover rect:
          the eyes and the face land on the painting's own)
  state machine "Wolf"
  trigger  wake      the screen opens: the eyes ignite and lightning crackles over the armour (96 frames, 1.6 s)
  trigger  strike    the strike lands; what it shows follows `power`
  number   power     0 nothing landed: a faint glancing spark (30 frames, 0.5 s)
                     1 it bleeds: three claw slashes across the face, a hot flash, a thin ring, sparks (48 frames, 0.8 s)
                     2 beaten: bigger slashes, two rings, shards thrown wide, a brief white flash (66 frames, 1.1 s)
  events   hit       the contact frame of every strike (frame 6, 0.1 s): the app's haptic
           settled   the end of any play; everything is at alpha 0 by then
  The entry state draws nothing. Each play is its own instance (the app plays `wake` once, and a fresh instance with
  `strike` when the strike lands), but a rested rig can be played again.

  Measured on the picture (artboard units): left eye (293, 420) tilted +32 deg, right eye (464, 411) tilted -29 deg
  (the outer corners ride high), the slashes' centre (385, 495) between the eyes and the nose (386, 590).
  No Feather anywhere (the web runtime draws a feathered fill hard): every soft glow is a radial gradient that fades to
  clear by itself, and the lightning's glow is layered strokes.
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402

W = H = 1000
IMG = 1254                                    # the picture's natural size (square)
GOLD, CORE, MID, HOT = 'F5B842', 'FFF4D6', 'FFD98A', 'FFFFFF'
ICE, BLUE, PALE = '9FDCFF', '3AA0FF', 'EAF7FF'
ADD = ' blendModeValue="12"'                  # additive: glows brighten the painting under them, never grey it

# ---------------------------------------------------------------- where things are on the picture (artboard units)
EYES = [('eyeL', 293, 420, 32), ('eyeR', 464, 411, -29)]   # (key, x, y, tilt in degrees)
EYE_LEN, EYE_H = 50, 14                        # the almond that covers each painted eye
FACE = (385, 495)                              # the slashes' centre
GLANCE = (506, 468)                            # power 0: the spark glances off the right cheek
# lightning: (key, start, end, jag, first frame, branch at t) over the armour and the fur
ARCS = [
    ('arc0', (700, 372), (902, 326), 22, 4, 0.55),
    ('arc1', (868, 560), (948, 742), 18, 17, 0.4),
    ('arc2', (88, 470), (44, 758), 20, 29, 0.6),
    ('arc3', (430, 772), (602, 706), 16, 43, 0.5),
    ('arc4', (742, 430), (868, 470), 12, 60, None),   # a last faint one as the eyes settle
]
ARC_ALPHA = [1.0, 0.9, 0.85, 0.8, 0.55]

WAKE = 96
HIT = 6                                        # the contact frame (the `hit` event)
SLASH_ROT = math.radians(118)                  # local +x runs from upper right to lower left, steeply
SLASH_HL = 180                                 # half a claw's length
CLAW_GAP = 54                                  # between the three claws, across the cut
SAG = 24
MAX_SPARKS = 18
MAX_SHARDS = 6
POWER = {
    # dur: frames; claws: draw the claws; scale: claw size; flash: impact star size; ring/ring2: (end scale, life) or None;
    # sparks / reach / size: the sparks; shards: count; white: peak of the white flash (0 = none); glance: power 0's spark
    0: dict(dur=30, claws=False, scale=0.0, flash=0.0, ring=None, ring2=None, sparks=6, reach=(40, 90), spark_size=0.7,
            shards=0, white=0.0, glance=True, origin=GLANCE, glow=0.0),
    1: dict(dur=48, claws=True, scale=1.0, flash=1.1, ring=(2.4, 24), ring2=None, sparks=12, reach=(110, 200),
            spark_size=1.1, shards=0, white=0.0, glance=False, origin=FACE, glow=0.55),
    2: dict(dur=66, claws=True, scale=1.15, flash=1.5, ring=(3.0, 28), ring2=(5, 3.6, 30), sparks=18, reach=(150, 300),
            spark_size=1.35, shards=MAX_SHARDS, white=0.45, glance=False, origin=FACE, glow=0.8),
}


def fill(L, pad, argb, extra=''):
    L.append('%s<Fill name="f"%s><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, extra, argb))


def stops_xml(stops):
    return ''.join('<GradientStop colorValue="%s" position="%s" name="s%d"/>' % (c, fmt(p), i) for i, (c, p) in enumerate(stops))


def soft_oval(L, pad, name, x, y, w, h, stops):
    """a soft glow w x h with no feather: a round radial gradient whose last stop is clear, squashed on a node"""
    L.append('%s<Node x="%s" y="%s" scaleX="%s" scaleY="1" name="%s">' % (pad, fmt(x), fmt(y), fmt(w / float(h)), name))
    L.append('%s  <Shape name="s"><Ellipse width="%s" height="%s" name="e"/><Fill%s name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(h), fmt(h), ADD, fmt(h / 2.0), stops_xml(stops)))
    L.append('%s</Node>' % pad)


def almond(length, height, n=14):
    """a lens: two arcs between the same corners (clockwise on screen)"""
    hl = length / 2.0
    top = [(-hl + 2 * hl * i / n, -height / 2.0 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    bot = [(hl - 2 * hl * i / n, height / 2.0 * math.sin(math.pi * i / n)) for i in range(1, n)]
    return top + bot


def crescent(sag_out, sag_in, hl, n=28, off=0.0):
    """a blade: two arcs between the same ends, bowing toward -y; returns a closed polygon"""
    top = [(-hl + 2 * hl * i / n, -sag_out * (1 - ((-hl + 2 * hl * i / n) / hl) ** 2) + off) for i in range(n + 1)]
    bot = [(-hl + 2 * hl * i / n, -sag_in * (1 - ((-hl + 2 * hl * i / n) / hl) ** 2) + off) for i in range(n + 1)][::-1][1:-1]
    return top + bot


def arc_line(sag, hl, n=28, off=0.0):
    return [(-hl + 2 * hl * i / n, -sag * (1 - ((-hl + 2 * hl * i / n) / hl) ** 2) + off) for i in range(n + 1)]


def bolt(p0, p1, jag, seed, n=9):
    """a jagged lightning path from p0 to p1 (deterministic: the same seed draws the same bolt)"""
    (x0, y0), (x1, y1) = p0, p1
    dx, dy = x1 - x0, y1 - y0
    ln = math.hypot(dx, dy)
    px, py = -dy / ln, dx / ln
    pts = []
    for i in range(n + 1):
        t = i / float(n)
        k = 0 if i in (0, n) else (((seed * 7 + i * 13) % 11) / 5.0 - 1.0) * jag * (1 - abs(2 * t - 1) * 0.5)
        pts.append((x0 + dx * t + px * k, y0 + dy * t + py * k))
    return pts


def stroke_layers(d, L, pad, key, pts, layers):
    """one path drawn as layered strokes (wide and faint under thin and bright), each with its own trim"""
    L.append('%s<Shape name="%s">' % (pad, key))
    poly_path(L, pad + '  ', pts, closed=False)
    for j, (th, argb, add) in enumerate(layers):
        tk = '%sT%d' % (key, j)
        L.append('%s  <Stroke thickness="%s" cap="round" join="round"%s name="s%d"><SolidColor colorValue="%s" name="c"/>'
                 '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (pad, fmt(th), ADD if add else '', j, argb, d.id(tk)))
        d.rest(tk, 'end', 0.0)
    L.append('%s</Shape>' % pad)
    return ['%sT%d' % (key, j) for j in range(len(layers))]


def build(preview=None, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="ob_wolf" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="hit" id="%s"/>' % d.id('ev:hit'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    trims = {}
    # draw order: the first declared paints on top
    # ---- sparks (thrown from an origin keyed per animation: the face, or the cheek for a glance)
    node_open(d, L, P, 'sparkO', FACE[0], FACE[1])
    Q = P + '  '
    for i in range(MAX_SPARKS):
        k = 'spark%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        node_open(d, L, Q + '  ', k + 'g', 0, 0)
        node_open(d, L, Q + '    ', k + 'r', 0, 0)
        S = Q + '      '
        L.append('%s<Shape name="s">' % S)
        poly_path(L, S + '  ', [(-12, 0), (0, -3), (12, 0), (0, 3)])
        fill(L, S + '  ', 'FF' + (ICE if i % 5 == 4 else (CORE if i % 3 == 0 else GOLD)))
        L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (Q + '    ')); L.append('%s</Node>' % (Q + '  ')); L.append('%s</Node>' % Q)
    # ---- shards (power 2): small gold blades with a pale edge, thrown wide, turning
    for i in range(MAX_SHARDS):
        k = 'shard%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        node_open(d, L, Q + '  ', k + 'g', 0, 0)
        node_open(d, L, Q + '    ', k + 'r', 0, 0)
        S = Q + '      '
        tri = [(-14, -9), (18, 0), (-10, 10)] if i % 2 else [(-16, -6), (14, -4), (-4, 11)]
        L.append('%s<Shape name="edge">' % S); poly_path(L, S + '  ', [(x * 1.25, y * 1.25) for x, y in tri]); fill(L, S + '  ', 'FF' + GOLD); L.append('%s</Shape>' % S)
        L.append('%s<Shape name="core">' % S); poly_path(L, S + '  ', [(x * 0.7, y * 0.7) for x, y in tri]); fill(L, S + '  ', 'FF' + CORE); L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (Q + '    ')); L.append('%s</Node>' % (Q + '  ')); L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)

    # ---- the glance (power 0): a small four-point spark off the cheek
    node_open(d, L, P, 'glance', GLANCE[0], GLANCE[1], opacity=0, sx=0.3, sy=0.3)
    L.append('%s  <Shape name="star"><Star width="70" height="70" points="4" innerRadius="0.14" name="p"/>' % P); fill(L, P + '    ', 'FF' + CORE); L.append('%s  </Shape>' % P)
    soft_oval(L, P + '  ', 'glow', 0, 0, 130, 130, [('99' + GOLD, 0), ('40' + GOLD, 0.4), ('00' + GOLD, 1)])
    L.append('%s</Node>' % P)

    # ---- the impact: a crisp four-point star with a hot dot, over a soft white-gold bloom
    node_open(d, L, P, 'flash', FACE[0], FACE[1], opacity=0, sx=0.2, sy=0.2)
    L.append('%s  <Shape name="dot"><Ellipse width="22" height="22" name="e"/>' % P); fill(L, P + '    ', 'FFFFFFFF'); L.append('%s  </Shape>' % P)
    L.append('%s  <Shape name="star"><Star width="150" height="150" points="4" innerRadius="0.12" name="p"/>' % P); fill(L, P + '    ', 'FF' + CORE); L.append('%s  </Shape>' % P)
    L.append('%s  <Shape name="starEdge"><Star width="176" height="176" points="4" innerRadius="0.14" name="p"/>' % P); fill(L, P + '    ', 'DD' + GOLD); L.append('%s  </Shape>' % P)
    L.append('%s</Node>' % P)
    node_open(d, L, P, 'bloom', FACE[0], FACE[1], opacity=0, sx=0.6, sy=0.6)
    soft_oval(L, P + '  ', 'g', 0, 0, 420, 420, [('CC' + HOT, 0), ('77' + CORE, 0.25), ('33' + GOLD, 0.55), ('00' + GOLD, 1)])
    L.append('%s</Node>' % P)

    # ---- the claws: three blades across the face, each revealed and wiped by its own moving clip
    hl = SLASH_HL
    off = SAG * 0.725
    node_open(d, L, P, 'claws', FACE[0], FACE[1])
    Q = P + '  '
    node_open(d, L, Q, 'clawsR', 0, 0, rot=SLASH_ROT)
    R = Q + '  '
    for j, (gap, ln) in enumerate(((-CLAW_GAP, 0.82), (0, 1.0), (CLAW_GAP, 0.86))):
        c = 'claw%d' % j
        node_open(d, L, R, c, 0, gap)
        C = R + '  '
        L.append('%s<ClippingShape sourceId="%s" name="clip"/>' % (C, d.id(c + 'mask')))
        node_open(d, L, C, c + 'wipe', -3 * hl, 0)
        L.append('%s  <Shape name="mask" id="%s"><Rectangle width="%s" height="200" name="r"/></Shape>' % (C, d.id(c + 'mask'), fmt(4 * hl)))
        L.append('%s</Node>' % C)
        h2 = hl * ln
        node_open(d, L, C, c + 'trail', 0, 0, opacity=0)
        L.append('%s  <Shape name="line">' % C); poly_path(L, C + '    ', arc_line(SAG * 0.725, h2 * 0.97, off=off), closed=False)
        L.append('%s    <Stroke thickness="2.5" cap="round" name="s"><SolidColor colorValue="FF%s" name="c"/></Stroke>' % (C, CORE))
        L.append('%s    <Stroke thickness="9" cap="round"%s name="g"><SolidColor colorValue="40%s" name="c"/></Stroke></Shape>' % (C, ADD, GOLD))
        L.append('%s</Node>' % C)
        node_open(d, L, C, c + 'blade', 0, 0, opacity=0)
        B = C + '  '
        L.append('%s<Shape name="hot">' % B); poly_path(L, B + '    ', crescent(SAG * 0.76, SAG * 0.69, h2 * 0.86, off=off)); fill(L, B + '  ', 'FF' + HOT); L.append('%s</Shape>' % B)
        L.append('%s<Shape name="core">' % B); poly_path(L, B + '    ', crescent(SAG * 0.84, SAG * 0.6, h2 * 0.93, off=off)); fill(L, B + '  ', 'FF' + CORE); L.append('%s</Shape>' % B)
        L.append('%s<Shape name="mid">' % B); poly_path(L, B + '    ', crescent(SAG * 0.93, SAG * 0.52, h2 * 0.97, off=off)); fill(L, B + '  ', 'FF' + MID); L.append('%s</Shape>' % B)
        L.append('%s<Shape name="edge">' % B); poly_path(L, B + '    ', crescent(SAG * 1.02, SAG * 0.43, h2, off=off)); fill(L, B + '  ', 'FF' + GOLD); L.append('%s</Shape>' % B)
        L.append('%s</Node>' % C)
        # the blade's glow: the same arc as layered additive strokes (no feather)
        node_open(d, L, C, c + 'glow', 0, 0, opacity=0)
        L.append('%s  <Shape name="g">' % C); poly_path(L, C + '    ', arc_line(SAG * 0.72, h2 * 0.95, off=off), closed=False)
        for th, a in ((16, '55'), (30, '26'), (48, '12')):
            L.append('%s    <Stroke thickness="%d" cap="round"%s name="s%d"><SolidColor colorValue="%s%s" name="c"/></Stroke>' % (C, th, ADD, th, a, GOLD))
        L.append('%s  </Shape>' % C)
        L.append('%s</Node>' % C)
        L.append('%s</Node>' % R)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)

    # ---- the shock rings (constant stroke width as they grow: crisp, thin)
    for k, rgb, th in (('ring2', CORE, '2'), ('ring', GOLD, '2.5')):
        node_open(d, L, P, k, FACE[0], FACE[1], opacity=0, sx=0.4, sy=0.4)
        L.append('%s  <Shape name="r"><Ellipse width="160" height="160" name="e"/><Stroke thickness="%s" transformAffectsStroke="false" name="s">'
                 '<SolidColor colorValue="FF%s" name="c"/></Stroke></Shape>' % (P, th, rgb))
        L.append('%s</Node>' % P)

    # ---- the eyes: a blue-white almond over each painted eye, a soft electric glow and a thin flare streak
    for key, x, y, tilt in EYES:
        node_open(d, L, P, key, x, y, opacity=0)
        E = P + '  '
        node_open(d, L, E, key + 'flare', 0, 0, opacity=0, sx=0.3)
        soft_oval(L, E + '  ', 'streak', 0, 0, 210, 7, [('CC' + PALE, 0), ('77' + ICE, 0.3), ('00' + BLUE, 1)])
        L.append('%s</Node>' % E)
        L.append('%s<Node x="0" y="0" rotation="%s" name="tilt">' % (E, fmt(math.radians(tilt))))
        node_open(d, L, E + '  ', key + 'core', 0, 0, sx=0.6, sy=0.6)
        T = E + '    '
        L.append('%s<Shape name="hot">' % T); poly_path(L, T + '  ', almond(EYE_LEN * 0.46, EYE_H * 0.4)); fill(L, T + '  ', 'FFFFFFFF'); L.append('%s</Shape>' % T)
        L.append('%s<Shape name="core">' % T); poly_path(L, T + '  ', almond(EYE_LEN, EYE_H)); fill(L, T + '  ', 'FF' + ICE); L.append('%s</Shape>' % T)
        L.append('%s</Node>' % (E + '  '))
        soft_oval(L, E + '  ', 'halo', 0, 0, 92, 40, [('FF' + ICE, 0), ('AA' + ICE, 0.35), ('00' + BLUE, 1)])
        L.append('%s</Node>' % E)
        node_open(d, L, E, key + 'glow', 0, 0, sx=0.6, sy=0.6)
        soft_oval(L, E + '  ', 'g', 0, 0, 230, 120, [('AA' + BLUE, 0), ('48' + BLUE, 0.35), ('00' + BLUE, 1)])
        L.append('%s</Node>' % E)
        L.append('%s</Node>' % P)

    # ---- lightning over the armour and the fur: a jagged bolt (and a short branch), drawn on with trims
    layers = [(2.6, 'FF' + PALE, False), (7, 'B3' + BLUE, True), (16, '38' + BLUE, True)]
    for i, (key, p0, p1, jag, f0, br) in enumerate(ARCS):
        node_open(d, L, P, key, 0, 0, opacity=0)
        pts = bolt(p0, p1, jag, i + 3)
        trims[key] = stroke_layers(d, L, P + '  ', key + 'm', pts, layers)
        if br is not None:
            j = int(br * (len(pts) - 1))
            bx, by = pts[j]
            dx, dy = p1[0] - p0[0], p1[1] - p0[1]
            ln = math.hypot(dx, dy)
            ang = math.atan2(dy, dx) + (0.7 if i % 2 else -0.7)
            q1 = (bx + math.cos(ang) * ln * 0.35, by + math.sin(ang) * ln * 0.35)
            trims[key] += stroke_layers(d, L, P + '  ', key + 'b', bolt((bx, by), q1, jag * 0.6, i + 9, n=5),
                                        [(1.6, 'EE' + PALE, False), (5, '80' + BLUE, True), (11, '26' + BLUE, True)])
        L.append('%s</Node>' % P)

    # ---- the white flash (power 2): a wide soft bloom over the whole face, gone in a third of a second
    node_open(d, L, P, 'white', FACE[0], FACE[1], opacity=0)
    soft_oval(L, P + '  ', 'g', 0, 0, 1250, 1250, [('A0' + HOT, 0), ('48' + CORE, 0.35), ('00' + CORE, 1)])
    L.append('%s</Node>' % P)

    if backdrop:                              # preview copies only: an opaque ground, so a capture's alpha can be recovered
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W // 2, H // 2, W, H))
        fill(L, P + '  ', backdrop); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- animations
    LY = 'Wolf'
    idle = Anim(d, 'idle', 1, LY)
    for key in ['eyeL', 'eyeR', 'flash', 'bloom', 'glance', 'ring', 'ring2', 'white'] + [a[0] for a in ARCS]:
        idle.hold(key, 'opacity', 0)

    # ---- wake: the eyes ignite, flare, settle and fade; the bolts crackle one after another
    a = Anim(d, 'wake', WAKE, LY)
    for n, (key, x, y, tilt) in enumerate(EYES):
        s = n * 2                              # the second eye a hair behind the first
        a.k(key, 'opacity', [(0, 0, 'hold'), (s, 0, 'out'), (s + 6, 1, 'hold'), (60, 1, 'io'), (WAKE - 4, 0, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k(key + 'core', p, [(0, 0.5, 'hold'), (s, 0.5, 'back'), (s + 8, 1.12, 'io'), (s + 20, 1.0, 'hold')])
            a.k(key + 'glow', p, [(0, 0.5, 'hold'), (s, 0.5, 'out'), (s + 10, 1.25, 'io'), (s + 34, 0.85, 'io'), (60, 0.95, 'io'), (WAKE - 4, 0.7, 'hold')])
        a.k(key + 'glow', 'opacity', [(0, 1, 'hold'), (s + 10, 1, 'io'), (s + 34, 0.6, 'io'), (52, 0.75, 'io'), (60, 0.5, 'hold')])
        a.k(key + 'flare', 'opacity', [(0, 0, 'hold'), (s + 4, 0, 'out'), (s + 10, 0.95, 'in'), (s + 26, 0, 'hold')])
        a.k(key + 'flare', 'scaleX', [(0, 0.3, 'hold'), (s + 4, 0.3, 'out'), (s + 26, 1.2, 'hold')])
    for i, (key, p0, p1, jag, f0, br) in enumerate(ARCS):
        pk = ARC_ALPHA[i]
        # on, a flicker, on, then gone: about a tenth of a second each
        a.k(key, 'opacity', [(0, 0, 'hold'), (f0, pk, 'hold'), (f0 + 3, pk * 0.3, 'hold'), (f0 + 4, pk, 'hold'),
                             (f0 + 7, pk, 'in'), (f0 + 12, 0, 'hold')])
        for t in trims[key]:
            a.k(t, 'end', [(0, 0, 'hold'), (f0, 0.15, 'out'), (f0 + 3, 1, 'hold')])
    a.k('sparkO', 'x', [(0, FACE[0], 'hold')]); a.k('sparkO', 'y', [(0, FACE[1], 'hold')])
    rw = Anim(d, 'rest_wake', 1, LY)
    rw.hold('eyeL', 'opacity', 0)

    # ---- strike, by power
    for pw, t in POWER.items():
        a = Anim(d, 'strike_%d' % pw, t['dur'], LY)
        I, end = HIT, t['dur']
        ox, oy = t['origin']
        a.k('sparkO', 'x', [(0, ox, 'hold')]); a.k('sparkO', 'y', [(0, oy, 'hold')])
        if t['claws']:
            sc = t['scale']
            a.k('claws', 'scaleX', [(0, sc, 'hold')]); a.k('claws', 'scaleY', [(0, sc, 'hold')])
            for j in range(3):
                c = 'claw%d' % j
                w0, w1 = 1 + j, I + j - 1
                a.k(c + 'wipe', 'x', [(0, -3 * hl, 'hold'), (w0, -3 * hl, 'out'), (w1, -hl, 'in'), (end - 8, hl * 2.4, 'hold')])
                a.k(c + 'blade', 'opacity', [(0, 0, 'hold'), (w0, 1, 'hold'), (w1 + 2, 1, 'out'), (w1 + 10, 0, 'hold')])
                a.k(c + 'glow', 'opacity', [(0, 0, 'hold'), (w0, t['glow'], 'hold'), (w1 + 1, t['glow'], 'out'), (w1 + 14, 0, 'hold')])
                a.k(c + 'trail', 'opacity', [(0, 0, 'hold'), (w1, 0, 'out'), (w1 + 3, 0.95, 'in'), (end - 10, 0, 'hold')])
            f = t['flash']
            a.k('flash', 'opacity', [(0, 0, 'hold'), (I, 1, 'hold'), (I + 3, 1, 'in'), (I + 12, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k('flash', p, [(0, 0.2, 'hold'), (I, 0.2, 'out'), (I + 3, f, 'io'), (I + 12, f * 0.35, 'hold')])
            a.k('bloom', 'opacity', [(0, 0, 'hold'), (I - 1, 0, 'out'), (I + 2, 0.9, 'in'), (I + 18, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k('bloom', p, [(0, 0.6, 'hold'), (I - 1, 0.6, 'out'), (I + 18, 0.6 + 0.4 * f, 'hold')])
        if t['glance']:
            a.k('glance', 'opacity', [(0, 0, 'hold'), (I, 0.85, 'hold'), (I + 3, 0.85, 'in'), (I + 14, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k('glance', p, [(0, 0.3, 'hold'), (I, 0.3, 'out'), (I + 3, 0.8, 'io'), (I + 14, 0.25, 'hold')])
            a.k('glance', 'rotation', [(0, 0, 'hold'), (I, 0, 'lin'), (I + 14, 0.5, 'hold')])
        for k, spec, pk in (('ring', t['ring'], 1.0), ('ring2', t['ring2'], 0.85)):
            if not spec:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            if k == 'ring':
                dl, (re, rl) = 0, spec
            else:
                dl, re, rl = spec
            a.k(k, 'opacity', [(0, 0, 'hold'), (I + dl, pk, 'lin'), (I + dl + rl, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k(k, p, [(0, 0.4, 'hold'), (I + dl, 0.4, 'out'), (I + dl + rl, re, 'hold')])
        if t['white']:
            a.k('white', 'opacity', [(0, 0, 'hold'), (I, 0, 'out'), (I + 2, t['white'], 'in'), (I + 20, 0, 'hold')])
        # sparks: thrown outward (ease out) while gravity pulls them down (ease in), shrinking as they fade
        n = t['sparks']
        for i in range(MAX_SPARKS):
            k = 'spark%d' % i
            if i >= n:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            if t['glance']:
                ang = -60 + 70.0 * i / max(1, n - 1)        # a glance throws up and to the right
            else:
                ang = -90 + 360.0 * i / n + 17 * ((i * 7) % 3 - 1)
            rad = math.radians(ang)
            r0, r1 = t['reach']
            dist = r0 + (r1 - r0) * ((i * 5) % 7) / 6.0
            dx, dy = math.cos(rad) * dist, math.sin(rad) * dist - 30
            life = min(end - I - 2, (14 if t['glance'] else 20) + (i * 4) % 9 + 4 * pw)
            fall = 40 + 18 * ((i * 3) % 4)
            st = I + (i % 2)
            sz = t['spark_size'] * (0.8 + 0.4 * ((i * 11) % 5) / 4.0)
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life // 2, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dx, 'hold')])
            a.k(k, 'y', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dy, 'hold')])
            a.k(k + 'g', 'y', [(0, 0, 'hold'), (st, 0, 'in'), (st + life, fall, 'hold')])
            a.k(k + 'r', 'rotation', [(0, rad, 'hold'), (st, rad, 'lin'), (st + life, rad + (0.5 if dx < 0 else -0.5) * (1 if dy < 0 else 0.4), 'hold')])
            a.k(k + 'r', 'scaleX', [(0, sz * 1.4, 'hold'), (st, sz * 1.4, 'in'), (st + life, sz * 0.3, 'hold')])
            a.k(k + 'r', 'scaleY', [(0, sz, 'hold'), (st, sz, 'in'), (st + life, sz * 0.4, 'hold')])
        # shards (power 2): thrown wide and turning, falling as they go
        for i in range(MAX_SHARDS):
            k = 'shard%d' % i
            if i >= t['shards']:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            ang = math.radians(-150 + 300.0 * i / (MAX_SHARDS - 1) + 9 * ((i * 5) % 3 - 1))
            dist = 230 + 40 * ((i * 3) % 4)
            dx, dy = math.cos(ang) * dist, math.sin(ang) * dist - 40
            life = 34 + (i * 7) % 12
            st = I + 1
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life * 2 // 3, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dx, 'hold')])
            a.k(k, 'y', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dy, 'hold')])
            a.k(k + 'g', 'y', [(0, 0, 'hold'), (st, 0, 'in'), (st + life, 90 + 20 * (i % 3), 'hold')])
            spin = (2.5 + i % 3) * (1 if i % 2 else -1)
            a.k(k + 'r', 'rotation', [(0, ang, 'hold'), (st, ang, 'lin'), (st + life, ang + spin, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k(k + 'r', p, [(0, 1.0, 'hold'), (st, 1.0, 'in'), (st + life, 0.5, 'hold')])
        a.callback('ev:hit', I)
        rs = Anim(d, 'rest_%d' % pw, 1, LY)
        rs.hold('flash', 'opacity', 0)

    # ---------------------------------------------------------------- the state machine
    L.append('<StateMachine name="Wolf" id="%s">' % sm)
    L.append('  <StateMachineNumber name="power" value="0" id="%s"/>' % d.id('in:power'))
    L.append('  <StateMachineTrigger name="wake" id="%s"/>' % d.id('in:wake'))
    L.append('  <StateMachineTrigger name="strike" id="%s"/>' % d.id('in:strike'))
    L.append('  <StateMachineLayer name="Wolf" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def go(indent):
        L.append('%s<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>'
                 % (indent, d.id('st:wake'), d.id('in:wake')))
        for pw, conds in ((2, [('greaterThanOrEqual', 2)]), (1, [('greaterThanOrEqual', 1), ('lessThan', 2)]), (0, [('lessThan', 1)])):
            cx = ''.join('<TransitionNumberCondition inputId="%s" opValue="%s" value="%d"/>' % (d.id('in:power'), op, v) for op, v in conds)
            L.append('%s<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/>%s</StateTransition>'
                     % (indent, d.id('st:strike_%d' % pw), d.id('in:strike'), cx))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        go('      ')
    L.append('    </AnimationState>')
    plays = [('wake', 'rest_wake')] + [('strike_%d' % pw, 'rest_%d' % pw) for pw in POWER]
    for n, (play, rest) in enumerate(plays):
        y = -120 + 120 * n
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:' + play), d.id('st:' + play)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:' + rest))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:' + rest), d.id('st:' + rest)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        if not preview:
            go('      ')                     # a rested rig can play again
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(out, preview=None, backdrop=None):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(preview, backdrop))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: ob_wolf\noutput:\n  dir: build\n')
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


def capture(play, frames, tmp):
    """true-alpha RGBA frames of one animation: a black and a white capture of a preview copy, solved per pixel"""
    import numpy as np
    from PIL import Image
    caps = {}
    for bg, argb_bg in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
        proj = os.path.join(tmp, play + bg)
        write_project(proj, play, argb_bg)
        cmds, at = [], 0
        for fr in frames:
            if fr > at:
                cmds.append('advance %d' % (fr - at)); at = fr
            cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % fr).replace('\\', '/'))
        cmds.append('quit')
        cf = os.path.join(proj, 'cmds.txt')
        open(cf, 'w', newline='\n').write('\n'.join(cmds) + '\n')
        r = subprocess.run([rive_exe(), proj, '--commands=%s' % cf], capture_output=True, text=True)
        if r.returncode:
            print(r.stdout, r.stderr); raise SystemExit('capture failed')
        caps[bg] = proj
    out = {}
    for fr in frames:
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.clip(k / np.maximum(a, 1e-3)[..., None], 0, 255)
        out[fr] = (Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA'), Image.fromarray(k.astype(np.uint8), 'RGB'))
    return out


def sheet(path, frames_dir=None, cell=300):
    """every animation at a handful of frames, ADDED onto the wolf's own picture (the rig's glows are additive, so the
    over-black capture added to the picture is what the screen shows)"""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    wolf = Image.open(os.path.join(ROOT, 'assets', 'bosses', 'the-steel-wolf.webp')).convert('RGB').resize((cell, cell), Image.LANCZOS)
    wolf_a = np.asarray(wolf, dtype=np.float32)
    tmp = tempfile.mkdtemp(prefix='ob_wolf_prev_')
    plays = [('wake', WAKE, [0, 4, 8, 14, 20, 32, 46, 62, 80, WAKE])] + \
            [('strike_%d' % pw, t['dur'], sorted(set([0, 3, HIT, HIT + 3, HIT + 8, HIT + 16, (HIT + t['dur']) // 2 + 6, t['dur']])))
             for pw, t in POWER.items()]
    rows = []
    for play, dur, frames in plays:
        frames = [f for f in frames if f <= dur]
        imgs = capture(play, frames, tmp)
        last = int(np.asarray(imgs[frames[-1]][0])[..., 3].max())
        print('%s: last frame (f%d) max alpha %d' % (play, frames[-1], last))
        if frames_dir:
            os.makedirs(frames_dir, exist_ok=True)
            for f, (im, _) in imgs.items():
                im.save(os.path.join(frames_dir, '%s_f%03d.png' % (play, f)))
        rows.append((play, frames, imgs))
    cols = max(len(f) for _, f, _ in rows)
    lab = 18
    im = Image.new('RGB', (cols * cell, len(rows) * (cell + lab)), (0x13, 0x13, 0x2a))
    dr = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=13)
    for ri, (play, frames, imgs) in enumerate(rows):
        y = ri * (cell + lab)
        for ci, fr in enumerate(frames):
            x = ci * cell
            rgba, over_black = imgs[fr]
            # the true-alpha frame composited normally over the picture (what srcOver parts do) ...
            tile = wolf.convert('RGBA'); tile.alpha_composite(rgba.resize((cell, cell), Image.LANCZOS))
            im.paste(tile.convert('RGB'), (x, y + lab))
            tag = ' HIT' if (fr == HIT and play != 'wake') else ''
            dr.text((x + 4, y + 2), '%s f%d (%.2fs)%s' % (play, fr, fr / 60.0, tag), fill=(200, 200, 220), font=font)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures): wake, strike_0, strike_1, strike_2')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/ob_wolf/rig)')
    ap.add_argument('--bg', help='with --preview: an opaque ARGB backdrop (e.g. FF000000)')
    ap.add_argument('--sheet', help='write a contact sheet of every animation over the wolf to this png')
    ap.add_argument('--frames', help='with --sheet: also keep the true-alpha frames in this folder')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet, frames_dir=a.frames); return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'ob_wolf', 'rig')
    print('wrote', write_project(out, a.preview, a.bg))


if __name__ == '__main__':
    main()
