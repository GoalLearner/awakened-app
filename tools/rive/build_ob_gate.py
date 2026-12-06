"""Writes the `ob_gate` rig (the very end of onboarding: the hunter's license is pulled through the Gate and the app
opens; app.js ctx.handoff, styles.css .ob4-hand*) as an RML project for the Rive CLI, the same scripted route as the
reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every timing, colour and size is a number in
the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_ob_gate.py                          -> assets/rive-src/ob_gate/rig/
    py -3.12 tools/rive/build_ob_gate.py --preview --out <dir> [--bg FF000000]
        a copy whose state machine plays the animation on load (the CLI can capture that; it cannot fire triggers)

Then, in the rig folder:  rive . --verify   /   rive . --publish  (the publish counts toward the plan's allowance)

ob_gate  (artboard 390 x 844, transparent, 60 fps; laid over the whole onboarding screen, Fit.Contain, centred)
  state machine "Enter"
  trigger  enter     play once (frame 0 = the moment ctx.handoff adds .is-split to .ob4-hand)
  events   flash     frame 108 (1.8 s): the radial flash leaves the Gate's heart (the app's own pale flash, ob4-handflash,
                     runs .6 s from 1.8 s)
           settled   frame 126 (2.1 s): everything is at alpha 0 (the app is fading in by then)
  The Gate's heart is HEART below: where the license card's centre ends (ob4-handcard: translateY(-330px), scale .18,
  about its own centre). On a 390 x 844 screen the card (left/right 24, aspect 1.72 -> 342 x 199) rests with its bottom
  at 844 - (safe bottom 22..34 + 86): centre y ~ 630, so after -330 its centre is (195, 300).
  The entry state draws nothing. 0-0.5 s a bright beam opens along the centre seam; 0.5-1.8 s a vortex at the heart (a
  soft core and two thin arc rings turning opposite ways) grows while thin light streaks rush in toward it from the sides
  and the bottom; at 1.8 s a pale flash floods out from the heart to the edges, and everything is gone by 2.1 s.
  No Feather anywhere (the web runtime draws it hard): every soft part is a gradient that fades to clear by itself, and
  the rings' glow is nested strokes (thin and bright inside, wide and faint outside).
"""
import argparse, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402

W, H = 390, 844
HEART = (195, 300)
GOLD, CORE, HOT, VIOLET = 'F5B842', 'FFF4D6', 'FFFFFF', 'A78BFA'
DUR = 126                                     # the `settled` frame (2.1 s)
FLASH = 108                                   # the `flash` event (1.8 s)
VORTEX = (30, FLASH)                          # the vortex grows over these frames
RING1 = dict(r=56, arcs=3, span=78, spin=3.6)     # radius, arcs, degrees per arc, radians turned over the whole run
RING2 = dict(r=88, arcs=2, span=118, spin=-2.6)
# the streaks: (angle from the heart in degrees, y down; start distance; end distance; length; first frame; life)
STREAKS = [
    (8, 250, 46, 110, 34, 30), (34, 300, 52, 130, 40, 32), (62, 380, 58, 150, 46, 34), (84, 470, 60, 160, 36, 36),
    (98, 440, 60, 150, 52, 34), (122, 360, 56, 140, 42, 32), (150, 290, 50, 120, 48, 30), (176, 250, 46, 110, 38, 30),
    (-12, 230, 44, 100, 56, 28), (196, 230, 44, 100, 60, 28),
]
REPEAT = 36                                   # each streak runs a second time this many frames later (if it fits)


def stops_xml(stops):
    return ''.join('<GradientStop colorValue="%s" position="%s" name="s%d"/>' % (c, fmt(p), i) for i, (c, p) in enumerate(stops))


def fill(L, pad, argb):
    L.append('%s<Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, argb))


def soft_disc(L, pad, name, r, stops):
    """a round additive glow of radius r: a radial gradient that fades to clear by itself"""
    L.append('%s<Shape name="%s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, name, fmt(2 * r), fmt(2 * r), fmt(r), stops_xml(stops)))


def soft_oval(L, pad, name, x, y, w, h, stops):
    """a soft glow w x h: a round radial gradient squashed on a node"""
    L.append('%s<Node x="%s" y="%s" scaleX="%s" scaleY="1" name="%s">' % (pad, fmt(x), fmt(y), fmt(w / float(h)), name))
    soft_disc(L, pad + '  ', 's', h / 2.0, stops)
    L.append('%s</Node>' % pad)


def arc_pts(r, a0, a1, n=18):
    return [(math.cos(math.radians(a0 + (a1 - a0) * i / float(n))) * r, math.sin(math.radians(a0 + (a1 - a0) * i / float(n))) * r)
            for i in range(n + 1)]


def ring_shape(L, pad, spec):
    """the ring's arcs as one open-path shape with nested strokes: a bright hair inside, wider faint ones round it"""
    gap = 360.0 / spec['arcs']
    for nm, width, argb in (('halo2', 11, '10' + GOLD), ('halo1', 5, '2E' + GOLD), ('edge', 2.4, '99' + CORE), ('hair', 1.1, 'FF' + HOT)):
        L.append('%s<Shape name="%s">' % (pad, nm))
        for k in range(spec['arcs']):
            a0 = k * gap
            poly_path(L, pad + '  ', arc_pts(spec['r'], a0, a0 + spec['span']), closed=False)
        L.append('%s  <Stroke thickness="%s" cap="round" join="round" transformAffectsStroke="false" name="s"><SolidColor colorValue="%s" name="c"/></Stroke>'
                 % (pad, fmt(width), argb))
        L.append('%s</Shape>' % pad)


def build(preview=False, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="ob_gate" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="flash" id="%s"/>' % d.id('ev:flash'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    hx, hy = HEART
    # draw order: the first declared paints on top
    # the flash: a pale disc from the heart that floods out past every edge
    node_open(d, L, P, 'flash', hx, hy, opacity=0, sx=0.3, sy=0.3)
    soft_disc(L, P + '  ', 'disc', 100, [('FF' + HOT, 0), ('CC' + CORE, 0.32), ('3C' + GOLD, 0.7), ('00' + GOLD, 1)])
    L.append('%s</Node>' % P)
    # the streaks: thin tapered lines, bright at the head (toward the heart), clear at the tail
    for i, (ang, d0, d1, ln, st, life) in enumerate(STREAKS):
        k = 'stk%d' % i
        node_open(d, L, P, k, hx, hy, opacity=0, rot=math.radians(ang))
        node_open(d, L, P + '  ', k + 'm', d0, 0)
        S = P + '    '
        for nm, w0, w1, a0 in (('glow', 3.6, 1.2, '40'), ('core', 1.3, 0.35, 'FF')):
            L.append('%s<Shape name="%s">' % (S, nm))
            poly_path(L, S + '  ', [(0, -w0), (ln, -w1), (ln, w1), (0, w0)][::-1])
            L.append('%s  <Fill blendModeValue="12" name="f"><LinearGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</LinearGradient></Fill>'
                     % (S, fmt(ln), stops_xml([(a0 + (CORE if nm == 'core' else GOLD), 0), ((('99' if nm == 'core' else '22') + GOLD), 0.35), ('00' + GOLD, 1)])))
            L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (P + '  ')); L.append('%s</Node>' % P)
    # the two arc rings, turning opposite ways
    for k, spec in (('ring1', RING1), ('ring2', RING2)):
        node_open(d, L, P, k, hx, hy, opacity=0, sx=0.5, sy=0.5)
        ring_shape(L, P + '  ', spec)
        L.append('%s</Node>' % P)
    # the vortex's soft core (gold heart, violet edge)
    node_open(d, L, P, 'core', hx, hy, opacity=0, sx=0.25, sy=0.25)
    soft_disc(L, P + '  ', 'disc', 96, [('FF' + HOT, 0), ('CC' + CORE, 0.14), ('77' + GOLD, 0.38), ('2E' + VIOLET, 0.68), ('00' + VIOLET, 1)])
    L.append('%s</Node>' % P)
    node_open(d, L, P, 'haze', hx, hy, opacity=0, sx=0.6, sy=0.6)
    soft_disc(L, P + '  ', 'disc', 200, [('26' + VIOLET, 0), ('1A' + VIOLET, 0.5), ('00' + VIOLET, 1)])
    L.append('%s</Node>' % P)
    # the seam beam: a hairline core and a soft glow down the centre, opening from the middle of the screen
    node_open(d, L, P, 'beam', W / 2, H / 2, opacity=0, sx=1, sy=0.05)
    Q = P + '  '
    L.append('%s<Shape name="core">' % Q)
    poly_path(L, Q + '  ', [(-1.6, -H / 2), (1.6, -H / 2), (1.6, H / 2), (-1.6, H / 2)])
    L.append('%s  <Fill blendModeValue="12" name="f"><LinearGradient startX="0" startY="%s" endX="0" endY="%s" name="g">%s</LinearGradient></Fill>'
             % (Q, fmt(-H / 2), fmt(H / 2), stops_xml([('00' + CORE, 0), ('EE' + HOT, 0.3), ('FF' + HOT, 0.5), ('EE' + HOT, 0.7), ('00' + CORE, 1)])))
    L.append('%s</Shape>' % Q)
    soft_oval(L, Q, 'glow', 0, 0, 70, H, [('88' + GOLD, 0), ('55' + GOLD, 0.35), ('1C' + GOLD, 0.7), ('00' + GOLD, 1)])
    soft_oval(L, Q, 'wide', 0, 0, 220, H, [('30' + VIOLET, 0), ('18' + VIOLET, 0.5), ('00' + VIOLET, 1)])
    L.append('%s</Node>' % P)
    if backdrop:                              # preview copies only: an opaque ground behind everything
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W // 2, H // 2, W, H))
        fill(L, P + '  ', backdrop); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- animations
    LY = 'Enter'
    hidden = [('flash', 'opacity', 0), ('flash', 'scaleX', 0.3), ('flash', 'scaleY', 0.3),
              ('ring1', 'opacity', 0), ('ring2', 'opacity', 0), ('core', 'opacity', 0), ('haze', 'opacity', 0), ('beam', 'opacity', 0),
              ('beam', 'scaleY', 0.05), ('beam', 'scaleX', 1)] + \
             [('stk%d' % i, 'opacity', 0) for i in range(len(STREAKS))]
    idle = Anim(d, 'idle', 1, LY)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)

    a = Anim(d, 'enter', DUR, LY)
    v0, v1 = VORTEX
    # the beam opens from the middle along the seam, flares, then narrows away as the vortex takes over
    a.k('beam', 'opacity', [(0, 0, 'out'), (4, 1, 'hold'), (24, 1, 'io'), (56, 0, 'hold')])
    a.k('beam', 'scaleY', [(0, 0.05, 'out'), (18, 1, 'hold')])
    a.k('beam', 'scaleX', [(0, 0.6, 'out'), (10, 1.5, 'io'), (30, 1.0, 'in'), (56, 0.25, 'hold')])
    # the haze and the core: they gather at the heart, swell on the flash, and fade with it
    a.k('haze', 'opacity', [(0, 0, 'hold'), (16, 0, 'out'), (60, 1, 'hold'), (FLASH, 1, 'in'), (DUR - 4, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('haze', p, [(0, 0.6, 'hold'), (16, 0.6, 'out'), (FLASH, 1.1, 'out'), (DUR, 1.6, 'hold')])
    a.k('core', 'opacity', [(0, 0, 'hold'), (20, 0, 'out'), (44, 0.9, 'io'), (FLASH - 2, 1, 'hold'), (FLASH + 6, 1, 'in'), (DUR - 6, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('core', p, [(0, 0.25, 'hold'), (20, 0.25, 'out'), (70, 0.75, 'io'), (96, 0.95, 'in'), (FLASH - 4, 0.82, 'out'), (FLASH + 4, 1.45, 'out'), (DUR, 1.9, 'hold')])
    # the rings: they come in turning, grow with the vortex, tighten just before the flash and burst out with it
    for k, spec, dl in (('ring1', RING1, 0), ('ring2', RING2, 6)):
        f0 = v0 + 6 + dl
        a.k(k, 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 18, 1 if k == 'ring1' else 0.85, 'hold'), (FLASH, 1, 'in'), (FLASH + 12, 0, 'hold')])
        for p in ('scaleX', 'scaleY'):
            a.k(k, p, [(0, 0.5, 'hold'), (f0, 0.5, 'out'), (v1 - 12, 1.0, 'io'), (FLASH - 2, 0.86, 'out'), (FLASH + 12, 1.8, 'hold')])
        a.k(k, 'rotation', [(0, 0, 'hold'), (f0, 0, 'lin'), (DUR, spec['spin'], 'hold')])
    # the streaks: each rushes in toward the heart (accelerating: the pull), twice where it fits before the flash
    for i, (ang, d0, d1, ln, st, life) in enumerate(STREAKS):
        k = 'stk%d' % i
        op, xs = [(0, 0, 'hold')], [(0, d0, 'hold')]
        for s in (st, st + REPEAT):
            e = s + life
            if e > FLASH + 2:
                continue
            op += [(s, 0, 'out'), (s + 6, 1, 'hold'), (e - 8, 1, 'in'), (e, 0, 'hold')]
            xs += [(s, d0, 'in'), (e, d1, 'hold')]
        a.k(k, 'opacity', op)
        a.k(k + 'm', 'x', xs)
    # the flash floods out from the heart to every edge, then fades
    a.k('flash', 'opacity', [(0, 0, 'hold'), (FLASH - 2, 0, 'out'), (FLASH + 2, 0.9, 'hold'), (FLASH + 5, 0.9, 'out'), (DUR - 3, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flash', p, [(0, 0.3, 'hold'), (FLASH - 2, 0.3, 'out'), (FLASH + 14, 9.5, 'out'), (DUR, 12, 'hold')])
    a.callback('ev:flash', FLASH)
    rs = Anim(d, 'rest', 1, LY)
    for key, prop, v in hidden:
        rs.hold(key, prop, v)

    L.append('<StateMachine name="Enter" id="%s">' % sm)
    L.append('  <StateMachineTrigger name="enter" id="%s"/>' % d.id('in:enter'))
    L.append('  <StateMachineLayer name="Enter" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = 'enter' if preview else 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
    go = '      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:enter'), d.id('in:enter'))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        L.append(go)
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="550" y="0" animationId="%s" id="%s">' % (d.id('anim:enter'), d.id('st:enter')))
    if not preview:
        L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest'))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="850" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
    if not preview:
        L.append(go)                          # a rested rig can play again
    L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(out, preview=False, backdrop=None):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(preview, backdrop))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: ob_gate\noutput:\n  dir: build\n')
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', action='store_true', help='a copy that plays the animation on load (for CLI captures)')
    ap.add_argument('--bg', help='with --preview: an opaque ARGB ground, e.g. FF000000')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/ob_gate/rig)')
    a = ap.parse_args()
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'ob_gate', 'rig')
    print('wrote', write_project(out, a.preview, a.bg))


if __name__ == '__main__':
    main()
