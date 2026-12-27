"""Pack Blender-generated geometric vessel links into the light browser renderer.
Run render_disc_model.py -- vascular-links for grades 0–4 first.
"""
from pathlib import Path
import json,re,sys,itertools
source=Path(sys.argv[1])
target=Path('assets/js/disc-vascular-links.js')
rows=[]
for grade in range(5):
    data=json.loads((source/f'vascular-{grade}.json').read_text())
    assert data and all(len(r['points'])>1 for r in data)
    # Pack consecutive identical visibility masks. Typical curves are entirely
    # hidden or visible for dozens of successive angles, so avoid large arrays.
    for row in data:
        for key in ('assembled','exploded','intro'):
            if key in row:
                row[key]=[v for mask,group in itertools.groupby(row[key]) for v in (len(list(group)),int(mask,16))]
    rows.append(data)
text=target.read_text()
data=json.dumps(rows,separators=(',',':'))
text,n=re.subn(r'^const LINKS=.*;$',lambda _: 'const LINKS='+data+';',text,flags=re.M)
assert n==1
target.write_text(text)
