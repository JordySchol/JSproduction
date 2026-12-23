from pathlib import Path
from PIL import Image,ImageFilter,ImageEnhance
import sys, os
BASE=Path(os.environ.get('DISC_RENDER_DIR','disc-render-frames'));OUT=Path(os.environ.get('DISC_ASSET_DIR','assets/home/disc-model-vascular'));OUT.mkdir(parents=True,exist_ok=True)
MODES={'cutaway':36,'intact':24,'exploded':24,'assemble':18}
W,H=600,450
def prep(path):
 im=Image.open(path).convert('RGBA');rgb=im.convert('RGB')
 # Moderately denoise the low-sample render while keeping the porous and lamellar relief.
 smooth=rgb.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.38))
 rgb=Image.blend(smooth,rgb,.18).filter(ImageFilter.UnsharpMask(.8,105,3))
 rgb=ImageEnhance.Color(rgb).enhance(1.10);rgb.putalpha(im.getchannel('A'));return rgb
for view,n in MODES.items():
 for group in range(n//6):
  dest=OUT/f'{view}-{group}.webp'
  if dest.exists():continue
  paths=[BASE/f'{view}-{i:02d}.png' for i in range(group*6,group*6+6)]
  if not all(p.exists() for p in paths):continue
  try:
   atlas=Image.new('RGBA',(W*3,H*2))
   for i,p in enumerate(paths):
    frame=prep(p);atlas.paste(frame,((i%3)*W,(i//3)*H))
    if view=='cutaway' and group==0 and i==0:frame.save(OUT/'cover.webp',quality=88,method=4)
    if view=='assemble' and group==0 and i==0:frame.save(OUT/'assembly-cover.webp',quality=88,method=4)
   atlas.save(dest,'WEBP',quality=82,method=4)
   print(dest.name,dest.stat().st_size,flush=True)
  except OSError:continue
