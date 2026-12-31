"""Writes the `bigwin` rig (the burst behind the biggest wins: Floor 105, S Rank, 100K Week, Founder) as an RML project
for the Rive CLI, the same scripted route as build_reward_rigs.py, whose Doc / Anim / shape helpers it reuses.

    py -3.12 tools/rive/build_bigwin.py                               -> assets/rive-src/bigwin/rig/
    py -3.12 tools/rive/build_bigwin.py --preview win_0 --out <dir>   a copy that enters one state on load (CLI captures)

Then, in the rig folder:  rive . --verify   /   rive . --publish

bigwin  (artboard 400 x 400, transparent, 60 fps; it plays BEHIND the hunter, its centre at the hunter's chest)
  state machine  Win
  trigger  play     the burst, then a slow glow that loops until the screen closes
  number   tone     0 gold, 1 storm violet
  event    impact   frame 18 (0.3 s): the screen's flash and stamp land here
  No Feather (the web runtime draws it hard): every soft part is a gradient that fades to clear by itself.
"""
import argparse, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import (Doc, Anim, write_anims, tint_keys, alpha_role, tinted_stops, soft_ring_t, soft_oval_t,   # noqa: E402
                               solid, node_open, poly_path, ROOT)

W = H = 400
I, BURST, LOOP = 18, 96, 480
TONE = {0: dict(main='F5B842', alt='FFF4D6'), 1: dict(main='A78BFA', alt='EEF2FF')}
RAYS = 12
SPARKS = 22
MOTES = 12


def ray(L, pad, deg, r1, half):
    a = math.radians(deg); ux, uy = math.cos(a), math.sin(a); px, py = -uy, ux
    poly_path(L, pad, [(ux * 14 + px * 1.5, uy * 14 + py * 1.5), (ux * r1 + px * half, uy * r1 + py * half),
                       (ux * r1 - px * half, uy * r1 - py * half), (ux * 14 - px * 1.5, uy * 14 - py * 1.5)])


def build(preview=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="bigwin" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="impact" id="%s"/>' % d.id('ev:impact'))
    P, Q, R = '  ', '    ', '      '
    node_open(d, L, P, 'stage', W / 2, H / 2)
    # the first declared paints on top
    for n, key in ((SPARKS, 'spark'), (MOTES, 'mote')):
        for i in range(n):
            k = '%s%d' % (key, i)
            node_open(d, L, Q, k, 0, 0, opacity=0)
            role = 'alt' if i % 3 == 0 else 'main'
            if key == 'spark':
                node_open(d, L, R, k + 'r', 0, 0, rot=math.radians(-90 + 360.0 * i / n + 9 * ((i * 7) % 3 - 1)))
                L.append(R + '  <Shape name="s">'); poly_path(L, R + '    ', [(-11, 0), (0, -2), (9, 0), (0, 2)])
                L.append(R + '    <Fill name="f">'); solid(d, L, R + '      ', k + 'c', 'FFFFFFFF', role); L.append(R + '    </Fill>')
                L.append(R + '  </Shape>'); L.append(R + '</Node>')
            else:
                soft_oval_t(d, L, R, k + 'g', 13, 13, [('altAFF', 0), ('mainA99', 0.35), ('mainA00', 1)])
            L.append(Q + '</Node>')
    for k, r, w in (('ringA', 96, 9), ('ringB', 96, 14)):
        node_open(d, L, Q, k, 0, 0, opacity=0, sx=0.3, sy=0.3)
        soft_ring_t(d, L, R, k + 'g', r, w, ('altAE0', 'mainA70'), 'mainA00')
        L.append(Q + '</Node>')
    node_open(d, L, Q, 'core', 0, 0, opacity=0, sx=0.2, sy=0.2)
    soft_oval_t(d, L, R, 'coreg', 250, 250, [('altAFF', 0), ('altA99', 0.22), ('mainA44', 0.55), ('mainA00', 1)])
    L.append(Q + '</Node>')
    # a shaft is three nested wedges (wide and faint, narrow and brighter), so its sides fall off softly; the lengths
    # and widths vary, and the heart is clear (the hunter stands there)
    for k, off, r1, wide in (('raysA', 0, 198, 1.0), ('raysB', 17, 186, 0.6)):
        node_open(d, L, Q, k, 0, 0, opacity=0, sx=0.5, sy=0.5)
        for j, (share, a0) in enumerate(((1.0, 'mainA1C'), (0.66, 'mainA24'), (0.34, 'altA2C'))):
            L.append(R + '<Shape name="spokes%d">' % j)
            for t in range(RAYS):
                half = wide * share * (6 + 13 * ((t * 5) % 7) / 6.0)
                ray(L, R + '  ', off + t * 360.0 / RAYS + 7 * ((t * 5) % 3 - 1), r1 * (0.7 + 0.3 * ((t * 7) % 5) / 4.0), half)
            L.append(R + '  <Fill blendModeValue="12" name="f"><RadialGradient startX="0" startY="0" endX="198" endY="0" name="g">')
            tinted_stops(d, L, R + '    ', '%sg%d' % (k, j), [('mainA00', 0.05), (a0, 0.24), (a0, 0.4), ('mainA0C', 0.72), ('mainA00', 0.96)])
            L.append(R + '  </RadialGradient></Fill></Shape>')
        L.append(Q + '</Node>')
    node_open(d, L, Q, 'wash', 0, 0, opacity=0)
    soft_oval_t(d, L, R, 'washg', 392, 392, [('mainA66', 0), ('mainA33', 0.45), ('mainA00', 1)])
    L.append(Q + '</Node>'); L.append(P + '</Node>')

    LY = 'Win'
    idle = Anim(d, 'idle', 1, LY)
    for k in ['core', 'ringA', 'ringB', 'raysA', 'raysB', 'wash'] + ['spark%d' % i for i in range(SPARKS)] + ['mote%d' % i for i in range(MOTES)]:
        idle.hold(k, 'opacity', 0)
    # where the burst ends = where the glow starts, so the hand-over never jumps
    END = {'raysA': (1, 0.0), 'raysB': (0.9, 0.0), 'wash': (0.8, 0), 'core': (0.45, 0)}
    for tone, col in TONE.items():
        pal = lambda role, c=col: alpha_role(c, role)   # noqa: E731
        a = Anim(d, 'win_%d' % tone, BURST, LY); tint_keys(d, a, pal)
        a.k('core', 'opacity', [(0, 0, 'in'), (I, 1, 'hold'), (I + 5, 1, 'io'), (BURST, END['core'][0], 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k('core', p, [(0, 0.9, 'in'), (I - 3, 0.12, 'out'), (I + 6, 1.25, 'io'), (BURST, 0.8, 'hold')])
        a.k('wash', 'opacity', [(0, 0, 'hold'), (I - 2, 0, 'out'), (I + 6, 1, 'io'), (BURST, END['wash'][0], 'hold')])
        for k, turn in (('raysA', -0.35), ('raysB', 0.3)):
            a.k(k, 'opacity', [(0, 0, 'hold'), (I, 0, 'out'), (I + 7, 1, 'io'), (BURST, END[k][0], 'hold')])
            a.k(k, 'rotation', [(0, turn, 'hold'), (I, turn, 'out'), (BURST, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k(k, p, [(0, 0.35, 'hold'), (I, 0.35, 'out'), (I + 14, 1, 'hold')])
        for k, dl, to, life, pk in (('ringA', 0, 1.78, 40, 1), ('ringB', 9, 1.68, 50, 0.65)):
            a.k(k, 'opacity', [(0, 0, 'hold'), (I + dl, pk, 'lin'), (I + dl + life, 0, 'hold')])
            for p in ('scaleX', 'scaleY'):
                a.k(k, p, [(0, 0.3, 'hold'), (I + dl, 0.3, 'out'), (I + dl + life, to, 'hold')])
        for i in range(SPARKS):
            k = 'spark%d' % i; rad = math.radians(-90 + 360.0 * i / SPARKS + 9 * ((i * 7) % 3 - 1))
            dist = 112 + 74 * ((i * 5) % 7) / 6.0; st = I + i % 3; life = 34 + (i * 4) % 22
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life // 2, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, 0, 'hold'), (st, math.cos(rad) * 30, 'out'), (st + life, math.cos(rad) * dist, 'hold')])
            a.k(k, 'y', [(0, 0, 'hold'), (st, math.sin(rad) * 30, 'out'), (st + life, math.sin(rad) * dist, 'hold')])
            a.k(k + 'r', 'scaleX', [(0, 1.7, 'hold'), (st, 1.7, 'in'), (st + life, 0.3, 'hold')])
        a.callback('ev:impact', I)
        g = Anim(d, 'glow_%d' % tone, LOOP, LY, loop=True); tint_keys(d, g, pal)
        for k, lo in (('core', 0.3), ('wash', 0.62), ('raysA', 0.6), ('raysB', 0.45)):
            hi = END[k][0]
            g.k(k, 'opacity', [(0, hi, 'io'), (LOOP // 4, lo, 'io'), (LOOP // 2, hi, 'io'), (3 * LOOP // 4, lo, 'io'), (LOOP, hi, 'hold')])
        for p in ('scaleX', 'scaleY'):
            g.hold('core', p, 0.8); g.hold('raysA', p, 1); g.hold('raysB', p, 1)
        # a whole turn would race; a slow sway there and back never jumps
        for k, by in (('raysA', 0.42), ('raysB', -0.36)):
            g.k(k, 'rotation', [(0, 0, 'io'), (LOOP // 2, by, 'io'), (LOOP, 0, 'hold')])
        for i in range(MOTES):
            k = 'mote%d' % i; x = -165 + 330.0 * ((i * 7) % MOTES) / (MOTES - 1); st = 20 + i * 24; life = 170
            g.k(k, 'opacity', [(0, 0, 'hold'), (st, 0, 'out'), (st + 30, 0.95, 'lin'), (st + 100, 0.7, 'in'), (st + life, 0, 'hold')])
            g.k(k, 'y', [(0, 120, 'hold'), (st, 120, 'lin'), (st + life, -150, 'hold')])
            g.k(k, 'x', [(0, x, 'hold'), (st, x, 'io'), (st + life, x * 0.86 + (12 if i % 2 else -12), 'hold')])

    L.append('<StateMachine name="Win" id="%s">' % sm)
    L.append('  <StateMachineNumber name="tone" value="0" id="%s"/>' % d.id('in:tone'))
    L.append('  <StateMachineTrigger name="play" id="%s"/>' % d.id('in:play'))
    L.append('  <StateMachineLayer name="Win" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + (preview or 'idle'))))

    def go():
        for tone, op in ((0, 'lessThan'), (1, 'greaterThanOrEqual')):
            L.append('      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/><TransitionNumberCondition inputId="%s" opValue="%s" value="1"/></StateTransition>'
                     % (d.id('st:win_%d' % tone), d.id('in:play'), d.id('in:tone'), op))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle'))); go(); L.append('    </AnimationState>')
    for tone in TONE:
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (tone * 120, d.id('anim:win_%d' % tone), d.id('st:win_%d' % tone)))
        L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:glow_%d' % tone))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (tone * 120, d.id('anim:glow_%d' % tone), d.id('st:glow_%d' % tone))); go(); L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>'); L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>'); L.append('</Rive>')
    return '\n'.join(L) + '\n'


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--preview'); ap.add_argument('--out'); a = ap.parse_args()
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'bigwin', 'rig'); os.makedirs(out, exist_ok=True)
    for f, s in (('scene.rml', build(a.preview)), ('rive.yaml', 'name: bigwin\noutput:\n  dir: build\n'), ('.gitignore', 'build/\n')):
        open(os.path.join(out, f), 'w', encoding='utf-8', newline='\n').write(s)
    print('wrote', out)


if __name__ == '__main__':
    main()
