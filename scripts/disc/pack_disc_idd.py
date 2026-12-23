"""Denoise one RGBA IDD render, preserving its alpha channel."""
import sys, subprocess
from PIL import Image
source,target=sys.argv[1:]
rgba=Image.open(source).convert('RGBA')
rgb=rgba.convert('RGB')
result=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{rgba.width}x{rgba.height}','-i','pipe:0','-vf','format=yuv444p,nlmeans=s=4.5:p=5:r=11:pc=5:rc=11,format=rgb24','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],input=rgb.tobytes(),capture_output=True,check=True)
out=Image.frombytes('RGB',rgba.size,result.stdout);out.putalpha(rgba.getchannel('A'))
out.save(target,'WEBP',quality=85,method=6,exact=True)
