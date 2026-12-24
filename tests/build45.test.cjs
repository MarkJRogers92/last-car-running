'use strict';
// Check the packed models for holes, loose scraps and parts that miss the body.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W,carSource}=require('./game-harness.cjs');
const cars=(()=>{const ctx={window:{}};vm.runInNewContext(carSource(),ctx);return ctx.window.LCRCars;})();
const [,TRUCK,VAN,SWITCHBACK,HEARSE,IRONCLAD]=[0,1,2,3,4,5];

// Every triangle of a car's body, in game units.
function triangles(type){
 const [data,order]=cars[type].body,v=Buffer.from(data,'base64'),index=Buffer.from(order,'base64'),out=[];
 const point=i=>[0,2,4].map(o=>v.readInt16LE(i*12+o)/400);
 for(let k=0;k<index.length;k+=6)out.push([0,2,4].map(o=>point(index.readUInt16LE(k+o))));
 return out;
}
// Where a straight line along one axis meets the body.
function hits(body,axis,p,q){
 const [u,v]=[0,1,2].filter(i=>i!==axis),found=[];
 for(const [a,b,c] of body){
  const d=(b[v]-c[v])*(a[u]-c[u])+(c[u]-b[u])*(a[v]-c[v]);if(Math.abs(d)<1e-9)continue;
  const l=((b[v]-c[v])*(p-c[u])+(c[u]-b[u])*(q-c[v]))/d,m=((c[v]-a[v])*(p-c[u])+(a[u]-c[u])*(q-c[v]))/d,n=1-l-m;
  if(l>=-1e-6&&m>=-1e-6&&n>=-1e-6)found.push(l*a[axis]+m*b[axis]+n*c[axis]);
 }
 return found;
}
const span=(from,to,step)=>Array.from({length:Math.floor((to-from)/step)+1},(_,i)=>from+i*step+.013);

test('the Repo Truck has a solid tow bed',()=>{
 const body=triangles(TRUCK),top=span(-36,1,2.3).flatMap(x=>span(-13,13,1.9).map(y=>[x,y,Math.max(...hits(body,2,x,y))]));
 const bed=[...top].sort((a,b)=>a[2]-b[2])[top.length>>1][2];
 for(const [x,y,z] of top)assert.ok(z>bed-.4,`hole at ${x.toFixed(1)}, ${y.toFixed(1)}`);
});
test('the Switchback has a whole roof, and nothing hovers over it',()=>{
 const body=triangles(SWITCHBACK),line=span(-12,0,.9);
 for(const x of line)for(const y of span(-8.5,8.5,.55)){
  const top=Math.max(...hits(body,2,x,y));
  assert.ok(top>24&&top<25.6,`roof ${top} at ${x.toFixed(1)}, ${y.toFixed(1)}`);
 }
 // Pieces that touch share a corner or overlap. A piece that starts above the roof floats.
 const parent=new Map(),find=k=>{while(parent.get(k)!==k)k=parent.get(k);return k;},key=p=>p.map(n=>n.toFixed(2)).join();
 for(const t of body){const k=t.map(key);for(const i of k)if(!parent.has(i))parent.set(i,i);for(const i of k)parent.set(find(i),find(k[0]));}
 const low=new Map();for(const t of body)for(const p of t){const k=find(key(p));low.set(k,Math.min(low.get(k)??99,p[2]));}
 assert.ok(Math.max(...low.values())<25.4,'lowest edge of the highest part '+Math.max(...low.values()));
});
test('Switchback has clearance around both tyres and the shoulders sit under the flares',()=>{
 const body=triangles(SWITCHBACK),{axles:[rear,front,track],radius,width}=cars[SWITCHBACK];
 for(const x of [rear,front])for(const side of [-1,1]){
  const edge=(a,r)=>Math.max(...hits(body,1,x+Math.cos(a)*r,radius+Math.sin(a)*r).map(y=>side*y));
  for(let i=1;i<12;i++){
   const a=i*Math.PI/12;
   assert.ok(edge(a,radius)<track,'arch cuts through tyre at '+[x,side,i]);
   // Find the first edge. At the ends of the arch the bumper then curves in again.
   let gap=0;
   for(let j=1;j<=8;j++)if(edge(a,radius+j*.2)>track){gap=j*.2;break;}
   assert.ok(gap>0,'no arch within 1.6 units of the tyre at '+[x,side,i]);
  }
  const lip=Math.max(...[1,1.5,2].map(d=>edge(Math.PI/2,radius+d)));
  assert.ok(lip>track+width/2,'tyre sticks past the flare at '+[x,side]);
 }
});
for(const name of ['Free Sample','Flatliner','Undertow','Last Fare','Tilt'])test(name+' has room for both wheels beneath the fenders',()=>{
 const type=W.GARAGE.findIndex(c=>c.name===name),body=triangles(type),{axles:[rear,front,track],radius,width}=cars[type];
 for(const x of [rear,front])for(const side of [-1,1]){
  const edge=(dx,z)=>Math.max(...hits(body,1,x+dx,z).map(y=>side*y));
  const where=name+' '+[x,side];
  assert.ok(edge(0,radius)<track,'fixed hub over the spokes on '+where);
  for(let i=2;i<=10;i++){
   const a=i*Math.PI/12;
   assert.ok(edge(Math.cos(a)*radius,(1+Math.sin(a))*radius)<track,'arch cuts through the tyre on '+where+' at '+i*15+' degrees');
  }
  const lip=Math.max(...[.25,.5,.75,1,1.25,1.5,1.75].map(d=>edge(0,2*radius+d)));
  assert.ok(lip>track+width/2,'tyre extends past its fender or gap above wheel is too large on '+where);
 }
});
test('Tilt’s plate clears the bumper across the full face of the lettering',()=>{
 const tilt=W.GARAGE.findIndex(c=>c.name==='Tilt'),body=triangles(tilt),{plate:[low,high,centre]}=cars[tilt];
 // Match the tilted panel in scene3d.js, sampled just inside its border.
 for(const t of [.05,.5,.95])for(const y of [-3.9,-2,0,2,3.9]){
  const z=centre+(t-.5)*2.96,x=low+(high-low)*t-.5;
  const surface=Math.min(...hits(body,0,y,z));
  assert.ok(x<surface&&surface-x<2,'plate hidden or floating at '+[y,z]);
 }
});
test('Detention keeps solid panels under the rear trim and anchors the glow to the lenses',()=>{
 const bus=W.GARAGE.findIndex(c=>c.name==='Detention'),body=triangles(bus),{head,tail}=cars[bus];
 for(const side of [-1,1]){
  for(const x of span(-28,-12,.7))for(const z of [15.6,16.7,17.4])
   assert.ok(hits(body,1,x,z).some(y=>side*y>15),'missing side panel at '+[x,z,side]);
  for(const y of [9,11,13])for(const z of [12.5,14.7,18.3,21.4])
   assert.ok(hits(body,0,y*side,z).some(x=>x< -36),'missing rear panel at '+[y*side,z]);
 }
 for(const [x,y,z] of [head,tail]){
  const end=x<0?Math.min:Math.max;
  assert.ok(Math.abs(end(...hits(body,0,y,z))-x)<.4,'glow misses the lamp at '+[x,y,z]);
 }
});
test('the Flatliner has smooth bodywork round its rear wheels',()=>{
 const body=triangles(HEARSE),axle=cars[HEARSE].axles[0];
 for(const side of [-1,1])for(let i=0;i<=24;i++){
  const a=Math.PI*(.06+.88*i/24),x=axle+Math.cos(a)*7.5,z=6.4+Math.sin(a)*7.4;
  assert.ok(Math.max(...hits(body,1,x,z).map(y=>y*side))>12,`bite at ${x.toFixed(1)}, ${z.toFixed(1)}`);
 }
});
test('no old tyre tread is left on the Ironclad, and no old lamp on the Free Sample',()=>{
 for(const t of triangles(IRONCLAD))for(const [x,y,z] of t)assert.ok(Math.abs(y)<18.5,'scrap at '+[x,y,z]);
 const body=triangles(VAN);
 for(const y of span(14.4,17.4,.5))for(const z of span(17.6,20.6,.5))for(const side of [-1,1])
  assert.ok(Math.min(...hits(body,0,y*side,z))>-33.7,`lump at ${y*side}, ${z}`);
});

// The car drawing on its own, seen from a chosen spot.
function drawn(type,fraction,cam){
 const root={Wreck:W};root.window=root;const anchor='root.LCR3D={draw};';
 vm.runInNewContext(source('scene3d.js').replace(anchor,anchor+`
  root.drawCar=(c,at,renderer)=>{
   cam=at;gpu=renderer;fullMap=true;F=[1,0];R=[0,1];
   chassis.set(c,{time:0,stage:0,travel:0,heading:c.a,steer:0,spin:1,pitch:0,lean:0,bob:0,z:0,land:-1,axle:null,brakes:false});
   model(c,2,[],false,true,false,false,true);
  };`),root);
 const c=W.create(type,'suburbs','explore','full').cars[0],colours=new Set(),halos=[];
 Object.assign(c,{x:0,y:0,z:0,a:0,hp:0,paint:'#2f9bff'});c.hp=c.maxHp*fraction;const before=JSON.stringify(c);
 root.drawCar(c,cam,{body(){},add(){},panel(){},halo(p,r,col){halos.push([col,p]);},face(p,col){assert.ok(p.flat().every(Number.isFinite));colours.add(col);},car:kind=>cars[kind]});
 assert.equal(JSON.stringify(c),before);
 return {colours,halos};
}
test('a torn rear bumper matches its own car',()=>{
 const bar=['#2f9bff','#45444f','#a8abb4','#2f9bff','#34333e','#1d1c23'];
 for(let type=0;type<6;type++){
  const {colours}=drawn(type,.21,{x:-120,y:20,z:70});
  assert.ok(colours.has(bar[type]),W.GARAGE[type].name);
  assert.ok(!colours.has('#827378'),W.GARAGE[type].name+' no longer drags the plain slab');
 }
});
test('lamp glow stands clear of the bodywork only toward a camera it shines at',()=>{
 for(let type=0;type<6;type++){
  const nose=cars[type].head[0]+1,tail=cars[type].tail[0]-1;
  const at=(cam,col)=>drawn(type,1,cam).halos.filter(h=>h[0]===col).slice(0,2).map(h=>h[1][0]);
  const front={x:200,y:0,z:60},back={x:-200,y:0,z:60};
  for(const x of at(front,'#ffe2a6'))assert.ok(x>nose+6&&x<nose+10,'nose '+x);
  for(const x of at(back,'#ffe2a6'))assert.ok(Math.abs(x-nose)<.01);
  for(const x of at(back,'#ff2045'))assert.ok(x<tail-6&&x>tail-10,'tail '+x);
  for(const x of at(front,'#ff2045'))assert.ok(Math.abs(x-tail)<.01);
 }
});
