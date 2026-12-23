# W1587 (owner 2026-12-23: "Any way to reduce the size of the app while still allowing the app the function smoothly"):
#  - the habit icons and gate art ship as WebP at the same pixel size; the PNG masters stay in the repo, out of the app
#  - an .mp3 with an .m4a of the same name is only the fallback (_audLoadSlot tries the .m4a first): 56 kbps mono
# usage: python tools/shrink_assets.py [img] [aud]
import glob, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
what = sys.argv[1:] or ['img', 'aud']
def img(f):
    o = f[:-4] + '.webp'
    Image.open(f).convert('RGBA').save(o, 'WEBP', quality=90, alpha_quality=100, method=6)
def aud(f):
    if not os.path.exists(f[:-4] + '.m4a'): return
    br = int(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=bit_rate', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0)
    if br < 70000: return   # done already
    t = f[:-4] + '.tmp.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f[:-4] + '.m4a', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '56k', t], check=True)
    os.replace(t, f)
with ThreadPoolExecutor(3) as p:
    if 'img' in what: list(p.map(img, glob.glob('assets/habit-icons/*.png') + glob.glob('assets/gates/*.png')))
    if 'aud' in what: list(p.map(aud, glob.glob('assets/audio/*.mp3')))
