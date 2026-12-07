"""Quadros PNG -> webp do site, pôsteres jpg, mp4 de referência e tabela de movimento."""
import glob, os, sys, statistics
from PIL import Image, ImageChops, ImageStat

SRC, DEST, Q = sys.argv[1], sys.argv[2], int(sys.argv[3])
files = sorted(glob.glob(os.path.join(SRC, 'f*.png')))
os.makedirs(DEST, exist_ok=True)

total = 0
small = []
for i, f in enumerate(files, 1):
    im = Image.open(f).convert('RGB')
    out = os.path.join(DEST, f'frame-{i:04d}.webp')
    im.resize((1280, 720), Image.LANCZOS).save(out, 'WEBP', quality=Q, method=6)
    total += os.path.getsize(out)
    small.append(im.resize((480, 270), Image.BILINEAR).convert('L'))
    if i == 1:
        im.save(os.path.join(DEST, 'frame-0001.jpg'), quality=86, optimize=True, progressive=True)
    if i == len(files):
        im.save(os.path.join(DEST, 'frame-final.jpg'), quality=86, optimize=True, progressive=True)

motion = [ImageStat.Stat(ImageChops.difference(small[k], small[k + 1])).mean[0] for k in range(len(small) - 1)]
print('frames', len(files), 'webp total KB', total // 1024, 'avg KB', total // 1024 // len(files))
print('motion median %.2f max %.2f min %.2f' % (statistics.median(motion), max(motion), min(motion)))
with open(os.path.join(SRC, '..', 'motion.txt'), 'w') as fh:
    fh.write(', '.join(f'{m:.2f}' for m in motion))
