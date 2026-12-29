'use strict';
// Build 105: daylight in all seven arenas.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');
const ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];
const Sky=(()=>{const box={};box.globalThis=box;vm.runInNewContext(source('sky.js'),box);return box.LCRSky;})();
const skyCode=source('sky.js'),gl=source('roadgl.js');

test('shadows fall away from the sun that is painted in the sky',()=>{
 const third=skyCode.slice(skyCode.indexOf('const third=`')),paint=third.slice(third.indexOf('vec3 shoot('),third.indexOf('\n`;'));
 // One sun for each arena, in the order the painting asks for them. The last one has no number: it is the Pier.
 const parts=paint.split(/if\(venue==(\d)\)\{\n/).slice(1),suns={};
 const sun=t=>t.match(/(?:sun|to)=normalize\(vec3\(([^)]+)\)\)/)[1].split(',').map(Number);
 for(let i=0;i<parts.length;i+=2)suns[parts[i]]=sun(parts[i+1]);
 suns[5]=sun(paint.slice(paint.lastIndexOf('}else{\n')));
 assert.deepEqual(Object.keys(suns).map(Number),[0,1,2,3,4,5,6]);
 const unit=v=>{const n=Math.hypot(...v);return v.map(k=>k/n);};
 for(const [i,at] of Object.entries(suns)){
  const a=unit(at),b=unit([...Sky.mood(+i,2).key]),same=a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  assert.ok(same>.985,ARENAS[i]+': the light comes from elsewhere, '+same.toFixed(3));
 }
});

test('no variable in the skies hides the function that puts the lamps out',()=>{
 // GLSL lets a local name cover a function, and then the whole sky fails to
 // compile and the game loses WebGL.
 assert.match(skyCode,/float dark\(\)\{return hour>1\?0\.:1\.;\}/);
 for(const name of ['dark','mist','clear','clouds','range','cumulus'])assert.doesNotMatch(skyCode,new RegExp('\\b(float|vec2|vec3|vec4|int|bool) '+name+'\\b(?!\\()'),name);
});

test('everything the sun changes in the shaders waits for the sun',()=>{
 assert.match(gl,/vec3 sunlit\(vec3 c\)\{return c\*\(1\.-\.40\*day\.x\*/);
 assert.match(gl,/vec3 vergeInk\(\)\{if\(day\.x>0\.\)\{/);assert.match(gl,/vec3 slabInk\(\)\{if\(day\.x>0\.&&venue==0\)/);
 assert.match(gl,/if\(day\.x>0\.&&finishKind>2\.5\)base\*=/);
});

test('the simple picture draws every arena under every sky, in any weather',()=>{
 // Without WebGL the airport by day asked for more flakes than there are, and the match stopped.
 const finite=(a,what)=>{for(const n of a.flat(3))if(typeof n==='number'&&!Number.isFinite(n))assert.fail('non-finite '+what);};
 for(const arena of ARENAS){
  const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):(...a)=>finite(a,arena+' '+String(k)),set:()=>true});
  const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),LCRSky:Sky,Wreck:W};root.window=root;const box=vm.createContext(root);
  for(const f of ['landmarks','landmark-meshes','streets','scene3d'])vm.runInContext(source(f+'.js'),box);
  const s=W.create(0,arena,'classic','full');W.setupMatch(s,12,0,false);root.LCRStreets.prepare(s);
  for(const hour of [0,1,2])for(const w of [{wet:0,rain:0,fog:0,storm:0,lightning:0},{wet:1,rain:1,fog:1,storm:1,lightning:1}]){
   s.hour=hour;s.weather={...w};s.time+=.5;const before=JSON.stringify(s);
   root.LCR3D.draw(g,s,{w:1280,h:720,dt:.05,mode:'playing',flashes:[],shake:0,calm:false});
   assert.equal(JSON.stringify(s),before,arena+': drawing never edits the match');
  }
 }
});
