// How Redeye Airport's planes look: the two that taxi, the one that lands on a
// road, and the tanker. Everything is drawn fresh from the match state and
// never changes it, so a replay shows the same planes in the same places.
(function(root){
'use strict';
const TAU=2*Math.PI,SMOKE=1,FLAME=2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const FULL=600; // the length the model was built at
const COLORS=['#2f7f9a','#c8402a'];
let plain;
// Canvas has no models. It shares the faceted shape the shadows are cast from.
const shape=()=>plain||=root.LCRMeshes?.airliner&&root.LCRStreets?.placed?root.LCRStreets.placed({mesh:'airliner',x:0,y:0,z:0,size:FULL,angle:0}):null;
// Nose, left wing and height of a plane, as a point in the world.
function frame(q){
 const c=Math.cos(q.a),s=Math.sin(q.a),p=q.pitch||0,cp=Math.cos(p),sp=Math.sin(p),k=q.k||1;
 return (u,v,w)=>{const f=u*cp-w*sp,h=u*sp+w*cp;return [q.x+(c*f-s*v)*k,q.y+(s*f+c*v)*k,(q.z||0)+h*k];};
}
function plane(e,q){
 const {face,item,shade,halo,time,calm,quiet}=e,k=q.k||1,at=frame(q),s=Math.sin(q.a/2),c=Math.cos(q.a/2);
 const high=(q.z||0)-(q.floor||0),soft=clamp(1-high/420,.12,1);
 if(shade){
  // A long body and two swept wings, softer the higher it flies.
  const on=(u,v)=>{const p=frame({...q,pitch:0,z:q.floor||0})(u,v,0);return [p[0],p[1],(q.floor||0)+.1];},grow=1+high/500;
  for(const [u,v,a,l,w,d] of [[0,0,0,300,40,.55],[-20,-124,.33,58,128,.44],[-20,124,-.33,58,128,.44],[-250,0,0,46,104,.34]]){const p=on(u,v);shade(p[0],p[1],p[2],q.a+a,l*k*grow,w*k*grow,d*soft);}
 }
 const sp=Math.sin(-(q.pitch||0)/2),cp=Math.cos((q.pitch||0)/2),turn=[-s*sp,c*sp,s*cp,c*cp];
 // Between the camera and the driver it thins out, as a wall does.
 const thin=q.body?e.sheer(q.body):1;e.veil?.(thin);
 const drawn=item?.('air-liner',q.x,q.y,q.z||0,q.a,k,turn,q.paint);e.veil?.(1);
 if(!drawn){
  for(const f of shape()||[])face(f.pts.map(p=>at(p[0],p[1],p[2])),f.color,f.brightness,false,thin,f.bias,f.lit);
 }
 if(!halo)return at;
 halo(at(-36,-233,63),44*k,'#ff4438',.85);halo(at(-36,233,63),44*k,'#52f08e',.85);halo(at(-300,0,186),30*k,'#f4f0ff',.7);
 const flash=quiet||calm?.25:Math.max(0,Math.sin(time*4.4+(q.phase||0)*3))**6;
 for(const z of [106,30])halo(at(0,0,z),(30+44*flash)*k,'#ff4a35',.2+.75*flash);
 for(const v of [-34,34])halo(at(172,v,34),46*k,'#fff1d2',.5);
 return at;
}
// The light each plane throws ahead, flat on the road.
function beams(e,q,at,k,strength){
 const {additiveFace,shade}=e,z=(q.floor||0)+.8;
 if(shade)return; // WebGL lights the road itself; Canvas has to paint it.
 for(const v of [-1,1])for(const [far,wide,a] of [[560,150,.05],[470,104,.06],[360,62,.08]]){
  const p=(u,w)=>{const r=at(u,w,0);return [r[0],r[1],z];};
  additiveFace([p(190,v*24),p(190,v*44),p(far,v*(40+wide)),p(far,v*Math.max(0,30-wide*.2))],'#ffeccb',a*strength*k);
 }
}
// Where the exhaust pushes. The same reach and spread as the rule itself.
function exhaust(e,h,at){
 const {additiveFace,halo,puff,time,quiet,calm,chance,cam}=e,A=root.LCRAirfield,p=h.power||0,L=A.reachOf(p),z=.9;
 const hot=quiet?.8:.72+.28*Math.sin(time*31)*Math.sin(time*17);
 for(const v of [-92,92]){
  halo(at(36,v,31),(34+40*p)*hot+10,'#ffa050',.35+.5*p);
  const l=(70+210*p)*(quiet?1:.86+.14*Math.sin(time*43+v));
  for(const [r,a,color,f] of [[15,.34,'#ff8a3a',1],[9,.5,'#ffd9a0',.62],[4.5,.7,'#e6f2ff',.34]])for(let i=0;i<6;i++){
   const t0=i*TAU/6,t1=(i+1)*TAU/6,pt=(t,u,k)=>at(38-u,v+Math.cos(t)*r*k,31+Math.sin(t)*r*k);
   additiveFace([pt(t0,0,1),pt(t1,0,1),pt(t1,l*f,.25),pt(t0,l*f,.25)],color,a*(.25+.75*p)*.6);
  }
 }
 const edge=d=>118+d*.13-46,ground=(d,s)=>{const r=at(-120-d,s,0);return [r[0],r[1],z];};
 if(Math.hypot(cam.x-h.x,cam.y-h.y)>1700)return;
 // Dashes along both sides say how far out is far enough.
 const beat=quiet?.7:.5+.5*Math.sin(time*9);
 for(let d=0;d<L-30;d+=88)for(const s of [-1,1]){
  const a=s*(edge(d)+34),b=s*(edge(d+46)+34),k=(.30+.34*p)*(1-d/L*.6)*(.65+.35*beat);
  additiveFace([ground(d,a),ground(d+46,b),ground(d+46,b+s*7),ground(d,a+s*7)],'#ff7a3c',k);
 }
 // Grit torn along the ground, and the heat above it.
 const n=calm?14:34;
 for(let i=0;i<n;i++){
  const go=quiet?chance(i):(time*(1.25+p*1.3)*(.8+.4*chance(i+5))+chance(i))%1,d=go*L*.94,s=(chance(i*3)*2-1)*edge(d),long=(34+70*p)*(.7+.6*chance(i+9)),lift=2+chance(i*7)*30*go;
  const q0=at(-120-d,s,lift),q1=at(-120-d-long,s*1.03,lift+2),w=.9+.8*chance(i+2);
  additiveFace([[q0[0],q0[1],q0[2]+w],[q1[0],q1[1],q1[2]],[q0[0],q0[1],q0[2]-w]],i%3?'#ffdcae':'#ffb06a',(.20+.42*p)*(1-go)*Math.min(1,go*7));
 }
 if(puff&&!quiet)for(let i=0;i<(calm?6:16);i++){
  const go=(time*(.62+p*.5)+i/16)%1,d=20+go*L*.98,s=(chance(i*11)*2-1)*edge(d)*.9,r=22+(48+60*p)*go,q0=at(-120-d,s,r*.5);
  puff(SMOKE,6+go*50,q0[0],q0[1],q0[2],r,i*2.4+go,.50,.47,.45,(.10+.30*p)*Math.min(1,go*7)*(1-go),0,q0[2]-r*.6);
 }
}
function taxi(e,h){
 const {sign,cam,s}=e,d=Math.hypot(h.x-cam.x,h.y-cam.y);
 if(d>3000)return;
 const [,far]=[0,d>1500],q={x:h.x,y:h.y,z:0,a:h.a||0,phase:h.phase,paint:COLORS[h.phase?1:0],body:h};
 if(!e.visible(h.x,h.y,380)&&!e.visible(h.x-Math.cos(q.a)*500,h.y-Math.sin(q.a)*500,480))return;
 const at=plane(e,q);
 if(far)return;
 beams(e,q,at,1,1);exhaust(e,h,at);
 if(!sign)return;
 const ready=!((e.me||s.cars[0]).routeReady>s.time);
 if(ready)for(const v of [-1,1]){
  // Only the wing on this side of the plane is worth pointing at.
  if(((cam.y-h.y)*Math.cos(q.a)-(cam.x-h.x)*Math.sin(q.a))*v<-90)continue;
  const p=at(6,v*176,96);sign('BOOST  /  BREAKER',p[0],p[1],p[2],'#a9e4ff',.72,s.props,520);}
 const tail=at(-330,0,96);if((cam.x-h.x)*Math.cos(q.a)+(cam.y-h.y)*Math.sin(q.a)<-60)sign('JET BLAST',tail[0],tail[1],tail[2],'#ff9a5c',.84,s.props,760);
}
// The emergency landing: down out of the sky, two bounces, and up again.
function landing(e,q){
 const {additiveFace,halo,puff,shade,time,quiet,calm,chance}=e,S=root.LCRShows?.PLANE;
 if(!S||!q.path)return;
 const [a,b]=q.path,len=Math.max(1,Math.hypot(b[0]-a[0],b[1]-a[1])),u=(b[0]-a[0])/len,v=(b[1]-a[1])/len,k=S.size/FULL;
 const live=time>=q.at,beat=quiet?.75:.42+.58*Math.pow(.5+.5*Math.sin(time*10),2);
 // Running lights along the strip, and hard edges it will not leave.
 for(let d=40,i=0;d<len;d+=100,i++){
  const x=a[0]+u*d,y=a[1]+v*d;
  if(d<q.d-60||!e.visible(x,y,90))continue;
  const z=e.floor(x,y)+.74,P=(f,o)=>[x+u*f-v*o,y+v*f+u*o,z],run=quiet?.8:.3+.7*Math.pow(.5+.5*Math.sin(time*9-i*.7),3);
  for(const s of [-1,1]){
   additiveFace([P(26,0),P(-12,s*44),P(-28,s*44),P(8,0)],'#8fd8ff',.72*run);
   additiveFace([P(-34,s*(S.r+5)),P(24,s*(S.r+5)),P(24,s*(S.r+10)),P(-34,s*(S.r+10))],'#ff7a4c',.72*beat);
  }
 }
 // Before it arrives, it is already out there on the way down.
 const wait=Math.max(0,q.at-time);
 if(wait>2.6)return;
 const d=live?q.d:-wait*S.speed,x=a[0]+u*d,y=a[1]+v*d,floor=e.floor(x,y),z=live?q.z:330+d*-.36;
 if(!e.visible(x,y,300)&&!e.visible(a[0],a[1],500))return;
 const ahead=live&&root.LCRShows.glide?(root.LCRShows.glide(Math.min(len,d+30),len)-root.LCRShows.glide(Math.max(0,d-30),len))/60:-.36;
 const p={x,y,z:floor+z,floor,a:Math.atan2(v,u),k,pitch:clamp(Math.atan(ahead)*.62+.09,-.24,.34),paint:'#e0a21c',phase:.3,body:q};
 const at=plane(e,p);
 if(live&&z<90)beams(e,p,at,.8,1-z/90);
 // One engine is burning. Its smoke marks the line long after it has gone.
 const fire=at(60,92,34);
 halo(fire,78*k*(quiet?1:.85+.3*Math.sin(time*37)),'#ff8a2e',.9);
 if(puff&&!quiet){
  for(let i=0;i<(calm?8:20);i++){
   const t=i/20+(time*7%1)/20,back=t*760,q0=[x-u*(back-30)-v*46*Math.sign(1),y-v*(back-30)+u*46,floor+Math.max(8,(live&&root.LCRShows.glide?root.LCRShows.glide(Math.max(0,d-back),len):z+back*.36)+16+t*46)];
   if(t<.16)puff(FLAME,4+t*220,q0[0],q0[1],q0[2],16+60*t,i*1.7,1,.72,.42,.85*(1-t*5),.9,q0[2]-20);
   puff(SMOKE,8+t*46,q0[0],q0[1],q0[2],14+70*t,i*2.4+t,.20,.18,.20,.62*(1-t)*Math.min(1,t*9),0,floor);
  }
 }
 if(live&&z<6){
  // Wheels, or what is left of them.
  for(const s of [-1,1]){
   const c=at(0,s*60,2);halo(c,34,'#ffb45a',.8);
   if(!quiet)for(let i=0;i<(calm?5:13);i++){
    const t=(time*3.1+i/13)%1,o=s*(30+t*(14+i*3)),f=-t*(60+i*9);
    const g=[x+u*f-v*o,y+v*f+u*o,floor+3+58*t*(1-t)*(.5+chance(i))];
    additiveFace([g,[g[0]-u*16,g[1]-v*16,g[2]+1.6],[g[0]-u*20,g[1]-v*20,g[2]-.6]],i%2?'#ffd27a':'#ff7a3a',1-t);
   }
   if(puff&&!quiet)for(let i=0;i<6;i++){const t=(time*1.7+i/6)%1,f=-t*190,o=s*(30+t*22),r=12+42*t;puff(SMOKE,6+t*44,x+u*f-v*o,y+v*f+u*o,floor+r*.6,r,i+t,.62,.60,.60,.46*(1-t),0,floor);}
  }
 }
}
function lights(s,push,time,fx){
 for(const h of s.hazards||[])if(h.kind==='jet'&&h.x){
  const c=Math.cos(h.a||0),n=Math.sin(h.a||0),p=h.power||0;
  push(h.x+c*560,h.y+n*560,46,330,'#fff0d2',.75,6);
  push(h.x-c*70,h.y-n*70,44,330+160*p,'#ff9a4c',(.35+1.1*p)*fx,6.5);
 }
 const q=s.show;
 if(q?.kind==='landing'&&time>q.at-.3){
  const c=Math.cos(q.a),n=Math.sin(q.a);
  push(q.x+c*330,q.y+n*330,(q.z||0)*.5+40,300,'#fff0d2',.8,7);push(q.x-c*60-n*70,q.y-n*60+c*70,(q.z||0)+30,260,'#ff8a35',.9*fx,8);
 }
}
// The tanker the convoy defends at the airport.
function bowser(e,t,paint){
 if(!e.item)return false;
 return e.item('air-bowser',t.x,t.y,t.z||0,t.a,1,undefined,paint);
}
root.LCRAirfieldFX={taxi,landing,lights,bowser,plane};
})(globalThis);
