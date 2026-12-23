const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const home=require('../assets/js/home.js');
const html=fs.readFileSync('index.html','utf8');
const css=fs.readFileSync('assets/css/home.css','utf8');
test('safe links and images',()=>{
  assert.equal(home.safeLink('https://doi.org/10.1/test'),'https://doi.org/10.1/test');
  assert.equal(home.safeLink('publications.html#abstracts'),'publications.html#abstracts');
  for(const url of ['javascript:alert(1)','//evil.example','data:image/svg+xml','https://example.com/ bad','../\\bad'])assert.equal(home.safeLink(url),null);
  assert.equal(home.safeImage('assets/awards/photo.jpg'),'assets/awards/photo.jpg');
  assert.equal(home.safeImage('https://example.org/a.jpg'),null);
});
test('homepage profile, metric and news regions',()=>{
  for(const id of ['home-title','home-news-feed','home-youtube-latest','home-linkedin-latest','home-profiles-title'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
  for(const attr of ['papers','citations','abstracts','grants'])assert.ok(html.includes('data-home-metric="'+attr+'"'));
  for(const tag of html.match(/<a\b[^>]*href="https:\/\/[^>]+>/g)) {
    assert.ok(tag.includes('target="_blank"'),tag);
    assert.ok(tag.includes('noopener noreferrer'),tag);
  }
  assert.ok(!/<iframe\b/i.test(html));
  assert.ok(css.includes('@media(max-width:600px)'));
  assert.ok(css.includes('prefers-reduced-motion:reduce'));
});
test('dates and integer metrics',()=>{
  assert.ok(home.validDate('2026-12-16'));
  assert.ok(home.validDate('2026-12'));
  assert.equal(home.validDate('not-date'),false);
  assert.equal(home.numeric(null),false);
  assert.equal(home.numeric(0),true);
});
