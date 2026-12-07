# Museum-speed turn: 240 frames at 20 fps = one turn per 12 s. Renders, blooms, cleans, writes the two loops.
# py -3.12 tools/blender/slow_turn.py <json> <id> [start_frame_offset]   (BLENDER=<path to blender.exe>; the Signet starts at 63 so its crest faces first)
import json, os, subprocess, sys, glob
from PIL import Image

R = os.getcwd()   # run from the folder holding the per-relic json and the renders
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
BL = os.environ.get('BLENDER', 'blender')
FR, MS = 240, 50
cfgp, rid = sys.argv[1], sys.argv[2]
off = int(sys.argv[3]) if len(sys.argv) > 3 else 0
cfg = json.load(open(os.path.join(R, cfgp)))
out = cfg['out'] + '_slow'
cfg['out'] = out; cfg['frames'] = FR
tmp = os.path.join(R, rid + '_slow.json'); json.dump(cfg, open(tmp, 'w'))
if len(glob.glob(out + '/f_*.png')) < FR:
    subprocess.run([BL, '-b', '-P', os.path.join(REPO, 'tools/blender/render_relic.py'), '--', tmp], check=True, stdout=subprocess.DEVNULL)
g = out + '_g'
subprocess.run([sys.executable, os.path.join(REPO, 'tools/blender/bloom.py'), out, g], check=True)
subprocess.run([sys.executable, os.path.join(REPO, 'tools/blender/clean.py'), g], check=True)
fs = sorted(glob.glob(g + '/f_*.png'))[:FR]
fs = fs[off:] + fs[:off]
for size, suf, q in ((600, '', 78), (300, '-sm', 78)):
    ims = [Image.open(f).convert('RGB').resize((size, size), Image.LANCZOS) for f in fs]
    dst = os.path.join(R, 'slow_out', rid + suf + '.webp'); os.makedirs(os.path.dirname(dst), exist_ok=True)
    ims[0].save(dst, save_all=True, append_images=ims[1:], duration=MS, loop=0, quality=q, method=6)
    print(rid + suf, len(ims), 'frames', os.path.getsize(dst) // 1024, 'KB')
