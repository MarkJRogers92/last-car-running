'use strict';
// Build 106: daytime paint for the streets, and a sun you can see.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');
const ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];
const Sky=(()=>{const box={};box.globalThis=box;vm.runInNewContext(source('sky.js'),box);return box.LCRSky;})();
const gl=source('roadgl.js'),scene=source('scene3d.js'),streets=source('streets.js');

// Every colour an arena's fixed scenery is painted in, in the order it is drawn.
function colours(id,sunny){
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js')};root.window=root;const box=vm.createContext(root);
 for(const f of ['landmark-meshes','streets','dressing'])vm.runInContext(source(f+'.js'),box);
 const s=W.create(0,id,'explore','full'),before=JSON.stringify(s),list=[],shapes=[];
 root.LCRStreets.prepare(s);
 const see=(kind,c,lit)=>{list.push(c);shapes.push(kind+(lit?'*':''));};
 root.LCRStreets.draw({s,cam:null,time:s.time,hardware:true,visible:()=>true,...(sunny===undefined?{}:{sunny}),
  face(p,c,l,n,o,b,lit){see('f'+p.length,c,lit);},deckFace(p,c){see('d'+p.length,c);},box(x,y,w,h,z,t,c){see('b',c);},ground(x,y,w,h,z,c){see('g',c);},
  halo(){},panel(){},sign(){},skin(){},group(x,y,r,emit){emit();}});
 assert.equal(JSON.stringify(s),before,id+' stays untouched');
 return {list,shapes};
}
const parts=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);
// A grey that leans to navy or violet, the colour of a wall under street lamps.
const nightly=c=>{const [r,g,b]=parts(c),top=Math.max(r,g,b),low=Math.min(r,g,b);if(!(b>g)||top-low<.03)return false;
 const hue=top===b?240+60*(r-g)/(top-low):360-60*(b-g)/(top-low);return hue>222&&hue<312&&((top-low)/top<.38||top<.26);};

test('the sun repaints every arena, and the night is left exactly as it was',()=>{
 for(const id of ARENAS){
  const plain=colours(id),night=colours(id,false),day=colours(id,true);
  assert.deepEqual(night.list,plain.list,id+': a night never hears of the day paint');
  // Only the paint may change. A shape that moved would throw another shadow.
  assert.deepEqual(day.shapes,night.shapes,id+': the same shapes');
  const unlit=q=>q.list.filter((c,i)=>typeof c==='string'&&c.length===7&&!q.shapes[i].endsWith('*'));
  const was=unlit(night).filter(nightly).length,left=unlit(day).filter(nightly).length;
  assert.ok(was>200,id+' '+was);assert.ok(left<was*.04,id+' still wears '+left+' of '+was+' night colours');
  for(const c of day.list)if(typeof c==='string'&&c[0]==='#')assert.match(c,/^#[0-9a-fA-F]{3,8}$/,id+' '+c);
 }
});

test('each arena has a look of its own by day, for every trade on its streets',()=>{
 const cut=(from,to)=>streets.slice(streets.indexOf(from),streets.indexOf(to,streets.indexOf(from)));
 const box={};vm.runInNewContext('const BOARDS=16,BRICK=13;'+cut('const styles={','\n};')+'\n};'+cut('const SUNLIT={','// A grey with a violet cast')+'globalThis.SUNLIT=SUNLIT;globalThis.styles=styles;',box);
 const {SUNLIT,styles}=box,walls=new Set();assert.deepEqual(Object.keys(SUNLIT),ARENAS);
 // Ground, rock and stacks are not buildings: `wash` alone looks after them.
 const open=new Set(['cliff','lawn','slag','scrap','yard','containers','stone','forest','pine','terrace','hillroad']);
 for(const id of ARENAS){
  const look=SUNLIT[id],trades=new Set(W.create(0,id,'explore','full').props.map(p=>p.style).filter(k=>styles[k]&&!open.has(k)));
  walls.add(look.stone+look.coats.join());assert.equal(look.span.length,2);assert.ok(look.coats.length>=4&&look.k>0&&look.k<1);
  assert.ok(trades.size>1,id);
  for(const trade of trades)assert.ok(look[trade],id+' has no daytime paint for '+trade);
 }
 assert.equal(walls.size,ARENAS.length);
 assert.equal(SUNLIT.ironworks.clad,13);assert.equal(SUNLIT.fossil.clad,16);
});

test('a map is built again when the sun comes up or goes down',()=>{
 assert.match(gl,/const paint=\+!!moodOf\(s\)\.day;/);assert.match(gl,/resident===s\.mapName&&coated===paint/);assert.match(gl,/resident=s\.mapName;coated=paint;/);
 // The fixed streets and the parts drawn each frame agree about the hour.
 assert.equal(scene.match(/sunny:sunUp\(s\)/g).length,2);
});

const part=(from,to)=>{const i=gl.indexOf(from);assert.ok(i>0,from);return gl.slice(i,gl.indexOf(to,i)+to.length);};
// Where the sun stands for a camera that looks along `a`, tilted down by `down`.
function sun(n,hour,{a=0,down=.1,stage='playing',still=false,post={}}={}){
 const view={fx:Math.cos(a),fy:Math.sin(a),sp:Math.sin(down),cp:Math.cos(down),lens:[0,0,1.6,2.8],z:40};
 return Function('air','post','stage','view','still','clock','ashore',part(' function sunlight(){','\n }')+'return sunlight();')(Sky.mood(n,hour),post,stage,view,still,7,0);
}

test('the sun only shines by day, in a match, and stands where it is painted',()=>{
 for(let n=0;n<7;n++){
  for(const hour of [0,1])assert.equal(sun(n,hour),null,ARENAS[n]+' at night');
  assert.equal(sun(n,2,{stage:'garage'}),null);assert.equal(sun(n,2,{post:null}),null,'an older card has no such pass');
  const key=Sky.mood(n,2).key,to=Math.atan2(key[1],key[0]),ahead=sun(n,2,{a:to}),away=sun(n,2,{a:to+Math.PI});
  assert.ok(Math.abs(ahead.x-.5)<1e-9&&ahead.y>1,ARENAS[n]+': straight ahead, above the picture');
  assert.ok(ahead.power>.9,ARENAS[n]);assert.equal(away.power,0,ARENAS[n]+': none from behind');
  // Look up until the sun is dead centre.
  const up=sun(n,2,{a:to,down:-Math.asin(key[2]/Math.hypot(...key))});assert.ok(Math.abs(up.x-.5)+Math.abs(up.y-.5)<1e-9);
  assert.ok(sun(n,2,{a:to+.3}).x>.5!==sun(n,2,{a:to-.3}).x>.5,'it swings the other way as you turn');
  assert.ok(ahead.heat>0&&ahead.heat<.0012,ARENAS[n]+' '+ahead.heat);assert.ok(Math.max(...ahead.tint)===1);
  for(const v of [...Object.values(ahead),...Object.values(away)].flat())assert.ok(Number.isFinite(v));
 }
});

test('calm eyes get a softer sun and air that stands still',()=>{
 const key=Sky.mood(2,2).key,a=Math.atan2(key[1],key[0]),loud=sun(2,2,{a}),soft=sun(2,2,{a,still:true});
 assert.ok(soft.power<loud.power*.5);assert.equal(soft.heat,0);assert.equal(soft.star,0);assert.equal(loud.star,1);
 assert.match(gl,/still=!!calm;/);assert.match(scene,/calm:calm\|\|o\.reduce/);
});

test('the sun passes can never take the picture down',()=>{
 const names=part("for(const name of ['eye','forward',","])");
 for(const shader of ['farFS','shaftFS','dazzleFS','grade']){
  const code=part('const '+shader+'=`','}`;');
  for(const [,list] of code.matchAll(/^uniform \w+ ([\w, ]+);/gm))for(const name of list.split(/,\s*/))assert.ok(names.includes("'"+name+"'")||name==='eye',shader+' '+name);
 }
 // The depth picture has a buffer of its own. On the main one, a change of
 // drawing size left two sizes in one buffer and the game lost WebGL.
 const measure=part('  function measure(){','\n  }');
 assert.match(measure,/bindFramebuffer\(gl\.FRAMEBUFFER,depth\.fb\)/);assert.doesNotMatch(measure,/full\.fb/);
 assert.match(measure,/if\(!works\)return false;/);assert.doesNotMatch(measure,/throw/);
 assert.match(gl,/if\(day&&!measure\(\)\)day=null;/);
 assert.match(part('const farFS=`','}`;'),/^precision highp sampler2D;/m,'depth needs every digit');
 // A new size makes the depth picture anew, and heat is skipped without it.
 assert.match(gl,/gl\.RGB\);sized=false;/);assert.match(gl,/uniform1f\(out\.heat,day\?\.heat\|\|0\)/);assert.match(part('const grade=`','}`;'),/if\(heat>0\.\)\{/);
});

test('every flash and every warm shade in the shaders waits for the sun',()=>{
 for(const line of gl.split('\n').filter(l=>/vec3\(1\.25,1\.10,\.83\)|vec3\(1\.17,1\.06,\.86\)|hot\+=.*keyWay\(\)|keyTint\(\)\*day/.test(l)))assert.match(line,/day\.x/,line.trim().slice(0,80));
 assert.match(gl,/if\(day\.x>0\.&&dot\(n,keyWay\(\)\)>\.05\)\{/);
 // How hot the air is belongs to the arena, not to a shader.
 for(let n=0;n<7;n++)assert.deepEqual([!!Sky.mood(n,0).heat,!!Sky.mood(n,1).heat,Sky.mood(n,2).heat>0],[false,false,true],ARENAS[n]);
});
