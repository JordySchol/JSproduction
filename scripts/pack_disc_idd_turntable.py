"""Pack 24 RGBA frames per IDD grade into four six-frame WebP atlases."""
import sys, subprocess
from pathlib import Path
from PIL import Image
source, target = map(Path, sys.argv[1:3])
target.mkdir(parents=True, exist_ok=True)
for grade in range(1, 5):
    for group in range(4):
        atlas = Image.new('RGBA', (1800,900))
        for slot in range(6):
            index = group*6+slot
            if index == 0:
                im = Image.open(target/f'grade-{grade}.webp').convert('RGBA').resize((600,450),Image.Resampling.LANCZOS)
            else:
                im = Image.open(source/str(grade)/f'cutaway-{index:02d}.png').convert('RGBA')
                rgb = im.convert('RGB')
                # Denoise lightly, maintaining alpha and tissue texture.
                result = subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-threads','1','-f','rawvideo','-pix_fmt','rgb24','-s','600x450','-i','pipe:0','-vf','format=yuv444p,nlmeans=s=4:p=5:r=9:pc=5:rc=9,format=rgb24','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],input=rgb.tobytes(),capture_output=True,check=True)
                filtered = Image.frombytes('RGB',(600,450),result.stdout)
                filtered.putalpha(im.getchannel('A')); im = filtered
            atlas.paste(im,((slot%3)*600,(slot//3)*450))
        out=target/f'turntable-{grade}-{group}.webp'
        atlas.save(out,'WEBP',quality=82,method=5,exact=True)
        print(out, out.stat().st_size,flush=True)
