from pathlib import Path
from html.parser import HTMLParser
from html import escape
import json, re
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
BASE='https://jordyschol.com/'
class Archive(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows=[]; self.row=None; self.field=None
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='article' and a.get('data-kind')=='journal':
            self.row={'id':a.get('id',''),'doi':a.get('data-doi',''),'year':a.get('data-year',''),'title':'','journal':'','authors':''}
        if self.row is not None:
            classes=a.get('class','').split()
            for c,f in [('pub-title','title'),('pub-journal','journal'),('pub-authors','authors')]:
                if c in classes: self.field=(tag,f)
    def handle_data(self,data):
        if self.row is not None and self.field: self.row[self.field[1]]+=data
    def handle_endtag(self,tag):
        if self.field and tag==self.field[0]: self.field=None
        if tag=='article' and self.row is not None:
            self.rows.append(self.row);self.row=None;self.field=None

source=ROOT/'publications.html'
html=source.read_text()
parser=Archive();parser.feed(html)
rows=[r for r in parser.rows if r['doi'] and r['title'] and re.fullmatch(r'pub-[a-zA-Z0-9-]+',r['id'])]
if not rows or len({r['id'] for r in rows})!=len(rows): raise ValueError('Invalid archive records')
out=ROOT/'papers';out.mkdir(exist_ok=True)
urls=[]
for r in rows:
    slug=r['id']; url=BASE+'papers/'+slug+'.html'; urls.append(url)
    title=r['title'].strip(); journal=r['journal'].strip(); year=r['year']; doi=r['doi']
    desc=f'{title}. {journal}, {year}. Publication record and DOI link.'
    e=lambda x:escape(str(x),quote=True)
    meta={'@context':'https://schema.org','@type':'WebPage','name':title,'url':url,'mainEntity':{'@type':'ScholarlyArticle','headline':title,'datePublished':year,'identifier':{'@type':'PropertyValue','propertyID':'DOI','value':doi},'sameAs':'https://doi.org/'+doi,'isPartOf':{'@type':'Periodical','name':journal}}}
    structured=json.dumps(meta,ensure_ascii=False).replace('<','\\u003c')
    page=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)} | Jordy Schol</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{e(url)}"><meta property="og:type" content="website"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{e(url)}"><meta name="twitter:card" content="summary"><link rel="icon" href="../favicon.svg"><link rel="stylesheet" href="../assets/css/style.css"><script type="application/ld+json">{structured}</script></head><body><main class="shell" style="max-width:850px;padding:4rem 1.25rem"><p><a class="text-link" href="../publications.html#{e(slug)}">← Publication archive</a></p><p class="eyebrow">Research publication · {e(year)}</p><h1 style="font-size:clamp(1.7rem,4vw,2.8rem);overflow-wrap:anywhere">{e(title)}</h1><p>{e(journal)} · {e(year)}</p><p>DOI: <a href="https://doi.org/{e(doi)}">{e(doi)}</a></p><p><a class="btn" href="https://doi.org/{e(doi)}">Read publisher version ↗</a></p><p><a class="text-link" href="../research.html">Explore related research ↗</a></p></main></body></html>'''
    (out/(slug+'.html')).write_text(page+'\n')
# Link every generated page from its archive record, without replacing the DOI link.
html=re.sub(r'<a class="publication-permalink"[^>]*>[^<]*</a>','',html)
for r in rows:
    pattern=r'(<article\b[^>]*\bid="'+re.escape(r['id'])+r'"[^>]*>[\s\S]*?</a>)'
    html,n=re.subn(pattern,lambda m:m[0]+'<a class="publication-permalink" style="display:inline-block;margin-left:.5rem;font-size:.75rem" href="papers/'+r['id']+'.html" aria-label="Permanent publication page">Details ↗</a>',html,count=1)
    if n!=1: raise ValueError('Missing archive anchor '+r['id'])
source.write_text(html)
sitemap=ROOT/'sitemap.xml'
xml=sitemap.read_text()
xml=re.sub(r'<url>\s*<loc>https://jordyschol\.com/papers/[^<]+</loc>\s*</url>\s*','',xml)
xml=xml.replace('</urlset>',''.join('<url><loc>'+escape(u)+'</loc></url>\n' for u in urls)+'</urlset>')
ET.fromstring(xml);sitemap.write_text(xml)
print(f'Generated {len(rows)} publication pages')
