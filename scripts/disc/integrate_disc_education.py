"""Integrate completed education plates with their exact Blender projections.
Run after pack_disc_education.py. Only complete assembled/exploded pairs are activated.
"""
import json,re,sys
from pathlib import Path
root=Path(sys.argv[1])
assets=Path('assets/home/disc-micro-edu')
js=Path('assets/js/disc-tissue.js')
s=js.read_text()
keys=[]
active_match=re.search(r'^const EDU_PLATES = new Set\((.*)\);$',s,re.M)
previous=json.loads(active_match.group(1)) if active_match else []
def ready(prefix,kind,key):
    plate=assets/(prefix+key+'.webp')
    metadata=root/kind/(key+'.json')
    render=root/kind/(key+'.png')
    return all(p.is_file() for p in (plate,metadata,render)) and plate.stat().st_mtime>=render.stat().st_mtime>=metadata.stat().st_mtime

for part in ('np','af','ep'):
    for grade in range(5):
        key=f'{part}-{grade}'
        if all(ready(prefix,kind,key) for prefix,kind in (('','assembled'),('exploded-','exploded'))):
            keys.extend([key,'exploded-'+key])
for name,kind,prefix in (('MICRO_GEOMETRY','assembled',''),('EXPLODED_GEOMETRY','exploded','exploded-')):
    pattern=rf'^const {name} = (.*);$'
    match=re.search(pattern,s,re.M)
    data=json.loads(match.group(1))
    for part in ('np','af','ep'):
        for grade in range(5):
            key=f'{part}-{grade}'
            if prefix+key in keys:
                data[part][grade]=json.loads((root/kind/(key+'.json')).read_text())
    s=re.sub(pattern,lambda _:f'const {name} = '+json.dumps(data,separators=(',',':'))+';',s,flags=re.M)
active=list(dict.fromkeys(previous+keys))
s=re.sub(r'^const EDU_PLATES = new Set\(.*\);$',lambda _: 'const EDU_PLATES = new Set('+json.dumps(active,separators=(',',':'))+');',s,flags=re.M)
js.write_text(s)
print(f'Updated {len(keys)} education plates; {len(active)} active')
