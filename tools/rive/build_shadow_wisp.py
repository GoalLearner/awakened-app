"""Writes the `shadow_wisp` rig (the Shadow Army roster's thumbnails) as an RML project for the Rive CLI, the same scripted
route as the ARISE smoke (build_shadow.py, whose curve / ribbon / soft_disc it reuses) and the reward rigs
(build_reward_rigs.py: Doc / Anim / writers). Every timing, colour and size is a number in the tables below.

    py -3.12 tools/rive/build_shadow_wisp.py                              -> assets/rive-src/shadow_wisp/rig/
    py -3.12 tools/rive/build_shadow_wisp.py --preview march --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)
    py -3.12 tools/rive/build_shadow_wisp.py --sheet <png> [--art <boss picture>]
        builds the preview copies in a temp folder, captures them on black and on white (true alpha), and writes a contact
        sheet over a stand-in thumbnail, with a strip at the app's real size

Then, in the rig folder:  rive . --verify   (publishing is the lead's step)

shadow_wisp  (artboard 200 x 200, transparent, 60 fps)
  The roster row's 40 x 40 thumbnail is the centre 80 x 80 box (60..140 both ways); the app shows the artboard at half
  size, centred on the thumbnail, over it. Effects stay around the box and over its edges; the middle is never covered.
  Measured reach (alpha over 40 of 255, any frame): x 35..167, y 30..167, so about 25 units (12 px) past the box
  sideways (the row's name text starts 10 px to the right) and 30 units above it; the flare's faint fringe goes further.
  26 shapes, no feathers (the web runtime draws a feather hard, so the soft edges of the tendrils, their glows and the
  stir wisp are nested layers, dense and narrow inside faint and wide), 6 radial gradients (embers, pool, flare).
  state machine "Wisp"
    trigger  march   dark violet wisps rise from under the thumbnail and curl up its sides, a soft violet flare rings it,
                     smoke pools under it, three embers rise                                     54 frames (0.9 s)
    trigger  rest    the wisps stand low and sink back down, the smoke drops and settles flat, the flare dims; quieter
                                                                                                  48 frames (0.8 s)
    trigger  stir    one faint wisp curls up the right side and over the top corner, a faint flare  54 frames (0.9 s)
    event    settled when any of them ends (the `done` state's first frame: 0.9 s / 0.8 s / 0.9 s)
  The entry state draws nothing; every shape is at alpha 0 on each animation's last frame. A trigger plays from the
  entry, from `done`, or (blending over 100 ms) from either of the other two while one is playing.
"""
import argparse, math, os, shutil, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_reward_rigs import Doc, Anim, write_anims, fmt, node_open, poly_path, ROOT   # noqa: E402
from build_shadow import curve, ribbon, soft_disc, stops_xml                            # noqa: E402

W = H = 200
CX = CY = 100
BOX = (60, 140)                                # the thumbnail, both ways
SMOKE_DEEP, SMOKE, SMOKE_LIT = '1A0F2E', '2A1650', '4A2A8A'   # build_shadow.py's darks
VIOLET, LILAC = '8B5CF6', 'B79CFF'
DUR = {'march': 54, 'rest': 48, 'stir': 54}

# tendrils: (base x, base y, height, side -1 left / 1 right, bow, curl, width, glow)
TENDRILS = [
    (68, 150, 100, -1, 0.5, 0.8, 12, True),
    (133, 150, 116, 1, 0.45, 0.95, 13, True),
    (86, 154, 58, -1, 1.3, 0.5, 8, False),
    (116, 154, 66, 1, 1.2, 0.6, 8, False),
]
# march: per tendril (start frame, peak opacity)
MARCH_T = [(0, 0.95), (4, 0.95), (8, 0.8), (12, 0.8)]
# smoke under the thumbnail: (x, y, radius, squash)
POOL = [(100, 150, 62, 0.30), (100, 144, 40, 0.42)]
# embers: (x, y, radius, rise, drift, start frame, life)
EMBERS = [(56, 146, 2.2, 80, -6, 12, 34), (145, 140, 2.6, 96, 6, 18, 34), (50, 132, 1.8, 66, -3, 26, 28)]
# the stir: one wisp up the right side and over the top-right corner (a centreline, drawn as a travelling trimmed stroke)
STIR_BASE, STIR = (130, 158), dict(h=112, side=1, bow=0.8, curl=0.45)
# soft edges without feathers (the web runtime draws a feather hard): nested layers, dense and narrow inside faint and wide
STIR_LAYERS = [(4, '60'), (9, '40'), (15, '28'), (23, '16')]             # the stir wisp: (stroke width, alpha)
STIR_BODY = ('stirBody', 'stirBody1', 'stirBody2', 'stirBody3')            # their trims (all keyed alike)
BODY_LAYERS = [(-4, 0.5, 'B0'), (1, 0.9, '58'), (7, 2.0, '26')]               # tendril body: (width change, tip width, alpha)
GLOW_LAYERS = [(8, 3, '30'), (18, 7, '1C'), (30, 12, '10')]                    # the big tendrils' violet glow (additive)


def build(preview=None, backdrop=None):
    d = Doc(); L = []
    ab, sm = d.id('artboard'), d.id('sm')
    L.append('<Rive version="1" kind="fragment">')
    L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="shadow_wisp" id="%s">' % (sm, d.id('abstyle'), W, H, ab))
    L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % d.id('abstyle'))
    L.append('<Event name="settled" id="%s"/>' % d.id('ev:settled'))
    P = '  '
    node_open(d, L, P, 'stage', 0, 0)
    Q = P + '  '
    # draw order: the first declared paints on top
    # embers: a hot lilac core inside a violet glow, one shape each
    for i, (x, y, r, _, _, _, _) in enumerate(EMBERS):
        node_open(d, L, Q, 'ember%d' % i, x, y, opacity=0)
        L.append('%s  <Shape name="e"><Ellipse width="%s" height="%s" name="e"/><Fill blendModeValue="12" name="f">'
                 '<RadialGradient startX="0" startY="0" endX="%s" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
                 % (Q, fmt(8 * r), fmt(8 * r), fmt(4 * r),
                    stops_xml([('FF' + LILAC, 0), ('EE' + LILAC, 0.18), ('77' + VIOLET, 0.32), ('00' + VIOLET, 1)])))
        L.append('%s</Node>' % Q)
    # the stir wisp: a soft dark-violet stroke and a thin lit vein, both a travelling trim along the same centreline
    pts = curve(STIR['h'], STIR['side'], STIR['bow'], STIR['curl'], n=20)
    node_open(d, L, Q, 'stir', STIR_BASE[0], STIR_BASE[1], opacity=0)
    L.append('%s  <Shape name="vein">' % Q); poly_path(L, Q + '    ', pts, closed=False)
    L.append('%s    <Stroke thickness="1.2" cap="round" join="round" blendModeValue="12" name="s"><SolidColor colorValue="66%s" name="c"/>'
             '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, LILAC, d.id('stirVein')))
    L.append('%s  </Shape>' % Q)
    L.append('%s  <Shape name="body">' % Q); poly_path(L, Q + '    ', pts, closed=False)
    # (no feather: the web runtime draws a feathered stroke hard. Four nested strokes, narrow and dense to wide and
    # faint, each with the same travelling trim, make the soft edge in both renderers)
    for j, (th, al) in enumerate(STIR_LAYERS):
        L.append('%s    <Stroke thickness="%s" cap="round" join="round" name="s%d"><SolidColor colorValue="%s%s" name="c"/>'
                 '<TrimPath start="0" end="0" modeValue="1" name="t" id="%s"/></Stroke>' % (Q, fmt(th), j, al, VIOLET, d.id(STIR_BODY[j])))
    L.append('%s  </Shape>' % Q)
    L.append('%s</Node>' % Q)
    for k in ('stirVein',) + STIR_BODY:
        d.rest(k, 'start', 0.0); d.rest(k, 'end', 0.0)
    # tendrils: a lit-smoke body over a violet glow on the two big ones. No feathers (the web runtime draws them hard):
    # each is two nested ribbons, a dense narrow one inside a faint wide one, so the edge steps down softly
    for i, (bx, by, h, side, bow, cu, wd, glow) in enumerate(TENDRILS):
        pts = curve(h, side, bow, cu, n=18)
        node_open(d, L, Q, 'tendril%d' % i, bx, by, opacity=0, sy=0.2)
        for j, (dw, tip, al) in enumerate(BODY_LAYERS):
            L.append('%s  <Shape name="body%d">' % (Q, j)); poly_path(L, Q + '    ', ribbon(pts, max(2.0, wd + dw), tip))
            L.append('%s    <Fill name="f"><SolidColor colorValue="%s%s" name="c"/></Fill>' % (Q, al, SMOKE_LIT))
            L.append('%s  </Shape>' % Q)
        if glow:
            for j, (dw, tip, al) in enumerate(GLOW_LAYERS):
                L.append('%s  <Shape name="glow%d">' % (Q, j)); poly_path(L, Q + '    ', ribbon(pts, wd + dw, tip))
                L.append('%s    <Fill blendModeValue="12" name="f"><SolidColor colorValue="%s%s" name="c"/></Fill>' % (Q, al, VIOLET))
                L.append('%s  </Shape>' % Q)
        L.append('%s</Node>' % Q)
    # the smoke pooled under the thumbnail
    for i, (x, y, r, sq) in enumerate(POOL):
        soft_disc(d, L, Q, 'pool%d' % i, x, y, r, [('D0' + SMOKE_LIT, 0), ('90' + SMOKE, 0.5), ('00' + SMOKE_DEEP, 1)], squash=sq)
    # the flare: a soft violet ring round the thumbnail (clear in the middle, so it reads as light behind it)
    node_open(d, L, Q, 'flare', CX, CY, opacity=0)
    L.append('%s  <Shape name="disc"><Ellipse width="176" height="176" name="e"/><Fill blendModeValue="12" name="f">'
             '<RadialGradient startX="0" startY="0" endX="88" endY="0" name="g">%s</RadialGradient></Fill></Shape>'
             % (Q, stops_xml([('00' + VIOLET, 0), ('00' + VIOLET, 0.4), ('AA' + VIOLET, 0.56), ('55' + VIOLET, 0.72), ('00' + VIOLET, 1)])))
    L.append('%s</Node>' % Q)
    L.append('%s</Node>' % P)
    if backdrop:                              # preview copies only: an opaque ground, so a capture's alpha can be recovered
        L.append('%s<Shape x="%d" y="%d" name="backdrop"><Rectangle width="%d" height="%d" name="r"/><Fill name="f"><SolidColor colorValue="%s" name="c"/></Fill></Shape>'
                 % (P, W // 2, H // 2, W, H, backdrop))

    # ---------------------------------------------------------------- animations
    LY = 'Wisp'
    hidden = ([('flare', 'opacity', 0), ('stir', 'opacity', 0), ('stirVein', 'end', 0.0)] + [(k, 'end', 0.0) for k in STIR_BODY]
              + [('tendril%d' % i, 'opacity', 0) for i in range(len(TENDRILS))]
              + [('pool%d' % i, 'opacity', 0) for i in range(len(POOL))]
              + [('ember%d' % i, 'opacity', 0) for i in range(len(EMBERS))])
    for name in ('idle', 'done'):
        a = Anim(d, name, 1, LY)
        for key, prop, v in hidden:
            a.hold(key, prop, v)

    # march ------------------------------------------------------------------------------------------------------
    n = DUR['march']
    a = Anim(d, 'march', n, LY)
    a.k('flare', 'opacity', [(0, 0, 'out'), (14, 0.85, 'io'), (n - 4, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flare', p, [(0, 0.82, 'out'), (16, 1.0, 'io'), (n, 1.08, 'hold')])
    for i, (bx, by, h, side, bow, cu, wd, glow) in enumerate(TENDRILS):
        k = 'tendril%d' % i
        f0, pk = MARCH_T[i]
        grow = 26
        a.k(k, 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 10, pk, 'hold'), (f0 + grow, pk, 'in'), (n - 6 + (i % 2) * 2, 0, 'hold')])
        a.k(k, 'scaleY', [(0, 0.25, 'hold'), (f0, 0.25, 'out'), (f0 + grow, 1.0, 'io'), (n, 1.1, 'hold')])
        a.k(k, 'scaleX', [(0, 0.6, 'hold'), (f0, 0.6, 'out'), (f0 + grow, 1.0, 'io'), (n, 1.45, 'hold')])
        a.k(k, 'rotation', [(0, side * 0.12, 'hold'), (f0, side * 0.12, 'io'), (f0 + grow, -side * 0.04, 'io'), (n, side * 0.08, 'hold')])
        a.k(k, 'y', [(0, by + 16, 'hold'), (f0, by + 16, 'out'), (f0 + grow, by, 'lin'), (n, by - 16, 'hold')])
    for i, (x, y, r, sq) in enumerate(POOL):
        k = 'pool%d' % i
        a.k(k, 'opacity', [(0, 0, 'out'), (10, 0.9 - 0.15 * i, 'io'), (28, 0.75, 'in'), (n - 6, 0, 'hold')])
        a.k(k, 'scaleX', [(0, 0.45, 'out'), (20, 1.0, 'io'), (n, 1.25, 'hold')])
        a.k(k, 'scaleY', [(0, 0.6, 'out'), (20, 1.0, 'io'), (n, 0.9, 'hold')])
    for i, (x, y, r, rise, drift, f0, life) in enumerate(EMBERS):
        k = 'ember%d' % i
        end = min(n, f0 + life)
        a.k(k, 'opacity', [(0, 0, 'hold'), (f0, 0, 'out'), (f0 + 6, 1, 'io'), (end - 12, 0.8, 'in'), (end, 0, 'hold')])
        a.k(k, 'y', [(0, y, 'hold'), (f0, y, 'out'), (end, y - rise, 'hold')])
        a.k(k, 'x', [(0, x, 'hold'), (f0, x, 'io'), (end, x + drift, 'hold')])

    # rest -------------------------------------------------------------------------------------------------------
    n = DUR['rest']
    a = Anim(d, 'rest', n, LY)
    a.k('flare', 'opacity', [(0, 0, 'out'), (8, 0.32, 'io'), (34, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flare', p, [(0, 1.04, 'io'), (n, 0.9, 'hold')])
    for i, (bx, by, h, side, bow, cu, wd, glow) in enumerate(TENDRILS):
        k = 'tendril%d' % i
        if i >= 2:
            a.k(k, 'opacity', [(0, 0, 'hold')]); continue
        # they stand low already, then sink back into the ground and thin away
        a.k(k, 'opacity', [(0, 0, 'out'), (6, 0.6, 'io'), (16, 0.55, 'in'), (n - 8, 0, 'hold')])
        a.k(k, 'scaleY', [(0, 0.78, 'io'), (6, 0.8, 'in'), (n - 6, 0.12, 'hold')])
        a.k(k, 'scaleX', [(0, 0.95, 'io'), (n - 6, 1.35, 'hold')])
        a.k(k, 'rotation', [(0, -side * 0.02, 'io'), (n - 6, side * 0.18, 'hold')])
        a.k(k, 'y', [(0, by - 2, 'in'), (n - 6, by + 6, 'hold')])
    for i, (x, y, r, sq) in enumerate(POOL):
        k = 'pool%d' % i
        # the smoke comes down from the thumbnail's lower half and settles flat under it
        a.k(k, 'opacity', [(0, 0, 'out'), (8, 0.7 - 0.12 * i, 'io'), (24, 0.6, 'in'), (n - 2, 0, 'hold')])
        a.k(k, 'y', [(0, y - 10, 'io'), (30, y + 4, 'out'), (n, y + 6, 'hold')])
        a.k(k, 'scaleX', [(0, 0.85, 'io'), (30, 1.15, 'out'), (n, 1.3, 'hold')])
        a.k(k, 'scaleY', [(0, 1.15, 'io'), (30, 0.8, 'out'), (n, 0.7, 'hold')])

    # stir -------------------------------------------------------------------------------------------------------
    n = DUR['stir']
    a = Anim(d, 'stir', n, LY)
    a.k('stir', 'opacity', [(0, 0, 'out'), (8, 0.75, 'hold'), (36, 0.75, 'in'), (n - 2, 0, 'hold')])
    a.k('stir', 'y', [(0, STIR_BASE[1], 'io'), (n, STIR_BASE[1] - 8, 'hold')])
    a.k('stir', 'rotation', [(0, 0.06, 'io'), (n, -0.05, 'hold')])
    for k, lag in [(b, 0) for b in STIR_BODY] + [('stirVein', 3)]:
        a.k(k, 'end', [(0, 0, 'hold'), (lag, 0.05, 'out'), (lag + 34, 1, 'hold')])
        a.k(k, 'start', [(0, 0, 'hold'), (lag + 14, 0, 'in'), (n - 2, 0.96, 'hold')])
    a.k('flare', 'opacity', [(0, 0, 'io'), (20, 0.22, 'io'), (n - 6, 0, 'hold')])
    for p in ('scaleX', 'scaleY'):
        a.k('flare', p, [(0, 0.96, 'io'), (n, 1.04, 'hold')])

    # ---------------------------------------------------------------- the state machine
    TRIG = ('march', 'rest', 'stir')
    L.append('<StateMachine name="Wisp" id="%s">' % sm)
    for t in TRIG:
        L.append('  <StateMachineTrigger name="%s" id="%s"/>' % (t, d.id('in:' + t)))
    L.append('  <StateMachineLayer name="Wisp" id="%s">' % d.id('layer'))
    L.append('    <AnyState x="0" y="-200" id="%s"/>' % d.id('st:any'))
    L.append('    <ExitState x="1100" y="-200" id="%s"/>' % d.id('st:exit'))
    first = preview or 'idle'
    L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (d.id('st:entry'), d.id('st:' + first)))

    def go(indent, skip=None, blend=0):
        for t in TRIG:
            if t == skip: continue
            L.append('%s<StateTransition stateToId="%s"%s><TransitionTriggerCondition inputId="%s"/></StateTransition>'
                     % (indent, d.id('st:' + t), (' duration="%d"' % blend) if blend else '', d.id('in:' + t)))

    L.append('    <AnimationState x="250" y="0" animationId="%s" id="%s">' % (d.id('anim:idle'), d.id('st:idle')))
    if not preview:
        go('      ')
    L.append('    </AnimationState>')
    for j, t in enumerate(TRIG):
        L.append('    <AnimationState x="550" y="%d" animationId="%s" id="%s">' % (-120 + 120 * j, d.id('anim:' + t), d.id('st:' + t)))
        if not preview:
            go('      ', skip=t, blend=100)       # the other two take over mid-play with a short blend
            L.append('      <StateTransition stateToId="%s" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % d.id('st:done'))
        L.append('    </AnimationState>')
    L.append('    <AnimationState x="850" y="0" animationId="%s" id="%s">' % (d.id('anim:done'), d.id('st:done')))
    L.append('      <StateMachineFireEvent eventId="%s" occursValue="0"/>' % d.id('ev:settled'))
    if not preview:
        go('      ')                               # a rested rig plays again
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
    open(os.path.join(out, 'rive.yaml'), 'w', encoding='utf-8', newline='\n').write('name: shadow_wisp\noutput:\n  dir: build\n')
    if not preview:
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
SHEET_FRAMES = {'march': [4, 10, 16, 22, 28, 36, 44, 54], 'rest': [4, 8, 14, 20, 28, 36, 42, 48],
                'stir': [4, 10, 16, 22, 30, 38, 46, 54]}
ROSTER_BG = (0x13, 0x10, 0x1f)                 # the lead's dark violet
WINDOW_BG = ((0x0a, 0x14, 0x2a), (0x04, 0x08, 0x14))   # .sw-window's own gradient (styles.css), for the real-size strip


def capture(tmp, state, frames):
    """frames with true alpha: each captured over black and over white, then matted"""
    import numpy as np
    from PIL import Image
    caps = {}
    for bg, argb in (('k', 'FF000000'), ('w', 'FFFFFFFF')):
        proj = os.path.join(tmp, '%s_%s' % (state, bg))
        write_project(proj, state, argb)
        cmds, prev = [], 0
        for f in frames:
            cmds += ['advance %d' % (f - prev), 'screenshot %s' % os.path.join(proj, 'f%03d.png' % f).replace('\\', '/')]; prev = f
        cmds.append('quit')
        cf = os.path.join(proj, 'cmds.txt'); open(cf, 'w', newline='\n').write('\n'.join(cmds) + '\n')
        r = subprocess.run([rive_exe(), '.', '--commands=' + cf], cwd=proj, capture_output=True, text=True)
        if r.returncode:
            print(r.stdout[-2000:], r.stderr[-2000:]); raise SystemExit('capture failed')
        caps[bg] = proj
    out = []
    for f in frames:
        k = np.asarray(Image.open(os.path.join(caps['k'], 'f%03d.png' % f)).convert('RGB'), dtype=np.float32)
        w = np.asarray(Image.open(os.path.join(caps['w'], 'f%03d.png' % f)).convert('RGB'), dtype=np.float32)
        a = np.clip(1 - (w - k).mean(axis=2) / 255.0, 0, 1)
        rgb = np.where(a[..., None] > 1e-3, k / np.maximum(a[..., None], 1e-3), 0)
        im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8), 'RGBA')
        if im.size != (W, H): im = im.resize((W, H), Image.LANCZOS)
        out.append((f, im))
    return out


def thumb(art, size):
    """the roster's .shr-art: the boss picture, cover-cropped, darkened to a violet-black silhouette, corners 8 px at 40"""
    from PIL import Image, ImageDraw
    if art and os.path.exists(art):
        im = Image.open(art).convert('RGB')
        s = min(im.size); im = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2))
        im = im.resize((size, size), Image.LANCZOS)
        g = im.convert('L').point(lambda v: v * 0.3)
        # brightness(0.3) sepia(1) hue-rotate(215deg), roughly: a violet tint of the darkened luminance
        im = Image.merge('RGB', [g.point(lambda v: min(255, v * 0.78)), g.point(lambda v: min(255, v * 0.62)), g.point(lambda v: min(255, v * 1.25))])
    else:
        im = Image.new('RGB', (size, size), (30, 22, 50))
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=size * 8 // 40, fill=255)
    t = Image.new('RGBA', (size, size), (0, 0, 0, 0)); t.paste(im, (0, 0), mask)
    return t


def sheet(path, art=None):
    from PIL import Image, ImageDraw, ImageFont
    import numpy as np
    tmp = tempfile.mkdtemp(prefix='wisp_prev_')
    rows = []
    for state in ('march', 'rest', 'stir'):
        shots = capture(tmp, state, SHEET_FRAMES[state])
        last = np.asarray(shots[-1][1])[..., 3].max()
        mid = np.asarray(shots[-1][1])[70:130, 70:130, 3].max()
        peak_mid = max(np.asarray(im)[75:125, 75:125, 3].max() for _, im in shots)
        print('%s: last frame max alpha %d; thumbnail middle (75..125) max alpha over the clip %d' % (state, last, peak_mid))
        rows.append((state, shots))
    font = ImageFont.load_default(size=13)
    cell, lab = W, 18
    cols = max(len(s) for _, s in rows)
    # the real-size strip: each state as a roster row at half scale (40 px thumbnail), a few frames side by side
    rw, rh = 330, 64
    strip_cols = 4
    strip_h = len(rows) * (rh + 4) + lab + 8
    im = Image.new('RGB', (cols * cell, len(rows) * (cell + lab) + strip_h), ROSTER_BG)
    dr = ImageDraw.Draw(im)
    th = thumb(art, 80)
    y = 0
    for state, shots in rows:
        for c, (f, fim) in enumerate(shots):
            tile = Image.new('RGBA', (cell, cell), ROSTER_BG + (255,))
            tile.alpha_composite(th, (60, 60)); tile.alpha_composite(fim)
            im.paste(tile.convert('RGB'), (c * cell, y + lab))
            tag = '%s f%d' % (state, f) + (' settled' if f == DUR[state] else '')
            dr.text((c * cell + 4, y + 2), tag, fill=(200, 190, 230), font=font)
        y += cell + lab
    # real size on the window's own colour
    dr.text((4, y + 2), 'real size (half scale), on .sw-window\'s own gradient', fill=(200, 190, 230), font=font)
    y += lab
    gy0 = y
    win = Image.new('RGB', (im.width, strip_h - lab), WINDOW_BG[0])
    wd = ImageDraw.Draw(win)
    for yy in range(win.height):
        t = yy / max(1, win.height - 1)
        wd.line([(0, yy), (win.width, yy)], fill=tuple(int(WINDOW_BG[0][i] * (1 - t) + WINDOW_BG[1][i] * t) for i in range(3)))
    im.paste(win, (0, gy0))
    th40 = thumb(art, 40)
    for r, (state, shots) in enumerate(rows):
        picks = [shots[i] for i in (1, 2, 4, 6)][:strip_cols]
        for c, (f, fim) in enumerate(picks):
            ox, oy = 8 + c * (rw + 10), gy0 + 4 + r * (rh + 4)
            row = Image.new('RGBA', (rw, rh), (0, 0, 0, 0))
            rd = ImageDraw.Draw(row)
            ax, ay = 30, (rh - 40) // 2
            row.alpha_composite(th40, (ax, ay))
            rd.text((ax + 50, ay + 8), 'Shadow of the Burn Warden', fill=(230, 222, 252), font=ImageFont.load_default(size=12))
            rd.text((ax + 50, ay + 24), 'A-RANK SHADOW', fill=(143, 131, 179), font=ImageFont.load_default(size=9))
            rd.line([(0, rh - 1), (rw, rh - 1)], fill=(139, 92, 246, 40))
            half = fim.resize((W // 2, H // 2), Image.LANCZOS)
            hx, hy = ax + 20 - W // 4, ay + 20 - H // 4          # the rig centred on the thumbnail (ax >= W/4 - 20)
            row.alpha_composite(half.crop((0, max(0, -hy), W // 2, H // 2 - max(0, hy + H // 2 - rh))), (hx, max(0, hy)))
            base = im.crop((ox, oy, ox + rw, oy + rh)).convert('RGBA')
            base.alpha_composite(row)
            im.paste(base.convert('RGB'), (ox, oy))
            dr.text((ox + rw - 64, oy + 2), '%s f%d' % (state, f), fill=(143, 131, 179), font=ImageFont.load_default(size=10))
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im.save(path)
    shutil.rmtree(tmp, ignore_errors=True)
    print('wrote', path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', choices=['march', 'rest', 'stir', 'idle', 'done'], help='a state to enter on load (a copy for CLI captures)')
    ap.add_argument('--bg', help='preview only: an ARGB backdrop under the effects, e.g. FF000000')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/shadow_wisp/rig)')
    ap.add_argument('--sheet', help='write a contact sheet of all three triggers to this png')
    ap.add_argument('--art', default=os.path.join(ROOT, 'assets', 'bosses', 'the-burn-warden.webp'), help='with --sheet: the stand-in thumbnail')
    a = ap.parse_args()
    if a.sheet:
        sheet(a.sheet, a.art); return
    if (a.preview or a.bg) and not a.out:
        ap.error('--preview / --bg write a copy; give --out')
    out = a.out or os.path.join(ROOT, 'assets', 'rive-src', 'shadow_wisp', 'rig')
    print('wrote', write_project(out, a.preview, a.bg))


if __name__ == '__main__':
    main()
