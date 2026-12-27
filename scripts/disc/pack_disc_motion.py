"""Pack original and two flow-interpolated angles per original render.

Usage: python scripts/disc/pack_disc_motion.py /tmp/ivd-motion-frames
Source is produced by prepare_disc_motion.cjs.
"""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import os,sys
import numpy as np
from PIL import Image
from motion_interpolate import interpolate
W,H=600,450
ROOT=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/ivd-motion-frames')
OUT=Path('assets/home/disc-model-motion')
OUT.mkdir(parents=True,exist_ok=True)
def pack(job):
    view,group,n=job
    directory=ROOT/view
    out=Image.new('RGBA',(W*6,H*3))
    for j in range(6):
        index=group*6+j
        a=np.asarray(Image.open(directory/f'{index}.png').convert('RGBA'))
        b=np.asarray(Image.open(directory/f'{(index+1)%n}.png').convert('RGBA'))
        for i,f in enumerate([a,*interpolate(a,b)]):
            slot=j*3+i
            out.paste(Image.fromarray(f),(slot%6*W,slot//6*H))
    path=OUT/f'{view}-{group}.webp'
    out.save(path,'WEBP',quality=84,method=4,exact=True)
    return str(path)

if __name__=='__main__':
    jobs=[]
    for p in sorted(ROOT.iterdir()):
        if not p.is_dir():continue
        n=len(list(p.glob('*.png')))
        if n not in (24,36):raise ValueError(f'Incomplete view {p}: {n}')
        jobs.extend((p.name,g,n) for g in range(n//6))
    with ProcessPoolExecutor(max_workers=min(7,os.cpu_count() or 1)) as pool:
        for done in pool.map(pack,jobs):print(done,flush=True)
