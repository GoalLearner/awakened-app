"""Writes the `ob_mark` rig (onboarding beat 0: one tap on the mark opens the Gate) as an RML project for the Rive CLI,
the same scripted route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every timing,
colour and size is a number in the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_ob_mark.py                       -> assets/rive-src/ob_mark/rig/
    py -3.12 tools/rive/build_ob_mark.py --preview --out <dir>
        a copy whose state machine plays the opening on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_ob_mark.py --sheet <png>
        captures the preview copy headless (over black) and writes a contact sheet on the onboarding's night colour

Then, in the rig folder:  rive . --verify   /   rive . --publish

ob_mark  (artboard 390 x 844, transparent, 60 fps; the app lays it over the whole screen, Fit.Contain, centred, so the
          artboard centre (195, 422) is the mark's centre. It plays OVER the app's own mark and its CSS cracks)
  state machine "Gate"
  trigger  open      play once
  events   split     frame 33 (0.55 s): the app splits the dark here
           settled   frame 100 (1.67 s): everything is at alpha 0
  The entry state draws nothing. 0-0.55 s: gold motes are drawn in to the mark from all sides while a thin ring tightens
  onto it (the charge). At the split: a hot white-gold flash at the mark, eight jagged lines of light race from the
  mark to the screen's edges in 0.3 s and fade, a tall beam flares along the centre seam (x = 195) and fades, a thin
  shock ring runs out; then embers drift up for about a second and fade.

No Feather anywhere: the web runtime the app ships does not soften Feather. Soft parts are radial gradients that fade to
clear by themselves (soft_oval / soft_ring), or nested strokes (narrow and dense inside, wide and faint outside).
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402

W, H = 390, 844
CX, CY = W / 2.0, H / 2.0
GOLD, CORE, HOT = 'F5B842', 'FFF4D6', 'FFFFFF'
SPLIT = 33                    # the `split` event: the dark splits, the flash and the lines of light
END = 100                     # the `settled` frame
MOTES = 16                    # gold motes drawn in during the charge
EMBERS = 14                   # embers drifting up after the split
BOLT_ANGLES = [-161, -117, -58, -17, 27, 116, 157]   # degrees, y down: never straight up or down (the beam is there)
BOLT_RUN = 18                 # frames for a line of light to reach the edge
RING_R = 52                   # the charge ring's radius at rest (the app's mark is ~88 px across)


def stops_xml(stops):
    return ''.join('<GradientStop colorValue="%s" position="%s" name="s%d"/>' % (c, fmt(p), i) for i, (c, p) in enumerate(stops))


def fill(L, pad, argb):
    L.append('%s<Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, argb))


def soft_oval(L, pad, name, w, h, stops, x=0, y=0):
    """a soft additive glow w x h: a round radial gradient whose last stop is clear, squashed on a node"""
    L.append('%s<Node x="%s" y="%s" scaleX="%s" scaleY="1" name="%s">' % (pad, fmt(x), fmt(y), fmt(w / float(h)), name))
    L.append('%s  <Shape name="s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, fmt(h), fmt(h), fmt(h / 2.0), stops_xml(stops)))
    L.append('%s</Node>' % pad)


def soft_ring(L, pad, name, r, width, argb):
    """a soft band of radius r fading to clear `width` either side"""
    ro = float(r + width)
    clear = '00' + argb[2:]
    L.append('%s<Shape name="%s"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (pad, name, fmt(2 * ro), fmt(2 * ro), fmt(ro),
                stops_xml([(clear, 0), (clear, (r - width) / ro), (argb, r / ro), (clear, 1)])))


def edge_reach(deg):
    """distance from the centre to the artboard's edge along a direction (y down), a little past it"""
    a = math.radians(deg)
    ux, uy = math.cos(a), math.sin(a)
    tx = (W / 2.0) / abs(ux) if abs(ux) > 1e-6 else 1e9
    ty = (H / 2.0) / abs(uy) if abs(uy) > 1e-6 else 1e9
    return min(tx, ty) * 1.04


def bolt_points(deg, length, seed, start=30):
    """a jagged line from `start` out to `length` along deg: short segments, each kinked to one side"""
    a = math.radians(deg)
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    # irregular steps along the line and irregular kinks, from a small fixed hash (so a rebuild draws the same bolt)
    h = lambda i, m: ((i * 2654435761 + seed * 40503 + m * 977) >> 7) % 1000 / 1000.0
    ts, t = [0.0], 0.0
    while True:
        t += 0.07 + 0.12 * h(len(ts), 1)
        if t >= 1: break
        ts.append(t)
    ts.append(1.0)
    pts, drift = [], 0.0
    for i, t in enumerate(ts):
        r = start + (length - start) * t
        if 0 < i < len(ts) - 1:
            drift = drift * 0.35 + (h(i, 2) - 0.5) * (10 + 16 * t)
        else:
            drift = 0.0 if i == 0 else drift * 0.5
        pts.append((ux * r + px * drift, uy * r + py * drift))
    return pts


def branch_points(deg, length, seed, base_pts):
    """a short fork off the line's third kink, 30 degrees off its direction"""
    bx, by = base_pts[min(3, len(base_pts) - 2)]
    turn = 32 if seed % 2 else -32
    a = math.radians(deg + turn)
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    L = length * 0.3
    pts = [(bx, by)]
    for i in range(1, 5):
        t = i / 4.0
        side = 0 if i == 4 else (1 if (i + seed) % 2 else -1) * 4
        pts.append((bx + ux * L * t + px * side, by + uy * L * t + py * side))
    return pts


def build(preview=False, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="ob_mark" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="split" id="%s"/>' % d.id('ev:split'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', CX, CY)
    Q = P + '  '
    # draw order: the first declared paints on top

    # the flash at the mark: a crisp four-point star over a soft white-gold bloom
    node_open(d, L, Q, 'flash', 0, 0, opacity=0, sx=0.3, sy=0.3)
    L.append('%s  <Shape name="star"><Star width="150" height="150" points="4" innerRadius="0.1" name="p"/>' % Q); fill(L, Q + '    ', 'FF' + HOT); L.append('%s  </Shape>' % Q)
    L.append('%s  <Shape name="starEdge"><Star width="180" height="180" points="4" innerRadius="0.12" name="p"/>' % Q); fill(L, Q + '    ', 'AA' + GOLD); L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    node_open(d, L, Q, 'bloom', 0, 0, opacity=0, sx=0.4, sy=0.4)
    soft_oval(L, Q + '  ', 'b', 260, 260, [('FF' + HOT, 0), ('CC' + CORE, 0.18), ('66' + GOLD, 0.45), ('1A' + GOLD, 0.75), ('00' + GOLD, 1)])
    L.append('%s</Node>' % Q)

    # embers drifting up after the split
    for i in range(EMBERS):
        k = 'ember%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        node_open(d, L, Q + '  ', k + 's', 0, 0)
        S = Q + '    '
        sz = 2.6 + 1.8 * ((i * 5) % 4) / 3.0
        soft_oval(L, S, 'h', sz * 7, sz * 7, [('70' + GOLD, 0), ('22' + GOLD, 0.5), ('00' + GOLD, 1)])
        L.append('%s<Shape name="dot"><Ellipse width="%s" height="%s" name="e"/>' % (S, fmt(sz), fmt(sz))); fill(L, S + '  ', 'FF' + (CORE if i % 3 == 0 else GOLD)); L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (Q + '  ')); L.append('%s</Node>' % Q)

    # the motes drawn in during the charge
    for i in range(MOTES):
        k = 'mote%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        S = Q + '  '
        sz = 2.0 + 1.2 * ((i * 3) % 4) / 3.0
        soft_oval(L, S, 'h', sz * 6, sz * 6, [('66' + GOLD, 0), ('1E' + GOLD, 0.5), ('00' + GOLD, 1)])
        L.append('%s<Shape name="dot"><Ellipse width="%s" height="%s" name="e"/>' % (S, fmt(sz), fmt(sz))); fill(L, S + '  ', 'FF' + (HOT if i % 4 == 0 else CORE)); L.append('%s</Shape>' % S)
        L.append('%s</Node>' % Q)

    # the lines of light: each a jagged path (and one fork) drawn on with a trim; three nested strokes, no feather
    node_open(d, L, Q, 'bolts', 0, 0, opacity=0)
    for j, deg in enumerate(BOLT_ANGLES):
        length = edge_reach(deg)
        main = bolt_points(deg, length, j)
        fork = branch_points(deg, length, j, main)
        for part, pts in (('m', main), ('f', fork)):
            L.append('%s  <Shape name="bolt%d%s">' % (Q, j, part)); poly_path(L, Q + '    ', pts, closed=False)
            for s, (th, argb) in enumerate(((1.4 if part == 'm' else 1.0, 'FF' + HOT), (3.2 if part == 'm' else 2.2, 'B0' + GOLD), (9 if part == 'm' else 6, '26' + GOLD))):
                tid = 'bt%d%s%d' % (j, part, s)
                L.append('%s    <Stroke thickness="%s" cap="round" join="round" name="s%d"><SolidColor colorValue="%s" name="c"/>'
                         '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, fmt(th), s, argb, d.id(tid)))
                d.rest(tid, 'end', 0.0)
            L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)

    # the shock ring running out from the split: thin, constant width as it grows
    node_open(d, L, Q, 'shock', 0, 0, opacity=0, sx=0.6, sy=0.6)
    L.append('%s  <Shape name="r"><Ellipse width="120" height="120" name="e"/><Stroke thickness="1.6" transformAffectsStroke="false" name="s">'
             '<SolidColor colorValue="FF%s" name="c"/></Stroke></Shape>' % (Q, CORE))
    L.append('%s</Node>' % Q)

    # the charge ring tightening onto the mark: a crisp thin line inside a soft band
    node_open(d, L, Q, 'charge', 0, 0, opacity=0, sx=2.2, sy=2.2)
    L.append('%s  <Shape name="line"><Ellipse width="%d" height="%d" name="e"/><Stroke thickness="1.2" transformAffectsStroke="false" name="s">'
             '<SolidColor colorValue="FF%s" name="c"/></Stroke></Shape>' % (Q, 2 * RING_R, 2 * RING_R, CORE))
    soft_ring(L, Q + '  ', 'band', RING_R, 9, '80' + GOLD)
    L.append('%s</Node>' % Q)

    # the beam along the seam: a narrow bright core inside a wider soft column, both fading at top and bottom
    node_open(d, L, Q, 'beam', 0, 0, opacity=0, sx=0.15, sy=1)
    soft_oval(L, Q + '  ', 'wide', 90, H * 1.1, [('66' + GOLD, 0), ('30' + GOLD, 0.45), ('10' + GOLD, 0.75), ('00' + GOLD, 1)])
    soft_oval(L, Q + '  ', 'core', 14, H * 1.04, [('FF' + HOT, 0), ('C0' + CORE, 0.5), ('40' + GOLD, 0.8), ('00' + GOLD, 1)])
    L.append('%s</Node>' % Q)

    L.append('%s</Node>' % P)
    if backdrop:
        L.append('%s<Shape x="%s" y="%s" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, fmt(CX), fmt(CY), W, H))
        fill(L, P + '  ', backdrop); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- animations
    LY = 'Gate'
    hidden = [('flash', 'opacity', 0), ('bloom', 'opacity', 0), ('bolts', 'opacity', 0), ('shock', 'opacity', 0),
              ('charge', 'opacity', 0), ('beam', 'opacity', 0)] + \
             [('mote%d' % i, 'opacity', 0) for i in range(MOTES)] + [('ember%d' % i, 'opacity', 0) for i in range(EMBERS)]
    idle = Anim(d, 'idle', 1, LY)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)

    a = Anim(d, 'open', END, LY)
    S = SPLIT
    # the charge: motes drawn in (ease in, so they speed up into the mark), the ring tightening
    for i in range(MOTES):
        k = 'mote%d' % i
        ang = math.radians(360.0 * i / MOTES + 11 * ((i * 7) % 3))
        dist = 120 + 150 * ((i * 5) % 7) / 6.0
        x0, y0 = math.cos(ang) * dist, math.sin(ang) * dist
        st = 0 + (i * 3) % 12
        en = S - 2 - (i % 3)
        a.k(k, 'x', [(0, x0, 'hold'), (st, x0, 'in'), (en, math.cos(ang) * 30, 'hold')])
        a.k(k, 'y', [(0, y0, 'hold'), (st, y0, 'in'), (en, math.sin(ang) * 30, 'hold')])
        a.k(k, 'opacity', [(0, 0, 'hold'), (st, 0, 'out'), (st + 6, 0.95, 'hold'), (en - 3, 0.95, 'in'), (en, 0, 'hold')])
    a.k('charge', 'opacity', [(0, 0, 'hold'), (2, 0, 'out'), (12, 0.85, 'hold'), (S - 4, 1, 'in'), (S, 0, 'hold')])
    a.k('charge', 'scaleX', [(0, 2.2, 'hold'), (2, 2.2, 'in'), (S, 0.62, 'hold')])
    a.k('charge', 'scaleY', [(0, 2.2, 'hold'), (2, 2.2, 'in'), (S, 0.62, 'hold')])
    # the split: flash, bloom, shock ring
    a.k('flash', 'opacity', [(0, 0, 'hold'), (S - 1, 0, 'out'), (S + 1, 1, 'hold'), (S + 4, 1, 'in'), (S + 16, 0, 'hold')])
    a.k('flash', 'scaleX', [(0, 0.3, 'hold'), (S - 1, 0.3, 'out'), (S + 3, 1.0, 'io'), (S + 16, 0.35, 'hold')])
    a.k('flash', 'scaleY', [(0, 0.3, 'hold'), (S - 1, 0.3, 'out'), (S + 3, 1.0, 'io'), (S + 16, 0.35, 'hold')])
    a.k('bloom', 'opacity', [(0, 0, 'hold'), (S - 2, 0, 'out'), (S + 2, 1, 'hold'), (S + 6, 0.85, 'in'), (S + 30, 0, 'hold')])
    a.k('bloom', 'scaleX', [(0, 0.4, 'hold'), (S - 2, 0.4, 'out'), (S + 8, 1.5, 'hold'), (S + 34, 2.1, 'hold')])
    a.k('bloom', 'scaleY', [(0, 0.4, 'hold'), (S - 2, 0.4, 'out'), (S + 8, 1.5, 'hold'), (S + 34, 2.1, 'hold')])
    a.k('shock', 'opacity', [(0, 0, 'hold'), (S, 0.9, 'in'), (S + 30, 0, 'hold')])
    a.k('shock', 'scaleX', [(0, 0.6, 'hold'), (S, 0.6, 'out'), (S + 30, 4.4, 'hold')])
    a.k('shock', 'scaleY', [(0, 0.6, 'hold'), (S, 0.6, 'out'), (S + 30, 4.4, 'hold')])
    # the lines of light race out, hold a beat, fade
    a.k('bolts', 'opacity', [(0, 0, 'hold'), (S, 1, 'hold'), (S + BOLT_RUN + 2, 1, 'in'), (S + BOLT_RUN + 22, 0, 'hold')])
    for j in range(len(BOLT_ANGLES)):
        st = S + (j * 3) % 4
        for part in ('m', 'f'):
            for s in range(3):
                tid = 'bt%d%s%d' % (j, part, s)
                if part == 'm':
                    a.k(tid, 'end', [(0, 0, 'hold'), (st, 0, 'out'), (st + BOLT_RUN, 1, 'hold')])
                else:
                    fs = st + int(BOLT_RUN * 0.35)
                    a.k(tid, 'end', [(0, 0, 'hold'), (fs, 0, 'out'), (fs + 10, 1, 'hold')])
    # the beam: opens narrow, flares wide while it fades
    a.k('beam', 'opacity', [(0, 0, 'hold'), (S, 0, 'out'), (S + 4, 1, 'hold'), (S + 12, 0.9, 'in'), (S + 46, 0, 'hold')])
    a.k('beam', 'scaleX', [(0, 0.15, 'hold'), (S, 0.15, 'out'), (S + 8, 1.0, 'out'), (S + 46, 2.4, 'hold')])
    # embers: rise from around the mark, sway a little, fade by the end
    for i in range(EMBERS):
        k = 'ember%d' % i
        x0 = -120 + 240 * ((i * 5) % EMBERS) / float(EMBERS - 1)
        y0 = -30 + 70 * ((i * 5) % 6) / 5.0
        st = S + 4 + (i * 4) % 22
        life = END - 2 - st if END - 2 - st < 56 else 56
        rise = 120 + 110 * ((i * 3) % 5) / 4.0
        sway = (1 if i % 2 else -1) * (8 + 6 * ((i * 11) % 3))
        a.k(k, 'x', [(0, x0, 'hold'), (st, x0, 'io'), (st + life, x0 + sway, 'hold')])
        a.k(k, 'y', [(0, y0, 'hold'), (st, y0, 'out'), (st + life, y0 - rise, 'hold')])
        a.k(k, 'opacity', [(0, 0, 'hold'), (st, 0, 'out'), (st + 8, 0.9, 'hold'), (st + life // 2, 0.8, 'in'), (st + life, 0, 'hold')])
        a.k(k + 's', 'scaleX', [(0, 1, 'hold'), (st, 1, 'in'), (st + life, 0.5, 'hold')])
        a.k(k + 's', 'scaleY', [(0, 1, 'hold'), (st, 1, 'in'), (st + life, 0.5, 'hold')])
    # the last frame: everything at alpha 0
    for key, prop, v in hidden:
        trk = a.tracks.get((key, prop, 'double'))
        assert trk and trk[-1][1] == 0 and trk[-1][0] <= END, (key, trk and trk[-1])
    a.callback('ev:split', S)
    rs = Anim(d, 'rest', 1, LY)
    for key, prop, v in hidden:
        rs.hold(key, prop, v)

    L.append('<StateMachine name="Gate" id="%s">' % sm)
    L.append('  <StateMachineTrigger name="open" id="%s"/>' % d.id('in:open'))
    L.append('  <StateMachineLayer name="Gate" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = 'open' if preview else 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))
    go = '      <StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/></StateTransition>' % (d.id('st:open'), d.id('in:open'))
    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        L.append(go)
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="550" y="0" animationId="%s" id="%s">' % (d.id('anim:open'), d.id('st:open')))
    L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest'))
    L.append('    </AnimationState>')
    L.append('    <AnimationState x="850" y="0" animationId="%s" id="%s">' % (d.id('anim:rest'), d.id('st:rest')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
    if not preview:
        L.append(go)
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
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: ob_mark\noutput:\n  dir: build\n')
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


def sheet(path, frames=(0, 10, 20, 30, 34, 38, 44, 52, 60, 70, 80, 90, 99)):
    """CLI captures of the preview copy over black, laid on the onboarding's night colour with a stand-in mark"""
    from PIL import Image, ImageDraw, ImageFont
    tmp = tempfile.mkdtemp(prefix='ob_mark_prev_')
    proj = os.path.join(tmp, 'p')
    write_project(proj, True, 'FF000000')
    cmds, at = [], 0
    for f in frames:
        if f > at: cmds.append('advance %d' % (f - at)); at = f
        cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % f).replace('\\', '/'))
    cmds.append('quit')
    r = subprocess.run([rive_exe(), proj, '--commands'], input='\n'.join(cmds) + '\n', capture_output=True, text=True)
    if r.returncode:
        print(r.stdout, r.stderr); raise SystemExit('capture failed')
    cw, ch = 195, 422
    per = 7
    rows = (len(frames) + per - 1) // per
    im = Image.new('RGB', (per * cw, rows * (ch + 18)), (7, 7, 26))
    dr = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=13)
    for n, f in enumerate(frames):
        x, y = (n % per) * cw, (n // per) * (ch + 18)
        fr = Image.open(os.path.join(proj, 'f%03d.png' % f)).convert('RGB').resize((cw, ch), Image.LANCZOS)
        # additive over black -> lighten onto the night colour
        base = Image.new('RGB', (cw, ch), (7, 7, 26))
        from PIL import ImageChops
        im.paste(ImageChops.lighter(base, fr), (x, y + 18))
        dr.text((x + 4, y + 2), 'f%d%s' % (f, ' SPLIT' if f == SPLIT else ''), fill=(200, 200, 220), font=font)
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', action='store_true', help='a copy that plays the opening on load (for CLI captures)')
    ap.add_argument('--bg', help='with --preview: an opaque ARGB backdrop, e.g. FF000000')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/ob_mark/rig)')
    ap.add_argument('--sheet', help='write a contact sheet to this png')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet); return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'ob_mark', 'rig')
    print('wrote', write_project(out, a.preview, a.bg))


if __name__ == '__main__':
    main()
