"""Pack AF recruitment motion from relaxed and loaded Blender plates.
Usage: python scripts/disc/pack_af_loading.py /tmp/af-load/peak
Five 960x720 frames per atlas; intermediate flow calculated offline.
The base resting plates remain untouched and can be used as a fallback.
"""
from pathlib import Path
import json,re,sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,median_filter
from motion_interpolate import interpolate
root=Path(sys.argv[1])
base=Path('assets/home/disc-micro-edu')
out=Path('assets/home/disc-af-loading')
out.mkdir(parents=True,exist_ok=True)
def finish(p):
    im=np.asarray(Image.open(p).convert('RGBA'),dtype=np.float32)
    rgb=im[:,:,:3];alpha=im[:,:,3]
    luma=rgb@np.array([.27,.55,.18],dtype=np.float32)
    residual=luma-median_filter(luma,size=3)
    edge=np.abs(gaussian_filter(luma,.65)-gaussian_filter(luma,1.3))
    weight=.43*(1-np.clip(edge/20,0,.93))*np.clip((alpha-40)/100,0,1)
    rgb-=np.clip(residual,-21,21)[:,:,None]*weight[:,:,None]
    for k in range(3):
        chroma=rgb[:,:,k]-luma
        rgb[:,:,k]+=(median_filter(chroma,size=3)-chroma)*weight*.30
    return np.uint8(np.clip(im+.5,0,255))
for p in sorted(root.glob('af-*.png')):
    j=p.with_suffix('.json')
    if not j.is_file():continue
    grade=int(p.stem.split('-')[1]);target=out/f'af-{grade}.webp'
    if target.exists() and target.stat().st_mtime>=p.stat().st_mtime:
        continue
    rest=np.asarray(Image.open(base/f'af-{grade}.webp').convert('RGBA'))
    peak=finish(p)
    assert rest.shape==peak.shape==(720,960,4)
    atlas=Image.new('RGBA',(960*3,720*2))
    for k,frame in enumerate([rest,*interpolate(rest,peak,ts=(.25,.50,.75)),peak]):
        atlas.paste(Image.fromarray(frame),(k%3*960,k//3*720))
    atlas.save(target,'WEBP',quality=86,alpha_quality=100,method=4,exact=True)
    print(target,flush=True)
# Integrate exact, projected, lesion-separated representative fascicle tracks.
js=Path('assets/js/disc-tissue.js')
s=js.read_text()
track_data=[]
for grade in range(5):
    p=root/f'af-{grade}.json'
    a=out/f'af-{grade}.webp'
    if not p.exists() or not a.exists():break
    rows=json.loads(p.read_text())['afTracks'];assert rows
    track_data.append(rows)
if len(track_data)==5:
    pat=r'^const AF_FIBER_TRACKS = .*;$'
    assert re.search(pat,s,re.M)
    s=re.sub(pat,lambda _: 'const AF_FIBER_TRACKS = '+json.dumps(track_data,separators=(',',':'))+';',s,flags=re.M)
    js.write_text(s)
