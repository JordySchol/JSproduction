const {test}=require('node:test');
const assert=require('node:assert/strict');
const {crop,particleProgress,scanProgress,timeline}=require('../assets/js/home-intro.js');
test('cover crop matches centered object-fit for landscape and portrait panels',()=>{
  assert.deepEqual(crop(1448,1086,724,543),{sx:0,sy:0,sw:1448,sh:1086});
  const c=crop(1448,1086,100,100);
  assert.equal(c.sw,1086);assert.equal(c.sh,1086);assert.equal(c.sx,181);
});
test('particles fully converge before scanning, including maximum delay',()=>{
  for(const delay of [0,80,255]){
    assert.equal(particleProgress(0,delay),0);
    assert.equal(particleProgress(timeline.assemble,delay),1);
    assert.ok(particleProgress(900,delay)>=0&&particleProgress(900,delay)<=1);
  }
  assert.equal(scanProgress(timeline.assemble),0);
  assert.equal(scanProgress(timeline.scanEnd),1);
  assert.ok(timeline.end<3000);
});
