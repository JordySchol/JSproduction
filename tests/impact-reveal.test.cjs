const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../assets/js/impact-reveal.js'), 'utf8');

class Node {
  constructor(tag, attrs = {}) {
    this.tagName = tag.toUpperCase(); this.attrs = {...attrs}; this.children = [];
    this.style = {opacity:'', background:''}; this.isConnected = true;
    this.ownerDocument = {createElementNS: (_, tag) => new Node(tag)};
    this.viewBox = {baseVal:{x:0,y:0,width:960,height:290}};
    this.listeners = new Map();
    this.classList = {contains: name => (this.attrs.class || '').split(' ').includes(name)};
  }
  getAttribute(name) { return this.attrs[name] === undefined ? null : String(this.attrs[name]); }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  removeAttribute(name) { delete this.attrs[name]; }
  append(...nodes) { nodes.forEach(n => {n.parentNode=this; this.children.push(n);}); }
  prepend(node) { node.parentNode=this; this.children.unshift(node); }
  remove() { if(this.parentNode) this.parentNode.children=this.parentNode.children.filter(n=>n!==this); }
  addEventListener(name, fn) {this.listeners.set(name,fn);}
  removeEventListener(name, fn) {if(this.listeners.get(name)===fn)this.listeners.delete(name);}
  querySelectorAll(selector) {
    const matches = node => {
      if(selector==='circle[cx][cy]')return node.tagName==='CIRCLE';
      if(selector==='path.impact-line, path[stroke], line[data-impact-segment]')return node.tagName==='PATH' || node.getAttribute('data-impact-segment')!==null;
      if(selector==='rect[x][height]')return node.tagName==='RECT';
      if(selector==='.ia-map-bubble')return node.classList.contains('ia-map-bubble');
      if(selector==='tbody tr')return node.tagName==='TR';
      return false;
    };
    const found=[];
    const visit = node => node.children.forEach(c=>{if(matches(c))found.push(c);visit(c);});
    visit(this); return found;
  }
}
function harness(reduced=false) {
  const callbacks = new Map(); let next=1, observed, observerCallback;
  const motion = {matches:reduced,addEventListener(_, fn){this.change=fn;}};
  const window={
    matchMedia:()=>motion,
    IntersectionObserver:class {constructor(cb){observerCallback=cb;observed=new Set();}observe(el){observed.add(el);}unobserve(el){observed.delete(el);}},
    requestAnimationFrame:fn=>{const id=next++;callbacks.set(id,fn);return id;},
    cancelAnimationFrame:id=>callbacks.delete(id)
  };
  vm.runInNewContext(source,{window});
  return {
    api:window.ImpactReveal, observed,
    time(now){const queue=[...callbacks];callbacks.clear();queue.forEach(([,cb])=>cb(now));},
    scroll(el,ratio=.5){if(observed.has(el))observerCallback([{target:el,isIntersecting:ratio>0,intersectionRatio:ratio}]);},
    reduce(){motion.matches=true;motion.change({matches:true});},
    queued:()=>callbacks.size
  };
}
const circle=x=>new Node('circle',{cx:x,cy:50,r:5});
function line(){
  const chart=new Node('svg'),axis=new Node('line'),path=new Node('path',{class:'impact-line','stroke-dasharray':'6 4'}),points=[circle(90),circle(90),circle(400),circle(900)];
  chart.append(axis,path,...points);
  return {chart,axis,path,points};
}

test('line points wait until visible, reveal chronologically, preserve historical dash and do not replay',()=>{
  const {api,scroll,time,queued}=harness(),{chart,axis,path,points}=line();
  api.register(chart,'history','line');
  assert(points.every(p=>p.style.opacity==='0'));assert.equal(axis.style.opacity,'');
  assert(path.getAttribute('clip-path'));assert.equal(path.getAttribute('stroke-dasharray'),'6 4');
  scroll(chart,.05);assert.equal(queued(),0);
  scroll(chart,.5);time(0);time(100);
  assert(Number(points[0].style.opacity)>0);assert.equal(points[0].style.opacity,points[1].style.opacity);
  assert.equal(points[2].style.opacity,'0');assert.equal(points[3].style.opacity,'0');
  time(260);assert(Number(points[2].style.opacity)>0);assert.equal(points[3].style.opacity,'0');
  time(600);assert(points.every(p=>p.style.opacity===''));assert.equal(path.getAttribute('clip-path'),null);assert.equal(path.getAttribute('stroke-dasharray'),'6 4');
  scroll(chart);assert.equal(queued(),0);
  const replacement=line();api.register(replacement.chart,'history','line');assert(replacement.points.every(p=>p.style.opacity===''));
});
test('a hidden chart can be replaced before first view; changing data after starting does not replay',()=>{
  const {api,scroll,time,queued}=harness(),a=line(),b=line(),c=line();
  api.register(a.chart,'tab','line');api.register(b.chart,'tab','line');
  assert(a.points.every(p=>p.style.opacity===''));assert(b.points.every(p=>p.style.opacity==='0'));
  scroll(b.chart);time(0);api.register(c.chart,'tab','line');
  assert(b.points.every(p=>p.style.opacity===''));assert(c.points.every(p=>p.style.opacity===''));assert.equal(queued(),0);
});
test('bar categories rise in order and stacked components share one baseline',()=>{
  const {api,scroll,time}=harness(),chart=new Node('svg');
  const bottom=new Node('rect',{x:40,y:100,height:100}),top=new Node('rect',{x:40,y:50,height:50}),next=new Node('rect',{x:90,y:60,height:140});
  chart.append(bottom,top,next);api.register(chart,'bars','bars');
  scroll(chart);time(0);time(100);
  assert(Number(bottom.getAttribute('height'))>0&&Number(bottom.getAttribute('height'))<100);
  assert(Math.abs(Number(top.getAttribute('y'))+Number(top.getAttribute('height'))-Number(bottom.getAttribute('y')))<1e-8);
  assert.equal(next.style.opacity,'0');
  time(500);assert.equal(bottom.getAttribute('height'),'100');assert.equal(top.getAttribute('y'),'50');assert.equal(next.style.opacity,'');
});
test('map bubbles, heatmap cells and donut sweep restore their original appearance',()=>{
  const {api,scroll,time}=harness();
  const map=new Node('svg'),bubble=new Node('circle',{class:'ia-map-bubble',r:12});map.append(bubble);
  api.register(map,'map','map');scroll(map);time(0);time(100);assert(Number(bubble.getAttribute('r'))<12);time(300);assert.equal(bubble.getAttribute('r'),'12');
  const table=new Node('div'),row=new Node('tr'),name=new Node('th'),old=new Node('td'),newer=new Node('td'),missing=new Node('td',{class:'ia-heatmap-missing'});
  row.append(name,old,newer,missing);table.append(row);api.register(table,'heat','heatmap');
  assert.equal(name.style.opacity,'');assert.equal(missing.style.opacity,'');assert.equal(old.style.opacity,'0');scroll(table);time(400);time(500);assert(Number(old.style.opacity)>0);assert.equal(newer.style.opacity,'0');time(1000);assert.equal(newer.style.opacity,'');
  const donut=new Node('div');donut.style.background='conic-gradient(teal 0 90%, grey 90% 100%)';
  api.register(donut,'donut','donut');assert(donut.style.background.includes('transparent'));scroll(donut);time(1100);time(1500);
  api.cancel('donut');donut.style.background='conic-gradient(teal 0 80%, grey 80% 100%)';api.register(donut,'donut','donut');assert(!donut.style.background.includes('transparent'));
});
test('reduced motion and keyboard focus leave charts fully visible',()=>{
  const a=harness(true),first=line();a.api.register(first.chart,'history','line');assert(first.points.every(p=>p.style.opacity===''));
  const b=harness(),second=line();b.api.register(second.chart,'history','line');second.chart.listeners.get('focusin')();assert(second.points.every(p=>p.style.opacity===''));
  const third=line();b.api.register(third.chart,'other','line');b.reduce();assert(third.points.every(p=>p.style.opacity===''));assert.equal(third.path.getAttribute('clip-path'),null);
});
