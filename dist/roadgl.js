// Optional WebGL 2 path. Shares geometry, lens, cutaways and the HUD with
// scene3d.js. The simulation never depends on the renderer or the GPU clock.
(function(root){
'use strict';
if(!root.WebGL2RenderingContext)return;
const canvas=document.getElementById('road');
if(!canvas)return;
const common=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye;
uniform vec2 forward,tilt;
uniform vec4 lens;  // clip-space principal point, 2f / viewport
uniform bool wide;
uniform int venue;  // mall, park, drive-in, ironworks, suburbs
uniform vec3 haze;
uniform vec4 car[4],lamps[4]; // position, direction / half-length, height, alive, boost
uniform vec4 flashPos[8],flashCol[8]; // xyz, radius; rgb, intensity
uniform float storm;
uniform sampler2D grain;
vec3 combatLight(vec2 p,float z){
 vec3 sum=vec3(0.);
 for(int i=0;i<8;i++){
  float r=flashPos[i].w;
  if(r<=0.)continue;
  float t=max(0.,1.-length(vec3(p,z)-flashPos[i].xyz)/r);
  sum+=flashCol[i].rgb*flashCol[i].a*t*t;
 }
 return sum;
}
float noiseAt(vec2 p){return texture(grain,p/256.).r;}
vec2 vehicleSpace(vec2 p,int i){
 vec2 d=p-car[i].xy;
 return vec2(dot(car[i].zw,d),dot(vec2(-car[i].w,car[i].z),d));
}
float headlights(vec2 p,float z,int i){
 vec2 q=vehicleSpace(p,i);
 float x=q.x-lamps[i].x;
 float width=11.+max(0.,x)*.23;
 float across=(abs(q.y)-9.)/width;
 float beam=max(0.,1.-across*across)*smoothstep(0.,14.,x)*(1.-smoothstep(20.,245.,x));
 return beam*lamps[i].z*(1.-smoothstep(6.,68.,abs(z-lamps[i].y)));
}
vec3 lightPool(vec2 p,vec2 xy,vec3 tint,float size){
 vec2 d=(p-xy)/size;
 float t=max(0.,1.-dot(d,d));
 return tint*t*t;
}
vec3 localLight(vec2 p){
 if(venue==0){
  return lightPool(p,vec2(350,460),vec3(.40,.04,.17),235.)+
   lightPool(p,vec2(1170,465),vec3(.02,.33,.37),234.)+
   lightPool(p,vec2(755,446),vec3(.05,.17,.27),290.)+
   lightPool(p,vec2(345,312),vec3(.23,.125,.025),192.);
 }
 if(venue==1)return lightPool(p,vec2(490,449),vec3(.34,.135,.033),260.)+
  lightPool(p,vec2(875,490),vec3(.24,.055,.04),193.);
 if(venue==3)return lightPool(p,vec2(770,465),vec3(.48,.16,.04),340.)+
  lightPool(p,vec2(461,465),vec3(.32,.09,.03),210.)+
  lightPool(p,vec2(1081,465),vec3(.32,.09,.03),210.);
 if(venue==4)return lightPool(p,vec2(-1900,465),vec3(.34,.22,.09),310.)+
  lightPool(p,vec2(650,465),vec3(.38,.20,.08),290.)+
  lightPool(p,vec2(2550,-1550),vec3(.12,.28,.36),340.);
 return lightPool(p,vec2(920,465),vec3(.42,.105,.05),420.)+
  lightPool(p,vec2(395,390),vec3(.23,.06,.1),230.);
}
`;
const screenVS=`#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(2.*uv-1.,1.,1.);
}`;
const skyline=`vec3 sky(vec3 ray){
 if(venue==3){
  float alt=max(0.,ray.z);
  vec3 top=vec3(.07,.028,.03),hor=vec3(.58,.20,.08);
  vec3 col=mix(hor,top,smoothstep(0.,.55,alt));
  vec2 cloud=ray.xy/(.18+alt)*vec2(2.1,3.2);
  float smoke=noiseAt(cloud)*.55+noiseAt(cloud*2.9)*.3+noiseAt(cloud*7.3)*.15;
  col+=smoothstep(.35,.78,smoke)*vec3(.34,.10,.04)*(1.-alt*.55);
  float az=atan(ray.x,ray.y)*10.185916+32.;
  float id=floor(az),u=fract(az),seed=fract((id+3.)*(id+11.)*.19371);
  float topZ=.093+.19*seed,shaft=abs(u-.16-.63*seed);
  float mill=.044+noiseAt(vec2(floor(az*2.)*11.+.5,31.5))*.112;
  float beacon=length(vec2(shaft*.10,ray.z-topZ));
  if(ray.z<mill){
   vec2 pane=vec2(az*12.,ray.z*82.);
   float lit=step(.60,noiseAt(floor(pane)+.5))*step(.39,fract(pane.x))*step(.61,fract(pane.y));
   col=vec3(.092,.045,.054)+lit*vec3(.36,.125,.035);
  }else if(seed>.45){
   if(shaft<.029+.017*seed&&ray.z<topZ)col=vec3(.082,.04,.046)+step(.83,fract((topZ-ray.z)*19.))*vec3(.14,.045,.015);
   col+=vec3(1.,.21,.04)*exp(-beacon*340.);
  }
  return col+storm*vec3(.45,.26,.14)*smoothstep(-.02,.35,alt);
 }
 if(venue==4){
  float alt=max(0.,ray.z);
  vec3 top=vec3(.028,.034,.082),hor=vec3(.16,.15,.26);
  vec3 col=mix(hor,top,smoothstep(0.,.52,alt));
  vec2 cloud=ray.xy/(.18+alt)*vec2(2.4,3.8);
  float mist=noiseAt(cloud)*.52+noiseAt(cloud*2.7)*.3+noiseAt(cloud*7.9)*.18;
  col+=smoothstep(.38,.78,mist)*vec3(.14,.16,.28)*(1.-alt*.55);
  vec3 moonDir=normalize(vec3(-.55,.68,.24));
  float ma=length(ray-moonDir);
  col+=vec3(.55,.68,.92)*exp(-ma*8.)*.45;
  col=mix(col,vec3(.88,.93,1.),1.-smoothstep(.038,.041,ma));
  vec2 ridge=normalize(ray.xy);
  for(int i=0;i<2;i++){
   float j=float(i),az=atan(ridge.x,ridge.y)*18.+j*19.;
   float hgt=(noiseAt(vec2(floor(az),12.+j*40.))*.085+.048)*(1.-j*.28);
   if(ray.z<hgt){
    vec2 win=vec2(az*4.,ray.z*56.);
    float lit=step(.72,noiseAt(floor(win)+.5))*step(.42,fract(win.x))*step(.58,fract(win.y));
    col=mix(vec3(.05,.058,.105),vec3(.032,.038,.075),j)+lit*vec3(.45,.30,.12);
   }
  }
  return col+storm*vec3(.34,.42,.68)*smoothstep(-.02,.35,alt);
 }
 bool dusk=venue==2;
 vec3 top=dusk?vec3(.09,.038,.22):vec3(.021,.044,.116);
 vec3 day=dusk?vec3(1.,.47,.29):vec3(.33,.62,.77);
 if(venue==0){
  if(!wide)return mix(haze,top,.58);
  // A broken city skyline in the open parking courts, fixed in the world.
  vec2 horizon=normalize(ray.xy);
  vec3 night=mix(vec3(.045,.04,.109),vec3(.51,.22,.39),exp(-max(0.,ray.z)*9.));
  float az=atan(horizon.x,horizon.y)*30.;
  for(int j=0;j<2;j++){
   float i=float(j),b=az*(.65+i*.38)+i*34.;
   float height=.038+noiseAt(vec2(floor(b),54.+i)*39.)*(.24-i*.118);
   if(ray.z<height){
    vec2 windows=vec2(b*5.,ray.z*76.);
    float lamp=step(.51,noiseAt(floor(windows)+.5))*step(.42,fract(windows.x))*step(.57,fract(windows.y));
    night=mix(vec3(.132,.123,.24),vec3(.069,.068,.15),i)+lamp*vec3(.32,.165,.14);
   }
  }
  return night+storm*vec3(.24,.28,.44);
 }
 vec3 sunDir=normalize(dusk?vec3(.7,-.58,.12):vec3(.96,.30,.21));
 float a=length(ray-sunDir);
 float alt=max(0.,ray.z);
 vec3 col=mix(top,day,exp(-alt*(dusk?5.:6.)));
 vec2 plane=ray.xy/(.17+alt);
 float stars=noiseAt(plane*87.);
 col+=smoothstep(.888,.965,stars)*.72*smoothstep(.025,.4,alt);
 vec2 cloud=plane*vec2(2.3,4.1);
 float mist=noiseAt(cloud)*.52+noiseAt(cloud*2.7)*.3+noiseAt(cloud*8.9)*.18;
 col+=smoothstep(.41,.76,mist)*(.26+.22*exp(-alt*8.))*(dusk?vec3(.84,.18,.28):vec3(.26,.47,.66));
 col+=day*exp(-a*9.)*.54;
 col=mix(col,dusk?vec3(1.,.86,.5):vec3(.89,.97,1.),1.-smoothstep(.043,.045,a));
 // Three receding layers anchored to the horizon, independent of camera pitch.
 vec2 ridge=normalize(ray.xy);
 for(int i=0;i<3;i++){
  float j=float(i);
  vec2 u=ridge*vec2(17.+j*6.,21.+j*6.)+j*78.;
  float z=(noiseAt(u)*.094+noiseAt(u*3.4)*.04+noiseAt(u*11.)*.024+.041)*(1.-j*.3);
  vec3 rock=mix(dusk?vec3(.42,.17,.25):vec3(.135,.31,.43),vec3(.044,.051,.108),j*.42);
  col=mix(col,rock,1.-smoothstep(z-.001,z+.001,ray.z));
 }
 return col+storm*vec3(.38,.44,.65)*smoothstep(-.02,.35,alt);
}
vec3 horizonColor(vec3 ray){
 return wide?mix(haze,sky(ray),smoothstep(-.005,.09,ray.z)):sky(ray);
}
`;
const background=common+skyline+`
uniform sampler2D mirror,street;
uniform vec4 limits;
in vec2 uv;
out vec4 frag;
vec3 surface(vec2 p,float depth,float incidence){
 // Fine aggregate, larger repairs, drainage joints and broken pools of rain.
 float stone=noiseAt(p*1.74),grit=noiseAt(p*.62);
 float wear=noiseAt(p*.094)*.56+noiseAt(p*.38)*.23+noiseAt(p*.022)*.21;
 float water=smoothstep(.4,.66,wear);
 vec2 tile=abs(fract(p/(venue==0?56.:156.))-.5);
 float seam=smoothstep(.491,.5,max(tile.x,tile.y));
 vec3 base=venue==0?vec3(.144,.142,.181):venue==1?vec3(.107,.166,.214):venue==3?vec3(.135,.12,.125):venue==4?vec3(.115,.128,.168):vec3(.25,.152,.177);
 float variation=.98+(stone-.5)*.37+(grit-.5)*.34+(wear-.5)*.54;
 if(venue==0){
  variation+=.13*noiseAt(floor(p/56.)+.5);
  variation-=seam*.37;
 }else{
  variation-=.21*seam*smoothstep(.24,.55,grit);
  variation+=.15*smoothstep(.78,.91,stone);
 }
 vec3 mark=wide?texture(street,(p-limits.xy)/limits.zw).rgb:vec3(1.,0.,0.);
 float lane=smoothstep(.32,.82,mark.r+.09*(wear-.5));
 if(wide){
  vec3 apron=venue==0?vec3(.132,.116,.172):venue==1?vec3(.119,.202,.188):venue==3?vec3(.19,.125,.105):venue==4?vec3(.125,.162,.145):vec3(.324,.184,.153);
  base=mix(apron,base,lane)*mix(.54,1.,smoothstep(.06,.26,mark.r));
  variation+=.42*(1.-lane)*(noiseAt(p*.142)-.5);
 }
 base*=variation;
 vec2 warp=vec2(grit-.5,noiseAt(p*vec2(.63,.11))-.5);
 // Waxed tiles carry broad, steady reflections. Asphalt breaks them up.
 if(venue==0){
  warp*=vec2(.51,.27);
  water=.53+(water-.5)*.44;
 }
 float wet=(venue==0?.47:venue==1?.56:venue==3?.44:venue==4?.52:.28)*mix(.56,1.,lane);
 vec4 reflection=texture(mirror,uv+warp*vec2(.008,.041)*(1.24-.73*water));
 vec3 reflected=mix(haze*1.19,reflection.rgb,reflection.a);
 float fresnel=pow(max(0.,1.-incidence),3.);
 float gloss=wet*(.24+water*.48+.41*fresnel);
 vec3 color=mix(base,reflected,gloss);
 color+=localLight(p)*(.27+.26*water);
 color+=combatLight(p,0.)*(.55+.65*water+.35*fresnel);
 color+=vec3(.22,.28,.42)*storm*(.25+.65*water);
 if(wide){
  vec3 glow=mark.g*vec3(.34,.156,.05)+mark.b*vec3(.024,.174,.276);
  color+=glow*(.64+water*.36);
 }
 for(int i=0;i<4;i++){
  vec2 q=vehicleSpace(p,i);
  float L=lamps[i].x;
  float lamp=headlights(p,0.,i);
  color+=vec3(.39,.37,.27)*lamp*(.65+.4*grit+.19*water);
  vec2 back=vec2((q.x+L+8.)/26.,(abs(q.y)-10.)/9.);
  vec3 tail=mix(vec3(.93,.033,.076),vec3(.08,.74,1.),lamps[i].w);
  float strength=1.-smoothstep(4.,70.,lamps[i].y);
  color+=tail*exp(-dot(back,back))*.44*lamps[i].z*strength*(.76+.5*stone);
  vec2 offset=max(abs(q)-vec2(L*.77,12.),0.);
  float contact=1.-smoothstep(0.,14.+lamps[i].y*.3,length(offset));
  color*=1.-(.19+.56*strength)*contact;
 }
 return mix(color,haze,wide?smoothstep(640.,2770.,depth):.88*smoothstep(335.,1260.,depth));
}
void main(){
 vec2 axis=(uv*2.-1.-lens.xy)/lens.zw;
 vec3 ray=normalize(vec3(forward*(tilt.y+axis.y*tilt.x)+vec2(-forward.y,forward.x)*axis.x,axis.y*tilt.y-tilt.x));
 float t=eye.z/max(.001,-ray.z);
 vec3 c;
 if(ray.z>-.001||t>(wide?2840.:1390.))c=horizonColor(ray);
 else c=surface(eye.xy+ray.xy*t,t,-ray.z);
 frag=vec4(c,1.);
}`;
const geomVS=common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec4 rgba;
layout(location=2) in vec3 info; // near depth or halo radius, panel layer, material
uniform float flip;
out vec3 world;
out vec4 paint;
out vec2 uvLight;
flat out vec2 attr;
void main(){
 world=pos;paint=rgba;
 attr=vec2(info.x,info.z);
 vec3 d=vec3(pos.xy,pos.z*flip)-eye;
 float a=dot(d.xy,forward),side=dot(d.xy,vec2(-forward.y,forward.x));
 float up=a*tilt.x+d.z*tilt.y,depth=a*tilt.y-d.z*tilt.x;
 gl_Position=vec4(lens.xy*depth+vec2(side,up)*lens.zw,((wide?1.0034:1.009)+clamp(info.y,-160.,32.)*.000002)*depth-12.,depth);
 uvLight=vec2(0.);
 if(info.z==3.){
  uvLight=vec2(info.y==1.||info.y==2.?1.:-1.,info.y>1.?1.:-1.);
  gl_Position.xy+=uvLight*lens.zw*info.x;
  attr.x=0.;
  gl_Position.z-=.00032*depth;
 }
}`;
const geomFS=common+skyline+`
uniform float flip,presence;
uniform sampler2D signs;
in vec3 world;
in vec4 paint;
in vec2 uvLight;
flat in vec2 attr;
out vec4 frag;
void main(){
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 float d=1./gl_FragCoord.w;
 if(d<attr.x)discard;
 float rangeXY=wide?length(world.xy-eye.xy):d;
 if(wide&&rangeXY>=2820.)discard;
 // Depth-only cutaways require the same silhouette, without lighting.
 if(presence==0.){frag=vec4(0.);return;}
 if(attr.y==3.){
  float t=max(0.,1.-length(uvLight));
  float falloff=wide?1.-smoothstep(800.,2040.,rangeXY):1.;
  frag=vec4(paint.rgb,paint.a*t*t*falloff*presence);
  return;
 }
 vec3 col=attr.y==4.?texture(signs,paint.xy).rgb:paint.rgb;
 bool lit=attr.y==2.||attr.y==4.;
 if(!lit){
  vec3 viewDir=normalize(eye-world);
  vec3 pools=localLight(world.xy);
  float light=0.;
  for(int i=0;i<4;i++)light+=headlights(world.xy,world.z,i);
  vec3 bounce=vec3(.65,.56,.41)*light+pools+combatLight(world.xy,world.z);
  vec3 side=abs(n);
  vec2 plane=side.z>max(side.x,side.y)?world.xy:side.x>side.y?world.yz:world.xz;
  if(attr.y==1.||attr.y==6.){
   // Shared environment highlights, with a darker tint and sharper
   // horizon in the glass. No world-space grain sliding across the car.
   vec3 r=reflect(-viewDir,n);
   float edge=1.-clamp(abs(dot(viewDir,n)),0.,1.);
   edge*=edge*edge;
   vec3 sky=venue==2?vec3(.95,.43,.32):venue==3?vec3(1.,.55,.26):vec3(.38,.71,1.);
   float strip=smoothstep(.90,1.,dot(r,vec3(-.37,.69,.62)));
   float horizon=1.-smoothstep(0.,.16,abs(r.z-.18));
   float sheen=smoothstep(.08,.74,r.z);
   if(attr.y==6.){
    col=col*(.70+.35*bounce)+sky*(.045+.23*sheen+.14*horizon+.46*edge)+.42*strip+.14*pools;
   }else{
    col*=.97+.22*max(0.,n.z)+bounce;
    col+=sky*(.28*edge+.075*sheen+.07*horizon)+.31*strip*strip+.09*pools;
   }
  }else if(attr.y==7.){
   col*=.87+.25*max(0.,n.z)+.55*bounce;
  }else{
   float dust=noiseAt(plane*.87);
   float mottling=noiseAt(plane*.094);
   float grime=.82+.14*dust+.12*mottling;
   col*=vec3(.97,.98,1.06)*grime+bounce;
   col+=bounce*.088;
   if(attr.y==5.){
    for(int i=0;i<4;i++){
     vec2 q=vehicleSpace(world.xy,i);
     float h=1.-smoothstep(8.,33.,abs(lamps[i].y-world.z));
     vec2 ds=max(abs(q)-vec2(lamps[i].x*.72,10.),0.);
     col*=1.-.74*h*(1.-smoothstep(0.,17.,length(ds)));
     vec2 back=vec2((q.x+lamps[i].x+9.)/21.,(abs(q.y)-10.)/10.);
     col+=vec3(.37,.035,.02)*h*exp(-dot(back,back))*lamps[i].z;
    }
   }else col*=.72+.28*smoothstep(0.,11.,world.z);
   col+=vec3(.14,.18,.28)*storm*(.4+.6*max(0.,n.z));
  }
 }else col*=1.12;
 // Use radial distance so a turn cannot brighten the edges of a block.
 // The last band converges on the exact sky behind it before culling.
 float fog=wide?smoothstep(345.,2630.,rangeXY)*(lit?.83:.97):smoothstep(145.,1100.,d)*(lit?.44:.91);
 col=mix(col,haze,fog);
 float opacity=paint.a;
 if(wide&&rangeXY>1970.){
  float fade=smoothstep(1970.,2820.,rangeXY);
  if(flip<0.)opacity*=1.-fade;
  else col=mix(col,horizonColor(normalize(world-eye)),fade);
 }
 frag=vec4(col,opacity*presence);
}`;


// Plywood signs, mountains on the screen and chevrons have inward corners.
// Project onto the widest plane and clip ears only for nonconvex outlines.
function triangulate(points){
 const n=points.length;
 if(n<5)return null;
 let x=0,y=0,z=0;
 for(let i=0;i<n;i++){
  const a=points[i],b=points[(i+1)%n];
  x+=a[1]*b[2]-b[1]*a[2];y+=a[2]*b[0]-b[2]*a[0];z+=a[0]*b[1]-b[0]*a[1];
 }
 const longest=Math.max(Math.abs(x),Math.abs(y),Math.abs(z));
 const dim=longest===Math.abs(x)?0:longest===Math.abs(y)?1:2;
 const u=(dim+1)%3,v=(dim+2)%3,dir=Math.sign([x,y,z][dim]);
 function area(i,j,k){
  const a=points[i],b=points[j],c=points[k];
  return dir*((b[u]-a[u])*(c[v]-a[v])-(b[v]-a[v])*(c[u]-a[u]));
 }
 let concave=false;
 for(let i=0;i<n;i++)if(area(i,(i+1)%n,(i+2)%n)<-.0001){concave=true;break;}
 if(!concave)return null;
 const ring=points.map((_,i)=>i),out=[];
 while(ring.length>3){
  const m=ring.length;
  for(let i=0;i<m;i++){
   const a=ring[(i+m-1)%m],b=ring[i],c=ring[(i+1)%m];
   if(area(a,b,c)<.00001)continue;
   if(ring.some(k=>k!==a&&k!==b&&k!==c&&area(a,b,k)>=0&&area(b,c,k)>=0&&area(c,a,k)>=0))continue;
   out.push(a,b,c);ring.splice(i,1);break;
  }
  if(m===ring.length)return null;
 }
 return out.concat(ring);
}
function pipeline(gl){
 const colors=new Map(),stride=10;
 function program(vertex,fragment){
  const p=gl.createProgram();
  for(const [stage,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const sh=gl.createShader(stage);gl.shaderSource(sh,source);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
   gl.attachShader(p,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u={p};
  for(const name of ['eye','forward','tilt','lens','venue','haze','car','lamps','flashPos','flashCol','storm','grain','mirror','flip','signs','wide','street','limits','presence'])u[name]=gl.getUniformLocation(p,name);
  gl.useProgram(p);gl.uniform1i(u.grain,0);gl.uniform1i(u.mirror,1);gl.uniform1i(u.signs,2);gl.uniform1i(u.street,3);gl.uniform1f(u.presence,1);
  return u;
 }
 const scene=program(geomVS,geomFS),road=program(screenVS,background);
 const grain=gl.createTexture(),bytes=new Uint8Array(256*256);
 let seed=7409;
 for(let j=0;j<bytes.length;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;bytes[j]=seed>>>24;}
 gl.bindTexture(gl.TEXTURE_2D,grain);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,bytes);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 // Small, shared mipmapped sign sheets. A sign is a perspective-correct
 // face in the world, so it can reflect on the floor and disappear behind cover.
 const signs=gl.createTexture(),panels=new Map();
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,signs);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const street=gl.createTexture();
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,street);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 function printSigns(s){
  panels.clear();
  const sheet=document.createElement('canvas'),list=root.LCRStreets.signs(s);
  // Reuse the sign atlas and its mipmaps for the six vehicle plates.
  const firstPlate=list.length;
  for(const plate of ['REWIND','HOOKED','FR33BIE','APEX','RIP-66','NO-BRK'])list.push([plate,'#181b2b','#efdfb9']);
  // Plates the player can earn. The names match LOOKS in game.js.
  for(const plate of ['ROOKIE','HUNTER','S-RANK','NIGHT','ENDLESS','LEGEND'])list.push([plate,'#181b2b',plate==='LEGEND'?'#ffcf4a':'#efdfb9']);
  const cols=4,rows=Math.max(1,Math.ceil(list.length/cols));
  sheet.width=cols*384;sheet.height=rows*96;
  const g=sheet.getContext('2d');
  g.textBaseline='middle';g.textAlign='center';
  list.forEach(([name,color,bg],i)=>{
   const x=(i%cols)*384,y=Math.floor(i/cols)*96;
   g.fillStyle=bg;g.fillRect(x,y,384,96);
   g.fillStyle=color;g.fillRect(x+7,y+8,370,2);g.fillRect(x+7,y+86,370,2);
   const plate=i>=firstPlate;
   g.shadowColor=color;g.shadowBlur=plate?0:10;
   g.font=plate?'900 76px Arial, sans-serif':'900 53px Arial, sans-serif';g.fillText(name,x+192,y+50,345);
   g.shadowBlur=0;
   panels.set(plate?i-firstPlate<6?i-firstPlate:'plate:'+name:name,[[x+3,y+4],[x+381,y+4],[x+381,y+92],[x+3,y+92]].map(([u,v])=>[u/sheet.width,v/sheet.height]));
  });
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,signs);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE1);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,street);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,root.LCRStreets.surface(s));
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE1);
 }
 const mirror=gl.createTexture(),fb=gl.createFramebuffer(),depth=gl.createRenderbuffer();
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mirror);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 let smallW=0,smallH=0;
 function size(w,h){
  canvas.width=w;canvas.height=h;
  smallW=Math.ceil(w/3);smallH=Math.ceil(h/3);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,smallW,smallH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,smallW,smallH);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,mirror,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No reflection buffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 // Keep the opaque and translucent geometry in two resizable, reusable batches.
 function batch(){
  const vao=gl.createVertexArray(),buffer=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(const [index,n,offset] of [[0,3,0],[1,4,3],[2,3,7]]){
   gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,n,gl.FLOAT,false,stride*4,offset*4);
  }
  gl.bindVertexArray(null);
  return {vao,buffer,n:0,verts:new Float32Array(stride*12288)};
 }
 const solids=batch(),glass=batch(),adds=batch(),cars=new Float32Array(16),lamps=new Float32Array(16),flashPos=new Float32Array(32),flashCol=new Float32Array(32);
 // One resident arena. Each range is a whole block or landmark. Keep the
 // original order in both passes and reuse GPU storage on a change of map.
 const blocks=batch(),glows=batch();
 let recording=false,resident=null,active=false;
 const ranges=[],fading=[];
 let lastBoard;
 // Project a conservative box for each baked block. Include billboard
 // radii and both signs of height because the mirror uses the same list.
 function bounds(a,b){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z=0,r=0;
  for(const batch of [blocks,glows]){
   const v=batch.verts;
   for(let i=(batch===blocks?a:b)*stride;i<batch.n;i+=stride){
    x0=Math.min(x0,v[i]);x1=Math.max(x1,v[i]);
    y0=Math.min(y0,v[i+1]);y1=Math.max(y1,v[i+1]);
    z=Math.max(z,Math.abs(v[i+2]));
    if(v[i+9]===3)r=Math.max(r,v[i+7]);
   }
  }
  return {mx:(x0+x1)/2,my:(y0+y1)/2,rx:(x1-x0)/2,ry:(y1-y0)/2,z,r};
 }
 function inFrame(q){
  const dx=q.mx-view.x,dy=q.my-view.y;
  const x=Math.max(0,Math.abs(dx)-q.rx),y=Math.max(0,Math.abs(dy)-q.ry);
  // Same radial limit as the fragment shader, including the fog band.
  if(x*x+y*y>2821*2821)return false;
  const a=dx*view.fx+dy*view.fy,side=dy*view.fx-dx*view.fy;
  const depth=(a+view.ax*q.rx+view.ay*q.ry)*view.cp+view.eyeDepth+view.pitch*q.z;
  const margin=view.ay*q.rx+view.ax*q.ry+q.r+2;
  return depth>0&&side<=depth*view.right+margin&&-side<=depth*view.left+margin;
 }
 const view={};
 function prepare(s,build){
  if(resident===s.mapName)return;
  printSigns(s);
  ranges.length=0;material=0;recording=true;
  for(const b of [blocks,glows]){b.n=0;b.verts??=new Float32Array(stride*12288);}
  const group=(x,y,r,emit,footprint)=>{
   const a=blocks.n/stride,b=glows.n/stride;
   emit();
   const count=blocks.n/stride-a,lights=glows.n/stride-b;
   if(count||lights)ranges.push({x,y,r,a,b,count,lights,footprint,box:bounds(a,b)});
  };
  try{build(group);}finally{recording=false;}
  for(const b of [blocks,glows]){
   gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
   if(b.n)gl.bufferData(gl.ARRAY_BUFFER,b.verts,gl.STATIC_DRAW,0,b.n);
   b.verts=null;
  }
  resident=s.mapName;
 }
 // A block that comes between the lens and the driver fades out over a few
 // frames instead of vanishing at once, and fades back in once the line of
 // sight is clear. Off-screen blocks take their new state immediately.
 function scenery(visible,obstructs,dt=1){
  active=true;
  for(const q of ranges){
   q.show=visible(q.x,q.y,q.r)&&inFrame(q.box);
   if(!q.show){q.fade=undefined;continue;}
   const clear=!(q.footprint&&obstructs(q.footprint));
   q.fade=view.reset||q.fade===undefined?+clear:clear?Math.min(1,q.fade+dt/.3):Math.max(0,q.fade-dt/.15);
   if(q.fade>0&&q.fade<1){
    q.distance=(q.box.mx-view.x)*view.fx+(q.box.my-view.y)*view.fy;
    fading.push(q);
   }
  }
  if(fading.length>1)fading.sort((a,b)=>b.distance-a.distance);
 }
 function sceneryPass(lights){
  if(!active)return;
  gl.bindVertexArray((lights?glows:blocks).vao);
  let start=0,n=0;
  for(const q of ranges){
   const size=lights?q.lights:q.count;
   if(!size)continue;
   if(q.show&&q.fade===1){
    if(!n)start=lights?q.b:q.a;
    n+=size;
   }else if(n){
    gl.drawArrays(gl.TRIANGLES,start,n);n=0;
   }
  }
  if(n)gl.drawArrays(gl.TRIANGLES,start,n);
 }
 // Blocks part-way through a fade draw after the opaque scene, so the street
 // and cars behind them show through. A depth-only pass first keeps the far
 // walls of a fading block from showing through its near walls.
 function fadePass(){
  if(!fading.length)return;
  for(const q of fading){
   if(q.count){
    gl.bindVertexArray(blocks.vao);
    gl.uniform1f(scene.presence,0);
    gl.colorMask(false,false,false,false);gl.depthMask(true);
    gl.drawArrays(gl.TRIANGLES,q.a,q.count);
    gl.colorMask(true,true,true,true);gl.depthMask(false);
   }
   gl.uniform1f(scene.presence,q.fade);
   if(q.count)gl.drawArrays(gl.TRIANGLES,q.a,q.count);
   if(q.lights){gl.bindVertexArray(glows.vao);gl.drawArrays(gl.TRIANGLES,q.b,q.lights);}
  }
  gl.uniform1f(scene.presence,1);
 }
 const fog=[[.106,.098,.172],[.149,.255,.347],[.317,.15,.215],[.25,.105,.095],[.114,.129,.212]];
 let material=0;
 function begin({ctx,w,h,f,cx,cy,F,sp,cp,cam,s,boosting,lights,storm}){
  const output=ctx.canvas;
  if(!smallW||canvas.width!==output.width||canvas.height!==output.height)size(output.width,output.height);
  if(canvas.hidden)canvas.hidden=false;
  ctx.clearRect(0,0,w+1,h+1);
  solids.n=glass.n=adds.n=material=0;active=false;fading.length=0;
  view.x=cam.x;view.y=cam.y;view.fx=F[0];view.fy=F[1];
  view.ax=Math.abs(F[0]);view.ay=Math.abs(F[1]);
  view.left=cx/f;view.right=(w-cx)/f;view.cp=cp;
  view.pitch=Math.abs(sp);view.eyeDepth=cam.z*sp;
  view.reset=lastBoard!==s;lastBoard=s;
  flashPos.fill(0);flashCol.fill(0);
  if(lights?.length)for(let i=0;i<Math.min(8,lights.length);i++){
   const L=lights[i],j=i*4;
   flashPos[j]=L.x;flashPos[j+1]=L.y;flashPos[j+2]=L.z||0;flashPos[j+3]=L.r||0;
   flashCol[j]=L.rgb[0];flashCol[j+1]=L.rgb[1];flashCol[j+2]=L.rgb[2];flashCol[j+3]=L.intensity||0;
  }
  const venue=s.arena==='suburbs'?4:s.arena==='ironworks'?3:s.arena==='drivein'?2:s.arena==='fossil'?1:0;
  for(let i=0;i<4;i++){
   const c=s.cars[i],j=i*4;
   cars[j]=c?c.x:-1e4;cars[j+1]=c?c.y:-1e4;
   cars[j+2]=Math.cos(c?.a||0);cars[j+3]=Math.sin(c?.a||0);
   lamps[j]=[29,37,33,25,35,38][c?.type]||29;
   lamps[j+1]=c?.z||0;lamps[j+2]=c?.hp>0?1:0;lamps[j+3]=i===0&&boosting?1:0;
  }
  for(const u of [road,scene]){
   gl.useProgram(u.p);gl.uniform3f(u.eye,cam.x,cam.y,cam.z);
   gl.uniform2f(u.forward,F[0],F[1]);gl.uniform2f(u.tilt,sp,cp);
   gl.uniform4f(u.lens,2*cx/w-1,1-2*cy/h,2*f/w,2*f/h);
   if(s.full)gl.uniform4f(u.limits,s.bounds.left,s.bounds.top,s.bounds.width,s.bounds.height);
   gl.uniform1i(u.venue,venue);gl.uniform1i(u.wide,s.full?1:0);gl.uniform3fv(u.haze,fog[venue]);
   gl.uniform4fv(u.car,cars);gl.uniform4fv(u.lamps,lamps);
   gl.uniform4fv(u.flashPos,flashPos);gl.uniform4fv(u.flashCol,flashCol);gl.uniform1f(u.storm,storm||0);
  }
 }
 function face(pts,color,light,opacity,bias,emissive,clip,halo=false,deck=false,additive=false){
  if(opacity<=0||pts.length<3)return;
  let rgb=colors.get(color);
  if(!rgb){
   const s=color.slice(1),int=parseInt(s.length===3?s.split('').map(x=>x+x).join(''):s,16);
   rgb=[(int>>16)/255,((int>>8)&255)/255,(int&255)/255];colors.set(color,rgb);
  }
  const b=recording?(opacity<1?glows:blocks):(additive?adds:opacity<1?glass:solids);
  let k=b.n;
  if(k+(pts.length-2)*3*stride>b.verts.length){
   const large=new Float32Array(b.verts.length*2);large.set(b.verts);b.verts=large;
  }
  const v=b.verts,red=rgb[0]*light,green=rgb[1]*light,blue=rgb[2]*light,kind=halo?3:emissive?2:deck?5:material;
  const order=triangulate(pts);
  for(let i=1;i<pts.length-1;i++)for(let j=0;j<3;j++){
   const p=pts[order?order[(i-1)*3+j]:(j?i+j-1:0)];
   v[k++]=p[0];v[k++]=p[1];v[k++]=p[2];
   v[k++]=red;v[k++]=green;v[k++]=blue;v[k++]=opacity;
   v[k++]=clip;v[k++]=halo?(j?i+j-1:0):bias;v[k++]=kind;
  }
  b.n=k;
 }
 function submit(b){
  gl.bindVertexArray(b.vao);gl.drawArrays(gl.TRIANGLES,0,b.n/stride);
 }
 function finish(){
  for(const b of [solids,glass,adds]){
   gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
   if(b.n)gl.bufferData(gl.ARRAY_BUFFER,b.verts,gl.STREAM_DRAW,0,b.n);
  }
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,smallW,smallH);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(scene.p);gl.uniform1f(scene.flip,-1);sceneryPass(false);submit(solids);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
  // Fill uncovered pixels last. Early depth rejection skips the expensive
  // road, reflection and sky shader under opaque buildings and cars.
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform1f(scene.flip,1);sceneryPass(false);submit(solids);
  gl.depthMask(false);
  gl.useProgram(road.p);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.useProgram(scene.p);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  sceneryPass(true);submit(glass);
  if(adds.n){gl.blendFunc(gl.SRC_ALPHA,gl.ONE);submit(adds);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}
  // Fade depth must never mask explosions and tracers behind a translucent wall.
  fadePass();
  gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
 }
 function panel(pts,name,clip){
  const uv=panels.get(name);
  if(!uv)return;
  const b=recording?blocks:solids,offset=b.n;
  face(pts,'#ffffff',1,1,-2,false,clip);
  for(let i=0;i<6;i++){
   const j=offset+i*stride,q=uv[[0,1,2,0,2,3][i]];
   b.verts[j+3]=q[0];b.verts[j+4]=q[1];b.verts[j+9]=4;
  }
 }
 return {begin,prepare,face,finish,panel,scenery,body(on,finish=1){material=on?finish:0;},
  add(pts,color,alpha,clip=7){face(pts,color,1,Math.min(.99,alpha),0,true,clip,false,false,true);},
  halo(pos,radius,color,alpha,additive=false){face([pos,pos,pos,pos],color,1,Math.min(.99,alpha),0,false,radius,true,false,additive);}
 };
}
let renderer,lost=false;
const redraw=()=>root.dispatchEvent(new Event('lcr-redraw'));
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault();lost=true;renderer=null;canvas.hidden=true;redraw();
});
canvas.addEventListener('webglcontextrestored',()=>{lost=false;renderer=null;redraw();});
// Map selection and context restoration use the same preparation path.
// A normal frame just reuses the selected map's buffers and textures.
function ready(s,build,frame){
 if(lost)return null;
 try{
  if(!renderer){
   const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true});
   if(!gl){lost=true;return null;}
   renderer=pipeline(gl);
  }
  if(s.full)renderer.prepare(s,group=>build(s,renderer,group));
  if(frame)renderer.begin(frame);
  return renderer;
 }catch(e){
  lost=true;canvas.hidden=true;
  console.warn('Canvas graphics enabled.',e.message);
  return null;
 }
}
root.LCRRoad={
 prepare(s,build){ready(s,build);},
 begin(options,build){return ready(options.s,build,options);}
};
})(window);
