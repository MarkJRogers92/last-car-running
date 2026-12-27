// Bolt-on car parts. Everything here is a picture: the simulation never reads
// it, so a car with every part fitted drives exactly like a bare one. The shapes
// are made in code from a few measured points on each car, which is why one
// ram bar can fit a coupe, a hearse and a school bus without eleven downloads.
(function(root){
'use strict';
const TAU=2*Math.PI;
// How a surface takes light: rubber and matte paint, bare metal, the car's own
// paint, and a lens that is lit from inside. roadgl.js reads these numbers.
const FINISH={matte:0,metal:.25,coat:.5,lamp:.75};
// Measured from the outline of each model. nose/tail: bumper faces. hood: top of
// the bonnet at the front. wide: half-width at the bumpers. lamp: a flat place on
// the roof [x,z,half-width]. wing: where a spoiler stands [x,z,half-width].
// sill: outside of the body between the wheels [half-width, rear x, front x].
// stack: foot of an upright exhaust [x, half-width, z, height].
const MOUNTS=[
 {nose:33.6,hood:16.5,wide:15.5,lamp:[2,25.3,8.5],wing:[-29.5,18.6,14.5],sill:[14.6,-9.5,12.5],stack:[-19,10.5,19,15],tail:-32.2},
 {nose:38.8,hood:23.5,wide:17.8,lamp:[17,36.6,13],wing:[4,38,14],sill:[17.9,-9,11],stack:[-1.4,14.5,21,27],tail:-38.8},
 {nose:34.8,hood:25,wide:17.2,lamp:[9,41.6,14.5],wing:[-29,43.4,15.5],sill:[17.9,-10.5,11.5],stack:[-14.5,19,17,33],tail:-34.6},
 {nose:28.8,hood:14.6,wide:13.8,lamp:[.5,27.2,9],wing:[-20.4,25.9,12],sill:[14.3,-8.5,9.5],stack:[-23,10,18,15],tail:-29},
 {nose:39.8,hood:17.2,wide:14.8,lamp:[11,25.4,10],wing:[-35.5,26,11.5],sill:[14.3,-14,20.5],stack:[-33,14.6,17,17],tail:-38.4},
 {nose:45,hood:18.6,wide:16.5,lamp:[20,27.4,11.5],wing:[-34,27.8,14],sill:[15.3,-11.5,11.5],stack:[-18.5,13.4,27,14],tail:-39.8},
 {nose:37.8,hood:18.8,wide:18.4,lamp:[13,33.6,14],wing:[-33.6,33.6,14.5],sill:[17.9,-9,15],stack:[-29.5,19.2,17,20],tail:-37.6},
 {nose:38,hood:21.6,wide:16.4,lamp:[2,29,10],wing:[-32.5,19.4,15],sill:[18.3,-14,20],stack:[-20,12,22,14],tail:-37.8},
 {nose:32.8,hood:16.6,wide:16.8,lamp:[8.5,24.2,11],wing:[-29,16.7,15],sill:[18.2,-9.5,14.5],stack:[-22.5,12,18,15],tail:-33.6},
 {nose:35.6,hood:10,wide:14.6,lamp:[2,19.4,9],wing:[-32,17.8,15.5],sill:[16.3,-16.5,10],stack:[-24,12,17.4,12],tail:-36.8},
 {nose:38.8,hood:19.6,wide:18,lamp:[18,32.8,14.5],wing:[-35,32.4,16.5],sill:[17.7,-13,18.5],stack:[-22,20.2,18,22],tail:-38.2}
];
const chrome=[214,220,226],steel=[150,154,160],black=[24,24,30],gold=[226,160,52],white=[255,255,255],dark=[52,52,60];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
// Collects four-cornered faces. `n` holds a normal for every corner.
function maker(fine){
 const quads=[],sides=fine?12:6;
 const quad=(p,n,c,f=0)=>quads.push({p,n:n.length===4?n:[n,n,n,n],c,f});
 const flat=(a,b,c,d,col,f)=>quad([a,b,c,d],[unit(cross(sub(b,a),sub(d,a)))],col,f);
 const flat1=(a,b,c,d,col,f)=>{const n=unit(cross(sub(b,a),sub(d,a)));quad([a,b,c,d],[n,n,n,n],col,f);};
 // A round bar through any number of points, with a closed end at each side.
 function tube(path,r,col,f=FINISH.metal,open=false){
  const rings=[];let up=null;
  path.forEach((p,i)=>{
   const d=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)]));
   let u=up?unit(sub(up,d.map(v=>v*(up[0]*d[0]+up[1]*d[1]+up[2]*d[2])))):unit(cross(d,Math.abs(d[2])>.8?[1,0,0]:[0,0,1]));
   up=u;const v=cross(d,u),R=Array.isArray(r)?r[i]:r;
   rings.push(Array.from({length:sides},(_,k)=>{const a=k*TAU/sides,n=add(u.map(x=>x*Math.cos(a)),v,Math.sin(a));return {p:add(p,n,R),n};}));
  });
  for(let i=1;i<rings.length;i++)for(let k=0;k<sides;k++){
   const a=rings[i-1][k],b=rings[i-1][(k+1)%sides],c=rings[i][(k+1)%sides],d=rings[i][k];
   quad([a.p,b.p,c.p,d.p],[a.n,b.n,c.n,d.n],col,f);
  }
  for(const [ring,to,way] of [[rings[0],path[0],sub(path[0],path[1])],[rings.at(-1),path.at(-1),sub(path.at(-1),path.at(-2))]]){
   const n=unit(way),tone=open?black:col;
   for(let k=0;k<sides;k+=2)quad([to,ring[k].p,ring[k+1].p,ring[(k+2)%sides].p],[n,n,n,n],tone,open?0:f);
  }
 }
 function box(x,y,z,l,w,h,col,f=0){
  const c=(i,j,k)=>[x+i*l/2,y+j*w/2,z+k*h/2];
  flat1(c(1,-1,-1),c(1,1,-1),c(1,1,1),c(1,-1,1),col,f);flat1(c(-1,1,-1),c(-1,-1,-1),c(-1,-1,1),c(-1,1,1),col,f);
  flat1(c(1,1,-1),c(-1,1,-1),c(-1,1,1),c(1,1,1),col,f);flat1(c(-1,-1,-1),c(1,-1,-1),c(1,-1,1),c(-1,-1,1),col,f);
  flat1(c(-1,-1,1),c(1,-1,1),c(1,1,1),c(-1,1,1),col,f);flat1(c(-1,1,-1),c(1,1,-1),c(1,-1,-1),c(-1,-1,-1),col,f);
 }
 // A side view [x,z] drawn out across the car. `at` may bend or taper it.
 function extrude(shape,ys,col,f,at=(x,y,z)=>[x,y,z],stripe){
  const n=shape.length;
  let area=0;for(let i=0;i<n;i++){const a=shape[i],b=shape[(i+1)%n];area+=a[0]*b[1]-b[0]*a[1];}
  const s=area<0?shape.slice().reverse():shape;
  for(let j=1;j<ys.length;j++)for(let i=0;i<n;i++){
   const a=s[i],b=s[(i+1)%n],p=[at(a[0],ys[j-1],a[1]),at(a[0],ys[j],a[1]),at(b[0],ys[j],b[1]),at(b[0],ys[j-1],b[1])];
   const k=unit(cross(sub(p[1],p[0]),sub(p[3],p[0])));
   quad(p,[k,k,k,k],stripe?.(j,i)||col,f);
  }
  // The two flat ends, as a fan of thin faces.
  for(const [y,side] of [[ys[0],-1],[ys.at(-1),1]])for(let i=1;i+1<n;i+=1){
   const p=[at(s[0][0],y,s[0][1]),at(s[i][0],y,s[i][1]),at(s[i+1][0],y,s[i+1][1]),at(s[i+1][0],y,s[i+1][1])];
   quad(side<0?p:[p[0],p[2],p[1],p[1]],[[0,side,0],[0,side,0],[0,side,0],[0,side,0]],col,f);
  }
 }
 // A turned shape around a line along the car, from [distance, radius] pairs.
 function turned(from,way,pairs,col,f,tones){
  const d=unit(way),u=unit(cross(d,Math.abs(d[2])>.8?[1,0,0]:[0,0,1])),v=cross(d,u),n=fine?16:8;
  const at=(t,r,a)=>add(add(add(from,d,t),u,r*Math.cos(a)),v,r*Math.sin(a));
  for(let i=1;i<pairs.length;i++){
   const [t0,r0]=pairs[i-1],[t1,r1]=pairs[i],tilt=Math.atan2(t1-t0,r1-r0);
   for(let k=0;k<n;k++){
    const a=k*TAU/n,b=(k+1)*TAU/n,N=q=>unit(add(add(d.map(x=>-x*Math.cos(tilt)),u,Math.sin(tilt)*Math.cos(q)),v,Math.sin(tilt)*Math.sin(q)));
    quad([at(t0,r0,a),at(t0,r0,b),at(t1,r1,b),at(t1,r1,a)],[N(a),N(b),N(b),N(a)],tones?.[i-1]?.[0]||col,tones?.[i-1]?.[1]??f);
   }
  }
 }
 return {quads,quad,flat:flat1,tube,box,extrude,turned};
}
const arc=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
const span=(w,n)=>Array.from({length:n+1},(_,i)=>-w+2*w*i/n);

const PARTS={
 ram:{
  bull(g,m,fine){
   const x=m.nose,w=m.wide,top=m.hood+1.4,n=fine?8:3;
   // The big hoop, leaning back over the bonnet at the top.
   const hoop=[[x+1.2,-w*.5,5.2],[x+3.1,-w*.5,8],...arc(n,t=>[x+3.4-1.5*t*t,-w*.5+(t>.6?(t-.6)*2.2:0),8+(top-8)*t]).slice(1)];
   const over=hoop.slice().reverse().map(([a,b,c])=>[a,-b,c]);
   g.tube([...hoop,...over],1.05,chrome);
   for(const y of [-1,1])g.tube([[x+1.6,y*w*.17,6],[x+3.5,y*w*.17,8.6],[x+2.6,y*w*.17,top-.4]],.8,chrome);
   for(const z of [8.4,(8.4+top)/2])g.tube(arc(n,t=>{const y=-w*.98+2*w*.98*t,k=Math.abs(2*t-1);return [x+3.6-4.6*Math.max(0,k-.45)**1.5,y,z];}),.8,chrome);
   // Wings that wrap round toward the lamps.
   for(const y of [-1,1])g.tube([[x+3.3,y*w*.5,(8.4+top)/2+.2],[x+2,y*w*.82,(8.4+top)/2+1.4],[x-.4,y*w*.99,(8.4+top)/2],[x+.8,y*w*.99,8.4]],.75,chrome);
   for(const y of [-1,1])g.box(x+1.1,y*w*.5,6.4,3,1.3,4.4,dark);
   g.box(x+3.1,0,6.1,1.2,w*.9,2.4,steel,FINISH.metal);
  },
  plow(g,m,fine){
   const w=m.wide+1.6,x=m.nose,h=Math.min(15.5,m.hood*.86),n=fine?6:3;
   // A curved blade folded down the middle, striped like a road sign.
   const blade=[[1.9,2.2],...arc(n,t=>[.6-1.7*Math.sin(t*Math.PI)*.9+2.3*t*t*.6,3+(h-3)*t]),[-.4+1.4,h+.2],...arc(n,t=>{const k=1-t;return [-.6-1.7*Math.sin(k*Math.PI)*.9+2.3*k*k*.6,3+(h-3)*k];})];
   const at=(a,y,z)=>[x+6.4-Math.abs(y)*.34+a,y,z],cells=fine?14:6;
   g.extrude(blade,span(w,cells),[236,178,28],0,at,j=>(j>>1)%2?[30,28,30]:null);
   g.extrude([[2.1,1.6],[2.7,2.2],[2.1,3.6],[1.4,3.6]],span(w,2),steel,FINISH.metal,at);
   for(const y of [-1,1])g.tube([[x-1,y*w*.42,7],[x+4.6,y*w*.42,8]],1.1,dark,0);
   for(const y of [-1,1])g.tube([[x-1,y*w*.42,11],[x+4.8,y*w*.38,h-2.2]],.8,dark,0);
  },
  spikes(g,m,fine){
   const x=m.nose,w=m.wide,z=Math.min(11,m.hood*.62);
   g.extrude([[.6,z-2.2],[2.6,z-2.2],[3.2,z-1.4],[3.2,z+1.4],[2.6,z+2.2],[.6,z+2.2]],span(w*.98,fine?8:2),black,0,(a,y,b)=>[x+a-2.4*Math.max(0,Math.abs(y)/w-.6)**1.4,y,b]);
   const n=5;
   for(let i=0;i<n;i++){
    const u=2*i/(n-1)-1,y=u*w*.84,back=2.4*Math.max(0,Math.abs(y)/w-.6)**1.4;
    g.turned([x+3-back,y,z],[1,u*.22,.06],[[0,0],[0,1.9],[.8,1.9],[.9,1.35],[6.8,0]],steel,FINISH.metal);
   }
   for(const y of [-1,1])g.box(x+.4,y*w*.45,z-.4,3,2,3,dark);
   g.tube([[x+.6,-w*.6,z+3],[x+1.4,-w*.55,z+4.6],[x+1.4,w*.55,z+4.6],[x+.6,w*.6,z+3]],.6,steel);
  }
 },
 wing:{
  duck(g,m,fine){
   const [x,z,w]=m.wing;
   g.extrude([[4.6,-.6],[-3.2,-.9],[-4.4,2.9],[-3.9,3.4],[-2.2,1.7],[1,.55]],span(w,fine?10:3),white,FINISH.coat,(a,y,b)=>{const k=Math.abs(y)/w;return [x+a+1.8*k*k,y,z+b*(1-.42*k**4)];});
  },
  gt(g,m,fine){
   const [x,z,w]=m.wing,h=z+8.4,W=w+1.6;
   const foil=[[4,0],[2.4,.75],[-.6,.85],[-3.2,1.35],[-4.2,2.2],[-3.4,.8],[-.6,.1],[2.6,-.25]];
   g.extrude(foil,span(W,fine?8:2),black,0,(a,y,b)=>[x-1.6+a,y,h+b]);
   g.box(x-5.4,0,h+1.7,.5,W*2-1,.5,white,FINISH.coat);
   for(const y of [-1,1]){
    g.extrude([[-5.6,-1.8],[3.6,-1.4],[4,1.6],[-5.2,4]],[y*W-.35,y*W+.35],white,FINISH.coat,(a,b,c)=>[x-1.2+a,b,h+c]);
    // Swan-neck struts, bolted to the deck.
    g.extrude([[2.6,-.8],[-.6,-.8],[-2.4,h-z+.4],[.4,h-z+.7]],[y*w*.5-.4,y*w*.5+.4],steel,FINISH.metal,(a,b,c)=>[x+a,b,z+c]);
    g.box(x+1,y*w*.5,z-.1,4.2,2,.7,dark);
   }
  },
  twin(g,m,fine){
   const [x,z,w]=m.wing,W=w+1;
   const foil=k=>[[3.4*k,0],[1.8*k,.7],[-1*k,.7],[-3.6*k,1.5],[-2.6*k,.4],[1.6*k,-.2]];
   for(const [h,k,col,f] of [[z+5,1,white,FINISH.coat],[z+10.4,.86,black,0]])g.extrude(foil(k),span(W,fine?8:2),col,f,(a,y,b)=>[x-1.2+a-(h-z)*.12,y,h+b]);
   for(const y of [-1,1]){
    g.extrude([[-4.6,3.2],[2.8,3],[1.8,12.4],[-5,13.4]],[y*W-.4,y*W+.4],white,FINISH.coat,(a,b,c)=>[x-1.2+a,b,z+c]);
    g.extrude([[2.4,-.6],[-1,-.6],[-2.4,5.2],[.2,5.2]],[y*w*.42-.5,y*w*.42+.5],dark,0,(a,b,c)=>[x+a,b,z+c]);
   }
   g.box(x-2.4,0,z+7.8,.7,.8,4.4,dark);
  }
 },
 lamps:{
  pods(g,m,fine){
   const [x,z,w]=m.lamp;
   g.tube([[x-1.8,-w,z-.3],[x-1.4,-w,z+1.7],[x-1.4,w,z+1.7],[x-1.8,w,z-.3]],.55,black,0);
   for(let i=0;i<4;i++){
    const y=(i-1.5)*w*.52;
    g.turned([x-1.9,y,z+3],[1,0,0],[[0,0],[.2,1.5],[1.6,2.3],[2.6,2.35],[2.7,2.05],[2.45,1.95],[2.75,1.1],[2.85,0]],chrome,FINISH.metal,[,,,,[black,0],[[255,238,196],FINISH.lamp],[[255,250,232],FINISH.lamp]]);
    g.box(x-1.2,y,z+.9,1,1,1.4,dark);
   }
  },
  bar(g,m,fine){
   const [x,z,w]=m.lamp,n=fine?10:4,bow=y=>-1.5*(y/w)**2;
   g.extrude([[-1.6,.5],[1.1,.5],[1.4,1],[1.4,2.8],[1,3.2],[-1,3.2],[-1.8,2.2]],span(w,n),black,0,(a,y,b)=>[x+a+bow(y),y,z+b]);
   for(let i=0;i<n;i++){
    const a=-w+2*w*(i+.14)/n,b=-w+2*w*(i+.86)/n,p=(y,h)=>[x+1.46+bow(y),y,z+h];
    g.flat(p(a,1.1),p(b,1.1),p(b,2.7),p(a,2.7),[208,234,255],FINISH.lamp);
   }
   for(const y of [-1,1])g.box(x-.6,y*w*.8,z+.1,1.6,1.4,1.4,steel,FINISH.metal);
  },
  beacon(g,m){
   const [x,z,w]=m.lamp;
   g.box(x-.6,0,z+.7,3.2,w*1.7,1.2,dark);
   for(const y of [-1,1]){
    g.turned([x-.6,y*w*.55,z+1.2],[0,0,1],[[0,2.2],[.6,2.2],[.7,1.8],[2.8,1.65],[3.6,1],[3.8,0]],chrome,FINISH.metal,[,,[[255,150,24],FINISH.lamp],[[255,170,44],FINISH.lamp],[[255,196,90],FINISH.lamp]]);
   }
   for(let i=-1;i<=1;i++)g.turned([x+.9,i*w*.17,z+1],[1,0,.1],[[0,.9],[.3,.9],[.35,0]],chrome,FINISH.metal,[,[[70,200,255],FINISH.lamp]]);
  }
 },
 pipes:{
  side(g,m,fine){
   const [w,a,b]=m.sill,y=w+1.1,n=fine?5:2;
   for(const s of [-1,1]){
    g.tube([[b+1.4,s*(w-2),7.2],[b-.6,s*(y-.4),6.4],[b-2.4,s*y,5.6],[a+2.6,s*y,5.4],[a+.6,s*(y+.8),5.6],[a-1.2,s*(y+2.2),6.2]],1.35,chrome,FINISH.metal,true);
    // A slotted heat shield over the middle of the pipe.
    const from=a+4,to=b-4,len=(to-from)/n;
    for(let i=0;i<n;i++)g.extrude([[.2,-1.2],[1.5,-.9],[1.7,.4],[1.1,1.5],[.2,1.7]],[from+len*(i+.1),from+len*(i+.9)],steel,FINISH.metal,(d,x,h)=>[x,s*(y+d),5.6+h]);
    if(fine)for(let i=0;i<4;i++)g.tube([[b-3+i*2.1,s*(w-1.6),10.2],[b-3.6+i*1.6,s*(y-.6),9],[b-4+i*1.1,s*y,6.2]],.62,chrome);
   }
  },
  stacks(g,m,fine){
   const [x,w,z,h]=m.stack;
   for(const s of [-1,1]){
    g.tube([[x+3.4,s*(w-1.4),z-4],[x+.8,s*w,z-2.4],[x,s*w,z],[x,s*w,z+h-3],[x-.5,s*w,z+h-1.2],[x-2.6,s*w,z+h]],1.35,chrome,FINISH.metal,true);
    const n=fine?14:7,from=z+1.4,to=z+h*.62;
    for(let i=0;i<n;i++){
     const p=(q,r,k)=>[x+Math.cos(q)*r,s*w+Math.sin(q)*r,k],A=i*TAU/n,B=(i+.62)*TAU/n;
     g.flat(p(A,2,from),p(B,2,from),p(B,2,to),p(A,2,to),steel,FINISH.metal);
    }
    for(const k of [from,to])g.turned([x,s*w,k-.4],[0,0,1],[[0,1.9],[0,2.2],[.8,2.2],[.8,1.9]],chrome,FINISH.metal);
   }
  },
  quad(g,m){
   const x=m.tail,w=m.wide;
   for(const s of [-1,1])for(const k of [0,1]){
    const y=s*(w*.34+k*4.1),z=4.7;
    g.turned([x+5,y,z+.5],[-1,0,-.05],[[0,1.2],[3.4,1.3],[4.6,1.85],[7.4,1.95],[7.6,1.8],[7.5,1.5],[5.4,1.3],[5.2,0]],chrome,FINISH.metal,[,,,,,[black,0],[black,0]]);
   }
   g.box(x+2.4,0,4.7,1.4,w*1.3,.9,dark);
  }
 }
};
// Wheels replace the wheel itself. They are one tire wide and one tire tall, and
// every car stretches them to its own size. +y is the side you see.
// The narrow side of a spoke faces its neighbour.
function flank(g,p,angle,side,color){
 const a=sub(p[1],p[0]),b=sub(p[3],p[0]),n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=Math.hypot(...n)||1;
 const k=(-n[0]*Math.sin(angle)+n[2]*Math.cos(angle))*side<0?-1/l:1/l;
 g.quad(p,n.map(v=>v*k),color,0);
}
const WHEELS={
 dish:{rim:chrome,lip:chrome,spokes:5,shape(g,p,a){
  g.quad([p(.16,a-.62,.10),p(.50,a-.15,-.02),p(.50,a+.15,-.02),p(.16,a+.62,.10)],[[0,1,0],[0,1,0],[0,1,0],[0,1,0]],chrome,0);
  for(const s of [-1,1])flank(g,[p(.16,a+s*.62,.10),p(.50,a+s*.15,-.02),p(.50,a+s*.18,-.12),p(.16,a+s*.62,-.08)],a,s,steel);
 },floor:-.16,cap:chrome},
 mesh:{rim:gold,lip:chrome,spokes:12,shape(g,p,a){
  for(const s of [-1,1]){
   const tip=a+s*.40;
   g.quad([p(.14,a-.10,.30),p(.60,tip-.045,.36),p(.60,tip+.045,.36),p(.14,a+.10,.30)],[[0,1,0],[0,1,0],[0,1,0],[0,1,0]],gold,0);
   flank(g,[p(.14,a+s*.10,.30),p(.60,tip+s*.045,.36),p(.60,tip+s*.05,.24),p(.14,a+s*.11,.18)],a,s,[150,96,24]);
  }
 },floor:.10,cap:gold},
 steel:{rim:white,lip:chrome,coat:true,band:true,spokes:8,shape(g,p,a){
  // Painted steel with round windows and a chrome dog dish.
  g.quad([p(.34,a-.16,.29),p(.52,a-.13,.27),p(.52,a+.13,.27),p(.34,a+.16,.29)],[[0,1,0],[0,1,0],[0,1,0],[0,1,0]],[14,14,18],0);
 },floor:.26,cap:chrome,dome:true},
 blade:{rim:steel,lip:chrome,spokes:12,shape(g,p,a){
  g.quad([p(.15,a-.10,.33),p(.61,a+.30,.38),p(.61,a+.50,.28),p(.15,a+.24,.24)],[[0,.95,.3],[0,.95,.3],[0,.95,.3],[0,.95,.3]],chrome,0);
  flank(g,[p(.15,a-.10,.33),p(.61,a+.30,.38),p(.61,a+.30,.20),p(.15,a-.10,.18)],a,-1,dark);
 },floor:.14,cap:chrome}
};
function wheel(g,id,fine){
 const q=WHEELS[id],n=fine?40:14,rubber=[26,25,30];
 const p=(r,a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
 const ring=(rows,col,f=0)=>{
  for(let i=1;i<rows.length;i++){
   const [r0,y0]=rows[i-1],[r1,y1]=rows[i],dr=r1-r0,dy=y1-y0,l=Math.hypot(dr,dy)||1;
   for(let k=0;k<n;k++){
    const a=k*TAU/n,b=(k+1)*TAU/n,N=t=>[-dy/l*Math.cos(t),dr/l,-dy/l*Math.sin(t)];
    const col1=typeof col==='function'?col(i):col;
    g.quad([p(r0,a,y0),p(r0,b,y0),p(r1,b,y1),p(r1,a,y1)],[N(a),N(b),N(b),N(a)].map(v=>v.map(x=>-x)),col1,f);
   }
  }
 };
 // Tread, both shoulders and the two walls, in one pass from back to front.
 ring([[.58,-.42],[.72,-.5],[.90,-.47],[.985,-.36],[1,-.2],[1,.2],[.985,.36],[.90,.47],[.80,.50]],rubber);
 ring([[.80,.50],[.705,.49]],q.band?[214,208,190]:rubber);
 ring([[.705,.49],[.68,.455]],rubber);
 // A turned lip, the barrel behind it and the face the spokes stand on.
 ring([[.68,.455],[.66,.485],[.625,.47],[.60,.38]],q.lip);
 ring([[.60,.38],[.565,q.floor]],q.coat?white:id==='dish'?chrome:[70,70,76],q.coat?FINISH.coat:0);
 ring([[.565,q.floor],[.12,q.floor+(q.coat?.06:0)]],q.coat?white:[34,34,40],q.coat?FINISH.coat:0);
 for(let i=0;i<q.spokes;i++)q.shape(g,p,i*TAU/q.spokes);
 const top=q.dome?.47:id==='dish'?.16:.40,base=q.dome?.30:.17;
 ring([[base,q.floor],[base,top-.09],[base*.8,top-.02],[base*.4,top],[0,top+.01]],q.cap);
 if(!q.dome&&fine)for(let i=0;i<5;i++){const a=(i+.5)*TAU/5,c=.105;g.quad([p(c-.022,a-.2,top+.012),p(c+.022,a-.2,top+.012),p(c+.022,a+.2,top+.012),p(c-.022,a+.2,top+.012)],[[0,1,0],[0,1,0],[0,1,0],[0,1,0]],dark,0);}
 ring([[.60,-.36],[.02,-.36]].reverse(),[20,20,24]);
}
const kinds=['ram','wing','wheels','lamps','pipes'];
const has=(kind,id)=>kind==='wheels'?!!WHEELS[id]:!!PARTS[kind]?.[id];
function build(type,kind,id,fine=true){
 if(!has(kind,id)||!MOUNTS[type])return null;
 const g=maker(fine);
 if(kind==='wheels')wheel(g,id,fine);else PARTS[kind][id](g,MOUNTS[type],fine);
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
 for(const {p} of g.quads)for(const v of p)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j]);}
 return {quads:g.quads,lo,hi,middle:lo.map((v,j)=>(v+hi[j])/2)};
}
// Two triangles per face. 16 bytes a corner: place, finish, normal and colour.
function mesh(type,kind,id){
 const part=build(type,kind,id);
 if(!part)return null;
 const n=part.quads.length,scale=kind==='wheels'?16000:400,data=new DataView(new ArrayBuffer(n*4*16)),order=new Uint16Array(n*6);
 part.quads.forEach((q,i)=>{
  q.p.forEach((v,k)=>{
   const o=(i*4+k)*16,m=q.n[k];
   for(let j=0;j<3;j++){
    data.setInt16(o+j*2,Math.max(-32767,Math.min(32767,Math.round(v[j]*scale))),true);
    data.setInt8(o+8+j,Math.round(Math.max(-1,Math.min(1,m[j]))*127));data.setUint8(o+11+j,q.c[j]);
   }
   data.setUint16(o+6,Math.round(q.f*65535),true);
  });
  order.set([0,1,2,0,2,3].map(k=>i*4+k),i*6);
 });
 return {data:data.buffer,order,count:n*6,middle:part.middle,lo:part.lo,hi:part.hi};
}
// Half the size and the middle of a part, for one that has come off.
const sizes=new Map(),plains=new Map();
function extent(type,kind,id){
 const key=type+kind+id;let q=sizes.get(key);
 if(!q){const b=build(type,kind,id,false);q={middle:b?.middle||[0,0,0],half:b?b.lo.map((v,j)=>(b.hi[j]-v)/2):[1,1,1]};sizes.set(key,q);}
 return q;
}
// Fewer faces, for the plain Canvas picture.
function plain(type,kind,id){
 const key=type+kind+id;let q=plains.get(key);
 if(!q){q=(build(type,kind,id,false)?.quads||[]).map(v=>({...v,hex:'#'+v.c.map(x=>x.toString(16).padStart(2,'0')).join('')}));plains.set(key,q);}
 return q;
}
// Where lit lenses glow, for the soft light around them: [x,y,z,size,colour].
function glows(type,id){
 const [x,z,w]=MOUNTS[type]?.lamp||[0,0,0];
 return id==='pods'?[0,1,2,3].map(i=>[x+1.6,(i-1.5)*w*.52,z+3,11,'#ffe9bd']):
  id==='bar'?[-.66,0,.66].map(u=>[x+1.4,u*w,z+2,13,'#cfe6ff']):
  id==='beacon'?[-1,1].map(u=>[x-.4,u*w*.55,z+3,14,'#ff9a26']):[];
}
// A small picture for the menu: the part on its own, lit from the upper left.
function icon(canvas,kind,id){
 const g=canvas?.getContext?.('2d');
 if(!g?.beginPath)return;
 const W=canvas.width,H=canvas.height,part=id==='none'?null:build(8,kind,id,true);
 if(!part){
  g.strokeStyle='#ffffff55';g.lineWidth=5;g.beginPath();g.moveTo(W*.4,H*.72);g.lineTo(W*.6,H*.28);g.stroke();return;
 }
 const turn=kind==='wing'?2.5:kind==='pipes'?-1.05:kind==='wheels'?0:.62,lift=kind==='wheels'?0:.36,co=Math.cos(turn),si=Math.sin(turn);
 const see=([x,y,z])=>{if(kind==='wheels')return [x*.94+y*.34,-z,y-x*.34];const u=x*co-y*si,v=x*si+y*co;return [v,-z*Math.cos(lift)+u*Math.sin(lift),u*Math.cos(lift)+z*Math.sin(lift)];};
 const list=part.quads.map(q=>{const p=q.p.map(see),n=see(q.n[0]);return {p,q,n,d:p.reduce((s,v)=>s+v[2],0)};}).sort((a,b)=>a.d-b.d);
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
 for(const {p} of list)for(const [x,y] of p){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 const k=Math.min((W-14)/(x1-x0),(H-12)/(y1-y0));
 for(const {p,q,n} of list){
  const l=Math.hypot(...n)||1,up=-n[1]/l,way=n[2]<0?-1:1,shine=.5+.42*Math.max(0,up*way)+.2*Math.max(0,-n[0]*way/l),c=q.f===FINISH.coat?[222,72,54]:q.c,b=q.f===FINISH.lamp?1.1:q.f===FINISH.metal?shine*1.12:shine;
  g.fillStyle=g.strokeStyle='rgb('+c.map(v=>Math.round(Math.min(255,v*b))).join()+')';g.lineWidth=.6;
  g.beginPath();p.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](W/2+(x-(x0+x1)/2)*k,H/2+(y-(y0+y1)/2)*k));g.closePath();g.fill();g.stroke();
 }
}
// What a crash has torn off by now. Reads the damage the match already keeps.
function lost(c){
 const m=c.metal||{},p=c.panels||{},gone={},dead=!(c.hp>0),low=c.hp/(c.maxHp||1)<.28;
 if(dead)return {ram:true,wing:true,lamps:true,pipes:true};
 if(m.hood>.44||m.bumper>.62&&m.end!==-1)gone.ram=true;
 if(p.rear>.42||m.bumper>.62&&m.end===-1)gone.wing=true;
 if(m.roof>.18||m.glass>.86||low)gone.lamps=true;
 if(m.wheel>.4||m.door>.72||low)gone.pipes=true;
 return gone;
}
// What each rival has bolted on, by car.
const RIVALS=[{wing:'duck',wheels:'dish'},{ram:'bull',lamps:'bar'},{lamps:'beacon'},{wing:'gt'},{wheels:'mesh',pipes:'stacks'},{ram:'spikes'},
 {ram:'bull'},{wheels:'steel',pipes:'side'},{wheels:'steel'},{wing:'twin',pipes:'quad'},{ram:'plow'}];
const api={kinds,RIVALS,FINISH,MOUNTS,PARTS,WHEELS,has,build,mesh,extent,plain,icon,glows,lost};
if(typeof module==='object')module.exports=api;else root.LCRFittings=api;
})(typeof globalThis==='object'?globalThis:this);
