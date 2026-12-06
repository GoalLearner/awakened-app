"""Writes the `payout` rig (the hunt win screen's reward cells, "XP +30" / "Souls +200") as an RML project for the Rive
CLI, the same scripted route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every
timing, colour and size is a number in the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_payout.py                          -> assets/rive-src/payout/rig/
    py -3.12 tools/rive/build_payout.py --preview play_1 --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_payout.py --sheet <png>
        builds both preview copies in a temp folder, captures them headless (black and white grounds, for true alpha)
        and writes a contact sheet over a stand-in of the reward cell

Then, in the rig folder:  rive . --verify   (publishing is the lead's step)

payout  (artboard 400 x 240, transparent, 60 fps; one instance per reward cell)
  The cell is the centre 200 x 90 box (100..300 x 75..165); the 200-unit box = the cell's width on screen. The number
  the cell counts up sits at the artboard's centre (200, 120): anchor the artboard's centre on the number.
  state machine "Payout"
  trigger  play      plays once (from the entry, from rest, or again after a rest)
  number   kind      0 = XP (cool white / pale violet light), 1 = souls (gold flame-like motes, a few more of them)
  events   arrive    frame 33 (0.55 s): the last mote lands on the number and the flare goes off (the count's end)
           settled   the end (frame 60 = 1.0 s): everything is at alpha 0
  The entry and rest states draw nothing. Motes fly in from outside the cell along curving paths (slow at first, fast
  at the end, so they spend their time outside the number), each one lands with a small pop between frames 16 and 33,
  the last one sets off a glint, a soft bloom and a ring that opens to the cell's edge, then a few sparkles drift up
  and fade.
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, EASE, write_anims, tint_keys, solid, node_open, poly_path, fmt, ROOT   # noqa: E402

NAME = 'payout'
W, H = 400, 240
CX, CY = W / 2, H / 2
CELL = (100, 75, 300, 165)                     # the reward cell's box in artboard units
DUR = 60                                       # frames at 60 fps (1.0 s)
ARRIVE = 33                                    # the last mote lands, the flare: the `arrive` event (0.55 s)
FIRST_LAND = 16                                # the first mote lands
MAX_MOTES, MAX_SPARKS = 12, 6

COLOUR = {0: ('C4B5FD', 'FFFFFF'),             # XP: pale violet light, white
          1: ('F5B842', 'FFF4D6')}             # souls: gold, warm white
# per kind: motes = how many; size = head size; tail = tail length factor at speed; glow = glow disc diameter and its
# centre alpha (hex); flicker = how hard a mote's flame wavers (0 = a steady light); wobble = side-to-side drift on the
# way in; bloom = the arrival bloom's peak alpha; glint = the glint's width (scaleX of a 56-unit star); ring = its
# end scale and stroke; sparks = how many rise after.
KIND = {
    0: dict(motes=9,  size=1.0,  tail=1.25, glow=(22, '8C'), flicker=0.0,  wobble=0.0, bloom=0.42, glint=2.0, ring=(1.75, 1.6), sparks=4),
    1: dict(motes=12, size=1.12, tail=1.6,  glow=(26, 'B4'), flicker=0.22, wobble=5.0, bloom=0.52, glint=2.3, ring=(1.85, 2.0), sparks=6),
}
START_RX, START_RY = 168, 96                   # the motes start on this ellipse round the number (outside the cell)


def palette(kind):
    m, a = COLOUR[kind]
    g = KIND[kind]['glow'][1]
    return lambda role: {'main': 'FF' + m, 'alt': 'FF' + a, 'mainCC': 'CC' + m, 'main00': '00' + m, 'glowIn': g + m,
                         'bloomIn': 'FF' + m, 'alt00': '00' + a}[role]


def stops(d, L, pad, key, items):
    """gradient stops: [(position, role)], each tinted by the palette"""
    for i, (pos, role) in enumerate(items):
        k = key + ':s%d' % i
        L.append('%s<GradientStop colorValue="FFFFFFFF" position="%s" name="s%d" id="%s"/>' % (pad, fmt(pos), i, d.id(k)))
        d.tints.append((k, role)); d.rest(k, 'colorValue', 'FFFFFFFF', 'color')


def teardrop(r=3.2, tail=16.0, n=9):
    """a mote: a round head at the origin facing +x, its tail tapering to a point behind it (clockwise, y down)"""
    pts = [(r * math.cos(math.radians(-90 + 180.0 * i / (n - 1))), r * math.sin(math.radians(-90 + 180.0 * i / (n - 1)))) for i in range(n)]
    pts += [(-tail * 0.45, r * 0.55), (-tail, 0), (-tail * 0.45, -r * 0.55)]
    return pts


# ---------------------------------------------------------------------------------------------------- the flight plans
# A mote is an arm on a pivot at its landing point: the pivot turns (the swirl) while the arm shortens (the pull), each
# one eased track with two keys, so a path is a true curve with no sampled keys. The pull is slow at first and fast at
# the end, so a mote spends most of its flight outside the cell and dives onto the number.
EASE['pull'] = (0.5, 0.0, 0.88, 0.42)          # the arm: slow, then fast
EASE['swirl'] = (0.25, 0.35, 0.55, 1.0)        # the pivot: turns early, settles as the arm dives
BOUND_X, BOUND_Y = 184, 106                     # keep heads and glows inside the artboard


def cubic(ease, u):
    """the value share Rive's cubic ease gives at time share u"""
    x1, y1, x2, y2 = EASE[ease]
    def bz(t, a, b): return 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if bz(mid, x1, x2) < u: lo = mid
        else: hi = mid
    return bz((lo + hi) / 2, y1, y2)


def mote_plan(i, n):
    """start frame, landing frame, landing point, start angle, start radius, sweep (radians) for mote i of n"""
    order = (i * 5) % n                                   # landing order: a permutation of 0..n-1
    land = FIRST_LAND + int(round((ARRIVE - FIRST_LAND) * order / float(n - 1)))
    flight = 19 + (i * 7) % 6
    start = max(0, land - flight)
    end = (-18 + 36 * ((i * 7) % n) / float(n - 1), -4 + 8 * ((i * 3) % 4) / 3.0)
    th0 = math.radians(-150 + 360.0 * i / n + 9 * ((i * 3) % 4 - 1.5))
    sweep = math.radians(58 + 14 * ((i * 5) % 3))       # clockwise on screen (y down): every path turns the same way
    r0 = 1.0 / math.hypot(math.cos(th0) / START_RX, math.sin(th0) / START_RY)
    r0 *= 0.94 + 0.06 * ((i * 7) % 3)
    while True:                                          # shorten the arm until the whole path stays in the artboard
        ok = True
        for k in range(41):
            u = k / 40.0
            r = r0 * (1 - cubic('pull', u)); th = th0 + sweep * cubic('swirl', u)
            if abs(end[0] + r * math.cos(th)) > BOUND_X or abs(end[1] + r * math.sin(th)) > BOUND_Y:
                ok = False; break
        if ok: break
        r0 *= 0.96
    return start, land, end, th0, r0, sweep


def headings(r0, sweep, fracs):
    """the mote's heading in its arm's frame (the arm points +x) at each time share: its velocity is (r', r * th')"""
    out = []
    for u in fracs:
        u0, u1 = max(0.0, u - 0.01), min(1.0, u + 0.01)
        dr = r0 * (cubic('pull', u0) - cubic('pull', u1))
        r = r0 * (1 - cubic('pull', u))
        dth = sweep * (cubic('swirl', u1) - cubic('swirl', u0))
        out.append(math.atan2(r * dth, dr))
    return out


# ---------------------------------------------------------------------------------------------------- the file
def build(preview=None, backdrop=None, scale=1):
    """scale: preview copies only, the whole artboard drawn bigger so a capture has more pixels"""
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">' % (sm, d.id('abstyle'), W * scale, H * scale, NAME, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="arrive" id="%s"/>' % d.id('ev:arrive'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', CX * scale, CY * scale, sx=scale, sy=scale)
    Q = P + '  '
    # draw order: the first declared paints on top
    # the motes: a tinted teardrop (head light, tail fading out) over a soft disc
    for i in range(MAX_MOTES):
        k = 'mote%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)               # the pivot, at the landing point: turns
        R = Q + '  '
        node_open(d, L, R, k + 'a', 0, 0)                    # the arm: its x is the distance from the landing point
        S = R + '  '
        node_open(d, L, S, k + 'r', 0, 0)                    # heading, the stretch with speed, the fade on landing
        node_open(d, L, S + '  ', k + 'f', 0, 0)             # the flame's waver (souls)
        F = S + '    '
        tail = 16.0
        L.append('%s<Shape name="flame">' % F); poly_path(L, F + '  ', teardrop(3.2, tail))
        L.append('%s  <Fill name="f"><LinearGradient startX="%s" startY="0" endX="3.2" endY="0" name="g">' % (F, fmt(-tail)))
        stops(d, L, F + '    ', k + 'G', [(0, 'main00'), (0.5, 'mainCC'), (0.78, 'alt'), (1, 'alt')])
        L.append('%s  </LinearGradient></Fill>' % F)
        L.append('%s</Shape>' % F)
        L.append('%s</Node>' % (S + '  '))
        L.append('%s</Node>' % S)
        node_open(d, L, S, k + 'g', 0, 0, opacity=0.75)
        L.append('%s  <Shape name="glow"><Ellipse width="40" height="40" name="e"/><Fill name="f">' % S)
        L.append('%s    <RadialGradient startX="0" startY="0" endX="20" endY="0" name="g">' % S)
        stops(d, L, S + '      ', k + 'GG', [(0, 'glowIn'), (1, 'main00')])
        L.append('%s    </RadialGradient></Fill></Shape>' % S)
        L.append('%s</Node>' % S)
        L.append('%s</Node>' % R)
        L.append('%s</Node>' % Q)
    # sparkles that rise after the landing
    for j in range(MAX_SPARKS):
        k = 'spk%d' % j
        node_open(d, L, Q, k, 0, 0, opacity=0)
        L.append('%s  <Shape name="s"><Star width="12" height="12" points="4" innerRadius="0.26" name="p"/><Fill name="f">' % Q)
        solid(d, L, Q + '    ', k + 'C', 'FFFFFFFF', 'alt' if j % 2 == 0 else 'main')
        L.append('%s  </Fill></Shape>' % Q)
        L.append('%s</Node>' % Q)
    # the glint: a four-point star stretched wide across the number
    node_open(d, L, Q, 'glint', 0, 0, opacity=0, sx=0.4, sy=0.4)
    L.append('%s  <Shape name="star"><Star width="56" height="56" points="4" innerRadius="0.09" name="p"/><Fill name="f">' % Q)
    solid(d, L, Q + '    ', 'glintC', 'FFFFFFFF', 'alt'); L.append('%s  </Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the ring that opens to the cell's edge (constant stroke as it grows)
    node_open(d, L, Q, 'ring', 0, 0, opacity=0, sx=0.75, sy=0.75)
    L.append('%s  <Shape name="r"><Ellipse width="100" height="46" name="e"/><Stroke thickness="2" transformAffectsStroke="false" name="s" id="%s">' % (Q, d.id('ringStroke')))
    solid(d, L, Q + '    ', 'ringC', 'FFFFFFFF', 'main'); L.append('%s  </Stroke></Shape>' % Q)
    d.rest('ringStroke', 'thickness', 2.0)
    L.append('%s</Node>' % Q)
    # the bloom: a soft round glow, stretched to the number's shape
    node_open(d, L, Q, 'bloom', 0, 0, opacity=0, sx=1.8, sy=0.85)
    L.append('%s  <Shape name="b"><Ellipse width="76" height="76" name="e"/><Fill name="f">' % Q)
    L.append('%s    <RadialGradient startX="0" startY="0" endX="38" endY="0" name="g">' % Q)
    stops(d, L, Q + '      ', 'bloomG', [(0, 'bloomIn'), (0.45, 'mainCC'), (1, 'main00')])
    L.append('%s    </RadialGradient></Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)   # stage
    if backdrop:                # preview copies only: an opaque ground, so a capture's alpha can be recovered
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W * scale // 2, H * scale // 2, W * scale, H * scale))
        L.append('%s  <Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>' % (P, backdrop))

    # ---------------------------------------------------------------- animations
    LY = 'Payout'
    blank = ['mote%d' % i for i in range(MAX_MOTES)] + ['spk%d' % j for j in range(MAX_SPARKS)] + ['glint', 'ring', 'bloom']
    idle = Anim(d, 'idle', 1, LY)
    for key in blank:
        idle.hold(key, 'opacity', 0)
    tint_keys(d, idle, palette(0))

    for kind, K in KIND.items():
        a = Anim(d, 'play_%d' % kind, DUR, LY)
        tint_keys(d, a, palette(kind))
        A = ARRIVE
        n = K['motes']
        for i in range(MAX_MOTES):
            k = 'mote%d' % i
            if i >= n:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            s, land, end, th0, r0, sweep = mote_plan(i, n)
            F = land - s
            # the flight: the pivot turns while the arm pulls in
            a.k(k, 'x', [(0, end[0], 'hold')]); a.k(k, 'y', [(0, end[1], 'hold')])
            a.k(k, 'rotation', [(0, th0, 'hold'), (s, th0, 'swirl'), (land, th0 + sweep, 'hold')])
            a.k(k, 'opacity', [(0, 0, 'hold'), (s, 0, 'lin'), (s + 5, 1, 'hold'), (land + 7, 0, 'hold')])
            a.k(k + 'a', 'x', [(0, r0, 'hold'), (s, r0, 'pull'), (land, 0, 'hold')])
            if K['wobble']:                                  # a wisp drifts side to side, steadier as it nears the number
                wk, fr, sign = [(0, 0, 'hold'), (s, 0, 'io')], s + 4, 1 if i % 2 else -1
                while fr <= land - 6:
                    wk.append((fr, sign * K['wobble'] * (1 - (fr - s) / float(F)), 'io')); sign = -sign; fr += 4
                wk.append((land - 2, 0, 'hold'))
                a.k(k + 'a', 'y', wk)
            else:
                a.k(k + 'a', 'y', [(0, 0, 'hold')])
            # the head faces where it is going: round the swirl at first, straight in at the end
            fs = [s, s + int(round(F * 0.5)), s + int(round(F * 0.8)), land]
            hd = headings(r0, sweep, [(f - s) / float(F) for f in fs])
            a.k(k + 'r', 'rotation', [(0, hd[0], 'hold')] + [(f, h, 'lin') for f, h in zip(fs, hd)])
            sz = K['size'] * (0.9 + 0.2 * ((i * 7) % 3) / 2.0)
            # the head grows in, the tail stretches as it speeds up, then it shrinks into the number
            a.k(k + 'r', 'scaleX', [(0, 0.4 * sz, 'hold'), (s, 0.4 * sz, 'out'), (s + 6, 0.85 * sz, 'in'), (land - 3, K['tail'] * sz, 'in'), (land, 0.25 * sz, 'hold')])
            a.k(k + 'r', 'scaleY', [(0, 0.4 * sz, 'hold'), (s, 0.4 * sz, 'out'), (s + 6, sz, 'in'), (land - 3, 0.8 * sz, 'in'), (land, 0.25 * sz, 'hold')])
            a.k(k + 'r', 'opacity', [(0, 1, 'hold'), (land - 1, 1, 'lin'), (land + 1, 0, 'hold')])
            if K['flicker']:                                 # a flame wavers: taller and thinner, then shorter and wider
                fl = K['flicker']
                fx, fy, fr, sign = [(0, 1, 'hold')], [(0, 1, 'hold')], s + 3, 1 if i % 2 else -1
                while fr <= land - 4:
                    fx.append((fr, 1 + sign * fl, 'io')); fy.append((fr, 1 - sign * fl * 0.6, 'io')); sign = -sign; fr += 3
                fx.append((land - 1, 1, 'hold')); fy.append((land - 1, 1, 'hold'))
                a.k(k + 'f', 'scaleX', fx); a.k(k + 'f', 'scaleY', fy)
            else:
                a.k(k + 'f', 'scaleX', [(0, 1, 'hold')]); a.k(k + 'f', 'scaleY', [(0, 1, 'hold')])
            # the glow rides along at a steady size and pops as the mote lands on the number
            gs = K['glow'][0] / 40.0 * sz
            a.k(k + 'g', 'opacity', [(0, 0.75, 'hold'), (land - 1, 0.75, 'out'), (land + 1, 1, 'out'), (land + 7, 0, 'hold')])
            a.k(k + 'g', 'scaleX', [(0, gs, 'hold'), (land - 1, gs, 'out'), (land + 6, gs * 1.9, 'hold')])
            a.k(k + 'g', 'scaleY', [(0, gs, 'hold'), (land - 1, gs, 'out'), (land + 6, gs * 1.9, 'hold')])
        # the flare: a glint across the number, a soft bloom under it and a ring that opens to the cell's edge
        gw = K['glint']
        a.k('glint', 'opacity', [(0, 0, 'hold'), (A - 1, 0, 'out'), (A + 1, 1, 'hold'), (A + 3, 1, 'in'), (A + 11, 0, 'hold')])
        a.k('glint', 'scaleX', [(0, 0.4, 'hold'), (A - 1, 0.4, 'out'), (A + 4, gw, 'io'), (A + 11, gw * 0.6, 'hold')])
        a.k('glint', 'scaleY', [(0, 0.3, 'hold'), (A - 1, 0.3, 'out'), (A + 4, 0.42, 'io'), (A + 11, 0.2, 'hold')])
        a.k('bloom', 'opacity', [(0, 0, 'hold'), (A - 2, 0, 'out'), (A + 2, K['bloom'], 'io'), (A + 16, 0, 'hold')])
        a.k('bloom', 'scaleX', [(0, 1.2, 'hold'), (A - 2, 1.2, 'out'), (A + 16, 2.1, 'hold')])
        a.k('bloom', 'scaleY', [(0, 0.6, 'hold'), (A - 2, 0.6, 'out'), (A + 16, 0.95, 'hold')])
        re, rt = K['ring']
        a.k('ring', 'opacity', [(0, 0, 'hold'), (A, 0.85, 'out'), (A + 18, 0, 'hold')])
        a.k('ring', 'scaleX', [(0, 0.9, 'hold'), (A, 0.9, 'out'), (A + 18, re, 'hold')])
        a.k('ring', 'scaleY', [(0, 0.9, 'hold'), (A, 0.9, 'out'), (A + 18, re, 'hold')])
        a.k('ringStroke', 'thickness', [(0, rt, 'hold')])
        # sparkles rise off the number, twinkle and fade
        ns = K['sparks']
        for j in range(MAX_SPARKS):
            k = 'spk%d' % j
            if j >= ns:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            x0 = -44 + 88 * ((j * 5) % ns) / float(max(1, ns - 1))
            y0 = -6 + 6 * (j % 2)
            st = A + 1 + (j * 4) % 7
            life = min(DUR - 2 - st, 17 + (j * 5) % 6)
            rise = 34 + 16 * ((j * 7) % 3) / 2.0
            drift = (7 if j % 2 else -7) * (0.6 + 0.4 * ((j * 3) % 2))
            tw = 0.55
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 0, 'out'), (st + 3, 1, 'lin'), (st + life * 0.45, tw, 'lin'),
                               (st + life * 0.6, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, x0, 'hold'), (st, x0, 'out'), (st + life, x0 + drift, 'hold')])
            a.k(k, 'y', [(0, y0, 'hold'), (st, y0, 'out'), (st + life, y0 - rise, 'hold')])
            sc = 1.0 + 0.35 * ((j * 5) % 3) / 2.0
            a.k(k, 'scaleX', [(0, sc, 'hold'), (st, sc, 'in'), (st + life, sc * 0.4, 'hold')])
            a.k(k, 'scaleY', [(0, sc, 'hold'), (st, sc, 'in'), (st + life, sc * 0.4, 'hold')])
            a.k(k, 'rotation', [(0, 0, 'hold'), (st, 0, 'lin'), (st + life, 0.35 if j % 2 else -0.35, 'hold')])
        a.callback('ev:arrive', A)
        rs = Anim(d, 'rest_%d' % kind, 1, LY)
        tint_keys(d, rs, palette(kind))
        for key in blank:
            rs.hold(key, 'opacity', 0)

    L.append('<StateMachine name="Payout" id="%s">' % sm)
    L.append('  <StateMachineNumber name="kind" value="0" id="%s"/>' % d.id('in:kind'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineLayer name="Payout" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def go(indent):
        if preview:
            return
        # kind >= 1 plays the souls version, anything below plays the XP one
        for kind, op in ((1, 'greaterThanOrEqual'), (0, 'lessThan')):
            L.append('%s<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/><TransitionNumberCondition inputId="%s" opValue="%s" value="1"/></StateTransition>'
                     % (indent, d.id('st:play_%d' % kind), d.id('in:play'), d.id('in:kind'), op))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    go('      ')
    L.append('    </AnimationState>')
    for kind in KIND:
        y = -80 + 160 * kind
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:play_%d' % kind), d.id('st:play_%d' % kind)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % kind))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:rest_%d' % kind), d.id('st:rest_%d' % kind)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        go('      ')                # a rested rig plays again
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(out, preview=None, backdrop=None, scale=1):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(preview, backdrop, scale))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % NAME)
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


# ---------------------------------------------------------------------------------------------------- the contact sheet
SHEET_FRAMES = [3, 8, 13, 18, 23, 28, 33, 36, 41, 48, 60]
SCALE = 2                                       # captures at 2x the artboard
BG = (0x0A, 0x0A, 0x18)                         # the win screen's ground (--hr-bg)


def capture(tmp, kind, frames):
    """RGBA frames (true alpha from a black and a white capture) of play_<kind>: {frame: image}"""
    import numpy as np
    from PIL import Image
    caps = {}
    for bg, argb in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
        proj = os.path.join(tmp, 'k%d%s' % (kind, bg))
        write_project(proj, 'play_%d' % kind, argb, SCALE)
        cmds, prev = ['viewport %dx%d' % (W * SCALE, H * SCALE)], 0
        for f in frames:
            if f > prev: cmds.append('advance %d' % (f - prev))
            cmds.append('screenshot f%03d.png' % f); prev = f
        cmds.append('quit')
        open(os.path.join(proj, 'cmds.txt'), 'w', newline='\n').write('\n'.join(cmds) + '\n')
        r = subprocess.run([rive_exe(), '.', '--commands=cmds.txt'], cwd=proj, capture_output=True, text=True, timeout=300)
        if r.returncode or any(l.startswith('err') for l in r.stdout.splitlines()):
            print(r.stdout[-2000:], r.stderr[-2000:]); raise SystemExit('capture failed')
        caps[bg] = proj
    out = {}
    for f in frames:
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % f)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % f)).convert('RGB'), dtype=np.float32)
        # over black: a*F; over white: a*F + (1-a)*255  ->  a = 1 - (w - k)/255, F = k / a
        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.where(a[..., None] > 1e-3, k / np.maximum(a[..., None], 1e-3), 0)
        out[f] = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), 'RGBA')
    return out


def cell_standin(kind, frame, s):
    """the reward cell as the win screen draws it, in a W x H tile at scale s: card, label, the counting number"""
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    tile = Image.new('RGBA', (W * s, H * s), BG + (255,))
    x0, y0, x1, y1 = [v * s for v in CELL]
    rad = 16 * 200 / 170.0 * s
    dr = ImageDraw.Draw(tile)
    border = (245, 184, 66, 77) if kind else (255, 255, 255, 18)
    card = Image.new('RGBA', tile.size, (0, 0, 0, 0))
    ImageDraw.Draw(card).rounded_rectangle((x0, y0, x1, y1), rad, fill=(0x13, 0x13, 0x2A, 255), outline=border, width=max(1, s))
    tile.alpha_composite(card)
    fonts = os.path.join(os.environ.get('WINDIR', r'C:\Windows'), 'Fonts')
    try:
        big = ImageFont.truetype(os.path.join(fonts, 'georgiab.ttf'), int(30 * 200 / 170.0 * s))
        lab = ImageFont.truetype(os.path.join(fonts, 'consolab.ttf'), int(8.5 * 200 / 170.0 * s))
    except OSError:
        big = lab = ImageFont.load_default()
    to = 200 if kind else 30
    k = min(1.0, frame / 36.0)                  # the app counts over 600 ms, ease-out cubic
    txt = '+%d' % round(to * (1 - (1 - k) ** 3))
    ink = (245, 184, 66, 255) if kind else (244, 244, 251, 255)
    cx, cy = CX * s, CY * s
    if kind:                                    # the souls number's soft gold glow
        gl = Image.new('RGBA', tile.size, (0, 0, 0, 0))
        ImageDraw.Draw(gl).text((cx, cy), txt, font=big, fill=(245, 184, 66, 110), anchor='mm')
        tile.alpha_composite(gl.filter(ImageFilter.GaussianBlur(9 * s)))
    dr = ImageDraw.Draw(tile)
    dr.text((cx, cy), txt, font=big, fill=ink, anchor='mm')
    dr.text((cx, cy - 26 * s), ' '.join('SOULS' if kind else 'XP'), font=lab, fill=(149, 150, 178, 255), anchor='mm')
    return tile


def sheet(path, frames_dir=None):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    tmp = tempfile.mkdtemp(prefix='payout_prev_')
    per = 4
    tw, th = W * SCALE // 2, H * SCALE // 2 + 18
    rows = []
    for kind in KIND:
        shots = capture(tmp, kind, SHEET_FRAMES)
        last = np.asarray(shots[SHEET_FRAMES[-1]])[..., 3].max()
        print('kind %d: frame %d max alpha %d' % (kind, SHEET_FRAMES[-1], last))
        rows.append((kind, shots))
        if frames_dir:
            os.makedirs(frames_dir, exist_ok=True)
            for f, im in shots.items():
                im.save(os.path.join(frames_dir, 'k%d_f%03d.png' % (kind, f)))
    nrow = sum((len(SHEET_FRAMES) + per - 1) // per for _ in rows)
    im = Image.new('RGB', (per * tw, nrow * th), (0x05, 0x05, 0x0E))
    dr = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=13)
    y = 0
    for kind, shots in rows:
        for c0 in range(0, len(SHEET_FRAMES), per):
            for ci, f in enumerate(SHEET_FRAMES[c0:c0 + per]):
                tile = cell_standin(kind, f, SCALE)
                tile.alpha_composite(shots[f])
                im.paste(tile.convert('RGB').resize((tw, th - 18), Image.LANCZOS), (ci * tw, y + 18))
                tag = ' ARRIVE' if f == ARRIVE else (' END' if f == DUR else '')
                dr.text((ci * tw + 4, y + 2), '%s f%d (%.2f s)%s' % ('souls' if kind else 'XP', f, f / 60.0, tag), fill=(200, 200, 220), font=font)
            y += th
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures): play_0 or play_1')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/payout/rig)')
    ap.add_argument('--sheet', help='write a contact sheet of both kinds to this png')
    ap.add_argument('--frames', help='with --sheet: also keep the matted frames in this folder')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet, frames_dir=a.frames); return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', NAME, 'rig')
    print('wrote', write_project(out, a.preview))


if __name__ == '__main__':
    main()
