"""Writes the `levelup` rig (the stat level-up screen, showStatUps in app.js) as an RML project for the Rive CLI, the
same scripted route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every timing,
colour and size is a number in the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_levelup.py                          -> assets/rive-src/levelup/rig/
    py -3.12 tools/rive/build_levelup.py --preview level_2 --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_levelup.py --sheet <png>
        builds every tier's preview copies in a temp folder, captures them headless (over black and over white, for
        true alpha) and writes a contact sheet on the overlay's colour with a stand-in of the HTML text on top

Then, in the rig folder:  rive . --verify   (publishing is the lead's step)

levelup  (artboard 400 x 400, transparent, 60 fps; the burst point is the artboard centre, which the app puts on the
          overlay's 50% / 46% point. It plays BEHIND the HTML text block, roughly the middle 300 x 160)
  state machine "Level"
  trigger  play      play once (from the entry state or from rest)
  number   tier      0 a normal level, 1 a milestone (bonus XP: bigger), 2 mastered (level 20: the biggest, longer)
  events   impact    frame 15 (0.25 s): the moment the new number pops (statup-to's .25 s delay)
           settled   the end: frame 78 (1.3 s) tier 0, frame 96 (1.6 s) tier 1, frame 114 (1.9 s) tier 2;
                     everything is at alpha 0 by then
  The entry state draws nothing. A column of light rises from the bottom edge through the centre and out of the top
  (only a dim violet haze where it crosses the text), a thin rune ring stamps in around the text at the impact while a soft shock ring
  runs outward, sparks fly from the centre and chevrons rise above the text. Tier 1 adds a second ring, faint light
  rays and more sparks; tier 2 adds a second pulse (a third ring and a second spark wave) and holds a little longer.
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402

W = H = 400
GOLD, CORE, HOT, VIOLET = 'F5B842', 'FFF4D6', 'FFFFFF', 'A78BFA'
I = 15                                        # the impact frame (the `impact` event): 0.25 s
SEG_GAP = 88                                  # the column's gold segments stop this far above / below the centre
SEG = H / 2 - SEG_GAP
RING_R = 150                                  # the rune ring's radius at rest: just clear of the text block's sides
MAX_SPARKS = 18
MAX_CHEV = 4
TIER = {
    # dur: frames (the `settled` frame); col: column hold after the impact (frames); glow: the soft wash's peak alpha;
    # shock: (end scale, life, peak alpha) of the outward ring; ring2 / ring3: (delay, end scale, life, peak) or None;
    # rays: peak alpha of the faint light rays (0 = none); sparks: count; wave2: sparks thrown again at this delay
    # (the last third of them) or None; reach: spark distance; chev: chevrons; hold: how long the rune ring holds
    0: dict(dur=78, col=26, glow=0.55, shock=(1.22, 30, 0.75), ring2=None, ring3=None, rays=0.0, sparks=10,
            wave2=None, reach=(110, 160), chev=2, hold=30, spark_size=1.0),
    1: dict(dur=96, col=34, glow=0.75, shock=(1.23, 34, 0.9), ring2=(6, 1.2, 40, 0.75), ring3=None, rays=0.45,
            sparks=14, wave2=None, reach=(120, 176), chev=3, hold=40, spark_size=1.15),
    2: dict(dur=114, col=44, glow=0.95, shock=(1.24, 36, 1.0), ring2=(6, 1.21, 42, 0.85), ring3=(26, 1.2, 40, 0.7),
            rays=0.75, sparks=18, wave2=26, reach=(126, 184), chev=4, hold=52, spark_size=1.25),
}


def fill(L, pad, argb, extra=''):
    L.append('%s<Fill name="f"%s><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, extra, argb))


def stops_xml(stops):
    return ''.join('<GradientStop colorValue="%s" position="%s" name="s%d"/>' % (c, fmt(p), i) for i, (c, p) in enumerate(stops))


def cw_rect(x0, y0, x1, y1):
    """a rectangle's corners clockwise on screen (y down): a feathered fill draws only clockwise contours"""
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def soft_oval(L, pad, name, x, y, w, h, stops):
    """a soft glow w x h with no feather: a round radial gradient whose last stop is clear, squashed on a node
    (the CLI drops a feather on a gradient and the web runtime can draw a feathered solid fill hard-edged, so every
    soft glow in this rig is a gradient that fades to transparent by itself)"""
    L.append('%s<Node x="%s" y="%s" scaleX="%s" scaleY="1" name="%s">' % (pad, fmt(x), fmt(y), fmt(w / float(h)), name))
    L.append('%s  <Shape name="s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(h), fmt(h), fmt(h / 2.0), stops_xml(stops)))
    L.append('%s</Node>' % pad)


def soft_ring(L, pad, name, r, width, argb):
    """a soft band of radius r, fading to clear `width` either side: a disc whose radial gradient is clear except
    around r (no feather, so the CLI and the web runtime draw it alike)"""
    ro = float(r + width)
    clear = '00' + argb[2:]
    L.append('%s<Shape name="%s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, name, fmt(2 * ro), fmt(2 * ro), fmt(ro),
                stops_xml([(clear, 0), (clear, (r - width) / ro), (argb, r / ro), (clear, 1)])))


def build(preview=None, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="levelup" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="impact" id="%s"/>' % d.id('ev:impact'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', W / 2, H / 2)
    Q = P + '  '
    # draw order: the first declared paints on top
    # sparks: small diamonds thrown from the centre
    for i in range(MAX_SPARKS):
        k = 'spark%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        node_open(d, L, Q + '  ', k + 'g', 0, 0)
        node_open(d, L, Q + '    ', k + 'r', 0, 0)
        S = Q + '      '
        L.append('%s<Shape name="s">' % S)
        poly_path(L, S + '  ', [(-9, 0), (0, -2.2), (9, 0), (0, 2.2)])
        fill(L, S + '  ', 'FF' + (CORE if i % 3 == 0 else (VIOLET if i % 3 == 2 else GOLD)))
        L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (Q + '    ')); L.append('%s</Node>' % (Q + '  ')); L.append('%s</Node>' % Q)
    # chevrons rising above the text
    for j in range(MAX_CHEV):
        k = 'chev%d' % j
        node_open(d, L, Q, k, 0, -104, opacity=0)
        L.append('%s  <Shape name="c">' % Q); poly_path(L, Q + '    ', [(-15, 7), (0, -6), (15, 7)], closed=False)
        L.append('%s    <Stroke thickness="1.6" cap="round" join="miter" name="core"><SolidColor colorValue="FF%s" name="c"/></Stroke>' % (Q, HOT))
        L.append('%s    <Stroke thickness="4" cap="round" join="miter" name="edge"><SolidColor colorValue="FF%s" name="c"/></Stroke>' % (Q, GOLD))
        L.append('%s  </Shape>' % Q)
        soft_oval(L, Q + '  ', 'glow', 0, 1, 50, 30, [('66' + GOLD, 0), ('30' + GOLD, 0.5), ('00' + GOLD, 1)])
        L.append('%s</Node>' % Q)
    # the rune ring: a thin gold circle, a violet inner line, tick marks and four studs
    node_open(d, L, Q, 'ring', 0, 0, opacity=0, sx=1.14, sy=1.14)
    R = Q + '  '
    ticks = []
    for t in range(36):
        a = math.radians(t * 10 + 5)
        r0, r1 = (RING_R + 5, RING_R + 13) if t % 3 == 0 else (RING_R + 6, RING_R + 9)
        ticks.append([(math.cos(a) * r0, math.sin(a) * r0), (math.cos(a) * r1, math.sin(a) * r1)])
    L.append('%s<Shape name="ticks">' % R)
    for seg in ticks:
        poly_path(L, R + '  ', seg, closed=False)
    L.append('%s  <Stroke thickness="1.4" cap="round" transformAffectsStroke="false" name="s"><SolidColor colorValue="DD%s" name="c"/></Stroke>' % (R, CORE))
    L.append('%s</Shape>' % R)
    L.append('%s<Shape name="studs">' % R)
    for t in range(4):
        a = math.radians(45 + 90 * t)
        cx, cy = math.cos(a) * RING_R, math.sin(a) * RING_R
        poly_path(L, R + '  ', [(cx - 5, cy), (cx, cy - 5), (cx + 5, cy), (cx, cy + 5)][::-1])
    fill(L, R + '  ', 'FF' + CORE)
    L.append('%s</Shape>' % R)
    L.append('%s<Shape name="line"><Ellipse width="%d" height="%d" name="e"/><Stroke thickness="1.8" transformAffectsStroke="false" name="s">'
             '<SolidColor colorValue="FF%s" name="c"/></Stroke></Shape>' % (R, 2 * RING_R, 2 * RING_R, GOLD))
    L.append('%s<Shape name="inner"><Ellipse width="%d" height="%d" name="e"/><Stroke thickness="1" transformAffectsStroke="false" name="s">'
             '<SolidColor colorValue="BB%s" name="c"/></Stroke></Shape>' % (R, 2 * RING_R - 18, 2 * RING_R - 18, VIOLET))
    soft_ring(L, R, 'glow', RING_R, 8, '66' + GOLD)
    L.append('%s</Node>' % Q)
    # the shock rings: soft bands (gradient rings, no feather) running outward
    for k, rgb, width, alpha in (('shock', GOLD, 7, 'CC'), ('ring2', VIOLET, 11, 'BB'), ('ring3', CORE, 6, 'AA')):
        node_open(d, L, Q, k, 0, 0, opacity=0, sx=0.92, sy=0.92)
        soft_ring(L, Q + '  ', 'r', RING_R, width, alpha + rgb)
        L.append('%s</Node>' % Q)
    # faint light rays outside the text (tiers 1 and 2): thin spokes under a radial gradient that is clear inside r 110
    node_open(d, L, Q, 'rays', 0, 0, opacity=0)
    L.append('%s  <Shape name="spokes">' % Q)
    for t in range(16):
        a = math.radians(t * 22.5 + 11.25)
        r0, r1 = 96, (198 if t % 2 else 172)
        ux, uy = math.cos(a), math.sin(a)
        px, py = -uy, ux
        w = 4.5 if t % 2 else 3.0
        poly_path(L, Q + '    ', [(ux * r0 + px * w, uy * r0 + py * w), (ux * r1, uy * r1), (ux * r0 - px * w, uy * r0 - py * w)])
    L.append('%s    <Fill blendModeValue="12" name="f"><RadialGradient startX="0" startY="0" endX="200" endY="0" name="g">%s</RadialGradient></Fill>'
             % (Q, stops_xml([('00' + GOLD, 0), ('00' + GOLD, 0.5), ('99' + GOLD, 0.72), ('55' + CORE, 0.85), ('00' + GOLD, 1)])))
    L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the column's bright tips: one rises from the bottom edge to just under the text, one leaves above it, so
    # nothing bright crosses the text block itself
    for k in ('headLo', 'headHi'):
        node_open(d, L, Q, k, 0, 0, opacity=0)
        L.append('%s  <Node x="0" y="0" scaleX="0.22" scaleY="0.75" name="squash">' % Q)
        L.append('%s    <Shape name="tip"><Ellipse width="80" height="80" name="e"/><Fill blendModeValue="12" name="f"><RadialGradient startX="0" startY="0" endX="40" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
                 % (Q, stops_xml([('FF' + HOT, 0), ('CC' + CORE, 0.25), ('55' + GOLD, 0.6), ('00' + GOLD, 1)])))
        L.append('%s  </Node>' % Q)
        L.append('%s</Node>' % Q)
    # the column of light, in three parts so nothing bright sits behind the text: a lower segment that grows up from
    # the bottom edge to the text's lower edge, an upper segment that grows from the text's upper edge to the top, and
    # a dim violet haze the full height. `column` carries the shared opacity and width. No feathers: soft parts are
    # gradients that fade out on their own (see soft_oval).
    node_open(d, L, Q, 'column', 0, 0, opacity=0)
    C = Q + '  '
    for k, y, stops in (('colHi', -SEG_GAP, [('00' + CORE, 0), ('EE' + CORE, 0.25), ('99' + CORE, 0.62), ('00' + CORE, 1)]),
                        ('colLo', H / 2, [('00' + CORE, 0), ('EE' + CORE, 0.34), ('88' + CORE, 0.75), ('00' + CORE, 1)])):
        node_open(d, L, C, k, 0, y, sy=0)
        D = C + '  '
        L.append('%s<Shape name="core">' % D); poly_path(L, D + '  ', cw_rect(-1.5, -SEG, 1.5, 0))
        L.append('%s  <Fill name="f"><LinearGradient startX="0" startY="0" endX="0" endY="%s" name="g">%s</LinearGradient></Fill>' % (D, fmt(-SEG), stops_xml(stops)))
        L.append('%s</Shape>' % D)
        soft_oval(L, D, 'beam', 0, -SEG / 2, 26, SEG - 8, [('77' + GOLD, 0), ('55' + GOLD, 0.45), ('00' + GOLD, 1)])
        L.append('%s</Node>' % C)
    node_open(d, L, C, 'colHaze', 0, H / 2, sy=0)
    soft_oval(L, C + '  ', 'haze', 0, -H / 2, 76, H - 40, [('38' + VIOLET, 0), ('28' + VIOLET, 0.55), ('00' + VIOLET, 1)])
    L.append('%s</Node>' % C)
    L.append('%s</Node>' % Q)
    # the soft wash behind everything (gold heart, violet edge)
    node_open(d, L, Q, 'wash', 0, 0, opacity=0, sx=0.7, sy=0.7)
    L.append('%s  <Shape name="disc"><Ellipse width="380" height="380" name="e"/><Fill blendModeValue="12" name="f"><RadialGradient startX="0" startY="0" endX="190" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (Q, stops_xml([('40' + GOLD, 0), ('2A' + GOLD, 0.3), ('22' + VIOLET, 0.6), ('00' + VIOLET, 1)])))
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)
    if backdrop:                              # preview copies only: an opaque ground, so a capture's alpha can be recovered
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W // 2, H // 2, W, H))
        fill(L, P + '  ', backdrop); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- animations
    LY = 'Level'
    hidden = [('column', 'opacity', 0), ('column', 'scaleX', 1), ('colLo', 'scaleY', 0), ('colHi', 'scaleY', 0), ('colHaze', 'scaleY', 0), ('headLo', 'opacity', 0), ('headHi', 'opacity', 0),
              ('wash', 'opacity', 0), ('wash', 'scaleX', 0.7), ('wash', 'scaleY', 0.7), ('rays', 'opacity', 0), ('rays', 'rotation', 0),
              ('ring', 'opacity', 0), ('ring', 'scaleX', 1.14), ('ring', 'scaleY', 1.14), ('ring', 'rotation', 0)] + \
             [(k, 'opacity', 0) for k in ('shock', 'ring2', 'ring3')] + \
             [('chev%d' % j, 'opacity', 0) for j in range(MAX_CHEV)] + [('spark%d' % i, 'opacity', 0) for i in range(MAX_SPARKS)]
    idle = Anim(d, 'idle', 1, LY)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)

    for tier, t in TIER.items():
        a = Anim(d, 'level_%d' % tier, t['dur'], LY)
        end = t['dur']
        # the column: rises from the bottom edge, its tip reaching the centre on the impact and leaving by the top,
        # flares at the impact, then narrows and fades
        ce = I + t['col']
        a.k('column', 'opacity', [(0, 0, 'hold'), (1, 0, 'out'), (4, 1, 'hold'), (I + 8, 1, 'io'), (ce, 0, 'hold')])
        a.k('colLo', 'scaleY', [(0, 0, 'hold'), (1, 0.25, 'out'), (I - 1, 1, 'hold')])
        a.k('colHi', 'scaleY', [(0, 0, 'hold'), (I, 0, 'out'), (I + 12, 1, 'hold')])
        a.k('colHaze', 'scaleY', [(0, 0, 'hold'), (1, 0.02, 'out'), (I + 12, 1, 'hold')])
        a.k('column', 'scaleX', [(0, 0.6, 'hold'), (I - 2, 0.6, 'out'), (I + 3, 1.6 + 0.2 * tier, 'io'), (I + 16, 1.0, 'in'), (ce, 0.3, 'hold')])
        # (the tips stay inside the artboard: they fade in above the bottom edge and out below the top one)
        a.k('headLo', 'opacity', [(0, 0, 'hold'), (1, 0, 'out'), (5, 1, 'hold'), (I - 5, 1, 'in'), (I, 0, 'hold')])
        a.k('headLo', 'y', [(0, 160, 'hold'), (1, 160, 'out'), (I - 1, 88, 'hold')])
        a.k('headHi', 'opacity', [(0, 0, 'hold'), (I, 0, 'out'), (I + 2, 1, 'hold'), (I + 5, 1, 'in'), (I + 11, 0, 'hold')])
        a.k('headHi', 'y', [(0, -88, 'hold'), (I, -88, 'out'), (I + 11, -158, 'hold')])
        # the soft wash: a breath in, a swell on the impact, then it fades
        g = t['glow']
        a.k('wash', 'opacity', [(0, 0, 'hold'), (2, 0, 'in'), (I, g, 'out'), (I + 10, g * 0.8, 'io'), (end - 6, 0, 'hold')])
        a.k('wash', 'scaleX', [(0, 0.6, 'hold'), (I - 4, 0.75, 'out'), (I + 12, 1.0, 'io'), (end - 6, 1.06, 'hold')])
        a.k('wash', 'scaleY', [(0, 0.6, 'hold'), (I - 4, 0.75, 'out'), (I + 12, 1.0, 'io'), (end - 6, 1.06, 'hold')])
        # the rune ring: stamps in from outside, settles with a small bounce, turns a little and fades as it widens
        hd = t['hold']
        a.k('ring', 'opacity', [(0, 0, 'hold'), (I - 4, 0, 'out'), (I, 1, 'hold'), (I + hd, 1, 'in'), (I + hd + 20, 0, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k('ring', p, [(0, 1.14, 'hold'), (I - 4, 1.14, 'in'), (I, 0.97, 'out'), (I + 6, 1.0, 'io'), (I + hd + 20, 1.1, 'hold')])
        a.k('ring', 'rotation', [(0, -0.12, 'hold'), (I - 4, -0.12, 'out'), (I, 0, 'lin'), (I + hd + 20, 0.22, 'hold')])
        # the shock rings run outward
        for k, spec in (('shock', (0,) + t['shock']), ('ring2', t['ring2']), ('ring3', t['ring3'])):
            if not spec:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            dl, sc, life, pk = spec
            f0 = I + dl
            a.k(k, 'opacity', [(0, 0, 'hold'), (f0, pk, 'lin'), (f0 + life, 0, 'hold')])   # fades as it widens, gone before the artboard's edge
            for p in ('scaleX', 'scaleY'):
                a.k(k, p, [(0, 0.92, 'hold'), (f0, 0.92, 'out'), (f0 + life, sc, 'hold')])
        # the rays (tiers 1 and 2)
        if t['rays']:
            rl = I + t['col'] + 14
            a.k('rays', 'opacity', [(0, 0, 'hold'), (I, 0, 'out'), (I + 8, t['rays'], 'io'), (I + 26, t['rays'] * 0.8, 'io'), (min(rl, end - 4), 0, 'hold')])
            a.k('rays', 'rotation', [(0, 0, 'hold'), (I, 0, 'lin'), (end, 0.35, 'hold')])
        else:
            a.k('rays', 'opacity', [(0, 0, 'hold')])
        # chevrons: one after another, rising above the text
        for j in range(MAX_CHEV):
            k = 'chev%d' % j
            if j >= t['chev']:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            f0 = I + 2 + 7 * j
            life = 30
            a.k(k, 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 5, 1, 'hold'), (f0 + 14, 1, 'in'), (f0 + life, 0, 'hold')])
            a.k(k, 'y', [(0, -104, 'hold'), (f0, -104, 'out'), (f0 + life, -184, 'hold')])
            s = 0.9 + 0.08 * tier
            a.k(k, 'scaleX', [(0, 0.6 * s, 'hold'), (f0, 0.6 * s, 'out'), (f0 + 10, s, 'hold')])
            a.k(k, 'scaleY', [(0, 0.6 * s, 'hold'), (f0, 0.6 * s, 'out'), (f0 + 10, s, 'hold')])
        # sparks: thrown outward from near the centre, drifting up a little, shrinking as they fade
        n = t['sparks']
        for i in range(MAX_SPARKS):
            k = 'spark%d' % i
            if i >= n:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            second = t['wave2'] is not None and i >= n - n // 3
            ang = -90 + 360.0 * i / n + 11 * ((i * 7) % 3 - 1)
            rad = math.radians(ang)
            r0, r1 = t['reach']
            if second:
                r0, r1 = r0 * 0.85, r1 * 0.9
            dist = r0 + (r1 - r0) * ((i * 5) % 7) / 6.0
            dx, dy = math.cos(rad) * dist, math.sin(rad) * dist
            sx0, sy0 = math.cos(rad) * 40, math.sin(rad) * 40
            st = I + (t['wave2'] if second else 0) + (i % 2)
            life = min(end - st - 2, 24 + (i * 4) % 10 + 4 * tier)
            rise = 14 + 8 * ((i * 3) % 3)
            sz = t['spark_size'] * (0.8 + 0.4 * ((i * 11) % 5) / 4.0)
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life // 2, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, sx0, 'hold'), (st, sx0, 'out'), (st + life, dx, 'hold')])
            a.k(k, 'y', [(0, sy0, 'hold'), (st, sy0, 'out'), (st + life, dy, 'hold')])
            a.k(k + 'g', 'y', [(0, 0, 'hold'), (st, 0, 'in'), (st + life, -rise, 'hold')])
            a.k(k + 'r', 'rotation', [(0, rad, 'hold')])
            a.k(k + 'r', 'scaleX', [(0, sz * 1.5, 'hold'), (st, sz * 1.5, 'in'), (st + life, sz * 0.3, 'hold')])
            a.k(k + 'r', 'scaleY', [(0, sz, 'hold'), (st, sz, 'in'), (st + life, sz * 0.4, 'hold')])
        a.callback('ev:impact', I)
        rs = Anim(d, 'rest_%d' % tier, 1, LY)
        for key, prop, v in hidden:
            rs.hold(key, prop, v)

    L.append('<StateMachine name="Level" id="%s">' % sm)
    L.append('  <StateMachineNumber name="tier" value="0" id="%s"/>' % d.id('in:tier'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineLayer name="Level" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def go(indent):
        # tier >= 2 mastered, 1 <= tier < 2 milestone, anything below a normal level
        for tier, conds in ((2, (('greaterThanOrEqual', 2),)), (1, (('greaterThanOrEqual', 1), ('lessThan', 2))), (0, (('lessThan', 1),))):
            c = ''.join('<TransitionNumberCondition inputId="%s" opValue="%s" value="%d"/>' % (d.id('in:tier'), op, v) for op, v in conds)
            L.append('%s<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/>%s</StateTransition>'
                     % (indent, d.id('st:level_%d' % tier), d.id('in:play'), c))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        go('      ')
    L.append('    </AnimationState>')
    for tier in TIER:
        y = -120 + 120 * tier
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:level_%d' % tier), d.id('st:level_%d' % tier)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % tier))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:rest_%d' % tier), d.id('st:rest_%d' % tier)))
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
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: levelup\noutput:\n  dir: build\n')
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


def capture(tier, frames, tmp):
    """true-alpha RGBA frames of one tier: a black and a white capture of a preview copy, solved per pixel"""
    import numpy as np
    from PIL import Image
    caps = {}
    for bg, argb_bg in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
        proj = os.path.join(tmp, 't%d%s' % (tier, bg))
        write_project(proj, 'level_%d' % tier, argb_bg)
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
        # over black: a*F; over white: a*F + (1-a)*255  ->  a = 1 - (w - k)/255, F = k / a
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.clip(k / np.maximum(a, 1e-3)[..., None], 0, 255)
        out[fr] = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    return out


def overlay_cell(size, scale, frame_img, fr):
    """one tile: the overlay's ground (#050513 + a violet glow for a violet stat), the rig, then the HTML text stand-in"""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    ys, xs = np.mgrid[0:size, 0:size].astype(np.float32)
    cx = cy = size / 2.0
    dd = np.sqrt(((xs - cx) / (234 * scale)) ** 2 + ((ys - cy) / (354 * scale)) ** 2)
    g = np.clip(1 - dd / 0.7, 0, 1) * 0.27
    base = np.array([5, 5, 19], np.float32) * (1 - g[..., None]) + np.array([0xA7, 0x8B, 0xFA], np.float32) * g[..., None]
    tile = Image.fromarray(base.astype(np.uint8), 'RGB').convert('RGBA')
    tile.alpha_composite(frame_img.resize((size, size), Image.LANCZOS))
    dr = ImageDraw.Draw(tile)
    fonts = 'C:/Windows/Fonts/'
    mono = ImageFont.truetype(fonts + 'consolab.ttf', max(8, int(10 * scale)))
    serif50 = ImageFont.truetype(fonts + 'georgiab.ttf', int(50 * scale))
    serif34 = ImageFont.truetype(fonts + 'georgiab.ttf', int(34 * scale))
    tiny = ImageFont.truetype(fonts + 'consolab.ttf', max(7, int(8.5 * scale)))
    # the card's layout (styles.css .statup-*): kicker 10, +10, stat 50, +16, level row 34, +30, tap hint
    top = cy - 76 * scale
    dr.text((cx, top), 'L E V E L   U P', font=mono, fill=(0xF5, 0xB8, 0x42), anchor='mt')
    dr.text((cx, top + 20 * scale), 'STR', font=serif50, fill=(0xA7, 0x8B, 0xFA), anchor='mt')
    rowy = top + 86 * scale
    dr.text((cx - 22 * scale, rowy), '3', font=serif34, fill=(0x94, 0x92, 0xAC), anchor='rm')
    arrow = ImageFont.truetype(fonts + 'arialbd.ttf', int(24 * scale))
    dr.text((cx, rowy), '\u2192', font=arrow, fill=(0x5F, 0x5D, 0x78), anchor='mm')
    # the new number: statup-pop .6s after .25s (scale .5 -> 1.12 at 60% -> 1, opacity 0 -> 1 at 60%)
    tt = (fr / 60.0 - 0.25) / 0.6
    if tt > 0:
        if tt < 0.6:
            s, op = 0.5 + 0.62 * tt / 0.6, tt / 0.6
        else:
            s, op = 1.12 - 0.12 * min(1, (tt - 0.6) / 0.4), 1.0
        f4 = ImageFont.truetype(fonts + 'georgiab.ttf', max(4, int(34 * scale * s)))
        layer = Image.new('RGBA', tile.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).text((cx + 22 * scale, rowy), '4', font=f4, fill=(0xF5, 0xB8, 0x42, int(255 * op)), anchor='lm')
        tile.alpha_composite(layer)
    dr.text((cx, rowy + 44 * scale), 'TAP TO CONTINUE', font=tiny, fill=(0x5F, 0x5D, 0x78), anchor='mt')
    return tile.convert('RGB')


def pick_frames(dur):
    fs = sorted(set([0, 6, 12, I, I + 5, I + 12, I + 22] + [int(I + 22 + (dur - I - 22) * k / 3.0) for k in (1, 2)] + [dur]))
    return fs


def sheet(path, frames_dir=None, cell=300):
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    tmp = tempfile.mkdtemp(prefix='levelup_prev_')
    scale = cell / float(W)
    rows = []
    for tier, t in TIER.items():
        frames = pick_frames(t['dur'])
        imgs = capture(tier, frames, tmp)
        last = np.asarray(imgs[frames[-1]])[..., 3].max()
        peak = max(int(np.asarray(imgs[f])[..., 3].max()) for f in frames)
        print('tier %d: %d frames, last frame (f%d) max alpha %d, peak alpha %d' % (tier, len(frames), frames[-1], last, peak))
        if frames_dir:
            os.makedirs(frames_dir, exist_ok=True)
            for f, im in imgs.items():
                im.save(os.path.join(frames_dir, 't%d_f%03d.png' % (tier, f)))
        rows.append((tier, frames, imgs))
    cols = max(len(f) for _, f, _ in rows)
    lab = 18
    im = Image.new('RGB', (cols * cell, len(rows) * (cell + lab)), (0x13, 0x13, 0x2a))
    dr = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=13)
    for ri, (tier, frames, imgs) in enumerate(rows):
        y = ri * (cell + lab)
        for ci, fr in enumerate(frames):
            x = ci * cell
            im.paste(overlay_cell(cell, scale, imgs[fr], fr), (x, y + lab))
            tag = ' IMPACT' if fr == I else (' SETTLED' if fr == TIER[tier]['dur'] else '')
            dr.text((x + 4, y + 2), 'tier %d  f%d (%.2fs)%s' % (tier, fr, fr / 60.0, tag), fill=(200, 200, 220), font=font)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures): level_0, level_1 or level_2')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/levelup/rig)')
    ap.add_argument('--sheet', help='write a contact sheet of every tier to this png')
    ap.add_argument('--frames', help='with --sheet: also keep the true-alpha frames in this folder')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet, frames_dir=a.frames); return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'levelup', 'rig')
    print('wrote', write_project(out, a.preview))


if __name__ == '__main__':
    main()
