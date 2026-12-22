"""Compares the frames from still.mjs. Prints how much of the picture changes, and draws where (white = changes)."""
import pathlib, sys
import numpy as np
from PIL import Image
folder, out = pathlib.Path(sys.argv[1]), sys.argv[2]
v = np.stack([np.array(Image.open(f).convert('RGB')).astype(np.int16) for f in sorted(folder.glob('*.png'))])
move = (v.max(0) - v.min(0)).max(2)
Image.fromarray(np.where(move > 6, 255, (v[0].mean(2) * .35)).astype(np.uint8)).save(out)
print(folder.name, '| changing:', round(float((move > 6).mean()) * 100, 1), '% of the picture')
