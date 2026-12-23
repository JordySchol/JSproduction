#!/usr/bin/env python3
"""Pack the HD Cycles renders without losing alpha or small anatomical features."""
import argparse
from pathlib import Path
import subprocess
from PIL import Image, ImageFilter

def pack(source, destination):
    with Image.open(source) as original:
        rgba = original.convert('RGBA')
        assert rgba.size == (1200, 900), (source, rgba.size)
        # Denoise in 4:4:4 colour rather than blurring the anatomy or downsampling chroma.
        rgb = rgba.convert('RGB')
        result = subprocess.run([
            'ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'rawvideo',
            '-pix_fmt', 'rgb24', '-s', '1200x900', '-i', 'pipe:0',
            '-vf', 'format=yuv444p,nlmeans=s=4.5:p=5:r=11:pc=5:rc=11,format=rgb24',
            '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'
        ], input=rgb.tobytes(), capture_output=True, check=True)
        filtered = Image.frombytes('RGB', rgba.size, result.stdout)
        filtered = filtered.filter(ImageFilter.UnsharpMask(radius=.8, percent=70, threshold=4))
        filtered.putalpha(rgba.getchannel('A'))
        filtered.save(destination, 'WEBP', quality=94, method=6, exact=True, alpha_quality=100)

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('source', type=Path)
    ap.add_argument('destination', type=Path)
    args = ap.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    for source in sorted(args.source.glob('*.png')):
        target = args.destination / (source.stem + '.webp')
        if not target.exists():
            pack(source, target)
            print(target, target.stat().st_size, flush=True)
