"""Pack offline Blender close-up plates as transparent, lightly denoised WebP.
Usage: python scripts/disc/pack_disc_education.py /tmp/idd-edu-render
Only completed PNG+metadata pairs are packaged. Original plates remain intact.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, median_filter
root=Path(sys.argv[1])
out=Path('assets/home/disc-micro-edu')
out.mkdir(parents=True,exist_ok=True)
for kind in ('assembled','exploded'):
    for p in sorted((root/kind).glob('*.png')):
        if not p.with_suffix('.json').exists():
            continue
        dst=out/(('exploded-' if kind=='exploded' else '')+p.stem+'.webp')
        if dst.exists() and dst.stat().st_mtime>=p.stat().st_mtime:
            continue
        im=np.asarray(Image.open(p).convert('RGBA'),dtype=np.float32)
        rgb=im[:,:,:3]; alpha=im[:,:,3]
        # Edge-aware reduction of path-tracing speckle; retain alpha and
        # high-frequency collagen and aggrecan geometry, not a global blur.
        luma=rgb@np.array([.27,.55,.18],dtype=np.float32)
        low=median_filter(luma,size=3)
        residual=luma-low
        strength=.43 if p.stem.startswith('af') else .55
        # Avoid smoothing strong boundaries, preserve bright individual fibers.
        edge=np.abs(gaussian_filter(luma,.65)-gaussian_filter(luma,1.3))
        w=strength*(1-np.clip(edge/20,0,.93))*np.clip((alpha-40)/100,0,1)
        rgb-=np.clip(residual,-21,21)[:,:,None]*w[:,:,None]
        # Very small chroma-noise smoothing in opaque interior only.
        for k in range(3):
            chroma=rgb[:,:,k]-luma
            sm=median_filter(chroma,size=3)
            rgb[:,:,k]+=(sm-chroma)*w*.30
        Image.fromarray(np.uint8(np.clip(im+.5,0,255)),'RGBA').save(dst,'WEBP',quality=89,alpha_quality=100,method=4,exact=True)
        print(dst,flush=True)
