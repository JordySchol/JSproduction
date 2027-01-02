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
works={w['doi'].lower():w for w in json.loads((ROOT/'impact-data/analytics.json').read_text())['works'] if w.get('doi')}
urls=[]
for r in rows:
    slug=r['id']; url=BASE+'papers/'+slug+'.html'; urls.append(url)
    title=r['title'].strip(); journal=r['journal'].strip(); year=r['year']; doi=r['doi']
    author_copy = doi.lower() == '10.3171/2021.3.spine21368'
    target = ('https://www.researchgate.net/publication/352178346_Response_to_letter_to_the_editor_Correction_of_thoracic_hypokyphosis_in_the_treatment_of_scoliosis'
              if author_copy else 'https://doi.org/' + doi)
    desc=f'{title}. {journal}, {year}. Publication record and DOI link.'
    e=lambda x:escape(str(x),quote=True)
    if author_copy: desc=desc.replace('DOI link', 'author copy')
    doi_text=e(doi) if author_copy else f'<a href="{e(target)}">{e(doi)}</a>'
    action='Read author copy' if author_copy else 'Read publisher version'
    meta={'@context':'https://schema.org','@type':'WebPage','name':title,'url':url,'mainEntity':{'@type':'ScholarlyArticle','headline':title,'datePublished':year,'identifier':{'@type':'PropertyValue','propertyID':'DOI','value':doi},'sameAs':target,'isPartOf':{'@type':'Periodical','name':journal}}}
    work=works.get(doi.lower(),{})
    names=[a['name'] for a in work.get('authors',[]) if a.get('name')]
    topics=work.get('tags') or []
    details=''
    if names and not work.get('authors_truncated'):
        meta['mainEntity']['author']=[{'@type':'Organization' if n.endswith('Working Group') else 'Person','name':n} for n in names]
        details='<p>Authors (OpenAlex): '+e(', '.join(names))+'</p>'
    if topics:
        meta['mainEntity']['keywords']=topics
        details+='<p>Research topics: '+e(', '.join(topics))+'</p>'
    structured=json.dumps(meta,ensure_ascii=False).replace('<','\\u003c')
    page=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)} | Jordy Schol</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{e(url)}"><meta property="og:type" content="website"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{e(url)}"><meta name="twitter:card" content="summary"><link rel="icon" type="image/png" sizes="32x32" href="/icons/js-32.png"><link rel="icon" type="image/svg+xml" sizes="any" href="/icons/js.svg"><link rel="apple-touch-icon" sizes="180x180" href="/icons/js-180.png"><link rel="mask-icon" href="/icons/js-pinned.svg" color="#58dfce"><link rel="stylesheet" href="../assets/css/style.css"><script type="application/ld+json">{structured}</script></head><body><main class="shell" style="max-width:850px;padding:4rem 1.25rem"><p><a class="text-link" href="../publications.html#{e(slug)}">← Publication archive</a></p><p class="eyebrow">Research publication · {e(year)}</p><h1 style="font-size:clamp(1.7rem,4vw,2.8rem);overflow-wrap:anywhere">{e(title)}</h1>{details}<p>{e(journal)} · {e(year)}</p><p>DOI: {doi_text}</p><p><a class="btn" href="{e(target)}">{action} ↗</a></p><p><a class="text-link" href="../research.html">Explore related research ↗</a></p></main></body></html>'''
    (out/(slug+'.html')).write_text(page+'\n')
# Keep the publisher link on the title and add a local record inside each abstract.
records={r['id']:r for r in rows}
linked=set()
def link_record(match):
    block=match.group()
    slug=re.search(r'\bid="(pub-[a-zA-Z0-9-]+)"',block.split('>',1)[0])
    if not slug or slug[1] not in records: return block
    key=slug[1]
    block=re.sub(r'<a class="paper-record-link"[^>]*>[^<]*</a> · ','',block)
    link=f'<a class="paper-record-link" href="papers/{key}.html">Publication record</a> · '
    marker='<p class="abstract-source">'
    if marker not in block:
        # A newly imported article may not have an abstract control yet.
        marker='<div class="pub-tags">'
    if marker not in block: raise ValueError(key)
    linked.add(key)
    return block.replace(marker,marker+link,1)
html=re.sub(r'<article\b[^>]*>.*?</article>',link_record,html,flags=re.S)
if linked!=set(records): raise ValueError('Missing publication links')
source.write_text(html)

# The interactive timeline replaces this readable HTML when its data loads.
career=ROOT/'career.html'
data=json.loads((ROOT/'career-data.json').read_text())
sections=[]
for field,label in [('experience','Professional experience'),('education','Education')]:
    items=[]
    for entry in data[field]:
        date=entry.get('dateLabel') or entry.get('year')
        if entry.get('start'):
            date=str(entry['start'])+' to '+str(entry.get('end') or 'present') if entry.get('end')!=entry['start'] else entry['start']
        text=' · '.join(str(v) for v in (date,entry.get('title'),entry.get('place')) if v)
        if entry.get('title'): items.append('<li>'+escape(text)+'</li>')
    if items: sections.append('<h2>'+label+'</h2><ul>'+''.join(items)+'</ul>')
fallback='<section class="cv-static">'+''.join(sections)+'</section>'
template=career.read_text()
updated,count=re.subn(r'(<div [^>]*id="cv-dynamic-track"[^>]*>)(?:<section class="cv-static">.*?</section>)?</div>',lambda m:m[1]+fallback+'</div>',template,flags=re.S)
if count!=1: raise ValueError('Missing CV timeline')
career.write_text(updated)
sitemap=ROOT/'sitemap.xml'
xml=sitemap.read_text()
xml=re.sub(r'<url>\s*<loc>https://jordyschol\.com/papers/[^<]+</loc>\s*</url>\s*','',xml)
xml=xml.replace('</urlset>',''.join('<url><loc>'+escape(u)+'</loc></url>\n' for u in urls)+'</urlset>')
ET.fromstring(xml);sitemap.write_text(xml)
print(f'Generated {len(rows)} publication pages')
