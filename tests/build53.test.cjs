'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source}=require('./game-harness.cjs');
const A=require('../dist/arenas.js'),W=require('../dist/world.js');

const pier=(mode='classic')=>W.create(0,'pier',mode,'full',0);
const root={};vm.runInNewContext(source('landmark-meshes.js'),{globalThis:root});
const meshes=root.LCRMeshes,kit=['coaster','carousel','droptower','helter','beacon','steamer','trawler','stall','palm'];
const water=s=>s.props.filter(p=>p.style==='water');
const inside=(x,y,p)=>x>p.x&&x<p.x+p.w&&y>p.y&&y<p.y+p.h;

test('Blackwater Pier climbs: three raised piers, a crest, two hills and an overpass',()=>{
 const s=pier(),z=(x,y)=>A.terrainAt(s,x,y).z;
 for(const x of [-1300,1700,3450]){
  assert.equal(z(x,1400),0);assert.equal(z(x,2100),60);
  assert.ok(z(x,1630)>20&&z(x,1630)<40,'ramp '+x);
 }
 assert.equal(z(-2000,2640),60);assert.equal(z(200,2640),90);assert.equal(z(4000,2640),60);
 assert.equal(z(-100,-1450),70);assert.equal(z(-400,880),80);
 assert.equal(s.bridges.length,1);
 for(const h of s.hills)if(h.kind==='slope')assert.ok(Math.abs(h.z1-h.z0)/(h.axis==='x'?h.w:h.h)<=.19,'grade '+[h.x,h.y]);
 // Every join is level, so no seam throws a car into the air.
 for(const h of s.hills)if(h.kind==='slope'){
  const m=h.axis==='x'?[[h.x-1,h.y+h.h/2,h.z0],[h.x+h.w+1,h.y+h.h/2,h.z1]]:[[h.x+h.w/2,h.y-1,h.z0],[h.x+h.w/2,h.y+h.h+1,h.z1]];
  for(const [x,y,want] of m)assert.ok(Math.abs(z(x,y)-want)<1,'join '+[x,y]);
 }
});

test('a car cannot jump the rail into the sea from any height',()=>{
 for(const [x,y,vx,vy] of [[200,2490,0,-700],[200,2790,0,700],[-1300,2000,700,0],[3450,2000,-700,0],[-2000,1420,0,700]]){
  const s=pier('explore'),c=s.cars[0];
  Object.assign(c,{x,y,vx,vy,a:Math.atan2(vy,vx),z:A.terrainAt(s,x,y).z+260,airVz:420,deck:-1});
  for(let i=0;i<240;i++){
   W.step(s,{gas:1},1/60);
   assert.ok(!water(s).some(p=>inside(c.x,c.y,p)),'in the water at '+[Math.round(c.x),Math.round(c.y),Math.round(c.z)]);
  }
  assert.ok(Math.abs(c.z-A.terrainAt(s,c.x,c.y).z)<140,'came back down');
 }
});

test('rivals use the raised ground and stay out of the water',()=>{
 const s=pier();let high=0;
 for(const c of s.cars.slice(1))c.hp=9999;
 for(let i=0;i<60*45;i++){
  s.cars[0].hp=9999;W.step(s,{},1/60);
  for(const c of s.cars){
   assert.ok([c.x,c.y,c.z].every(Number.isFinite));
   assert.ok(!water(s).some(p=>inside(c.x,c.y,p)),'car in water '+[c.x,c.y]);
   if(c.id&&c.z>40)high++;
  }
 }
 assert.ok(high>60,'rivals climbed for '+high+' frames');
});

test('the Build 53 seaside landmarks are in the library, on the map and clear of the decks',()=>{
 const s=pier();
 for(const key of kit){
  const {v,p,f}=meshes[key];
  assert.ok(v.length>150&&v.length%3===0&&v.every(Number.isInteger),key);
  for(const c of p)assert.match(c,/^\+?[0-9a-f]{6}$/,key);
  for(let j=0;j<f.length;j+=2+f[j]){
   assert.ok(f[j]>=3&&f[j+1]<p.length,key);
   for(let k=0;k<f[j];k++)assert.ok(f[j+2+k]*3<v.length,key);
  }
  assert.ok(s.structures.some(q=>q.mesh===key),key+' is placed');
 }
 for(const q of s.structures.filter(q=>['coaster','beacon','steamer','trawler'].includes(q.mesh))){
  const {v}=meshes[q.mesh],k=q.size*.001,c=Math.cos(q.angle),a=Math.sin(q.angle);
  const sea=water(s).find(p=>inside(q.x,q.y,p));assert.ok(sea,q.mesh+' stands in water');
  for(let i=0;i<v.length;i+=3)assert.ok(inside(q.x+(c*v[i]-a*v[i+1])*k,q.y+(a*v[i]+c*v[i+1])*k,sea),q.mesh+' overhangs a deck');
 }
 const track=meshes.coaster.path;
 assert.ok(track.length>100);
 for(let i=0;i<track.length;i++){
  const a=track[i],b=track[(i+1)%track.length];
  assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<25,'the coaster track has no gap at '+i);
 }
});

test('all eleven cars have their own rear plate',()=>{
 const list=source('roadgl.js').match(/for\(const plate of (\[[^\]]+\])\)list\.push\(\[plate,'#181b2b',plate==='TAXI-87'\?'#f2d249':'#efdfb9'\]\)/)[1];
 const plates=JSON.parse(list.replace(/'/g,'"'));
 assert.equal(plates.length,11);assert.equal(new Set(plates).size,11);
});
