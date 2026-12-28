(function(root,factory){
 const api=factory();
 if(typeof module==='object')module.exports=api;else root.LCRDynamics=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';

 // Approximate half-length and half-width in the same units as the packed car
 // models. Long vehicles gain real room while the arcade wedge stays nimble.
 const sizes=[[29,15],[37,18],[33,17],[25,15.8],[35,16.5],[38,19.5],[37.7,18.1],[37.6,18],[34,19],[36,18.5],[39,21]];
 const dimensions=type=>sizes[type]||sizes[0];
 const radii=sizes.map(([l,w])=>Math.hypot(l,w));
 const axes=c=>{const co=Math.cos(c.a||0),si=Math.sin(c.a||0);return [[co,si],[-si,co]];};
 const dot=(x,y,a)=>x*a[0]+y*a[1];
 function support(c,axis,sign){
  const [l,w]=dimensions(c.type),[f,side]=axes(c),pf=dot(...f,axis),ps=dot(...side,axis),sf=(Math.abs(pf)<1e-7?0:Math.sign(pf))*sign,ss=(Math.abs(ps)<1e-7?0:Math.sign(ps))*sign;
  return [c.x+sf*l*f[0]+ss*w*side[0],c.y+sf*l*f[1]+ss*w*side[1]];
 }
 function contact(a,b){
  if(!a||!b)return null;
  const dx=b.x-a.x,dy=b.y-a.y;
  if(dx*dx+dy*dy>((radii[a.type]||radii[0])+(radii[b.type]||radii[0]))**2)return null;
  const axesA=axes(a),axesB=axes(b),[la,wa]=dimensions(a.type),[lb,wb]=dimensions(b.type),distance=Math.hypot(dx,dy)||1;
  let best=Infinity,nx=0,ny=0,source=0,aligned=-1,alignX=0,alignY=0,alignDepth=Infinity,alignSource=0;
  for(let sourceIndex=0;sourceIndex<4;sourceIndex++){
   const axis=sourceIndex<2?axesA[sourceIndex]:axesB[sourceIndex-2];
   const ra=Math.abs(dot(...axis,axesA[0]))*la+Math.abs(dot(...axis,axesA[1]))*wa;
   const rb=Math.abs(dot(...axis,axesB[0]))*lb+Math.abs(dot(...axis,axesB[1]))*wb;
   const dist=dot(dx,dy,axis),overlap=ra+rb-Math.abs(dist);
   if(overlap<=0)return null;
   if(overlap<best){best=overlap;const s=dist<0?-1:1;nx=axis[0]*s;ny=axis[1]*s;source=sourceIndex;}
   const alignment=Math.abs(dist)/distance;
   if(alignment>aligned){aligned=alignment;alignX=axis[0]*(dist<0?-1:1);alignY=axis[1]*(dist<0?-1:1);alignDepth=overlap;alignSource=sourceIndex;}
  }
  // A few units of overlap difference can choose the wrong face at a square
  // head-on start. Prefer the axis facing the other car when the overlap is
  // close, while keeping SAT's separation guarantee for genuine corner hits.
  if(aligned>.88&&alignDepth<=best+7){best=alignDepth;nx=alignX;ny=alignY;source=alignSource;}
  const ca=[Math.cos(a.a||0),Math.sin(a.a||0)],sa=[-ca[1],ca[0]];
  const cb=[Math.cos(b.a||0),Math.sin(b.a||0)],sb=[-cb[1],cb[0]];
  const sideA=Math.abs(dot(nx,ny,sa)),sideB=Math.abs(dot(nx,ny,sb));
  const pa=support(a,[nx,ny],1),pb=support(b,[nx,ny],-1);
  const pointX=(pa[0]+pb[0]+a.x+b.x)*.25,pointY=(pa[1]+pb[1]+a.y+b.y)*.25;
  const impact=Math.max(0,(a.vx-b.vx)*nx+(a.vy-b.vy)*ny);
  return {nx,ny,depth:best,pointX,pointY,impact,sideA,sideB,angleA:Math.atan2(ny,nx)-(a.a||0),angleB:Math.atan2(-ny,-nx)-(b.a||0),source};
 }
 // Oriented vehicle against an axis-aligned piece of scenery. Test the
 // wall's two axes first so distant buildings cost only a bounds check.
 function wall(c,p,x=c.x,y=c.y){
  // The soft bumper can fold against a wall before the rigid chassis
  // stops. Vehicle contacts and weapons still meet the outer panels.
  const [body,w]=dimensions(c.type),l=body*.75,u=p.w*.5,v=p.h*.5,dx=x-p.x-u,dy=y-p.y-v;
  if(Math.abs(dx)>u+l+w||Math.abs(dy)>v+l+w)return null;
  const a=Math.cos(c.a),b=Math.sin(c.a),co=Math.abs(a),si=Math.abs(b);
  const X=u+l*co+w*si-Math.abs(dx),Y=v+l*si+w*co-Math.abs(dy);
  if(X<=0||Y<=0)return null;
  const f=a*dx+b*dy,t=-b*dx+a*dy;
  const F=l+u*co+v*si-Math.abs(f),T=w+u*si+v*co-Math.abs(t);
  if(F<=0||T<=0)return null;
  const depth=Math.min(X,Y,F,T);
  if(depth===X)return {nx:Math.sign(dx)||1,ny:0,depth};
  if(depth===Y)return {nx:0,ny:Math.sign(dy)||1,depth};
  if(depth===F)return {nx:a*Math.sign(f),ny:b*Math.sign(f),depth};
  return {nx:-b*Math.sign(t),ny:a*Math.sign(t),depth};
 }
 const segmentDistance=(x,y,x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-(x1+t*dx),y-(y1+t*dy));};
 function surface(s,x,y,weather={}){
  const wet=Math.max(weather.wet||0,(weather.rain||0)*.8,s?.weather?.wet||0,(s?.weather?.rain||0)*.8);
  if(s?.arena==='pier'&&s.hills?.some(h=>h.style==='pier'&&x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h))return 'wood';
  if((s?.bridges||[]).some(b=>{const u=b.vertical?x-b.x:y-b.y,v=b.vertical?y-b.y:x-b.x;return Math.abs(u)<b.reach&&Math.abs(v)<b.r;}))return 'wood';
  let road=false;
  for(const r of s?.roads||[]){
   // Four tire probes per car use the same test. Skip the projection
   // only when the entire widened segment is clear of this sample.
   const p=r.pts,pad=r.width*.56;
   for(let i=2;i<p.length;i+=2){
    if(x<Math.min(p[i-2],p[i])-pad||x>Math.max(p[i-2],p[i])+pad||
       y<Math.min(p[i-1],p[i+1])-pad||y>Math.max(p[i-1],p[i+1])+pad)continue;
    if(segmentDistance(x,y,p[i-2],p[i-1],p[i],p[i+1])<pad){road=true;break;}
   }
   if(road)break;
  }
  if(road||!s?.roads?.length)return wet>.06?'wet':'asphalt';
  if(s?.arena==='pier')return 'sand';
  if(s?.aprons)return s.aprons.some(q=>x>q.x&&x<q.x+q.w&&y>q.y&&y<q.y+q.h)?wet>.06?'wet':'asphalt':'grass';
  if(s?.arena==='ironworks'||s?.arena==='fossil')return 'gravel';
  if(s?.arena==='drivein')return 'gravel';
  return 'grass';
 }
 const traction={asphalt:1,wet:.78,grass:.66,gravel:.72,sand:.58,wood:.83};
 function grip(kind,weather={}){
  const wet=Math.max(0,Math.min(1,weather.wet??weather.rain??0));
  if(kind==='wood')return traction.wood-.19*wet;
  if(kind==='wet')return 1-.32*(wet*wet*(3-2*wet));
  return traction[kind]??1;
 }
 // Panel hits and crumpled bodywork can independently break a headlamp.
 function brokenLamps(c){
  const lamps=c?.panels?.lamps;
  return (c?.metal?.lamps||0)|(lamps?.[0]>.58?1:0)|(lamps?.[1]>.58?2:0);
 }
 return {dimensions,contact,wall,surface,traction,grip,brokenLamps};
});
