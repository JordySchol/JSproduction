import json, time, ssl, socket, concurrent.futures
from datetime import datetime, timezone, timedelta
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from urllib.request import urlopen, Request
base='https://jordyschol.github.io/JSproduction/'
pages=['index.html','about.html','research.html','publications.html','news.html','career.html','contact.html','impact-history.html','career-print.html','visitor-statistics.html']
now=datetime.now(timezone.utc)
path=Path('website-health.json')
data=json.loads(path.read_text()) if path.exists() else {'history':[]}
def probe(page):
    start=time.monotonic()
    try:
        with urlopen(Request(base+page,headers={'User-Agent':'JSproduction health monitor'}),timeout=20) as r:
            return {'page':page,'ok':r.status==200,'status':r.status,'ms':round((time.monotonic()-start)*1000)}
    except Exception as e:
        return {'page':page,'ok':False,'error':str(e)[:200]}
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    results=list(pool.map(probe,pages))
data['history']=[x for x in data['history'] if datetime.fromisoformat(x['time'])>=now-timedelta(days=90)]
data['history'].append({'time':now.isoformat(),'pages':results})
if not data.get('links') or datetime.fromisoformat(data['links']['time'])<now-timedelta(hours=23):
    errors=[]
    class Links(HTMLParser):
        def handle_starttag(self,tag,attrs):
            for key,value in attrs:
                if key not in ('href','src') or not value: continue
                u=urlsplit(value)
                if u.scheme or u.netloc or not u.path or u.path.startswith('/'): continue
                if not Path(unquote(u.path)).exists(): errors.append({'page':page,'reference':value})
    for page in pages:
        Links().feed(Path(page).read_text())
    data['links']={'time':now.isoformat(),'errors':errors}
    try:
        with socket.create_connection(('jordyschol.github.io',443),timeout=15) as sock:
            with ssl.create_default_context().wrap_socket(sock,server_hostname='jordyschol.github.io') as tls:
                expiry=ssl.cert_time_to_seconds(tls.getpeercert()['notAfter'])
        data['tls']={'time':now.isoformat(),'days':int((expiry-now.timestamp())/86400)}
    except Exception as e: data['tls']={'time':now.isoformat(),'error':str(e)}
path.write_text(json.dumps(data,separators=(',',':')))
print(json.dumps(results))
