"""Pack grade-specific exploded 24-frame turns into four WebP atlases."""
import sys
from pathlib import Path
from PIL import Image,ImageFilter
source,target=map(Path,sys.argv[1:3])
target.mkdir(parents=True,exist_ok=True)
for grade in range(1,5):
 for group in range(4):
  atlas=Image.new('RGBA',(1800,900))
  for slot in range(6):
   im=Image.open(source/str(grade)/f'exploded-{group*6+slot:02d}.png').convert('RGBA')
   rgb=im.convert("RGB"); rgb=Image.blend(rgb,rgb.filter(ImageFilter.MedianFilter(3)),.5);rgb.putalpha(im.getchannel("A"));im=rgb
   atlas.paste(im,((slot%3)*600,(slot//3)*450))
  atlas.save(target/f'exploded-{grade}-{group}.webp',quality=80,method=4,exact=True)
