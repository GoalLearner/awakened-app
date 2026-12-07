# Crush near-black to true black and fade the outer edge, so the screen-blended loop leaves no box.
import sys, glob, os
import numpy as np
from PIL import Image
d = sys.argv[1]
for p in sorted(glob.glob(d + '/f_*.png')):
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
    a = np.clip((a - 0.025) / 0.975, 0, 1)
    h, w = a.shape[:2]
    e = int(w * 0.05)
    ramp = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / e, 0, 1)
    mask = np.minimum.outer(ramp[:h], ramp)[..., None]
    Image.fromarray((a * mask * 255).astype(np.uint8)).save(p)
print('ok', d)
