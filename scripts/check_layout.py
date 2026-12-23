"""Check local links in the static portfolio and preserve the public entry points."""
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
errors = []
class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, raw in attrs:
            if key not in ('href','src','poster') or not raw:
                continue
            url = urlsplit(raw)
            if url.scheme or url.netloc or not url.path:
                continue
            path = unquote(url.path).lstrip('/')
            if path and not (ROOT/path).exists():
                errors.append(f'{page.name}: {path}')

for page in ROOT.glob('*.html'):
    Links().feed(page.read_text(encoding='utf-8'))
for folder in ('data', '.'):
    for path in (ROOT/folder).glob('*.json'):
        json.loads(path.read_text(encoding='utf-8'))
for name in ('index.html','research.html','publications.html','career.html','career-print.html','Jordy-Schol-CV.pdf','CNAME','robots.txt','sitemap.xml'):
    if not (ROOT/name).is_file():
        errors.append(name)
if errors:
    raise SystemExit('Missing local resources:\\n'+'\\n'.join(sorted(set(errors))))
print('Local page resources and portfolio JSON verified.')
