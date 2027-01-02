"""Notify IndexNow of public page changes since the last successful run."""
import json
import os
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

HOST = 'jordyschol.com'
ROOT = 'https://' + HOST + '/'
KEY = 'eaf0f6ab42634b42916cf53302889367'
KEY_URL = ROOT + KEY + '.txt'
# The commit just before the January archive, CV and paper updates.
INITIAL = 'fab9ea75a6f670a659b2a0f9ba40a7109e5b30b6'
DATA = {
    'career-data.json': ['career.html'],
    'updates.json': ['news.html', 'index.html'],
    'publications.json': ['publications.html', 'research-universe.html'],
    'scholarly-outputs.json': ['publications.html', 'career.html'],
    'data/featured-publications.json': ['publications.html'],
}


def git(*args):
    return subprocess.check_output(['git', *args])


def snapshot(ref):
    files = {}
    for line in git('ls-tree', '-r', ref).decode().splitlines():
        info, path = line.split('\t', 1)
        files[path] = info.split()[-1]
    xml = ET.fromstring(git('show', ref + ':sitemap.xml'))
    pages = {}
    for loc in xml.findall('{*}url/{*}loc'):
        url = loc.text.strip()
        parts = urlsplit(url)
        if not url.startswith(ROOT) or parts.query or parts.fragment or '..' in parts.path.split('/'):
            raise ValueError('Unexpected sitemap URL: ' + url)
        path = parts.path[1:] or 'index.html'
        if path not in files or not path.endswith('.html'):
            raise ValueError('Missing HTML file for ' + url)
        deps = [path] + [p for p, targets in DATA.items() if path in targets]
        pages[url] = tuple(files.get(p) for p in deps)
    if ROOT not in pages:
        raise ValueError('Sitemap missing homepage')
    return pages


def changed(before, after):
    return sorted(url for url in before.keys() | after.keys()
                  if before.get(url) != after.get(url))


def wait_for_site(urls, after):
    # Check the public key and representative live content before sending.
    probes = {KEY_URL: KEY.encode()}
    for url in urls:
        if url not in after:
            probes[ROOT + 'sitemap.xml'] = Path('sitemap.xml').read_bytes()
        elif len(probes) < 4:
            probes[url] = Path(urlsplit(url).path[1:] or 'index.html').read_bytes()
    for attempt in range(21):
        for url, expected in list(probes.items()):
            try:
                with urlopen(url, timeout=15) as response:
                    if response.geturl() == url and response.read().strip() == expected.strip():
                        del probes[url]
            except (URLError, TimeoutError):
                pass
        if not probes:
            print('Live verification file and sample pages match.')
            return
        print('Waiting for GitHub Pages:', *probes, flush=True)
        if attempt < 20:
            time.sleep(30)
    raise RuntimeError('Live site did not match deployment')


def submit(urls):
    payload = dict(host=HOST, key=KEY, keyLocation=KEY_URL, urlList=urls)
    request = Request('https://api.indexnow.org/indexnow',
                      data=json.dumps(payload).encode(),
                      headers={'Content-Type': 'application/json; charset=utf-8'})
    try:
        with urlopen(request, timeout=45) as response:
            status = response.status
            if response.geturl() != request.full_url or status not in (200, 202):
                raise RuntimeError('Unexpected response: ' + str(status))
    except HTTPError as exc:
        print('IndexNow error', exc.code, exc.read(500))
        raise
    return status


def main():
    base = os.environ.get('BASE_SHA') or INITIAL
    if base != git('rev-parse', 'HEAD').decode().strip():
        subprocess.run(['git', 'fetch', '--no-tags', '--depth=1',
                        '--filter=blob:none', 'origin', base], check=True)
    after = snapshot('HEAD')
    urls = changed(snapshot(base), after)
    result = 'No public page changes.'
    if urls:
        wait_for_site(urls, after)
        status = submit(urls)
        result = f'IndexNow HTTP {status}: {len(urls)} URLs received.'
        if status == 202:
            result += ' Key verification pending.'
    print(result)
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as summary:
        print(result, file=summary)
        for url in urls:
            print('-', url, file=summary)


if __name__ == '__main__':
    main()
