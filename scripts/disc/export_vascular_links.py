"""Pack Blender-generated geometric vessel links into the light browser renderer.
Run render_disc_model.py -- vascular-links for grades 0–4 first.
"""
from pathlib import Path
import json,re,sys
source=Path(sys.argv[1])
target=Path('assets/js/disc-vascular-links.js')
rows=[]
for grade in range(5):
    data=json.loads((source/f'vascular-{grade}.json').read_text())
    assert data and all(len(r['points'])>1 for r in data)
    rows.append(data)
text=target.read_text()
data=json.dumps(rows,separators=(',',':'))
text,n=re.subn(r'^const LINKS=.*;$',lambda _: 'const LINKS='+data+';',text,flags=re.M)
assert n==1
target.write_text(text)
