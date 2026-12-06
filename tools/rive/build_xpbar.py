"""Writes the `xpbar` rig (the header's daily XP bar, as it fills) as an RML project for the Rive CLI, the same scripted
route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every timing, colour and size is a
number in the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_xpbar.py                          -> assets/rive-src/xpbar/rig/
    py -3.12 tools/rive/build_xpbar.py --preview gain --pos 40 --out <dir>
        a copy that enters one state on load with `pos` starting at 40 (the CLI cannot fire triggers or set inputs)
    py -3.12 tools/rive/build_xpbar.py --sheet <png>
        builds preview copies in a temp folder, captures them headless and writes a contact sheet over a stand-in bar

Then, in the rig folder:  rive . --verify   (publishing is the lead's step)

xpbar  (artboard 400 x 40, transparent, 60 fps; the bar is the centre line: x 0..400 at y 20, 3 units tall)
  state machine "Bar"
  number   pos     0..100, where the head is as a percentage of the bar (head x = 4 * pos). Layer `Track` is a 1D blend
                   state on `pos` between two one-frame poses (head x 0 at 0, head x 400 at 100), entered on load and never
                   left, so the head follows `pos` on every advance whatever the other layer plays. Below 0 reads as 0,
                   above 100 as 100.
  trigger  gain    the head appears at `pos` with its comet trail and glows; it fades out on its own; 48 frames (0.8 s)
  trigger  cross   the day passed 100: a white-gold sweep runs the bar left to right (frames 0..22, 0.37 s, easing in so
                   it stays behind a fill that is still tweening), the right end flashes with a small burst at frame 22,
                   everything fades; 60 frames (1.0 s). Wins over gain: fired during gain (or on the same frame) it takes
                   over with a 150 ms blend and gain's `settled` never fires.
  event    settled on entering the rest state at the end of either (frame 48 of gain, frame 60 of cross)
  The entry state draws nothing and every path ends at alpha 0. Either trigger plays again from rest; gain during gain
  restarts the fade (two states on one timeline, 80 ms blend between them).
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_reward_rigs as R   # noqa: E402
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402

R.EASE.update({'swp': (0.55, 0, 0.8, 0.55),          # the sweep: eases in, so it trails a fill that is still tweening
               'soft': (0.33, 0, 0.3, 1),
               'oc': (0.33, 1, 0.68, 1)})             # ease-out cubic (the app's own tween), for the capture copies

W, H = 400, 40
CY = 20                                              # the bar's centre line
GOLD, CREAM, WHITE = 'F5B842', 'FFF4D6', 'FFFFFF'
GAIN = dict(dur=48, on=3, hold=26, trail=(0.25, 6, 14, 36, 44))    # trail: (start scale, full at, hold to, short at, gone at)
CROSS = dict(dur=60, sweep=22, out=26, wash=0.55, washOut=42, flash=22, flashOut=50, headOut=16)
TRAIL_LEN = 54
WASH_LEN = 560                                       # reaches back past the bar's left end wherever the sweep is
SPARKS = [(-150, 26, 9), (-122, 20, 7), (-205, 22, 8), (-235, 18, 6), (-176, 30, 5)]   # (degrees, reach, rise/fall)
SPARK_LIFE = (18, 24)


def fill(L, pad, argb, extra=''):
    L.append('%s<Fill%s name="f"><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, extra, argb))


def radial_shape(L, pad, name, r, stops, sx=1.0, sy=1.0, x=0.0):
    L.append('%s<Shape x="%s" scaleX="%s" scaleY="%s" name="%s"><Ellipse width="%s" height="%s" name="e"/><Fill name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">' % (pad, fmt(x), fmt(sx), fmt(sy), name, fmt(2 * r), fmt(2 * r), fmt(r)))
    for i, (argb, pos) in enumerate(stops):
        L.append('%s  <GradientStop colorValue="%s" position="%s" name="s%d"/>' % (pad, argb, fmt(pos), i))
    L.append('%s</RadialGradient></Fill></Shape>' % pad)


def linear_rect(L, pad, name, w, h, x0, x1, stops, originX=0.5):
    L.append('%s<Shape name="%s"><Rectangle width="%s" height="%s" originX="%s" cornerRadiusTL="%s" name="r"/><Fill name="f">'
             '<LinearGradient startX="%s" startY="0" endX="%s" endY="0" name="g">' % (pad, name, fmt(w), fmt(h), fmt(originX), fmt(h / 2), fmt(x0), fmt(x1)))
    for i, (argb, pos) in enumerate(stops):
        L.append('%s  <GradientStop colorValue="%s" position="%s" name="s%d"/>' % (pad, argb, fmt(pos), i))
    L.append('%s</LinearGradient></Fill></Shape>' % pad)


def build(preview=None, pos=0.0, sim=None, backdrop=None, probe=False, zoom=1):
    """preview: a state to enter on load (gain, cross, gain_cross: gain, then cross 100 ms later); pos: the input's start
    value; sim: (a, b) = the Track layer plays the app's tween (a% to b%, 600 ms ease-out cubic) instead of the blend, for
    captures of a moving head; backdrop: captures only, an opaque ARGB behind everything; probe: a test copy driven by a
    view model (pos, gain, cross) instead of inputs, the one kind of data the CLI can change mid-run (`data pos=40`), so
    the real state machine's logic and a blend that follows a changing value can be played headless; zoom: captures
    only, the artboard and everything in it drawn that many times larger (the CLI captures at the artboard's size)"""
    d = Doc(); L = []
    sm = d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    vm = (' viewModelId="%s"' % d.id('vm')) if probe else ''
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d"%s name="xpbar" id="%s">' % (sm, d.id('abstyle'), W * zoom, H * zoom, vm, d.id('artboard')))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'fx', 0, CY * zoom, sx=zoom, sy=zoom)
    Q = P + '  '
    # draw order: the first declared paints on top. The cross on top of the head (cross wins).
    # ---- the end burst at the right end of the bar
    node_open(d, L, Q, 'burst', W - 2, 0, opacity=0)
    B = Q + '  '
    for i, _ in enumerate(SPARKS):
        k = 'spark%d' % i
        node_open(d, L, B, k, 0, 0, opacity=0)
        node_open(d, L, B + '  ', k + 'r', 0, 0)
        L.append('%s    <Shape name="s">' % B)
        poly_path(L, B + '      ', [(-3, 0), (0, -0.9), (3, 0), (0, 0.9)])
        fill(L, B + '      ', 'FF' + (CREAM if i % 2 else GOLD))
        L.append('%s    </Shape>' % B)
        L.append('%s  </Node>' % B); L.append('%s</Node>' % B)
    node_open(d, L, B, 'flare', 0, 0, sx=1, sy=0.3)
    radial_shape(L, B + '  ', 'flareV', 15, (('FFFFFFFF', 0), ('CC' + CREAM, 0.25), ('00' + GOLD, 1)), sx=0.09)
    L.append('%s</Node>' % B)
    node_open(d, L, B, 'endBloom', 0, 0, sx=0.4, sy=0.4)
    radial_shape(L, B + '  ', 'bloom', 18, (('FFFFFFFF', 0), ('D0' + CREAM, 0.18), ('70' + GOLD, 0.45), ('00' + GOLD, 1)), sy=0.55)
    radial_shape(L, B + '  ', 'streak', 60, (('E0FFFFFF', 0), ('60' + CREAM, 0.4), ('00' + GOLD, 1)), sy=0.03)
    L.append('%s</Node>' % B)
    L.append('%s</Node>' % Q)
    # ---- the sweep: a bright run of light (its leading edge at the node's x) and its glow
    node_open(d, L, Q, 'sweep', -10, 0, opacity=0)
    S = Q + '  '
    linear_rect(L, S, 'sweepCore', 80, 3, -80, 0, (('00' + GOLD, 0), ('B0' + CREAM, 0.55), ('FFFFFFFF', 0.9), ('00FFFFFF', 1)), originX=1)
    radial_shape(L, S, 'sweepGlow', 46, (('90' + CREAM, 0), ('50' + GOLD, 0.45), ('00' + GOLD, 1)), sy=0.17, x=-22)
    L.append('%s</Node>' % Q)
    # ---- the head: x follows `pos` (Track layer); `headVis` is what gain / cross fade in and out
    node_open(d, L, Q, 'head', 0, 0)
    Hd = Q + '  '
    node_open(d, L, Hd, 'headVis', 0, 0, opacity=0)
    V = Hd + '  '
    L.append('%s<Shape name="core"><Ellipse width="7" height="3.6" name="e"/>' % V); fill(L, V + '  ', 'FFFFFFFF'); L.append('%s</Shape>' % V)
    radial_shape(L, V, 'glint', 26, (('C0FFFFFF', 0), ('50' + CREAM, 0.35), ('00' + GOLD, 1)), sy=0.05)
    node_open(d, L, V, 'trail', 0, 0, sx=GAIN['trail'][0])
    T = V + '  '
    linear_rect(L, T, 'trailCore', TRAIL_LEN, 3, -TRAIL_LEN, 0, (('00' + GOLD, 0), ('90' + GOLD, 0.45), ('E0' + CREAM, 0.85), ('FFFFFFFF', 1)), originX=1)
    radial_shape(L, T, 'trailGlow', TRAIL_LEN * 0.5, (('70' + GOLD, 0), ('30' + GOLD, 0.5), ('00' + GOLD, 1)), sy=0.2, x=-TRAIL_LEN * 0.42)
    L.append('%s</Node>' % V)
    node_open(d, L, V, 'bloomN', 0, 0)
    radial_shape(L, V + '  ', 'bloom', 13, (('B0' + CREAM, 0), ('60' + GOLD, 0.4), ('00' + GOLD, 1)), sy=0.5)
    L.append('%s</Node>' % V)
    L.append('%s</Node>' % Hd)
    L.append('%s</Node>' % Q)
    # ---- the wash: the bar behind the sweep lit white-gold for a moment. It rides with the sweep (same x keys) and reaches
    # back past the bar's left end, with a soft front that fades out under the sweep's own tail
    node_open(d, L, Q, 'wash', -10, 0, opacity=0)
    linear_rect(L, Q + '  ', 'washBar', WASH_LEN, 3, -WASH_LEN, 0, (('FF' + CREAM, 0), ('FF' + CREAM, 1 - 70.0 / WASH_LEN), ('00' + CREAM, 1)), originX=1)
    L.append('%s  <Shape name="washGlow">' % Q)
    poly_path(L, Q + '    ', [(-WASH_LEN, -2), (-50, -2), (-50, 2), (-WASH_LEN, 2)])   # clockwise (y down): the feather needs it
    L.append('%s    <Fill fillRule="clockwise" name="f"><SolidColor colorValue="70%s" name="c"/><Feather strength="7" name="fe"/></Fill>' % (Q, GOLD))
    L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)
    if backdrop:
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W * zoom // 2, H * zoom // 2, W * zoom, H * zoom))
        fill(L, P + '  ', backdrop); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- the FX layer: gain, cross, rest
    FX = 'FX'
    hidden = [('headVis', 'opacity', 0), ('headVis', 'scaleX', 1), ('headVis', 'scaleY', 1), ('trail', 'scaleX', GAIN['trail'][0]),
              ('bloomN', 'scaleX', 1), ('bloomN', 'scaleY', 1), ('sweep', 'opacity', 0), ('sweep', 'x', -10),
              ('wash', 'opacity', 0), ('wash', 'x', -10), ('burst', 'opacity', 0), ('endBloom', 'scaleX', 0.4),
              ('endBloom', 'scaleY', 0.4), ('flare', 'scaleY', 0.3)] + [('spark%d' % i, 'opacity', 0) for i in range(len(SPARKS))]
    idle = Anim(d, 'idle', 1, FX)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)
    rest = Anim(d, 'rest', 1, FX)
    for key, prop, v in hidden:
        rest.hold(key, prop, v)

    def head_keys(a, on, hold, out, trail):
        s0, full, keep, short, gone = trail
        a.k('headVis', 'opacity', [(0, 0, 'out'), (on, 1, 'hold'), (hold, 1, 'io'), (out, 0, 'hold')])
        a.k('headVis', 'scaleX', [(0, 1.5, 'out'), (8, 1, 'hold')])
        a.k('headVis', 'scaleY', [(0, 1.5, 'out'), (8, 1, 'hold')])
        a.k('trail', 'scaleX', [(0, s0, 'out'), (full, 1, 'hold'), (keep, 1, 'io'), (short, 0.22, 'in'), (gone, 0.05, 'hold')])
        a.k('bloomN', 'scaleX', [(0, 0.6, 'out'), (on + 3, 1.25, 'io'), (hold, 1, 'io'), (out, 0.7, 'hold')])
        a.k('bloomN', 'scaleY', [(0, 0.6, 'out'), (on + 3, 1.25, 'io'), (hold, 1, 'io'), (out, 0.7, 'hold')])

    g = GAIN
    gain = Anim(d, 'gain', g['dur'], FX)
    head_keys(gain, g['on'], g['hold'], g['dur'], g['trail'])
    for key, prop, v in hidden:
        if key not in ('headVis', 'trail', 'bloomN'):
            gain.hold(key, prop, v)

    c = CROSS
    cross = Anim(d, 'cross', c['dur'], FX)
    # the head (if it was showing) rides on briefly, then the sweep takes over
    head_keys(cross, 2, 9, c['headOut'], (0.25, 5, 8, c['headOut'], c['headOut']))
    sw, fl = c['sweep'], c['flash']
    cross.k('sweep', 'x', [(0, -6, 'swp'), (sw, W, 'lin'), (c['out'], W + 90, 'hold')])
    cross.k('sweep', 'opacity', [(0, 0, 'out'), (2, 1, 'hold'), (sw, 1, 'lin'), (c['out'], 0, 'hold')])
    cross.k('wash', 'x', [(0, -6, 'swp'), (sw, W, 'lin'), (c['out'], W + 90, 'hold')])
    cross.k('wash', 'opacity', [(0, 0, 'out'), (3, c['wash'], 'hold'), (sw + 2, c['wash'], 'io'), (c['washOut'], 0, 'hold')])
    cross.k('endBloom', 'scaleX', [(0, 0.4, 'hold'), (fl - 1, 0.4, 'out'), (fl + 5, 1.15, 'io'), (c['flashOut'], 0, 'hold')])
    cross.k('endBloom', 'scaleY', [(0, 0.4, 'hold'), (fl - 1, 0.4, 'out'), (fl + 5, 1.15, 'io'), (c['flashOut'], 0, 'hold')])
    cross.k('flare', 'scaleY', [(0, 0.3, 'hold'), (fl - 1, 0.3, 'out'), (fl + 4, 1.0, 'io'), (fl + 22, 0, 'hold')])
    for i, (deg, reach, fall) in enumerate(SPARKS):
        k = 'spark%d' % i
        st = fl + (i % 2)
        life = SPARK_LIFE[0] + (i * 5) % (SPARK_LIFE[1] - SPARK_LIFE[0] + 1)
        rad = math.radians(deg)
        dx, dy = math.cos(rad) * reach, math.sin(rad) * reach * 0.45
        cross.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life // 2, 1, 'in'), (st + life, 0, 'hold')])
        cross.k(k, 'x', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dx, 'hold')])
        cross.k(k, 'y', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dy + (fall if dy > 0 else fall * 0.3), 'hold')])
        cross.k(k + 'r', 'rotation', [(0, rad, 'hold')])
        cross.k(k + 'r', 'scaleX', [(0, 1.3, 'hold'), (st, 1.3, 'in'), (st + life, 0.3, 'hold')])
        cross.k(k + 'r', 'scaleY', [(0, 1, 'hold'), (st, 1, 'in'), (st + life, 0.4, 'hold')])
    # the burst node itself stays opaque through the fades its children make; it goes back to 0 with the last of them
    cross.k('burst', 'opacity', [(0, 0, 'hold'), (fl - 1, 1, 'hold'), (c['dur'] - 1, 0, 'hold')])

    # ---------------------------------------------------------------- the Track layer: the head follows `pos`
    TK = 'Track'
    # A blend state mixes each pose onto the value already there (x = x * (1 - w) + key * w, pose by pose), so on its own it
    # drifts: at pos 50 the head crept from x 200 to 264 over a few frames. The Zero layer, applied first, puts the head
    # back at x 0 every frame, so the blend's result is exactly 4 * pos.
    z = Anim(d, 'zero', 1, 'Zero'); z.hold('head', 'x', 0)
    t0 = Anim(d, 'track_0', 1, TK); t0.hold('head', 'x', 0)
    t1 = Anim(d, 'track_100', 1, TK); t1.hold('head', 'x', W)
    if sim:
        a, b = sim
        ts = Anim(d, 'track_sim', 36, TK); ts.k('head', 'x', [(0, a * W / 100.0, 'oc'), (36, b * W / 100.0, 'hold')])

    # ---------------------------------------------------------------- the state machine
    L.append('<StateMachine name="Bar" id="%s">' % sm)
    if not probe:
        L.append('  <StateMachineNumber name="pos" value="%s" id="%s"/>' % (fmt(pos), d.id('in:pos')))
        L.append('  <StateMachineTrigger name="gain" id="%s"/>' % d.id('in:gain'))
        L.append('  <StateMachineTrigger name="cross" id="%s"/>' % d.id('in:cross'))

    def vm_bind(kind, prop):
        return ('<BindableProperty%s><DataBindContext sourcePathIds="%s-%s" propertyKey="%d"/></BindableProperty%s>'
                % (kind, d.id('vm'), d.id('vm:' + prop), {'Number': 636, 'Trigger': 686}[kind], kind))
    # Zero, then Track: the head's x is reset, then set from `pos`, before the FX layer draws on it
    L.append('  <StateMachineLayer name="Zero" id="%s">' % d.id('layer:zero'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="800" y="-200" id="%s"/>' % (d.id('st:anyZ'), d.id('st:exitZ')))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entryZ'), d.id('st:zero')))
    L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:zero'), d.id('st:zero')))
    L.append('  </StateMachineLayer>')
    L.append('  <StateMachineLayer name="Track" id="%s">' % d.id('layer:track'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="800" y="-200" id="%s"/>' % (d.id('st:anyT'), d.id('st:exitT')))
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entryT'), d.id('st:track')))
    if sim:
        L.append('    <AnimationState x="300" y="0" animationId="%s" id="%s"/>' % (d.id('anim:track_sim'), d.id('st:track')))
    elif probe:
        L.append('    <BlendState1DViewModel x="300" y="0" id="%s">' % d.id('st:track'))
        L.append('      ' + vm_bind('Number', 'pos'))
        L.append('      <BlendAnimation1D animationId="%s" value="0"/>' % d.id('anim:track_0'))
        L.append('      <BlendAnimation1D animationId="%s" value="100"/>' % d.id('anim:track_100'))
        L.append('    </BlendState1DViewModel>')
    else:
        L.append('    <BlendState1DInput x="300" y="0" inputId="%s" id="%s">' % (d.id('in:pos'), d.id('st:track')))
        L.append('      <BlendAnimation1D animationId="%s" value="0"/>' % d.id('anim:track_0'))
        L.append('      <BlendAnimation1D animationId="%s" value="100"/>' % d.id('anim:track_100'))
        L.append('    </BlendState1DInput>')
    L.append('  </StateMachineLayer>')

    L.append('  <StateMachineLayer name="FX" id="%s">' % d.id('layer:fx'))
    L.append('    <AnyState x="0" y="-200" id="%s"/><ExitState x="1100" y="-200" id="%s"/>' % (d.id('st:any'), d.id('st:exit')))
    first = {'gain': 'gain_a', 'gain_cross': 'gain_a', 'cross': 'cross', None: 'idle'}[preview]
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def trig(to, inp, ms=0):
        if probe:
            return ('      <StateTransition stateToId="%s"%s enableEarlyExit="true"><TransitionViewModelCondition opValue="equal">'
                    '<TransitionPropertyViewModelComparator>%s</TransitionPropertyViewModelComparator><TransitionValueTriggerComparator/>'
                    '</TransitionViewModelCondition></StateTransition>' % (d.id('st:' + to), (' duration="%d"' % ms) if ms else '', vm_bind('Trigger', inp)))
        return ('      <StateTransition stateToId="%s"%s enableEarlyExit="true"><TransitionTriggerCondition inputId="%s"/></StateTransition>'
                % (d.id('st:' + to), (' duration="%d"' % ms) if ms else '', d.id('in:' + inp)))

    def from_rest():
        # cross is listed first: fired on the same frame as gain, it wins
        return [trig('cross', 'cross'), trig('gain_a', 'gain')]

    done = '      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest')
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        L.extend(from_rest())
    L.append('    </AnimationState>')
    for st, other, y in (('gain_a', 'gain_b', -120), ('gain_b', 'gain_a', 120)):
        L.append('    <AnimationState x="550" y="%d" animationId="%s" reset="true" id="%s">' % (y, d.id('anim:gain'), d.id('st:' + st)))
        if not preview:
            L.append(trig('cross', 'cross', 150))
            L.append(trig(other, 'gain', 80))
        if preview == 'gain_cross' and st == 'gain_a':
            # captures only: cross fired 100 ms after gain
            L.append('      <StateTransition stateToId="%s" duration="150" enableExitTime="true" exitTime="100"/>' % d.id('st:cross'))
        L.append(done)
        L.append('    </AnimationState>')
    L.append('    <AnimationState x="850" y="0" animationId="%s" reset="true" id="%s">' % (d.id('anim:cross'), d.id('st:cross')))
    L.append(done)
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="1100" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
    if not preview:
        L.extend(from_rest())
    L.append('    </AnimationState>')
    L.append('  </StateMachineLayer>')
    L.append('</StateMachine>')
    write_anims(d, L)
    L.append('</Artboard>')
    if probe:
        L.append('<ViewModel defaultInstanceId="%s" name="Bar" id="%s">' % (d.id('vmi'), d.id('vm')))
        L.append('  <ViewModelPropertyNumber name="pos" id="%s"/>' % d.id('vm:pos'))
        L.append('  <ViewModelPropertyTrigger name="gain" id="%s"/>' % d.id('vm:gain'))
        L.append('  <ViewModelPropertyTrigger name="cross" id="%s"/>' % d.id('vm:cross'))
        L.append('  <ViewModelInstance exports="true" name="Default" id="%s">' % d.id('vmi'))
        L.append('    <ViewModelInstanceNumber propertyValue="%s" viewModelPropertyId="%s"/>' % (fmt(pos), d.id('vm:pos')))
        L.append('    <ViewModelInstanceTrigger viewModelPropertyId="%s"/>' % d.id('vm:gain'))
        L.append('    <ViewModelInstanceTrigger viewModelPropertyId="%s"/>' % d.id('vm:cross'))
        L.append('  </ViewModelInstance>')
        L.append('</ViewModel>')
    L.append('</Rive>')
    return '\n'.join(L) + '\n'


def write_project(out, **kw):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(build(**kw))
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: xpbar\noutput:\n  dir: build\n')
    if not kw.get('preview') and not kw.get('sim') and not kw.get('probe'):
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


# ------------------------------------------------------------------------------------------------------------------
# the contact sheet
# ------------------------------------------------------------------------------------------------------------------
ZOOM = 3
BG = (0x0b, 0x0b, 0x18)


def capture(tmp, name, frames, **kw):
    """frames of one preview copy at ZOOM x, true alpha from a black and a white capture: {frame: RGBA image}"""
    import numpy as np
    from PIL import Image
    caps = {}
    for bg, argb in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
        proj = os.path.join(tmp, name + bg)
        write_project(proj, backdrop=argb, zoom=ZOOM, **kw)
        cmds = []
        at = 0
        for fr in frames:
            if fr > at:
                cmds.append('advance %d' % (fr - at)); at = fr
            cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % fr).replace('\\', '/'))
        cmds.append('quit')
        r = subprocess.run([rive_exe(), proj, '--commands'], input='\n'.join(cmds) + '\n', capture_output=True, text=True)
        if r.returncode or 'err ' in r.stdout:
            print(r.stdout, r.stderr); raise SystemExit('capture failed: ' + name)
        caps[bg] = proj
    out = {}
    for fr in frames:
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.clip(k / np.maximum(a, 1e-3)[..., None], 0, 255)
        out[fr] = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA')
    return out


def fill_pct(fr, sim, pos):
    if not sim:
        return pos
    a, b = sim
    k = min(1.0, fr / 36.0)
    return min(100.0, a + (b - a) * (1 - (1 - k) ** 3))


def standin(pct, zoom):
    """the header's dark ground with the bar: track rgba(255,255,255,.07), gold fill to pct%"""
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', (W * zoom, H * zoom), BG + (255,))
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0))
    dr = ImageDraw.Draw(ov)
    y0, y1 = (CY - 1.5) * zoom, (CY + 1.5) * zoom - 1
    dr.rounded_rectangle((0, y0, W * zoom - 1, y1), radius=zoom, fill=(255, 255, 255, 18))
    im.alpha_composite(ov)
    if pct > 0:
        dr2 = ImageDraw.Draw(im)
        dr2.rounded_rectangle((0, y0, max(2, pct / 100.0 * W * zoom) - 1, y1), radius=zoom, fill=(0xf5, 0xb8, 0x42, 255))
    return im


def sheet(path):
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    tmp = tempfile.mkdtemp(prefix='xpbar_prev_')
    gf = [0, 2, 5, 10, 16, 24, 32, 40, 48]
    cf = [0, 6, 12, 18, 22, 25, 30, 40, 50, 60]
    rows = [
        ('gain, pos 12 -> 38 (app tween simulated)', dict(preview='gain', sim=(12, 38)), gf),
        ('gain, pos 55 -> 93', dict(preview='gain', sim=(55, 93)), gf),
        ('gain, pos held at 70 by the blend state (the real Track layer)', dict(preview='gain', pos=70), [1, 5, 20]),
        ('gain, pos held at 0 / 100 (blend ends)', dict(preview='gain', pos=0), [5]),
        ('', dict(preview='gain', pos=100), [5]),
        ('cross alone, fill 82 -> 112 (fill full at ~f9)', dict(preview='cross', sim=(82, 112)), cf),
        ('gain, then cross 100 ms later, fill 0 -> 100 (worst case: fill reaches 100 only at f36)', dict(preview='gain_cross', sim=(0, 100)), [0, 4, 6, 10, 16, 22, 28, 34, 40, 50, 60, 66]),
    ]
    font = ImageFont.load_default(size=14)
    blocks = []
    report = []
    for title, kw, frames in rows:
        name = 'r%d' % len(blocks)
        caps = capture(tmp, name, frames, **kw)
        tiles = []
        for fr in frames:
            pct = fill_pct(fr, kw.get('sim'), kw.get('pos', 0.0))
            base = standin(pct, ZOOM)
            base.alpha_composite(caps[fr])
            tiles.append((fr, pct, base))
            alpha = np.asarray(caps[fr])[..., 3]
            report.append('%-12s f%-3d max alpha %3d' % (name, fr, alpha.max()))
        blocks.append((title, tiles))
    # last frames must be empty
    lw = W * ZOOM
    pad = 8
    hdr = 20
    total_h = 0
    for title, tiles in blocks:
        total_h += (hdr if title else 0) + len(tiles) * 0 + ((len(tiles) + 1) // 2) * (H * ZOOM + 16)
    # real size strip at the end
    real_rows = [blocks[0], blocks[5]]
    total_h += hdr + sum((H + 14) * ((len(t) + 3) // 4) for _, t in real_rows) + 40
    im = Image.new('RGB', (2 * lw + 3 * pad, total_h + pad), (0x20, 0x20, 0x34))
    dr = ImageDraw.Draw(im)
    y = pad
    for title, tiles in blocks:
        if title:
            dr.text((pad, y + 2), title, fill=(230, 230, 240), font=font); y += hdr
        for i, (fr, pct, tile) in enumerate(tiles):
            x = pad + (i % 2) * (lw + pad)
            im.paste(tile.convert('RGB'), (x, y + 14))
            dr.text((x + 2, y), 'f%d  (%.2f s)  fill %.0f%%' % (fr, fr / 60.0, pct), fill=(170, 170, 190), font=font)
            if i % 2 == 1 or i == len(tiles) - 1:
                y += H * ZOOM + 16
    dr.text((pad, y + 2), 'real size (1x): gain 12 -> 38, then cross 82 -> 112', fill=(230, 230, 240), font=font); y += hdr
    for title, tiles in real_rows:
        for i, (fr, pct, tile) in enumerate(tiles):
            x = pad + (i % 4) * (W + 16)
            small = tile.resize((W, H), Image.LANCZOS)
            im.paste(small.convert('RGB'), (x, y + 12))
            dr.text((x, y), 'f%d' % fr, fill=(170, 170, 190), font=font)
            if i % 4 == 3 or i == len(tiles) - 1:
                y += H + 14
    im = im.crop((0, 0, im.width, y + pad))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('\n'.join(report))
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', choices=['gain', 'cross', 'gain_cross'], help='a state to enter on load (a copy for CLI captures)')
    ap.add_argument('--pos', type=float, default=0.0, help='the start value of `pos` (captures)')
    ap.add_argument('--sim', help='captures: a:b, the Track layer plays the app tween from a%% to b%% instead of the blend')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/xpbar/rig)')
    ap.add_argument('--sheet', help='write a contact sheet to this png')
    ap.add_argument('--probe', action='store_true', help='a test copy driven by a view model (see build()); never ship it')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet); return
    sim = tuple(float(v) for v in a.sim.split(':')) if a.sim else None
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'xpbar', 'rig')
    print('wrote', write_project(out, preview=a.preview, pos=a.pos, sim=sim, probe=a.probe))


if __name__ == '__main__':
    main()
