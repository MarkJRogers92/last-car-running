'use strict';
// Build 107: sun shadows for whatever stands by the road, a road of its own for
// every arena, and land that runs up to the horizon.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');
const ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];
const Sky=(()=>{const box={};box.globalThis=box;vm.runInNewContext(source('sky.js'),box);return box.LCRSky;})();
const gl=source('roadgl.js'),scene=source('scene3d.js'),sky=source('sky.js');
const part=(from,to,text=gl)=>{const i=text.indexOf(from);assert.ok(i>=0,from);return text.slice(i,text.indexOf(to,i)+to.length);};
const Streets=(()=>{
 // A sheet that writes down every line drawn on it, in order.
 const ink=[],g=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='stroke'?()=>ink.push([o.strokeStyle,o.lineWidth]):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):()=>{},set:(o,k,v)=>(o[k]=v,true)});
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),document:{createElement:()=>({getContext:()=>g})}};root.window=root;
 const box=vm.createContext(root);for(const f of ['landmark-meshes','streets','dressing'])vm.runInContext(source(f+'.js'),box);
 return {...root.LCRStreets,ink};
})();
const full=id=>W.create(0,id,'explore','full');

test('every piece that can be broken shows the sun its own outline and nothing else',()=>{
 for(const id of ARENAS){
  const s=full(id),pieces=s.props.filter(p=>['shutter','breakable','pump'].includes(p.feature)),before=JSON.stringify(s);
  assert.ok(pieces.length>0,id);
  for(const p of pieces){
   let corners=0,far=0;
   const see=(x,y,z)=>{assert.ok(Number.isFinite(x+y+z),id+' '+p.feature);corners++;far=Math.max(far,Math.abs(x-p.x-p.w/2)-p.w/2,Math.abs(y-p.y-p.h/2)-p.h/2);};
   Streets.draw({s,only:p,cam:{x:1e7,y:1e7,z:0},time:0,quiet:true,hardware:true,visible:()=>true,halo(){},panel(){},sign(){},ground(){},
    face:q=>q.forEach(v=>see(...v)),deckFace:q=>q.forEach(v=>see(...v)),box:(x,y,w,h,z,t)=>{see(x,y,z);see(x+w,y+h,t);}});
   assert.ok(corners>7,id+' '+p.feature+' has a shape');
   assert.ok(far<90,id+' '+p.feature+' drew something '+Math.round(far)+' away');
  }
  assert.equal(JSON.stringify(s),before,id+' stays untouched');
 }
 // Lamps, words and glass throw none, and the words are taken back.
 const outline=part('function outline(s,p){','\n}',scene);
 assert.match(outline,/if\(opacity>\.6\)/);assert.match(outline,/labels\.length=said;/);assert.match(outline,/finally\{gpu=was;/);
});

// The part that decides where the near picture lies, run on its own.
function under(s,view,air){
 const umbra=new Float32Array(4),consts=gl.match(/^const SPAN=\d+,STEP=\d+,AHEAD=\d+;/m)[0];
 return Function('s','view','air','umbra','root',consts+'let umbraOn=0;'+part(' function overcast(s){','\n }')+'overcast(s);return {on:umbraOn,umbra:[...umbra],SPAN,STEP,AHEAD};')
  (s,view,air,umbra,{LCRArenas:require('../dist/arenas.js')});
}

test('the near shadows follow the lens by day and are not there at night',()=>{
 for(let n=0;n<7;n++){
  const s=full(ARENAS[n]);
  for(const hour of [0,1])assert.equal(under(s,{x:0,y:0,fx:1,fy:0},Sky.mood(n,hour)).on,0,ARENAS[n]+' at night');
  assert.equal(under({...s,full:false},{x:0,y:0,fx:1,fy:0},Sky.mood(n,2)).on,0);
  for(const [x,y,a] of [[0,0,0],[733,-512,1.1],[-1410,905,3]]){
   const q=under(s,{x,y,fx:Math.cos(a),fy:Math.sin(a)},Sky.mood(n,2)),[u,v,far,wide]=q.umbra;assert.equal(q.on,1);
   // Held to a grid, so it is only drawn again now and then.
   assert.ok(u%q.STEP===0&&v%q.STEP===0);assert.ok(Math.abs(u-far)<=q.STEP/2+.01&&Math.abs(v-wide)<=q.STEP/2+.01);
   assert.ok((far-x)*Math.cos(a)+(wide-y)*Math.sin(a)>0||s.hills?.length,'it reaches further ahead than behind');
  }
 }
 // The shadows have faded out before the edge of the picture they come from.
 const {SPAN,STEP}=under(full('mall'),{x:0,y:0,fx:1,fy:0},Sky.mood(0,2)),rim=gl.match(/rim=smoothstep\((\d+)\.,(\d+)\.,/).slice(1).map(Number);
 assert.ok(rim[0]<rim[1]&&rim[1]+STEP/2<=SPAN/2,rim.join());
});

test('the near picture is drawn again only when something in it has changed',()=>{
 const follow=part('  function follow(','\n  }');
 assert.match(follow,/if\(allocated!==2\)return;/);assert.match(follow,/if\(stamp===drawn&&!restless\)return;/);
 for(const part_ of ['umbra[0]','umbra[1]','arrived','fallen','state','listings'])assert.ok(follow.match(/const stamp=\[(.+)\]\.join/)[1].includes(part_),part_);
 // Something broken later in the match still stands in a replay of the time before.
 const stands=Function(part(' const stands=',';')+'return stands;')();
 assert.equal(stands({},{time:9}),true);assert.equal(stands({broken:true,brokenAt:5},{time:9}),false);assert.equal(stands({broken:true,brokenAt:12},{time:9}),true);
 // The lesson swaps its target crate in the same list, which leaves the count alone.
 const pick=Function('const breakables=new WeakMap();let listings=0;'+part(' function knockables(s){','\n }')+'return s=>[knockables(s),listings];')();
 const s={props:[{kind:'wall',style:'shop'},{feature:'barrel'},{feature:'signal'},{id:'first'}]};
 const [list,times]=pick(s);assert.deepEqual(list,[{feature:'barrel'},{id:'first'}]);assert.deepEqual(pick(s),[list,times]);assert.equal(pick(s)[0],list);
 s.props.splice(3,1);s.props.push({id:'second'});
 assert.deepEqual(pick(s),[[{feature:'barrel'},{id:'second'}],times+1]);
});

test('each arena has a road of its own, and the numbers for it agree',()=>{
 const box={window:{}};vm.runInNewContext(source('materials.js'),box);const kit=box.window.LCRMaterials;
 // New surfaces go at the end: the older numbers are used all over the shaders.
 assert.deepEqual([...kit.names],['asphalt','tiles','concrete','brick','corrugated','stucco','siding','ground','slab','chippings','blacktop','setts']);
 assert.equal(+gl.match(/uniform float fine,span\[(\d+)\];/)[1],kit.names.length);assert.equal(+gl.match(/const LAYERS=(\d+)/)[1],kit.names.length);
 assert.equal(gl.match(/steep=\[([^\]]+)\]/)[1].split(',').length,kit.names.length);
 const rule=gl.match(/int roadSkin\(\)\{return (.+?);\}/)[1].replaceAll('==','===');
 const skins=ARENAS.map((_,venue)=>kit.names[Function('venue','return '+rule)(venue)]);
 assert.deepEqual(skins,['tiles','asphalt','chippings','slab','blacktop','setts','slab']);
 // The Ironworks and the airport both pour concrete, but wear it differently.
 const wear=part('vec3 roadWear(','\n}\n`;');
 for(const k of ['venue==1','venue==2','venue==3||venue==6','venue==4'])assert.ok(wear.includes('if('+k+')'),k);
 assert.match(wear,/if\(venue==0\)return base;/);
 // Flat ground, hills and everything raised above them share the one recipe.
 assert.match(gl,/const background=[^\n]*\+roadwork\+/);assert.match(gl,/const geomFS=[^\n]*\+roadwork\+/);
 assert.doesNotMatch(part('const roadwork=`','\n`;').slice(16,-2),/`/);
});

test('the way across a road runs from the kerb to the centre line',()=>{
 for(const id of ARENAS){
  const s=full(id),n=512,map=Streets.across(s,n),b=s.bounds;assert.equal(map.length,n*n);
  const at=(x,y)=>map[Math.min(n-1,Math.floor((y-b.top)/b.height*n))*n+Math.min(n-1,Math.floor((x-b.left)/b.width*n))];
  const pixel=Math.hypot(b.width,b.height)/n;
  for(const {width,pts} of s.roads)for(let i=0;i<pts.length-2;i+=2){
   const x=(pts[i]+pts[i+2])/2,y=(pts[i+1]+pts[i+3])/2;
   if(x<b.left||x>=b.left+b.width||y<b.top||y>=b.top+b.height)continue;
   assert.ok(at(x,y)>=255*(1-pixel/(width/2))-2,id+' centre line '+at(x,y));
  }
  // Nothing away from the roads is touched.
  let off=0;
  for(let k=0;k<n*n;k+=37){
   const x=b.left+(k%n+.5)*b.width/n,y=b.top+(Math.floor(k/n)+.5)*b.height/n;
   const gap=Math.min(...s.roads.flatMap(({width,pts})=>Array.from({length:pts.length/2-1},(_,i)=>{const [p,q,u,v]=pts.slice(i*2,i*2+4),l=(u-p)**2+(v-q)**2||1,t=Math.max(0,Math.min(1,((x-p)*(u-p)+(y-q)*(v-q))/l));return Math.hypot(x-p-t*(u-p),y-q-t*(v-q))-width/2;})));
   if(gap>0){off++;assert.equal(map[k],0,id);}
  }
  assert.ok(off>100,id);
 }
});

test('no kerb is painted across a junction',()=>{
 for(const id of ARENAS){
  const s=full(id);Streets.ink.length=0;Streets.surface(s);
  const edges=Streets.ink.map(q=>q[0]).lastIndexOf('#9e0000'),roads=Streets.ink.map(q=>q[0]).indexOf('#ff0000');
  assert.ok(edges>=0&&roads>edges,id+': every edge first, then every road');
  assert.equal(Streets.ink.filter(q=>q[0]==='#ff0000').length,s.roads.length);
 }
});

test('by day the distance takes the colour of the land, and the nights keep theirs',()=>{
 const nights=[[[.262,.282,.392]],[[.149,.255,.347],[.335,.405,.405]],[[.317,.15,.215],[.084,.112,.205]],[[.172,.216,.262]],[[.114,.129,.212],[.150,.205,.320]],[[.090,.179,.223],[.470,.360,.440]],[[.112,.140,.232],[.470,.318,.205]]];
 for(let n=0;n<7;n++){
  const day=[...Sky.mood(n,2).air];
  // Near white is what used to cut the map off from the hills behind it.
  assert.ok(Math.max(...day)<=.80&&(day[0]+day[1]+day[2])/3<.70,ARENAS[n]+' '+day);
  const have=[0,1].map(h=>[...Sky.mood(n,h).air].join());for(const air of nights[n])assert.ok(have.includes(air.join()),ARENAS[n]+' '+air);
 }
 // The far town keeps its lit windows at night, and by day it is villages.
 const town=part('void hamlet(','\n}\n',sky),day=town.slice(town.indexOf('if(hour>1){'),town.indexOf('continue;'));
 assert.ok(day.includes('village'));assert.match(town.slice(town.indexOf('continue;')),/vec3\(1\.35,\.80,\.32\)/);
 // One skyline rule for all seven.
 assert.match(sky,/ return mix\(air,col,smoothstep\(-\.004,\.040,z\)\*\.50\+\.50\*smoothstep\(-\.004,\.008,z\)\);\n\}/);
});

test('every new number the shaders ask for is one they are given',()=>{
 const names=part("for(const name of ['eye','forward',","])");
 for(const shader of ['sowVS','sowFS'])for(const [,list] of part('const '+shader+'=`','`;').matchAll(/^uniform \w+ ([\w, ]+);/gm))for(const name of list.split(/,\s*/))assert.ok(names.includes("'"+name+"'"),shader+' '+name);
 for(const name of ['umbra','umbraOn']){assert.ok(names.includes("'"+name+"'"),name);assert.match(gl,new RegExp('gl\\.uniform\\w+\\(u\\.'+name+','));}
});
