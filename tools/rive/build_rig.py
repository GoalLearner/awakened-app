"""Writes the first version of a fighter's Rive rig as RML (Rive Markup Language), for the Rive CLI to build.

    py -3.12 tools/rive/build_rig.py eternal_juggernaut            -> assets/rive-src/eternal_juggernaut/rig/
    py -3.12 tools/rive/build_rig.py avatar-base
    py -3.12 tools/rive/build_rig.py eternal_juggernaut --preview hit --out <dir>
        a copy whose state machine plays one animation on load (the CLI can capture that; it cannot fire triggers)

Then, in the rig folder:  rive . --verify   /   rive . --screenshot=x.png --advance=200ms   /   rive . --publish

This script made the first version. Once the rig is opened in the Rive editor (rive push) and changed by hand, edit
the .rml or the editor file, not this script: running it again writes the file from scratch and loses those edits.

What it builds, from layout.json (the layers cut by split_layers.py) and the RIGS table below:
  * bones at the joints: hips, spine, neck, upper arm + forearm per side, a chain or cape of 3 to 5 bones
  * rigid parts (head, torso, legs, bag) as plain images on their bone
  * parts that bend (arms, chains, cloth) as images with a mesh skinned to their bones; the mesh is a strip of rows
    across the part's axis, sized from the layer's alpha so every opaque pixel is inside it
  * the nine animations and the state machine "Battle" the game's fighterRive.js expects
"""
import argparse, base64, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# ----------------------------------------------------------------------------------------------------------------
# The rigs. Points are in the layer pictures' pixels (the artboard's coordinates, y down).
#   bones: name -> (parent, kind, start, end).  kind 'root' = RootBone (free position), 'bone' = Bone (starts at its
#          parent's end). The angle start->end is the bone's direction; its length is the distance.
#   tree:  the hierarchy and draw order (first drawn on top), as nested ('bone', name, [children]) / ('img', layer).
#   meshes: layer -> polyline along the part, the bone for each polyline segment, columns per row, row spacing,
#          the joint blend width (px) and the edge margin (px).
# ----------------------------------------------------------------------------------------------------------------
RIGS = {
  'eternal_juggernaut': dict(
    bones={
      'legs':       (None, 'root', (470, 885), (470, 545)),
      'hips':       (None, 'root', (470, 548), (470, 518)),
      'spine':      ('hips', 'root', (520, 520), (520, 300)),
      'neck':       ('spine', 'root', (510, 300), (510, 60)),
      'upperarm_l': ('spine', 'root', (335, 255), (200, 305)),
      'forearm_l':  ('upperarm_l', 'bone', (200, 305), (250, 45)),
      'chain_l1':   ('forearm_l', 'root', (168, 146), (128, 215)),
      'chain_l2':   ('chain_l1', 'bone', (128, 215), (88, 285)),
      'chain_l3':   ('chain_l2', 'bone', (88, 285), (48, 355)),
      'chain_l4':   ('chain_l3', 'bone', (48, 355), (5, 428)),
      'upperarm_r': ('spine', 'root', (690, 385), (702, 505)),
      'forearm_r':  ('upperarm_r', 'bone', (702, 505), (695, 720)),
      'chain_r1':   ('forearm_r', 'root', (781, 628), (782, 690)),
      'chain_r2':   ('chain_r1', 'bone', (782, 690), (784, 760)),
      'chain_r3':   ('chain_r2', 'bone', (784, 760), (790, 818)),
      'chain_r4':   ('chain_r3', 'bone', (790, 818), (845, 826)),
      'chain_r5':   ('chain_r4', 'bone', (845, 826), (899, 826)),
      'cape1':      ('spine', 'root', (467, 548), (467, 630)),
      'cape2':      ('cape1', 'bone', (467, 630), (467, 715)),
      'cape3':      ('cape2', 'bone', (467, 715), (467, 800)),
    },
    tree=[('bone', 'hips', [
            ('bone', 'spine', [
              ('img', 'chain_l'), ('img', 'arm_l'), ('img', 'chain_r'), ('img', 'arm_r'),
              ('bone', 'neck', [('img', 'head')]),
              ('img', 'cape'),
              ('img', 'torso'),
              ('bone', 'upperarm_l', [('bone', 'forearm_l', [('bone', 'chain_l1', [('bone', 'chain_l2', [('bone', 'chain_l3', [('bone', 'chain_l4', [])])])])])]),
              ('bone', 'upperarm_r', [('bone', 'forearm_r', [('bone', 'chain_r1', [('bone', 'chain_r2', [('bone', 'chain_r3', [('bone', 'chain_r4', [('bone', 'chain_r5', [])])])])])])]),
              ('bone', 'cape1', [('bone', 'cape2', [('bone', 'cape3', [])])]),
            ])]),
          ('bone', 'legs', [('img', 'legs')])],
    meshes={
      'arm_l':   dict(poly=[(335, 255), (200, 305), (222, 150), (250, 45)], bones=['upperarm_l', 'forearm_l', 'forearm_l'], cols=3, step=34, blend=60, margin=10),
      'arm_r':   dict(poly=[(690, 385), (702, 505), (706, 625), (695, 720)], bones=['upperarm_r', 'forearm_r', 'forearm_r'], cols=3, step=34, blend=60, margin=4),
      'chain_l': dict(poly=[(168, 146), (128, 215), (88, 285), (48, 355), (5, 428)], bones=['chain_l1', 'chain_l2', 'chain_l3', 'chain_l4'], cols=3, step=26, blend=40, margin=4),
      'chain_r': dict(poly=[(781, 628), (782, 690), (784, 760), (790, 818), (845, 826), (899, 826)], bones=['chain_r1', 'chain_r2', 'chain_r3', 'chain_r4', 'chain_r5'], cols=3, step=24, blend=36, margin=10),
      'cape':    dict(poly=[(467, 548), (467, 630), (467, 715), (467, 800)], bones=['cape1', 'cape2', 'cape3'], cols=5, step=30, blend=60, margin=4),
    },
    facing=-1,   # faces left (the hunter stands on the left)
  ),
  'avatar-base': dict(
    bones={
      'legs':       (None, 'root', (205, 578), (205, 392)),
      'hips':       (None, 'root', (205, 392), (205, 372)),
      'spine':      ('hips', 'root', (205, 390), (205, 122)),
      'neck':       ('spine', 'root', (205, 120), (205, 40)),
      'upperarm_l': ('spine', 'root', (122, 198), (142, 258)),
      'forearm_l':  ('upperarm_l', 'bone', (142, 258), (147, 340)),
      'upperarm_r': ('spine', 'root', (278, 205), (285, 270)),
      'forearm_r':  ('upperarm_r', 'bone', (285, 270), (292, 348)),
      'mantle_l':   ('spine', 'root', (205, 112), (98, 185)),
      'mantle_r':   ('spine', 'root', (205, 112), (306, 200)),
      'bag':        ('spine', 'root', (118, 262), (110, 400)),
    },
    tree=[('bone', 'hips', [
            ('bone', 'spine', [
              ('bone', 'bag', [('img', 'weapon')]),
              ('img', 'arm_l'), ('img', 'arm_r'),
              ('bone', 'neck', [('img', 'head')]),
              ('img', 'cape'),
              ('img', 'torso'),
              ('bone', 'upperarm_l', [('bone', 'forearm_l', [])]),
              ('bone', 'upperarm_r', [('bone', 'forearm_r', [])]),
              ('bone', 'mantle_l', []), ('bone', 'mantle_r', []),
            ])]),
          ('bone', 'legs', [('img', 'legs')])],
    meshes={
      'arm_l': dict(poly=[(122, 198), (142, 258), (147, 315), (147, 340)], bones=['upperarm_l', 'forearm_l', 'forearm_l'], cols=3, step=16, blend=24, margin=3),
      'arm_r': dict(poly=[(278, 205), (285, 270), (292, 325), (292, 348)], bones=['upperarm_r', 'forearm_r', 'forearm_r'], cols=3, step=16, blend=24, margin=3),
      'cape':  dict(poly=[(98, 185), (205, 112), (306, 200)], bones=['mantle_l', 'mantle_r'], cols=5, step=18, blend=40, margin=3),
    },
    facing=1,    # faces right
  ),
}

# floor 100: The First Awakened (the sage) and The First Awakened, Unbound, with their own animations (fa_rigs.py)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fa_rigs   # noqa: E402
RIGS.update(fa_rigs.RIGS)
# co-op Gate 1: The Gatewarden, three stances in one rig (gw_rigs.py)
import gw_rigs   # noqa: E402
RIGS.update(gw_rigs.RIGS)
# the Ascent's foes (foe_rigs.py, cut by split_foes.py)
import foe_rigs   # noqa: E402
RIGS.update(foe_rigs.RIGS)
# the Ascent's bosses of floors 10 to 90 (boss_rigs.py, cut by split_foes.py)
import boss_rigs   # noqa: E402
RIGS.update(boss_rigs.RIGS)
# Beyond the Summit, floors 101-103 (beyond_rigs.py, cut by split_beyond.py)
import beyond_rigs   # noqa: E402
RIGS.update(beyond_rigs.RIGS)
# W1529 floor 104, the Alchemist: Act I's three and the three forms (alch_rigs.py, cut by split_alch.py)
import alch_rigs   # noqa: E402
RIGS.update(alch_rigs.RIGS)
# floor 105, the Architect: him, his three works, the four Crowns, and him burning (arch_rigs.py, cut by split_arch.py)
import arch_rigs   # noqa: E402
RIGS.update(arch_rigs.RIGS)

# ----------------------------------------------------------------------------------------------------------------
# The animations, 60 fps. Tracks: (bone or 'body', prop) -> [(frame, value, ease)].
#   r = rotation added to the bone's rest angle (radians; + turns clockwise on screen)
#   x / y = offset added to the rest position (px, in the parent's space; 'body' is the whole figure)
#   sx / sy = scale (absolute; a bone's x axis runs along the bone)
# ease names the curve from that key to the next: io (in-out), out (fast then settle), in (slow then fast),
# lin, hold. Every action starts and ends at rest, so any state can cut to any other cleanly.
# Lengths follow battleFeel.js: the lunge is 180 ms, a hit-stop up to 240 ms, the death beat about 1 s.
# ----------------------------------------------------------------------------------------------------------------
def anims_for(cid):
    if cid in fa_rigs.RIGS:
        return fa_rigs.anims(cid)
    if cid in gw_rigs.RIGS:
        return gw_rigs.anims(cid)
    if cid in foe_rigs.RIGS:
        return foe_rigs.anims(cid)
    if cid in boss_rigs.RIGS:
        return boss_rigs.anims(cid)
    if cid in beyond_rigs.RIGS:
        return beyond_rigs.anims(cid)
    if cid in alch_rigs.RIGS:
        return alch_rigs.anims(cid)
    if cid in arch_rigs.RIGS:
        return arch_rigs.anims(cid)
    f = RIGS[cid]['facing']          # +1 faces right, -1 faces left: "toward the foe" is f * something
    J = cid == 'eternal_juggernaut'
    # the striking arm: the one nearer the foe (the Juggernaut's raised left fist; the hunter's right arm)
    S = 'l' if J else 'r'
    O = 'r' if J else 'l'
    lean = lambda a: f * a           # + = lean toward the foe
    A = {}
    breath_chain = {}
    if J:
        for k, amp in enumerate([0.015, 0.025, 0.035, 0.045]):
            breath_chain[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (60 + 8 * k, amp, 'io'), (150, 0, 'io')]
        for k, amp in enumerate([0.012, 0.02, 0.02, 0.0, 0.0]):
            if amp: breath_chain[('chain_r%d' % (k + 1), 'r')] = [(0, 0, 'io'), (70 + 8 * k, -amp, 'io'), (150, 0, 'io')]
        for k, amp in enumerate([0.012, 0.02, 0.03]):
            breath_chain[('cape%d' % (k + 1), 'r')] = [(0, 0, 'io'), (80 + 8 * k, amp, 'io'), (150, 0, 'io')]
    else:
        breath_chain[('mantle_l', 'r')] = [(0, 0, 'io'), (80, -0.02, 'io'), (150, 0, 'io')]
        breath_chain[('mantle_r', 'r')] = [(0, 0, 'io'), (85, 0.02, 'io'), (150, 0, 'io')]
        breath_chain[('bag', 'r')] = [(0, 0, 'io'), (75, 0.03, 'io'), (150, 0, 'io')]

    A['idle'] = dict(frames=150, loop=True, tracks={
        ('spine', 'sx'): [(0, 1, 'io'), (75, 1.012, 'io'), (150, 1, 'io')],
        ('spine', 'sy'): [(0, 1, 'io'), (75, 1.006, 'io'), (150, 1, 'io')],
        ('neck', 'r'): [(0, 0, 'io'), (85, lean(-0.012), 'io'), (150, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'io'), (75, f * 0.015, 'io'), (150, 0, 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'io'), (80, f * -0.02, 'io'), (150, 0, 'io')],
        **breath_chain,
    })

    # the striking arm swings toward the foe: rotation sign that moves its hand toward the foe
    sw = -1 if J else -1   # both: a negative turn swings the striking hand toward the foe (checked in previews)
    whip = {}
    if J:
        for k, (amp, d) in enumerate([(0.18, 0), (0.28, 2), (0.38, 4), (0.45, 6)]):
            whip[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (9 + d, -amp * 0.4, 'io'), (13 + d, amp, 'out'), (18 + d, -amp * 0.35, 'io'), (min(24, 22 + d), 0, 'io'), (24, 0, 'io')]
    A['attack'] = dict(frames=24, tracks={
        ('body', 'x'): [(0, 0, 'io'), (9, lean(-6), 'in'), (13, lean(14), 'out'), (24, 0, 'io')],
        ('spine', 'r'): [(0, 0, 'io'), (9, lean(-0.07), 'in'), (13, lean(0.10), 'out'), (16, lean(0.06), 'io'), (24, 0, 'io')],
        ('neck', 'r'): [(0, 0, 'io'), (9, lean(-0.04), 'in'), (13, lean(0.06), 'out'), (24, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'io'), (9, -sw * 0.25, 'in'), (13, sw * 0.5, 'out'), (16, sw * 0.42, 'io'), (24, 0, 'io')],
        ('forearm_' + S, 'r'): [(0, 0, 'io'), (9, sw * 0.12, 'in'), (13, -sw * 0.18, 'out'), (24, 0, 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'io'), (13, -sw * 0.06, 'out'), (24, 0, 'io')],
        **whip,
    })

    whip = {}
    if J:
        for k, (amp, d) in enumerate([(0.3, 0), (0.45, 2), (0.6, 4), (0.7, 6)]):
            whip[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (20 + d, -amp * 0.5, 'io'), (26 + d, amp, 'out'), (31 + d, -amp * 0.45, 'io'), (36 + d, amp * 0.15, 'io'), (42, 0, 'io')]
        for k, (amp, d) in enumerate([(0.1, 0), (0.16, 2), (0.2, 4)]):
            whip[('chain_r%d' % (k + 1), 'r')] = [(0, 0, 'io'), (24 + d, -amp, 'out'), (32 + d, amp * 0.4, 'io'), (42, 0, 'io')]
        for k, amp in enumerate([0.06, 0.1, 0.14]):
            whip[('cape%d' % (k + 1), 'r')] = [(0, 0, 'io'), (20, f * amp, 'io'), (27, -f * amp * 1.2, 'out'), (36, f * amp * 0.3, 'io'), (42, 0, 'io')]
    else:
        whip[('mantle_l', 'r')] = [(0, 0, 'io'), (20, 0.05, 'io'), (27, -0.08, 'out'), (42, 0, 'io')]
        whip[('mantle_r', 'r')] = [(0, 0, 'io'), (20, -0.04, 'io'), (27, 0.08, 'out'), (42, 0, 'io')]
        whip[('bag', 'r')] = [(0, 0, 'io'), (20, -0.12, 'io'), (27, 0.2, 'out'), (35, -0.06, 'io'), (42, 0, 'io')]
    A['heavyAttack'] = dict(frames=42, tracks={
        ('body', 'x'): [(0, 0, 'io'), (20, lean(-12), 'in'), (26, lean(24), 'out'), (42, 0, 'io')],
        ('body', 'y'): [(0, 0, 'io'), (20, 6, 'in'), (26, -4, 'out'), (42, 0, 'io')],
        ('spine', 'r'): [(0, 0, 'io'), (20, lean(-0.14), 'in'), (26, lean(0.16), 'out'), (31, lean(0.11), 'io'), (42, 0, 'io')],
        ('spine', 'sx'): [(0, 1, 'io'), (20, 1.04, 'in'), (26, 0.98, 'out'), (42, 1, 'io')],
        ('neck', 'r'): [(0, 0, 'io'), (20, lean(-0.08), 'in'), (26, lean(0.1), 'out'), (42, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'io'), (20, -sw * 0.42, 'in'), (26, sw * 0.8, 'out'), (31, sw * 0.68, 'io'), (42, 0, 'io')],
        ('forearm_' + S, 'r'): [(0, 0, 'io'), (20, sw * 0.2, 'in'), (26, -sw * 0.25, 'out'), (42, 0, 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'io'), (20, sw * 0.1, 'in'), (26, -sw * 0.12, 'out'), (42, 0, 'io')],
        ('legs', 'sx'): [(0, 1, 'io'), (20, 0.97, 'in'), (26, 1.01, 'out'), (42, 1, 'io')],
        **whip,
    })

    trail = {}
    if J:
        for k, amp in enumerate([0.06, 0.1, 0.14, 0.16]):
            trail[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (4 + k, -f * amp, 'out'), (10 + k, f * amp * 0.4, 'io'), (18, 0, 'io')]
        for k, amp in enumerate([0.04, 0.07, 0.1]):
            trail[('cape%d' % (k + 1), 'r')] = [(0, 0, 'io'), (5 + k, -f * amp, 'out'), (12 + k, f * amp * 0.3, 'io'), (18, 0, 'io')]
    else:
        trail[('mantle_l', 'r')] = [(0, 0, 'io'), (5, 0.06, 'out'), (18, 0, 'io')]
        trail[('mantle_r', 'r')] = [(0, 0, 'io'), (5, 0.06, 'out'), (18, 0, 'io')]
        trail[('bag', 'r')] = [(0, 0, 'io'), (5, -f * 0.12, 'out'), (11, f * 0.05, 'io'), (18, 0, 'io')]
    A['hit'] = dict(frames=18, tracks={
        ('body', 'x'): [(0, 0, 'out'), (4, lean(-16), 'io'), (10, lean(-5), 'io'), (18, 0, 'io')],
        ('spine', 'r'): [(0, 0, 'out'), (4, lean(-0.09), 'io'), (18, 0, 'io')],
        ('neck', 'r'): [(0, 0, 'out'), (3, lean(-0.14), 'io'), (12, lean(0.02), 'io'), (18, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'out'), (5, -sw * 0.08, 'io'), (18, 0, 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'out'), (5, sw * 0.08, 'io'), (18, 0, 'io')],
        **trail,
    })

    trail = {}
    if J:
        for k, amp in enumerate([0.1, 0.16, 0.22, 0.26]):
            trail[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (5 + k, -f * amp, 'out'), (13 + k, f * amp * 0.45, 'io'), (20 + k, -f * amp * 0.1, 'io'), (27, 0, 'io')]
        for k, amp in enumerate([0.07, 0.12, 0.16]):
            trail[('cape%d' % (k + 1), 'r')] = [(0, 0, 'io'), (6 + k, -f * amp, 'out'), (15 + k, f * amp * 0.35, 'io'), (27, 0, 'io')]
    else:
        trail[('mantle_l', 'r')] = [(0, 0, 'io'), (6, 0.1, 'out'), (27, 0, 'io')]
        trail[('mantle_r', 'r')] = [(0, 0, 'io'), (6, 0.1, 'out'), (27, 0, 'io')]
        trail[('bag', 'r')] = [(0, 0, 'io'), (6, -f * 0.2, 'out'), (14, f * 0.08, 'io'), (27, 0, 'io')]
    A['crit'] = dict(frames=27, tracks={
        ('body', 'x'): [(0, 0, 'out'), (5, lean(-30), 'io'), (14, lean(-8), 'io'), (27, 0, 'io')],
        ('body', 'y'): [(0, 0, 'out'), (5, 6, 'io'), (27, 0, 'io')],
        ('spine', 'r'): [(0, 0, 'out'), (5, lean(-0.16), 'io'), (16, lean(-0.02), 'io'), (27, 0, 'io')],
        ('spine', 'sx'): [(0, 1, 'out'), (4, 0.96, 'io'), (12, 1.01, 'io'), (27, 1, 'io')],
        ('neck', 'r'): [(0, 0, 'out'), (4, lean(-0.26), 'io'), (14, lean(0.04), 'io'), (27, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'out'), (6, -sw * 0.18, 'io'), (16, sw * 0.04, 'io'), (27, 0, 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'out'), (6, sw * 0.16, 'io'), (27, 0, 'io')],
        ('forearm_' + S, 'r'): [(0, 0, 'out'), (6, -sw * 0.1, 'io'), (27, 0, 'io')],
        **trail,
    })

    A['guard'] = dict(frames=18, tracks={
        ('body', 'y'): [(0, 0, 'out'), (5, 8, 'io'), (12, 8, 'io'), (18, 0, 'io')],
        ('spine', 'sx'): [(0, 1, 'out'), (5, 0.97, 'io'), (12, 0.97, 'io'), (18, 1, 'io')],
        ('spine', 'r'): [(0, 0, 'out'), (5, lean(0.04), 'io'), (12, lean(0.04), 'io'), (18, 0, 'io')],
        ('neck', 'r'): [(0, 0, 'out'), (5, lean(0.05), 'io'), (12, lean(0.05), 'io'), (18, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'out'), (5, -sw * 0.22 if J else sw * 0.35, 'io'), (12, -sw * 0.22 if J else sw * 0.35, 'io'), (18, 0, 'io')],
        ('forearm_' + S, 'r'): [(0, 0, 'out'), (5, -sw * 0.15 if J else -sw * 0.6, 'io'), (12, -sw * 0.15 if J else -sw * 0.6, 'io'), (18, 0, 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'out'), (5, -sw * 0.3, 'io'), (12, -sw * 0.3, 'io'), (18, 0, 'io')],
        ('forearm_' + O, 'r'): [(0, 0, 'out'), (5, sw * 0.4, 'io'), (12, sw * 0.4, 'io'), (18, 0, 'io')],
    })

    A['cast'] = dict(frames=30, tracks={
        ('body', 'y'): [(0, 0, 'io'), (8, 4, 'io'), (16, -6, 'out'), (30, 0, 'io')],
        ('spine', 'r'): [(0, 0, 'io'), (16, lean(-0.05), 'out'), (30, 0, 'io')],
        ('spine', 'sx'): [(0, 1, 'io'), (16, 1.03, 'out'), (30, 1, 'io')],
        ('neck', 'r'): [(0, 0, 'io'), (16, lean(-0.08), 'out'), (30, 0, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'io'), (16, -sw * 0.2 if J else sw * 1.1, 'out'), (22, -sw * 0.2 if J else sw * 1.1, 'io'), (30, 0, 'io')],
        ('forearm_' + S, 'r'): [(0, 0, 'io'), (16, -sw * 0.15, 'out'), (30, 0, 'io')],
        # the Juggernaut's chained lower arm swings out and up (turned inward it crossed his lap)
        # (small: the chain already reaches the artboard's right edge, and a wider swing is cut off there)
        ('upperarm_' + O, 'r'): [(0, 0, 'io'), (16, sw * 0.28 if J else -sw * 0.3, 'out'), (22, sw * 0.28 if J else -sw * 0.3, 'io'), (30, 0, 'io')],
        ('forearm_' + O, 'r'): [(0, 0, 'io'), (16, sw * 0.12 if J else -sw * 0.12, 'out'), (22, sw * 0.12 if J else -sw * 0.12, 'io'), (30, 0, 'io')],
        **({('chain_r1', 'r'): [(0, 0, 'io'), (16, 0.38, 'out'), (22, 0.38, 'io'), (30, 0, 'io')],
            ('chain_r2', 'r'): [(0, 0, 'io'), (18, 0.1, 'out'), (24, 0.06, 'io'), (30, 0, 'io')]} if J else {}),
    })

    fling = {}
    if J:
        for k, amp in enumerate([0.12, 0.2, 0.28, 0.32]):
            fling[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (12, 0.05, 'in'), (20 + k, -amp, 'out'), (30 + k, amp * 0.35, 'io'), (48, 0, 'io')]
        for k, amp in enumerate([0.08, 0.14, 0.18]):
            fling[('chain_r%d' % (k + 1), 'r')] = [(0, 0, 'io'), (20 + k, amp, 'out'), (32 + k, -amp * 0.3, 'io'), (48, 0, 'io')]
        for k, amp in enumerate([0.08, 0.12, 0.16]):
            fling[('cape%d' % (k + 1), 'r')] = [(0, 0, 'io'), (20 + k, amp, 'out'), (30 + k, -amp * 0.5, 'io'), (48, 0, 'io')]
    A['formChange'] = dict(frames=48, tracks={
        ('body', 'y'): [(0, 0, 'io'), (12, 12, 'in'), (20, -10, 'out'), (34, -2, 'io'), (48, 0, 'io')],
        ('spine', 'sx'): [(0, 1, 'io'), (12, 0.95, 'in'), (20, 1.08, 'out'), (34, 1.03, 'io'), (48, 1, 'io')],
        ('spine', 'sy'): [(0, 1, 'io'), (12, 0.98, 'in'), (20, 1.07, 'out'), (34, 1.02, 'io'), (48, 1, 'io')],
        ('neck', 'r'): [(0, 0, 'io'), (12, lean(0.1), 'in'), (20, lean(-0.16), 'out'), (34, lean(-0.1), 'io'), (48, 0, 'io')],
        ('upperarm_l', 'r'): [(0, 0, 'io'), (12, 0.12 * (1 if J else -1), 'in'), (20, -0.25 * (1 if J else -1), 'out'), (34, -0.2 * (1 if J else -1), 'io'), (48, 0, 'io')],
        ('upperarm_r', 'r'): [(0, 0, 'io'), (12, 0.12 * (1 if J else -1), 'in'), (20, -0.4 * (1 if J else -1), 'out'), (34, -0.3 * (1 if J else -1), 'io'), (48, 0, 'io')],
        ('legs', 'sx'): [(0, 1, 'io'), (12, 0.96, 'in'), (20, 1.02, 'out'), (48, 1, 'io')],
        **fling,
    })

    drop = {}
    if J:
        for k, amp in enumerate([0.25, 0.35, 0.45, 0.5]):
            drop[('chain_l%d' % (k + 1), 'r')] = [(0, 0, 'io'), (14 + 2 * k, -0.1, 'io'), (40 + 2 * k, amp, 'out'), (60, amp * 0.9, 'io')]
        for k, amp in enumerate([0.06, 0.1, 0.14]):
            drop[('cape%d' % (k + 1), 'r')] = [(0, 0, 'io'), (36 + k, -f * amp, 'out'), (60, -f * amp * 0.5, 'io')]
    else:
        drop[('bag', 'r')] = [(0, 0, 'io'), (36, -f * 0.3, 'out'), (60, -f * 0.2, 'io')]
        drop[('mantle_l', 'r')] = [(0, 0, 'io'), (36, -0.1, 'out'), (60, -0.06, 'io')]
        drop[('mantle_r', 'r')] = [(0, 0, 'io'), (36, 0.1, 'out'), (60, 0.06, 'io')]
    A['death'] = dict(frames=60, loop=False, tracks={
        ('body', 'x'): [(0, 0, 'out'), (12, lean(-18), 'io'), (40, lean(4), 'io'), (60, lean(4), 'io')],
        ('hips', 'y'): [(0, 0, 'out'), (12, -6, 'in'), (40, 95 if J else 70, 'out'), (48, 88 if J else 64, 'io'), (60, 90 if J else 66, 'io')],
        ('spine', 'r'): [(0, 0, 'out'), (12, lean(-0.15), 'in'), (40, lean(0.38), 'out'), (48, lean(0.33), 'io'), (60, lean(0.35), 'io')],
        ('neck', 'r'): [(0, 0, 'out'), (12, lean(-0.2), 'in'), (40, lean(0.4), 'out'), (60, lean(0.36), 'io')],
        ('legs', 'sx'): [(0, 1, 'out'), (12, 1.01, 'in'), (40, 0.8, 'out'), (48, 0.83, 'io'), (60, 0.82, 'io')],
        ('upperarm_' + S, 'r'): [(0, 0, 'out'), (12, -sw * 0.15, 'in'), (40, sw * (0.95 if J else -0.2), 'out'), (60, sw * (0.9 if J else -0.18), 'io')],
        ('forearm_' + S, 'r'): [(0, 0, 'out'), (40, sw * (-0.5 if J else 0.1), 'out'), (60, sw * (-0.45 if J else 0.1), 'io')],
        ('upperarm_' + O, 'r'): [(0, 0, 'out'), (12, sw * 0.12, 'in'), (40, -sw * 0.25, 'out'), (60, -sw * 0.22, 'io')],
        **drop,
    })
    # the head turns about the neck's base: the Juggernaut's neck bone is long (the helmet crest), so the same angle
    # swings the crest far and opens the torso's cut edge behind it. Scale the head turn down to keep it covered.
    k = 0.4 if J else 0.8
    for anim in A.values():
        tr = anim['tracks'].get(('neck', 'r'))
        if tr:
            anim['tracks'][('neck', 'r')] = [(fr, v * k, e) for fr, v, e in tr]
    return A


TRIGGERS = ['attack', 'heavyAttack', 'hit', 'crit', 'guard', 'cast', 'formChange', 'death']
PROPKEY = {'r': 15, 'sx': 16, 'sy': 17, 'op': 18}
EASE = {'io': (0.45, 0, 0.55, 1), 'out': (0.15, 0.8, 0.3, 1), 'in': (0.6, 0, 0.85, 0.35)}


# ----------------------------------------------------------------------------------------------------------------
# geometry
# ----------------------------------------------------------------------------------------------------------------
def mat(a=1, b=0, c=0, d=1, tx=0, ty=0):
    return np.array([[a, c, tx], [b, d, ty], [0, 0, 1]], float)  # columns: x axis (a,b), y axis (c,d)

def rt(x, y, ang):
    c, s = math.cos(ang), math.sin(ang)
    return mat(c, s, -s, c, x, y)

def ang_of(p, q):
    return math.atan2(q[1] - p[1], q[0] - p[0])

def wrap(a):
    while a > math.pi: a -= 2 * math.pi
    while a < -math.pi: a += 2 * math.pi
    return a

def fmt(v):
    if abs(v) < 1e-9: v = 0.0
    s = ('%.6f' % v).rstrip('0').rstrip('.')
    return s if s not in ('-0', '') else '0'


class Rig:
    def __init__(self, cid):
        self.cid = cid
        self.spec = RIGS[cid]
        self.src = os.path.join(ROOT, 'assets', 'rive-src', cid)
        self.layout = json.load(open(os.path.join(self.src, 'layout.json')))
        self.W, self.H = self.layout['size']
        self.ids = {}
        self.n = 10
        # the state machine's triggers: every fighter's eight, and one per move the rig animates on its own (mv_<id>)
        self.triggers = TRIGGERS + ['mv_' + m for m in self.spec.get('moves', [])] + list(self.spec.get('extra_triggers', []))
        self.img_local = {}
        self.node_local = {}
        self.preview_inputs = {}   # number inputs' starting values for a preview capture (--set)
        self.preview_states = {}
        # world transforms of every bone at rest
        self.world = {}
        for name, (par, kind, s, e) in self.spec['bones'].items():
            self.world[name] = rt(s[0], s[1], ang_of(s, e))
        for name, (par, kind, s, e) in self.spec['bones'].items():
            if kind == 'bone':
                ps, pe = self.spec['bones'][par][2], self.spec['bones'][par][3]
                assert abs(pe[0] - s[0]) < 0.6 and abs(pe[1] - s[1]) < 0.6, '%s must start at the end of %s' % (name, par)

    # crop: each layer is stored as only its own box (plus room for its mesh), not the whole canvas. A rig with many
    # layers (the Unbound has 26) would otherwise hold a canvas-sized texture per layer in the phone's memory.
    PAD = 40
    def rect(self, layer):
        if not self.spec.get('crop'):
            return 0, 0, self.W, self.H
        b = self.layout['layers'][layer]['box']
        x0 = max(0, b['x0'] - self.PAD); y0 = max(0, b['y0'] - self.PAD)
        # W1529: a layout's 'ext' carries a picture cut flat at its foot below the canvas (split_alch.py), so a part
        # that lifts never shows the cut; the layer's crop may run that far down
        x1 = min(self.W - 1, b['x1'] + self.PAD); y1 = min(self.H + self.layout.get('ext', 0) - 1, b['y1'] + self.PAD)
        return x0, y0, x1 - x0 + 1, y1 - y0 + 1

    def write_crops(self):
        d = os.path.join(self.src, 'crop')
        os.makedirs(d, exist_ok=True)
        for layer in self.layout['order_back_to_front']:
            x0, y0, w, h = self.rect(layer)
            im = Image.open(os.path.join(self.src, layer + '.png')).convert('RGBA').crop((x0, y0, x0 + w, y0 + h))
            # W1529: a spec's 'quant' {layer prefix: colours} stores those layers as palette PNGs (a glow layer is a few
            # flat colours over clear: a quarter of the bytes)
            nq = next((n for pre, n in self.spec.get('quant', {}).items() if layer.startswith(pre)), 0)
            if nq:
                im = im.quantize(nq, method=Image.Quantize.FASTOCTREE)
            im.save(os.path.join(d, layer + '.png'), optimize=True)

    def id(self, key):
        if key not in self.ids:
            self.n += 1
            self.ids[key] = '0:%d' % self.n
        return self.ids[key]

    def bone_local(self, name):
        par, kind, s, e = self.spec['bones'][name]
        a = ang_of(s, e)
        L = math.hypot(e[0] - s[0], e[1] - s[1])
        if par is None:
            return dict(x=s[0], y=s[1], rot=a, length=L)
        pm = self.world[par]
        loc = np.linalg.inv(pm) @ np.array([s[0], s[1], 1.0])
        pa = ang_of(*self.spec['bones'][par][2:4])
        return dict(x=loc[0], y=loc[1], rot=wrap(a - pa), length=L)

    def parent_world(self, path):
        return self.world[path[-1]] if path else mat()

    # ------------------------------------------------------------------ the mesh of a part that bends
    def mesh(self, layer, m, report):
        im = np.array(Image.open(os.path.join(self.src, layer + '.png')).convert('RGBA'))
        alpha = im[:, :, 3] > 26
        ys, xs = np.nonzero(alpha)
        pts = np.stack([xs + 0.5, ys + 0.5], 1)
        P = np.array(m['poly'], float)
        segs = []
        cum = [0.0]
        for k in range(len(P) - 1):
            A, B = P[k], P[k + 1]
            d = B - A; L = float(np.hypot(*d)); u = d / L; nrm = np.array([-u[1], u[0]])
            segs.append((A, B, L, u, nrm)); cum.append(cum[-1] + L)
        # nearest segment per pixel -> arc position s
        best = np.full(len(pts), np.inf); S = np.zeros(len(pts))
        for k, (A, B, L, u, nrm) in enumerate(segs):
            t = (pts - A) @ u
            lo = -np.inf if k == 0 else 0.0
            hi = np.inf if k == len(segs) - 1 else L
            tc = np.clip(t, lo, hi)
            q = A + np.outer(tc, u)
            dist = np.hypot(*(pts - q).T)
            sel = dist < best
            best[sel] = dist[sel]; S[sel] = cum[k] + tc[sel]

        def at(s):
            k = 0
            while k < len(segs) - 1 and s > cum[k + 1]: k += 1
            A, B, L, u, nrm = segs[k]
            return A + u * (s - cum[k]), k

        def normal_at(s, k):
            for j in range(1, len(segs)):
                if abs(s - cum[j]) < 1e-6:
                    n = segs[j - 1][4] + segs[j][4]
                    return n / np.hypot(*n)
            return segs[k][4]

        smin, smax = float(S.min()) - 2, float(S.max()) + 2
        step = m['step']
        joints = [c for c in cum[1:-1]]
        rows = list(np.arange(smin, smax, step)) + [smax] + joints
        for j in joints:
            w = step * 0.45
            rows += [j - w, j + w]
        rows = sorted(r for r in rows if smin <= r <= smax)
        keep = []
        for r in rows:
            if keep and r - keep[-1] < step * 0.3:
                if any(abs(r - j) < 1e-6 for j in joints): keep[-1] = r
                continue
            keep.append(r)
        rows = keep
        K = m['cols']
        verts = []   # (x, y, s)
        grid = []
        prev = None
        for i, s in enumerate(rows):
            C, k = at(s)
            N = normal_at(s, k)
            lo = rows[i - 1] if i > 0 else smin - 1
            hi = rows[i + 1] if i < len(rows) - 1 else smax + 1
            sel = (S >= lo) & (S <= hi)
            if sel.any():
                dd = (pts[sel] - C) @ N
                dmin, dmax = float(dd.min()) - m['margin'], float(dd.max()) + m['margin']
            else:
                dmin, dmax = prev if prev else (-8, 8)
            prev = (dmin, dmax)
            row = []
            for j in range(K):
                d = dmin + (dmax - dmin) * j / (K - 1)
                V = C + N * d
                row.append(len(verts)); verts.append((V[0], V[1], s))
            grid.append(row)
        R = len(grid)
        tris = []
        for i in range(R - 1):
            for j in range(K - 1):
                a, b, c, d = grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]
                if (i + j) % 2 == 0: tris += [(a, b, c), (a, c, d)]
                else: tris += [(a, b, d), (b, c, d)]
        # contour first (the editor reads the leading ContourMeshVertex run as the outline), then the inside
        ring = [grid[i][0] for i in range(R)] + [grid[R - 1][j] for j in range(1, K)] + \
               [grid[i][K - 1] for i in range(R - 2, -1, -1)] + [grid[0][j] for j in range(K - 2, 0, -1)]
        inner = [v for v in range(len(verts)) if v not in set(ring)]
        order = ring + inner
        remap = {v: i for i, v in enumerate(order)}
        tris = [tuple(remap[v] for v in t) for t in tris]
        verts = [verts[v] for v in order]
        ncontour = len(ring)
        # coverage: opaque pixels outside every triangle
        cov = Image.new('L', (im.shape[1], im.shape[0]), 0)   # W1529: the layer's own size (a layout's 'ext')
        dr = ImageDraw.Draw(cov)
        for t in tris:
            dr.polygon([(verts[v][0], verts[v][1]) for v in t], fill=255)
        covm = np.array(cov) > 0
        missed = int((alpha & ~covm).sum())
        area = int(covm.sum())
        empty = 1 - (alpha & covm).sum() / max(1, area)
        flips = 0
        signs = []
        for t in tris:
            (x1, y1, _), (x2, y2, _), (x3, y3, _) = [verts[v] for v in t]
            signs.append(np.sign((x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1)))
        flips = min(sum(1 for s in signs if s > 0), sum(1 for s in signs if s < 0))
        report.append('%s: %d vertices, %d triangles, %d opaque px outside (of %d), %.0f%% of the mesh empty, %d folded triangles'
                      % (layer, len(verts), len(tris), missed, int(alpha.sum()), 100 * empty, flips))
        # weights by arc position: one bone per segment, blended across each joint
        bones = m['bones']
        tendons = []
        for b in bones:
            if b not in tendons: tendons.append(b)
        bw = m['blend']
        def wts(s):
            w = {}
            k = 0
            while k < len(segs) - 1 and s > cum[k + 1]: k += 1
            def sm(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)
            if k > 0 and s - cum[k] < bw / 2:
                t = sm((s - cum[k]) / bw + 0.5); w[bones[k - 1]] = w.get(bones[k - 1], 0) + 1 - t; w[bones[k]] = w.get(bones[k], 0) + t
            elif k < len(segs) - 1 and cum[k + 1] - s < bw / 2:
                t = sm((s - cum[k + 1]) / bw + 0.5); w[bones[k]] = w.get(bones[k], 0) + 1 - t; w[bones[k + 1]] = w.get(bones[k + 1], 0) + t
            else:
                w[bones[k]] = 1.0
            w = {b: v for b, v in w.items() if v > 0.01}
            tot = sum(w.values()); w = {b: v / tot for b, v in w.items()}
            items = sorted(w.items(), key=lambda kv: -kv[1])[:4]
            q = [int(round(v * 255)) for _, v in items]
            q[0] += 255 - sum(q)
            idx = 0; val = 0
            for slot, ((b, _), qq) in enumerate(zip(items, q)):
                idx |= (tendons.index(b) + 1) << (8 * slot)
                val |= qq << (8 * slot)
            return idx, val
        rx, ry, rw, rh = self.rect(layer)
        cx, cy = rx + rw / 2, ry + rh / 2
        out = []
        tb = bytearray()
        for t in tris:
            for v in t:
                x = v
                while True:
                    b = x & 0x7F; x >>= 7
                    if x: tb.append(b | 0x80)
                    else: tb.append(b); break
        out.append('<Mesh triangleIndexBytes="%s" name="Mesh">' % base64.b64encode(bytes(tb)).decode())
        for i, (x, y, s) in enumerate(verts):
            tag = 'ContourMeshVertex' if i < ncontour else 'MeshVertex'
            idx, val = wts(s)
            out.append('  <%s x="%s" y="%s" u="%s" v="%s"><Weight values="%d" indices="%d"/></%s>'
                       % (tag, fmt(x - cx), fmt(y - cy), fmt((x - rx) / rw), fmt((y - ry) / rh), val, idx, tag))
        out.append('  <Skin xx="1" xy="0" yx="0" yy="1" tx="%s" ty="%s" name="Skin">' % (fmt(cx), fmt(cy)))
        for b in tendons:
            Mw = self.world[b]
            out.append('    <Tendon boneId="%s" xx="%s" xy="%s" yx="%s" yy="%s" tx="%s" ty="%s" name="%s"/>'
                       % (self.id('bone:' + b), fmt(Mw[0, 0]), fmt(Mw[1, 0]), fmt(Mw[0, 1]), fmt(Mw[1, 1]), fmt(Mw[0, 2]), fmt(Mw[1, 2]), b))
        out.append('  </Skin>')
        out.append('</Mesh>')
        # a picture of the mesh over the layer, for checking by eye
        dbg = Image.fromarray(im).copy(); bg = Image.new('RGBA', dbg.size, (40, 110, 40, 255)); bg.alpha_composite(dbg)
        d2 = ImageDraw.Draw(bg)
        for t in tris:
            p = [(verts[v][0], verts[v][1]) for v in t]
            d2.line(p + [p[0]], fill=(255, 255, 0, 255), width=1)
        for b in tendons:
            s_, e_ = self.spec['bones'][b][2], self.spec['bones'][b][3]
            d2.line([s_, e_], fill=(255, 40, 40, 255), width=3)
        return out, bg

    # ------------------------------------------------------------------ the document
    def build(self, preview=None, rel_assets=None):
        report = []
        L = []
        A = anims_for(self.cid)
        ab = self.id('artboard'); sm = self.id('sm')
        L.append('<Rive version="1" kind="fragment">')
        # pad (left, top, right), fractions of the picture: room around the figure for big moves (W1497, the Ascent's
        # bosses: a crit throws them back past the picture's edge). The game draws the rig's canvas that much larger
        # (lib/fighterRive.js, the manifest's "pad"), so the figure stands where its picture did, at its size.
        pl, pt, pr = [int(round(f * d)) for f, d in zip(self.spec.get('pad', (0, 0, 0)), (self.W, self.H, self.W))]
        L.append('<Artboard defaultStateMachineId="%s" styleId="%s" width="%d" height="%d" name="%s" id="%s">'
                 % (sm, self.id('abstyle'), self.W + pl + pr, self.H + pt, self.cid, ab))
        L.append('<LayoutComponentStyle name="Artboard Style" id="%s"/>' % self.id('abstyle'))
        L.append('<Node x="%d" y="%d" name="body" id="%s">' % (pl, pt, self.id('node:body')))
        debug_imgs = {}
        meshes = self.spec['meshes']
        cx, cy = self.W / 2, self.H / 2

        def emit(items, path, depth):
            pad = '  ' * depth
            for it in items:
                if it[0] == 'node':
                    nm, kids = it[1], it[2]
                    ox, oy = it[3] if len(it) > 3 else (0, 0)
                    op = self.spec.get('op', {}).get('node:' + nm, 1.0)
                    self.node_local[nm] = (ox, oy)
                    L.append('%s<Node x="%s" y="%s"%s name="%s" id="%s">' % (pad, fmt(ox), fmt(oy), '' if op == 1.0 else ' opacity="%s"' % fmt(op), nm, self.id('tnode:' + nm)))
                    emit(kids, path, depth + 1)
                    L.append('%s</Node>' % pad)
                    continue
                if it[0] == 'img':
                    layer = it[1]
                    Mw_parent = self.parent_world(path)
                    rx, ry, rw, rh = self.rect(layer)
                    loc = np.linalg.inv(Mw_parent) @ mat(1, 0, 0, 1, rx + rw / 2, ry + rh / 2)
                    lx, ly = loc[0, 2], loc[1, 2]
                    lr = math.atan2(loc[1, 0], loc[0, 0])
                    self.img_local[layer] = (lx, ly, lr)
                    op = self.spec.get('op', {}).get(layer, 1.0)
                    L.append('%s<Image x="%s" y="%s" rotation="%s"%s assetId="%s" name="%s" id="%s">'
                             % (pad, fmt(lx), fmt(ly), fmt(lr), '' if op == 1.0 else ' opacity="%s"' % fmt(op),
                                self.id('asset:' + layer), layer, self.id('img:' + layer)))
                    if layer in meshes:
                        body, dbg = self.mesh(layer, meshes[layer], report)
                        debug_imgs[layer] = dbg
                        for line in body: L.append(pad + '  ' + line)
                    L.append('%s</Image>' % pad)
                else:
                    name, kids = it[1], it[2]
                    kind = self.spec['bones'][name][1]
                    bl = self.bone_local(name)
                    if kind == 'root':
                        L.append('%s<RootBone x="%s" y="%s" rotation="%s" length="%s" name="%s" id="%s">'
                                 % (pad, fmt(bl['x']), fmt(bl['y']), fmt(bl['rot']), fmt(bl['length']), name, self.id('bone:' + name)))
                    else:
                        L.append('%s<Bone rotation="%s" length="%s" name="%s" id="%s">'
                                 % (pad, fmt(bl['rot']), fmt(bl['length']), name, self.id('bone:' + name)))
                    emit(kids, path + [name], depth + 1)
                    L.append('%s</%s>' % (pad, 'RootBone' if kind == 'root' else 'Bone'))
        emit(self.spec['tree'], [], 1)
        L.append('</Node>')

        # every property any animation keys, with its rest value, so each animation can key all of them (the body's
        # animations; an animation with a 'layer' belongs to one of the spec's extra state machine layers)
        body_anims = {k: v for k, v in A.items() if not v.get('layer')}
        rest = {}
        for an in body_anims.values():
            for (tgt, prop) in an['tracks']:
                rest[(tgt, prop)] = self.rest_value(tgt, prop)

        # the state machine
        TR = self.triggers
        idle2 = 'idle2' in body_anims and not preview   # a second idle, for the fighter's later form (form >= idle2_form)
        names = ['idle'] + (['idle2'] if idle2 or preview == 'idle2' else []) + TR
        sets = dict(self.spec.get('inputs', {}))
        sets.update(self.preview_inputs or {})
        L.append('<StateMachine name="Battle" id="%s">' % sm)
        for t in TR:
            L.append('  <StateMachineTrigger name="%s" id="%s"/>' % (t, self.id('in:' + t)))
        L.append('  <StateMachineNumber name="form" value="%s" id="%s"/>' % (fmt(sets.get('form', 0)), self.id('in:form')))
        for nm in self.spec.get('inputs', {}):
            if nm == 'form': continue
            L.append('  <StateMachineNumber name="%s" value="%s" id="%s"/>' % (nm, fmt(sets.get(nm, 0)), self.id('in:' + nm)))

        def cond_xml(conds):
            return ''.join('<TransitionNumberCondition inputId="%s" opValue="%s" value="%s"/>' % (self.id('in:' + i), op, fmt(v)) for i, op, v in conds)
        L.append('  <StateMachineLayer name="Body" id="%s">' % self.id('layer'))
        L.append('    <AnyState x="0" y="-160" id="%s"/>' % self.id('st:any'))
        L.append('    <ExitState x="900" y="-160" id="%s"/>' % self.id('st:exit'))
        first = preview or 'idle'
        L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (self.id('st:entry'), self.id('st:' + first)))
        f2 = self.spec.get('idle2_form', 2)
        # which number moves the fighter between its two idles: the form by default; the Ascent's bosses use their health
        # (W1497: under a third of it, the enraged idle), as idle2_on / idle2_off, each (input, op, value)
        on2 = self.spec.get('idle2_on', ('form', 'greaterThanOrEqual', f2))
        off2 = self.spec.get('idle2_off', ('form', 'lessThan', f2))
        for i, nm in enumerate(names):
            x = 200 if nm in ('idle', 'idle2') else 450
            y = (0 if nm == 'idle' else 120) if nm in ('idle', 'idle2') else -280 + 80 * i
            L.append('    <AnimationState x="%d" y="%d" animationId="%s" reset="true" id="%s">' % (x, y, self.id('anim:' + nm), self.id('st:' + nm)))
            if nm != 'death' and not preview:
                for t in TR:
                    if t == nm: continue
                    L.append('      <StateTransition stateToId="%s" duration="60" enableEarlyExit="true"><TransitionTriggerCondition inputId="%s"/></StateTransition>'
                             % (self.id('st:' + t), self.id('in:' + t)))
                if nm == 'idle' and idle2:
                    L.append('      <StateTransition stateToId="%s" duration="300">%s</StateTransition>' % (self.id('st:idle2'), cond_xml([on2])))
                elif nm == 'idle2':
                    L.append('      <StateTransition stateToId="%s" duration="300">%s</StateTransition>' % (self.id('st:idle'), cond_xml([off2])))
                elif nm != 'idle':
                    L.append('      <StateTransition stateToId="%s" duration="140" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100" enableEarlyExit="true"/>'
                             % self.id('st:idle'))
            # W1545 — a fighter that dies and comes back in the same spot (floor 105's Frame gets up; a new Construct is
            # cast where the last one crumbled): the spec's `revive` trigger is the one way out of death
            rv = self.spec.get('revive')
            if nm == 'death' and not preview and rv and rv in TR:
                L.append('      <StateTransition stateToId="%s" duration="60"><TransitionTriggerCondition inputId="%s"/></StateTransition>'
                         % (self.id('st:' + rv), self.id('in:' + rv)))
            L.append('    </AnimationState>')
        L.append('  </StateMachineLayer>')
        # the spec's extra layers: each a set of states, one animation each, moved between by number inputs (the
        # Gatewarden's stance, aim and look). A later layer wins over an earlier one where both key a property.
        for ly in self.spec.get('sm_layers', []):
            ln = ly['name']
            L.append('  <StateMachineLayer name="%s" id="%s">' % (ln, self.id('layer:' + ln)))
            L.append('    <AnyState x="0" y="-160" id="%s"/>' % self.id('st:%s:any' % ln))
            L.append('    <ExitState x="900" y="-160" id="%s"/>' % self.id('st:%s:exit' % ln))
            entry = [(self.preview_states[ln], [])] if preview and ln in self.preview_states else ly['entry']
            ent = ''.join('<StateTransition stateToId="%s">%s</StateTransition>' % (self.id('st:%s:%s' % (ln, to)), cond_xml(c)) for to, c in entry)
            L.append('    <EntryState x="0" y="0" id="%s">%s</EntryState>' % (self.id('st:%s:entry' % ln), ent))
            for i, (st, anim) in enumerate(ly['states'].items()):
                L.append('    <AnimationState x="%d" y="%d" animationId="%s" reset="true" id="%s">' % (250 + 250 * i, 0, self.id('anim:' + anim), self.id('st:%s:%s' % (ln, st))))
                for fr_, to, c, dur, ex in ly['trans']:
                    if fr_ != st: continue
                    extra = ' enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"' if ex else ''
                    L.append('      <StateTransition stateToId="%s" duration="%d"%s>%s</StateTransition>' % (self.id('st:%s:%s' % (ln, to)), dur, extra, cond_xml(c)))
                L.append('    </AnimationState>')
            L.append('  </StateMachineLayer>')
        L.append('</StateMachine>')
        # a second state machine, "Intro", for a rig shown once outside the battle: it plays one animation, then idles.
        # (A published .riv keeps the names of state machines and their inputs, not of animations, so a player cannot
        # ask for an animation by name.) Floor 100's phase change cinematic plays the Unbound's transformation this way.
        intro = self.spec.get('intro')
        if intro and not preview:
            L.append('<StateMachine name="Intro" id="%s">' % self.id('sm2'))
            L.append('  <StateMachineLayer name="Body" id="%s">' % self.id('layer2'))
            L.append('    <AnyState x="0" y="-160" id="%s"/>' % self.id('st2:any'))
            L.append('    <ExitState x="900" y="-160" id="%s"/>' % self.id('st2:exit'))
            L.append('    <EntryState x="0" y="0" id="%s"><StateTransition stateToId="%s"/></EntryState>' % (self.id('st2:entry'), self.id('st2:intro')))
            L.append('    <AnimationState x="200" y="0" animationId="%s" reset="true" id="%s">' % (self.id('anim:' + intro), self.id('st2:intro')))
            L.append('      <StateTransition stateToId="%s" duration="140" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>' % self.id('st2:idle'))
            L.append('    </AnimationState>')
            L.append('    <AnimationState x="450" y="0" animationId="%s" reset="true" id="%s"/>' % (self.id('anim:idle'), self.id('st2:idle')))
            L.append('  </StateMachineLayer>')
            L.append('</StateMachine>')

        # the animations
        groups = [(names, rest)]
        for ly in self.spec.get('sm_layers', []):
            mine = [k for k, v in A.items() if v.get('layer') == ly['name']]
            lrest = {}
            if ly.get('union', True):
                for k in mine:
                    for (tgt, prop) in A[k]['tracks']:
                        lrest[(tgt, prop)] = self.rest_value(tgt, prop)
            groups.append((mine, lrest))
        for gnames, grest in groups:
          for nm in gnames:
            an = A[nm]
            fr = an['frames']
            loop = 'loop' if an.get('loop') else 'oneShot'
            L.append('<LinearAnimation loopValue="%s" fps="60" duration="%d" name="%s" id="%s">' % (loop, fr, nm, self.id('anim:' + nm)))
            by_target = {}
            for (tgt, prop), rv in (grest if grest else {k: self.rest_value(*k) for k in an['tracks']}).items():
                keys = an['tracks'].get((tgt, prop))
                if keys is None: keys = [(0, None, 'hold')]
                by_target.setdefault(tgt, []).append((prop, keys))
            for tgt in sorted(by_target):
                oid = self.id('node:body') if tgt == 'body' else self.id('img:' + tgt[4:]) if tgt.startswith('img:') else self.id('tnode:' + tgt[5:]) if tgt.startswith('node:') else self.id('bone:' + tgt)
                L.append('  <KeyedObject objectId="%s">' % oid)
                for prop, keys in sorted(by_target[tgt]):
                    L.append('    <KeyedProperty propertyKey="%d">' % self.prop_key(tgt, prop))
                    rv = self.rest_value(tgt, prop)
                    for (frm, val, ease) in keys:
                        v = rv if val is None else self.value(tgt, prop, val)
                        assert frm <= fr, (nm, tgt, prop, frm)
                        if ease in EASE:
                            x1, y1, x2, y2 = EASE[ease]
                            L.append('      <KeyFrameDouble frame="%d" value="%s" interpolationType="cubic"><CubicEaseInterpolator x1="%s" y1="%s" x2="%s" y2="%s"/></KeyFrameDouble>'
                                     % (frm, fmt(v), x1, y1, x2, y2))
                        else:
                            L.append('      <KeyFrameDouble frame="%d" value="%s" interpolationType="%s"/>' % (frm, fmt(v), 'linear' if ease == 'lin' else 'hold'))
                    L.append('    </KeyedProperty>')
                L.append('  </KeyedObject>')
            L.append('</LinearAnimation>')
        L.append('</Artboard>')

        for layer in self.layout['order_back_to_front']:
            fn = ('crop/' if self.spec.get('crop') else '') + layer + '.png'
            f = rel_assets(fn) if rel_assets else '../' + fn
            L.append('<ImageAsset file="%s" name="%s" id="%s"/>' % (f.replace('\\', '/'), layer, self.id('asset:' + layer)))
        L.append('</Rive>')
        return '\n'.join(L) + '\n', report, debug_imgs

    def rest_value(self, tgt, prop):
        if tgt.startswith('img:'):
            lx, ly, lr = self.img_local[tgt[4:]]
            return {'r': lr, 'x': lx, 'y': ly, 'sx': 1.0, 'sy': 1.0, 'op': self.spec.get('op', {}).get(tgt[4:], 1.0)}[prop]
        if tgt == 'body':
            return 1.0 if prop in ('sx', 'sy') else 0.0
        if tgt.startswith('node:'):
            ox, oy = self.node_local[tgt[5:]]
            return {'r': 0.0, 'x': ox, 'y': oy, 'sx': 1.0, 'sy': 1.0, 'op': self.spec.get('op', {}).get(tgt, 1.0)}[prop]
        bl = self.bone_local(tgt)
        return {'r': bl['rot'], 'x': bl['x'], 'y': bl['y'], 'sx': 1.0, 'sy': 1.0, 'op': 1.0}[prop]

    def value(self, tgt, prop, val):
        if prop in ('r', 'x', 'y'):
            return self.rest_value(tgt, prop) + val
        return val

    def prop_key(self, tgt, prop):
        if prop in ('x', 'y'):
            if tgt == 'body' or tgt.startswith('img:') or tgt.startswith('node:'): return 13 if prop == 'x' else 14
            assert self.spec['bones'][tgt][1] == 'root', '%s: only a RootBone has a position' % tgt
            return 90 if prop == 'x' else 91
        return PROPKEY[prop]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('character')
    ap.add_argument('--preview', help='an animation to play on load (a copy for CLI captures)')
    ap.add_argument('--out', help='the project folder to write (default assets/rive-src/<id>/rig)')
    ap.add_argument('--set', default='', help='number inputs to start a preview with, e.g. stance=1,aim=0,form=2')
    a = ap.parse_args()
    rig = Rig(a.character)
    kvs = [kv.split('=') for kv in a.set.split(',') if kv]
    rig.preview_inputs = {k: float(v) for k, v in kvs if not k.startswith('@')}
    rig.preview_states = {k[1:]: v for k, v in kvs if k.startswith('@')}   # @Look=ub: a layer starts in that state
    if rig.spec.get('crop'):
        rig.write_crops()
    out = a.out or os.path.join(rig.src, 'rig')
    os.makedirs(out, exist_ok=True)
    rel = (lambda f: os.path.relpath(os.path.join(rig.src, f), out))
    doc, report, dbg = rig.build(preview=a.preview, rel_assets=rel)
    open(os.path.join(out, 'scene.rml'), 'w', encoding='utf-8', newline='\n').write(doc)
    yaml = os.path.join(out, 'rive.yaml')
    open(yaml, 'w', encoding='utf-8', newline='\n').write('name: %s\noutput:\n  dir: build\n' % a.character)
    if not a.preview:
        gi = os.path.join(out, '.gitignore')
        open(gi, 'w', newline='\n').write('build/\n')
        dd = os.path.join(out, 'mesh-check')
        os.makedirs(dd, exist_ok=True)
        for layer, im in dbg.items():
            im.convert('RGB').save(os.path.join(dd, layer + '.png'))
    for r in report: print(r)
    print('wrote', os.path.join(out, 'scene.rml'))


if __name__ == '__main__':
    main()
