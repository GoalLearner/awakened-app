"""Writes the Wardrobe's look-change showcase rig as an RML project for the Rive CLI (the same scripted route as
build_reward_rigs.py, whose Doc / Anim / shape helpers it reuses). Every timing, colour and size is a number in the
tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_showcase.py                          -> assets/rive-src/showcase/rig/
    py -3.12 tools/rive/build_showcase.py --preview play_1 --out <dir>
        a copy whose state machine enters one state on load (the CLI can capture that; it cannot fire triggers)

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png --advance=20

showcase  (artboard 400 x 400, centred on the Wardrobe medallion `.wx-med`)
  In artboard units the medallion box is 232 (centred): its thin outer ring has diameter 204 (the gems sit on it at
  N / E / S / W), the gold frame 156, the portrait inside it about 146. Nothing but the light sweep (alpha under 0.35,
  crossing once) is drawn inside the 140-diameter circle at the centre.
  state machine  Show
  trigger  play     plays once (from the start, from rest, or again after a rest)
  number   tier     0 violet (#8b5cf6 / #c4b5fd), 1 gold (#F5B842 / #FFF4D6: two shock rings, more motes)
  event    settled  fired at the end (1.2 s, both tiers); by then everything has faded to alpha 0
  Entry draws nothing; the rest state draws nothing.
  No Feather anywhere (the web runtime ignores it and draws the shape hard): the ring's glow is nested additive strokes
  sharing the trims, the light sweep is a radial gradient that fades to clear by itself.
"""
import argparse, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, tint_keys, solid, node_open, fmt   # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W = H = 400
C = 200                           # the medallion's centre
RING_D, FRAME_D, CLEAR_D = 204, 156, 140
RING_R = RING_D / 2.0
MOTES = 14                        # mote shapes in the file; each tier uses the first n
GEMS = (('n', -90), ('e', 0), ('s', 90), ('w', 180))   # degrees, screen space (y down)

COLOUR = {0: ('8B5CF6', 'C4B5FD'),   # violet: main, light
          1: ('F5B842', 'FFF4D6')}   # gold

# frames at 60 fps (72 = 1.2 s).  trace = the ring's draw-on (from, to), clockwise from N; traceGone = the traced ring
# has faded out; flare = how big the gem flares get; shocks = frames the shock rings leave the frame; motes = how many,
# first start, stagger, life; spin = how far a mote turns (degrees) while it spirals out; out = how far out it goes
# (radius); lift = how far it rises; sweep = the light sweep (from, to) and its peak alpha.
TIER = {
    0: dict(dur=72, trace=(2, 23), traceGone=58, flare=1.0, shocks=(23,),    motes=(10, 6, 3, 34), spin=55, out=(150, 178), lift=(18, 40),
            sweep=(26, 52, 0.28)),
    1: dict(dur=72, trace=(2, 23), traceGone=62, flare=1.25, shocks=(23, 31), motes=(14, 5, 2, 38), spin=70, out=(156, 184), lift=(22, 48),
            sweep=(24, 50, 0.32)),
}


# soft edges without Feather. (A Feather of strength s blurs like a gaussian of sigma s / 2 in the CLI; the web runtime
# ignores it.) The ring's glow was a 7-wide stroke with Feather 7: here six nested additive strokes, narrow and dense
# inside, wide and faint outside, each with the same draw-on trim (fitted to the old glow's measured cross-section, and
# six, not four, so the round caps at the trace's head step down softly): (width, alpha hex of the main colour)
GLOW_LAYERS = [(4.5, '22'), (7.5, '25'), (10.5, '2A'), (14.5, '21'), (18.5, '0C'), (20.5, '09')]
TRIM_G = tuple('trimG' if j == 0 else 'trimG%d' % j for j in range(len(GLOW_LAYERS)))
# the light sweep: a soft lens (a round radial gradient, squashed across the band) instead of a hard-ended bar.
# half_len along the band, half_w across it; its centre travels from -travel to +travel (x and y, top-left to
# bottom-right); ramp = the share of the crossing it spends fading in, and again fading out; stops = (position, share of
# the tier's peak alpha)
SWEEP = dict(half_len=66, half_w=28, travel=28, ramp=0.42, stops=[(0, 1.0), (0.3, 0.95), (0.6, 0.6), (0.85, 0.15), (1, 0.0)])


def palette(tier):
    """role -> ARGB for a tier: 'main' / 'alt', 'main@XX' (the main colour at alpha hex XX), 'sweep@k' (the light colour
    at k times the tier's sweep peak)"""
    m, a = COLOUR[tier]
    peak = TIER[tier]['sweep'][2]

    def role(r):
        if r.startswith('main@'): return r[5:] + m
        if r.startswith('sweep@'): return '%02X' % int(255 * peak * float(r[6:])) + a
        return {'main': 'FF' + m, 'alt': 'FF' + a}[r]
    return role


def smooth(u, ease=(0.45, 0, 0.55, 1)):
    """the progress Rive's cubic ease (the 'io' of build_reward_rigs.EASE) gives at time share u"""
    x1, y1, x2, y2 = ease
    def bz(t, a, b): return 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if bz(mid, x1, x2) < u: lo = mid
        else: hi = mid
    return bz((lo + hi) / 2, y1, y2)


def gradient_stops(d, L, pad, key, stops):
    """stops: [(position, argb, role)]"""
    for i, (pos, argb, role) in enumerate(stops):
        k = key + ':s%d' % i
        L.append('%s<GradientStop colorValue="%s" position="%s" name="s%d" id="%s"/>' % (pad, argb, fmt(pos), i, d.id(k)))
        if role:
            d.tints.append((k, role)); d.rest(k, 'colorValue', argb, 'color')


def build(preview=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="showcase" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    # draw order: the first declared paints on top
    node_open(d, L, P, 'stage', C, C)
    Q = P + '  '
    # the head of the trace
    node_open(d, L, Q, 'arm', 0, 0)                 # turns the head round the ring with the trim's own ease
    node_open(d, L, Q, 'head', 0, -RING_R, opacity=0)
    # (the head and the flares once carried feathered discs; a feathered non-zero fill draws nothing in the CLI and a hard
    # gold blob in the web runtime, so they are gone and the CLI look is unchanged)
    L.append('%s  <Shape name="headCore"><Ellipse width="6" height="6" name="e"/><Fill name="f"><SolidColor colorValue="FFFFFFFF" name="c"/></Fill></Shape>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % Q)
    # gem flares: a thin four-point star at each gem
    for g, deg in GEMS:
        a = math.radians(deg)
        node_open(d, L, Q, 'flare_' + g, RING_R * math.cos(a), RING_R * math.sin(a), opacity=0, sx=0.2, sy=0.2)
        L.append('%s  <Shape name="star"><Star width="40" height="40" points="4" innerRadius="0.12" name="p"/><Fill name="f">' % Q)
        solid(d, L, Q + '    ', 'flareStar_' + g, 'FFFFFFFF', 'alt'); L.append('%s  </Fill></Shape>' % Q)
        L.append('%s</Node>' % Q)
    # motes
    for i in range(MOTES):
        key = 'mote%d' % i
        node_open(d, L, Q, key, 0, -RING_R, opacity=0)
        r = 2.2 + (i * 7 % 5) * 0.45
        L.append('%s  <Shape name="core"><Ellipse width="%s" height="%s" name="e"/><Fill name="f">' % (Q, fmt(r), fmt(r)))
        solid(d, L, Q + '    ', key + ':c', 'FFFFFFFF', 'alt'); L.append('%s  </Fill></Shape>' % Q)
        L.append('%s</Node>' % Q)
    # the traced ring: a crisp line over its glow, both drawn on by a trim (Rive's ellipse path starts at N, clockwise)
    node_open(d, L, Q, 'trace', 0, 0, opacity=0)
    L.append('%s  <Shape name="traceCore"><Ellipse width="%d" height="%d" name="e"/>' % (Q, RING_D, RING_D))
    L.append('%s    <Stroke thickness="2.2" cap="round" name="s">' % Q); solid(d, L, Q + '      ', 'traceCoreC', 'FFFFFFFF', 'alt')
    L.append('%s      <TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/>' % (Q, d.id('trim'))); d.rest('trim', 'end', 0.0)
    L.append('%s    </Stroke></Shape>' % Q)
    L.append('%s  <Shape name="traceGlow"><Ellipse width="%d" height="%d" name="e"/>' % (Q, RING_D, RING_D))
    for j, (th, al) in enumerate(GLOW_LAYERS):
        L.append('%s    <Stroke thickness="%s" cap="round" blendModeValue="12" name="s%d">' % (Q, fmt(th), j))
        solid(d, L, Q + '      ', 'traceGlowC%d' % j, 'FFFFFFFF', 'main@' + al)
        L.append('%s      <TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/>' % (Q, d.id(TRIM_G[j]))); d.rest(TRIM_G[j], 'end', 0.0)
        L.append('%s    </Stroke>' % Q)
    L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    # shock rings leaving the frame
    for j in range(2):
        node_open(d, L, Q, 'shock%d' % j, 0, 0, opacity=0)
        L.append('%s  <Shape name="r"><Ellipse width="%d" height="%d" name="e"/><Stroke thickness="2.2" transformAffectsStroke="false" name="s">' % (Q, FRAME_D, FRAME_D))
        solid(d, L, Q + '    ', 'shockC%d' % j, 'FFFFFFFF', 'alt'); L.append('%s  </Stroke></Shape>' % Q)
        L.append('%s</Node>' % Q)
    # the light sweep: a soft diagonal lens, clipped to the frame's circle, crossing the portrait once. It fades to clear
    # by itself (a round radial gradient squashed across the band), so neither its sides nor its ends are ever a hard edge
    node_open(d, L, Q, 'sweep', 0, 0, opacity=0)
    L.append('%s  <ClippingShape sourceId="%s" name="clip"/>' % (Q, d.id('sweepMask')))
    L.append('%s  <Shape name="sweepMask" id="%s"><Ellipse width="%d" height="%d" name="e"/></Shape>' % (Q, d.id('sweepMask'), FRAME_D - 8, FRAME_D - 8))
    hl, tv = SWEEP['half_len'], SWEEP['travel']
    node_open(d, L, Q + '  ', 'band', -tv, -tv, rot=math.pi / 4)
    L.append('%s    <Node scaleX="%s" scaleY="1" name="lens">' % (Q, fmt(SWEEP['half_w'] / float(hl))))
    L.append('%s      <Shape name="bandS"><Ellipse width="%s" height="%s" name="e"/><Fill name="f">' % (Q, fmt(2 * hl), fmt(2 * hl)))
    L.append('%s        <RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">' % (Q, fmt(hl)))
    gradient_stops(d, L, Q + '          ', 'bandG', [(pos, 'FFFFFFFF', 'sweep@%g' % k) for pos, k in SWEEP['stops']])
    L.append('%s        </RadialGradient>' % Q)
    L.append('%s      </Fill></Shape>' % Q)
    L.append('%s    </Node>' % Q)
    L.append('%s  </Node>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)   # stage

    # ---------------------------------------------------------------- animations
    LY = 'Show'
    blank = ['head', 'trace', 'shock0', 'shock1', 'sweep'] + ['flare_' + g for g, _ in GEMS] + ['mote%d' % i for i in range(MOTES)]
    idle = Anim(d, 'idle', 1, LY)
    for key in blank:
        idle.hold(key, 'opacity', 0)
    tint_keys(d, idle, palette(0))

    for tier, t in TIER.items():
        a = Anim(d, 'play_%d' % tier, t['dur'], LY)
        tint_keys(d, a, palette(tier))
        end = t['dur']
        r0, r1 = t['trace']
        # the trace: draws on clockwise from N, swells as it closes, fades
        for tk in ('trim',) + TRIM_G:
            a.k(tk, 'end', [(0, 0, 'hold'), (r0, 0, 'io'), (r1, 1, 'hold')])
        a.k('trace', 'opacity', [(0, 0, 'hold'), (r0, 1, 'hold'), (r1 + 4, 1, 'io'), (t['traceGone'], 0, 'hold')])
        a.k('arm', 'rotation', [(0, 0, 'hold'), (r0, 0, 'io'), (r1, 2 * math.pi, 'hold')])
        a.k('head', 'opacity', [(0, 0, 'hold'), (r0, 0, 'out'), (r0 + 3, 1, 'hold'), (r1, 1, 'in'), (r1 + 8, 0, 'hold')])
        # gem flares as the head passes (E, S, W on the way; N when the ring closes, the biggest)
        for g, deg in GEMS:
            share = ((deg + 90) % 360) / 360.0 or 1.0
            # the frame the eased head reaches this share
            fr = next(f for f in range(r0, r1 + 1) if smooth((f - r0) / float(r1 - r0)) >= share - 1e-6)
            big = t['flare'] * (1.35 if g == 'n' else 1.0)
            key = 'flare_' + g
            a.k(key, 'opacity', [(0, 0, 'hold'), (fr - 1, 0, 'out'), (fr + 2, 1, 'io'), (fr + 22, 0, 'hold')])
            for sc in ('scaleX', 'scaleY'):
                a.k(key, sc, [(0, 0.2, 'hold'), (fr - 1, 0.2, 'out'), (fr + 5, big, 'io'), (fr + 22, 0.3, 'hold')])
            a.k(key, 'rotation', [(0, 0, 'hold'), (fr - 1, -0.35, 'out'), (fr + 22, 0.35, 'hold')])
        # shock rings leave the frame when the ring closes
        for j in range(2):
            key = 'shock%d' % j
            if j >= len(t['shocks']):
                a.k(key, 'opacity', [(0, 0, 'hold')]); continue
            s0 = t['shocks'][j]; life = 26
            reach = (360.0 - 40 * j) / FRAME_D
            a.k(key, 'opacity', [(0, 0, 'hold'), (s0, 0.85 - 0.3 * j, 'out'), (s0 + life, 0, 'hold')])
            for sc in ('scaleX', 'scaleY'):
                a.k(key, sc, [(0, 1, 'hold'), (s0, 1, 'out'), (s0 + life, reach, 'hold')])
        # motes leave the ring behind the head, spiral out and drift up
        n, first, step, life = t['motes']
        for i in range(MOTES):
            key = 'mote%d' % i
            if i >= n:
                a.k(key, 'opacity', [(0, 0, 'hold')]); continue
            f0 = first + step * i
            share = smooth(min(1.0, (f0 - r0) / float(r1 - r0)))
            a0 = -90 + 360 * share + (i * 29) % 23
            lf = life - (i * 7) % 10
            f1 = min(f0 + lf, end - 2)
            reach = t['out'][0] + (t['out'][1] - t['out'][0]) * ((i * 37) % 11) / 10.0
            lift = t['lift'][0] + (t['lift'][1] - t['lift'][0]) * ((i * 13) % 7) / 6.0
            spin = t['spin'] * (0.7 + 0.3 * ((i * 5) % 4) / 3.0)
            kx, ky = [], []
            steps = 8
            for k in range(steps + 1):
                u = k / float(steps)
                e = 1 - (1 - u) ** 2                      # out ease along the path
                rad = RING_R + (reach - RING_R) * e
                ang = math.radians(a0 + spin * e)
                fr = f0 + int(round((f1 - f0) * u))
                x, y = rad * math.cos(ang), rad * math.sin(ang) - lift * e
                lim = C - 6
                kx.append((fr, max(-lim, min(lim, x)), 'lin')); ky.append((fr, max(-lim, min(lim, y)), 'lin'))
            a.k(key, 'x', [(0, kx[0][1], 'hold')] + kx)
            a.k(key, 'y', [(0, ky[0][1], 'hold')] + ky)
            a.k(key, 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 4, 1, 'io'), (f0 + int((f1 - f0) * 0.5), 0.9, 'in'), (f1, 0, 'hold')])
        # the sweep crosses the portrait once, top-left to bottom-right
        w0, w1, peak = t['sweep']
        tv, rf = SWEEP['travel'], int(round((w1 - w0) * SWEEP['ramp']))
        a.k('sweep', 'opacity', [(0, 0, 'hold'), (w0, 0, 'io'), (w0 + rf, 1, 'hold'), (w1 - rf, 1, 'io'), (w1, 0, 'hold')])
        a.k('band', 'x', [(0, -tv, 'hold'), (w0, -tv, 'io'), (w1, tv, 'hold')])
        a.k('band', 'y', [(0, -tv, 'hold'), (w0, -tv, 'io'), (w1, tv, 'hold')])
        r = Anim(d, 'rest_%d' % tier, 1, LY)
        tint_keys(d, r, palette(tier))
        for key in blank:
            r.hold(key, 'opacity', 0)

    L.append('<StateMachine name="Show" id="%s">' % sm)
    L.append('  <StateMachineNumber name="tier" value="0" id="%s"/>' % d.id('in:tier'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineLayer name="Show" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def play_transitions():
        if preview:
            return
        for tier in TIER:
            L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/><TransitionNumberCondition inputId="%s" opValue="equal" value="%d"/></StateTransition>'
                     % (d.id('st:play_%d' % tier), d.id('in:play'), d.id('in:tier'), tier))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    play_transitions()
    L.append('    </AnimationState>')
    for tier in TIER:
        y = -80 + 160 * tier
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:play_%d' % tier), d.id('st:play_%d' % tier)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % tier))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:rest_%d' % tier), d.id('st:rest_%d' % tier)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        play_transitions()          # a rested rig plays again on the next look change
        L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures), e.g. play_1 or rest_0')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/showcase/rig)')
    a = ap.parse_args()
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'showcase', 'rig')
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(a.preview))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: showcase\noutput:\n  dir: build\n')
    if not a.preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
