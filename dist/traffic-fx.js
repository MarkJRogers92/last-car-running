// Original service vehicles and the moving capture ring. All poses come
// from simulation time so a saved highlight keeps the same beacon and cargo.
(function(root){
'use strict';
const ink='#211e29',rubber='#161722',cream='#f8e3ae',gold='#ffb422',steel='#53505b',glass='#224454',sky='#73e5ee',tau=Math.PI*2;
const paints={streetTram:'#cb3738',quarryHauler:'#d98020',projectionTruck:'#963962',armoredFreight:'#6a837e',runawayBus:'#f1a321',harborLaunch:'#317e97',fuelBowser:'#d8a01e',convoy:'#bc4825'};
function draw(s,{face,halo,sign,visible,additiveFace,quiet,item,veil}){
 const c=s.convoy,b=s.broadcast,q=c||b;
 if(!q||q.done||!c&&!b.warned)return;
 const p=s.cars[0],t=q.target,{x,y,a,kind}=t,z=t.z||0,r=q.zone.r;
 if(!visible(x,y,r+90))return;
 const announced=!c&&s.time<b.starts,contested=!c&&b.owner===-2;
 const color=announced?cream:contested?'#ff7b56':!c&&b.owner===0?'#6effd5':gold;
 const pulse=quiet?1:.78+.18*Math.cos(s.time*5);
 const u=Math.cos(a),v=Math.sin(a),A=root.LCRArenas,lie=A?.rolling?.(s)?A.terrainAt(s,x,y):null;
 // On a hill the whole vehicle lies along the slope.
 const rise=lie?lie.gx*u+lie.gy*v:0,tilt=lie?lie.gy*u-lie.gx*v:0;
 const at=(i,j,k)=>[x+i*u-j*v,y+i*v+j*u,z+k+i*rise+j*tilt];
 const dist=Math.hypot(x-p.x,y-p.y),near=dist<610;
 const ground=(angle,d)=>{
  const X=x+d*Math.cos(angle),Y=y+d*Math.sin(angle);
  return [X,Y,(s.hills?.length?root.LCRArenas.terrainAt(s,X,Y).z:z)+1.22];
 };
 const steps=near?48:24;
 for(let i=0;i<steps;i++){
  if(i%4===3)continue;
  const a=tau*i/steps,h=tau*(i+.94)/steps;
  face([ground(a,r),ground(h,r),ground(h,r-7),ground(a,r-7)],color,1,false,pulse*.9,-1,true);
 }
 if(announced){
  sign('87.3 FM  •  '+Math.ceil(b.starts-s.time)+'s',x,y,z+98,cream,.76,s.props,1000);
  return;
 }
 const bus=kind==='runawayBus',tram=kind==='streetTram',boat=kind==='harborLaunch';
 const dump=kind==='quarryHauler',cinema=kind==='projectionTruck';
 const paint=paints[kind]||paints.convoy,trim=c&&c.defenders?'#6effd5':color;
 const lit=c&&!quiet&&s.time-c.lastDamage<.14?'#ff592f':trim;
 const tank=kind==='fuelBowser',cab=bus||tram?38:tank?39:32,half=bus||tram||tank?56:46;
 // When the player crosses the center of the ring, dissolve the body
 // instead of letting the camera see an opaque cargo wall.
 const alpha=Math.min(1,Math.max(.24,(dist-32)/60));
 const quad=(vs,col,l=1,shine=false)=>face(vs,col,l,false,alpha,0,shine);
 // The tanker has a model of its own. Everything it wears stays the same.
 let whole=false;
 if(tank){veil?.(alpha);whole=!!root.LCRAirfieldFX?.bowser({item},t);veil?.(1);}
 function block(i,j,k,length,width,height,col,light=false){
  const back=i-length/2,nose=i+length/2,left=j-width/2,right=j+width/2;
  const a=at(back,left,k),b=at(nose,left,k),c=at(nose,right,k),d=at(back,right,k);
  const e=at(back,left,k+height),f=at(nose,left,k+height),g=at(nose,right,k+height),h=at(back,right,k+height);
  quad([a,b,f,e],col,.76,light);quad([b,c,g,f],col,.94,light);
  quad([c,d,h,g],col,.81,light);quad([d,a,e,h],col,.65,light);
  quad([e,f,g,h],col,1.06,light);
 }
 function wheel(i,j,side){
  const radius=dump?12.8:9.6;
  if(!near){block(i,j,1,18,6,18,rubber);return;}
  const roll=c&&!quiet?q.d/radius:0;
  const ring=(n,y,r)=>at(i+Math.cos(tau*n/10-roll)*r,y,radius+Math.sin(tau*n/10-roll)*r);
  for(let n=0;n<10;n++){
   const outer=(d,r)=>ring(n+d,j+side*3.5,r);
   quad([outer(0,radius),outer(1,radius),ring(n+1,j-side*3.5,radius),ring(n,j-side*3.5,radius)],rubber,.65+n*.048);
   quad([outer(0,radius),outer(1,radius),outer(1,radius*.56),outer(0,radius*.56)],'#302c34',.86);
   quad([outer(0,radius*.56),outer(1,radius*.56),ring(0,j+side*4,0)],n%2?steel:cream,.82);
  }
 }
 const shadow=[at(-half,-22,.8),at(half,-22,.8),at(half,22,.8),at(-half,22,.8)];
 face(shadow,'#181522',.7,false,.62,-.02);
 if(!whole){
 block(0,0,8,half*2,38,8,ink);
 block(0,0,14,half*2-2,39,12,paint);
 const boxLength=bus||tram?half*2-5:26;
 const cabX=bus||tram?0:half-15;
 block(cabX,0,24,boxLength,37,16,glass);
 block(cabX,0,40,boxLength+2,40,3,cream);
 block(cabX,0,22,boxLength+3,40,3,cream);
 block(cabX+boxLength/2+.45,0,24,1.2,1.4,16,paint);
 block(half-2,0,10,7,41,4,steel);
 block(-half+1,0,9,6,42,4,steel);
 for(const side of [-1,1]){
  wheel(half-15,19*side,side);wheel(-half+15,19*side,side);
  if(!bus&&!tram&&!boat)wheel(-half+35,19*side,side);
  block(half,side*13,17,1.4,7,4,'#ffe4a5',true);
  block(-half,side*15,17,1.6,5,4,c&&!c.braking?'#9f241c':'#ff3a31',true);
  if(near){
   for(let k=0;k<4;k++)block(half-.5,0,15+k*2,2,13,1,ink);
   for(let i=-boxLength/2;i<=boxLength/2;i+=bus||tram?13:24)block(cabX+i,side*18.7,24,2,2,16,paint);
   block(cabX+boxLength/2-5,side*22,28,4,3,6,ink);
   block(cabX,side*19.8,18,boxLength,1.2,2,cream);
   const brake=c?.braking;
   halo(at(-half-1,side*15,19),brake?22:13,'#ff3423',(brake ? .85 : c ? .18 : .44)*alpha);
  }
 }
 }else for(const side of [-1,1])halo(at(-half-1,side*13,19),c?.braking?22:14,'#ff3423',(c?.braking?.85:.4)*alpha);
 if(whole);
 else if(tram||bus){
  block(0,0,43,51,23,5,tram?paint:steel);
  if(tram)for(const k of [-13,13]){
   block(k,0,48,3,3,8,ink);block(k,0,55,3,29,2,steel);
  }
  else for(const d of [-1,1])block(half-2,d*12,38,2,5,4,'#ff4420',true);
 }else if(dump){
  block(-12,0,25,60,42,12,steel);
  for(const d of [-1,1])block(-13,d*21,28,62,4,16,paint);
  for(let i=0;i<7;i++)block(-34+(i%4)*13,i%2?8:-7,37,14,14,5+((i*13)%9),i%2?'#925532':'#72503c');
  block(-43,0,27,4,44,17,paint);
 }else if(tank){
  // A long polished barrel on its cradle, ringed, with a catwalk along the top.
  const ring=(i,n,r)=>at(i,Math.cos(tau*n/10)*r,33+Math.sin(tau*n/10)*r*.86);
  for(let n=0;n<10;n++)quad([ring(-54,n,18),ring(-54,n+1,18),ring(17,n+1,18),ring(17,n,18)],n%5===1?cream:paint,.72+.4*Math.max(0,Math.sin(tau*(n+.5)/10)));
  for(const i of [-54,17])quad(Array.from({length:10},(_,n)=>ring(i,n,18)),cream,i<0?.8:1);
  for(const i of [-38,-18,2])for(let n=0;n<10;n++)quad([ring(i-1.4,n,18.7),ring(i-1.4,n+1,18.7),ring(i+1.4,n+1,18.7),ring(i+1.4,n,18.7)],steel,1);
  block(-18,0,48.5,58,8,1.6,steel);block(-18,0,50,9,9,4,ink);
  for(const d of [-1,1])block(-18,d*18.6,31,40,1,5,c?trim:gold,!!c);
 }else if(boat){
  // A rescue launch chained to a flatbed for the trip along the boardwalk.
  for(const d of [-1,1]){
   quad([at(-44,0,24),at(10,0,24),at(18,0,39),at(-1,d*20,39),at(-46,d*20,39)],'#22738a',.95);
   block(-22,d*19,39,46,2,3,cream);
  }
  block(-19,0,38,31,35,4,cream);block(-19,0,42,21,22,9,glass);block(-19,0,51,22,24,3,cream);
 }else{
  block(-13,0,24,58,38,24,cinema?'#69243e':steel);
  block(-13,0,48,60,40,3,cream);
  for(const d of [-1,1]){
   for(let k=0;k<4;k++)block(-38+k*16,d*19.4,24,3,2,24,paint);
   block(-13,d*20,30,58,1,3,c?trim:gold,!!c);
  }
  if(c){
   // Wrap the escort stripe around the doors. The high brake light
   // stays visible when another car hides the bumper.
   block(-42.7,0,30,1,38,3,trim,true);
   block(-43.4,0,24,1,1.6,24,ink);
   block(-43.4,0,45,1.2,18,2.5,c.braking?'#ff4730':'#63191c',true);
   if(c.braking&&near)halo(at(-44,0,46),20,'#ff3624',.66*alpha);
  }
  if(cinema){
   block(-16,0,51,33,16,12,ink);block(-35,0,53,9,11,8,cream,true);
   halo(at(-39,0,57),19,cream,.66);
  }else for(const dx of [-32,-15,2])block(dx,0,51,5,37,3,paint);
 }
 // Two physical whips, warning beacon and chevrons are visible from behind.
 for(const side of [-1,1]){
  block(-20,side*14,43,1.1,1.1,25,ink);
  block(-20,side*14,68,2.3,2.3,2.3,lit,true);
  if(near)for(let i=0;i<3;i++){
   const j=side*(2+i*5);
   quad([at(-half-1,j,15),at(-half-1,j+side*3,15),at(-half-1,j+side*6,23),at(-half-1,j+side*3,23)],gold,.98,true);
  }
 }
 block(cab,0,43,8,17,2,ink);block(cab,0,45,7,14,4,lit,true);
 halo(at(cab,0,48),31,lit,pulse*.77*alpha);
 if(!quiet)for(const side of [-1,1])halo(at(-20,side*14,69),12,lit,pulse*.73);
 const caption=c?(c.defenders?'SHIELDED':'EXPOSED'):contested?'CONTESTED':b.owner===0?'ON AIR':'87.3 FM';
 sign(caption,x,y,z+86,lit,.77,s.props,1040,c?Math.max(.001,c.carrierHP/100):undefined);
}
root.LCRTrafficFX={draw};
})(globalThis);
