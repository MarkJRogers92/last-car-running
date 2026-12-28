'use strict';
// Build 95: the ground of four arenas rolls.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {W,A,setup}=require('./game-harness.cjs');
const H=require('../dist/hills.js'),S=require('../dist/sprint.js'),Routes=require('../dist/routes.js');
const HILLY=['fossil','drivein','suburbs','ironworks'],arena=(id='fossil',car=0)=>W.create(car,id,'classic','full');
const ground=(s,x,y)=>A.terrainAt(s,x,y).z;
// Put a car on the ground at (x,y), pointing and moving along a.
function stand(s,c,x,y,a=0,v=0){
 const q=A.terrainAt(s,x,y);
 Object.assign(c,{x,y,a,vx:Math.cos(a)*v,vy:Math.sin(a)*v,z:q.z,roadZ:q.z,grade:q.gx*Math.cos(a)+q.gy*Math.sin(a),deck:-1,airVz:0,safeUntil:0});
 return c;
}
// Only these two cars, on level terms, with nothing else in the way.
function duel(s,from,to){
 for(const c of s.cars)if(c.id>1)c.hp=0;
 s.props=s.props.filter(p=>p.kind==='wall');s.pickups=[];s.hazards=[];s.hulks=[];
 const a=Math.atan2(to[1]-from[1],to[0]-from[0]);
 return [stand(s,s.cars[0],...from,a),stand(s,s.cars[1],...to,a)];
}
const run=(s,n,cmd={})=>{const seen=[];for(let i=0;i<n;i++){s.events=[];W.step(s,cmd,1/60);seen.push(...s.events.map(e=>e.type));}return seen;};

test('only the four hilly arenas roll, and their land is the same every match',()=>{
 for(const {id} of W.ARENAS)assert.equal(A.rolling(arena(id)),HILLY.includes(id),id);
 const a=arena(),b=arena('fossil',5);
 for(const [x,y] of [[-2550,465],[2900,-2380],[-1200,2100]])assert.equal(ground(a,x,y),ground(b,x,y));
 assert.equal(H.landOf(arena('mall')),null);
 assert.equal(H.landOf(W.create(0,'fossil','classic')),null,'the small map stays flat');
});

test('roads climb real hills that a car can still drive',()=>{for(const id of HILLY){
 const s=arena(id);let peak=0,steep=0,up=0,n=0;
 for(const r of s.roads)for(let i=0;i+3<r.pts.length;i+=2){
  const [x,y,u,v]=r.pts.slice(i,i+4),len=Math.hypot(u-x,v-y);
  for(let d=0;d<len;d+=20){
   const q=A.terrainAt(s,x+(u-x)*d/len,y+(v-y)*d/len);
   peak=Math.max(peak,q.z);steep=Math.max(steep,Math.hypot(q.gx,q.gy));n++;if(q.z>20)up++;
  }
 }
 assert.ok(peak>200,'tallest road '+peak);assert.ok(steep>.3&&steep<.5,'steepest road '+steep);
 assert.ok(up/n>.6,'most road is off the old level');
}});

test('buildings, bridges, water and jump pads keep level ground',()=>{for(const id of HILLY){
 const s=arena(id);
 for(const p of s.props){
  // Woods and rocks belong on a hillside. Everything built does not.
  if(p.bridge!==undefined||Math.max(p.w,p.h)<140||['forest','pine','stone','cliff','scrap'].includes(p.style))continue;
  const z=[[0,0],[1,0],[1,1],[0,1],[.5,.5]].map(([u,v])=>ground(s,p.x+p.w*u,p.y+p.h*v));
  assert.ok(Math.max(...z)-Math.min(...z)<2.5,(p.name||p.style)+' at '+p.x+','+p.y+' tilts by '+(Math.max(...z)-Math.min(...z)));
  assert.ok(Math.abs((p.baseZ||0)-z[4])<2.5,'stands on the ground');
 }
 for(const b of s.bridges)for(const d of [-280,0,280]){
  const [x,y]=b.vertical?[b.x+d,b.y]:[b.x,b.y+d];
  assert.equal(ground(s,x,y),0,'room to pass under the bridge');
 }
 for(const p of s.pads)assert.ok(Math.abs(ground(s,p.x-100,p.y)-ground(s,p.x+100,p.y))<.5,'pad at '+p.x);
}});

test('the Drive-In screen, its forecourt and where it falls stay level',()=>{
 const s=arena('drivein');
 for(let x=350;x<=1500;x+=50)for(let y=150;y<=800;y+=50)assert.ok(Math.abs(ground(s,x,y))<.01,x+','+y);
});

test('a fast car leaves a sharp crest, lands once and stays on the ground after',()=>{
 let flew=0;
 for(const [x,y,a,id] of [[-400,-720,0],[2280,-2380,0],[-2950,465,0],[-3350,465,0,'drivein'],[4000,-1450,0,'drivein']]){
  const s=arena(id);for(const c of s.cars)if(c.id)c.hp=0;
  s.props=s.props.filter(p=>p.kind==='wall');s.pickups=[];s.hazards=[];
  const p=stand(s,s.cars[0],x,y,a,380);let air=0,launches=0;
  for(let i=0;i<150;i++){
   p.boost=100;p.a=a;s.events=[];W.step(s,{gas:1,steer:0,boost:true},1/60);
   launches+=s.events.filter(e=>e.type==='launch').length;
   assert.ok([p.x,p.y,p.z,p.vx,p.vy].every(Number.isFinite));
   assert.ok(p.z>ground(s,p.x,p.y)-1,'never under the ground');
   if(p.z>ground(s,p.x,p.y)+12)air++;
  }
  flew+=air>12;assert.ok(launches<=3);
 }
 assert.ok(flew>=4,'boosting over a crest flies on at least four of five roads, got '+flew);
 const s=arena();for(const c of s.cars)if(c.id)c.hp=0;
 const p=stand(s,s.cars[0],-2950,465,0,120);
 for(let i=0;i<120;i++){p.a=0;p.vx=Math.min(p.vx,150);W.step(s,{gas:.3,steer:0},1/60);assert.ok(p.z<ground(s,p.x,p.y)+10,'a slow car hugs the road');}
});

test('a hill costs speed going up and gives it back going down',()=>{
 const speed=(x,y,a)=>{const s=arena();for(const c of s.cars)if(c.id)c.hp=0;s.props=s.props.filter(p=>p.kind==='wall');s.pickups=[];s.hazards=[];
  const p=stand(s,s.cars[0],x,y,a,300);let v=0;for(let i=0;i<40;i++){p.a=a;W.step(s,{gas:1,steer:0},1/60);}return Math.hypot(p.vx,p.vy);};
 // The same stretch, both ways.
 const up=speed(-2950,465,0),down=speed(-2560,465,Math.PI),flat=speed(1000,465,0);
 assert.ok(ground(arena(),-2560,465)>ground(arena(),-2950,465)+60);
 assert.ok(up<down-60,'up '+up+' down '+down);assert.ok(flat>up&&flat<down+60);
});

test('guns reach a rival up or down a slope',()=>{
 for(const [from,to] of [[[-2950,465],[-2700,465]],[[-2700,465],[-2950,465]]]){
  const s=arena(),[p,r]=duel(s,from,to),hp=r.hp;
  assert.ok(Math.abs(p.z-r.z)>40,'a real slope between them');
  for(let i=0;i<90&&r.hp===hp;i++){Object.assign(r,{x:to[0],y:to[1],vx:0,vy:0,z:ground(s,...to),roadZ:ground(s,...to)});Object.assign(p,{x:from[0],y:from[1],vx:0,vy:0});W.step(s,{fire:true},1/60);}
  assert.ok(r.hp<hp,'hit from '+from);
 }
});

test('a crest hides a car from guns, sight and lock-on',()=>{
 const s=arena();let from,to;
 // Somewhere along a road two cars have a hilltop between them.
 for(const r of s.roads){for(let i=0;i+3<r.pts.length&&!to;i+=2){
  const [x,y,u,v]=r.pts.slice(i,i+4),len=Math.hypot(u-x,v-y);
  for(let d=0;d+520<len&&!to;d+=40){
   const at=t=>[x+(u-x)*t/len,y+(v-y)*t/len],a=at(d),b=at(d+520),m=at(d+260);
   if(ground(s,...m)>Math.max(ground(s,...a),ground(s,...b))+45){from=a;to=b;}
  }}if(to)break;}
 assert.ok(to,'there is a hill to hide behind');
 const [p,r]=duel(s,from,to),hp=r.hp;
 assert.equal(W.coverBetween(s,p,r),true);p.seeker=1;assert.equal(W.lockOn(s,p)??null,null);
 for(let i=0;i<120;i++){Object.assign(r,{x:to[0],y:to[1],vx:0,vy:0});Object.assign(p,{x:from[0],y:from[1],vx:0,vy:0});W.step(s,{fire:true},1/60);}
 assert.equal(r.hp,hp,'every round stops in the hillside');
 // The same distance on the level is an open shot.
 const q=arena('fossil'),[a,b]=duel(q,[900,465],[1420,465]);
 assert.equal(W.coverBetween(q,a,b),false);
});

test('two cars on one slope count as level, one in the air does not',()=>{
 const s=arena(),[p,r]=duel(s,[-2950,465],[-2800,465]);
 assert.ok(Math.abs(p.z-r.z)>20);assert.ok(A.apart(s,p,r)<1);
 r.z+=60;assert.ok(A.apart(s,p,r)>50);
 const m=arena('mall');assert.equal(A.apart(m,{x:0,y:0,z:5},{x:9,y:9,z:45}),40,'other arenas compare as before');
});

test('a wreck on a steep bank is as solid as one on the flat',()=>{
 const s=arena(),b=s.bounds;let best=null;
 for(let x=b.left+200;x<b.right-200;x+=25)for(let y=b.top+200;y<b.bottom-200;y+=25){
  const q=A.terrainAt(s,x,y),steep=Math.hypot(q.gx,q.gy);
  if((!best||steep>best.steep)&&!s.props.some(p=>x>p.x-120&&x<p.x+p.w+120&&y>p.y-120&&y<p.y+p.h+120))best={x,y,steep,a:Math.atan2(q.gy,q.gx)};
 }
 assert.ok(best.steep>.3,'a steep open bank: '+best.steep);
 const cs=Math.cos(best.a),sn=Math.sin(best.a);
 for(const type of [0,6,10]){
  // Nose to tail, straight up the bank, in the two bodies' own lengths.
  const len=require('../dist/dynamics.js').dimensions(type)[0],gap=len*2-3;
  const at=(d,z=ground(s,best.x+cs*d,best.y+sn*d))=>({type,a:best.a,x:best.x+cs*d,y:best.y+sn*d,z,roadZ:z,vx:0,vy:0,hp:1,spec:{mass:1}});
  for(const lift of [0,60]){
   const car=at(0),wreck={...at(gap),hp:0,spin:0,fuel:17,born:-9,deck:-1};
   car.z+=lift;car.vx=cs*200;car.vy=sn*200;
   const field={...s,cars:[car],hulks:[wreck],time:0};
   require('../dist/impact.js').pushHulks(field,1/60,(q,o,x,y)=>{o.x=x;o.y=y;return true;},require('../dist/dynamics.js').contact,[],A.apart);
   const hit=wreck.vx*cs+wreck.vy*sn>20;
   assert.equal(hit,!lift,lift?'a car in the air clears it':'driving into it shoves it, type '+type);
  }
 }
});

test('the school bus lays its stop line on the road, up a hill or down it',()=>{
 // The west climb is about as steep as a road gets.
 for(const [a,lift] of [[0,0],[Math.PI,0],[0,60]]){
  const s=arena('fossil',10),back=154*Math.cos(a),[bus,r]=duel(s,[-2790,465],[-2790-back,465-60]);
  stand(s,bus,-2790,465,a);W.step(s,{special:true,gas:0},1/60);
  assert.equal(s.stopLines.length,1);
  const line=s.stopLines[0],mx=(line.x1+line.x2)/2;
  assert.ok(Math.abs(ground(s,mx,465)-bus.z)>30,'the line is well above or below the bus');
  // Following the bus along the road, one tick short of the line.
  stand(s,r,mx-26*Math.cos(a),465,a,260);r.z+=lift;if(lift)r.airVz=1;
  s.events=[];W.step(s,{},1/60);
  assert.equal(s.events.some(e=>e.type==='crossingBrake'&&e.target===1),!lift,'heading '+a+', lifted '+lift);
 }
});

test('sparks and debris start on the hill and bounce along it',()=>{
 const s=arena(),[a,b]=duel(s,[-2790,465],[-2700,465]);
 W.damage(s,b,9999,a.id);W.step(s,{},1/60);
 const bits=s.crumbs.filter(c=>c.lies);
 assert.ok(bits.length>10,'a wreck throws pieces: '+bits.length);
 for(let i=0;i<60;i++){
  W.step(s,{},1/60);
  for(const c of s.crumbs)if(c.lies)assert.ok(c.baseZ+c.z>=ground(s,c.x,c.y)-.1,'a piece sank into the hill');
 }
 // Level arenas keep their old sparks, field for field.
 const flat=arena('mall');W.damage(flat,flat.cars[1],9999,0);
 assert.ok(flat.crumbs.length&&flat.crumbs.every(c=>!('lies' in c)&&!('baseZ' in c)));
});

test('a hard landing off a crest is reported with its force, a soft one is not hard',()=>{
 const s=arena(),[c]=duel(s,[-2790,465],[-3000,3000]),drop=h=>{
  stand(s,c,900,465,0,200);c.z+=h;c.airVz=-1e-3;c.leap=true;s.events=[];
  for(let i=0;i<240;i++){W.step(s,{gas:.4},1/60);const e=s.events.find(e=>e.type==='land'&&e.car===0);if(e)return e.force;s.events=[];}
 };
 const soft=drop(25),hard=drop(140);
 assert.ok(soft>=0&&soft<.5&&hard>soft+.2&&hard<=1,'soft '+soft+' hard '+hard);
});

test('flashes, shields and landing dust show at the height of the car',()=>{
 const q=setup({});q.run("setArena(1);start(true)");
 const seen=q.run(`(()=>{const c=state.cars[0];c.x=-2430;c.y=465;c.z=c.roadZ=LCRArenas.terrainAt(state,c.x,c.y).z;const out={floor:c.z,low:[]};
  for(const type of ['freezeHit','shield','shieldHit','emp','riptide','crossfire','afterburn','charged','transfer','land','launch']){
   flashes.length=0;eventFX({type,x:c.x,y:c.y,car:0,force:.8});
   if(!flashes.length||flashes.some(f=>f.z<c.z))out.low.push(type);
  }
  flashes.length=0;eventFX({type:'land',x:c.x,y:c.y,car:0,force:.8});out.hard=flashes.length;
  flashes.length=0;eventFX({type:'land',x:c.x,y:c.y,car:0});out.plain=flashes.length;return out;})()`);
 assert.ok(seen.floor>150);assert.deepEqual([...seen.low],[]);
 assert.equal(seen.plain,1);assert.ok(seen.hard>seen.plain,'a hard landing throws up more');
});

test('flat drawings are cut along the land without losing any of their area',()=>{
 const land=H.landOf(arena()),area=p=>Math.abs(p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-b[0]*a[1];},0)/2);
 for(const pts of [[[-2900,380,.3],[-2600,380,.3],[-2600,560,.3],[-2900,560,.3]],[[-2801,411,1],[-2713,455,1],[-2790,533,1]]]){
  const parts=[];H.drape(land,pts,p=>parts.push(p));
  assert.ok(parts.length>4);
  assert.ok(Math.abs(parts.reduce((n,p)=>n+area(p),0)-area(pts))<.5);
  for(const p of parts)for(const v of p)assert.ok(Math.abs(v[2]-pts[0][2]-H.height(land,v[0],v[1]))<1e-6);
 }
 const m=H.mesh(land);assert.ok(m.order.every(i=>i<m.verts.length/5));assert.ok(m.verts.every(Number.isFinite));
 // It is drawn in blocks. Together they hold every triangle once, and each lies in its own box.
 let next=0;
 for(const q of m.parts){
  assert.equal(q.from,next);next+=q.count;
  for(let i=q.from;i<next;i++){
   const [x,y,z]=m.verts.subarray(m.order[i]*5,m.order[i]*5+3);
   assert.ok(Math.abs(x-q.mx)<=q.rx+.01&&Math.abs(y-q.my)<=q.ry+.01&&z<=q.z);
  }
 }
 assert.equal(next,m.order.length);
 const pic=H.relief(land,1);assert.equal(pic.data.length,pic.w*pic.h*4);assert.ok(pic.data.some(Boolean));
});

test('rings, blast walls and glows follow the slope they happen on',()=>{
 const code=fs.readFileSync((process.env.LCR_DIST||__dirname+'/../dist')+'/scene3d.js','utf8'),take=n=>code.match(new RegExp('^function '+n+'\\(.*?^}','ms'))[0];
 const [x,y]=[-2700,465],show=(id,type)=>{
  const s=arena(id),land=H.landOf(s),z=ground(s,x,y),faces=[],glows=[];
  const run=new Function('root','scene','cam','gpu','add',`let hug=null;const soft=false,TAU=Math.PI*2,fxLevel=0,R=[1,0],limit=(v,a,b)=>Math.max(a,Math.min(b,v)),visible=()=>true,blastGain=()=>1,shards=()=>{},face=()=>{},chance=()=>.5,scorchMap=new WeakMap();
   ${['rolls','lay','bend','glowOn'].map(take).join('\n')}
   function additiveFace(p,...q){if(hug)return bend(p,a=>additiveFace(a,...q));add(p);}
   ${take('combatEffects')};return combatEffects;`)({LCRHills:H},s,{x:x-200,y,z:z+90},{halo:(p,r)=>glows.push([p,r])},p=>faces.push(p));
  run([{x,y,z:z+(type==='dust'?1:type==='shock'?14:16),type,color:'#ffffff',time:0,life:1}],.4,false,false);
  return {faces,glows,z,high:p=>H.height(land,p[0],p[1])};
 };
 for(const type of ['dust','blast','shock']){
  const {faces,glows,z,high}=show('fossil',type);
  assert.ok(faces.length>15,type);
  // Eight corners make a ball of fire, which hangs in the air.
  for(const p of faces.filter(q=>q.length<8).flat())assert.ok(p[2]-high(p)>-.5&&p[2]-high(p)<(type==='shock'?36:3),type+' '+(p[2]-high(p)));
  // From the driver's seat a glow is as wide as ever, wherever it hangs.
  const [[gx,gy,gz],r]=glows[0],size=r/Math.hypot(gx-x+200,gy-y,gz-z-90);
  assert.ok(size>.15&&size<.45,type+' '+size);
 }
});

test('the saucer ramp at the Drive-In throws a car up from the dune it stands on',()=>{
 for(const dir of [-1,1]){
  const s=arena('drivein'),q=s.attraction,p=stand(s,s.cars[0],q.x,q.y,dir<0?Math.PI:0,258);
  for(const c of s.cars)if(c.id)c.hp=0;
  assert.ok(ground(s,q.x,q.y)>50,'it stands on a dune');
  let high=0;for(let i=0;i<50;i++){W.step(s,{},1/60);high=Math.max(high,p.z-ground(s,p.x,p.y));}
  assert.ok(high>55,'height over the ground '+high);
 }
});

test('old times on ground that now rolls make way, and what they unlocked stays',()=>{
 const fast={car:3,splits:[60,120,180,240,300,360]},times={'fossil-combatRace-forward':900,'drivein-combatRace-reverse':700,'mall-combatRace-forward':800};
 const g=setup({render:true,saved:{'lcr-career-v29':JSON.stringify({sprints:{fossil:fast,drivein:fast,mall:fast},meets:{wins:{combatRace:3},times}})}});
 const c=g.run('career');
 assert.equal(c.sprints.fossil,undefined);assert.equal(c.sprints.drivein,undefined);assert.equal(c.sprints.mall.splits.at(-1),360);
 assert.equal(c.meets.times['fossil-combatRace-forward'],undefined);assert.equal(c.meets.times['drivein-combatRace-reverse'],undefined);assert.equal(c.meets.times['mall-combatRace-forward'],800);
 assert.equal(c.meets.wins.combatRace,3);
 assert.equal(g.run('feats.sprint.have(career)'),3);assert.equal(g.run('feats.sprintGold.have(career)'),3);
 g.run('saveCareer()');
 // A time set on the hills is kept from then on.
 const saved=JSON.parse(g.storage.get('lcr-career-v29'));saved.sprints.fossil=fast;
 const again=setup({render:true,saved:{'lcr-career-v29':JSON.stringify(saved)}});
 assert.equal(again.run('career').sprints.fossil.splits.at(-1),360);
 assert.equal(again.run('feats.sprint.have(career)'),3,'counted once');
});

test('a saved Fossil Falls route keeps its gates through both terrain changes',()=>{
 const s=arena(),p=s.cars[0],start={x:p.x,y:p.y,deck:-1},code=['LCR1','fossil',...S.courses.fossil.points.map(q=>[q[0],q[1],-1].map(n=>n.toString(36)).join(','))].join('.');
 const best={car:0,splits:[60,120,180,240,300,360]};
 const store=data=>{const m=new Map([['lcr-route-v1-fossil-0',JSON.stringify(data)]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
 const read=data=>Routes.library(store(data),W.GARAGE.length).read(s,start,0);
 const old=read({code,best}),hills=read({code,best,ground:95}),now=read({code,best,ground:97});
 if(!old)assert.fail('the route still opens');
 assert.equal(old.points.length,6);assert.equal(old.best,null);
 assert.deepEqual(hills.points,old.points);assert.equal(hills.best,null);assert.equal(now.best.splits.at(-1),360);
});

test('a browser without WebGL still draws the hills and the roads over them',()=>{
 const s=arena(),land=H.landOf(s),faces=[];
 const near=(x,y)=>H.sketch(land,{s,x,y,visible:()=>true,face:(pts,c,light,now,alpha,bias)=>faces.push({pts,light,bias})});
 near(-2700,465);
 assert.ok(faces.length>150&&faces.length<4000,'a fair number of shapes: '+faces.length);
 assert.ok(faces.every(f=>f.pts.flat().every(Number.isFinite)&&Number.isFinite(f.light)));
 // Each corner lies on the ground, and grass is sorted behind road, road behind paint.
 for(const f of faces)for(const [x,y,z] of f.pts)assert.ok(Math.abs(z-H.height(land,x,y))<1);
 assert.deepEqual([...new Set(faces.map(f=>f.bias))].sort((a,b)=>b-a),[190,75,60]);
 faces.length=0;H.sketch(land,{s,x:900,y:465,reach:300,visible:()=>true,face:(...a)=>faces.push(a)});
 assert.equal(faces.length,0,'level ground keeps its own tiles');
 const shades=(id,x)=>{const q=arena(id),all=new Set();H.sketch(H.landOf(q),{s:q,x,y:465,visible:()=>true,face:(p,c)=>all.add(c)});return all;};
 const sand=shades('drivein',-2900);assert.ok(sand.size>4&&!sand.has('#2c493f'),'no grass in the desert');assert.ok(shades('fossil',-2700).has('#2c493f'));
});

test('a blast on a hill lights the ground at its own height',()=>{
 const gl=fs.readFileSync(require.resolve('../dist/roadgl.js'),'utf8');
 assert.match(gl,/combatLight\(p,z\)/);assert.match(gl,/hill\?'groundLight\(p,spot\.z,glow,beam\);'/);
});

test('the page and the offline copy carry the land files in order',()=>{
 const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8'),at=n=>html.indexOf('src="'+n+'.js');
 assert.ok(at('land')>0&&at('land')<at('arenas')&&at('arenas')<at('hills')&&at('hills')<at('world'));
 assert.match(fs.readFileSync(require.resolve('../dist/sw.js'),'utf8'),/ land arenas hills /);
});

test('hazards that move or reach across a slope judge a car by the ground it is on',()=>{for(const id of HILLY){
 const s=arena(id),c=s.cars[0];for(const o of s.cars)if(o.id)o.hp=0;
 s.props=[];s.pickups=[];s.nextDrop=1e9;
 // The brightest spot of each map to try: the steepest open ground near the middle.
 let best=[0,0,0];
 for(let x=-2000;x<=3500;x+=50)for(let y=-1800;y<=2400;y+=50){const q=A.terrainAt(s,x,y),g=Math.hypot(q.gx,q.gy);if(g>best[0]&&g<.45)best=[g,x,y];}
 const [grade,x,y]=best,to=A.terrainAt(s,x,y),up=[to.gx/grade,to.gy/grade];assert.ok(grade>.3,id);
 const at=d=>{const X=x+up[0]*d,Y=y+up[1]*d;Object.assign(c,{x:X,y:Y,a:0,vx:0,vy:0,z:ground(s,X,Y),roadZ:ground(s,X,Y),airVz:0,hp:c.maxHp,spotted:0,burning:0,safeUntil:0,shield:0});};
 for(const d of [-60,60]){
  s.hazards=[{kind:'spotlight',x:x-220,y,cx:x,cy:y,r:100,orbit:220,speed:1e-6,phase:0}];at(d);W.step(s,{},1/60);
  assert.ok(c.spotted>0,id+' spotlight '+d);assert.ok(Math.abs(s.hazards[0].baseZ-ground(s,s.hazards[0].cx,s.hazards[0].cy))<.01);
  s.hazards=[{kind:'slagVent',x,y,r:90,period:7.5,phase:0,baseZ:to.z}];s.time=7;at(d);W.step(s,{},1/60);
  assert.ok(c.burning>0,id+' vent '+d);
 }
 s.hazards=[{kind:'spotlight',x:x-220,y,cx:x,cy:y,r:100,orbit:220,speed:1e-6,phase:0}];at(0);c.z+=90;c.airVz=1;W.step(s,{},1/60);
 assert.ok(!(c.spotted>0),'jumping over the light still works');
}});

test('the crane sets its containers down on the hillside, not over it',()=>{
 const Shows=require('../dist/shows.js');let n=0;
 for(let seed=1;seed<7;seed++){
  const s=arena('ironworks',seed);W.setupMatch(s,6,0,true);s.shows=Shows.setup(seed);s.shows.next=5;
  for(let i=0;i<60*20;i++){W.step(s,{gas:.6,steer:Math.sin(i/50+seed)*.5},1/60);s.events.length=0;s.cars[0].hp=100;}
  for(const p of s.props)if(p.feature==='container'){
   n++;const z=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>ground(s,p.x+p.w*u,p.y+p.h*v));
   assert.ok(p.baseZ<=Math.min(...z)+.5,'a corner hangs');assert.ok(Math.max(...z)-p.baseZ<18,'buried');
  }
 }
 assert.ok(n>=20,'enough of them come down: '+n);
});

test('what streets.js draws every frame stands on the hill, not under it',()=>{for(const id of HILLY){
 const {source}=require('./game-harness.cjs'),vm=require('node:vm');
 const root={LCRArenas:A,LCRHills:require('../dist/hills.js')};root.window=root;const box=vm.createContext(root);
 for(const f of ['landmark-meshes','streets','landmarks'])vm.runInContext(source(f+'.js'),box);
 const s=arena(id),low=[];let n=0,laid=false;root.LCRStreets.prepare(s);
 // One door in two is open, and a few things lie in pieces.
 s.props.filter(p=>p.feature==='shutter').forEach((p,i)=>{p.broken=!!(i%2);});
 for(const p of s.props.filter(p=>p.feature==='breakable'||p.kind==='kiosk').slice(0,6))p.broken=true;
 let deep=7;
 const see=(what,points)=>{n++;if(!laid&&points.every(p=>p[2]<ground(s,p[0],p[1])-deep))low.push(what+' '+points[0].map(Math.round));};
 const kit={s,cam:{x:0,y:0,z:300,a:0},time:3,hardware:true,quiet:false,visible:()=>true,obstructs:()=>false,skin(){},sign:(t,x,y,z)=>see('sign '+t,[[x,y,z]]),
  face:p=>see('face',p),deckFace(){},halo:p=>see('glow',[p]),panel:(p,t)=>see('board '+t,p),
  box:(x,y,w,h,z,t)=>see('box',[[x,y,z+t],[x+w,y,z+t],[x+w,y+h,z+t],[x,y+h,z+t]]),ground:(x,y,w,h,z)=>see('paint',[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]])};
 const lay=(x,y,z,draw)=>{assert.ok(Math.abs(z-ground(s,x,y))<9);laid=true;draw();laid=false;};
 root.LCRStreets.draw({...kit,lay});root.LCRPlaces.draw(kit);
 assert.ok(n>300,id+' '+n);assert.deepEqual([...new Set(low)].slice(0,12),[],id);
 // Without WebGL nothing is stored beforehand, so all of it is drawn here.
 // The foot of a statue may dig in a little further.
 deep=12;
 root.LCRStreets.draw({...kit,hardware:false,lay});
 assert.deepEqual([...new Set(low)].slice(0,12),[],id+' without WebGL');
}});

test('without WebGL, scenery that leans with a hill still stands on it',()=>{let n=0;for(const id of HILLY){
 const {source}=require('./game-harness.cjs'),vm=require('node:vm');
 const root={LCRArenas:A,LCRHills:require('../dist/hills.js')};root.window=root;const box=vm.createContext(root);
 for(const f of ['landmark-meshes','streets','landmarks'])vm.runInContext(source(f+'.js'),box);
 const s=arena(id),LEAN=['stone','forest','pine','cliff','scrap'];
 for(const p of s.props.filter(p=>p.kind==='wall'&&LEAN.includes(p.style))){
  const points=[],add=q=>{for(const v of q)if(v[0]>p.x-9&&v[0]<p.x+p.w+9&&v[1]>p.y-9&&v[1]<p.y+p.h+9)points.push(v);};
  const only={...s,props:[p],bridges:[],structures:[],portals:[],hazards:[]};
  root.LCRStreets.draw({s:only,cam:{x:0,y:0,z:300,a:0},time:3,hardware:false,quiet:false,visible:(x,y)=>Math.abs(x-p.x-p.w/2)<1&&Math.abs(y-p.y-p.h/2)<1,obstructs:()=>false,skin(){},sign(){},halo(){},panel(){},deckFace(){},
   face:add,box:(x,y,w,h,z)=>add([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]]),ground:(x,y,w,h,z)=>add([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]])});
  assert.ok(points.length>8,id+' '+p.style);
  // Every quarter of it has a foot on the ground, and nothing hangs far below.
  for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
   const near=points.filter(q=>(q[0]>p.x+p.w/2)===!!u&&(q[1]>p.y+p.h/2)===!!v).map(q=>q[2]-ground(s,q[0],q[1]));
   assert.ok(Math.min(...near)<12&&Math.min(...near)>-30,id+' '+p.style+' '+[p.x,p.y]+' '+Math.min(...near));
  }
  n++;
 }
}assert.ok(n>30,'walls '+n);});

// How far a sight line stays above the hills between an eye and a point.
const sightline=(H,land,e,p)=>{const d=Math.hypot(p[0]-e.x,p[1]-e.y),n=Math.ceil(d/6);let gap=Infinity;
 for(let i=1;i<n;i++){const t=i/n;gap=Math.min(gap,e.z+(p[2]-e.z)*t-H.height(land,e.x+(p[0]-e.x)*t,e.y+(p[1]-e.y)*t));}return gap;};
const lookout=(H,land,x,y,a,up=80)=>({x,y,z:H.height(land,x,y)+up,fx:Math.cos(a),fy:Math.sin(a),sp:.2,cp:.98,left:.85,right:.85});
test('whatever a hill is said to hide really is out of sight',()=>{
 for(const id of HILLY){
  const s=arena(id),land=H.landOf(s),b=s.bounds;let hidden=0,asked=0,missed=0;
  for(let k=0;k<26;k++){
   const pick=(q,m)=>((Math.sin(k*12.9898+q*78.233)*43758.5453)%1+1)%1*m;
   const e=lookout(H,land,b.left+300+pick(1,b.width-600),b.top+300+pick(2,b.height-600),pick(3,6.28),k%3?80:14),v=H.outlook(land,e);
   for(let j=0;j<120;j++){
    const d=250+pick(j+9,2400),a=(pick(j+400,1)-.5)*1.4,x=e.x+(e.fx*Math.cos(a)-e.fy*Math.sin(a))*d,y=e.y+(e.fy*Math.cos(a)+e.fx*Math.sin(a))*d,r=8+pick(j+900,120),top=H.height(land,x,y)+20+pick(j+1300,120);
    asked++;
    const rim=[];for(let q=0;q<8;q++)rim.push([x+Math.cos(q*.785)*r,y+Math.sin(q*.785)*r,top]);rim.push([x,y,top]);
    const seen=rim.some(p=>sightline(H,land,e,p)>0);
    if(v.hides(x,y,r,top)){hidden++;assert.ok(!seen,id+' hides something in plain sight at '+[x,y].map(Math.round));}else if(!seen)missed++;
   }
  }
  assert.ok(hidden>asked*.01&&hidden>missed*.25,id+' finds '+hidden+' of '+(hidden+missed)+' hidden things');
 }
});
test('the reflected street is drawn wherever level ground is in view, and only there',()=>{
 for(const id of HILLY){
  const s=arena(id),land=H.landOf(s),b=s.bounds;let none=0,part=0;
  for(let k=0;k<40;k++){
   const pick=(q,m)=>((Math.sin(k*12.9898+q*78.233)*43758.5453)%1+1)%1*m;
   const e=lookout(H,land,b.left+200+pick(1,b.width-400),b.top+200+pick(2,b.height-400),pick(3,6.28)),v=H.outlook(land,e).level;
   if(!v)none++;else if(v.v0>-1)part++;
   for(let j=0;j<160;j++){
    const d=30+pick(j+9,2600),a=(pick(j+400,1)-.5)*1.4,x=e.x+(e.fx*Math.cos(a)-e.fy*Math.sin(a))*d,y=e.y+(e.fy*Math.cos(a)+e.fx*Math.sin(a))*d,h=H.height(land,x,y);
    if(h>=19||sightline(H,land,e,[x,y,h])<.5)continue;
    const along=d*Math.cos(a),depth=along*e.cp-(h-e.z)*e.sp,side=d*Math.sin(a)/depth,up=(along*e.sp+(h-e.z)*e.cp)/depth;
    assert.ok(v&&side>=v.u0-.01&&side<=v.u1+.01&&up>=v.v0-.01&&up<=v.v1+.01,id+' misses level ground '+Math.round(d)+' ahead');
   }
  }
  assert.ok(none+part>0,id+' never saves any');
 }
});
test('headlights lie along the hill a car is climbing',()=>{
 const gl=fs.readFileSync(require.resolve('../dist/roadgl.js'),'utf8');
 // Every light and shadow of a car is measured from the plane it stands on.
 assert.match(gl,/float alongside\(vec2 q,float z,int i\)\{return z-dot\(q,pose\[i\]\);\}/);
 assert.match(gl,/castBeam\(q,alongside\(q,z,i\),i\)/);assert.match(gl,/here=alongside\(q,z,i\),lamp=castBeam\(q,here,i\)/);
 assert.match(gl,/uniform2fv\(u\.pose,pose\)/);assert.match(gl,/'optics','pose'/);
 // The formula itself, on the real roads: a climbing car lights the road ahead
 // about as well as it does on the flat, where a level beam ran into the hill.
 const body=/float castBeam\(vec2 q,float z,int i\)\{([\s\S]*?)\n\}/.exec(gl)[1].replace(/\b(float|vec4) (?=[a-z]+=)/g,'let ');
 const beam=require('node:vm').runInNewContext(`(q,z,i,lamps,optics)=>{const {exp,abs,floor,min,max}=Math,mod=(a,b)=>a-b*floor(a/b),step=(a,b)=>b<a?0:1,mix=(a,b,t)=>a+(b-a)*t,
  smoothstep=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t);};${body}}`);
 for(const id of HILLY){
  const s=arena(id),land=H.landOf(s);let lit=0,level=0,flat=0,n=0;
  for(const {pts} of s.roads)for(let i=0;i+3<pts.length;i+=2){
   const [x0,y0,x1,y1]=pts.slice(i,i+4),L=Math.hypot(x1-x0,y1-y0),c=(x1-x0)/L,e=(y1-y0)/L;
   for(let at=60;at<L;at+=110)for(const way of [1,-1]){
    const x=x0+c*at,y=y0+e*at,g=A.terrainAt(s,x,y),grade=(g.gx*c+g.gy*e)*way;
    if(grade<.12)continue;
    const lamps=[{x:29,y:g.z,z:1,w:0}],optics=[{x:9.5,y:11,z:0,w:0}];n++;
    for(const d of [70,110,150]){
     const z=H.height(land,x+c*way*d,y+e*way*d),q={x:d,y:9.5};
     lit+=beam(q,z-d*grade,0,lamps,optics);level+=beam(q,z,0,lamps,optics);flat+=beam(q,g.z,0,lamps,optics);
    }
   }
  }
  assert.ok(n>20,id+' has '+n+' climbs');assert.ok(lit>flat*.6,id+' lights '+(lit/flat).toFixed(2)+' of its climbs');assert.ok(lit>level*2,id+' was '+(level/flat).toFixed(2));
 }
});
test('a tree left out of the reflection has no puddle to stand in',()=>{
 for(const id of HILLY){
  const s=arena(id),land=H.landOf(s),b=s.bounds;let left=0;
  for(let k=0;k<24;k++){
   const pick=(q,m)=>((Math.sin(k*12.9898+q*78.233)*43758.5453)%1+1)%1*m;
   const e=lookout(H,land,b.left+300+pick(1,b.width-600),b.top+300+pick(2,b.height-600),pick(3,6.28)),v=H.outlook(land,e);
   for(let j=0;j<60;j++){
    const d=250+pick(j+9,2300),a=(pick(j+400,1)-.5)*1.3,x=e.x+(e.fx*Math.cos(a)-e.fy*Math.sin(a))*d,y=e.y+(e.fy*Math.cos(a)+e.fx*Math.sin(a))*d,z=H.height(land,x,y),r=10+pick(j+900,50),top=z+30+pick(j+1300,150);
    if(v.mirrors(x,y,r,z,top))continue;left++;
    for(const up of [z,(z+top)/2,top])for(const side of [-r,0,r]){
     // Where the eye would see that point of it in still water.
     const X=x-e.fy*side,Y=y+e.fx*side,t=e.z/(e.z+up),p=[e.x+(X-e.x)*t,e.y+(Y-e.y)*t],h=H.height(land,...p);
     assert.ok(h>=19||sightline(H,land,e,[...p,h])<.5,id+' leaves out a tree '+Math.round(d)+' ahead that a puddle shows');
    }
   }
  }
  assert.ok(left>0,id+' leaves none out');
 }
});
test('every wheel turns on the ground beneath it, up, down and across a hill',()=>{
 const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8').replace('root.LCR3D={draw};','root.LCR3D={draw,roadMotion,chassis};');
 const win={LCRArenas:A,LCRHills:H};win.window=win;require('node:vm').runInNewContext(src,win);
 const xs=[-19*.62,-19*.62,19*.59,19*.59],ys=[13,-13,13,-13];
 for(const id of HILLY){
  const s=arena(id),land=H.landOf(s),b=s.bounds,c=s.cars[0];let steep=0,n=0;
  for(let k=0;k<400&&steep<24;k++){
   const x=b.left+400+(k*617)%(b.width-800),y=b.top+400+(k*383)%(b.height-800),q=A.terrainAt(s,x,y),slope=Math.hypot(q.gx,q.gy);
   if(slope<.2||slope>.45)continue;
   // Nose uphill, downhill or across, creeping, so the springs have settled.
   const a=Math.atan2(q.gy,q.gx)+k%4*Math.PI/2+.3;steep++;
   s.cars=[c];
   for(let i=0;i<40;i++){stand(s,c,x+Math.cos(a)*i*.2,y+Math.sin(a)*i*.2,a,12);s.time+=1/60;win.LCR3D.roadMotion(s,false,false);}
   const m=win.LCR3D.chassis.get(c),ca=Math.cos(a),sa=Math.sin(a);
   for(let w=0;w<4;w++){
    const at=H.height(land,c.x+xs[w]*ca-ys[w]*sa,c.y+xs[w]*sa+ys[w]*ca),drawn=c.z+xs[w]*c.grade+ys[w]*m.bank+m.wheelZ[w];n++;
    assert.ok(Math.abs(drawn-at)<2.8,id+' wheel '+w+' is '+(drawn-at).toFixed(1)+' off the ground on a slope of '+slope.toFixed(2));
   }
  }
  assert.ok(n>60,id+' had '+n+' wheels to check');
  // Where the slope changes all at once, a wheel still stays under its arch.
  let worst=[0,0,0,0];
  // Probe the refined grid vertices as well as the space between them.
  for(const [sx,sy] of [[37,41],[land.cell,land.cell]])
  for(let x=b.left+300;x<b.right-300;x+=sx)for(let y=b.top+300;y<b.bottom-300;y+=sy){
   const q=A.terrainAt(s,x,y);if(q.gx*q.gx+q.gy*q.gy>.2)continue;
   for(const a of [0,.8,1.6,2.4]){const ca=Math.cos(a),sa=Math.sin(a),dx=xs[2]*ca-13*sa,dy=xs[2]*sa+13*ca,t=H.height(land,x+dx,y+dy)-q.z-dx*q.gx-dy*q.gy;if(t>worst[0])worst=[t,x,y,a];}
  }
  assert.ok(worst[0]>5,id+' has a sharp edge to try');
  let most=0;const [,x,y,a]=worst;s.cars=[c];
  for(let i=0;i<60;i++){stand(s,c,x-Math.cos(a)*(30-i)*.5,y-Math.sin(a)*(30-i)*.5,a,30);s.time+=1/60;win.LCR3D.roadMotion(s,false,false);most=Math.max(most,...win.LCR3D.chassis.get(c).wheelZ);}
  assert.ok(most<=3.5,id+' lifted a wheel by '+most.toFixed(1));
  // The body follows its four wheels, so what is left in each arch is small.
  const m=win.LCR3D.chassis.get(c),[up,lean,nose]=m.stance.map((v,i)=>v-m.slope[i]);
  for(let w=0;w<4;w++){const left=m.wheelZ[w]-up-ys[w]*lean-xs[w]*nose;assert.ok(Math.abs(left)<=1.8,id+' wheel '+w+' is '+left.toFixed(1)+' out of its arch');}
 }
});

test('leaving the ground and landing never snap the car to another pose',()=>{
 const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8').replace('root.LCR3D={draw};','root.LCR3D={draw,roadMotion,chassis};');
 const win={LCRArenas:A,LCRHills:H};win.window=win;require('node:vm').runInNewContext(src,win);
 for(const id of HILLY){
  const s=arena(id),b=s.bounds,c=s.cars[0];s.cars=[c];let tried=0;
  for(let k=0;k<400&&tried<12;k++){
   const x=b.left+400+(k*617)%(b.width-800),y=b.top+400+(k*383)%(b.height-800),q=A.terrainAt(s,x,y),slope=Math.hypot(q.gx,q.gy);
   if(slope<.2||slope>.4)continue;
   const a=Math.atan2(q.gy,q.gx)+.8,tilt=()=>Math.max(...was)-Math.min(...was);let was=null,most=0;tried++;
   const frame=up=>{
    stand(s,c,x,y,a,12);if(up){c.z+=up;c.grade=0;c.airVz=60;}
    s.time+=1/60;win.LCR3D.roadMotion(s,false,false);
    const m=win.LCR3D.chassis.get(c),now=m.stance&&[[23,13],[23,-13],[-23,13],[-23,-13]].map(([u,v])=>m.stance[0]+v*m.stance[1]+u*m.stance[2]);
    if(was&&now)most=Math.max(most,...now.map((v,i)=>Math.abs(v-was[i])));was=now;
   };
   for(let i=0;i<40;i++)frame(0);
   const level=tilt();
   for(let i=0;i<50;i++)frame(6);
   assert.ok(level>5&&tilt()<level*.1,id+' levels out in the air: '+tilt().toFixed(1)+' of '+level.toFixed(1));
   for(let i=0;i<40;i++)frame(0);
   assert.ok(Math.abs(tilt()-level)<.6,id+' lies on the slope again');
   assert.ok(most<level*.2,id+' moved a corner '+most.toFixed(1)+' of '+level.toFixed(1)+' in one frame');
  }
  assert.ok(tried>8,id+' had '+tried+' slopes');
 }
});

test('rain and snow stop at every roof a car can drive under',()=>{
 for(const id of ['mall','fossil','drivein','ironworks','suburbs','pier','airport']){
  const s=W.create(0,id,'classic','full'),gates=s.props.filter(p=>p.feature==='shutter');
  assert.ok(gates.length>0,id);
  for(const g of gates){
   const x=g.x+g.w/2,y=g.y+g.h/2,z=ground(s,x,y);
   assert.ok(A.sheltered(s,x,y,z+20),id+' passage '+g.name);assert.ok(!A.sheltered(s,x,y,z+160),'above its roof');
  }
  for(const b of s.bridges){
   const z=ground(s,b.x,b.y);
   assert.ok(A.sheltered(s,b.x,b.y,z+20),id+' under '+b.name);assert.ok(!A.sheltered(s,b.x,b.y,z+b.rise+20),'on top of it');
   assert.ok(!A.sheltered(s,b.vertical?b.x+b.r+30:b.x,b.vertical?b.y:b.y+b.r+30,z+20)||gates.length>0&&id==='mall','beside it');
  }
 }
 // The old mall keeps its roof, apart from the broken skylight in the middle.
 const s=W.create(0,'mall','classic','full');
 assert.ok(A.sheltered(s,200,465,20));assert.ok(A.sheltered(s,770,800,20));assert.ok(!A.sheltered(s,770,350,20));assert.ok(!A.sheltered(s,2300,465,20));
 // A glass roof that has come down keeps nothing dry.
 assert.ok(A.sheltered(s,-990,465,20));s.night={sites:[{fellAt:3}]};assert.ok(!A.sheltered(s,-990,465,20));assert.ok(A.sheltered(s,200,465,20));
});
