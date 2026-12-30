// Streets, elevations and original Blender scenery for the four full maps.
// Draw from the same footprints used by the world and the navigation map.
(function(root){
'use strict';
const TAU=2*Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const styles={
 lodge:['#845349','#f0aa52','#312c35'],camp:['#97644b','#ffe19b','#594038'],midway:['#b74a55','#ffc353','#483146'],
 garage:['#4d5469','#57edef','#252b42'],shop:['#59495a','#ffbf68','#292339'],bowling:['#724450','#ff7587','#261834'],
 station:['#415577','#81ddff','#152036'],cinema:['#853148','#ffd77d','#311c31'],record:['#5f497a','#fc73ce','#301d42'],
 ferry:['#536277','#79e5dc','#253649'],arcade:['#564379','#fb5af0','#221537'],rink:['#377293','#8dfff0','#203c5c'],food:['#a6535a','#ffcd6b','#50213c'],
 radio:['#8b4845','#ff7248','#35213c'],motel:['#a75258','#ff9e66','#3d2033'],service:['#825354','#ffdf70','#372838'],
 depot:['#605465','#ffc679','#32263c'],diner:['#863d55','#f996e3','#371c36'],gas:['#953e48','#ffb441','#45212d'],
 containers:['#574650','#f5bf62','#282636'],quarry:['#6a6563','#ffcc64','#312e31'],
 foundry:['#623c35','#ff8a3d','#2b1d1c'],smelter:['#553a3a','#ffbe4a','#291a1c'],
 slag:['#6a3220','#ff732e','#26120c'],scrap:['#564946','#ffb457','#2b211f'],
 suburb:['#5c5864','#ffd584','#2d2a38'],porch:['#70594d','#ffbe68','#382c26'],
 lawn:['#344f42','#88e2b2','#1f3028'],cliff:['#474b57','#8fa6c2','#272b36'],
 terrace:['#3b4252','#86b8e0','#202533'],hillroad:['#434959','#ffd278','#242936']
};
// What each building is made of: a layer of the surface textures, plus 10.
const TILE=11,CONCRETE=12,BRICK=13,STEEL=14,ROCK=15,BOARDS=16,EARTH=17,DECK=18,TERRACE=21,MOLTEN=22,WATER=23,SHOPGLASS=8,LAMPLIT=9;
const walls={ferry:STEEL,lodge:BOARDS,camp:BOARDS,porch:BOARDS,suburb:BOARDS,midway:BOARDS,garage:STEEL,quarry:STEEL,depot:STEEL,foundry:STEEL,
 smelter:BRICK,shop:BRICK,record:BRICK,bowling:BRICK,arcade:BRICK,radio:BRICK,service:CONCRETE,station:CONCRETE,diner:TILE,rink:TILE,
 cinema:CONCRETE,food:CONCRETE,motel:CONCRETE,gas:CONCRETE,terrace:CONCRETE,hillroad:CONCRETE};
// What each arena wears in the sun. The colours above were mixed for street
// lamps, and under a sun most of them turn into the same navy and violet.
// A row is walls, trim and, on a house, the roof. `coats` are blended into the
// walls by `k`, so neighbours differ. `stone` is what plain concrete is there,
// `span` a bridge's walls and coping, `door` the paint on roller doors and
// `clad` what the fronts are made of, where the night's cladding is not it.
const SUNLIT={
 mall:{stone:'#9d978b',door:'#5f8f88',k:.34,coats:['#c9b48f','#b06f55','#76a19c','#c79e5c'],span:['#a59f90','#c6bfad'],
  shop:['#b58a69','#e6dcc6'],record:['#4f938c','#ebe0c6'],bowling:['#b9584a','#ecdfc2'],station:['#a3aaa4','#55605e'],cinema:['#a8443a','#ecd9ae'],
  arcade:['#cc9d49','#5d483a'],rink:['#5fa3b5','#ebe6d6'],food:['#cc7450','#f0e2c4'],depot:['#a0967f','#5a5347'],garage:['#8b9a97','#4d5753']},
 fossil:{stone:'#8f8878',door:'#5c7444',k:.36,coats:['#a9764a','#7f6b45','#92593a','#9a8558'],span:['#8b8371','#a99d85'],clad:BOARDS,
  lodge:['#8f5f3b','#54392a','#35503a'],camp:['#9c6d45','#5c412c','#3a5238'],midway:['#c4603f','#f0dcac'],quarry:['#9d7142','#5c422b']},
 drivein:{stone:'#a88f79',door:'#4f9c92',k:.32,coats:['#dba877','#c9785a','#86b0a5','#e2c88f'],span:['#bd8d6d','#dbb390'],
  diner:['#c9d6cb','#b5473b'],depot:['#c09a72','#74503b'],service:['#dfbb88','#9c4b35'],gas:['#e2d3b2','#b13f2f'],radio:['#bb5a40','#f0ddb6'],
  motel:['#de8d70','#f1e4c9'],camp:['#a97a50','#6a4a33','#5d4030'],yard:['#a98968','#6a4c39']},
 ironworks:{stone:'#8d8072',door:'#64705f',k:.40,coats:['#a3492f','#87594a','#b57049','#7d5648'],span:['#96523b','#b67d5e'],clad:BRICK,
  foundry:['#9d4c34','#543c33'],smelter:['#ab5c3d','#5a4033'],depot:['#9e6c51','#59433b']},
 suburbs:{stone:'#9d988c',door:'#ddd5c3',k:.78,coats:['#e2dccb','#a5c2c7','#e2d09b','#b3c6a1','#dfb398'],span:['#aaa495','#c9c3b3'],roofs:['#4d3c34','#3d4847','#6b3a2b','#434b39'],
  suburb:['#dcd5c4','#f0ebdf'],porch:['#d9ceb6','#f0ebdf'],depot:['#b5674b','#ece4d3']},
 pier:{stone:'#a59d8d',door:'#5a938d',k:.62,coats:['#e6d9ba','#8dbdaf','#dc9c80','#85aebd'],span:['#aba391','#cbc3b0'],
  arcade:['#7ab3a6','#f1e8d5'],ferry:['#9dbab8','#ece6d7']},
 airport:{stone:'#a7a59c',door:'#4d6972',k:.42,coats:['#d0cdc2','#b1b9b7','#cabd9f','#a6aeac'],span:['#b4b1a6','#cfccc0'],
  station:['#c2bfb4','#5d6d71'],depot:['#c0b193','#6f624f'],service:['#cf9d5c','#5f5a4d'],garage:['#c6c9c5','#4e6c75'],shop:['#bdb5a4','#52666c'],
  motel:['#d2a186','#ece4d3'],diner:['#d0d6cf','#a8473b'],gas:['#dcd6c5','#b13f2f'],food:['#d0885c','#efe5cf'],arcade:['#7ba9a4','#eee6d4'],
  cinema:['#b05444','#ecdcb8'],record:['#6d9c97','#ece2cc'],radio:['#b9694c','#efe1c4']}
};
// A grey with a violet cast is a night colour. Give it back the plain tone of
// the arena's stone, as light as it was. Real blues and pinks stay.
const washed=new Map();
function wash(c,stone){
 if(typeof c!=='string'||c.length!==7)return c;
 const key=c+stone;let out=washed.get(key);if(out)return out;
 if(washed.size>4000)washed.clear();
 const part=q=>[1,3,5].map(i=>parseInt(q.slice(i,i+2),16)/255),q=part(c),to=part(stone),lum=v=>v[0]*.30+v[1]*.59+v[2]*.11;
 const [r,g,b]=q,top=Math.max(...q),low=Math.min(...q),ramp=(a,z,v)=>{const u=clamp((v-a)/(z-a),0,1);return u*u*(3-2*u);};
 let k=0;
 if(top>low&&b>g){
  const hue=top===b?240+60*(r-g)/(top-low):360-60*(b-g)/(top-low);
  k=ramp(206,217,hue)*(1-ramp(318,336,hue))*(1-ramp(.40,.62,(top-low)/top)*ramp(.27,.46,top));
 }
 const lift=1.1*lum(q)/lum(to);
 out=k?'#'+q.map((v,i)=>Math.round(255*clamp(v+(to[i]*lift-v)*k,0,1)).toString(16).padStart(2,'0')).join(''):c;
 washed.set(key,out);return out;
}
const heights={ferry:129,lodge:118,camp:78,midway:114,garage:143,shop:128,bowling:132,station:148,cinema:156,record:106,arcade:142,rink:131,food:113,radio:117,motel:128,service:101,depot:110,diner:87,gas:86,quarry:105,foundry:138,smelter:156,slag:22,scrap:90,suburb:112,porch:84,lawn:18,cliff:165};
const extras=[
 ['REX GATE','#ffe396','#442627'],['DEAD AIR','#ffd482','#183053'],['ROUTE 87','#9cf6fa','#22314d'],
 ['MOTEL','#ff84b3','#222039'],['TRANSIT','#f5fdff','#253b4c'],['RAM THROUGH','#fff6c0','#8e3530'],
 ['LOON LAKE','#dbf7fc','#1c4546'],['SHORTCUT','#ffe4fb','#552c89'],['STAR FLYER','#ffdeb1','#a73545'],
 ['BONE RUN','#eaffdc','#105453'],['INVASION','#91fff2','#412051'],['ORBIT GALLERY','#ffd1ee','#341d55'],
 ['TRAM LINE','#ffdc78','#351a3b'],['RAILGUN','#83fdff','#17384a'],['OVERDRIVE','#ffdf64','#51391d'],['MORTAR','#eeff79','#304126'],
 ['IRONWORKS','#ffba63','#351d1a'],['BLAST FURNACE','#ff823d','#2c1310'],['CRUSHER','#ffd77a','#3b251c'],['SLAG PIT','#ff6a2e','#28100a'],
 ['HILLCREST','#ffd878','#232b42'],['ELMWOOD','#88e2b2','#1f3028'],['CARNIVAL BLUFF','#ff9b48','#382032'],
 ['STAR MART','#72e8ff','#1d2a3f'],['CHAPEL RIDGE','#fff0c2','#2d2536'],['BELTWAY','#ffbe68','#262838'],
 ['SERVICE','#ffe2ad','#6e2f3d'],['OPEN 24H','#a8ffd6','#26333f'],['MALL ENTRANCE','#ffd9f1','#44204b'],['PRESS LINE','#ffd07a','#3a231b'],
 ['WEST PIER','#8ff4e6','#173a48'],['WHEEL PIER','#ffd98f','#4a2338'],['EAST PIER','#ff9fb2','#2b2748']
];
function signs(s){
 const list=extras.slice();
 for(const p of s.props){
  if(!p.name||list.some(([t])=>t===p.name))continue;
  const [,color,bg]=styles[p.style]||styles.depot;
  list.push([p.name,color,bg,p.style]);
 }
 for(const [name,ink] of stallsOf(s))list.push([name,ink,'#241d38']);
 return list;
}
// Every stall on the promenade sells something of its own, on both sides.
const STALLS=[['RING TOSS','#ffd98f','#d9596a','#f0e2c4'],['POPCORN','#ffb45e','#c9453f','#f5e6c0'],['HOT DOGS','#ffe08a','#d98a2e','#7a2f2c'],['DARTS','#7fe8d8','#2f9a97','#efe2c6'],
 ['CANDY FLOSS','#ff9ecb','#d76aa4','#f3e4ea'],['DUCK SHOOT','#ffe08a','#3d6fae','#efe2c6'],['LEMONADE','#fff08f','#d8b13a','#4b8f6a'],['COCONUTS','#a9efb0','#3f8a5f','#ecdcb8']];
const stallsOf=s=>{const n=s.structures?.filter(q=>q.mesh==='stall').length||0;return STALLS.slice(0,n);};
// What the breakable pieces say, and the star on the lamp-post banners.
const lettering={screen:'DEAD AIR',store:'OPEN 24H',doors:'MALL ENTRANCE',sign:'SERVICE',machine:'PRESS LINE'};
const STAR=Array.from({length:10},(_,i)=>[Math.sin(i*TAU/10)*(i%2?.42:1),Math.cos(i*TAU/10)*(i%2?.42:1)]);
const gridCache=new WeakMap(),meshCache=new WeakMap(),lampCache=new WeakMap();
// What rises above the ground floor: flats over the shops, pitched sheds and
// sawtooth mill roofs. dressing.js reads it too, to keep its clutter clear.
const hash=(...k)=>{let h=2166136261;for(const v of k)h=Math.imul(h^Math.round(v*4),16777619);h^=h>>>15;h=Math.imul(h,2246822519);return ((h^h>>>13)>>>0)/4294967296;};
const flats=['shop','record','bowling','station','arcade','rink','food','cinema'],sheds=['garage','depot','ferry','quarry','service'];
function storeys(s,p){
 const {x,y,w,h,style}=p,where=s.arena||'mall',along=w>=h,long=along?w:h,deep=along?h:w;
 if(p.feature||deep<120||long<150||root.LCRProps?.kindOf(s,p))return [];
 const clash=q=>{const dx=Math.max(0,p.x-q.x,q.x-p.x-w),dy=Math.max(0,p.y-q.y,q.y-p.y-h);return Math.hypot(dx,dy)<q.size*.36;};
 if(s.structures.some(clash))return [];
 const base=(p.baseZ||0)+(p.height||heights[style]||108)+4,part=(a,b,c,d)=>along?{x:x+a,y:y+c,w:b-a,h:d-c}:{x:x+c,y:y+a,w:d-c,h:b-a};
 if(style==='midway'){
  const r=Math.min(117,deep*.40),cx=x+w/2,cy=y+h/2;
  return [{kind:'pavilion',x:cx-r,y:cy-r,w:r*2,h:r*2,z:base,top:base+r*.78+34}];
 }
 if(flats.includes(style)&&(where==='mall'||where==='pier')){
  const n=clamp(Math.round(long/175),1,4),wide=(long-28)/n,list=[];
  for(let i=0;i<n;i++){
   const q=hash(x,y,i),floors=where==='pier'?q>.56?1:0:q>.82?3:q>.55?2:q>.26?1:0;
   if(!floors)continue;
   const back=hash(y,i,x)>.6?deep*.24:0,front=hash(i,x,y)>.5;
   list.push({kind:'flats',...part(14+i*wide+2,14+(i+1)*wide-2,14+(front?0:back),deep-14-(front?back:0)),z:base,floors,top:base+16+floors*46,tone:Math.floor(q*97)%4});
  }
  return list;
 }
 if(where==='ironworks'&&(style==='foundry'||style==='smelter')&&long>=420&&deep>=230){
  const list=[],n=Math.floor(long*.62/78),chimney=[x+w*.62-86,y+h*.36-34,x+w*.62+86,y+h*.36+34];
  for(let i=0;i<n;i++){
   const a=long*.19+i*78,q=part(a,a+74,22,deep-22);
   if(q.x<chimney[2]&&q.x+q.w>chimney[0]&&q.y<chimney[3]&&q.y+q.h>chimney[1])continue;
   list.push({kind:'saw',...q,along,z:base,top:base+42,tone:i});
  }
  return list;
 }
 if(sheds.includes(style)&&deep>=180)return [{kind:'shed',...part(5,long-5,5,deep-5),along,z:base,top:base+Math.min(64,deep*.17),tone:0}];
 return [];
}
// Draw the exhaust and its masonry from the same coordinates.
function chimneys(p,emit){
 if((p.style!=='foundry'&&p.style!=='smelter')||p.feature||p.w<154||p.h<92)return;
 const roof=(p.baseZ||0)+(p.height||heights[p.style]);
 for(let i=0;i<(p.style==='smelter'?3:1);i++)
  emit(p.x+p.w*.62+51*(i-1),p.y+p.h*.36,roof,roof+118+Math.abs(p.x+3*p.y+59*i)%143,i);
}
// Every lamp is rooted inside an existing solid footprint. Fittings above
// the lane are high enough to pass under, including on a charged jump.
function lamps(s){
 if(lampCache.has(s))return lampCache.get(s);
 const list=[];
 for(const p of s.props){
  if(!p.style||p.style==='ramp'||p.style==='foot'||p.style==='jet'||p.style==='wheel'||p.style==='water'||p.w+p.h<330)continue;
  const {x,y,w,h,style}=p,trees=['pine','forest','lake','pool','slag','stone','plinth','yard','scrap','containers'].includes(style)||!!root.LCRProps?.kindOf(s,p);
  const tall=(heights[style]||85)+(trees?56:38);
  const seed=Math.abs(Math.round(x*3+y*5));
  const color=style==='plinth'||style==='arcade'||style==='diner'?'#fc86ac':s.arena==='ironworks'||s.arena==='drivein'||style==='lodge'||seed%3===1?'#ffc172':'#87eaff';
  const sides=trees||w+h>751?2:1;
  for(let i=0;i<sides;i++){
   const d=i===0?-1:1;
   const axis=(seed+i)%2;
   const u=axis?d:0,v=axis?0:d;
   const a=x+w/2+d*(w/2-(u?8:29)),b=y+h/2+d*(h/2-(v?8:29));
   list.push({x:a,y:b,u,v,height:(p.baseZ||0)+tall,color,base:(p.baseZ||0)+(trees?0:heights[style]||75),owner:p});
  }
 }
 // The piers' lamps stand on the water side of the rail.
 if(s.arena==='pier'){
  const post=(x,y,u,v,n)=>{const base=root.LCRArenas.terrainAt(s,x+u*12,y+v*12).z;list.push({x,y,u,v,base,height:base+104,color:n%2?'#ffc172':'#87eaff'});};
  for(const x of [-1510,1490,3240])for(let i=0;i<4;i++)post(x+(i%2?424:-4),1590+i*245,i%2?-1:1,0,i);
  for(let i=0;i<16;i++)post(-2760+i*475,2834,0,-1,i);
 }
 lampCache.set(s,list);return list;
}
// Three channels are sufficient for the whole road network and two
// pools of colored light. This low-resolution mask is built once per map.
function surface(s){
 const cv=document.createElement('canvas');cv.width=cv.height=1024;
 const g=cv.getContext('2d'),b=s.bounds;
 g.scale(cv.width/b.width,cv.height/b.height);g.translate(-b.left,-b.top);
 g.fillStyle='#420000';g.fillRect(b.left,b.top,b.width,b.height);
 g.lineJoin='round';g.lineCap='round';
 // Every edge first, then every road, or an edge cuts across a junction.
 for(const [extra,ink] of [[14,'#9e0000'],[0,'#ff0000']])for(const {width,pts} of s.roads){
  g.beginPath();g.moveTo(pts[0],pts[1]);
  for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);
  g.lineWidth=width+extra;g.strokeStyle=ink;g.stroke();
 }
 for(const p of s.props){
  if(p.kind!=='wall'||p.style==='ramp'||p.style==='foot'||p.style==='jet'||p.style==='water')continue;
  for(const [i,a] of [[58,.14],[31,.21],[12,.34]]){
   g.fillStyle='rgba(0,0,0,'+a+')';g.fillRect(p.x-i,p.y-i,p.w+2*i,p.h+2*i);
  }
 }
 g.globalCompositeOperation='lighter';
 const pool=(x,y,r,warm)=>{
  const fill=g.createRadialGradient(x,y,0,x,y,r);
  fill.addColorStop(0,warm?'#00ea00':'#0000e6');fill.addColorStop(.6,warm?'#004d00':'#000056');
  fill.addColorStop(1,'#000000');g.fillStyle=fill;g.fillRect(x-r,y-r,r*2,r*2);
 };
 for(const t of lamps(s))pool(t.x+63*t.u,t.y+63*t.v,201,t.color!=='#87eaff');
 // Molten slag lights the ground all round its pit.
 for(const p of s.props)if(p.style==='slag')for(const i of [26,58,96,140]){g.fillStyle='#002c00';g.fillRect(p.x-i,p.y-i,p.w+2*i,p.h+2*i);}
 for(const q of s.structures)pool(q.x,q.y,q.size<200?150:361,q.mesh!=='planet'&&q.mesh!=='arch');
 for(const p of s.portals)pool(p.x,p.y,214,false);
 // The strip lights and wall lamps under each bridge.
 for(const b of s.bridges)for(const d of [-1,1])pool(b.x+(b.vertical?0:d*112),b.y+(b.vertical?d*112:0),190,true);
 return cv;
}
// How far across its road each point lies: 0 at the kerb, 255 on the centre
// line. Sand, tyre marks and mud follow it. The nearer road wins at a junction.
function across(s,size){
 const b=s.bounds,dx=b.width/size,dy=b.height/size,out=new Uint8Array(size*size);
 for(const {width,pts} of s.roads)for(let i=0;i<pts.length-2;i+=2){
  const r=width/2,[x,y,p,q]=pts.slice(i,i+4),u=p-x,v=q-y,l=u*u+v*v||1;
  const i0=Math.max(0,Math.floor((Math.min(x,p)-r-b.left)/dx)),i1=Math.min(size,Math.ceil((Math.max(x,p)+r-b.left)/dx));
  const j0=Math.max(0,Math.floor((Math.min(y,q)-r-b.top)/dy)),j1=Math.min(size,Math.ceil((Math.max(y,q)+r-b.top)/dy));
  for(let j=j0;j<j1;j++)for(let k=i0;k<i1;k++){
   const e=b.left+(k+.5)*dx-x,f=b.top+(j+.5)*dy-y,t=Math.max(0,Math.min(1,(e*u+f*v)/l));
   const near=255*(1-Math.sqrt((e-u*t)**2+(f-v*t)**2)/r);
   if(near>out[j*size+k])out[j*size+k]=near;
  }
 }
 return out;
}
// Indirect light from shop fronts, windows and the big illuminated landmarks.
// This is in world coordinates so a doorway lights the same patch of sidewalk,
// fender and spray. The fourth channel holds contact shade along the footing.
function spill(s,size){
 const b=s.bounds,dx=b.width/size,dy=b.height/size,pixels=new Uint8ClampedArray(size*size*4);
 const pool=(x,y,w,h,color,reach,power,shade,pitch=0)=>{
  const ink=parseInt(color.slice(1),16),r=ink>>16,g=ink>>8&255,blue=ink&255;
  const x0=Math.max(0,Math.floor((x-reach-b.left)/dx)),x1=Math.min(size,Math.ceil((x+w+reach-b.left)/dx));
  const y0=Math.max(0,Math.floor((y-reach-b.top)/dy)),y1=Math.min(size,Math.ceil((y+h+reach-b.top)/dy));
  for(let j=y0;j<y1;j++){
   const v=b.top+(j+.5)*dy-y,oy=Math.max(-v,v-h,0);
   for(let i=x0;i<x1;i++){
    const u=b.left+(i+.5)*dx-x,ox=Math.max(-u,u-w,0);
    const d=Math.sqrt(ox*ox+oy*oy);
    if(d>=reach)continue;
    const t=1-d/reach,k=(j*size+i)*4;
    const bay=pitch?1-.25*t*Math.cos((ox>oy?v:u)*TAU/pitch):1;
    const light=t*t*power*bay;
    pixels[k]+=r*light;pixels[k+1]+=g*light;pixels[k+2]+=blue*light;
    pixels[k+3]=Math.max(pixels[k+3],shade*Math.max(0,1-d/37)**2*255);
   }
  }
 };
 for(const p of s.props){
  if(!styles[p.style]||p.kind!=='wall'||p.feature||p.style==='lawn'||p.style==='cliff')continue;
  const {x,y,w,h,style}=p;
  const home=['porch','suburb','camp','lodge'].includes(style),shop=flats.includes(style)||style==='diner'||style==='midway';
  const plant=style==='smelter'||style==='foundry',model=root.LCRProps?.kindOf(s,p);
  pool(x,y,w,h,styles[style][1],shop?175:plant?189:122,model?.12:shop?.55:plant?.52:home?.26:.24,model?.35:.9,shop?67:home?88:128);
 }
 const icons={planet:'#69bfff',gallery:'#ff4797',arch:'#ff52b7',joystick:'#d153ff',ribcage:'#67ffe2',timber:'#ffaf4e',rex:'#ffcb68',hatchery:'#ffca7a',cascade:'#83dfff',gantry:'#ff8858',motel:'#fe4b82',rocket:'#ffd095',furnace:'#ff5b15',stacks:'#ff7235',crusher:'#ffa13b',ferris:'#ff8855',steeple:'#ffba6e',pierarcade:'#ef61d8',pierwheel:'#ffb95f',carousel:'#ffa466',helter:'#dc6eff',beacon:'#6fffe0'};
 for(const q of s.structures){
  const color=icons[q.mesh];
  if(color)pool(q.x,q.y,0,0,color,clamp(q.size*.94,145,390),.74,0);
 }
 return new Uint8Array(pixels.buffer);
}
// Where the pavements, car parks and worn earth are: red, green and blue.
// Edges stay crisp because the shader cuts each channel at its halfway point.
function plan(s){
 const cv=document.createElement('canvas');cv.width=cv.height=2048;
 const g=cv.getContext('2d'),b=s.bounds,where=s.arena||'mall',P=root.LCRProps,walk=P?.PAVED[where]||0;
 g.scale(cv.width/b.width,cv.height/b.height);g.translate(-b.left,-b.top);
 g.fillStyle='#000000';g.fillRect(b.left,b.top,b.width,b.height);
 g.lineJoin='miter';g.lineCap='butt';g.globalCompositeOperation='lighter';
 const road=(extra,color)=>{
  g.strokeStyle=color;
  for(const {width,pts} of s.roads){
   g.beginPath();g.moveTo(pts[0],pts[1]);
   for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);
   g.lineWidth=width+extra;g.stroke();
  }
 };
 // Gravel shoulders where there are no pavements, and a worn edge elsewhere.
 for(const [extra,c] of [[74,'#000038'],[52,'#000048'],[30,'#000060']])road(extra,c);
 if(walk)road(walk*2+8,'#ff0000');
 for(const p of s.props){
  if(!p.style||p.style==='water'||p.style==='ramp'||p.style==='foot'||p.style==='jet')continue;
  const d=P?.apron(s,p)||0;
  if(d){g.fillStyle='#ff0000';g.fillRect(p.x-d,p.y-d,p.w+2*d,p.h+2*d);}
  else for(const [i,c] of [[52,'#000030'],[34,'#000040'],[16,'#000060']]){g.fillStyle=c;g.fillRect(p.x-i,p.y-i,p.w+2*i,p.h+2*i);}
 }
 // Concrete where the planes stand.
 for(const q of [...bays(s),...s.aprons||[]]){g.fillStyle='#00ff00';g.fillRect(q.x,q.y,q.w,q.h);}
 // Trodden ground round every camp and stockpile, and the way in from the road.
 for(const q of P?.spots(s)||[]){
  const u=Math.cos(q.a),v=Math.sin(q.a),blob=(a,b,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(q.x+u*a-v*b,q.y+v*a+u*b,r,0,7);g.fill();};
  if(q.kind==='court'){g.fillStyle='#00ff00';g.save();g.translate(q.x,q.y);g.rotate(q.a);g.fillRect(-74,-50,150,100);g.restore();}
  for(const [a,b,r] of [[-24,-34,62],[-20,38,58],[26,-8,66]])for(const [k,c] of [[1.15,'#000028'],[.85,'#000030'],[.6,'#000030']])blob(a,b,r*k,c);
  let far=q.r;while(far<420&&P.roadGap(s,q.x+u*far,q.y+v*far)>0)far+=20;
  g.lineCap='round';
  for(const [w,c] of [[44,'#000038'],[24,'#000058']]){
   g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(q.x+u*50,q.y+v*50);
   g.quadraticCurveTo(q.x+u*far*.6-v*46,q.y+v*far*.6+u*46,q.x+u*far,q.y+v*far);g.stroke();
  }
  g.lineCap='butt';
 }
 // The carriageway wins over everything beside it.
 g.globalCompositeOperation='source-over';road(6,'#000000');
 // Buildings already cast into the depth map. Add only the placed trees
 // that have no solid silhouette there, using the same direction as the sky.
 const [u,v]={mall:[.8,-.36],fossil:[.94,.31],drivein:[.76,-.63],ironworks:[.8,.24],suburbs:[.83,.50],pier:[.63,.72],airport:[.72,-.46]}[where];
 g.globalCompositeOperation='destination-out';
 g.lineCap='round';
 for(const o of P?.fixed(s)||[]){
  if(!['maple','fir','palm','shrub'].includes(o.m))continue;
  const k=o.k||1,len=(o.m==='shrub'?12:o.m==='fir'?62:47)*k;
  g.strokeStyle='rgba(0,0,0,.30)';g.lineWidth=5*k;
  g.beginPath();g.moveTo(o.x,o.y);g.lineTo(o.x-u*len,o.y-v*len);g.stroke();
  g.fillStyle='rgba(0,0,0,.23)';g.beginPath();
  g.arc(o.x-u*len,o.y-v*len,len*.48,0,7);g.fill();
 }
 g.globalCompositeOperation='source-over';
 return cv;
}
// Rows of parking spaces, wherever a building stands well back from the kerb.
const bayCache=new WeakMap();
function bays(s){
 if(bayCache.has(s.roads))return bayCache.get(s.roads);
 const list=[],P=root.LCRProps;
 bayCache.set(s.roads,list);
 if(!P)return list;
 const parks=['garage','depot','motel','service','gas','diner','station','rink','bowling','cinema','food','suburb','ferry','arcade','shop','quarry','radio'];
 const solid=s.props.filter(p=>p.style!=='foot'),SPOT=44,NEAR=40,DEEP=70;
 for(const p of s.props){
  if(!parks.includes(p.style)||P.kindOf(s,p))continue;
  for(const [u,v] of [[0,1],[0,-1],[1,0],[-1,0]]){
   const wide=u?p.h:p.w,n=Math.floor((wide-24)/SPOT),X=p.x+p.w/2+u*p.w/2,Y=p.y+p.h/2+v*p.h/2;
   const at=(d,t)=>[X+u*d-v*t,Y+v*d+u*t];
   const free=t=>[NEAR,NEAR+DEEP/2,NEAR+DEEP].every(d=>[-SPOT/2,SPOT/2].every(e=>{
    const [x,y]=at(d,t+e);
    return P.roadGap(s,x,y)>9&&x>s.bounds.left+20&&x<s.bounds.right-20&&y>s.bounds.top+20&&y<s.bounds.bottom-20
     &&!(s.arena==='pier'&&y>1000)&&!(s.aprons||[]).some(q=>x>q.x-12&&x<q.x+q.w+12&&y>q.y-12&&y<q.y+q.h+12)&&Math.abs(root.LCRArenas.terrainAt(s,x,y).z-(p.baseZ||0))<1
     &&!solid.some(q=>q!==p&&x>q.x-8&&x<q.x+q.w+8&&y>q.y-8&&y<q.y+q.h+8);
   }));
   for(let i=0;i<n;){
    let m=i;while(m<n&&free((m+.5-n/2)*SPOT))m++;
    if(m-i>=3){
     const from=(i-n/2)*SPOT,to=(m-n/2)*SPOT,[x0,y0]=at(NEAR,from),[x1,y1]=at(NEAR+DEEP,to);
     list.push({x:Math.min(x0,x1),y:Math.min(y0,y1),w:Math.abs(x1-x0),h:Math.abs(y1-y0),z:p.baseZ||0,at,from,to,near:NEAR,deep:DEEP,spot:SPOT});
    }
    i=m+1;
   }
  }
 }
 return list;
}
// Runway 13/31, the taxiways and the stands where the planes park.
const DIGITS={1:[[.4,0,.2,1]],3:[[0,.84,1,.16],[0,.42,1,.16],[0,0,1,.16],[.8,0,.2,1]]};
function airside(s,paint,all){
 const A=root.LCRAirfield,white='#e4e3e6',yellow='#f0b429';
 if(!A)return;
 for(const p of all){
  const kind=A.roadKind(s,p.r*2);
  if(!kind)continue;
  const at=(k,j,z=.16)=>[p.x+p.u*k-p.v*j,p.y+p.v*k+p.u*j,z];
  const quad=(k,j,l,d,z)=>[at(k,j,z),at(k+l,j,z),at(k+l,j+d,z),at(k,j+d,z)];
  // Where another road for planes crosses this one, only one line goes on.
  const crossed=(k,wide)=>{const [x,y]=at(k,0);return all.some(t=>t!==p&&(A.roadKind(s,t.r*2)||!wide)&&Math.abs((x-t.x)*t.v-(y-t.y)*t.u)<t.r+4&&(x-t.x)*t.u+(y-t.y)*t.v>-t.r&&(x-t.x)*t.u+(y-t.y)*t.v<t.len+t.r);};
  const [cx,cy]=at(p.len/2,0),runway=kind==='runway';
  for(let k=runway?120:0;k<p.len-(runway?120:30);k+=runway?180:120){
   const quads=[],len=runway?96:120;
   if(!runway&&(crossed(k+4,true)||crossed(k+len-4,true)))continue;
   quads.push({pts:quad(k,runway?-4:-1.7,Math.min(len,p.len-k),runway?8:3.4,.16),c:runway?white:yellow,k:runway?.72:.8});
   if(runway)for(const d of [-1,1])quads.push({pts:quad(k-42,d*(p.r-20)-2.6,180,5.2,.17),c:white,k:.6});
   // Black tyre marks where the wheels meet the ground.
   if(runway&&(k>620&&k<1700||k>p.len-1700&&k<p.len-620))for(const [j,w,o] of [[-52,17,.3],[40,20,.34],[-16,11,.2],[18,9,.18]])quads.push({pts:quad(k-30,j,150,w,.12),c:'#08080c',k:o});
   const [x,y]=at(k+len/2,0);paint(x,y,Math.max(120,runway?p.r+60:80),quads);
  }
  if(runway)for(const [from,d,name] of [[330,1,'13'],[p.len-330,-1,'31']]){
   // Piano keys, the number and the touchdown blocks, read on the way in.
   const keys=[];
   for(let i=0;i<12;i++){const j=(i<6?-1:1)*(18+(i%6)*25+(i<6?14:0));keys.push({pts:quad(from-(d<0?110:0),j,110,14,.18),c:white,k:.72});}
   paint(...at(from+d*55,0),230,keys);
   const number=[];
   [...name].forEach((n,i)=>{
    for(const [u,v,w,h] of DIGITS[n]){
     // Across the runway from the driver's left, and up away from them.
     const j0=(-46+i*52+u*40)*d,k0=from+d*(170+v*84);
     number.push({pts:quad(k0,j0,d*h*84,d*w*40,.19),c:white,k:.72});
    }
   });
   paint(...at(from+d*212,0),150,number);
   const marks=[];
   for(const j of [-88,60])marks.push({pts:quad(from+d*430,j,d*130,28,.18),c:white,k:.62});
   paint(...at(from+d*495,0),180,marks);
  }
  // Two solid lines and two broken ones: hold here for the runway.
  if(!runway&&p.v)for(const k of [p.len-330]){
   const quads=[];
   for(const [i,o] of [[0,0],[1,12]])quads.push({pts:quad(k+o,-p.r+8,4,p.r*2-16,.17),c:yellow,k:.85});
   for(const o of [24,36])for(let j=-p.r+8;j<p.r-22;j+=28)quads.push({pts:quad(k+o,j,4,15,.17),c:yellow,k:.85});
   paint(...at(k+18,0),p.r+30,quads);
  }
 }
 // Joints between the slabs, and a yellow line that leads each nose in.
 for(const q of s.aprons||[]){
  for(let x=q.x;x<q.x+q.w-40;x+=300)for(let y=q.y;y<q.y+q.h-40;y+=300){
   const w=Math.min(300,q.x+q.w-x),h=Math.min(300,q.y+q.h-y),quads=[];
   for(let i=1;i<=3;i++){if(i*100<w+1)quads.push({pts:[[x+i*100-1.1,y,.10],[x+i*100+1.1,y,.10],[x+i*100+1.1,y+h,.10],[x+i*100-1.1,y+h,.10]],c:'#0b0d14',k:.34});if(i*100<h+1)quads.push({pts:[[x,y+i*100-1.1,.11],[x+w,y+i*100-1.1,.11],[x+w,y+i*100+1.1,.11],[x,y+i*100+1.1,.11]],c:'#0b0d14',k:.34});}
   const n=Math.abs(Math.sin(x*12.9+y*78.2)*43758.5)%1;
   if(n>.4)quads.push({pts:Array.from({length:9},(_,i)=>[x+w*(.3+.4*n)+(20+34*n)*Math.cos(i*TAU/9)*(1+.3*Math.sin(i*2.3)),y+h*.55+(15+22*n)*Math.sin(i*TAU/9),.13]),c:'#07080d',k:.24});
   paint(x+w/2,y+h/2,Math.hypot(w,h)/2+10,quads);
  }
 }
 for(const q of s.structures)if(q.mesh==='airliner'){
  const c=Math.cos(q.angle),n=Math.sin(q.angle),at=(u,v,z=.15)=>[q.x+c*u-n*v,q.y+n*u+c*v,z];
  const strip=(u,v,l,w,color,k,z=.15)=>({pts:[at(u,v,z),at(u+l,v,z),at(u+l,v+w,z),at(u,v+w,z)],c:color,k});
  const quads=[strip(-420,-1.7,700,3.4,yellow,.8),strip(228,-22,4,44,yellow,.85,.17)];
  // Keep out: the hatching under each engine and the box round the wing tips.
  for(const d of [-1,1]){
   for(let i=0;i<4;i++)quads.push({pts:[at(28+i*24,d*70),at(38+i*24,d*70),at(26+i*24,d*114),at(16+i*24,d*114)],c:'#d8503c',k:.62});
   quads.push(strip(-90,d*252-1.5,220,3,'#e4e3e6',.6),strip(-90,d<0?-250.5:114,3,136.5,'#e4e3e6',.5,.17),strip(127,d<0?-250.5:114,3,136.5,'#e4e3e6',.5,.17));
  }
  paint(q.x,q.y,470,quads);
 }
}
// Flush lamps: white and amber down the runway, blue along the taxiways' edge.
function beads(s){
 const A=root.LCRAirfield,list=[];
 if(!A||s.arena!=='airport')return list;
 const all=root.LCRProps?.runs(s)||[],flat=(x,y)=>all.filter(t=>{const dx=x-t.x,dy=y-t.y,k=dx*t.u+dy*t.v;return k>-1&&k<t.len+1&&Math.abs(dx*t.v-dy*t.u)<t.r-6;}).length;
 for(const p of all){
  const kind=A.roadKind(s,p.r*2);
  if(!kind)continue;
  const at=(k,j)=>[p.x+p.u*k-p.v*j,p.y+p.v*k+p.u*j],gap=kind==='runway'?210:176;
  for(let k=gap/2;k<p.len;k+=gap)for(const d of [-1,1]){
   const [x,y]=at(k,d*(p.r-7));
   if(flat(x,y)<2)list.push({x,y,color:kind==='runway'?k<900||k>p.len-900?'#ffb84a':'#fff3d6':'#4f86ff',r:kind==='runway'?30:27});
  }
  if(kind==='runway')for(const [k,color] of [[318,'#4dff9a'],[p.len-318,'#ff4a3c']])for(let i=-6;i<=6;i++){const [x,y]=at(k,i*26);list.push({x,y,color,r:24});}
 }
 return list;
}
// Crossings, stop lines, arrows, manholes and patched tarmac.
function markings(s,terrain=s){
 const out=[],where=s.arena||'mall',town=['mall','suburbs','pier','airport'].includes(where),all=root.LCRProps?.runs(s)||[];
 const height=(x,y)=>{const t=root.LCRArenas?.terrainAt?.(s,x,y);return !t?0:t.hill?.kind==='slope'?null:t.z;};
 const busy=[...s.pads,...s.portals,...s.pickups.map(q=>({x:q.x,y:q.y,r:44}))];
 const paint=(a,b,r,quads)=>{if(quads.length)out.push({a,b,r,quads});};
 const chance=(x,y)=>{const n=Math.sin(x*12.9898+y*78.233)*43758.5453;return n-Math.floor(n);};
 if(where==='airport')airside(s,paint,all);
 for(const p of all){
  // Planes have their own paint.
  if(root.LCRAirfield?.roadKind(s,p.r*2))continue;
  const at=(k,j,z)=>[p.x+p.u*k-p.v*j,p.y+p.v*k+p.u*j,z];
  const quad=(k,j,l,d,z)=>[at(k,j,z),at(k+l,j,z),at(k+l,j+d,z),at(k,j+d,z)];
  const covered=(k,j)=>{const [x,y]=at(k,j,0);return all.some(t=>t!==p&&Math.abs((x-t.x)*t.v-(y-t.y)*t.u)<t.r+3&&(x-t.x)*t.u+(y-t.y)*t.v>-1&&(x-t.x)*t.u+(y-t.y)*t.v<t.len+1);};
  const done=[];
  if(where!=='fossil')for(const q of all){
   const turn=p.u*q.v-p.v*q.u;
   if(q===p||Math.abs(turn)<.7)continue;
   const dx=q.x-p.x,dy=q.y-p.y,k=(dx*q.v-dy*q.u)/turn,l=(dx*p.v-dy*p.u)/turn;
   if(k<-1||k>p.len+1||l<-1||l>q.len+1)continue;
   for(const d of [-1,1]){
    const c=k+d*(q.r/Math.abs(turn)+24);
    if(c<30||c>p.len-30||done.some(e=>Math.abs(e-c)<90))continue;
    if([-.7,0,.7].some(j=>covered(c-14*d,j*p.r)||covered(c+34*d,j*p.r)))continue;
    const [x,y]=at(c,0,0),z=height(x,y);
    if(z===null||height(...at(c+d*60,0,0).slice(0,2))!==z)continue;
    // The baked street is still flat here. Consult the real hill so a row
    // of bright crossings doesn't run up the face of a steep climb.
    if(town&&root.LCRArenas?.rolling?.(terrain)){
     const {gx,gy}=root.LCRArenas.terrainAt(terrain,x,y);
     if(Math.hypot(gx,gy)>.18)continue;
    }
    done.push(c);
    const quads=[];
    if(town&&!busy.some(t=>Math.hypot(t.x-x,t.y-y)<(t.r||80)+30)){
     const n=Math.max(3,Math.round((2*p.r-26)/22)),gap=(2*p.r-26)/n;
     for(let i=0;i<n;i++)quads.push({pts:quad(c-15,-p.r+13+gap*(i+.5)-5,30,10,z+.16),c:'#c9c8cf',k:.5});
    }
    // Traffic keeps to the right on the way in.
    const side=-d,e=c+d*(town?27:4);
    quads.push({pts:quad(e-2.5,side>0?4:-p.r+7,5,p.r-11,z+.16),c:where==='ironworks'?'#d9944a':'#c9c8cf',k:.55});
    const tip=e+d*52,j=side*p.r*.5;
    if(tip+d*46>10&&tip+d*46<p.len-10&&!covered(tip+d*46,j)&&height(...at(tip+d*46,j,0).slice(0,2))===z){
     quads.push({pts:[at(tip,j,z+.16),at(tip+d*16,j-8,z+.16),at(tip+d*16,j+8,z+.16)],c:'#c9c8cf',k:.42});
     quads.push({pts:quad(tip+d*16,j-2.4,d*28,4.8,z+.16),c:'#c9c8cf',k:.42});
    }
    paint(x,y,p.r+110,quads);
   }
  }
  // Wear: tarmac patches, and a cast-iron cover now and then.
  if(where!=='mall')for(let k=70;k<p.len-60;k+=210){
   const [x,y]=at(k,0,0),n=chance(x,y),m=chance(y,x),j=(n-.5)*p.r*1.1,z=height(x,y);
   if(z===null||covered(k,0)||where==='pier'&&y>1050)continue;
   // Concrete, paving and blacktop get theirs from the road shader.
   const quads=where==='fossil'||where==='drivein'?[{pts:quad(k,j,34+60*m,18+26*n,z+.10),c:n>.5?'#0b0c12':'#3a3c48',k:.26}]:[];
   if(m>.55&&where!=='fossil'&&where!=='drivein'){
    const ring=r=>Array.from({length:8},(_,i)=>at(k+130+r*Math.cos(i*TAU/8),-j+r*Math.sin(i*TAU/8),z+.12+(r<9?.03:0)));
    if(!covered(k+130,-j))quads.push({pts:ring(9.5),c:'#14151c',k:.8},{pts:ring(7),c:'#3d404c',k:.75});
   }
   paint(x,y,170,quads);
  }
 }
 for(const q of bays(s)){
  const quads=[],n=Math.round((q.to-q.from)/q.spot),z=q.z+.16;
  const strip=(d0,d1,t0,t1)=>[[...q.at(d0,t0),z],[...q.at(d1,t0),z],[...q.at(d1,t1),z],[...q.at(d0,t1),z]];
  for(let i=0;i<=n;i++){const t=q.from+i*q.spot;quads.push({pts:strip(q.near+3,q.near+q.deep,t-1.3,t+1.3),c:where==='ironworks'?'#d9944a':'#d6d3d8',k:.5});}
  quads.push({pts:strip(q.near+3,q.near+5.6,q.from+1.3,q.to-1.3),c:'#d6d3d8',k:.5});
  paint(q.x+q.w/2,q.y+q.h/2,Math.hypot(q.w,q.h)/2+10,quads);
 }
 return out;
}
function lanes(s){
 if(gridCache.has(s))return gridCache.get(s);
 const runs=[];
 for(const {width,pts} of s.roads)for(let j=0;j<pts.length-2;j+=2){
  const [x,y,a,b]=pts.slice(j,j+4),len=Math.hypot(a-x,b-y);
  const u=(a-x)/len,v=(b-y)/len,prev=j?runs.at(-1):null;
  const seg={x,y,len,r:width/2,u,v,start:0,chain:runs.length};
  // At a bend the two kerbs share the same end points. Intersect the
  // offset lines along the angle bisector so the outside edge can't split.
  const dot=prev?prev.u*u+prev.v*v:0;
  if(dot>.99){
   prev.end=seg.begin=[-(prev.v+v)/(1+dot),(prev.u+u)/(1+dot)];
   seg.chain=prev.chain;seg.start=prev.start+prev.len;
  }
  runs.push(seg);
 }
 const pieces=[];
 for(const seg of runs){
  const {x,y,len,r,u,v}=seg;
  const open=(a,b)=>!runs.some(t=>{
   if(t.chain===seg.chain)return false;
   const dx=a-t.x,dy=b-t.y,along=dx*t.u+dy*t.v;
   return along>=-1&&along<=t.len+1&&Math.abs(dx*t.v-dy*t.u)<t.r;
  });
  for(let k=0;k<len;k+=88){
   const w=Math.min(len-k,88),a=x+u*(k+w/2),b=y+v*(k+w/2);
   const hInfo=s.hills?.length&&root.LCRArenas?.terrainAt?root.LCRArenas.terrainAt(s,a,b):null;
   if(hInfo?.hill?.kind==='slope')continue;
   const hz=hInfo?hInfo.z:0;
   const point=(i,j,h)=>{
    const t=(k+w/2+i)/len;
    const dx=(seg.begin?.[0]??-v)*(1-t)+(seg.end?.[0]??-v)*t;
    const dy=(seg.begin?.[1]??u)*(1-t)+(seg.end?.[1]??u)*t;
    return [a+u*i+dx*j,b+v*i+dy*j,h+hz];
   };
   const line=(i,j,l,d,z)=>[point(i,j,z),point(i+l,j,z),point(i+l,j+d,z),point(i,j+d,z)];
   const strip=[],shade=[],stone=[],dashes=[];
   // Carry the paint spacing around an arc, clipping a dash at each join.
   const paint=(out,offset,size,j,d,z)=>{
    const start=seg.start+k;
    for(let at=offset-start%88;at<w;at+=88){
     const from=Math.max(0,at),to=Math.min(w,at+size);
     if(to>from)out.push(line(from-w/2,j,to-from,d,z));
    }
   };
   for(const d of [-1,1]){
    const e=r*d,clear=t=>open(a+u*t-v*e,b+v*t+u*e);
    // The kerb runs right up to a junction and stops there.
    for(let i=0;i<8;i++){
     let n=i;
     while(n<8&&clear(-w/2+w*(n+.5)/8))n++;
     if(n===i)continue;
     const from=-w/2+w*i/8,long=w*(n-i)/8;
     strip.push(line(from,e-1,long,2.1,.13));shade.push(line(from,e+4*d,long,11*d,.105));
     // A kerbstone, and the gutter under its edge.
     if(root.LCRProps?.PAVED[s.arena||'mall'])stone.push([line(from,e+1.4*d,long,6*d,.12),line(from,e-5*d,long,3.6*d,.11)]);
     i=n;
    }
    if(r>128&&clear(0))paint(strip,0,18,e-10*d,3*d,.14);
   }
   if(open(a,b)&&!root.LCRAirfield?.roadKind(s,r*2)){
    if(seg.begin||seg.end)paint(dashes,27,34,-1.45,2.9,.15);
    else if(w>=38)dashes.push(line(-17,-1.45,34,2.9,.15));
   }
   pieces.push({a,b,r,strip,shade,dashes,stone});
  }
 }
 gridCache.set(s,pieces);return pieces;
}
function placed(item){
 if(meshCache.has(item))return meshCache.get(item);
 const source=root.LCRMeshes?.[item.mesh];
 if(!source)return [];
 const {v,p,f}=source,c=Math.cos(item.angle),a=Math.sin(item.angle),k=item.size*.001;
 const vs=[],faces=[],planes=new Map();
 for(let i=0;i<v.length;i+=3)vs.push([item.x+(c*v[i]-a*v[i+1])*k,item.y+(a*v[i]+c*v[i+1])*k,item.z+v[i+2]*k]);
 const colors=p.map(code=>({lit:code[0]==='+',color:'#'+code.replace('+','')}));
 for(let j=0;j<f.length;){
  const n=f[j++],{lit,color}=colors[f[j++]],pts=[];
  for(let i=0;i<n;i++)pts.push(vs[f[j++]]);
  const [x,y,z]=pts[0],[x1,y1,z1]=pts[1],[x2,y2,z2]=pts[2];
  const nx=(y1-y)*(z2-z)-(y2-y)*(z1-z),ny=(z1-z)*(x2-x)-(z2-z)*(x1-x),nz=(x1-x)*(y2-y)-(x2-x)*(y1-y);
  const l=Math.max(.001,Math.hypot(nx,ny,nz)),brightness=.78+.34*Math.max(-.48,(nz*.88-nx*.37+ny*.31)/l);
  const q={pts,color,lit,brightness:lit?1:brightness,bias:0};
  faces.push(q);
  // Panels and lettering set flush in a wall go a hair in front of it, or the
  // two flicker as you drive. The largest face of each plane stays put.
  const side=(Math.abs(nz)>.01*l?nz:Math.abs(ny)>.01*l?ny:nx)<0?-l:l,plane=[nx/side,ny/side,nz/side];
  const key=[...plane.map(u=>Math.round(u*50)),Math.round((plane[0]*x+plane[1]*y+plane[2]*z)*10+.137)].join();
  let size=0;
  for(let i=2;i<n;i++){
   const [a,b,c]=[0,i-1,i].map(t=>pts[t]);
   size+=Math.hypot((b[1]-a[1])*(c[2]-a[2])-(c[1]-a[1])*(b[2]-a[2]),(b[2]-a[2])*(c[0]-a[0])-(c[2]-a[2])*(b[0]-a[0]),(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]));
  }
  const top=planes.get(key);
  if(!top||size>top.size){if(top)top.face.bias=-1;planes.set(key,{size,face:q});}
  else q.bias=-1;
 }
 for(const q of faces)if(q.lit)q.bias=-2;
 meshCache.set(item,faces);return faces;
}
// All placements are authored and independent of the driver and start grid.
// Prepare the complete layout before the first turn, including the exits of
// both transfer rings. No asset requests or decoding happen along the route.
let layout;
function prepare(s){
 if(!s.full)return;
 // Garage previews, retries and rotating starts have separate game states
 // but share identical authored placements. Keep only the current layout.
 if(layout?.key===s.mapName){
  lampCache.set(s,layout.lamps);
  gridCache.set(s,layout.lanes);
  s.structures.forEach((item,i)=>meshCache.set(item,layout.meshes[i]));
 }else{
  layout={key:s.mapName,lamps:lamps(s),lanes:lanes(s),meshes:s.structures.map(placed)};
 }
}
function pavement({s,terrain,face,visible,group}){
 const lot=s.arena==='drivein',park=s.arena==='fossil',iron=s.arena==='ironworks',sub=s.arena==='suburbs',trim=sub?'#d9be8c':iron?'#e89c5e':lot?'#ffb66a':park?'#cbc598':'#c49eb9';
 const runs=lanes(s);
 const stoneColor=sub?'#8d909c':iron?'#7d675a':lot?'#a98672':'#8b8494';
 function paint({strip,shade,dashes,stone}){
  // Full detail is baked once; the plain canvas keeps the painted edge.
  if(group&&stone.length)for(const [kerb,gutter] of stone){face(kerb,stoneColor,1.12,false,.94);face(gutter,'#0a0b12',1,true,.42);}
  else for(const q of shade)face(q,'#101925',1,true,.38);
  if(!group||!stone.length)for(const q of strip)face(q,trim,1,true,.47);
  for(const dash of dashes)face(dash,sub?'#ffcf70':iron?'#ff9c42':lot?'#ffcb6a':park?'#bac6b5':'#8dcddd',1,true,.56);
 }
 if(!group){
  for(const run of runs)if(visible(run.a,run.b,run.r+48))paint(run);
  return;
 }
 for(const m of markings(s,terrain))group(m.a,m.b,m.r,()=>{for(const q of m.quads)face(q.pts,q.c,1,false,q.k);});
 // Store consecutive pieces in short runs for the frustum test.
 for(let i=0;i<runs.length;){
  const {a,b}=runs[i],start=i;
  let radius=0;
  while(i<runs.length){
   const q=runs[i],d=Math.hypot(q.a-a,q.b-b);
   if(d>700)break;
   radius=Math.max(radius,d+q.r+65);i++;
  }
  group(a,b,radius,()=>{for(let j=start;j<i;j++)paint(runs[j]);});
 }
}
const pieces=new WeakMap(),rings=new WeakMap();
// Yards, rock and woods that follow the slope they stand on.
const leans=new Set(['stone','forest','pine','cliff','yard','scrap','containers']);
function draw({s,terrain,cam,face,deckFace,box,ground,visible,sign,halo,panel,time,hardware,group,skin=()=>{},quiet=false,obstructs=()=>false,item,shade,calm=false,fallenMesh,steam,lay,sunny=false,only,me=s.cars?.[0]}){
 const fixed=!!group,sun=sunny?SUNLIT[s.arena||'mall']:null;
 if(sun){
  const was=[face,box,ground,deckFace],dry=c=>wash(c,sun.stone);
  face=(pts,c,light,now,opacity,bias,lit)=>was[0](pts,lit?c:dry(c),light,now,opacity,bias,lit);
  box=(x,y,w,h,z,t,c)=>was[1](x,y,w,h,z,t,dry(c));
  ground=(x,y,w,h,z,c,...look)=>was[2](x,y,w,h,z,dry(c),...look);
  deckFace=(pts,c,...look)=>was[3](pts,dry(c),...look);
 }
 const park=s.arena==='fossil',lot=s.arena==='drivein',iron=s.arena==='ironworks',sub=s.arena==='suburbs',pier=s.arena==='pier',air=s.arena==='airport',mall=!park&&!lot&&!iron&&!sub&&!pier&&!air;
 const rand=(n)=>((Math.imul(n,1664525)+1013904223)>>>0)/4294967296;
 // Draw something as if it stood at height 0, z higher up. Only for what is
 // drawn every frame: baked scenery is lifted as a whole when it is stored.
 const rolling=!!root.LCRArenas?.rolling?.(s);
 function raised(z,paint){
  if(!z)return paint();
  const was=[cam,face,box,ground,halo,panel,sign],up=pts=>pts.map(p=>[p[0],p[1],p[2]+z]);
  cam={...cam,z:cam.z-z};
  face=(pts,...look)=>was[1](up(pts),...look);
  box=(x,y,w,h,low,...rest)=>was[2](x,y,w,h,low+z,...rest);
  ground=(x,y,w,h,low,...rest)=>was[3](x,y,w,h,low+z,...rest);
  halo=(p,...look)=>was[4]([p[0],p[1],p[2]+z],...look);
  panel=(pts,name)=>was[5](up(pts),name);
  sign=(text,x,y,low,...look)=>was[6](text,x,y,low+z,...look);
  try{return paint();}finally{[cam,face,box,ground,halo,panel,sign]=was;}
 }
 // Pieces that fall over come to rest on the slope beside them.
 function strewn(z,paint){
  const was=[face,box],lift=(x,y)=>root.LCRArenas.terrainAt(s,x,y).z-z;
  face=(pts,...look)=>was[0](pts.map(p=>[p[0],p[1],p[2]+lift(p[0],p[1])]),...look);
  box=(x,y,w,h,low,...rest)=>was[1](x,y,w,h,low+lift(x+w/2,y+h/2),...rest);
  try{paint();}finally{[face,box]=was;}
 }
 // Without WebGL no scenery is stored and laid on the land, so whatever leans
 // with a hill is lifted here instead, corner by corner. z is the height it
 // was given as a whole. Long shapes go down in lengths, or their middles
 // would cut through a crest.
 function leaning(z,paint){
  if(!rolling||hardware)return paint();
  const was=[face,box,ground,halo],up=p=>[p[0],p[1],p[2]+root.LCRArenas.terrainAt(s,p[0],p[1]).z-z];
  const far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),mid=(a,b)=>a.map((v,i)=>(v+b[i])/2);
  face=(pts,...look)=>{
   const [a,b,c,d]=pts,long=pts.length===4?Math.max(far(a,b),far(c,d)):0,wide=long?Math.max(far(b,c),far(d,a)):0;
   if(Math.max(long,wide)<=240)return was[0](pts.map(up),...look);
   const m=long>=wide?mid(a,b):mid(b,c),n=long>=wide?mid(c,d):mid(d,a);
   for(const half of long>=wide?[[a,m,n,d],[m,b,c,n]]:[[a,b,m,n],[n,m,c,d]])face(half,...look);
  };
  ground=(x,y,w,h,low,c,light=1,...look)=>face([[x,y,low],[x+w,y,low],[x+w,y+h,low],[x,y+h,low]],c,light,...look);
  box=(x,y,w,h,low,t,c)=>{
   const v=[low,low+t].flatMap(k=>[[x,y,k],[x+w,y,k],[x+w,y+h,k],[x,y+h,k]]);
   for(const [a,b,d,e,light] of [[0,1,5,4,.67],[1,2,6,5,.94],[2,3,7,6,.77],[3,0,4,7,.53],[4,5,6,7,.98]])face([v[a],v[b],v[d],v[e]],c,light);
  };
  halo=(p,...look)=>was[3](up(p),...look);
  try{return paint();}finally{[face,box,ground,halo]=was;}
 }
 function stroke(a,b,r,c,lit=false){
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
  if(fixed){
   // Crossed strips keep thin posts and trim visible from both directions.
   // Do not orient baked geometry toward the first camera to visit it.
   const len=Math.hypot(u,v,w),flat=Math.hypot(u,v);
   if(!len)return;
   const ax=flat?v/flat:1,ay=flat?-u/flat:0;
   const ribbon=(x,y,z)=>{
    const move=(p,k)=>[p[0]+k*x,p[1]+k*y,p[2]+k*z];
    face([move(a,-r),move(a,r),move(b,r),move(b,-r)],c,1,false,1,lit?-2:-1,lit);
   };
   ribbon(ax,ay,0);ribbon(-ay*w/len,ax*w/len,(ay*u-ax*v)/len);
   return;
  }
  const dx=cam.x-a[0],dy=cam.y-a[1],dz=cam.z-a[2];
  const nx=v*dz-w*dy,ny=w*dx-u*dz,nz=u*dy-v*dx,k=r/Math.max(.01,Math.hypot(nx,ny,nz));
  const shift=(p,q)=>[p[0]+nx*k*q,p[1]+ny*k*q,p[2]+nz*k*q];
  face([shift(a,-1),shift(a,1),shift(b,1),shift(b,-1)],c,1,false,1,-1,lit);
 }
 // Coordinate (u, z, depth) on an outward-facing building wall.
 function facade(x,y,dx,dy){
  return (u,z,d=0)=>[x+dx*d-dy*u,y+dy*d+dx*u,z];
 }
 function rect(at,x,z,w,h,c,d=0,lit=false,k=1){
  face([at(x,z,d),at(x+w,z,d),at(x+w,z+h,d),at(x,z+h,d)],c,k,false,1,-d*.2,lit);
 }
 // A free-standing sign: posts, and a back so it never reads in reverse.
 function plaque(at,z,w,h,name,color){
  rect(at,-w/2-3,z-h/2-3,w+6,h+6,'#2a2f33',2.6);
  for(const u of [-w/2+8,w/2-13])rect(at,u,0,5,z-h/2-3,'#4c4038',2.6);
  board(at,0,z,w,h,name,4,color);
 }
 function board(at,x,z,w,h,name,d=0,color='#ffddaa'){
  if(!name)return;
  const a=at(x,z,d);
  if(!visible(a[0],a[1],w*.6))return;
  const pts=[at(x+w/2,z+h/2,d),at(x-w/2,z+h/2,d),at(x-w/2,z-h/2,d),at(x+w/2,z-h/2,d)];
  if(hardware)panel(pts,name);
  else{
   rect(at,x-w/2,z-h/2,w,h,'#202037',d);
   sign(name,...a,color,Math.min(1.3,w/120),null,830);
  }
 }
 function light(x,y,z,color,r=22){
  halo([x,y,z],r,color,.42);
  box(x-2.5,y-2.5,5,5,z-2.5,5,color);
 }
 // The mesh has one open front and a bare back. Give the back a counter, a
 // striped awning, prizes and a name, and hang the name over the front too.
 function stall(item){
  const all=s.structures.filter(q=>q.mesh==='stall'),[name,ink,paint,light]=STALLS[all.indexOf(item)%STALLS.length],k=item.size*.001,c=Math.cos(item.angle),a=Math.sin(item.angle);
  const at=(u,v,z)=>[item.x+(c*u-a*v)*k,item.y+(a*u+c*v)*k,item.z+z*k];
  const quad=(p,color,l=1,lit=false,bias=0)=>face(p.map(q=>at(...q)),color,l,false,1,lit?-2:bias,lit);
  const slab=(x0,x1,y0,y1,z0,z1,color,lit=false)=>{
   quad([[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]],color,1.02,lit);quad([[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[x1,y0,z1]],color,.82,lit);
   quad([[x0,y1,z0],[x0,y0,z0],[x0,y0,z1],[x0,y1,z1]],color,.82,lit);quad([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],color,1.16,lit);
   if(z0>60)quad([[x0,y1,z0],[x1,y1,z0],[x1,y0,z0],[x0,y0,z0]],color,.6,lit);
  };
  // Boards from the floor to the counter, in two paints.
  for(let i=0;i<10;i++)slab(-430+86*i+2,-430+86*(i+1)-2,-262,-248,44,262,i%2?paint:light);
  for(let i=0;i<9;i++)quad([[-390+86.67*(i+1)-1,187,44],[-390+86.67*i+1,187,44],[-390+86.67*i+1,187,256],[-390+86.67*(i+1)-1,187,256]],i%2?light:paint,1,false,-1);
  slab(-445,445,-345,-246,262,286,'#f0e2c4');
  // The lit opening above it, its frame and what stands on the shelf.
  quad([[-396,-253,290],[396,-253,290],[396,-253,470],[-396,-253,470]],'#ffd58c',.86,true);
  quad([[-396,-254,290],[396,-254,290],[396,-254,316],[-396,-254,316]],'#c98a45',.9,true);
  for(const u of [-430,-139,111,396])slab(u,u+(Math.abs(u)>300?34:28),-272,-249,286,480,'#e8d9b8');
  for(let i=0;i<11;i++){
   if(i===3||i===7)continue;
   const u=-366+70*i,r=hash(item.x,i),high=42+68*r,tone=[paint,'#59e6d4','#f3efe2','#ffb45e','#ff6f91'][i%5];
   slab(u-17,u+17,-318,-290,286,286+high,tone);slab(u-10,u+10,-314,-294,286+high,286+high+16,'#3a2b3d');
  }
  // Striped canvas with a scalloped edge and a bulb at every point.
  for(let i=0;i<10;i++){
   const x0=-480+96*i,x1=x0+96,color=i%2?light:paint,m=(x0+x1)/2;
   quad([[x0,-250,570],[x1,-250,570],[x1,-420,478],[x0,-420,478]],color,1.12);
   quad([[x1,-249,564],[x0,-249,564],[x0,-418,472],[x1,-418,472]],color,.62);
   quad([[x0,-421,478],[x1,-421,478],[x1-14,-421,436],[x0+14,-421,436]],color,.95);
   slab(m-9,m+9,-434,-422,424,442,i%2?'#fff1b8':'#ffd98f',true);
  }
  for(const u of [-440,412])slab(u,u+28,-416,-390,40,480,'#e8d9b8');
  // Side walls: a painted band and a framed poster.
  for(const d of [-1,1]){
   const x=d*433,wall=(v0,v1,z0,z1,color,l=1,lit=false)=>quad(d>0?[[x,v0,z0],[x,v1,z0],[x,v1,z1],[x,v0,z1]]:[[x,v1,z0],[x,v0,z0],[x,v0,z1],[x,v1,z1]],color,l,lit,-1);
   wall(-228,148,40,150,paint,.92);wall(-228,148,150,164,'#f0e2c4');wall(-158,88,214,476,'#2a2036');
   const y=d*435,poster=(v0,v1,z0,z1,color,l=1)=>quad(d>0?[[y,v0,z0],[y,v1,z0],[y,v1,z1],[y,v0,z1]]:[[y,v1,z0],[y,v0,z0],[y,v0,z1],[y,v1,z1]],color,l,false,-2);
   poster(-144,74,300,462,light);poster(-144,74,228,300,paint,.95);
   for(let i=0;i<3;i++)poster(-120+66*i,-120+66*i+38,330,330+52+36*hash(i,item.x),[paint,'#2f9a97','#d98a2e'][i],1.05);
  }
  for(const [v,d] of [[66,-1],[114,1]]){
   const o=(u,z)=>at(-d*u,v,z),pts=[o(296,772),o(-296,772),o(-296,618),o(296,618)];
   if(hardware)panel(pts.map(p=>[p[0],p[1],p[2]]),name);
   else{face(pts,'#241d38',1,false,1,-2);sign(name,...o(0,695),ink,.5,null,700);}
  }
 }
 function statue(item){
  if(item.mesh==='stall')stall(item);
  for(const f of placed(item))face(f.pts,f.color,f.brightness,false,1,f.bias,f.lit);
  const {x,y,mesh}=item;
  if(mesh==='gallery'){
   const u=x-51,z=214,width=208;
   box(u-5,y-width/2-3,10,width+6,z-19,38,'#38183f');
   for(const t of [-1,1])stroke([u,y+t*62,z+15],[u,y+t*68,258],3,'#724178');
   for(const d of [-1,1])if(hardware||d*(cam.x-u)>=0)board(facade(u,y,d,0),0,z,width,34,'ORBIT GALLERY',6,'#ffd1ee');
  }
 }
 // The skull has the middle, so a sign hangs at each end over the lane coming in.
 // These stay when the finer bones take the place of the plain ones.
 function boneSigns({x,y}){
  for(const d of [-1,1]){
   const u=x+13+d*218,v=y-d*160,z=203;
   box(u-4,v-63,8,126,z-16,32,'#443a28');
   for(const [a,h] of [[-38,274],[38,251]])stroke([u,v-d*a,z+15],[u,v-d*a,h],2.2,'#795435');
   if(hardware||d*(cam.x-u)>=0)board(facade(u,v,d,0),0,z,120,27,'BONE RUN',5,'#a6fff3');
  }
 }
 function tower(item){
  const {mesh,x,y,size,angle}=item;
  if(!visible(x,y,size*.56))return;
  if(!hardware&&!(mesh==='airliner'&&obstructs(item)))statue(item);
  if(!hardware&&mesh==='ribcage')boneSigns(item);
  const north=cam.x<x?-1:1,at=facade(x,y,north,0);
  if(mesh==='gallery'){
   for(const d of [-1,1])for(const t of [-1,1])halo([x+d*153,y+t*305,165],58,'#ff4b91',.47);
  }
  if(mesh==='ribcage'){
   for(const d of [-1,1])for(const e of [-1,1])halo([x+d*218,y+e*310,173],49,'#ffc753',.5);
   for(const d of [-1,1])halo([x-313,y+d*47,258],25,'#ffab3a',.55);
  }
  if(mesh==='burger'){
   halo([x,y,item.z+159],48,'#ff4a82',.54);
   for(const d of [-1,1])halo([x,y+d*125,item.z+87],38,'#ffbb52',.38);
  }
  if(mesh==='joystick')halo([x-30,y,item.z+146],86,'#ff4f85',.37);
  if(mesh==='timber'){
   board(at,0,195,146,28,'REX GATE',16);
   for(const a of [-154,-117,117,154])halo([x,y+a,159],26,'#ffc865',.56);
  }
  if(mesh==='gantry'){
   for(const d of [-1,1])board(at,north*d*104,214,151,28,d<0?'DEAD AIR':'ROUTE 87',19.5);
  }
  if(mesh==='motel')board(at,0,204,154,61,'MOTEL',21);
  if(mesh==='arch')for(const d of [-1,1])halo([x,y+d*221,207],43,'#ff5a9c',.39);
  if(mesh==='tank'||mesh==='dish')halo([x,y,item.z+size*.98],36,'#ff654e',.56+.29*Math.sin(time*4));
  if(mesh==='furnace')halo([x,y,item.z+size*.35],96,'#ff6a24',.52+.22*Math.sin(time*3.2));
  if(mesh==='crane')halo([x,y,item.z+size*.58],58,'#55efff',.46+.22*Math.sin(time*4.5));
  if(mesh==='crusher')for(const d of [-1,1])halo([x+d*90,y,item.z+size*.45],34,'#ff7035',.52+.26*Math.sin(time*5+d));
  if(mesh==='stacks')halo([x,y,item.z+size*.92],42,'#ff4438',.5+.35*Math.sin(time*3.6));
  if(mesh==='monument')halo([x,y,item.z+size*.72],66,'#ffa03d',.58+.25*Math.sin(time*3.8));
 if(mesh==='watertower'){halo([x,y,item.z+size*.98],42,'#ff4438',.55+.3*Math.sin(time*4));halo([x,y,item.z+size*.62],78,'#68f0ff',.38);}
 if(mesh==='ferris'){halo([x,y,item.z+size*.56],110,'#ff9b48',.42+.18*Math.sin(time*2.6));halo([x,y,item.z+size*.56],66,'#ff4b72',.35);}
 if(mesh==='steeple'){halo([x-size*.12,y,item.z+size*.52],48,'#fff0c2',.48);halo([x,y,item.z+size*.18],64,'#ffbe58',.34);}
 if(mesh==='subhouse')halo([x,y-size*.12,item.z+size*.14],62,'#ffd878',.36);
 if(mesh==='billboard'){halo([x,y,item.z+size*.72],78,'#ff4b91',.42);halo([x,y,item.z+size*.56],56,'#ffbe58',.34);}
 if(mesh==='celltower'){halo([x,y,item.z+size*.98],46,'#ff4438',.58+.32*Math.sin(time*4.2));halo([x,y,item.z+size*.56],64,'#68f0ff',.38);}
 if(mesh==='monolith'){halo([x,y,item.z+size*.85],82,'#ffd878',.5+.24*Math.sin(time*3));halo([x,y,item.z+size*.45],62,'#68f0ff',.34);}
 if(mesh==='bunker'){halo([x,y-size*.12,item.z+size*.36],54,'#ffbe58',.42);halo([x+size*.18,y,item.z+size*.72],42,'#68f0ff',.44+.2*Math.sin(time*4));}
 if(mesh==='beacon'){halo([x,y,item.z+size*.863],210,'#fff0cf',.5+.42*Math.max(0,Math.sin(time*1.3))**3);halo([x,y,item.z+size*.863],62,'#fff0cf',.8);}
 if(mesh==='carousel'){halo([x,y,item.z+size*.36],110,'#ffd98f',.28);halo([x,y,item.z+size*.18],84,'#ffb45e',.2);}
 if(mesh==='helter'){halo([x,y,item.z+size*.76],66,'#ffd98f',.46);halo([x,y,item.z+size*.4],96,'#ff6f91',.24);}
 if(mesh==='steamer')for(let i=-2;i<3;i++)halo([x+i*size*.16*Math.cos(angle),y+i*size*.16*Math.sin(angle),item.z+size*.16],70,i%2?'#ffd98f':'#ff8fa8',.3);
 if(mesh==='trawler')halo([x-size*.12*Math.cos(angle),y-size*.12*Math.sin(angle),item.z+size*.63],38,'#ffb45e',.55);
 if(mesh==='stall')halo([x,y,item.z+size*.55],46,'#ffd98f',.34);
 if(mesh==='airliner')jetLights(item,time,.5);
 if(mesh==='tower'){halo([x,y,item.z+size*.79],190,'#8ff0de',.30);halo([x,y,item.z+size*.985],52,'#ff4a35',.5+.34*Math.sin(time*3.1));}
 if(mesh==='radar')halo([x,y,item.z+size*.87],34,'#ff4a35',.5+.3*Math.sin(time*3.7+1));
 if(mesh==='fueltank'){halo([x,y,item.z+size*.61],30,'#ff4a35',.46);halo([x-size*.42,y,item.z+size*.2],62,'#ffd59a',.22);}
 if(mesh==='mast')for(const k of [.33,.66,.99])halo([x,y,item.z+size*k],k>.9?44:26,'#ff4a35',.42+.36*Math.sin(time*3.4));
 if(mesh==='clocktower'){halo([x,y,item.z+size*.66],86,'#fff0c2',.48);halo([x,y,item.z+size*.92],46,'#ff4b91',.46+.24*Math.sin(time*3.5));}
 }
 // Red and green wing tips, a white tail lamp and two red beacons.
 function jetLights(q,t,power=1){
  const k=q.size/600,c=Math.cos(q.angle),n=Math.sin(q.angle),at=(u,v,z)=>[q.x+(c*u-n*v)*k,q.y+(n*u+c*v)*k,(q.z||0)+z*k];
  halo(at(-36,-233,63),34*k,'#ff4438',.8*power);halo(at(-36,233,63),34*k,'#52f08e',.8*power);halo(at(-300,0,186),26*k,'#f4f0ff',.7*power);
  const flash=Math.max(0,Math.sin(t*4.4+q.x*.01))**6;
  if(!calm)for(const z of [106,30])halo(at(0,0,z),(26+34*flash)*k,'#ff4a35',(.2+.7*flash)*power);
 }
 function bridge(b){
  if(!visible(b.x,b.y,b.reach+150))return;
  const at=(u,v,d=0)=>[b.x+(b.vertical?v:u),b.y+(b.vertical?u:v),d+root.LCRArenas.elevation(b,u)];
  const aboard=!fixed&&s.bridges[me.deck]===b;
  const sheet=(a,c,l,r,h,col)=>deckFace([at(a,l,h),at(a,r,h),at(c,r,h),at(c,l,h)],col,aboard);
  const panelSide=(a,c,v,z,h,col,lit=false)=>face([at(a,v,z),at(c,v,z),at(c,v,h),at(a,v,h)],col,1,false,1,lit?-2:-1,lit);
  const col=park?'#4ec0ba':lot?'#ff945e':air?'#ffb347':iron?'#ffa45a':'#75bce3';
  const {half:L,reach:R,r}=b;
  // A point by its own height above the road below, for walls and beams.
  const spot=(u,v,z)=>[b.x+(b.vertical?v:u),b.y+(b.vertical?u:v),z];
  const stone=park?ROCK:iron?BRICK:CONCRETE,wall=sun?sun.span[0]:park?'#676c60':iron?'#6b4c44':lot?'#6d5a5f':'#5f667b',cap=sun?sun.span[1]:park?'#83877a':iron?'#84675c':lot?'#8a7276':'#7f879c';
  // The long side of a ramp: piers, a kerb of darker stone and sunken panels.
  function flank(a,c,side,i){
   const top=u=>root.LCRArenas.elevation(b,u),A=top(a),C=top(c),v=side*r,out=k=>v+side*k,low=Math.min(A,C);
   const plate=(u0,u1,z0,h0,h1,k,color,l=1)=>face([spot(u0,out(k),z0),spot(u1,out(k),z0),spot(u1,out(k),h1),spot(u0,out(k),h0)],color,l);
   const light=side>0?.95:.82,at=u=>A+(C-A)*(u-a)/(c-a);
   skin(stone);
   plate(a,c,0,Math.max(0,A-1),Math.max(0,C-1),0,wall,light);
   if(low>14)plate(a,c,0,9,9,3,cap,light*.8);
   if(at(a+8)>30){
    const h=at(a+8)-13;
    plate(a+1,a+15,0,h,h,5,cap,light);
    for(const u of [a+1,a+15])face([spot(u,out(0),0),spot(u,out(5),0),spot(u,out(5),h),spot(u,out(0),h)],cap,light*.7);
   }
   const p=a+24,q=c-9,hp=at(p)-24,hq=at(q)-24;
   if(Math.min(hp,hq)>26){
    plate(p,q,15,hp,hq,.8,wall,light*.66);
    // Water has run down from the drains in the kerb above.
    skin(0);
    for(const k of [.3,.72]){const u=p+(q-p)*k+i%3*4,h=at(u)-24;face([spot(u,out(1.2),h),spot(u+5,out(1.2),h),spot(u+3.5,out(1.2),h*.42),spot(u+1,out(1.2),h*.34)],'#23252c',1,false,.42,-1);}
    if(i%2===0){const z=Math.min(hp,hq)*.62+10,m=spot((p+q)/2,out(4),z);box(m[0]-4,m[1]-4,8,8,z-3,7,col);halo(m,40,col,.36);}
   }
   skin(0);
  }
  // The wall that carries the span, seen by everyone who drives underneath.
  function abutment(d){
   const H=b.rise-13,plate=(v0,v1,z0,z1,k,color,l=1,lit=false)=>face([spot(L*d-d*k,v0,z0),spot(L*d-d*k,v1,z0),spot(L*d-d*k,v1,z1),spot(L*d-d*k,v0,z1)],color,l,false,1,lit?-2:0,lit);
   skin(stone);
   plate(-r,r,0,b.rise,0,wall,.86);plate(-r,r,H-12,H,6,cap,1);plate(-r,r,0,10,5,cap,.8);
   for(const v of [-111,-37,37,111]){const m=spot(L*d-d*4,v,0);box(m[0]-(b.vertical?8:5),m[1]-(b.vertical?5:8),b.vertical?16:10,b.vertical?10:16,0,H,cap);}
   skin(0);
   for(let v=-r+2,i=0;v<r-12;v+=21,i++)face([spot(L*d-d*5.4,v,1),spot(L*d-d*5.4,v+11,1),spot(L*d-d*5.4,v+18,9.4),spot(L*d-d*5.4,v+7,9.4)],i%2?'#24232b':'#d9a441',.9);
   for(const v of [-74,0,74]){
    // A painted band with arrows that run outwards, and a lamp over it.
    plate(v-27,v+27,24,50,.8,'#23232e',.95);
    plate(v-27,v+27,22,24,1.1,col,.75);plate(v-27,v+27,50,52,1.1,col,.75);
    for(const j of [-1,0,1]){const w=v+j*16;face([spot(L*d-d*1.4,w-7,27),spot(L*d-d*1.4,w,27),spot(L*d-d*1.4,w+7,37),spot(L*d-d*1.4,w,47),spot(L*d-d*1.4,w-7,47),spot(L*d-d*1.4,w,37)],col,j?.62:.85);}
    const m=spot(L*d-d*8,v,65);
    box(m[0]-(b.vertical?13:3),m[1]-(b.vertical?3:13),b.vertical?26:6,b.vertical?6:26,64,4,'#ffe2ac');halo(m,58,'#ffc983',.40);
   }
  }
  // Beams and strip lights on the underside of the span.
  function soffit(){
   const H=b.rise-13;
   for(let u=-L+34;u<L-20;u+=69){const m=spot(u,-r+3,0);box(m[0],m[1],b.vertical?2*r-6:9,b.vertical?9:2*r-6,H-8,8,'#353b4b');}
   for(let u=-L+68;u<L-20;u+=138)for(const v of [-62,62]){const m=spot(u,v,H-3);box(m[0]-(b.vertical?3:17),m[1]-(b.vertical?17:3),b.vertical?6:34,b.vertical?34:6,H-4,2,'#fff0cf');halo(spot(u,v,H-9),46,'#ffd9a0',.30);}
  }
  function section(lo,hi){
   const count=Math.ceil((hi-lo)/85),step=(hi-lo)/count;
   for(let i=0;i<count;i++){
    const a=lo+step*i,c=a+step,p=at((a+c)/2,0);
    if(!visible(p[0],p[1],170))continue;
    sheet(a,c,-r,r,.24,park?'#565353':'#444151');
    sheet(a,c,-1.6,1.6,.58,'#ebb869');
    sheet(a+.2,c,-r+9,-r+13,.55,'#c8b28a');
    sheet(a+.2,c,r-13,r-9,.55,'#c8b28a');
    sheet(a,a+1,-r,r,.5,'#232530');
    if(lo===-L)sheet(a,c,-r,r,-13,iron?'#2c2021':lot?'#2a2030':'#1b2130');
    for(const side of [-1,1]){
     const v=side*r;
     if(lo!==-L&&fixed)flank(a,c,side,i);
     else if(lo!==-L){
      const p=at(a,v),q=at(c,v);
      face([[p[0],p[1],0],[q[0],q[1],0],q,p],'#424858',side>0?.88:.74);
     }
     panelSide(a,c,v,-12,8,'#656878');
     panelSide(a,c,v,-8,-4,col,true);
     stroke(at(a,v,20),at(c,v,20),2.2,'#9d9e9f');
     stroke(at(a,v,4),at(a,v,21),2,'#333d50');
     stroke(at(a,v,19),at(a+15,v,19),1.4,col,true);
     if(i%3===0)halo(at(a,v,20),15,col,.41);
    }
   }
   if(lo===-L){
    for(const t of [-1,1])stroke(at(-L,t*r,-14),at(L,t*r,-14),2.2,col,true);
    if(fixed)soffit();
    return;
   }
   const d=lo===L?1:-1,u=L*d;
   if(fixed)abutment(d);
   else face([at(u,-r,-b.rise),at(u,r,-b.rise),at(u,r),at(u,-r)],'#373947',.9);
   if(!fixed)for(const j of [-95,0,95])stroke(at(u,j,-b.rise),at(u,j,0),7.5,'#55596a');
   for(let j=0;j<3;j++){
    const a=d*(R+40+j*53);
    for(const t of [-1,1])face([at(a,t*29,.35),at(a-13*d,0,.35),at(a-22*d,0,.35),at(a-9*d,t*29,.35)],col,1,true,.91,0,true);
   }
  }
  // The two solid approaches can obstruct a car on the lower road. Keep
  // the middle span and the opposite approach visible independently.
  for(const [lo,hi] of [[-R,-L],[-L,L],[L,R]]){
   const ramp=lo===-L?null:s.props.find(p=>p.style==='ramp'&&s.bridges[p.bridge]===b&&(b.vertical?p.y-b.y:p.x-b.x)===lo);
   if(fixed)group(b.x,b.y,R+220,()=>section(lo,hi),ramp);
   else if(!ramp||!obstructs(ramp))section(lo,hi);
  }
 }
 function tree(x,y,z,h,n,near){
  const r=h*.222;
  if(!visible(x,y,r+21))return;
  if(near)stroke([x,y,z],[x,y,z+h*.7],r*.108,'#493637');
  if(fixed){
   // Skirts of drooping boughs, darker inside, with moonlit tips.
   const tiers=near?5:3,sides=near?8:6,paint=park?['#17423f','#1f544c','#2f7263']:sub?['#17363f','#1d4648','#2c6158']:['#1d3d38','#28504a','#3d6c5c'];
   skin(EARTH);
   for(let j=0;j<tiers;j++){
    const t=j/tiers,base=z+h*(.13+.72*t),radius=r*1.12*(1-t*.80),peak=[x+(n%5-2)*1.3*t,y,Math.min(z+h,base+h*(.40-.10*t))];
    const ring=Array.from({length:sides*2},(_,i)=>{
     const a=n+j*.7+i*Math.PI/sides,k=radius*(i%2?.66:1+.16*rand(n+i*31+j*97));
     return [x+k*Math.cos(a),y+k*Math.sin(a),base-(i%2?-h*.035:h*.02)];
    });
    for(let i=0;i<sides*2;i++)face([ring[i],ring[(i+1)%(sides*2)],peak],paint[Math.min(2,(j+(i%3===0?1:0))>>1)],.74+.30*rand(n+i*7+j*13));
   }
   skin(0);
   return;
  }
  const count=near?3:1;
  for(let j=0;j<count;j++){
   const base=z+h*(near?.16+.21*j:0),radius=r*(1-j*.23);
   const top=[x+(n%5-2)*1.7,y,z+h*(near?.64+.18*j:1)];
   const a=n+j*.51;
   let old=[x+radius*Math.cos(a),y+radius*Math.sin(a),base];
   for(let i=1;i<=5;i++){
    const t=a+i*TAU/5,pt=[x+radius*Math.cos(t),y+radius*Math.sin(t),base+(i%2)*3];
    face([old,pt,top],['#163640','#255150','#38685d'][near?j:n%3],.7+(i%3)*.16);
    old=pt;
   }
  }
 }
 function bluffs(p){
  const {x,y,w,h,style}=p,slag=style==='slag',lake=style==='lake'||style==='pool',trees=style==='forest'||style==='pine';
  if(slag){
   // The melt sits just above its bed; the rim stands higher still.
   skin(ROCK);box(x,y,w,h,0,16,'#3a2520');skin(MOLTEN);
   face([[x+5,y+5,17],[x+w-5,y+5,17],[x+w-5,y+h-5,17],[x+5,y+h-5,17]],'#ff7a2c',1,false,1,0,false);skin(0);
   for(let i=0;i<22;i++){
    const off=Math.sin(i*5+time*1.8)*12;
    ground(x+32+rand(i*5113+29)*(w-120)+off,y+28+rand(i*4321)*(h-76),22+(i%5)*10,3.5,17.6,'#ffd45c',1,true,.72);
   }
   for(const d of [-1,1]){
    const a=x+w*(d+1)/2,b=y+h*(d+1)/2;
    box(a-5,y,10,h,0,22,'#463532');box(x,b-5,w,10,0,22,'#463532');
    for(let yy=y+20;yy<y+h-12;yy+=96)box(a-6,yy-6,12,12,22,8,'#ff9642');
    for(let xx=x+20;xx<x+w-12;xx+=96)box(xx-6,b-6,12,12,22,8,'#ff9642');
   }
   if(p.name)for(const d of [-1,1])plaque(facade(x+w/2,y+(d+1)*h/2,0,d),36,138,30,p.name,'#ff9944');
   return;
  }
  if(lake){
   const wild=style==='lake',shade=wild?'#48839d':hardware?'#8ffff2':'#2e9290';
   box(x,y,w,h,0,5,'#47606a');
   skin(WATER);ground(x+6,y+6,w-12,h-12,5.5,shade,1,false);skin(0);
   for(let i=0;i<32;i++){
    const off=Math.sin(i*7+time*1.2)*7;
    ground(x+14+rand(i*7133+81)*(w-84)+off,y+20+rand(i*6227)*(h-40),14+i%6*6,1.6,6.1,'#bcfffd',1,false,.53);
   }
   // The low sea wall is the collision boundary.
   for(const d of [-1,1]){
    const a=x+w*(d+1)/2,b=y+h*(d+1)/2;
    skin(wild?ROCK:CONCRETE);box(a-4,y,8,h,0,21,wild?'#4d5650':'#8d8894');box(x,b-4,w,8,0,21,wild?'#4d5650':'#8d8894');skin(0);
    if(wild)continue;
    for(let yy=y+12;yy<y+h;yy+=89)box(a-4,yy-5,8,10,21,12,'#efc98a');
    for(let xx=x+12;xx<x+w;xx+=89)box(xx-5,b-4,10,8,21,12,'#efc98a');
   }
   if(wild){
    // A timber jetty reaches out from the longer shore.
    const long=Math.min(190,w*.34),jx=x+w-long,jy=y+h*.58;
    skin(BOARDS);box(jx,jy,long-5,30,15,4,'#8a6848');
    for(let i=0;i<4;i++)for(const v of [-3,28])box(jx+3+i*(long-16)/3,jy+v,5,5,0,i%3?24:33,'#5c4433');
    skin(0);
    for(const v of [-.5,30.5]){box(jx+3,jy+v-1.5,5,4,33,6,'#ffd79a');halo([jx+5,jy+v,37],26,'#ffc27a',.4);}
    if(p.name)for(const d of [-1,1])plaque(facade(x+w/2,y+(d+1)*h/2,0,d),35,129,29,p.name);
   }else{
    for(let j=0;j<4;j++){
     const a=x+38+j%2*(w-76),b=y+84+Math.floor(j/2)*(h-155);
     stroke([a,b,5],[a,b,92],2.6,'#d9ccb7');
     for(let i=0;i<8;i++){
      const point=k=>[a+45*Math.cos(k*TAU/8),b+45*Math.sin(k*TAU/8),78];
      face([point(i),point(i+1),[a,b,100]],i%2?'#ee8461':'#fff5d0');
     }
    }
   }
   return;
  }
  if(trees){
   const bz=p.baseZ||0;
   skin(ROCK);box(x+.6,y+.6,w-1.2,h-1.2,bz,19,'#46544f');skin(0);
   skin(EARTH);ground(x+3,y+3,w-6,h-6,bz+19.3,'#2c4a3c',1,false);skin(0);
   const cols=Math.max(1,Math.floor(w/99)),rows=Math.max(1,Math.floor(h/91));
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const n=Math.abs(3*x-y+i*3907+j*5011);
    if(i*j&&i<cols-1&&j<rows-1&&n%3)continue;
    tree(x+w/cols*(i+.31+rand(n)*.35),y+h/rows*(j+.32+rand(137*n)*.36),bz+16,100+rand(9*n)*149,n,true);
   }
   return;
  }
  const bz=p.baseZ||0;
  const rock=lot?'#874736':sub?'#474b5a':'#596271',cap=lot?'#cd7051':sub?'#6a7489':'#788792';
  const scale=Math.min(1,Math.min(w,h)/300);
  skin(ROCK);
  box(x,y,w,h,bz,41,rock);
  for(let j=0;j<3;j++){
   const count=4+Math.floor(Math.max(w,h)/215);
   for(let i=0;i<count;i++){
    const seed=i+j*729+x*7;
    const a=rand(427*seed),b=rand(913*seed+12),r=(.21+.36*rand(72*seed+1))*(1-j*.14);
    const z=bz+30+j*53*scale,d=43+scale*(26+rand(seed*381)*74);
    const X=x+w*(a*(1-r)+r/2),Y=y+h*(b*(1-r)+r/2);
    const point=(i,k)=>[X+w*r*(k?.39:.5)*Math.cos(i*TAU/6+a),Y+h*r*(k?.39:.5)*Math.sin(i*TAU/6+a),z+(k?d:-30)];
    const roof=[];
    for(let m=0;m<6;m++){
     face([point(m,0),point(m+1,0),point(m+1,1),point(m,1)],rock,.61+.14*((i+m)%4));
     roof.push(point(m,1));
    }
    skin(EARTH);face(roof,cap,.91);skin(ROCK);
   }
  }
  skin(0);
 }
 // One side of a shipping container: rails and corner posts all round, then a
 // pair of doors with their locking bars, or ribs with the owner's mark.
 function container(at,run,z,H,color,doors,n){
  const bar=(u,v,w,h,c,d,k=1)=>rect(at,u,z+v,w,h,c,d,false,k);
  skin(STEEL);
  if(!doors)for(let m=Math.max(3,Math.round(run/17)),i=0;i<m;i++)bar(-run/2+(i+.22)*run/m,4,run/m*.52,H-9,color,1,i%2?.74:.80);
  for(const v of [0,H-5])bar(-run/2,v,run,4.2,color,1.8,.55);
  for(const u of [-run/2,run/2-5])bar(u,0,5,H-1,color,2,.62);
  skin(0);
  if(doors){
   bar(-.9,4,1.8,H-9,'#15141a',1.2);
   for(const u of [-.37,-.13,.13,.37]){bar(u*run-1.1,3,2.2,H-7,'#a5a1a8',2.6,.85);bar(u*run-(u<0?1:7),H*.36,8,2.6,'#d3cdc6',3.4);}
   bar(run*.17,H*.62,run*.14,H*.17,'#d8d2c4',1.6);bar(-run*.32,H*.62,run*.12,H*.11,'#e2a43c',1.6);
   return;
  }
  const paint=['#e9dcc3','#f0b64c','#dfe5ea'][n%3],k=n%2?-1:1,w=Math.min(46,run*.28);
  if(n%4<2){for(let i=0;i<3;i++)bar(k*run*.22-w/2,H*(.30+i*.15),w*(1-i*.18),H*.085,paint,1.6,.88);}
  else face(STAR.map(([u,v])=>at(k*run*.22+u*H*.26,z+H*.5+v*H*.26,1.7)),paint,.88,false,1,-.4);
  // The number stencilled near the top corner.
  for(let i=0;i<6;i++)if(i!==3)bar(-k*run*.38+i*4.6-14,H*.72,3,H*.10,'#e8e0d0',1.6,.8);
 }
 function freight(p){
  const {x,y,w,h}=p,bz=p.baseZ||0,cols=Math.max(1,Math.ceil(w/182)),rows=Math.max(1,Math.ceil(h/124));
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
   const n=Math.abs(x+y+i*23+j*85),a=w/cols,b=h/rows,X=x+a*i,Y=y+b*j;
   if(i&&j&&i<cols-1&&j<rows-1)continue;
   const stacks=p.style==='yard'||p.style==='scrap'?1+n%5:1+n%2;
   for(let k=0;k<stacks;k++){
    const height=p.style==='yard'||p.style==='scrap'?21:51,z=bz+k*height;
    const color=(p.style==='scrap'?['#6e3b2e','#4d403d','#7a5233','#5c382c','#3e3537']:['#854442','#495773','#846a3c','#396366','#714557'])[(n+k*3)%5];
    if(fixed&&p.style==='containers'){
     // Those on top were set down by a crane, never quite in line.
     const e=k?3+n%9:1,f=k?2+(n>>2)%6:1,g=k?3+(n>>1)%7:1,cx=X+(e+a-g)/2,cy=Y+b/2,A=a-e-g,B=b-2*f;
     skin(STEEL);box(X+e,Y+f,A,B,z,height-1,color);skin(0);
     for(const d of [-1,1]){
      if(j===(d<0?0:rows-1))container(facade(cx,cy+d*B/2,0,d),A,z,height,color,A<B,n+k);
      if(i===(d<0?0:cols-1))container(facade(cx+d*A/2,cy,d,0),B,z,height,color,B<=A,n+k+1);
     }
     continue;
    }
    skin(STEEL);box(X+1,Y+1,a-2,b-2,z,height-1,color);skin(0);
    if(p.style==='yard'||p.style==='scrap'){
     box(X+a*.21,Y+4,a*.6,b-8,z+height-4,8,'#354151');
     for(const side of [1,-1])for(const t of [.15,.84]){
      const xx=X+t*a,yy=Y+(side>0?b:0);
      box(xx-9,yy-2,18,4,z,14,'#161726');
     }
    }else{
     for(const d of [-1,1]){
      if(!fixed&&(cam.y-Y-b/2)*d<b/2)continue;
      const at=facade(X+a/2,Y+(d+1)*b/2,0,d);
      if(!fixed)for(let t=-a/2+7;t<a/2-2;t+=13)rect(at,t,z+4,3,height-8,color,1,false,1.16);
      rect(at,-a/2+4,z+41,17,5,'#dcc392',2);
     }
    }
   }
  }
 }
 // Pipe bridge between the crusher and Mill 3. Both legs are inside solid lots.
 function trestle(){
  const x=-1180;
  for(const y of [235,684]){
   box(x-23,y-21,46,42,22,178,'#483539');
   for(const z of [67,127,191])box(x-24,y-22,48,44,z,7,'#e39641');
  }
  for(const z of [143,181])box(x-17,220,34,480,z,8,'#5e4240');
  for(const d of [-1,1]){
   const u=x+d*18;
   for(let i=0;i<10;i++){
    const v=220+i*48;
    stroke([u,v,i%2?182:149],[u,v+48,i%2?149:182],3,'#c27a3c');
   }
   box(x+d*8-6,219,12,482,190,12,d<0?'#a14a2e':'#686065');
   board(facade(u,460,d,0),0,165,185,42,'IRONWORKS',4);
   for(const y of [350,570])light(u,y,143,'#ffc14d',42);
  }
 }
 // A district's silhouette should read from the next intersection. These
 // fittings are part of the owning wall, high over the driving surface.
 function entrance(at,width,H,style,paint,trim,ink,seed){
  const e=Math.min(width*.39,127),warm='#ffd197';
  const rim=(x,z,u,v,r,c,d,lit=false)=>stroke(at(x,z,d),at(u,v,d),r,c,lit);
  const slab=(cx,z,w,h,depth,color,from=1.4)=>{
   const a=cx-w/2,b=a+w;
   rect(at,a,z,w,h,color,depth);
   for(const u of [a,b])face([at(u,z,from),at(u,z,depth),at(u,z+h,depth),at(u,z+h,from)],color,.68);
   for(const v of [z,z+h])face([at(a,v,from),at(a,v,depth),at(b,v,depth),at(b,v,from)],color,v===z?.44:1.18);
  };
  if(iron){
   // A lit clerestory and steel inspection gallery suspended from the mill.
   const n=Math.max(2,Math.round((width-42)/108)),bay=(width-42)/n,z=H-83;
   slab(0,z,width-40,5,20.8,'#403337');
   for(let j=0;j<n;j++){
    const x=21-width/2+j*bay;
    const hot=(seed+j)%4;
    rect(at,x+6,z+8,bay-12,23,'#282027',7.2);
    for(let i=0;i<4;i++)rect(at,x+9+i*(bay-16)/4,z+11,(bay-16)/4-2.7,17,hot?i===2?'#ffca73':'#f0692f':'#64505a',7.9,!!hot,hot?.78:1);
    for(const d of [0,1])rim(x+d*bay,z+5,x+(1-d)*bay,z+34,1.9,'#452e28',9.8);
    stroke(at(x,z-21,3),at(x,z,20),2.6,'#6c4940');
    rect(at,x-1.4,z+4,2.8,18,'#ba6c3a',21.5);
   }
   for(const h of [12,21])rect(at,-width/2+20,z+h,width-40,1.65,h===12?'#945330':'#e19743',22.3);
   return;
  }
  if(park&&style==='midway'){
   // Scalloped fabric and two pennants over the midway box offices.
   const r=e*.98;
   for(const side of [-1,1]){
    const x=r*side;
    rim(x,H-7,x,H+57,1.85,'#b89a80',9);
    face([at(x,H+54,9),at(x,H+32,9),at(x+37,H+46,9)],side<0?'#fb6e58':'#faba47',1.12);
   }
   for(let i=0;i<10;i++){
    const l=r*(i*.2-1),u=l+r*.2;
    const y=t=>H+15+.00132*t*t;
    rim(l,y(l),u,y(u),1.17,'#8d5243',9);
    face([at(l,y(l),9),at(u,y(u),9),at((l+u)/2,(y(l)+y(u))/2-15,9)],['#ff7646','#58cfc6','#ffcb61'][i%3],1.05);
    rect(at,l-2,y(l)-1,3.8,4.2,'#ffdc81',10,true);
   }
   return;
  }
  if(park||sub){
   // Timber gables. A tie beam, diagonal bracing and a real overhanging
   // roof enclose a warm attic high enough to clear the shop lettering.
   const span=Math.min(e,sub?78:101),rise=sub?46:62,z=H+3;
   const timber=sub?'#ad8e75':'#72402a',edge=sub?'#ffdfaf':'#ffae49';
   face([at(-span,z-6,8),at(span,z-6,8),at(0,z+rise,8)],paint);
   for(const d of [-1,1]){
    face([at(0,z+rise+4,-22),at(d*(span+8),z-3,-22),at(d*(span+8),z-3,21),at(0,z+rise+4,21)],trim,1.12);
    rim(d*(span+8),z-3,0,z+rise+4,3.7,timber,21.2);
    rim(d*(span+7),z-2,0,z+rise+4,1.1,edge,23,true);
    rim(d*(span-5),z-6,d*(span-5),z-32,3.8,timber,12);
    rim(d*span*.9,z-3,d*span*.52,z+rise*.4,2.7,timber,11);
    if(seed%3===0)for(let i=0;i<3;i++)rect(at,d*(4+i*8)-3,z+5,6,rise*(.59-.11*i),warm,9,true,.85);
   }
   if(seed%3){
    const clock=seed%3===1,r=rise*.243,y=z+rise*.39;
    const ring=Array.from({length:16},(_,i)=>at(r*Math.cos(i*TAU/16),y+r*Math.sin(i*TAU/16),9));
    face(ring,clock?'#ffdc98':'#30495e',.90,false,1,-1,clock);
    for(let i=0;i<16;i++)stroke(ring[i],ring[(i+1)%16],1.45,edge);
    if(clock){
     rim(0,y,-r*.6,y+r*.4,1.2,trim,11);
     rim(0,y,r*.23,y+r*.85,1.2,trim,11);
    }else{
     rim(0,y-r,0,y+r,1.3,edge,11,true);rim(-r,y,r,y,1.35,edge,11,true);
    }
   }
   slab(0,z-9,span*2+4,7,15,timber);
   halo(at(0,z+16,17),42,edge,.21);
   return;
  }
  if(air){
   // The jet age: a folded concrete canopy with a lit edge, and the airline's
   // tail standing over the door.
   const n=5,fold=e*2/n,z=H+3,peak=17,front=27,back=-10;
   for(let i=0;i<n;i++){
    const a=-e+i*fold,m=a+fold/2,b=a+fold;
    face([at(a,z,back),at(m,z+peak,back),at(m,z+peak,front),at(a,z,front)],trim,.92);
    face([at(m,z+peak,back),at(b,z,back),at(b,z,front),at(m,z+peak,front)],trim,1.2);
    rim(a,z-1.5,m,z+peak-1.5,1.7,'#e9e4d6',front+.6);rim(m,z+peak-1.5,b,z-1.5,1.7,'#e9e4d6',front+.6);
    rim(a,z-5,m,z+peak-5,1.1,ink,front+1.2,true);rim(m,z+peak-5,b,z-5,1.1,ink,front+1.2,true);
    if(i)rim(a,H-26,a,z,1.7,'#8d8f9c',front-7);
   }
   const d=seed%2?1:-1,x=d*e*.30,tail=(u,h)=>at(x+d*u,z+peak+h,7);
   face([tail(-20,-9),tail(24,-9),tail(52,56),tail(31,56)],paint,1.24);
   face([at(x+d*-20,z+peak-9,3),at(x+d*24,z+peak-9,3),at(x+d*52,z+peak+56,3),at(x+d*31,z+peak+56,3)],paint,.8);
   for(const [h,k] of [[8,2.6],[17,1.7]])stroke(tail(-20+(h+9)*.785,h),tail(24+(h+9)*.43,h),k,h<9?ink:warm,true);
   stroke(tail(31,56),tail(52,56),1.8,'#ff4a35',true);halo(tail(42,58),20,'#ff4a35',.36);
   halo(at(0,H-12,24),58,warm,.2);
   return;
  }
  if(lot){
   // A cantilevered Googie roof and a pinwheel over the motor court.
   const dir=seed%2?1:-1,z=H+5,w=e*.93;
   const u=-w*dir,v=w*dir;
   face([at(u,z,-12),at(v,z+32,-12),at(v,z+32,28),at(u,z,28)],trim);
   face([at(u,z,28),at(v,z+32,28),at(v,z+22,28),at(u,z-10,28)],paint);
   rim(u,z-2,v,z+30,2.4,ink,28.7,true);
   rim(u,z-8,v,z+24,1.2,warm,29,true);
   for(const d of [-1,1])rim(w*d*.52,z-6,w*d*.37,z+12+d*dir*6,2.9,'#946c60',12);
   const x=v*.67,y=z+50;
   rim(x,z+22,x,y,2.4,trim,16);
   for(let j=0;j<8;j++){
    const a=TAU*j/8,r=j%2?14:24;
    rim(x,y,x+Math.cos(a)*r,y+Math.sin(a)*r,1.8,j%2?ink:warm,18,true);
   }
   halo(at(x,y,19),39,ink,.46);return;
  }
  if(pier){
   // Cast iron fanlights, like the ends of a covered pleasure pier.
   const z=H-4,r=Math.min(91,e),rimAt=a=>at(Math.cos(a)*r,z+Math.sin(a)*r*.68,11);
   for(let i=0;i<12;i++){
    const a=i*Math.PI/12,b=(i+1)*Math.PI/12;
    face([at(0,z,11),rimAt(a),rimAt(b)],i%2?paint:trim,1.26);
    stroke(rimAt(a),rimAt(b),3.9,'#c9b6a4');
    const lamp=t=>at(Math.cos(t)*r,z+Math.sin(t)*r*.68,15.7);
    stroke(lamp(a),lamp(b),1.55,i%2?ink:'#ffe0a4',true);
    stroke(at(0,z,13),lamp(a),1.4,'#d7b389');
   }
   slab(0,z-6,r*2+10,8,18,'#473746');
   for(let j=-6;j<=6;j++)rect(at,j*r/7-2,z-4,4,4,'#ffcb72',18.8,true);
   return;
  }
  // The theater district uses stepped parapets and parallel tubes. The
  // outline and its return faces read at speed, even before the name does.
  const z=H-8,high=style==='cinema'||style==='bowling';
  for(let j=0;j<3;j++){
   const half=e*(1-j*.31),base=z+j*13;
   slab(0,base,half*2,13,9+j*2.2,j===1?paint:trim,-4);
   rect(at,-half+3,base+6,half*2-6,2.6,j===1?'#ffecb6':ink,10+j*2.2,true);
  }
  for(let i=-1;i<=1;i++){
   const h=(high?71:47)-Math.abs(i)*14;
   slab(i*13,z+14,10,h,16.5,trim,5.6);
   rect(at,i*13-1.5,z+17,3,h-5,i?ink:'#ffde9b',17.2,true);
  }
  halo(at(0,z+45,19),66,ink,.18);
 }
 function building(p){
  const {style,x,y,w,h,name}=p,bz=p.baseZ||0;
  if(style==='ramp'||style==='wheel'||style==='foot'||style==='jet'||style==='water')return;
  if(['lake','pool','slag','stone','forest','pine','cliff'].includes(style))return bluffs(p);
  if(style==='yard'||style==='scrap'||style==='containers')return freight(p);
  const height=p.height||heights[style]||108;
  if(style==='plinth'){
   skin(CONCRETE);box(x,y,w,h,bz,height,'#4c4c60');skin(TILE);
   box(x+5,y+5,w-10,h-10,bz+height,2,'#847267');skin(0);
   if(name&&!pier)for(const d of [-1,1])board(facade(x+w*.5,y+(d+1)*h/2,0,d),0,bz+height*.53,Math.min(129,w),height-2,name,1);
   return;
  }
  if(style==='lawn'){
   box(x,y,w,h,bz,16,'#2f4a3d');
   skin(EARTH);box(x+8,y+8,w-16,h-16,bz+16,3,'#3e624f');skin(0);
   for(let i=0;i<2;i++)tree(x+w*(.28+.44*i),y+h*.5,bz+16,105+((x+i*57)%60),Math.abs(x+y+i*31),true);
   return;
  }
  const [mixed,accent,trim]=styles[style]||styles.depot;
  const [plain,base,tiles=base]=sun?.[style]||[mixed,trim];
  // Slates, tiles or shingles: a street of houses has more than one roof.
  const roofing=sun?.roofs?sun.roofs[Math.floor(hash(y,x,5)*sun.roofs.length)]:tiles;
  // Neighbours of one trade no longer share one pot of paint.
  const paint=sun?blend(plain,sun.coats[Math.floor(hash(x,y)*sun.coats.length)],sun.k):fixed?blend(plain,(pier?['#8a6a5a','#4f7078','#7a5f7c','#6f7460']:mall?['#8a5a50','#4d6284','#75657e','#80705a']:iron?['#7a4c3a','#5a5054','#80603f','#4f4a50']:lot?['#a8604a','#6f6a80','#b08058','#7d5560']:['#7a6a58','#566878','#84705c','#5f6f62'])[Math.floor(hash(x,y)*4)],.42):plain;
  const shop=['shop','record','bowling','station','diner','cinema','arcade','rink','food','midway'].includes(style);
  const cabin=style==='camp'||style==='lodge'||style==='suburb'||style==='porch',garage=['depot','garage','quarry','service','radio','gas','foundry','smelter'].includes(style);
  const motel=style==='motel';
  const wall=sun?.clad||(walls[style]||CONCRETE),hall=air&&style==='station'; // A terminal is one glass front, not a row of shops.
  skin(wall);
  box(x,y,w,h,bz,height,paint);
  skin(CONCRETE);
  box(x-3,y-3,w+6,h+6,bz+height-4,8,base);
  chimneys(p,(u,v,roof,top)=>{
   skin(BRICK);box(u-23,v-23,46,46,roof,42,base);
   // Taper the brick flue into a rolled iron cap. Leave the throat open.
   const ring=(z,r)=>Array.from({length:10},(_,i)=>[u+r*Math.cos(i*TAU/10),v+r*Math.sin(i*TAU/10),z]);
   let low=ring(roof+42,19);
   for(const [z,r,col] of [[top-57,15,'#653e33'],[top-47,15,'#bb704d'],[top-30,14.4,'#553836'],[top-21,14.4,'#bb704d'],[top-7,14,'#5d3a32'],[top-6,16,base],[top,16,base],[top,11,'#8b6954'],[top-9,11,'#23181c']]){
    if(z>=top-7)skin(0);
    const high=ring(z,r);
    for(let i=0;i<10;i++){
     const j=(i+1)%10;
     face([low[i],low[j],high[j],high[i]],col,.82+.24*Math.sin(i*TAU/10));
    }
    low=high;
   }
   face(low,'#e9581d',.74,false,1,0,true);
   light(u+13,v,top+2,'#ff4a23',31);
  });
  if(fixed)upper(p,paint,accent,base);
  skin(cabin?BOARDS:CONCRETE);
  if(cabin){
   const roof=bz+height+Math.min(79,h*.28),a=[x,y+h/2,roof],b=[x+w,y+h/2,roof];
   for(const d of [-1,1]){
    const v=y+h*.5+d*(h*.5+10);
    face([[x-7,v,bz+height],[x+w+7,v,bz+height],b,a],roofing,d<0?1:.85);
    const q=d===1?x+w:x;
    face([[q,y,bz+height],[q,y+h,bz+height],d===1?b:a],paint);
    stroke([x-6,v,bz+height],[x+w+6,v,bz+height],2.4,'#dfaf64');
   }
   skin(BRICK);box(x+w*.75,y+h*.42,32,31,roof-24,57,'#7a5c5a');
  }else if(!['bowling','radio','gas'].includes(style)&&!(fixed&&storeys(s,p).length)){
   box(x+w*.25,y+h*.44,Math.min(w*.43,113),Math.min(h*.36,75),bz+height+4,23,'#505265');
   if(motel||style==='cinema'){
    for(const n of [0,13,24])box(x+12,y+8,w-24,h-16,bz+height+n,5,n===13?accent:paint);
   }
  }
  skin(0);
  for(const [X,Y,u,v,width] of [[x,y+h/2,-1,0,h],[x+w,y+h/2,1,0,h],[x+w/2,y,0,-1,w],[x+w/2,y+h,0,1,w]]){
   if(!fixed&&((cam.x-X)*u+(cam.y-Y)*v<0||!visible(X,Y,width*.57)))continue;
   // Windows, doors and signs all use the same local floor on hilltops.
   const wallAt=facade(X,Y,u,v),at=(a,z,d)=>wallAt(a,bz+z,d),L=-width*.5;
   rect(at,L,0,width,13,base,1);
   rect(at,L,height-11,width,4,accent,2,true);
   if(width>=84&&name){
    const size=Math.min(201,width-17);
    const feature=width>=165&&width===Math.max(w,h)&&!p.feature&&(shop||cabin||motel||iron||lot&&['service','radio','gas'].includes(style)||style==='ferry');
    if(feature)entrance(at,width,height,style,paint,base,accent,Math.floor(hash(x,y)*991));
    const d=feature?23:5;
    if(feature){
     const a=size/2+4;
     rect(at,-a,height-48,a*2,36,base,d-1.2);
     for(const t of [-a,a])face([at(t,height-48,2),at(t,height-48,d-1.2),at(t,height-12,d-1.2),at(t,height-12,2)],base,.74);
     for(const z of [height-48,height-12])face([at(-a,z,2),at(a,z,2),at(a,z,d-1.2),at(-a,z,d-1.2)],paint,z===height-48?.56:1);
    }
    board(at,0,height-30,size,Math.min(size*.25,32),name,d,accent);
    halo(at(0,height-33,d+4),size*.57,accent,.11);
   }
   const count=Math.max(1,Math.round(width/(shop?67:garage?128:88))),dx=width/count;
   for(let j=0;j<count;j++){
    const a=L+j*dx+5,b=dx-10,seed=Math.abs(x+y+j*17);
    if(!visible(...at(a+b*.5,15).slice(0,2),b))continue;
    if(garage){
     // Starts above the skirting: two faces in one plane flicker as you drive.
     skin(STEEL);rect(at,a,13,b,height-60,sun?sun.door:fixed?paint:base,1);skin(0);
     if(!fixed)for(let z=4;z<height-50;z+=10)rect(at,a+2,z,b-4,2,'#777381',1.5);
     rect(at,a+6,32,b-12,11,'#181e32',2);
     if(iron){
      for(let k=0;k<5;k++)if((seed+k)%6)rect(at,a+9+k*(b-16)/5,34,(b-16)/5-4,7,seed%3?'#ff8c3c':'#edce83',2.6,true);
      rect(at,a-6,0,8,height-12,'#694536',3);
      for(const z of [15,65])rect(at,a-7,z,10,4,'#aa7856',3.5);
     }
     for(const t of [0,b-5])for(let k=0;k<3;k++)rect(at,a+t,9*k+3,5,5,'#edb761',3);
    }else if(hall){
     // Lit from inside: ceiling, departures board, seats and a gate desk.
     const top=height-46,wide=b+8,l=a-4,kind=seed%4;
     rect(at,l,10,wide,top-10,'#2a3148',1);
     rect(at,l+1.5,12,wide-3,top-13,'#85674f',1.5,true);rect(at,l+1.5,top-26,wide-3,25,'#bd9a72',1.7,true);
     rect(at,l+1.5,12,wide-3,9,'#5a3f35',1.7,true);
     for(let i=0;i<3;i++)rect(at,l+6+i*wide*.31,top-8,wide*.2,2.4,'#fff3d6',1.9,true);
     if(kind<2){
      rect(at,l+wide*.14,top-34,wide*.72,17,'#141827',2.1);
      for(let i=0;i<4;i++){rect(at,l+wide*.18,top-21-i*3.6,wide*(.16+.05*((seed>>i)%3)),1.7,'#ffd04a',2.3,true);rect(at,l+wide*.56,top-21-i*3.6,wide*.22,1.7,i===seed%4?'#ff6a4a':'#e8ecff',2.3,true);}
     }else rect(at,l+wide*.3,top-32,wide*.4,11,kind===2?'#e8b930':'#2f7fae',2.1,true,.8);
     if(kind===3){rect(at,l+wide*.2,13,wide*.5,15,'#3a4460',2.1);rect(at,l+wide*.2,27,wide*.5,2.2,'#d6dbe8',2.3);}
     else for(let i=0;i<5;i++){rect(at,l+wide*(.1+i*.165),18,wide*.12,11,['#31507a','#7a3340'][seed>>2&1],2.2);rect(at,l+wide*(.1+i*.165),13,1.6,5,'#1e2230',2.2);}
     for(const t of [0,wide*.5])rect(at,l+t-1.1,10,2.2,top-10,'#d3d8e4',3);
     for(const z of [top*.5,top-1])rect(at,l,z,wide,1.8,'#d3d8e4',3);
     if(fixed&&kind===2)face([at(l+wide*.10,12,3.2),at(l+wide*.17,12,3.2),at(l+wide*.44,top-3,3.2),at(l+wide*.37,top-3,3.2)],'#fff4e2',.5,false,.16,-.8,true);
    }else if(shop){
     rect(at,a-2,10,b+4,height-57,base,1);
     const color=['#364058','#2b364d','#42718a','#442b46','#4d4157'][seed%5];
     skin(SHOPGLASS);rect(at,a+1,12,b-2,height-62,color,1.6);skin(0);
     rect(at,a+2,13,b-4,3,accent,2,true,.48);
     // Pinned posters, interior shelves and reflection stripes behind glass.
     if(fixed){
      // The room behind the glass is drawn by the shader; only the frame and
      // an opening-hours card need shapes.
      rect(at,a+1,height-66,b-2,2.5,base,2.6);
      if(seed%3===0)rect(at,a+b*.62,17,b*.16,13,accent,2.4,true,.62);
     }else if(seed%4===0&&b>=32){
      rect(at,a+b*.26,19,b*.48,31,'#191934',2);
      rect(at,a+b*.29,22,b*.42,24,accent,2.4,false,.72);
      for(let i=0;i<3;i++)rect(at,a+b*.33,26+i*5,b*.27,2,base,2.8);
     }else{
      rect(at,a+4,22,b*.56,2,'#81939e',2);
      for(let i=0;i<3;i++)rect(at,a+5+i*b*.17,24,b*.1,8+seed%12,'#977779',2);
      stroke(at(a+b*.38,14,2.3),at(a+b*.73,height-52,2.3),2,'#8898ab');
     }
     rect(at,a+b/2,10,2,height-56,base,3);
    }else{
     const n=motel?2:1;
     for(let k=0;k<n;k++){
      const z=16+k*48;
      rect(at,a+4,z,b*.56,28,base,1);
      const home=(seed+k)%5<2;
      if(home)skin(LAMPLIT);
      rect(at,a+6,z+3,b*.56-4,22,(seed+k)%3?'#2f3444':accent,2,false,.91);
      skin(0);
      rect(at,a+4,z+13.4,b*.56,2,base,3);rect(at,a+1,z-3,b*.56+6,4,'#b09a8c',4);
      rect(at,a+4+b*.27,z,3,28,base,3);
      rect(at,a+b*.69,z-12,b*.26,43,base,2);
      rect(at,a+b*.74,z-1,3,4,accent,3,true);
     }
    }
   }
   if(hall){
    const ledge=(a,w,z,h,out,color)=>{
     const b=a+w;rect(at,a,z,w,h,color,out);
     for(const u of [a,b])face([at(u,z,.6),at(u,z,out),at(u,z+h,out),at(u,z+h,.6)],color,.72);
     for(const v of [z,z+h])face([at(a,v,.6),at(a,v,out),at(b,v,out),at(b,v,.6)],color,v===z?.5:1.2);
    };
    // White columns hold up a deep flat canopy, lit along its edge.
    const n=Math.max(1,Math.round(width/175)),z=height-46;
    for(let i=0;i<=n;i++)ledge(clamp(L+i*width/n-4,L+1,L+width-9),8,10,z-10,12,'#c9cedb');
    ledge(L-2,width+4,z,7,30,'#aab2c6');rect(at,L-2,z+1.6,width+4,3,'#ffe0a8',30.6,true);
   }
   if(shop&&!hall&&fixed&&width>240){
    // Brick piers divide a long front into separate shops, below its signs.
    const n=Math.round(width/175),top=height-40;
    for(let i=0;i<=n;i++){
     const u=clamp(L+i*width/n-5,L+1.5,L+width-11.5);
     skin(wall);rect(at,u,13,10,height-53,paint,18.5,false,1.12);skin(0);
     for(const e of [0,10])face([at(u+e,13,0),at(u+e,13,18.5),at(u+e,top,18.5),at(u+e,top,0)],base,1.3);
     face([at(u-2,top,0),at(u-2,top,20),at(u+12,top,20),at(u+12,top,0)],base,1.5);rect(at,u-2,top-5,14,5,base,20);
    }
   }
   if(motel){
    rect(at,L,54,width,7,base,6);
    rect(at,L,72,width,3,'#efac82',6);
    for(let j=0;j<width;j+=21)rect(at,L+j,55,2,19,base,6);
   }else if(hall);
   else if(shop){
    const top=height-43;
    for(let q=0;q<width;q+=22){
     const b=Math.min(width,q+22),row=Math.min(9,Math.floor((q+11)/width*Math.max(1,Math.round(width/175))));
     const col=(q/22)%2===0?fixed&&style!=='midway'?blend(paint,['#b0444a','#3f8a94','#c08a3a','#7d52a0'][(row+Math.floor(hash(x,y)*4))%4],.62):paint:style==='midway'||style==='diner'||style==='food'?'#efd8ae':base;
     face([at(L+q,top,1),at(L+b,top,1),at(L+b,top-10,17),at(L+q,top-10,17)],col);
     rect(at,L+q,top-15,b-q,5,col,17);
    }
   }else if(cabin)for(let j=3;j<width;j+=55)rect(at,L+j,0,5,height-9,'#493431',4);
  }
 }
 function blend(a,b,k){
  const n=i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-k)+parseInt(b.slice(i,i+2),16)*k).toString(16).padStart(2,'0');
  return '#'+n(1)+n(3)+n(5);
 }
 // Everything above the ground-floor roof. Baked once, like the walls below.
 function upper(p,paint,accent,base){
  const lampColor=pier?'#ffcf8a':'#ffd394';
  for(const q of storeys(s,p)){
   const {x,y,w,h,z,top,tone}=q;
   if(q.kind==='pavilion'){
    const cx=x+w/2,cy=y+h/2,r=w/2;
    const point=(i,radius,z)=>[cx+Math.cos(i*TAU/24)*radius,cy+Math.sin(i*TAU/24)*radius,z];
    for(let i=0;i<24;i++){
     const cloth=i%2?'#fae5ac':p.name==='FUN HOUSE'?'#368498':'#ad3647';
     const a=point(i,r,z+13),b=point(i+1,r,z+13),c=point(i+1,r*.29,z+r*.43),d=point(i,r*.29,z+r*.43);
     face([point(i,r,z),a,b,point(i+1,r,z)],cloth,.89);
     face([a,b,c,d],cloth,1.04);
     face([d,c,[cx,cy,top-34]],cloth,1.19);
     stroke(a,b,1.5,'#ffd175',true);
    }
    stroke([cx,cy,top-35],[cx,cy,top],1.75,'#ad7941');
    face([[cx,cy,top-1],[cx,cy,top-23],[cx+39,cy-4,top-10]],'#ff7642',1.18);
   }else if(q.kind==='flats'){
    const coat=blend(paint,(sun?sun.coats:['#a07a68','#6a7894','#8c7f70','#5c5570'])[tone],.55),trimmed=blend(base,sun?sun.stone:'#9a93a8',.35),stone=tone%2?CONCRETE:BRICK;
    skin(stone);box(x,y,w,h,z,top-z,coat);skin(0);
    box(x-3,y-3,w+6,h+6,top-3,6,trimmed);box(x-1.5,y-1.5,w+3,h+3,z,4,trimmed);
    for(const [X,Y,u,v,width] of [[x,y+h/2,-1,0,h],[x+w,y+h/2,1,0,h],[x+w/2,y,0,-1,w],[x+w/2,y+h,0,1,w]]){
     const at=facade(X,Y,u,v),n=Math.max(1,Math.floor((width-14)/34)),gap=(width-14)/n;
     for(let f=0;f<q.floors;f++){
      const sill=z+14+f*46;
      if(f)rect(at,-width/2,sill-9,width,2.4,trimmed,1.2);
      for(let i=0;i<n;i++){
       const a=-width/2+7+gap*(i+.5)-9,home=hash(X,Y,i,f);
       rect(at,a-1.6,sill-1.6,21.2,29.2,trimmed,.7);
       if(home<.36)skin(LAMPLIT);
       rect(at,a,sill,18,26,home<.36?lampColor:home<.44?accent:'#1c2234',1.5,home>=.36&&home<.44,home>=.36&&home<.44?.5:1);
       skin(0);
       rect(at,a+8.2,sill,1.6,26,trimmed,2.2);rect(at,a-3,sill-4,24,2.6,trimmed,3);
      }
     }
    }
    // A stair hut, and a glowing blade sign down the corner of the tallest.
    box(x+w*.3,y+h*.32,Math.min(40,w*.3),Math.min(34,h*.3),top+3,20,trimmed);
    if(q.floors>1){
     const d=hash(x,y,9)>.5?1:-1,cx=d>0?x+w+7:x-7,cy=y+h*(hash(y,x,4)>.5?.2:.8),tall=top-z-16;
     box(cx-6,cy-3,12,6,z+10,tall,'#241c34');
     for(const e of [-3.8,3.8]){
      const a=facade(cx,cy,0,Math.sign(e)),k=Math.floor(tall/15);
      for(let i=0;i<k;i++)rect(a,-4,z+14+i*15,8,10,i%2?accent:'#fff0d8',Math.abs(e),true,i%2?1:.55);
     }
     halo([cx+d*7,cy,z+tall/2],tall*.5,accent,.17);
    }
   }else if(q.kind==='saw'){
    // Glazed on the steep side, corrugated steel on the long slope.
    const P=(a,b,e)=>q.along?[x+a,y+b,e]:[x+b,y+a,e],L=q.along?w:h,D=q.along?h:w;
    skin(STEEL);face([P(6,0,top),P(6,D,top),P(L,D,z),P(L,0,z)],tone%2?'#6b4b42':'#75564a',1.02);skin(0);
    for(const b of [0,D])face([P(0,b,z),P(6,b,top),P(L,b,z)],'#4a332f',b?.95:.78);
    face([P(0,0,z),P(0,D,z),P(6,D,top),P(6,0,top)],'#3a2a2a',.9);
    const n=Math.max(2,Math.round(D/40));
    for(let i=0;i<n;i++){
     const a=D*i/n+3,b=D*(i+1)/n-3,on=hash(x,y,i)>.38;
     face([P(-.2,a,z+7),P(-.2,b,z+7),P(4.6,b,top-5),P(4.6,a,top-5)],on?'#ff9a42':'#2c2832',on?.62:1,false,1,-1,on);
    }
    stroke(P(6,0,top+1),P(6,D,top+1),1.8,'#a86a48');
   }else{
    const P=(a,b,e)=>q.along?[x+a,y+b,e]:[x+b,y+a,e],L=q.along?w:h,D=q.along?h:w,coat=blend(paint,sun?sun.stone:pier?'#56707c':lot?'#8a7468':'#6a7284',.6);
    skin(STEEL);
    face([P(0,0,z),P(L,0,z),P(L,D/2,top),P(0,D/2,top)],coat,.92);face([P(0,D,z),P(L,D,z),P(L,D/2,top),P(0,D/2,top)],coat,1.1);
    for(const a of [0,L])face([P(a,0,z),P(a,D,z),P(a,D/2,top)],paint,a?.95:.82);
    skin(0);
    box(...(q.along?[x-2,y+D/2-5,L+4,10]:[x+D/2-5,y-2,10,L+4]),top-2,5,base);
    // Skylights, and turbines along the ridge.
    const n=Math.max(2,Math.floor(L/120)),at=(a,k,e)=>P(a,k<0?D*(.5+k):D*(.5+k),z+(top-z)*(1-Math.abs(k)*2)+e);
    for(let i=0;i<n;i++){
     const a=L*(i+.5)/n;
     for(const k of [-1,1])if(hash(x,y,i,k)>.3)face([at(a-15,k*.34,.8),at(a+15,k*.34,.8),at(a+15,k*.13,.8),at(a-15,k*.13,.8)],lampColor,.34,false,1,-1,true);
     const [u,v]=P(a+L/n*.42,D/2,0);if(i<n-1){box(u-4,v-4,8,8,top+2,8,'#7c8292');box(u-7,v-7,14,14,top+10,7,'#99a0ae');}
    }
   }
  }
 }
 // The roof-mounted marquee is visible along both approaches to the beam.
 function marquee(){
  for(const v of [124,194])box(2230,v,10,10,110,117,'#544053');
  box(2225,27,20,211,169,55,'#522444');
  for(const d of [-1,1]){
   board(facade(2235,132,d,0),0,196,192,42,'INVASION',11,'#77fff1');
   for(const z of [169,222])for(let i=0;i<13;i++){
    const y=34+i*16;
    box(2235+d*13-2,y,4,6,z,5,i%2?'#ffe091':'#ee5380');
   }
  }
 }
 function trackSigns(){
  // Suspend the route boards between the shops, above the tram and cars.
  for(const [x,y0,y1] of [[-145,-632,-138],[1430,-590,-79]]){
   for(const y of [y0,y1])box(x-7,y-6,14,12,100,89,'#57495f');
   for(const offset of [-6,6])stroke([x+offset,y0,186],[x+offset,y1,186],2.6,'#564e66');
   box(x-5,-449,10,198,131,42,'#271c34');
   for(const d of [-1,1]){
    stroke([x,-350+d*63,166],[x,-350+d*63,186],3,'#987673');
    board(facade(x,-350,d,0),0,152,188,34,'TRAM LINE',6,'#ffbf50');
    for(const t of [-1,1])light(x+d*7,-350+t*97,151,'#ff8551',24);
   }
  }
 }
 function trackPrints(){
  for(let i=0;i<9;i++){
   const x=-1540+i*87,y=298+Math.sin(i*.86)*40+(i%2)*42;
   for(const j of [-1,0,1]){
    face([[x-12,y-6,.48],[x+12,y+10*j-5,.48],[x+27-6*Math.abs(j),y+18*j,.48],[x+12,y+10*j+5,.48],[x-12,y+6,.48]],'#ffcb66',1,true,.7);
   }
  }
 }
 function tramRails(h){
  // Split into blocks so the entire line doesn't submit on every draw.
  for(let start=h.x1;start<h.x2;start+=520){
   const length=Math.min(520,h.x2-start),y=h.y;
   const emit=()=>{
    for(const d of [-1,1]){
     ground(start,y+15*d-2,length,4,.38,'#c8bbc1',1,true,.83);
     ground(start,y+36*d-1,length,2,.44,'#fcaa5a',1,true,.8);
     for(let i=0;i<length;i+=65){
      ground(start+i,y+d*35-4,13,8,.49,'#ffcb4e',1,true,.88);
     }
    }
    for(let i=0;i<length;i+=26)ground(start+i,y-22,5,44,.3,'#261d31',1,true,.63);
   };
   if(fixed)group(start+length/2,y,335,emit);
   else if(visible(start+length/2,y,335))emit();
  }
 }
 function shutter(p){
  const {x,y,w,h,broken,across}=p;
  const reward=p.drop&&root.Wreck?.supplies[p.drop];
  const color=broken?'#5dfbd7':reward?.color||'#ffac55';
  box(x,y,w,h,87,11,'#363341');
  // Guide drivers through the longer bays from either end.
  const length=across?h:w;
  if(broken&&length>200){
   const lane=(u,v,z)=>across?[x+u,y+v,z]:[x+v,y+u,z];
   for(let i=0;i<5;i++){
    const t=length*(i+.5)/5;
    for(const side of [13,179])stroke(lane(side,t-18,1),lane(side,t+18,1),2,color,true);
    stroke(lane(58,t,85),lane(134,t,85),2,'#fff3ce',true);
   }
  }
  if(!broken){
   const coat=park?'#67422e':mall?'#5a4a6c':lot?'#89443a':sub?'#7a625a':'#6e5a5c',edge=park?'#8a5f40':mall?'#8676a0':'#8f8078';
   skin(park?BOARDS:sub?BRICK:STEEL);box(x,y,w,h,0,87,coat);skin(0);
   // The long sides read as a lock-up: ribs, a kick plate and high windows.
   for(const d of [-1,1]){
    const at=across?facade(x+w*(1+d)*.5,y+h*.5,d,0):facade(x+w*.5,y+h*(1+d)*.5,0,d),run=across?h:w,n=Math.max(1,Math.round(run/62));
    rect(at,-run/2,0,run,9,'#2b2833',.8);
    for(let i=0;i<=n;i++)rect(at,clamp(-run/2+i*run/n-2.5,-run/2,run/2-5),0,5,86,edge,1.8);
    for(let i=0;i<n;i++){
     const a=-run/2+(i+.5)*run/n;
     rect(at,a-17,59,34,15,'#24222e',1.1);
     rect(at,a-15,61,30,11,color,1.5,true,i%3?.22:.55);
    }
   }
  }
  for(const d of [-1,1]){
   const at=across?facade(x+w*.5,y+h*(1+d)*.5,0,d):facade(x+w*(1+d)*.5,y+h*.5,d,0);
   if(!broken){
    if(park){
     for(let j=-90;j<96;j+=16)rect(at,j,1,3,85,'#9f6845',1);
     for(const side of [-1,1])stroke(at(0,9,2),at(side*88,77,2),5,'#c18e62');
    }else for(let j=6;j<86;j+=8)rect(at,-95,j,190,2,mall?'#a376bc':'#c68e73',1);
    if(reward)board(at,0,75,114,19,reward.label.toUpperCase(),4,color);
    board(at,0,43,144,29,'RAM THROUGH',6);
   }
   rect(at,-96,94,192,5,color,2,true);
   for(const t of [-1,1]){
    rect(at,t*92-3,0,6,96,color,3,true);
    for(let j=0;j<3;j++){
     const z=12+j*24;
     stroke(at(t*57,0,z+13),at(0,0,z),2.7,color,true);
    }
   }
  }
 }
 // These pieces stay out of the baked scenery. Their collision footprint and
 // their animation clock come from the simulation, so a restart resets both.
 function breakable(p){
  const {x,y,w,h,visual}=p;
  if(!visible(x+w/2,y+h/2,Math.hypot(w,h)/2+190)||obstructs(p))return;
  const X=x+w/2,Y=y+h/2,bz=p.baseZ||0,distance=Math.hypot(cam.x-X,cam.y-Y);
  // Replays share the map with the match. A future impact has not happened yet.
  if(p.broken&&p.brokenAt>s.time)p={...p,broken:false};
  const fall=p.broken?(quiet?1:clamp((s.time-(p.brokenAt??s.time-2))/.84,0,1)):0;
  if(item&&distance<820){
   if(visual==='pump'&&!p.broken&&item('pump',X,Y,bz,Y>465?0:Math.PI)){
    shade?.(X,Y,bz,0,22,18,.7);
    halo([X,Y,bz+46],17,'#ffb444',.56);
    return;
   }
   if(visual==='barrier'){
    const u=Math.min(1,fall*1.4),a=(u*u*(3-2*u)-.10*Math.sin((fall-u/1.4)*11))*Math.PI*.49;
    const q=[Math.sin(a/2),0,0,Math.cos(a/2)];
    if(item('barrier',X,Y,bz,0,1,q)){
     shade?.(X,Y-16*Math.sin(a),bz,0,w*.68,12+18*Math.sin(a),.63);
     if(!p.broken)for(const side of [-1,1]){
      const glow=quiet||calm?.43:.4+.25*Math.sin(time*5.4+side*1.57+X);
      halo([X+side*24,Y,bz+37],11,'#ffac28',glow);
     }
     return;
    }
   }
  }
  if(!p.broken&&distance<600){
   // The rest carry painted lettering, unless there is no sign sheet to print.
   const text=visual==='bone'?'BONE QUARRY':hardware?null:lettering[visual];
   if(text)sign(text,X,Y,(p.baseZ||0)+(visual==='screen'?126:visual==='bone'?111:visual==='sign'?68:76),
    visual==='bone'?'#ffe4b1':'#ffd18a',.9,s.props,600);
  }
  // Cache world-space vertices for the two stable poses. Always resubmit
  // through the dynamic pass, so broken pieces never reappear on rematch.
  const links=visual==='fence'&&distance<580;
  if(p.broken&&fall<1)return shape(p,fall,face,halo,letter,links);
  let mesh=pieces.get(p);
  if(!mesh||mesh.broken!==p.broken||mesh.links!==links){
   mesh={broken:p.broken,links,faces:[],skins:new Map(),lights:[],words:[]};
   // The pieces are built once and replayed, so each keeps the skin it was made with.
   let kind=0;
   shape(p,fall,(...args)=>{if(kind)mesh.skins.set(args,kind);mesh.faces.push(args);},(...args)=>mesh.lights.push(args),(...args)=>mesh.words.push(args),links,k=>{kind=k;});
   pieces.set(p,mesh);
  }
  for(const args of mesh.faces){
   const kind=mesh.skins.get(args);
   if(kind)skin(kind);
   face(...args);
   if(kind)skin(0);
  }
  for(const args of mesh.lights)halo(...args);
  for(const args of mesh.words)letter(...args);
 }
 function letter(pts,name){if(hardware)panel(pts,name);}
 function shape(p,fall,face,halo,letter,links,skin=()=>{}){
  const {x,y,w,h,visual}=p,bz=p.baseZ||0;
  const X=x+w/2,Y=y+h/2,half=w/2,depth=h/2;
  const ease=fall*fall*(3-2*fall);
  let tilt=0;
  // Rotate the panels around the base, leaving their fallen pieces on the
  // pavement. Separate sections settle at slightly different angles.
  function pt(u,v,z){
   const c=Math.cos(tilt),t=Math.sin(tilt);
   return [X+u,Y+v*c-z*t,bz+Math.max(.7,v*t+z*c)];
  }
  function slab(u,v,z,a,b,c,color){
   const A=pt(u,v,z),B=pt(u+a,v,z),C=pt(u+a,v+b,z),D=pt(u,v+b,z);
   const E=pt(u,v,z+c),F=pt(u+a,v,z+c),G=pt(u+a,v+b,z+c),H=pt(u,v+b,z+c);
   face([A,B,F,E],color,.94);face([B,C,G,F],color,.74);
   face([C,D,H,G],color,.84);face([D,A,E,H],color,.79);
   face([E,F,G,H],color,1.08);
  }
  function plate(a,b,c,d,color,lit=false){
   face([pt(...a),pt(...b),pt(...c),pt(...d)],color,1,false,1,0,lit);
  }
  function panelAt(u,v,z,a,c,col,lit=false){
   plate([u,v,z],[u+a,v,z],[u+a,v,z+c],[u,v,z+c],col,lit);
  }
  // A bone: six-sided rings along [u,v,z,radius], lit by the way each side faces.
  function limb(path,colors){
   const rings=path.map(([x,y,z,r],i)=>{
    const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],d=[0,1,2].map(k=>b[k]-a[k]),l=Math.hypot(...d);
    const flat=Math.abs(d[0])>.9*l,m=flat?[0,1,0]:[1,0,0],dot=(m[0]*d[0]+m[1]*d[1])/l/l,e=m.map((k,j)=>k-d[j]*dot),el=Math.hypot(...e),p=e.map(k=>k/el);
    const q=[(d[1]*p[2]-d[2]*p[1])/l,(d[2]*p[0]-d[0]*p[2])/l,(d[0]*p[1]-d[1]*p[0])/l];
    return Array.from({length:6},(_,j)=>{
     const c=Math.cos(j*Math.PI/3),s=Math.sin(j*Math.PI/3),n=p.map((k,o)=>k*c+q[o]*s);
     return {at:[x+n[0]*r,y+n[1]*r,z+n[2]*r],n};
    });
   });
   for(let i=0;i<rings.length-1;i++)for(let j=0;j<6;j++){
    const a=rings[i],b=rings[i+1],k=(j+1)%6,n=[0,1,2].map(o=>(a[j].n[o]+a[k].n[o])/2);
    face([a[j],a[k],b[k],b[j]].map(o=>pt(...o.at)),Array.isArray(colors)?colors[i]:colors,.84+.26*n[2]-.10*n[1]+.07*n[0]);
   }
  }
  // A gear standing in the plane of the gate: rim, teeth, spokes and hub.
  function gear(cx,cz,r,teeth,turn,color,dark){
   const at=(a,k,y)=>[cx+Math.cos(a)*k,y,cz+Math.sin(a)*k],put=(l,c,k)=>face(l.map(q=>pt(...q)),c,k);
   const rim=r-3.2,hole=r*.62,step=TAU/teeth;
   for(let j=0;j<teeth;j++){
    const a=turn+j*step,b=a+step,m=a+step*.22,n=a+step*.66,lit=.78+.3*Math.sin(a+step/2);
    for(const y of [-2.6,2.6]){
     put([at(a,hole,y),at(a,rim,y),at(b,rim,y),at(b,hole,y)],color,.94);
     put([at(m,rim-.3,y),at(m+.07,r,y),at(n-.07,r,y),at(n,rim-.3,y)],color,1.02);
    }
    put([at(m+.07,r,-2.6),at(n-.07,r,-2.6),at(n-.07,r,2.6),at(m+.07,r,2.6)],color,lit+.12);
    put([at(a,hole,-2.6),at(b,hole,-2.6),at(b,hole,2.6),at(a,hole,2.6)],dark,1.5-lit);
   }
   for(const y of [-1.4,1.4])for(let j=0;j<3;j++){
    const a=turn+j*Math.PI/3,c=Math.cos(a)*(hole+.6),s=Math.sin(a)*(hole+.6),e=r*.085,ex=-Math.sin(a)*e,ez=Math.cos(a)*e;
    plate([cx-c+ex,y,cz-s+ez],[cx+c+ex,y,cz+s+ez],[cx+c-ex,y,cz+s-ez],[cx-c-ex,y,cz-s-ez],dark);
   }
   for(const y of [-3.4,3.4])for(const j of [0,3])plate(...[0,1,2,3].map(k=>at(turn+(j+k)*Math.PI/3,r*.25,y)),color);
  }
  // The same painted board on both faces of a slab from v to v+b.
  function words(name,u,v,z,a,b,c){
   letter([pt(u+a,v-.6,z+c),pt(u,v-.6,z+c),pt(u,v-.6,z),pt(u+a,v-.6,z)],name);
   letter([pt(u,v+b+.6,z+c),pt(u+a,v+b+.6,z+c),pt(u+a,v+b+.6,z),pt(u,v+b+.6,z)],name);
  }
  // A lettered board standing on top of a row of bays.
  function header(z,a,c){
   angle();
   slab(-a/2-2,-3,z,a+4,6,c+4,'#3b3140');
   words(lettering[visual],-a/2,-3,z+2,a,6,c);
  }
  function angle(n=0){tilt=ease*Math.PI*.5*(.95+(n%3)*.025);}
  if(visual==='pump'){
   if(!p.broken){
    slab(-14,-14,0,28,28,5,'#454551');
    slab(-10,-9,5,20,18,37,'#a85842');
    slab(-12,-10,42,24,20,6,'#f4ab55');
    for(const v of [-10.4,10.4]){
     panelAt(-7,v,27,14,12,'#233745');
     panelAt(-5,v*1.06,31,10,4,'#9dffc4',true);
     panelAt(-7,v,13,14,4,'#ffd478',true);
    }
    slab(10,-3,17,4,6,23,'#30313c');
    slab(8,-3,15,5,6,7,'#f6bc6b');
    halo([X,Y,bz+45],21,'#ffbe62',.35);
   }else{
    // Leave the footplate bolted down as the scorched shell peels away.
    slab(-13,-10,0,26,20,2.4,'#292431');
    slab(-11,-8,2.4,22,16,1.4,'#635453');
    slab(-9,-6,3.8,18,12,1.2,'#241e2a');
    for(const u of [-8,6])for(const v of [-6,4])slab(u,v,4.8,2,2,1.6,'#a49789');
    for(const u of [-5,3]){
     const z=u<0?9:12;
     slab(u,-2,5,3,4,z-5,'#43353a');
     slab(u-.5,-2.5,z,4,5,1.5,'#bf7842');
     slab(u+.4,-1.5,z+1.5,2.2,3,.25,'#231f2e');
    }
    angle();
    slab(-10,-1,11,20,3,16,'#832e29');
    slab(-9,2,12,18,1,9,'#422831');
    slab(-11,-1,26,22,5,2,'#8c7975');
    slab(-6,3,21,10,1,4,'#272332');
   }
   return;
  }
  if(visual==='barrier'){
   angle();
   slab(-half,-8,0,8,16,5,'#44424b');
   slab(half-8,-8,0,8,16,5,'#44424b');
   slab(-half+5,-3,5,5,6,35,'#5f5352');
   slab(half-10,-3,5,5,6,35,'#5f5352');
   slab(-half,-5,23,w,10,14,'#e99447');
   for(const q of [-5.3,5.3])for(let u=-half+4;u<half-7;u+=14){
    plate([u,q,24],[u+5,q,24],[u+11,q,36],[u+6,q,36],'#eee0a1',true);
   }
   return;
  }
  const bays=visual==='fence'?4:visual==='bone'?5:visual==='screen'?3:visual==='doors'?3:visual==='sign'?1:2;
  const width=w/bays;
  for(let i=0;i<bays;i++){
   angle(i);
   const u=-half+i*width,v=-Math.min(depth,5);
   if(visual==='fence'){
    // Buckle the middle sections first. Each bay carries its own mesh,
    // reflector and brace through the fall, then rests at a different angle.
    const delay=i===0||i===3?.16:.02,t=clamp((fall-delay-i*.027)/.71,0,1);
    tilt=t*t*(3-2*t)*[1.42,1.54,1.49,1.38][i];
    const edge=u+width-(i===bays-1?5:0);
    for(const post of i===bays-1?[u,edge]:[u]){
     slab(post,v,0,5,10,52,'#646472');
     slab(post-.35,v-.4,52.2,5.7,10.8,1.8,'#abb6ba');
     slab(post-.24,v-.3,35,5.48,10.6,5,'#ec653c');
    }
    for(const h of [8,48])slab(u+5,v+2,h,edge-u-5,5,3,'#a3a3a7');
    if(links){
     // Two offset layers of wire, clipped to the opening between rails.
     const left=u+5,right=edge,lo=11,hi=48;
     for(const dir of [-1,1])for(let k=left-(hi-lo);k<right;k+=12){
      const x0=Math.max(k,left),x1=Math.min(k+hi-lo,right);
      if(x1-x0<.8)continue;
      const z0=dir>0?lo+x0-k:hi-x0+k,z1=z0+dir*(x1-x0),y=dir*.56;
      plate([x0,y,z0],[x1,y,z1],[x1,y,z1+.64],[x0,y,z0+.64],dir>0?'#8b969f':'#626a76');
     }
    }
    const [a,b]=i%2?[46,10]:[10,46];
    plate([u+5,v+1,a],[u+5,v+1,a+2],[edge,v+1,b+2],[edge,v+1,b],'#9196a2');
    for(const side of [-1,1]){
     const mid=(u+5+edge)/2,y=side*4.5;
     panelAt(mid-8,y,25,16,9,'#31262a');
     for(const d of [-6,0])plate([mid+d,y+side*.32,26],[mid+d+3,y+side*.32,26],
      [mid+d+6,y+side*.32,33],[mid+d+3,y+side*.32,33],'#ffd66a',true);
    }
   }else if(visual==='bone'){
    // Curved ribs meet the spine above the road. Each rib falls with its
    // own section of the frame.
    const mid=u+width/2,z=76+Math.sin((i+.5)/bays*Math.PI)*35;
    // One smooth run from foot to foot: thick where it stands, slim on top.
    const rib=[];
    for(let j=0;j<13;j++){
     const t=j/6-1,a=Math.abs(t);
     rib.push([mid-9*(1-a**3),30*Math.sign(t)*Math.sqrt(1-(1-a)**1.9),1+(z-1)*(1-a**2.7),2.7+2.7*a**1.5]);
    }
    limb(rib,['#8f7655','#b99c70','#d3bb8b','#dfc595','#e6d5ac','#e6d5ac','#e6d5ac','#e6d5ac','#dfc595','#d3bb8b','#b99c70','#8f7655']);
    // A bone of the back sits on each rib, with its fin, and meets the next.
    const c=mid-9,s=width/2;
    limb([[c-s,0,z+2,2.2],[c-s+2,0,z+2,6],[c-4,0,z+2,4.4],[c+4,0,z+2,4.4],[c+s-2,0,z+2,6],[c+s,0,z+2,2.2]],'#d9c293');
    limb([[c+3,0,z+5,3.4],[c-1,0,z+15,2.7],[c-6,0,z+24,2],[c-8,0,z+26,.3]],'#e6d5ac');
   }else if(visual==='screen'){
    slab(u+5,v,0,7,10,149,'#5a4653');
    slab(u,v,49,width,10,98,'#574955');
    for(const side of [-1,1]){
     const q=side<0?v-.2:v+10.2;
     panelAt(u+4,q,56,width-8,84,'#988782');
     if(!p.broken){
      panelAt(u+8,q+side*.55,63,width-16,69,'#27303e');
      panelAt(u+12,q+side*1.1,72,width-24,3,'#f2bd76',true);
     }
    }
    if(i===1&&!p.broken)words(lettering.screen,u+9,v-1.2,88,width-18,12.4,(width-18)/3.4);
    slab(u,v,145,width,10,5,'#b59675');
   }else if(visual==='doors'||visual==='store'){
    const z=visual==='store'?72:60;
    slab(u,v,0,5,10,z+7,'#685268');
    slab(u,v+1,2,width,8,5,'#8e6b64');
    for(const side of [-1,1]){
     const q=side<0?v-.3:v+10.3;
     if(hardware&&!p.broken){
      // A lit shop behind real panes until somebody drives through it. Once it
      // falls the glass goes dark: the room must not swing with the frame.
      const n=visual==='store'?2:1,wide=(width-10)/n;
      skin(SHOPGLASS);
      for(let j=0;j<n;j++)panelAt(u+5+j*wide,q,8,wide,z-11,i%2?'#43406a':'#345362');
      skin(0);
      for(let j=0;j<n;j++){
       panelAt(u+5+j*wide,q+side*.5,z-22,wide,2,'#54415a');
       panelAt(u+4+(j+.5)*wide,q+side*.5,8,2,z-11,'#54415a');
       if(j)panelAt(u+3.5+j*wide,q+side*.6,8,3,z-11,'#685268');
      }
     }else panelAt(u+5,q,8,width-10,z-11,'#345362');
     panelAt(u+7,q+side*.6,hardware&&!p.broken?8.6:12,width-14,3,'#e5a96b',true);
     panelAt(u+width*.76,q+side*.7,20,2,13,'#b8b5a1');
     if(p.broken){
      const edge=q+side*.8;
      plate([u+8,edge,18],[u+width*.35,edge,23],[u+width*.20,edge,z-5],
       [u+8,edge,z-8],'#7b9fa3');
      plate([u+width*.52,edge,25],[u+width*.68,edge,20],[u+width*.75,edge,z-5],
       [u+width*.61,edge,z-4],'#638b93');
     }
    }
    slab(u,v-2,z,width,14,6,visual==='store'?'#c16659':'#a7688d');
    if(visual==='store'){
     slab(u,v-8,z-5,width,20,4,'#e7a55e');
     // A striped awning over the pavement on either side.
     if(hardware)for(let j=0,n=8,wide=width/n;j<n;j++)for(const side of [-1,1]){
      const top=side<0?v-2:v+12,out=side<0?v-17:v+27,a=u+j*wide,col=(j+i)%2?'#efd9b4':'#b8455a';
      plate([a,top,z+3],[a+wide,top,z+3],[a+wide,out,z-9],[a,out,z-9],col);
      plate([a,out,z-9],[a+wide,out,z-9],[a+wide,out,z-12],[a,out,z-12],(j+i)%2?'#d9bf97':'#96354a');
     }
    }
   }else if(visual==='machine'){
    slab(u,v,0,width,10,9,'#3a3435');
    slab(u+4,v,8,8,10,65,'#796459');
    slab(u+width-12,v,8,8,10,65,'#796459');
    slab(u,v,57,width,10,15,'#b27646');
    // Three gears in mesh, open between their spokes, over a hazard plate.
    const mid=u+width/2;
    gear(mid,33,20,12,.13,'#dc8f3f','#8a5230');
    for(const side of [-1,1]){
     gear(mid+side*29.4,33-side*5,11.4,7,side*.2,'#b9623a','#6f4433');
     const q=side<0?v-.4:v+10.4;
     panelAt(u+5,q,62,width-10,3,'#ffd36c',true);
     for(let j=0;j<5;j++){
      const a=u+7+j*(width-14)/5,w=(width-14)/10;
      plate([a,q,1.4],[a+w,q,1.4],[a+w+6,q,7.6],[a+6,q,7.6],'#f0b23e');
     }
    }
   }else if(visual==='sign'){
    for(const k of [.16,.8])slab(u+width*k,v+2,0,width*.04,6,40,'#655561');
    slab(u,v,40,width,10,35,'#864755');
    slab(u-2,v-1,75,width+4,12,3,'#c9a06c');
    words(lettering.sign,u+4,v,43,width-8,10,29);
   }
  }
  if(visual==='store')header(79,96,20);
  else if(visual==='doors')header(67,128,20);
  else if(visual==='machine')header(73,104,20);

 }
 function shortcut(p){
  const {x,y}=p,bz=p.z||0;
  if(!visible(x,y,110))return;
  const t=time*1.6,pt=(i,r,z)=>[x+r*Math.cos(i),y+r*Math.sin(i),bz+z];
  const pulse=.6+.37*Math.sin(t*2),lie=lay&&rolling?draw=>lay(x,y,bz,draw):draw=>draw();
  // The pulse and sparks move. The three bands keep the same cuts on the slope.
  let ring=rings.get(p);
  if(!ring||ring.x!==x||ring.y!==y||ring.z!==bz){
   ring={x,y,z:bz,bands:[]};
   for(let i=0;i<24;i++){
    const a=i*TAU/24,b=a+TAU/24;
    ring.bands.push({a,b,
     floor:Object.freeze([pt(a,15,.52),pt(b,15,.52),pt(b,62,.52),pt(a,62,.52)]),
     rim:Object.freeze([pt(a,52,.63),pt(b-.04,52,.63),pt(b-.04,64,.63),pt(a,64,.63)]),
     wall:i%2?null:Object.freeze([pt(a,52,1),pt(b,52,1),pt(b,43,82),pt(a,43,82)])});
   }
   rings.set(p,ring);
  }
  lie(()=>{for(let i=0;i<ring.bands.length;i++){
   const {a,b,floor,rim,wall}=ring.bands[i];
   face(floor,'#6642b5',1,false,.52);
   face(rim,i%2?'#d29aff':'#7c68eb',1,false,1,0,true);
   if(!wall)continue;
   const z=(t*16+i*9)%112;
   stroke(pt(a+t*.44,41,z),pt(b+t*.44,39,z+24),1.45,'#b879ff',true);
   face(wall,'#9762ff',1,false,.13*pulse);
  }});
  halo([x,y,bz+25],68,'#9e49ff',.55);
  sign('SHORTCUT',x,y,bz+118,'#dcacff',1.02,s.props,710);
 }
 function fixture({x,y,u,v,height:z,color,base}){
   const pt=(k,h,side=0)=>[x+k*u-v*side,y+k*v+u*side,h];
   const arm=mall?45:61;
   stroke(pt(0,base),pt(0,z),3.55,'#474553');
   stroke(pt(0,z-22),pt(arm*.56,z),1.85,'#71717b');
   stroke(pt(0,z),pt(arm,z),2.75,'#5b6066');
   stroke(pt(arm-18,z-3),pt(arm+6,z-3),4.4,'#323247');
   stroke(pt(arm-15,z-6),pt(arm+5,z-6),2.15,color,true);
   halo(pt(arm-6,z-5),43,color,.53);
   if(base===0)for(const h of [8,17])stroke(pt(0,h),pt(0,h+4),4.4,color,true);
   if(!lot){
    const sign=facade(x+u*5,y+v*5,u,v);
    rect(sign,-11,z-56,22,34,park?'#255444':'#773865',0);
    for(const h of [z-54,z-25])rect(sign,-11,h,22,1.6,color,.4,true,.79);
    for(const d of [-.5,.5])face(STAR.map(([a,h])=>sign(a*8,z-39+h*8,d)),color,.92,false,1,-.4,true);
    stroke(pt(0,z-19,-13),pt(0,z-19,13),1.3,'#b59068');
   }
 }
 function powerLines(){
  // Sagging overhead lines on the motor strip. Connections are routed
  // over parking blocks, leaving the boulevard clear.
  if(lot){
   const poles=[[-3537,884],[-2648,790],[-1640,766],[-711,809],[-80,914],[480,992],[1350,1161],[2042,924],[2825,785],[4215,805],[4890,952]];
   for(let i=0;i<poles.length;i++){
    const [x,y]=poles[i],prior=poles[i-1];
    if(visible(x,y,113)&&i!==6){
     box(x-4,y-4,8,8,0,214,'#503744');
     box(x-3,y-39,6,78,202,6,'#735451');
     for(const j of [-1,1])box(x-3,y+j*32-3,6,6,207,7,'#302937');
    }
    if(!prior||i===6||i===7||!visible((x+prior[0])/2,(y+prior[1])/2,720))continue;
    for(const v of [-32,32]){
     const knot=t=>[prior[0]+(x-prior[0])*t,prior[1]+(y-prior[1])*t+v,214-112*t*(1-t)];
     for(let j=0;j<8;j++)stroke(knot(j/8),knot((j+1)/8),1.05,'#231a2b');
    }
   }
  }
 }
 // A fence or parking bay belongs to a side of the building. Switching
 // either with the viewer made a whole row jump across the street.
 function frontage({style,x,y,w,h,baseZ=0}){
  const facade=(x,y,dx,dy)=>(u,z,d=0)=>[x+dx*d-dy*u,y+dy*d+dx*u,z+baseZ];
  for(const d of [-1,1]){
   if(style==='forest'||style==='pine'||style==='camp'){
    const at=facade(x+w*.5,y+(d+1)*h/2,0,d);
    for(const z of [25,39])stroke(at(-w/2,z,-3.8),at(w/2,z,-3.8),2.7,'#855d43');
    for(let j=-w/2+8;j<w/2-3;j+=58){
     stroke(at(j,0,-3),at(j,46,-3),4,'#5a4a3f');
     stroke(at(j,41,-2.4),at(j,45,-2.4),4.1,'#ce9b5d');
    }
   }
   if(style==='garage'||style==='diner'||style==='motel'||style==='station'||style==='bowling'){
    const at=facade(x+w*.5,y+(d+1)*h/2,0,d);
    for(let j=-w/2+12;j<w/2;j+=67){
     face([at(j,.21,17),at(j+2.5,.21,17),at(j+17,.21,107),at(j+14.5,.21,107)],mall?'#e0c595':'#f09367',1,true,.56);
     stroke(at(j+18,.45,35),at(j+47,.45,35),1.5,'#dabc8c');
    }
   }
  }
 }
 // The ground that scenery models stand on: lawns, gravel and earth banks.
 // Its rim is the line that stops a car, so it is always easy to see.
 function grounds(p,kind){
  const {x,y,w,h,name}=p,z=p.baseZ||0;
  const plate=(inset,top,c,m,k=1)=>{skin(m);face([[x+inset,y+inset,top],[x+w-inset,y+inset,top],[x+w-inset,y+h-inset,top],[x+inset,y+h-inset,top]],c,k);skin(0);};
  function bank(rise,inset,c,m){
   const o=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],q=[[x+inset,y+inset],[x+w-inset,y+inset],[x+w-inset,y+h-inset],[x+inset,y+h-inset]];
   skin(m);
   for(let j=0;j<4;j++){const i=(j+1)%4;face([[...o[j],z-.5],[...o[i],z-.5],[...q[i],z+rise],[...q[j],z+rise]],c,[.92,1.04,1.1,.88][j]);}
   skin(0);
  }
  const kerb=(high,c,wide=5)=>{skin(CONCRETE);box(x,y,w,wide,z,high,c);box(x,y+h-wide,w,wide,z,high,c);box(x,y+wide,wide,h-2*wide,z,high,c);box(x+w-wide,y+wide,wide,h-2*wide,z,high,c);skin(0);};
  const rail=(c,top,step)=>{
   for(const [a,b,u,v,len] of [[x+4,y+4,1,0,w-8],[x+4,y+h-4,1,0,w-8],[x+4,y+4,0,1,h-8],[x+w-4,y+4,0,1,h-8]]){
    const n=Math.max(1,Math.round(len/step));
    for(let i=0;i<=n;i++)box(a+u*len*i/n-2,b+v*len*i/n-2,4,4,z,top,c);
    for(const k of [.45,.88])box(a-1,b-1,u?len:2,v?len:2,z+top*k,2.6,c);
   }
  };
  if(kind==='forest'||kind==='pine'){
   bank(17,20,park?'#3a4a35':'#33463c',EARTH);plate(20,z+17,park?'#2f4632':'#2c4436',EARTH);
  }else if(kind==='stone'||kind==='cliff'){
   bank(9,26,lot?'#7a4233':sub?'#3d4650':'#46544f',EARTH);plate(26,z+9,lot?'#8a4a36':sub?'#3c4a40':'#4c5a54',EARTH);
  }else if(kind==='homes'||kind==='lawn'){
   kerb(4,'#7f8290');plate(5,z+1.6,'#3c6a48',EARTH);
  }else if(kind==='cabins'){
   kerb(5,'#5d4634',7);plate(7,z+1.6,'#5a4a38',EARTH);
  }else if(kind==='caravans'){
   kerb(3,'#7a5a4c');plate(5,z+1.6,'#6a4a40',EARTH);rail('#b98f72',13,58);
  }else if(kind==='diner'){
   kerb(6,'#a48a8a',6);plate(6,z+1.6,'#40384a',10);
  }else if(kind==='yard'){
   kerb(3,'#80737c');plate(5,z+1.2,'#453c48',10);rail('#8a93a4',12,64);
  }else if(kind==='scrap'){
   plate(4,z+.9,'#4a3a34',EARTH);
   // Concrete barriers, end to end.
   skin(CONCRETE);
   for(const [a,b,u,v,len] of [[x,y,1,0,w],[x,y+h-9,1,0,w],[x,y+9,0,1,h-18],[x+w-9,y+9,0,1,h-18]]){
    const n=Math.max(1,Math.round(len/64));
    for(let i=0;i<n;i++)box(a+u*(len*i/n+1),b+v*(len*i/n+1),u?len/n-2:9,v?len/n-2:9,z,i%5===3?10:14,i%4?'#6d625e':'#8f5a34');
   }
   skin(0);
  }
  // Drives run from the gate to the house.
  for(const pad of root.LCRProps.fixed(s).pads)if(pad.every(([a,b])=>a>=x-1&&a<=x+w+1&&b>=y-1&&b<=y+h+1)){skin(CONCRETE);face(pad,'#75757f',1,false,1,-1);skin(0);}
  if(!name)return;
  const [u,v]=root.LCRProps.towardRoad(s,p),wide=u?h:w,tall=kind==='diner'||kind==='yard'||kind==='scrap';
  const at=facade(x+w/2+u*(w/2-13),y+h/2+v*(h/2-13),u,v),size=Math.min(tall?132:96,wide-20),side=wide/2-size/2-12,top=tall?92:34,deep=size*.25;
  const back=facade(x+w/2+u*(w/2-13),y+h/2+v*(h/2-13),-u,-v),accent=(styles[p.style]||styles.depot)[1];
  for(const d of tall?[0]:[-1,1]){const q=at(side+d*(size/2-6),0);box(q[0]-(tall?4:2.5),q[1]-(tall?4:2.5),tall?8:5,tall?8:5,z,top,kind==='cabins'?'#6b4a33':'#7b7f92');}
  const q=at(side,0),a=u?6:size+6,b=u?size+6:6;
  box(q[0]-a/2,q[1]-b/2,a,b,z+top-(tall?0:deep/2+3),deep+6,kind==='cabins'?'#4a3426':'#2b2a3c');
  const mid=z+top+(tall?deep/2+3:0);
  board(at,side,mid,size,deep,name,3.6,accent);board(back,-side,mid,size,deep,name,3.6,accent);
  if(tall)halo(at(side,mid,9),size*.5,accent,.14);
 }
 function chaseLights(){
  for(const p of s.props){
   const {x,y,w,h,style}=p;
   if(style!=='midway'&&style!=='arcade')continue;
   if(!visible(x+w/2,y+h/2,Math.hypot(w,h)/2+40)||obstructs(p))continue;
   for(const d of [-1,1]){
    const at=facade(x+w*.5,y+(d+1)*h/2,0,d);
    const n=Math.max(3,Math.floor(w/24));
    const z=heights[style]+7;
    for(let j=0;j<n;j++){
     const u=(j+.5)*w/n-w/2,col=['#ffdb72','#fa6489','#55eaf3'][(j+Math.floor(time*2))%3];
     rect(at,u-4,z,8,7,col,2,true);
     if(j%3===0)halo(at(u,z+4,3),17,col,.45);
    }
   }
  }
 }
 // Brass rails follow the edges of the playable piers at deck height. Each
 // run ends where the deck starts or stops climbing.
 function pierDeck(){
  const edges=[],crest=[-1090,-850,1250,1490];
  for(const [a,b] of [[-3000,-1510],[-1090,1490],[1910,3240],[3660,4600]]){
   edges.push([a,1460,b,1460,0,-3]);
   if(a===-1090)for(let i=0;i<3;i++)edges.push([crest[i],2450,crest[i+1],2450,0,3]);
   else edges.push([a,2450,b,2450,0,3]);
  }
  [-3000,...crest].forEach((a,i)=>edges.push([a,2830,crest[i]??4600,2830,0,-3]));
  for(const x of [-1510,-1090,1490,1910,3240,3660]){
   const d=[-1510,1490,3240].includes(x)?3:-3;
   edges.push([x,1460,x,1800,d,0],[x,1800,x,2450,d,0]);
  }
  for(const [x,y,X,Y,dx,dy] of edges){
   const len=Math.hypot(X-x,Y-y),n=Math.ceil(len/450),u=(X-x)/len,v=(Y-y)/len;
   for(let j=0;j<n;j++){
    const a=j*len/n,b=(j+1)*len/n,m=(a+b)/2,cx=x+u*m,cy=y+v*m;
    const draw=()=>{
     const deck=d=>root.LCRArenas.terrainAt(s,x+u*clamp(d,1,len-1)+dx,y+v*clamp(d,1,len-1)+dy).z;
     const P=(d,z)=>[x+u*d,y+v*d,z+deck(d)],count=Math.ceil((b-a)/62);
     stroke(P(a,34),P(b,34),2.2,'#a88067');
     stroke(P(a,15),P(b,15),1.2,'#644650');
     stroke(P(a,37),P(b,37),.8,'#70ddd2',true);
     for(let k=0;k<=count;k++){
      const d=a+(b-a)*k/count,q=P(d,0);
      box(q[0]-2,q[1]-2,4,4,q[2],37,'#79575c');
      if(k%2===0){box(q[0]-3,q[1]-3,6,6,q[2]+35,4,'#ffc87b');}
     }
    };
    if(fixed)group(cx,cy,(b-a)/2+50,draw);
    else if(visible(cx,cy,(b-a)/2+50))draw();
   }
  }
 }
 // A gateway names each pier, and bulbs hang between the promenade palms.
 function pierLights(){
  [[-1510,'WEST PIER','#59e6d4'],[1490,'WHEEL PIER','#ffb45e'],[3240,'EAST PIER','#ff6f91']].forEach(([x,name,color])=>{
   const draw=()=>{
    for(const u of [-9,421]){
     box(x+u,1452,8,8,0,158,'#7d6256');
     for(let z=20;z<150;z+=26)box(x+u-1.5,1450.5,11,11,z,4,color);
    }
    for(let i=0;i<14;i++){
     const at=k=>[x-5+430*k/14,1456,150+58*Math.sin(k*Math.PI/14)];
     stroke(at(i),at(i+1),3.4,'#7d6256');
     const p=at(i),q=at(i+1);stroke([p[0],p[1],p[2]+6],[q[0],q[1],q[2]+6],1.8,color,true);
    }
    box(x+90,1451,240,10,146,46,'#2b2b3b');
    for(const d of [-1,1])board(facade(x+210,1456,0,d),0,169,228,38,name,6.5);
   };
   if(fixed)group(x+210,1456,320,draw);else if(visible(x+210,1456,320))draw();
  });
  const palms=s.structures.filter(q=>q.mesh==='palm');
  for(let j=1;j<palms.length;j++){
   const a=palms[j-1],b=palms[j],len=b.x-a.x;
   if(len>480)continue;
   const at=k=>[a.x+len*k,a.y+4,a.z+138-34*Math.sin(k*Math.PI)],n=Math.round(len/38);
   const draw=()=>{
    for(let i=0;i<n;i++){
     stroke(at(i/n),at((i+1)/n),.7,'#2b2230');
     const q=at((i+.5)/n);box(q[0]-2.5,q[1]-2.5,5,5,q[2]-8,7,['#ffd98f','#ff8fa8','#8ff4e6'][i%3]);
     stroke([q[0],q[1],q[2]-8],[q[0],q[1],q[2]-1],2.8,['#ffd98f','#ff8fa8','#8ff4e6'][i%3],true);
    }
   };
   if(fixed)group((a.x+b.x)/2,a.y,len/2+30,draw);else if(visible((a.x+b.x)/2,a.y,len/2+30))draw();
  }
 }
 // Nine lamps to a group, so whole stretches can be skipped at once.
 function airLights(){
  const lamp=q=>{
   face([[q.x-3,q.y-3,.9],[q.x+3,q.y-3,.9],[q.x+3,q.y+3,.9],[q.x-3,q.y+3,.9]],q.color,1,false,1,-1,true);
   halo([q.x,q.y,3.5],q.r,q.color,.62);
  };
  const cells=new Map();
  for(const q of beads(s)){const k=Math.floor(q.x/900)+':'+Math.floor(q.y/900);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(q);}
  for(const list of cells.values()){
   if(!fixed){for(const q of list)if(visible(q.x,q.y,30))lamp(q);continue;}
   const x=list.reduce((a,q)=>a+q.x,0)/list.length,y=list.reduce((a,q)=>a+q.y,0)/list.length;
   group(x,y,Math.max(...list.map(q=>Math.hypot(q.x-x,q.y-y)))+40,()=>list.forEach(lamp));
  }
 }
 function perimeter(){
  const {left,top,right,bottom}=s.bounds;
  for(const [a,l,h,swap] of [[left+2,top,bottom,1],[right-2,top,bottom,1],[top+2,left,right,0],[bottom-2,left,right,0]]){
   const outward=a<0?-1:1;
   const segment=i=>{
    const start=l+172*i,end=Math.min(h,start+172),mid=(start+end)/2;
    const pt=(u,z,d=0)=>swap?[a+outward*d,u,z]:[u,a+outward*d,z];
    if(!visible(...pt(mid,0).slice(0,2),260))return;
    const high=mall?114:iron?64:air?46:39;
    skin(mall?CONCRETE:iron?BRICK:park?BOARDS:CONCRETE);
    face([pt(start,0),pt(end,0),pt(end,high),pt(start,high)],mall?'#5a4a6c':iron?'#5e4238':'#605457');
    skin(0);
    stroke(pt(start,high),pt(end,high),4,mall?'#69d5dd':iron?'#ff8636':air?'#7fb4ff':'#fa9a5d',true);
    stroke(pt(start,0),pt(start,high),5,'#342e40');
    for(let j=0;j<5;j++){
     const t=start+j*33;
     if(t+29>end)break;
     face([pt(t,6,-1),pt(t+12,6,-1),pt(t+26,25,-1),pt(t+14,25,-1)],'#c48352');
    }
    if(park){
     for(let m=0;m<3;m++)tree(...pt(start+m*55,0,72+m*23),136+rand(718*i+2221*m)*175,i+3*m,false);
    }else if(lot){
     stroke(pt(mid,30),pt(mid,84),2.4,'#6f4f56');
     for(const z of [53,69,78])stroke(pt(start,z),pt(end,z),1,'#ac6d66');
     if(i%3===0)light(...pt(mid,82),'#ffa041',21);
    }else if(air){
     // A wire fence leaning out over the wall, with a red lamp now and then.
     const lean=z=>-1+(z>88?(z-88)*.8:0);
     for(const t of [0,57,114])if(start+t<end){stroke(pt(start+t,high,-1),pt(start+t,88,-1),1.6,'#7a8296');stroke(pt(start+t,88,-1),pt(start+t,104,lean(104)),1.4,'#7a8296');}
     for(const z of [58,70,82,92,98,104])stroke(pt(start,z,lean(z)),pt(end,z,lean(z)),.55,'#8b93a8');
     if(i%4===1)light(...pt(start,92,2),'#ff4a35',24);
    }else{
     for(let j=0;j<5;j++){
      const t=start+j*34;if(t+30>end)break;
      face([pt(t,49,-1),pt(t+30,49,-1),pt(t+30,101,-1),pt(t,101,-1)],j%2?'#2d334a':'#263144');
     }
    }
   };
   for(let i=0;l+172*i<h;i+=6){
    const emit=()=>{for(let j=i;j<i+6&&l+172*j<h;j++)segment(j);};
    // Only the fence section crossing the chase line should fade.
    const start=l+172*i,length=Math.min(h-start,172*6),m=start+length/2;
    const edge=swap?{x:a,y:start,w:0,h:length}:{x:start,y:a,w:length,h:0};
    if(fixed)group(swap?a:m,swap?m:a,780,emit,edge);else if(!obstructs(edge))emit();
   }
  }
 }
 // Timber decks on open pilings, with the water showing underneath.
 function pierHill(h){
  const long=h.kind==='slope'?h.axis==='y':h.h>h.w,L=long?h.h:h.w,W=long?h.w:h.h;
  const z0=h.z0??h.z,z1=h.z1??h.z,rise=t=>z0+(z1-z0)*t/L;
  const at=(t,v,z)=>long?[h.x+v,h.y+t,z]:[h.x+t,h.y+v,z],post=(t,v,r,z)=>{const q=at(t,v,0);box(q[0]-r,q[1]-r,2*r,2*r,0,z,'#54443f');};
  const n=Math.ceil(L/42),step=L/n,wood=['#7b6455','#705a4e','#836b5a','#75604f'];
  for(let i=0;i<n;i++){
   const a=i*step,b=a+step,p=rise(a),q=rise(b);
   skin(long?DECK:DECK+1);face([at(a,0,p),at(a,W,p),at(b,W,q),at(b,0,q)],wood[(i*7+(i>>2))%4],.92+.12*rand(i+L));skin(0);
   for(const v of [-1,W+1]){
    face([at(a,v,Math.max(0,p-13)),at(b,v,Math.max(0,q-13)),at(b,v,q+2),at(a,v,p+2)],'#93765f',v<0?.8:.92);
    if(p>20)face([at(a,v,p-17),at(b,v,q-17),at(b,v,q-13),at(a,v,p-13)],'#ffb45e',.8,false,1,-1,true);
   }
   if(fixed&&p>8)face([at(a,0,2),at(b,0,2),at(b,W,2),at(a,W,2)],'#0c2430',.8);
  }
  // Canvas paints back to front, so there the pilings would show through.
  if(!fixed)return;
  const m=Math.max(1,Math.round(L/118));
  for(let i=0;i<=m;i++){
   const t=clamp(i*L/m,8,L-8),z=rise(t)-9;
   if(z<8)continue;
   for(const v of [7,W/3,W*2/3,W-7])post(t,v,v<8||v>W-8?7:5.5,z);
   if(i===m||z<30)continue;
   const u=clamp((i+1)*L/m,8,L-8);
   for(const v of [5,W-5]){stroke(at(t,v,8),at(u,v,rise(u)-16),2.2,'#6b564c');stroke(at(t,v,z-7),at(u,v,8),2.2,'#6b564c');}
  }
 }
 // Piers, coping, lamps and creepers for a long retaining wall.
 function retain(a,b,z,sh,glow){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[0]-a[0])/len,v=(b[1]-a[1])/len;
  // The corners run so that the outside is on the left.
  const at=(t,e,d)=>[a[0]+u*t+v*d,a[1]+v*t-u*d,e],n=Math.max(1,Math.round(len/150)),gap=len/n;
  const slab=(t0,t1,e0,e1,d,c,m=0,k=sh)=>{
   skin(m);face([at(t0,e0,d),at(t1,e0,d),at(t1,e1,d),at(t0,e1,d)],c,k*1.12);
   for(const t of [t0,t1])face([at(t,e0,0),at(t,e0,d),at(t,e1,d),at(t,e1,0)],c,k*.8);
   face([at(t0,e1,0),at(t1,e1,0),at(t1,e1,d),at(t0,e1,d)],c,1.2);skin(0);
  };
  // Other hills may stand against this wall; leave their stretch plain.
  const open=t=>!s.hills.some(q=>{const [X,Y]=at(t,0,14);return X>q.x-2&&X<q.x+q.w+2&&Y>q.y-2&&Y<q.y+q.h+2;})&&X0(at(t,0,14));
  const X0=([X,Y])=>X>s.bounds.left+16&&X<s.bounds.right-16&&Y>s.bounds.top+16&&Y<s.bounds.bottom-16;
  for(let i=0;i<n;i++){
   const t=i*gap,mid=t+gap/2,q=hash(a[0],a[1],i),r=hash(i,b[0],b[1]);
   if(!open(mid)||!open(t+12)||!open(t+gap-12))continue;
   slab(t+9,t+gap-9,0,16,3,'#6d7180',CONCRETE);
   slab(t-8,t+8,0,z-7,6,'#7d8090',CONCRETE);slab(t-11,t+11,z-19,z-6,8,'#8f92a0',CONCRETE);
   slab(t+9,t+gap-9,z-13,z-6,4,'#80838f',CONCRETE);
   if(i%2===0){
    const g=at(t,z*.62,10);
    box(g[0]-3.5,g[1]-3.5,7,7,z*.62-6,12,sub?'#ffd9a0':glow);halo(g,34,sub?'#ffc47a':glow,.34);
   }
   // Creepers spill over the top or climb from the foot.
   if(sub&&q>.34||pier&&q>.86){
    skin(EARTH);
    const down=r>.3;
    for(let j=0;j<2;j++){
     const mid=t+20+(gap-40)*(.12+.38*hash(i,j,a[0])+.42*j),reach=(z-30)*(.35+.5*hash(j,i,b[1]));
     for(let k=0;k<11;k++){
      // Clumps of leaves, thinning out towards the tip.
      const f=k/11,R=(12-6*f)*(.8+.5*hash(k,i,j)),c=clamp(mid+(hash(i,k,j,3)-.5)*62*(1-f*.75),t+10+R,t+gap-10-R),e=clamp(down?z-13-R*.6-reach*f:18+R*.6+reach*f,17,z-13),d=1+k*.16+j*.08;
      face(Array.from({length:6},(_,m)=>{const g=m*TAU/6+k,l=R*(.72+.5*hash(m,k,i));return at(clamp(c+l*Math.cos(g),t+9.5,t+gap-9.5),clamp(e+l*Math.sin(g),16.5,z-13.2),d);}),['#35593a','#416b41','#2c4d35'][(j+k)%3],sh*(.86+.4*hash(k,j,i)));
     }
    }
    skin(0);
   }
  }
 }
 function drawHill(h){
  if(!visible(h.x+h.w/2,h.y+h.h/2,Math.hypot(h.w,h.h)/2+120))return;
  if(h.style==='pier'){pierHill(h);return;}
  const {x,y,w,h:dh}=h;
  if(h.kind==='plateau'){
   const z=h.z,topCol=z>=150?'#3b4254':z>=105?'#343d4d':'#2f3948';
   const wallCol='#282e3d',bandCol='#3d4559',trimCol=z>=150?'#ffbe58':'#79d4e8';
   // Top terrace deck
   skin(TERRACE);face([[x,y,z],[x+w,y,z],[x+w,y+dh,z],[x,y+dh,z]],topCol,.98,false,1,0);skin(0);
   // Four retaining walls with concrete banding down to z=0
   const sides=[
    [[x,y],[x+w,y],.84],[[x+w,y],[x+w,y+dh],.74],
    [[x+w,y+dh],[x,y+dh],.92],[[x,y+dh],[x,y],.78]
   ];
   for(const [a,b,sh] of sides){
    skin(sub?BRICK:CONCRETE);face([[a[0],a[1],0],[b[0],b[1],0],[b[0],b[1],z-6],[a[0],a[1],z-6]],fixed?sub?'#6e5a58':'#4c5262':wallCol,sh);skin(0);
    if(fixed)retain(a,b,z,sh,trimCol);
    face([[a[0],a[1],z-6],[b[0],b[1],z-6],[b[0],b[1],z],[a[0],a[1],z]],bandCol,sh);
    stroke([a[0],a[1],z+1],[b[0],b[1],z+1],2.4,trimCol,true);
   }
  }else if(h.kind==='slope'){
   const segs=8,bank=fixed?sub?'#6e5a58':'#4c5262':'#2c3342';
   for(let i=0;i<segs;i++){
    const t0=i/segs,t1=(i+1)/segs,za=h.z0+(h.z1-h.z0)*t0,zb=h.z0+(h.z1-h.z0)*t1;
    let p0,p1,p2,p3;
    if(h.axis==='x'){
     const x0=x+w*t0,x1=x+w*t1;
     p0=[x0,y,za];p1=[x1,y,zb];p2=[x1,y+dh,zb];p3=[x0,y+dh,za];
     skin(sub?BRICK:CONCRETE);face([p0,p1,[x1,y,0],[x0,y,0]],bank,.8);
     face([p3,p2,[x1,y+dh,0],[x0,y+dh,0]],bank,.9);skin(0);
     stroke([x0,y,za+1.5],[x1,y,zb+1.5],2.2,'#ffcf70',true);
     stroke([x0,y+dh,za+1.5],[x1,y+dh,zb+1.5],2.2,'#ffcf70',true);
     if(i%2===0)face([[x0+w*.02,y+dh*.5-3,za+(zb-za)*.16+.4],[x1-w*.02,y+dh*.5-3,zb-(zb-za)*.16+.4],[x1-w*.02,y+dh*.5+3,zb-(zb-za)*.16+.4],[x0+w*.02,y+dh*.5+3,za+(zb-za)*.16+.4]],'#ffe29a',1,false,1,0,true);
    }else{
     const y0=y+dh*t0,y1=y+dh*t1;
     p0=[x,y0,za];p1=[x+w,y0,za];p2=[x+w,y1,zb];p3=[x,y1,zb];
     skin(sub?BRICK:CONCRETE);face([p0,p3,[x,y1,0],[x,y0,0]],bank,.78);
     face([p1,p2,[x+w,y1,0],[x+w,y0,0]],bank,.88);skin(0);
     stroke([x,y0,za+1.5],[x,y1,zb+1.5],2.2,'#ffcf70',true);
     stroke([x+w,y0,za+1.5],[x+w,y1,zb+1.5],2.2,'#ffcf70',true);
     if(i%2===0)face([[x+w*.5-3,y0+dh*.02,za+(zb-za)*.16+.4],[x+w*.5+3,y0+dh*.02,za+(zb-za)*.16+.4],[x+w*.5+3,y1-dh*.02,zb-(zb-za)*.16+.4],[x+w*.5-3,y1-dh*.02,zb-(zb-za)*.16+.4]],'#ffe29a',1,false,1,0,true);
    }
    skin(10);face([p0,p1,p2,p3],'#434a5c',.95);skin(0);
   }
  }
 }
 // One breakable piece on its own, for the shadow it throws.
 if(only){if(only.feature==='shutter')raised(only.baseZ,()=>shutter(only));else breakable(only);return;}
 // Compile immutable blocks once. Canvas draws those same silhouettes in
 // view. Water, animated lights and destructible shutters stay live.
 if(fixed){
  for(const h of s.hills||[])group(h.x+h.w/2,h.y+h.h/2,Math.hypot(h.w,h.h)/2+160,()=>drawHill(h));
  pavement({s,terrain,face,visible,group});
  for(const p of s.props){
   if(!p.style||p.style==='lake'||p.style==='pool'||p.style==='slag'||p.style==='water'||p.feature==='shutter')continue;
   const model=root.LCRProps?.standin(s,p);
   group(p.x+p.w/2,p.y+p.h/2,Math.hypot(p.w,p.h)/2+145,()=>{building(p);frontage(p);},p,model);
   if(model)group(p.x+p.w/2,p.y+p.h/2,Math.hypot(p.w,p.h)/2+145,()=>grounds(p,root.LCRProps.kindOf(s,p)),null,model,true);
  }
  for(const b of s.bridges)bridge(b);
  for(const item of s.structures)group(item.x,item.y,item.size+20,()=>statue(item),null,root.LCRProps?.fine?.(item.mesh)||null,false,item.mesh);
  for(const item of s.structures)if(item.mesh==='ribcage')group(item.x,item.y,item.size+20,()=>boneSigns(item),null,null,false,item.mesh);
  for(const t of lamps(s))group(t.x,t.y,125,()=>fixture(t),t.owner);
  if(mall)for(const h of s.hazards)if(h.kind==='tram')tramRails(h);
  if(iron)group(-1180,460,330,trestle);
  if(lot){group(670,860,4380,powerLines);group(2235,160,214,marquee);}
  if(mall)group(635,-350,1220,trackSigns);
  if(park)group(-1190,305,457,trackPrints);
  if(pier){pierDeck();pierLights();}
  if(air)airLights();
  root.LCRDressing?.draw({s,face,box,stroke,group,halo});
  perimeter();
  return;
 }
 if(!hardware){
  for(const h of s.hills||[])drawHill(h);
  if(mall)for(const h of s.hazards)if(h.kind==='tram')tramRails(h);
  if(iron&&visible(-1180,460,330))leaning(0,trestle);
  if(lot&&visible(2235,160,214))leaning(0,marquee);
  if(mall&&visible(635,-350,1220))trackSigns();
  if(park&&visible(-1190,305,457))leaning(0,trackPrints);
  if(pier){pierDeck();pierLights();}
  if(air)airLights();
  leaning(0,powerLines);leaning(0,perimeter);
  for(const b of s.bridges)bridge(b);
  for(const t of lamps(s))if(visible(t.x,t.y,125)&&!(t.owner&&obstructs(t.owner))){
   if(t.owner&&leans.has(t.owner.style))leaning(t.owner.baseZ||0,()=>fixture(t));else fixture(t);
  }
 }
 for(const p of s.props){
  if(p.feature!=='shutter'&&(!p.style||hardware&&p.style!=='lake'&&p.style!=='pool'&&p.style!=='slag'))continue;
  if(!visible(p.x+p.w/2,p.y+p.h/2,Math.hypot(p.w,p.h)/2+65)||obstructs(p))continue;
  if(p.feature==='shutter')raised(p.baseZ,()=>shutter(p));
  else if(p.style==='lake'||p.style==='pool'||p.style==='slag')raised(p.baseZ,()=>{bluffs(p);frontage(p);});
  else if(leans.has(p.style))leaning(p.baseZ||0,()=>{building(p);frontage(p);});
  else{building(p);frontage(p);}
 }
 if(iron&&steam&&!quiet)for(const p of s.props){
  if(p.style!=='foundry'&&p.style!=='smelter'||obstructs(p))continue;
  chimneys(p,(x,y,roof,top,i)=>{if(i!==1&&visible(x,y,120))steam(x,y,top);});
 }
 for(const p of s.props)if(p.feature==='breakable'||p.feature==='pump'){
  if(p.broken&&rolling)strewn(p.baseZ||0,()=>breakable(p));else breakable(p);
 }
 // Emergency lanterns are restricted to nearby poles. Their low, slow
 // pulse leaves the horizon and road markings legible during an outage.
 const outage=s.air?.dim||0;
 if(outage>0){
  for(const l of lamps(s)){
   const {x,y,base}=l;
   if(Math.abs(x-cam.x)>760||Math.abs(y-cam.y)>760||!visible(x,y,40))continue;
   const k=calm?1:.86+.14*Math.cos(time*3+x);
   if(!item?.('signal-beacon',x,y,base+25,0,.94))box(x-3,y-3,6,6,base+25,8,'#ff5430');
   halo([x,y,base+33],39,'#ff4221',outage*k*.89);
   shade?.(x,y,base,0,25,25,.25);
  }
 }
 chaseLights();
 // On real hills a landmark's own height is measured from the ground under it.
 for(const q of s.structures)if(q.mesh!==fallenMesh)raised(rolling?root.LCRArenas.terrainAt(s,q.x,q.y).z:0,()=>tower(q));
 for(const p of s.portals)shortcut(p);
}
// How far a front stands out from its wall, and the height where that trim
// starts. See entrance(). The mill galleries hang low enough to fill the lens.
function overhang(arena,p){
 if(!p.name||p.feature||Math.max(p.w,p.h)<165)return null;
 const z=(p.baseZ||0)+(p.height||heights[p.style]||108);
 if(arena==='ironworks')return p.style==='foundry'||p.style==='smelter'?[22.5,z-104]:null;
 if(arena==='airport')return ['ferry','shop','record','bowling','station','diner','cinema','arcade','rink','food'].includes(p.style)?[28,z-6]:['garage','depot','service','radio','motel','gas'].includes(p.style)?[28,z-3]:null;
 if(arena==='drivein')return ['motel','diner','service','radio','gas','camp'].includes(p.style)?[30,z-5]:null;
 if(arena==='fossil'||arena==='suburbs')return ['lodge','camp','midway','suburb','porch'].includes(p.style)?[23,z-3]:null;
 return ['ferry','shop','record','bowling','station','diner','cinema','arcade','rink','food'].includes(p.style)?[19,z-10]:null;
}
root.LCRStreets={prepare,pavement,placed,draw,signs,surface,across,spill,plan,bays,markings,storeys,overhang};
})(globalThis);
