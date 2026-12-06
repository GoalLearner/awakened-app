"""Writes the `strike` rig (the daily STRIKE tap on the Hunts tab) as an RML project for the Rive CLI, the same scripted
route as the reward rigs (build_reward_rigs.py, whose Doc / Anim / writers it reuses): every timing, colour and size is a
number in the tables below, so a change is a number tweak and a re-run.

    py -3.12 tools/rive/build_strike.py                          -> assets/rive-src/strike/rig/
    py -3.12 tools/rive/build_strike.py --preview strike_1 --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_strike.py --sheet <png>
        builds both preview copies in a temp folder, captures every other frame headless and writes a contact sheet

Then, in the rig folder:  rive . --verify   (publishing is the lead's step)

strike  (artboard 400 x 400, transparent; the boss's round portrait plate, ~120 px across, sits under it at the centre)
  state machine "Strike"
  trigger  strike    play once
  number   tier      0 = a normal strike, 1 = the strike that completes the day's 100 XP (bigger, brighter, a second
                     shock ring, more sparks)
  events   hit       the contact frame (frame 8 at 60 fps): the app's haptic
           settled   the end (36 frames = 0.6 s for tier 0, 44 frames = 0.73 s for tier 1): everything is at alpha 0
  The entry state draws nothing. A slash crosses the plate from upper right to lower left, the plate cracks, a thin shock
  ring and sparks fly; everything has faded out by the last frame, so the HTML plate is all that remains.
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402

W = H = 400
GOLD, CORE, MID, HOT = 'F5B842', 'FFF4D6', 'FFD98A', 'FFFFFF'
HIT = 8                                       # the contact frame (the `hit` event)
SLASH_LEN = 300                               # the blade's length along its path, in artboard units
SLASH_ROT = math.radians(135)                 # local +x points from upper right to lower left
SAG = 26                                      # how far the blade bows
MAX_SPARKS = 14
CRACK_ANGLES = [-148, -62, 22, 104, 168]      # degrees, y down; tier 0 uses the first four
TIER = {
    # dur: frames; wipe: blade sweep (from, to); scale: blade size; glow: blade glow alpha; flash: impact star size;
    # ring: (end scale, life); ring2: second ring (delay, end scale, life) or None; sparks: count; reach: spark distance
    0: dict(dur=36, wipe=(1, HIT), scale=1.0, glow=0.55, flash=0.85, ring=(2.0, 20), ring2=None, sparks=8,
            reach=(62, 104), crack=(0.8, 4), spark_size=1.0),
    1: dict(dur=44, wipe=(1, HIT), scale=1.16, glow=0.85, flash=1.25, ring=(2.5, 24), ring2=(5, 2.8, 24), sparks=14,
            reach=(84, 150), crack=(1.0, 5), spark_size=1.25),
}


def crescent(sag_out, sag_in, hl, n=28, off=0.0):
    """a blade: two arcs between the same ends, bowing toward -y; returns a closed polygon"""
    top = [(-hl + 2 * hl * i / n, -sag_out * (1 - ((-hl + 2 * hl * i / n) / hl) ** 2) + off) for i in range(n + 1)]
    bot = [(-hl + 2 * hl * i / n, -sag_in * (1 - ((-hl + 2 * hl * i / n) / hl) ** 2) + off) for i in range(n + 1)][::-1][1:-1]
    return top + bot


def arc_line(sag, hl, n=28, off=0.0):
    return [(-hl + 2 * hl * i / n, -sag * (1 - ((-hl + 2 * hl * i / n) / hl) ** 2) + off) for i in range(n + 1)]


def crack_points(deg, length, j):
    a = math.radians(deg)
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    pts = []
    for t, side in ((0.12, 0), (0.42, 1), (0.7, -1), (1.0, 0.6)):
        jit = side * (5 + 2 * (j % 3))
        pts.append((ux * length * t + px * jit, uy * length * t + py * jit))
    return pts


def fill(L, pad, rgba):
    L.append('%s<Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill>' % (pad, rgba))


def build(preview=None, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="strike" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="hit" id="%s"/>' % d.id('ev:hit'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', W / 2, H / 2)
    Q = P + '  '
    # draw order: the first declared paints on top
    # sparks
    for i in range(MAX_SPARKS):
        k = 'spark%d' % i
        node_open(d, L, Q, k, 0, 0, opacity=0)
        node_open(d, L, Q + '  ', k + 'g', 0, 0)
        node_open(d, L, Q + '    ', k + 'r', 0, 0)
        S = Q + '      '
        L.append('%s<Shape name="s">' % S)
        poly_path(L, S + '  ', [(-10, 0), (0, -2.6), (10, 0), (0, 2.6)])
        fill(L, S + '  ', 'FF' + (CORE if i % 3 == 0 else GOLD))
        L.append('%s</Shape>' % S)
        L.append('%s</Node>' % (Q + '    ')); L.append('%s</Node>' % (Q + '  ')); L.append('%s</Node>' % Q)
    # the impact star (a crisp four-point flash)
    node_open(d, L, Q, 'flash', 0, 0, opacity=0, sx=0.2, sy=0.2)
    L.append('%s  <Shape name="dot"><Ellipse width="16" height="16" name="e"/>' % Q); fill(L, Q + '    ', 'FFFFFFFF'); L.append('%s  </Shape>' % Q)
    L.append('%s  <Shape name="star"><Star width="84" height="84" points="4" innerRadius="0.14" name="p"/>' % Q); fill(L, Q + '    ', 'FF' + CORE); L.append('%s  </Shape>' % Q)
    L.append('%s  <Shape name="starEdge"><Star width="100" height="100" points="4" innerRadius="0.16" name="p"/>' % Q); fill(L, Q + '    ', 'DD' + GOLD); L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the cracks: jagged polylines from the centre, drawn on with a trim
    node_open(d, L, Q, 'cracks', 0, 0, opacity=0)
    for j, deg in enumerate(CRACK_ANGLES):
        length = 46 + 9 * ((j * 3) % 4)
        pts = crack_points(deg, length, j)
        L.append('%s  <Shape name="crack%d">' % (Q, j)); poly_path(L, Q + '    ', pts, closed=False)
        L.append('%s    <Stroke thickness="2" cap="round" join="miter" name="core"><SolidColor colorValue="FF%s" name="c"/>'
                 '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, HOT, d.id('crT%d' % j)))
        L.append('%s    <Stroke thickness="5" cap="round" join="miter" name="edge"><SolidColor colorValue="FF%s" name="c"/>'
                 '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, GOLD, d.id('crE%d' % j)))
        d.rest('crT%d' % j, 'end', 0.0); d.rest('crE%d' % j, 'end', 0.0)
        L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    # the slash: the blade (thick, thins out) and its afterimage line, both revealed and wiped by a moving clip
    hl = SLASH_LEN / 2.0
    off = SAG * 0.725                          # so the blade's middle passes through the plate's centre
    node_open(d, L, Q, 'slash', 0, 0, rot=SLASH_ROT)
    R = Q + '  '
    L.append('%s<ClippingShape sourceId="%s" name="clip"/>' % (R, d.id('wipeMask')))
    node_open(d, L, R, 'wipe', -3 * hl, 0)
    L.append('%s  <Shape name="wipeMask" id="%s"><Rectangle width="%s" height="240" name="r"/></Shape>' % (R, d.id('wipeMask'), fmt(4 * hl)))
    L.append('%s</Node>' % R)
    node_open(d, L, R, 'trail', 0, 0, opacity=0)
    L.append('%s  <Shape name="line">' % R); poly_path(L, R + '    ', arc_line(SAG * 0.725, hl * 0.97, off=off), closed=False)
    L.append('%s    <Stroke thickness="2" cap="round" name="s"><SolidColor colorValue="FF%s" name="c"/></Stroke></Shape>' % (R, CORE))
    L.append('%s</Node>' % R)
    node_open(d, L, R, 'blade', 0, 0, opacity=0)
    B = R + '  '
    L.append('%s<Shape name="hot">' % B); poly_path(L, B + '    ', crescent(SAG * 0.76, SAG * 0.69, hl * 0.86, off=off)); fill(L, B + '  ', 'FF' + HOT); L.append('%s</Shape>' % B)
    L.append('%s<Shape name="core">' % B); poly_path(L, B + '    ', crescent(SAG * 0.84, SAG * 0.6, hl * 0.93, off=off)); fill(L, B + '  ', 'FF' + CORE); L.append('%s</Shape>' % B)
    L.append('%s<Shape name="mid">' % B); poly_path(L, B + '    ', crescent(SAG * 0.93, SAG * 0.52, hl * 0.97, off=off)); fill(L, B + '  ', 'FF' + MID); L.append('%s</Shape>' % B)
    L.append('%s<Shape name="edge">' % B); poly_path(L, B + '    ', crescent(SAG * 1.02, SAG * 0.43, hl, off=off)); fill(L, B + '  ', 'FF' + GOLD); L.append('%s</Shape>' % B)
    L.append('%s</Node>' % R)
    node_open(d, L, R, 'bladeGlow', 0, 0, opacity=0)
    L.append('%s  <Shape name="glow">' % R); poly_path(L, R + '    ', crescent(SAG * 1.22, SAG * 0.25, hl * 1.02, off=off))
    L.append('%s    <Fill name="f"><SolidColor colorValue="88%s" name="c"/><Feather strength="10" name="fe"/></Fill></Shape>' % (R, GOLD))
    L.append('%s</Node>' % R)
    L.append('%s</Node>' % Q)
    # the shock rings (constant stroke width as they grow: crisp, thin)
    for k, rgb in (('ring2', CORE), ('ring', GOLD)):
        node_open(d, L, Q, k, 0, 0, opacity=0, sx=0.5, sy=0.5)
        L.append('%s  <Shape name="r"><Ellipse width="120" height="120" name="e"/><Stroke thickness="%s" transformAffectsStroke="false" name="s">'
                 '<SolidColor colorValue="FF%s" name="c"/></Stroke></Shape>' % (Q, '2.5' if k == 'ring' else '2', rgb))
        L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)
    if backdrop:                              # preview copies only: an opaque ground, so a capture's alpha can be recovered
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/>' % (P, W // 2, H // 2, W, H))
        fill(L, P + '  ', backdrop); L.append('%s</Shape>' % P)

    # ---------------------------------------------------------------- animations
    LY = 'Strike'
    hidden = [('slash', 'scaleX', 1), ('slash', 'scaleY', 1), ('blade', 'opacity', 0), ('bladeGlow', 'opacity', 0),
              ('trail', 'opacity', 0), ('flash', 'opacity', 0), ('cracks', 'opacity', 0), ('ring', 'opacity', 0),
              ('ring2', 'opacity', 0)] + [('spark%d' % i, 'opacity', 0) for i in range(MAX_SPARKS)]
    idle = Anim(d, 'idle', 1, LY)
    for key, prop, v in hidden:
        idle.hold(key, prop, v)

    for tier, t in TIER.items():
        a = Anim(d, 'strike_%d' % tier, t['dur'], LY)
        I, end = HIT, t['dur']
        w0, w1 = t['wipe']
        # the slash: the clip sweeps in from the upper right, the blade flashes off to a thin afterimage line that wipes out and fades
        a.k('slash', 'scaleX', [(0, t['scale'], 'hold')]); a.k('slash', 'scaleY', [(0, t['scale'], 'hold')])
        a.k('wipe', 'x', [(0, -3 * hl, 'hold'), (w0, -3 * hl, 'out'), (w1, -hl, 'in'), (end - 8, hl * 2.4, 'hold')])
        a.k('blade', 'opacity', [(0, 0, 'hold'), (w0, 1, 'hold'), (I + 1, 1, 'out'), (I + 9, 0, 'hold')])
        a.k('bladeGlow', 'opacity', [(0, 0, 'hold'), (w0, t['glow'], 'hold'), (I, t['glow'], 'out'), (I + 10, 0, 'hold')])
        a.k('trail', 'opacity', [(0, 0, 'hold'), (I, 0, 'out'), (I + 3, 0.95, 'in'), (end - 10, 0, 'hold')])
        # the impact star
        f = t['flash']
        a.k('flash', 'opacity', [(0, 0, 'hold'), (I, 1, 'hold'), (I + 3, 1, 'in'), (I + 11, 0, 'hold')])
        a.k('flash', 'scaleX', [(0, 0.2, 'hold'), (I, 0.2, 'out'), (I + 3, f, 'io'), (I + 11, f * 0.35, 'hold')])
        a.k('flash', 'scaleY', [(0, 0.2, 'hold'), (I, 0.2, 'out'), (I + 3, f, 'io'), (I + 11, f * 0.35, 'hold')])
        # the cracks
        cs, nc = t['crack']
        a.k('cracks', 'opacity', [(0, 0, 'hold'), (I, 1, 'hold'), (I + 8, 1, 'in'), (I + 24, 0, 'hold')])
        a.k('cracks', 'scaleX', [(0, cs, 'hold')]); a.k('cracks', 'scaleY', [(0, cs, 'hold')])
        for j in range(len(CRACK_ANGLES)):
            for tk in ('crT%d' % j, 'crE%d' % j):
                if j < nc:
                    a.k(tk, 'end', [(0, 0, 'hold'), (I + (j % 2), 0, 'out'), (I + 4 + (j % 2), 1, 'hold')])
                else:
                    a.k(tk, 'end', [(0, 0, 'hold')])
        # the rings
        re, rl = t['ring']
        a.k('ring', 'opacity', [(0, 0, 'hold'), (I, 1, 'in'), (I + rl, 0, 'hold')])
        a.k('ring', 'scaleX', [(0, 0.5, 'hold'), (I, 0.5, 'out'), (I + rl, re, 'hold')])
        a.k('ring', 'scaleY', [(0, 0.5, 'hold'), (I, 0.5, 'out'), (I + rl, re, 'hold')])
        if t['ring2']:
            dl, re2, rl2 = t['ring2']
            a.k('ring2', 'opacity', [(0, 0, 'hold'), (I + dl, 0.9, 'in'), (I + dl + rl2, 0, 'hold')])
            a.k('ring2', 'scaleX', [(0, 0.5, 'hold'), (I + dl, 0.5, 'out'), (I + dl + rl2, re2, 'hold')])
            a.k('ring2', 'scaleY', [(0, 0.5, 'hold'), (I + dl, 0.5, 'out'), (I + dl + rl2, re2, 'hold')])
        else:
            a.k('ring2', 'opacity', [(0, 0, 'hold')])
        # sparks: thrown outward (ease out) while gravity pulls them down (ease in), shrinking as they fade
        n = t['sparks']
        for i in range(MAX_SPARKS):
            k = 'spark%d' % i
            if i >= n:
                a.k(k, 'opacity', [(0, 0, 'hold')]); continue
            ang = -90 + 360.0 * i / n + 17 * ((i * 7) % 3 - 1)
            rad = math.radians(ang)
            r0, r1 = t['reach']
            dist = r0 + (r1 - r0) * ((i * 5) % 7) / 6.0
            dx, dy = math.cos(rad) * dist, math.sin(rad) * dist - 22
            life = min(end - I - 2, 18 + (i * 4) % 9 + (6 if tier else 0))
            fall = 30 + 14 * ((i * 3) % 4)
            st = I + (i % 2)
            sz = t['spark_size'] * (0.8 + 0.4 * ((i * 11) % 5) / 4.0)
            a.k(k, 'opacity', [(0, 0, 'hold'), (st, 1, 'hold'), (st + life // 2, 1, 'in'), (st + life, 0, 'hold')])
            a.k(k, 'x', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dx, 'hold')])
            a.k(k, 'y', [(0, 0, 'hold'), (st, 0, 'out'), (st + life, dy, 'hold')])
            a.k(k + 'g', 'y', [(0, 0, 'hold'), (st, 0, 'in'), (st + life, fall, 'hold')])
            a.k(k + 'r', 'rotation', [(0, rad, 'hold'), (st, rad, 'lin'), (st + life, rad + (0.5 if dx < 0 else -0.5) * (1 if dy < 0 else 0.4), 'hold')])
            a.k(k + 'r', 'scaleX', [(0, sz * 1.4, 'hold'), (st, sz * 1.4, 'in'), (st + life, sz * 0.3, 'hold')])
            a.k(k + 'r', 'scaleY', [(0, sz, 'hold'), (st, sz, 'in'), (st + life, sz * 0.4, 'hold')])
        a.callback('ev:hit', I)
        rs = Anim(d, 'rest_%d' % tier, 1, LY)
        for key, prop, v in hidden:
            rs.hold(key, prop, v)

    L.append('<StateMachine name="Strike" id="%s">' % sm)
    L.append('  <StateMachineNumber name="tier" value="0" id="%s"/>' % d.id('in:tier'))
    L.append('  <StateMachineTrigger name="strike" id="%s"/>' % d.id('in:strike'))
    L.append('  <StateMachineLayer name="Strike" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def go(indent):
        # tier >= 1 plays the big strike, anything below plays the normal one
        for tier, op in ((1, 'greaterThanOrEqual'), (0, 'lessThan')):
            L.append('%s<StateTransition stateToId="%s"><TransitionTriggerCondition inputId="%s"/><TransitionNumberCondition inputId="%s" opValue="%s" value="1"/></StateTransition>'
                     % (indent, d.id('st:strike_%d' % tier), d.id('in:strike'), d.id('in:tier'), op))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        go('      ')
    L.append('    </AnimationState>')
    for tier in TIER:
        y = -60 + 120 * tier
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:strike_%d' % tier), d.id('st:strike_%d' % tier)))
        if not preview:
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:rest_%d' % tier))
        L.append('    </AnimationState>')
        L.append('    <AnimationState x="850" y="%d" animationId="%s" id="%s">' % (y, d.id('anim:rest_%d' % tier), d.id('st:rest_%d' % tier)))
        L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
        if not preview:
            go('      ')                     # a rested rig can strike again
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
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: strike\noutput:\n  dir: build\n')
    if not preview:
        open(os.path.join(out, '.gitignore'), 'w', newline='\n').write('build/\n')
    return os.path.join(out, 'scene.rml')


def rive_exe():
    exe = shutil.which('rive')
    if exe: return exe
    home = os.path.join(os.path.expanduser('~'), '.rive', 'bin', 'rive.exe')
    return home if os.path.exists(home) else 'rive'


def sheet(path, step=2, frames_dir=None):
    """headless captures of both tiers (preview copies), every `step` frames, on a dark ground so alpha reads"""
    from PIL import Image, ImageDraw, ImageFont
    tmp = tempfile.mkdtemp(prefix='strike_prev_')
    rows = []
    import numpy as np
    for tier, t in TIER.items():
        caps = {}
        for bg, argb_bg in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
            proj = os.path.join(tmp, 't%d%s' % (tier, bg))
            write_project(proj, 'strike_%d' % tier, argb_bg)
            cmds = []
            for fr in range(0, t['dur'] + 1, step):
                cmds.append('screenshot %s' % os.path.join(proj, 'f%03d.png' % fr).replace('\\', '/'))
                cmds.append('advance %d' % step)
            cmds.append('quit')
            r = subprocess.run([rive_exe(), proj, '--commands'], input='\n'.join(cmds) + '\n', capture_output=True, text=True)
            if r.returncode:
                print(r.stdout, r.stderr); raise SystemExit('capture failed')
            caps[bg] = proj
        shots = []
        for fr in range(0, t['dur'] + 1, step):
            # over black: a*F; over white: a*F + (1-a)*255  ->  a = 1 - (w - k)/255, F = k / a
            k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
            w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % fr)).convert('RGB'), dtype=np.float32)
            a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
            rgb = np.clip(k / np.maximum(a, 1e-3)[..., None], 0, 255)
            png = os.path.join(tmp, 't%d_f%03d.png' % (tier, fr))
            Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), 'RGBA').save(png)
            shots.append((fr, png))
        rows.append((tier, shots))
        if frames_dir:
            os.makedirs(frames_dir, exist_ok=True)
            for fr, png in shots:
                shutil.copy(png, os.path.join(frames_dir, 't%d_f%03d.png' % (tier, fr)))
        print('tier %d: last frame max alpha %d' % (tier, np.asarray(Image.open(shots[-1][1]))[..., 3].max()))
    cell, cols = 200, max(len(s) for _, s in rows)
    per = 13
    nrow = sum((len(s) + per - 1) // per for _, s in rows)
    im = Image.new('RGB', (per * cell, nrow * (cell + 18)), (0x13, 0x13, 0x2a))
    dr = ImageDraw.Draw(im)
    font = ImageFont.load_default(size=13)
    y = 0
    for tier, shots in rows:
        for c0 in range(0, len(shots), per):
            for ci, (fr, png) in enumerate(shots[c0:c0 + per]):
                x = ci * cell
                plate = Image.new('RGBA', (cell, cell), (0, 0, 0, 0))
                pd = ImageDraw.Draw(plate)
                pd.ellipse((cell / 2 - 30, cell / 2 - 30, cell / 2 + 30, cell / 2 + 30), fill=(58, 48, 92, 255), outline=(110, 96, 160, 255))
                fimg = Image.open(png).convert('RGBA').resize((cell, cell), Image.LANCZOS)
                tile = Image.new('RGBA', (cell, cell), (0x13, 0x13, 0x2a, 255))
                tile.alpha_composite(plate); tile.alpha_composite(fimg)
                im.paste(tile.convert('RGB'), (x, y + 18))
                dr.text((x + 4, y + 2), 't%d f%d%s' % (tier, fr, ' HIT' if fr == HIT else ''), fill=(200, 200, 220), font=font)
            y += cell + 18
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', help='a state to enter on load (a copy for CLI captures): strike_0 or strike_1')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/strike/rig)')
    ap.add_argument('--sheet', help='write a contact sheet of both tiers to this png')
    ap.add_argument('--frames', help='with --sheet: also keep the raw frames in this folder')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet, frames_dir=a.frames); return
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'strike', 'rig')
    print('wrote', write_project(out, a.preview))


if __name__ == '__main__':
    main()
