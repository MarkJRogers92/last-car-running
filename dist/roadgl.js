// Optional WebGL 2 path. Shares geometry, lens, cutaways and the HUD with
// scene3d.js. The simulation never depends on the renderer or the GPU clock.
(function(root){
'use strict';
if(!root.WebGL2RenderingContext)return;
const canvas=document.getElementById('road');
if(!canvas||!root.LCRSky)return;
const common=`#version 300 es
precision highp float;
precision highp int;
precision mediump sampler2DArray;
uniform vec3 eye;
uniform vec2 forward,tilt;
uniform vec4 lens;  // clip-space principal point, 2f / viewport
uniform bool wide;
uniform int venue;  // mall, park, drive-in, ironworks, suburbs, pier, airport
uniform vec3 haze;
uniform int carCount;
uniform vec4 car[12],lamps[12]; // position, direction / half-length, height, alive, boost
uniform vec4 optics[12]; // lamp spacing, mounting height, track width, failed-side bit mask
uniform vec2 pose[12]; // how much the car rises along its nose and to its side
uniform vec4 flashPos[8],flashCol[8]; // xyz, radius; rgb, intensity
uniform float storm,time,dim;
uniform vec4 weather; // wetness, rain, fog, storm
uniform vec3 boostCol[12];
uniform float studio; // 1 in the garage, where the car stands on a lit turntable
uniform vec3 axleLine; // rear, front, half track of the car on display
uniform vec3 day; // 1 while the sun is up, and how far a shadow falls each way for its height
uniform sampler2D grain;
// Clean daylight lets you see further before the air closes in.
float airy(float fog){return mix(fog,fog*fog,day.x);}
// Paint mixed to show up at night is too white for the sun. Hold back the palest.
vec3 sunlit(vec3 c){return c*(1.-.40*day.x*smoothstep(.36,.90,dot(c,vec3(.30,.59,.11))));}
// The street behind the turntable keeps its colours but gives up the stage.
float houseLights(vec2 p){return studio>0.?mix(1.,mix(1.,.66,smoothstep(74.,250.,distance(p,car[0].xy))),studio):1.;}
// Bring strong light down as one colour. Squeezing red, green and blue on their
// own is what used to turn an orange blast white.
vec3 tame(vec3 c,float k){return c/(1.+max(c.r,max(c.g,c.b))*k);}
// One explosion or one pair of headlights keeps its full strength. Where many
// overlap, the total levels off instead of bleaching everything beneath it.
float ceiling(float v,float knee,float room){return v<=knee?1.:(knee+room*(1.-exp(-(v-knee)/room)))/v;}
vec3 combatLight(vec2 p,float z){
 vec3 sum=vec3(0.);
 for(int i=0;i<8;i++){
  float r=flashPos[i].w;
  if(r<=0.)break;
  float t=max(0.,1.-length(vec3(p,z)-flashPos[i].xyz)/r);
  sum+=flashCol[i].rgb*flashCol[i].a*t*t;
 }
 return sum*(ceiling(max(sum.r,max(sum.g,sum.b)),1.30,.40));
}
// The same lights on a surface that faces somewhere. The near side catches the
// blast, the far side keeps its own shade, so a car stays a car beside a fire.
vec3 combatLit(vec3 p,vec3 n){
 vec3 sum=vec3(0.);
 for(int i=0;i<8;i++){
  float r=flashPos[i].w;
  if(r<=0.)break;
  vec3 to=flashPos[i].xyz+vec3(0.,0.,12.)-p;
  float d=length(to),t=max(0.,1.-d/r);
  if(t<=0.)continue;
  float near=smoothstep(10.,60.,d);
  sum+=flashCol[i].rgb*flashCol[i].a*t*t*mix(.8,.16+1.08*max(0.,.22+.78*dot(n,to/max(d,1.))),near);
 }
 return sum*(ceiling(max(sum.r,max(sum.g,sum.b)),1.30,.40));
}
float noiseAt(vec2 p){return texture(grain,p/256.).r;}
// The same noise with rounded crests, for ripples that must not look folded.
float rippleAt(vec2 p){vec2 i=floor(p),f=p-i;return texture(grain,(i+f*f*(3.-2.*f))/256.).r;}
// Surface textures: slope, relief and tone of one material per layer. World
// up is the top of each picture. The fine flag stays 0 until they have loaded.
uniform sampler2DArray detail;
uniform float fine,span[12];
vec4 detailAt(vec2 p,int layer){return fine>0.?texture(detail,vec3(p.x,-p.y,0.)/span[layer]+vec3(0.,0.,layer)):vec4(.5);}

vec2 vehicleSpace(vec2 p,int i){
 vec2 d=p-car[i].xy;
 return vec2(dot(car[i].zw,d),dot(vec2(-car[i].w,car[i].z),d));
}
// Heights are taken from the plane a car stands on, so its beam lies along the
// hill it is climbing, and its shadow and tail lamps on the hill behind it.
float alongside(vec2 q,float z,int i){return z-dot(q,pose[i]);}
float castBeam(vec2 q,float z,int i){
 float x=q.x-lamps[i].x;
 if(x< -6.||x>455.||lamps[i].z==0.)return 0.;
 vec4 kit=optics[i];
 // Each side of the car is lit by the lamp on it. When that one is broken, the
 // other spills across the middle and fades, so the light has no hard edge.
 float mask=mod(floor(kit.w),4.);
 if(mask>2.5)return 0.;
 float broken=q.y<0.?mod(mask,2.):mod(floor(mask/2.),2.);
 float lamp=mix(1.,-1.,broken);
 if(kit.x>0.){
  // Cut off at the bonnet, then fan to a pair of broad overlapping pools.
  // Reject most fragments before evaluating the luminous hot spot.
  float high=step(4.,kit.w);
  float end=mix(339.,455.,high);
  if(x< -4.||x>end||abs(q.y)>37.+.36*x)return 0.;
  float reach=smoothstep(-4.,24.,x)*(1.-smoothstep(82.,end,x));
  float height=z-lamps[i].y-kit.y+x*.058;
  float cutoff=1.-smoothstep(3.,17.+x*.058,height);
  float u=(abs(q.y)-lamp*(kit.x+.034*x))/(6.3+.222*x);
  float cone=.87*exp(-u*u*1.78)+.32*exp(-u*u*.52);
  float beam=min(1.14,cone)*reach*cutoff*(1.-smoothstep(22.,68.,-height))*lamps[i].z;
  return beam*(1.+.26*high);
 }
 float high=step(4.,optics[i].w),end=mix(285.,395.,high);
 if(x>end)return 0.;
 float width=11.+max(0.,x)*mix(.23,.30,high);
 float across=(abs(q.y)-lamp*9.)/width;
 float beam=exp(-across*across*2.1)*smoothstep(-6.,34.,x)*(1.-smoothstep(10.,end,x));
 return beam*lamps[i].z*(1.-smoothstep(6.,68.,abs(z-lamps[i].y)))*(1.+.26*high);
}
float headlights(vec2 p,float z,int i){vec2 q=vehicleSpace(p,i);return castBeam(q,alongside(q,z,i),i);}
vec3 lightPool(vec2 p,vec2 xy,vec3 tint,float size){
 vec2 d=(p-xy)/size;
 float t=max(0.,1.-dot(d,d));
 return tint*t*t;
}
vec3 localLight(vec2 p){
 if(day.x>0.)return vec3(0.);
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
 if(venue==5)return lightPool(p,vec2(2300,1050),vec3(.09,.40,.36),550.)+
  lightPool(p,vec2(-700,-650),vec3(.44,.10,.18),380.)+
  lightPool(p,vec2(1700,2460),vec3(.08,.30,.34),350.)+
  lightPool(p,vec2(-1300,2640),vec3(.35,.14,.08),300.)+
  lightPool(p,vec2(3450,2640),vec3(.26,.09,.24),300.);
 if(venue==6)return lightPool(p,vec2(-700,440),vec3(.40,.27,.12),420.)+
  lightPool(p,vec2(1270,440),vec3(.40,.27,.12),420.)+
  lightPool(p,vec2(-2450,1120),vec3(.34,.22,.10),330.)+
  lightPool(p,vec2(3320,-190),vec3(.08,.30,.28),330.);
 if(venue==4)return lightPool(p,vec2(-1900,465),vec3(.34,.22,.09),310.)+
  lightPool(p,vec2(650,465),vec3(.38,.20,.08),290.)+
  lightPool(p,vec2(2550,-1550),vec3(.12,.28,.36),340.);
 return lightPool(p,vec2(920,465),vec3(.42,.105,.05),420.)+
  lightPool(p,vec2(395,390),vec3(.23,.06,.1),230.);
}
`;
// Everything that lights or shades the open road, in one place. `glow` holds
// flashes, tail lamps and street pools, with the cars' shadows in alpha.
// `beam` holds headlight strength and direction, so the grain can catch it.
const beneath=`
// One car's shadow and tail lamps on the surface under it. `+'`here`'+` is how high
// that surface is, measured along the slope the car stands on.
void beneath(vec2 p,vec2 q,float here,int i,inout vec4 glow){
 float L=lamps[i].x;
 if(day.x>0.){
  // By day it is the sun's shadow. It has an edge, falls the way every other
  // shadow does, and slides out from under a car that leaves the ground.
  if(abs(q.x)>L+95.||abs(q.y)>105.)return;
  float high=max(0.,lamps[i].y-here),gap=1e3;
  vec2 way=vec2(dot(car[i].zw,day.yz),dot(vec2(-car[i].w,car[i].z),day.yz)),size=vec2(L*.92,11.5);
  for(int k=0;k<4;k++)gap=min(gap,length(max(abs(q+way*(high+float(k)*6.))-(k>1?size*vec2(.52,.88):size),0.)));
  glow.a*=1.-.60*day.x*(1.-smoothstep(0.,2.6+high*.12,gap));
  float under=1.-smoothstep(0.,11.,length(max(abs(q)-vec2(L*.80,8.),0.)));
  glow.a*=1.-.52*under*(1.-smoothstep(2.,26.,high));
  return;
 }
 if(q.x>L+25.||q.x< -L-128.||abs(q.y)>76.)return;
 float track=optics[i].z;
 vec2 back=vec2((q.x+L+8.)/26.,(abs(q.y)-10.)/9.);
 vec3 tail=mix(vec3(.93,.033,.076),boostCol[i],lamps[i].w);
 float over=max(0.,lamps[i].y-here),strength=1.-smoothstep(4.,70.,over);
 glow.rgb+=tail*exp(-dot(back,back))*.60*lamps[i].z*strength;
 vec2 offset=vec2(.52,.28)*clamp(14.+over*.32,12.,42.);
 vec2 projected=vehicleSpace(p+offset,i);
 vec2 shadow=max(abs(projected)-vec2(L*.76,12.),0.);
 float contact=1.-smoothstep(0.,14.+over*.3,length(shadow));
 glow.a*=1.-(.19+.56*strength)*contact;
 if(track>0.&&strength>0.){
  // Wheel contact stays dense inside the softer shadow of the chassis.
  vec2 tyre=(abs(q)-vec2(L*.63,track))/vec2(10.,5.2);
  glow.a*=1.-.49*strength*max(0.,1.-dot(tyre,tyre)*.52);
  vec2 trail=vec2((q.x+L+23.)/45.,(abs(q.y)-track*.82)/4.5);
  glow.rgb+=tail*max(0.,1.-dot(trail,trail))*.20*strength*lamps[i].z;
 }
}
`;
const groundLight=beneath+`
void groundLight(vec2 p,float z,out vec4 glow,out vec4 beam){
 vec3 cl=combatLight(p,z);
vec3 groundGlow=tame(cl,.95)+localLight(p)*.52*(1.-dim);
 glow=vec4(groundGlow,1.);beam=vec4(0.);
 for(int i=0;i<carCount;i++){
  vec2 q=vehicleSpace(p,i);
  if(abs(q.x)>500.||abs(q.y)>210.)continue;
  float here=alongside(q,z,i),lamp=castBeam(q,here,i);
  beam+=vec4(lamp,lamp*car[i].zw,0.);
  beneath(p,q,here,i,glow);
 }
 beam*=ceiling(beam.x,1.14,.3);
}
`;
const lightFS=common+groundLight+`
in vec2 uv;
layout(location=0) out vec4 glow;
layout(location=1) out vec4 beam;
void main(){
 vec2 axis=(uv*2.-1.-lens.xy)/lens.zw;
 vec3 ray=vec3(forward*(tilt.y+axis.y*tilt.x)+vec2(-forward.y,forward.x)*axis.x,axis.y*tilt.y-tilt.x);
 glow=vec4(0.,0.,0.,1.);beam=vec4(0.);
 if(ray.z<0.)groundLight(eye.xy+ray.xy*min(eye.z/max(1e-4,-ray.z),4000.),0.,glow,beam);
}`;
// The same light where the ground is a hill.
const hillLightFS=common+groundLight+`
in vec3 spot;
layout(location=0) out vec4 glow;
layout(location=1) out vec4 beam;
void main(){groundLight(spot.xy,spot.z,glow,beam);}`;
const screenVS=`#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(2.*uv-1.,1.,1.);
}`;
// Project from the venue's sun or moon onto the ground plane. The same
// transform writes the map and tests every receiver, including elevated roads.
const lightSpace=`
uniform vec4 limits;
uniform vec3 keyDir;
vec3 keyWay(){return normalize(keyDir);}
vec3 projected(vec3 p){
 vec3 key=keyWay();
 return vec3((p.xy-p.z*(key.xy/key.z)-limits.xy)/limits.zw,1.-(p.z+32.)/1024.);
}
`;
const castVS=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 pos;
`+lightSpace+`
void main(){gl_Position=vec4(projected(pos)*2.-1.,1.);}
`;
const castFS=`#version 300 es
precision highp float;
void main(){}
`;
// What the models throw into the close picture. Leaves let the sun through
// where their sheet is open, with the same correction for distance as on screen.
const sowVS=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 pos;
layout(location=1) in vec2 corner;
layout(location=3) in vec4 place;
layout(location=4) in vec4 turn;
uniform float unit;
out vec2 uv;
`+lightSpace+`
void main(){
 vec3 v=pos*(unit*place.w);
 uv=corner;
 gl_Position=vec4(projected(place.xyz+v+2.*cross(turn.xyz,cross(turn.xyz,v)+turn.w*v))*2.-1.,1.);
}
`;
const sowFS=`#version 300 es
precision highp float;
uniform sampler2D skin;
uniform float finishKind;
in vec2 uv;
void main(){
 if(finishKind<2.5)return;
 vec2 texel=uv*vec2(textureSize(skin,0)),du=dFdx(texel),dv=dFdy(texel);
 if((texture(skin,uv).a-.1)/.9*(1.+.17*clamp(.5*log2(max(dot(du,du),dot(dv,dv))),0.,5.))<.5)discard;
}
`;
// The close picture is a square this wide, its middle held to a grid so it is
// only drawn again after a stretch of road. It reaches further ahead than behind.
const SPAN=2560,STEP=160,AHEAD=520;
// Plain colors of each venue's ground: road, verge, bare earth, steep rock and
// paving. The hills and their reflections share them.
const inks=`
// These are mixed for lamps and moonlight. By day asphalt is only sun-bleached,
// grass is a warmer green, and the mall's paving loses most of its violet.
vec3 roadInk(){if(day.x>0.)return venue==2?vec3(.196,.180,.176):venue==3?vec3(.158,.152,.150):venue==6?vec3(.214,.212,.212):vec3(.158,.158,.166);return venue==0?vec3(.150,.140,.190):venue==1?vec3(.112,.160,.196):venue==3?vec3(.142,.118,.118):venue==6?vec3(.128,.136,.158):venue==4?vec3(.118,.128,.166):venue==5?vec3(.135,.125,.158):vec3(.235,.148,.172);}
vec3 vergeInk(){if(day.x>0.){if(venue==0)return vec3(.146,.138,.160);if(venue==1)return vec3(.122,.172,.084);if(venue==4)return vec3(.108,.164,.078);}return venue==0?vec3(.118,.104,.158):venue==1?vec3(.096,.190,.150):venue==3?vec3(.185,.120,.098):venue==6?vec3(.128,.158,.108):venue==4?vec3(.088,.150,.118):venue==5?vec3(.176,.142,.153):vec3(.330,.176,.130);}
vec3 earthInk(){return venue==1?vec3(.225,.205,.165):venue==2?vec3(.40,.235,.17):venue==3?vec3(.125,.088,.078):venue==4?vec3(.165,.150,.135):venue==6?vec3(.190,.165,.125):vec3(.16,.14,.15);}
vec3 rockInk(){return venue==2?vec3(.455,.235,.165):venue==3?vec3(.172,.128,.120):venue==4?vec3(.215,.210,.222):vec3(.262,.250,.232);}
vec3 slabInk(){if(day.x>0.&&venue==0)return vec3(.248,.236,.262);return venue==0?vec3(.232,.205,.268):venue==1?vec3(.225,.235,.212):venue==2?vec3(.420,.285,.235):venue==3?vec3(.255,.190,.168):venue==4?vec3(.245,.252,.285):venue==6?vec3(.262,.258,.252):vec3(.238,.226,.250);}
`;
const skyline=inks+root.LCRSky.air+lightSpace+`
uniform vec3 keyCol,skyFill,groundTint,warmCol,sheenCol;
uniform vec4 cloudCol;
uniform float snow;
// Fresh snow at night. How much of it lies here is up to each surface.
const vec3 fresh=vec3(.520,.590,.720);
uniform highp sampler2DShadow shadeMap;
uniform sampler2D spillMap;
vec4 district(vec2 p){
 if(!wide)return vec4(0.);
 vec2 uv=(p-limits.xy)/limits.zw;
 return textureLod(spillMap,uv,0.)*vec4(vec3(1.-day.x),1.);
}
// By day the picture is two squares, one above the other: the whole arena, then
// what stands near the lens. umbra holds the middle of the second, as it was
// drawn and as it would be now, and umbraOn is 1 while there is one.
uniform vec4 umbra;
uniform float umbraOn;
float sunThrough(vec3 uv,vec2 px){
 return .25*(texture(shadeMap,uv+vec3(px.x,px.y,0.))+texture(shadeMap,uv+vec3(-px.x,px.y,0.))
            +texture(shadeMap,uv+vec3(px.x,-px.y,0.))+texture(shadeMap,uv-vec3(px,0.)));
}
// slack is how much higher than p a nearby thing must be to shade it.
float daylight(vec3 p,float dist,float slack){
 if(!wide||dist>1740.)return 1.;
 vec3 uv=projected(p);
 float sun=1.;
 vec2 px=.73/vec2(textureSize(shadeMap,0));
 if(min(uv.x,uv.y)>=0.&&max(uv.x,uv.y)<=1.){
  // Offset toward the light, enough to leave the casting wall free of acne.
  sun=sunThrough(vec3(uv.x,umbraOn>0.?min(uv.y*.5,.5-2.*px.y):uv.y,uv.z-.0068),px);
 }
 if(umbraOn>0.){
  vec2 q=uv.xy*limits.zw+limits.xy,far=abs(q-umbra.zw),at=(q-umbra.xy)/${SPAN}.+.5;
  float rim=smoothstep(900.,1180.,max(far.x,far.y));
  if(rim<1.)sun=min(sun,mix(sunThrough(vec3(at.x,at.y*.5+.5,uv.z-slack/1024.),px),1.,rim));
 }
 return mix(sun,1.,smoothstep(850.,1740.,dist));
}
uniform sampler2D dome;
vec3 skyAt(vec3 ray,float blur){
 vec3 col=textureLod(dome,domeUV(ray),blur).rgb;
 // The flash already used for the road and cars has a visible source.
 // Fix the discharge in the same direction for its entire double pulse.
 if(storm<=0.)return col;
 vec3 bolt=venue==2||venue==3?vec3(.45,.26,.20):vec3(.32,.38,.62);
 float z=ray.z,fan=0.;
 if(z>.118&&z<.78&&venue!=3){
  vec2 side=venue==5?vec2(-.292,.956):venue==6?vec2(.52,.854):venue==1?vec2(.38,.925):vec2(.45,.893);
  float u=dot(side,ray.xy);
  float kink=abs(fract(z*8.5)-.5)*.051+abs(fract(z*26.)-.5)*.023+sin(z*275.)*.0029;
  float dx=u+.15*(z-.36)+kink-.018;
  float fork=u-.42*(z-.405)-kink*.67;
  float arc=exp(-abs(dx)*370.)+.5*exp(-abs(fork)*490.)*smoothstep(.225,.34,z)*(1.-smoothstep(.38,.41,z));
  fan=(arc*2.3+.43*exp(-abs(dx)*13.))*smoothstep(.12,.27,z)*(1.-smoothstep(.48,.78,z));
 }
 return col*(1.+storm*.68)+storm*bolt*(.78*smoothstep(-.02,.35,z)+fan/(1.+blur*blur));
}
vec3 horizonColor(vec3 ray){
 // The compact mall is indoors.
 if(!wide&&venue==0)return mix(haze,vec3(.021,.044,.116),.58);
 vec3 col=skyAt(ray,0.);
 if(wide&&ray.z>.085){
  // A thin, wind-driven layer over the baked sky. Project above the
  // skyline so the towers, moon and stars keep their bearings.
  vec2 clouds=ray.xy/(ray.z+.24);
  vec2 wind=vec2(.16,-.059)*time;
  float drift=rippleAt(clouds*vec2(3.3,5.7)-wind);
  float wisps=rippleAt(clouds*vec2(7.8,12.1)-wind*1.7+drift*1.7+17.);
  float band=smoothstep(.085,.26,ray.z)*(1.-smoothstep(.57,.88,ray.z));
  float hazeLayer=smoothstep(.39,.78,.66*drift+.34*wisps)*band;
  if(venue==1&&hour==0){
   float ribbons=smoothstep(.018,.16,col.g-col.r)*band;
   col+=vec3(.012,.119,.067)*ribbons*(drift+wisps-.86);
  }else{
   col=mix(col,cloudCol.rgb,hazeLayer*cloudCol.a);
  }
 }
 return col;
}
vec3 keyTint(){return keyCol;}
// Warm and cool lamp light, from the same map that paints it on the road.
vec3 lampLight(sampler2D map,vec2 at){if(day.x>0.)return vec3(0.);vec2 q=texture(map,at).gb;return q.x*vec3(.95,.52,.20)+q.y*vec3(.14,.62,.95);}
`;
// Roads, for the ground and for everything raised above it.
const roadwork=`
// What the road is made of: tiles in the mall, old tarmac in the forest and a
// surface of its own in every other arena. The numbers are texture layers.
int roadSkin(){return venue==0?1:venue==1?0:venue==2?9:venue==4?10:venue==5?11:8;}
// The same material without its repeat: two looks at it from places picked by
// slow noise, one fading into the other.
vec4 looseAt(vec2 p,int layer){
 if(fine==0.)return vec4(.5);
 float k=noiseAt(p*.0067+3.)*9.,i=floor(k),f=k-i;vec2 q=vec2(p.x,-p.y)/span[layer],a=dFdx(q),b=dFdy(q);
 vec4 one=textureGrad(detail,vec3(q+vec2(.37,.71)*i,layer),a,b),two=textureGrad(detail,vec3(q+vec2(.37,.71)*(i+1.),layer),a,b);
 return mix(one,two,smoothstep(.25,.75,f));
}
vec4 roadAt(vec2 p,int layer){return layer==0||layer==9?looseAt(p,layer):detailAt(p,layer);}
// Distance to a crack, in world units. It wanders, and heals over in places.
float broken(vec2 p,float pitch){return noiseAt(p*pitch)*.80+noiseAt(p*pitch*4.7+19.)*.20;}
float seamAt(vec2 p,float pitch){
 float n=broken(p,pitch),e=2.;
 vec2 g=vec2(broken(p+vec2(e,0.),pitch),broken(p+vec2(0.,e),pitch))-n;
 return abs(n-.5)/max(length(g)/e,pitch*.45)+2.6*smoothstep(.42,.55,noiseAt(p*.0105+61.));
}
// How each arena wears its road. The run is 0 at the kerb and 1 on the centre
// line. The coat comes back as x, loose cover that hides the grain and soaks
// up water, and y, oil or tar that shines.
vec3 roadWear(vec3 base,vec2 p,float run,vec4 skin,float wear,float grit,float depth,out vec2 coat){
 coat=vec2(0.);
 if(venue==0)return base;
 float near=clamp(1.3-depth/1100.,0.,1.),soft=.35+depth*.0024,edge=1.-smoothstep(0.,.46,run);
 vec2 lines=vec2(run-.40,run-.68)/.085;
 float tread=(exp(-lines.x*lines.x)+exp(-lines.y*lines.y))*(.45+1.1*wear);
 if(venue==1){
  // Mud washes in from the verge, and moss takes the edges, the crown and
  // the low places where no tyre goes.
  float mud=smoothstep(.40,.74,edge*.66+.52*wear+.20*(grit-.5)-.16*tread);
  float moss=smoothstep(.50,.74,noiseAt(p*.031+50.)*.56+.34*edge+.20*smoothstep(.80,1.,run)+.36*(.5-skin.b)*fine-.22*tread);
  base*=1.-.10*tread;
  base=mix(base,vec3(.150,.112,.076)*(.80+.5*grit),mud*.86);
  base=mix(base,vec3(.098,.142,.052)*(.7+.7*grit),moss*.72*(1.-.4*mud));
  coat.x=max(mud*.55,moss*.6);
 }else if(venue==2){
  // Sand blows over from one side. Tyres sweep it off their own two lines.
  vec2 w=vec2(dot(p,vec2(.94,.34)),dot(p,vec2(-.34,.94)));
  float drift=noiseAt(w*vec2(.0058,.027))*.62+noiseAt(w*vec2(.019,.083))*.38;
  float sand=smoothstep(.50,.80,drift*.80+.44*edge-.17*tread+.24*(.5-skin.b)*fine);
  float crack=(1.-smoothstep(.35,.55+soft,seamAt(p,.0125)))*near;
  base*=1.-.13*tread;base*=1.-.50*crack;
  base=mix(base,earthInk()*(.94+.18*noiseAt(w*vec2(.045,.42))),sand*.84);
  coat.x=sand;
 }else if(venue==3||venue==6){
  // Poured plates. Each has its own shade, and tar in the joint round it.
  float size=venue==3?112.:150.;
  vec2 q=p/size,cell=floor(q),side=(.5-abs(fract(q)-.5))*size;
  float own=noiseAt(cell*5.3+.5),odd=noiseAt(cell*3.1+17.5);
  float joint=min(side.x,side.y)+(grit-.5)*(venue==3?1.1:.5);
  base*=1.+(own-.5)*(venue==3?.50:.26)*near;
  base*=1.-(venue==3?.54:.46)*near*(1.-smoothstep(.75,.75+soft,joint));
  if(venue==3){
   if(odd>.52){
    float turn=own*19.,line=abs(dot(fract(q)-.5,vec2(cos(turn),sin(turn)))*size+(noiseAt(p*.075)-.5)*30.);
    base*=1.-.52*near*(1.-smoothstep(.4,.6+soft,line));
   }
   float oil=smoothstep(.60,.72,noiseAt(p*.034+31.)*.84+.12*noiseAt(p*.19)+.05*tread);
   base=mix(base,vec3(.176,.098,.064),.34*smoothstep(.58,.82,noiseAt(p*.0125+77.)));
   base*=1.-.16*tread;base*=1.-.52*oil;
   coat.y=oil;
  }else{
   // Rubber, laid down in thin lines the way the traffic runs.
   float d=run*104.,line=noiseAt(vec2(d*.36,3.5))*.62+noiseAt(vec2(d*1.05,9.5))*.38;
   float laid=smoothstep(.10,.34,run)*smoothstep(.38,.74,noiseAt(p*.0046+5.)+.10*(wear-.5));
   base*=1.-.54*laid*smoothstep(.47,.74,line+.12*(grit-.5));
  }
 }else if(venue==4){
  // Dug up and filled again, piece by piece, and the cracks run with tar.
  vec2 room=vec2(214.,168.),q=p/room,cell=floor(q);
  float a=noiseAt(cell*7.1+.5),b=noiseAt(cell*4.3+23.5),c=noiseAt(cell*9.7+51.5);
  if(a>.44){
   vec2 at=abs((fract(q)-.5)*room-(vec2(b,c)-.5)*76.)-vec2(26.+44.*c,17.+36.*b);
   float rim=max(at.x,at.y)+(grit-.5)*1.4,fill=1.-smoothstep(-.3,.3+soft,rim);
   base*=mix(1.,b>.5?.70:1.27,fill);
   float tar=(1.-smoothstep(.7,.8+soft,abs(rim)))*near;
   base*=1.-.48*tar;coat.y=tar*.6;
  }
  float tar=(1.-smoothstep(.55,.70+soft,seamAt(p,.0088)))*near;
  base*=1.-.07*tread;base*=1.-.46*tar;coat.y=max(coat.y,tar);
 }else{
  // Sea air leaves salt on the stones, except where they are driven clean.
  float salt=smoothstep(.50,.80,noiseAt(p*.0135+9.)*.62+noiseAt(p*.071)*.30+.26*edge-.10*tread);
  base*=mix(vec3(1.09,1.,.90),vec3(.92,1.,1.07),smoothstep(.3,.7,noiseAt(p*.024+40.)));
  base*=1.-.20*tread;
  base=mix(base,base*.5+vec3(.215,.212,.206),salt*.58);
  coat.x=salt*.45;
 }
 return base;
}
`;
// The ground, written once. `baked` is the flat sheet behind everything, with
// its light worked out beforehand. `hill` is the surface of real hills: `spot`
// is the point on it and `lean` how steeply it climbs each way.
const background=(baked,hill=false)=>common+skyline+roadwork+(baked?'uniform sampler2D glowMap,beamMap;':groundLight)+`
uniform sampler2D mirror,street,plan;
${hill?'uniform float flip;in vec3 spot;in vec2 lean;in vec4 clip;vec2 uv;':'in vec2 uv;'}
out vec4 frag;
vec3 surface(vec2 p,float depth,vec3 ray){
 ${hill?'vec3 upward=normalize(vec3(-lean,1.));float climb=length(lean),incidence=max(.03,mix(-dot(ray,upward),-ray.z,.45));':'float incidence=-ray.z;'}
 // Roads and verges are real materials. Broad noise breaks up the repeat and
 // decides where rain has collected; low stones flood first.
 float grit=noiseAt(p*.62),wear=noiseAt(p*.094)*.50+noiseAt(p*.031)*.28+noiseAt(p*.0117)*.22;
 vec4 mark=wide?texture(street,(p-limits.xy)/limits.zw):vec4(1.,0.,0.,.55);
 float lane=smoothstep(.32,.82,mark.r+.09*(wear-.5));
 // Paving, car parks and worn earth, cut to a clean edge from a small map.
 vec4 pavement=wide?texture(plan,(p-limits.xy)/limits.zw):vec4(0.,0.,0.,1.);
 vec3 plot=pavement.rgb;
 float blur=clamp(depth*.0004,.06,.4),yard=smoothstep(.5-blur,.5+blur,plot.g);
 float pave=smoothstep(.5-blur,.5+blur,plot.r)*(1.-yard),dirt=smoothstep(.16,.62,plot.b+.42*(wear-.5)+.16*(grit-.5))*(1.-max(pave,yard));
 if(wide)lane=max(lane*(1.-pave),yard);
 // Timber and open water have a grain of their own further down.
 bool planks=venue==5&&(p.y>=1060.||(p.y>=618.&&lane<.5));
 int road=venue==0&&yard>=.5||planks?0:roadSkin(),verge=pave>.5||venue==0||venue==3?2:7;
 vec4 skin=roadAt(p,road);
 if(wide&&lane<1.)skin=mix(detailAt(p,verge),skin,lane);
 float soak=venue==0?.10:venue==2?-.05:.02;
 float water=smoothstep(.44-weather.x*.22,.62-weather.x*.22,wear+soak+(.5-skin.b)*.22*fine);
 ${hill?`// Water does not stand on a slope. It runs down in thin streams, which
 // follow whichever way is steeper, and joins the puddles at the bottom.
 float steep=smoothstep(.04,.20,climb),streams=0.;
 if(steep>0.){
  vec2 fall=abs(lean)/max(1e-4,abs(lean.x)+abs(lean.y)),go=sign(lean)*time;
  float across=smoothstep(.35,.65,fall.x),near=1.-smoothstep(160.,760.,depth);
  float sheet=mix(noiseAt(p*vec2(.061,.0083)+vec2(0.,go.y*.11)),noiseAt(p*vec2(.0083,.061)+vec2(go.x*.11,0.)),across);
  float thread=mix(noiseAt(p*vec2(.29,.017)+vec2(0.,go.y*.31)),noiseAt(p*vec2(.017,.29)+vec2(go.x*.31,0.)),across);
  float stream=.5+(sheet-.5)*.95+(thread-.5)*.62*near;
  streams=steep*mix(.22,.88,smoothstep(.36,.74,stream))*smoothstep(.05,.45,weather.x+(venue==2?0.:.22))*(1.-smoothstep(.40,.62,climb))*mix(.30,1.,lane);
  water=water*(1.-steep)+streams;
 }`:''}
 // Under a dry sun nothing stands on the road unless it has really rained.
 float damp=mix(1.,smoothstep(.18,.66,weather.x),day.x);
 water*=damp;
 vec3 base=roadInk();vec2 coat=vec2(0.);
 if(!wide)base=roadWear(base,p,mark.a,skin,wear,grit,depth,coat);
 if(wide){
  vec3 apron=vergeInk();
  apron=mix(apron,earthInk(),dirt*.72*(1.-lane));
  ${hill?`// Grass lets go of the steepest banks. The stone under it lies in layers.
  float crag=smoothstep(.29,.40,climb+.15*(wear-.5)+.09*(grit-.5));
  float layer=noiseAt(vec2(spot.z*.30+wear*2.4,dot(p,vec2(.013,-.011))));
  apron=mix(apron,rockInk()*(.60+.72*layer),crag*.88);`:''}
  if(yard>0.)base=mix(base,venue==2?(day.x>0.?vec3(.205,.182,.170):vec3(.250,.165,.180)):venue==6?vec3(.205,.208,.214):vec3(.128,.126,.150),yard);
  if(lane>0.&&!planks)base=roadWear(base,p,max(mark.a,.55*yard),skin,wear,grit,depth,coat);
  coat*=lane;
  if(pave>0.){
   // Slabs laid in courses, with a band of darker stone every sixth row.
   float size=venue==0?30.:venue==4?34.:26.;
   vec2 q=p/size;q.x+=venue==0?0.:.5*mod(floor(q.y),2.);
   vec2 cell=floor(q),side=(.5-abs(fract(q)-.5))*size;
   float tone=noiseAt(cell*3.7+.5),far=clamp(1.25-depth/950.,0.,1.),soft=.35+depth*.0024;
   vec3 slab=slabInk();
   if(venue==0){
    slab*=mix(1.,.80,mod(cell.x+cell.y,2.)*far);
    if(mod(cell.x,6.)==0.||mod(cell.y,6.)==0.)slab=mix(slab,vec3(.150,.225,.262),.75*far);
   }
   slab*=1.+(tone-.5)*.30*far;
   slab*=1.-.52*far*(1.-smoothstep(.45,.45+soft,min(side.x,side.y)));
   apron=mix(apron,slab,pave);
  }
  base=mix(apron,base,lane)*mix(.50,1.,smoothstep(.06,.26,mark.r));
 }
 // Sand, mud and moss drink the water up. Oil and tar shine without any.
 water*=1.-.75*coat.x;
 // Blackwater's timber promenade. The piers stand on pilings, so past the
 // seawall the ground is deep water all the way out.
 bool sea=false;
 if(venue==5){
  sea=p.y>=1460.;
  bool board=p.y>=1060.||(p.y>=618.&&lane<.5);
  if(sea){
   float wave=sin(p.x*.039+p.y*.12-time*1.35+noiseAt(p*.023+vec2(time*.08,-time*.05))*8.)*.5+.5;
   float small=noiseAt(p*vec2(.075,.26)+vec2(time*.16,-time*.12));
   base=vec3(.035,.195,.235)*(.74+.32*wave+.24*small);
   skin=vec4(.5,.5,.5,1.);
  }else if(board){
   float plank=fract(p.y/13.);
   float end=fract((p.x+floor(p.y/13.)*61.)/125.);
   base=vec3(.245,.164,.153)*(.82+.29*noiseAt(vec2(floor(p.y/13.),floor((p.x+floor(p.y/13.)*61.)/125.))));
   base*=mix(.49,1.,smoothstep(.015,.11,plank))*mix(.58,1.,smoothstep(.002,.016,end));
   base*=.86+.20*noiseAt(p*vec2(.021,.43));
  }
 }
 base*=(.60+.80*skin.a)*(1.02+.52*wear)*(fine>0.?1.:.86+.28*grit);
 if(venue==0)base*=1.+.14*(texture(grain,(floor(p/28.)+.5)/256.,-16.).r-.5)*clamp(1.3-depth/700.,0.,1.);
 base*=groundTint;
 float lie=0.;
 if(snow>0.&&!sea){
  // It lies deep on open ground. On the road it lasts along the kerb and in
  // worn patches between the wheel tracks, and the rain in the match melts it.
  float kerb=1.-smoothstep(.55,.97,mark.r),patch_=smoothstep(.36,.60,wear+.30*(grit-.5));
  lie=snow*mix(.96,min(.86,patch_*.66+kerb*.8)*(1.-.5*weather.x),lane);
  base=mix(base,fresh*(.90+.20*grit)*(.86+.28*wear),lie);
  water*=1.-lie;
 }
 base*=mix(1.,.62,water*.8);
 // The turntable: a dark polished disc let into the road, with a lit rim.
 float disc=0.,rim=0.;
 if(studio>0.){
  // Sixteen steel rim plates. Recessed bolts and a few chevrons pick
  // up the amber of the sign without crossing under the tyres.
  vec2 q=vehicleSpace(p,0);
  float far=length(q),px=clamp(fwidth(far)*.68,.09,.88);
  disc=1.-smoothstep(58.-px,58.+px,far);
  rim=1.-smoothstep(.50,.50+px,abs(far-59.6));
  if(far>46.&&far<61.){
   float sector=atan(q.y,q.x)*2.546479+8.,edge=abs(fract(sector)-.5)*21.;
   float panel=1.-smoothstep(4.8-px,4.8+px,abs(far-52.45));
   float cleft=smoothstep(10.1-px,10.38+px,edge);
   float socket=length(vec2(edge-8.,far-52.45));
   float radial=1.-smoothstep(.08,.22+px,abs(far-46.7));
   float brushed=.86+.22*noiseAt(vec2(far*2.1,1.))+.13*cos(sector*.7854);
   vec3 plate=vec3(.102,.113,.138)*brushed;
   if(mod(floor(sector),4.)==0.){
    float stripe=abs(fract((edge+.69*(far-52.45))/4.1)-.5);
    plate=mix(plate,vec3(.37,.204,.042),.84*(1.-smoothstep(.19-px*.15,.21+px*.15,stripe))*(1.-smoothstep(5.,5.35+px,edge)));
   }
   plate*=1.-.78*(1.-smoothstep(.46,.78+px,socket));
   plate+=vec3(.18)*(1.-smoothstep(.16,.42+px*.5,socket))*(.7+.6*clamp(far-52.45,-.5,.5));
   base=mix(base,vec3(.055,.055,.067),disc);
   base=mix(base,plate*(1.-.72*cleft),panel);
   base*=1.-.78*max(radial,1.-smoothstep(.62,.79+px,abs(far-58.25)));
   rim*=1.-.78*cleft;
  }else{
   float brushed=.88+.21*noiseAt(vec2(far*1.2,3.))+.08*noiseAt(q*.42);
   base=mix(base,vec3(.078,.079,.094)*brushed,disc);
  }
  water*=1.-disc;lie*=1.-disc;
 }
 vec2 slope=(skin.rg*2.-1.)*fine*(1.-water)*(1.-.75*lie)*(1.-disc)*(1.-.6*coat.x);
 vec2 swell=vec2(rippleAt(p*.31+vec2(time*.18,time*.09)),rippleAt(p*vec2(.35,.07)+61.5+vec2(-time*.12,time*.15)))*.8+vec2(grit,noiseAt(p*vec2(.63,.11)))*.2-.5;
 if(water>.08&&!sea&&(hour>0?weather.y>.3:venue!=2&&venue!=3)&&time>0.){
  vec2 cell=floor(p/42.),local=fract(p/42.)-.5;
  float seed=noiseAt(cell*13.7+.5);
  float ph=fract(time*.95+seed*7.1);
  vec2 off=(vec2(noiseAt(cell*5.1+3.),noiseAt(cell*8.3+11.))-.5)*.45;
  float d=length(local-off);
  float ring=sin((d-ph*.42)*42.)*exp(-abs(d-ph*.42)*16.)*(1.-ph)*step(d,.48);
  swell+=normalize(local-off+1e-4)*ring*.42*water;
 }
 swell*=(venue==0?.42:.8)*(1.-.93*disc);
 vec2 warp=slope*.9+swell;
 if(sea)warp=vec2(sin(p.y*.23+p.x*.028-time*1.6),cos(p.y*.14-time*1.1+noiseAt(p*.031+vec2(time*.06,0.))*6.))*.7;
 float wet=sea?.91:mix((venue==0?.62:venue==1?.56:venue==3?.48:venue==4?.56:.36),.91,weather.x)*mix(.42,1.,lane)*(1.-.86*lie);
 if(!sea)wet=max(wet*(.22+.78*damp)*(1.-.6*coat.x),.46*coat.y);
 wet=mix(wet,.80,disc);
 // Three looks along the ripple blur a thin neon line instead of folding it.
 vec2 bend=warp*vec2(.008,.041)*(1.24-.80*water);
 if(optics[0].x>0.&&!sea)bend*=mix(1.08,.60,water)*vec2(1.,1.-.23*fine);
 vec4 reflection=vec4(0.);
 ${hill?'// Level ground mirrors the street. The first few feet of a slope lose it,\n // and the rest shines with the sky alone.\n float still=flip<0.?0.:(1.-smoothstep(1.,20.,spot.z))*(1.-smoothstep(.06,.26,climb));\n if(still>0.)':''}
 for(int i=0;i<3;i++){vec4 m=texture(mirror,uv+bend*(.45+.55*float(i)));reflection+=vec4(m.rgb*m.a,m.a)*(i==1?.4:.3);}
 ${hill?'reflection*=still;':''}
 ${hill?'// Running water catches the bright band of sky along the horizon, and wet\n // ground up on a hill looks out over the dark skyline below it.\n incidence*=1.-.55*streams;':''}
 ${hill?'// The grain of the tarmac would break the moon up into specks on a slope.':''}
 vec3 up=normalize(vec3(ray.xy+warp*${hill?'.05':'.22'},${hill?'max(incidence+.02,.17*smoothstep(4.,26.,spot.z))':'incidence+.02'}));
 vec3 above=skyAt(up,mix(5.2,${hill?'3.2':'2.2'},water))*(1.-dim*.78);
 if(!wide&&venue==0)above=haze*1.19*(1.-dim*.78);
 vec3 reflected=above*(1.-reflection.a)+reflection.rgb;
 float fresnel=pow(max(0.,1.-incidence),4.);
 float gloss=clamp(wet*(.12+water*.52+.52*fresnel),0.,.92);
 if(optics[0].x>0.&&!sea)gloss=min(.89,gloss+.085*reflection.a*fresnel*water);
 vec4 shop=district(p);
 float sun=daylight(${hill?'spot':'vec3(p,0.)'},depth,1.5);
 vec3 color=mix(base*(.76+.24*sun)*(1.-dim*.58),reflected,gloss);
 vec3 key=keyWay();
 vec3 bump=normalize(vec3(slope*(1.3-.75*day.x)${hill?'-lean*1.5':''},1.));
 ${hill?'// Turned to the sky or away from it, so a bank reads at night.\n float turned=dot(lean,-normalize(key.xy+1e-4));color*=clamp(1.+turned*(turned<0.?.72:1.35-.65*day.x),.68,1.65);':''}
 color+=base*keyTint()*max(0.,dot(bump,key))*.62*sun*(1.-dim*.78);
 float relief=clamp(1.+dot(slope,vec2(.6,-.5)),.55,1.6);
 vec4 glow,beam;
 ${baked?'glow=texture(glowMap,uv);beam=texture(beamMap,uv);':hill?'groundLight(p,spot.z,glow,beam);':'groundLight(p,0.,glow,beam);'}
 color*=max(.53,pavement.a);
 color+=glow.rgb*(.50+.30*water+.26*fresnel)*relief;
 color+=shop.rgb*(.14+.12*water+.13*fresnel)*relief*(1.-dim*.87);
 color*=1.-.47*shop.a;
 color+=vec3(.22,.28,.42)*storm*(.25+.65*water);
 if(wide&&day.x==0.)color+=(mark.g*vec3(.36,.165,.05)+mark.b*vec3(.024,.174,.290))*(.62*relief+water*.36)*(1.-dim*.78);
 // Low beams rake across the surface, so its grain stands out in them.
 color+=vec3(.41,.385,.28)*(beam.x*(.30+.24*water)+1.5*(1.-.66*lie)*(base.r+base.g+base.b)*max(.55*beam.x,beam.x-.75*dot(slope,beam.yz)));
 // Sun on the water, broken up by the swell.
 if(sea&&day.x>0.)color+=keyTint()*day.x*.62*pow(max(0.,dot(reflect(ray,normalize(vec3(warp*.30+swell*.22,1.))),key)),70.)*sun;
 // The sun's shadow has nothing left to take where a building already stands in the light.
 color*=day.x>0.?mix(mix(1.,glow.a,.40),glow.a,sun):glow.a;
 if(studio>0.){
  // One lamp straight above, and the spill of the rim on the road round it.
  float far=distance(p,car[0].xy);
  color+=(base*1.5+.018)*vec3(1.,.96,.90)*studio*exp(-far*far/5200.);
  // Contact belongs below the axle, including the reflected rim light.
  vec2 q=vehicleSpace(p,0);
  vec2 footprint=vec2(min(abs(q.x-axleLine.x),abs(q.x-axleLine.y)),abs(q.y)-axleLine.z);
  float contact=dot(footprint*vec2(.13,.23),footprint*vec2(.13,.23));
  float under=length(max(abs(q)-vec2(lamps[0].x*.78,axleLine.z*.79),0.));
  color*=1.-.68*(1.-smoothstep(0.,13.,under));
  color*=1.-.91*exp(-contact);
  color=color*houseLights(p)+vec3(1.,.72,.30)*(rim*1.9+studio*.10*exp(-abs(far-59.6)*.13)*(1.-.5*disc));
 }
 vec3 air=mist(normalize(ray.xy))*(1.-.30*studio);
 if(wide&&depth>1350.)air=mix(air,horizonColor(ray),smoothstep(1350.,2760.,depth));
 float fog=wide?airy(smoothstep(mix(560.,270.,weather.z),mix(2700.,910.,weather.z),depth)):.88*smoothstep(mix(335.,165.,weather.z),mix(1260.,560.,weather.z),depth);
 if(weather.z>.01)fog*=.82+.28*noiseAt(p*.0017+vec2(time*.022,time*.009));
 return mix(color,air,clamp(fog,0.,1.));
}
${hill?`void main(){
 vec3 way=spot-vec3(eye.xy,eye.z*flip);float t=length(way);uv=clip.xy/clip.w*.5+.5;
 if(t>2840.)discard;
 frag=vec4(surface(spot.xy,t,way/t),1.);
}`:`void main(){
 vec2 axis=(uv*2.-1.-lens.xy)/lens.zw;
 vec3 ray=normalize(vec3(forward*(tilt.y+axis.y*tilt.x)+vec2(-forward.y,forward.x)*axis.x,axis.y*tilt.y-tilt.x));
 float t=eye.z/max(.001,-ray.z);
 vec3 c;
 if(ray.z>-.001||t>(wide?2840.:1390.))c=horizonColor(ray)*(1.-.30*studio);
 else c=surface(eye.xy+ray.xy*t,t,ray);
 frag=vec4(c,1.);
}`}`;
// A hill seen in a puddle. Ripples smear it, so its plain colors will do.
const wetHillFS=common+skyline+`
uniform sampler2D street,plan;
uniform float flip;in vec3 spot;in vec2 lean;in vec4 clip;out vec4 frag;
void main(){
 vec3 way=spot-vec3(eye.xy,eye.z*flip);float t=length(way);
 if(t>2840.)discard;
 vec3 ray=way/t;vec2 p=spot.xy,at=(p-limits.xy)/limits.zw;
 float climb=length(lean),wear=noiseAt(p*.031),mark=texture(street,at).r,lane=smoothstep(.32,.82,mark);
 vec4 plot=texture(plan,at);
 vec3 base=roadInk(),apron=vergeInk();
 apron=mix(apron,earthInk(),smoothstep(.16,.62,plot.b+.42*(wear-.5))*.72);
 apron=mix(apron,rockInk()*.96,smoothstep(.29,.40,climb+.15*(wear-.5))*.88);
 apron=mix(apron,slabInk(),smoothstep(.3,.7,plot.r));
 base=mix(apron,base,lane)*mix(.50,1.,smoothstep(.06,.26,mark))*(1.02+.52*wear)*groundTint;
 vec3 key=keyWay();float turned=dot(lean,-normalize(key.xy+1e-4));
 vec3 color=base*(1.-dim*.58)*clamp(1.+turned*(turned<0.?.72:1.35),.68,1.65);
 color+=base*keyTint()*max(0.,dot(normalize(vec3(-lean*1.5,1.)),key))*.62*(1.-dim*.78);
 color*=max(.53,mix(plot.a,1.,umbraOn));
 vec3 air=mist(normalize(ray.xy));
 if(t>1350.)air=mix(air,horizonColor(ray),smoothstep(1350.,2760.,t));
 frag=vec4(mix(color,air,airy(smoothstep(mix(560.,270.,weather.z),mix(2700.,910.,weather.z),t))),1.);
}`;
// The surface of real hills. It sits a hair further back than it is, so what
// is painted on it wins at any distance.
const hillVS=common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec2 rise;
uniform float flip;
out vec3 spot;out vec2 lean;out vec4 clip;
void main(){
 spot=pos;lean=rise;
 vec3 d=vec3(pos.xy,pos.z*flip)-eye;
 float a=dot(d.xy,forward),side=dot(d.xy,vec2(-forward.y,forward.x));
 float up=a*tilt.x+d.z*tilt.y,depth=a*tilt.y-d.z*tilt.x;
 gl_Position=vec4(lens.xy*depth+vec2(side,up)*lens.zw,1.00355*depth-12.,depth);
 clip=gl_Position;
}`;
const geomVS=common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec4 rgba;
layout(location=2) in vec3 info; // near depth or halo radius, panel layer, material
uniform float flip;
out vec3 world;
out vec4 paint;
out vec2 uvLight;
flat out vec3 attr;
void main(){
 world=pos;paint=rgba;
 attr=vec3(info.x,info.z,0.);
 vec3 d=vec3(pos.xy,pos.z*flip)-eye;
 float a=dot(d.xy,forward),side=dot(d.xy,vec2(-forward.y,forward.x));
 float up=a*tilt.x+d.z*tilt.y,depth=a*tilt.y-d.z*tilt.x;
 gl_Position=vec4(lens.xy*depth+vec2(side,up)*lens.zw,((wide?1.0034:1.009)+clamp(info.y,-160.,32.)*.000002)*depth-12.+clamp(info.y,-12.,12.)*.0008,depth);
 uvLight=vec2(0.);
 if(info.z==8.||info.z==9.){
  float corner=mod(rgba.a,4.);
  uvLight=vec2(corner==1.||corner==2.?1.:0.,corner>1.?1.:0.);
  attr.z=floor(rgba.a*.25);paint.a=1.;
 }
 if(info.z==3.){
  uvLight=vec2(info.y==1.||info.y==2.?1.:-1.,info.y>1.?1.:-1.);
  gl_Position.xy+=uvLight*lens.zw*info.x;
  attr.x=0.;
  gl_Position.z-=.00032*depth;
 }
 // A misty beam carries the sideways coordinate in units of its
 // widest end. Interpolate that before narrowing it to the bulb.
 if(info.z==24.){
  float u=info.y==1.||info.y==2.?1.:0.;
  uvLight=vec2(u,(info.y>1.?1.:-1.)*mix(.12,1.,u));
 }
 // A soft shadow lying on the ground.
 if(info.z==20.)uvLight=vec2(floor(info.y)*.5-1.,fract(info.y)*4.-1.);
}`;
const geomFS=common+skyline+beneath+roadwork+`
uniform float flip,presence,hdr,reflectionReach;
uniform sampler2D signs,street,plan;
in vec3 world;
in vec4 paint;
in vec2 uvLight;
flat in vec3 attr;
out vec4 frag;
// Steel ribs, bricks and boards repeat every few pixels in the distance and
// would beat against the pixel grid, so their pictures soften a little earlier.
vec4 wallAt(vec2 p,int layer){return fine>0.?texture(detail,vec3(p.x,-p.y,0.)/span[layer]+vec3(0.,0.,layer),(layer==4?1.2:.6)*smoothstep(1.1,2.6,length(fwidth(p))*512./span[layer])):vec4(.5);}
float cut(float a,float w){return smoothstep(-w,w,a);}
float dice(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}
// What stands on one stretch of shelf: q across and up from the board, w the
// width of a pixel there. Each shop keeps to one line of goods and one family
// of colours, or a street of windows turns into a colour chart.
vec4 goods(vec2 q,float pick,float line,float hue,float w){
 float a=fract(pick*37.7),b=fract(pick*91.3),on,shade=1.;
 vec3 tone=.44+.33*cos(6.283*(hue+.26*(a-.5)+vec3(0.,.33,.67))),card=vec3(.86,.79,.64),mean=tone;
 if(line<.34){
  // Records, tapes and books: spines of uneven height, each with its label.
  float k=floor(q.x/1.6),x=fract(q.x/1.6)-.5,r=dice(vec2(k,pick*61.)),tall=6.4+3.4*fract(r*7.3);
  tone=.40+.34*cos(6.283*(hue+.55*(r-.5)+vec3(0.,.33,.67)));
  on=cut(tall-q.y,w)*cut(.45-abs(x),w/1.6)*step(abs(k+.5),3.)*step(.14,r);
  tone=mix(tone,card,.75*cut(.8-abs(q.y-tall*(.40+.3*fract(r*3.1))),w));
  shade=1.12-.85*x*x*4.;
 }else if(line<.51){
  // Bottles and jars, bright down one side.
  float k=floor(q.x/3.3),x=(fract(q.x/3.3)-.5)*3.3,r=dice(vec2(k,pick*47.)),tall=6.8+2.6*r;
  float wide=mix(1.30,mix(.42,1.05,step(.62,r)),smoothstep(tall*.54,tall*.74,q.y));
  on=cut(wide-abs(x),w)*cut(tall-q.y,w)*step(abs(k+.5),1.6)*step(.16,r);
  tone=.42+.34*cos(6.283*(hue+.34*(r-.5)+vec3(0.,.33,.67)));
  tone=mix(tone,card,.8*cut(1.05-abs(q.y-tall*.30),w));
  tone=mix(tone,vec3(.16,.13,.15),cut(q.y-tall+.8,w));
  shade=.72+.45*(1.-abs(x)/wide)+.95*cut(.13-abs(x+wide*.52),w);
 }else if(line<.79){
  // Boxes: a front with a printed label, a shaded side, sometimes a small one on top.
  float big=5.6+2.6*a,wide=3.3+1.1*b,up=step(big,q.y),side=mix(wide,wide*.62,up),tall=mix(big,3.4*step(.42,b),up);
  vec2 s=vec2(q.x-up*(a-.5)*2.,q.y-up*big);
  on=cut(side-abs(s.x),w)*cut(tall-s.y,w)*step(.01,tall);
  tone=mix(tone,tone.gbr,up);
  float face=cut(side*.62-s.x,w);
  tone=mix(tone,card,.85*face*cut(side*.42-abs(s.x+side*.19),w)*cut(tall*.17-abs(s.y-tall*.52),w));
  tone=mix(tone,tone*.35,face*cut(tall*.035-abs(s.y-tall*.86),w));
  shade=(.52+.50*face)*(.80+.30*s.y/max(.1,tall));
 }else if(a<.58){
  // A portable radio: two speakers, a lit dial and a handle.
  vec2 s=q-vec2(0.,2.9);float r=length(vec2(abs(s.x)-2.4,s.y+.35));
  on=max(cut(4.3-abs(s.x),w)*cut(2.8-abs(s.y),w),cut(.30-abs(length(vec2(s.x*.60,s.y-2.8))-1.9),w)*step(2.8,s.y));
  tone=mix(tone,vec3(.05,.045,.075),cut(1.7-r,w));tone=mix(tone,vec3(.62,.60,.66),cut(.55-r,w));
  tone=mix(tone,vec3(1.5,1.1,.5),cut(.34-abs(s.y-2.),w)*cut(2.7-abs(s.x),w));
 }else{
  // A beach ball.
  vec2 s=q-vec2(0.,3.6);
  on=cut(3.6-length(s),w);tone=mix(tone,card,cut(sin(atan(s.y+1.4,s.x)*4.+a*9.),.25));
  shade=.55+.75*cut(2.2-length(s-vec2(-1.,1.2)),1.6);
 }
 // Too far to tell the pieces apart: a calm row, not a flicker.
 float far=smoothstep(.9,2.4,w);
 return vec4(mix(tone*shade,mean,far),mix(on,.46*step(q.y,7.2),far));
}
// A furnished room behind each pane of a shop window. The view ray is traced
// to the walls of a box, so the shelves shift as you drive past.
vec3 shopRoom(vec2 q,vec3 d,vec3 tint){
 const vec3 size=vec3(52.,66.,46.);
 float id=attr.z,kind=noiseAt(vec2(id*7.+.5,61.5));
 vec3 p=vec3(clamp(q,.0001,.9999)*size.xy,0.);
 d.xy=mix(d.xy,vec2(.0001),lessThan(abs(d.xy),vec2(.0001)));
 float w=clamp(length(fwidth(p.xy))*.62,.05,4.);
 vec3 far=max(-p/d,(size-p)/d);
 float t=min(far.x,min(far.y,(size.z-p.z)/d.z));
 vec3 h=p+d*t,u=h/size;
 vec3 lamp=mix(vec3(1.,.80,.56),vec3(.62,.86,1.),step(.55,kind))*mix(.42,1.55,step(.34,kind));
 vec3 c=mix(tint*1.6+.10,vec3(.52,.46,.44),.6);
 if(t==far.y){
  if(d.y>0.)c=vec3(.16)+step(abs(u.x-.5),.30)*step(abs(fract(u.z*3.)-.5),.16)*2.6;
  else c*=.62+.22*step(.5,fract(floor(u.x*6.)*.5+floor(u.z*6.)*.5));
 }else{
  // Shelves of goods along the back wall and the sides, each with a strip of
  // light under the board above.
  vec2 g=vec2(t==far.x?u.z*4.4:u.x*5.,u.y*5.),cell=floor(g),f=fract(g);
  float pick=dice(cell+vec2(id*13.+.5,t==far.x?41.5:17.5)),line=dice(vec2(id*3.+.5,cell.y*step(.72,kind)+2.5));
  c*=(t==far.x?.62:.86)*(.55+.60*f.y);
  if(u.y<.80){
   vec4 row=goods(vec2((f.x-.5)*10.4,(f.y-.10)*13.2),pick,line,dice(vec2(id*5.+.5,9.5)),w);
   c=mix(c,row.rgb*(1.06+.40*f.y)*(t==far.x?.7:1.),row.a*step(.10,f.y)*step(.13,pick));
   float board=cut(.10-f.y,w/13.2);
   c=mix(c,vec3(.30,.215,.19)*(.7+.9*cut(f.y-.055,w/13.2)),board);
  }
 }
 // Display furniture sits on a second plane in front of the shelves.
 // Its silhouette passes across the back wall as the driver moves.
 float front=18./d.z;
 c*=lamp*(.50+.70*u.y)*(1.-.35*u.z);
 if(front<t){
  vec2 b=(p.xy+front*d.xy)/size.xy;
  vec3 pop=mix(vec3(.98,.27,.40),vec3(.22,.90,1.06),step(.49,fract(kind*11.)));
  if(kind<.39){
   // Twin cabinets with luminous CRTs, control decks and coin slots.
   vec2 uv=vec2(abs(fract(b.x*2.)-.5),b.y);
   if(uv.x<.409&&b.y<.76){
    c=vec3(.07,.04,.119)+.084*lamp;
    if(uv.x>.365||abs(b.y-.36)<.016||abs(b.y-.711)<.022)c=pop*.87;
    if(uv.x<.315&&abs(b.y-.532)<.114){
     // A small creature made of squares, the same on both sides, over a floor.
     vec2 bit=floor(vec2(uv.x*24.,(b.y-.418)*48.));
     float ink=step(.47,dice(bit+floor(b.x*2.)*7.+id))*step(bit.x,4.)*step(2.,bit.y)*step(bit.y,8.);
     c=mix(pop*mix(.16,.42,ink),pop*(.26+1.75*ink),1.-smoothstep(.6,1.6,w))+vec3(.02,.05,.08);
     if(bit.y<1.)c=pop.bgr*.8;
    }
    if(uv.x<.045&&abs(b.y-.221)<.028)c=vec3(1.,.66,.20);
   }
  }else if(kind<.69){
   // Hanging record or sunset poster above the display counter.
   vec2 f=(b-vec2(.5,.59))*vec2(.89,1.);
   if(abs(f.x)<.307&&abs(f.y)<.282){
    float r=length(f);
    c=pop*(.61+.14*step(.52,fract(f.y*19.)));
    if(kind<.55){
     if(r<.237)c=vec3(.065,.048,.12)+.055*sin(r*174.);
     if(r<.09)c=lamp*.76;
     if(r<.022)c=vec3(.04);
    }else{
     if(r<.177)c=vec3(1.19,.74,.30)*step(.15,fract(f.y*25.));
     if(f.y<-.15+.23*abs(sin(f.x*10.)))c=vec3(.096,.08,.18);
    }
   }
   if(b.y<.216)c=mix(vec3(.14,.09,.16),pop*1.38,smoothstep(.184,.205,b.y));
  }
 }
 return c;
}
void main(){
 vec3 n=normalize(cross(dFdx(world),dFdy(world)));
 float d=1./gl_FragCoord.w;
 if(d<attr.x)discard;
 float rangeXY=wide?length(world.xy-eye.xy):d;
 if(wide&&(rangeXY>=2820.||world.z<-.05))discard;
 float reflectionFade=flip<0.&&wide&&reflectionReach<2820.?1.-smoothstep(reflectionReach-160.,reflectionReach+160.,rangeXY):1.;
 if(reflectionFade<=.01)discard;
 // Lines painted on the street stop at the turntable. Shadows and lamps do not.
 if(studio>0.&&world.z<.44&&attr.y!=3.&&attr.y!=20.&&distance(world.xy,car[0].xy)<59.6)discard;
 // Depth-only cutaways require the same silhouette, without lighting.
 if(presence==0.){frag=vec4(0.);return;}
 if(attr.y==3.){
  float t=max(0.,1.-length(uvLight));
  float falloff=wide?1.-smoothstep(800.,2040.,rangeXY):1.;
  frag=vec4(paint.rgb,paint.a*t*t*falloff*presence*(1.-.66*day.x));
  return;
 }
 if(attr.y==25.){
  // The same grain across every triangle, including where a hill cuts the
  // patch. A live pool is hot throughout. A blast cools to isolated embers.
  float grit=noiseAt(world.xy*.83),ash=noiseAt(world.xy*.18)*.62+noiseAt(world.xy*.064)*.38;
  float r=length(paint.xy)+.25*(ash-.5)+.065*(grit-.5);
  float edge=1.-smoothstep(1.,1.23,r),core=1.-smoothstep(.10,1.06,r);
  float cover=(.26+.49*core)*edge*(.78+.34*grit+.10*ash);
  vec3 soot=vec3(.048,.032,.041)*(.56+.46*day.x+ash+storm);
  float ember=smoothstep(.61,.82,grit)*smoothstep(.50,.73,ash)*(1.-smoothstep(.015,.12,abs(r-.84)));
  vec3 heat=vec3(2.5,.48,.044)*ember*abs(paint.z);
  if(paint.z>0.){
   cover=mix(cover,.71*edge,.76);
   heat+=vec3(1.92,.58+.53*core,.13)*paint.z*(.78+.43*ash)*(1.-smoothstep(.35,1.01,r));
  }
  float fog=wide?airy(smoothstep(mix(345.,190.,weather.z),mix(2630.,980.,weather.z),rangeXY)):smoothstep(145.,1100.,d);
  frag=vec4(soot+heat,cover*paint.a*(1.-fog));
  return;
 }
 if(attr.y==24.){
  float reach=clamp(uvLight.x,0.,1.);
  float v=uvLight.y/mix(.12,1.,reach);
  float body=exp(-3.8*v*v)*smoothstep(0.,.04,reach)*(1.-smoothstep(.04,1.,reach));
  float mist=.80+.35*noiseAt(world.xy*.039+world.z*.012+vec2(time*.24,time*.32));
  frag=vec4(paint.rgb,paint.a*body*mist*presence);
  return;
 }
 if(attr.y==20.){
  vec2 q=1.-smoothstep(.30,1.,abs(uvLight));
  frag=vec4(paint.rgb,paint.a*q.x*q.y*presence*(1.-smoothstep(700.,2000.,rangeXY)));
  return;
 }
 vec3 col=attr.y==4.?texture(signs,paint.xy).rgb:paint.rgb;
 bool lit=attr.y==2.||attr.y==4.;
 vec2 out2=normalize(world.xy-eye.xy);
 if(!lit){
  vec3 viewDir=normalize(eye-world);
  if(dot(n,viewDir)<0.)n=-n;
  vec4 wash=district(world.xy);
  vec3 pools=(localLight(world.xy)+wash.rgb*.62*(1.-smoothstep(45.,182.,world.z)))*(1.-dim*.75);
  float light=0.;
  for(int i=0;i<carCount;i++)light+=headlights(world.xy,world.z,i);
  light*=ceiling(light,1.14,.3);
  vec3 bounce=vec3(.65,.56,.41)*light+pools+combatLit(world,n);
  vec3 side=abs(n);
  vec2 plane=side.z>max(side.x,side.y)?world.xy:side.x>side.y?world.yz:world.xz;
  if(attr.y==8.||attr.y==9.){
   // Shop glass and lit house windows.
   vec3 d=-viewDir;
   vec3 seen=skyAt(vec3(reflect(d,n).xy,abs(reflect(d,n).z)),2.5);
   float edge=1.-clamp(dot(viewDir,n),0.,1.);edge*=edge;edge*=edge;
   if(attr.y==8.)col=shopRoom(uvLight,vec3(side.x>side.y?d.y:d.x,d.z,max(.05,side.x>side.y?abs(d.x):abs(d.y))),col)*.92;
   else{
    float room=noiseAt(vec2(attr.z+.5,33.5)),open=.09+.33*room;
    float fold=sin(uvLight.x*33.)*(1.-smoothstep(.016,.08,fwidth(uvLight.x)));
    float drape=mix(.54+.15*fold,1.,1.-smoothstep(open,open+.047,abs(uvLight.x-.5)));
    vec2 bulb=uvLight-vec2(.50,.62);
    float cone=exp(-length(bulb)*4.8);
    vec3 tint=mix(vec3(1.18,.74,.36),vec3(.58,.86,1.14),step(.81,room));
    col=tint*(.55+.43*room+.57*cone)*drape*(.61+.35*uvLight.y);
    if(abs(bulb.x)<.074-.28*bulb.y&&abs(bulb.y)<.062)col+=tint*.52;
    if(abs(bulb.x)<.009&&bulb.y>.061)col*=.46;
   }
   float rail=smoothstep(.0,.048,min(min(uvLight.x,1.-uvLight.x),min(uvLight.y,1.-uvLight.y)));
   // By day a house is dark inside, a shop is dimmer than the street, and both
   // give back the sky.
   col*=mix(1.,attr.y==8.?.62:.16,day.x);
   col=mix(col*(.61+.39*rail),seen,.135+.52*edge+day.x*.20*(1.-edge))+bounce*.14;
   // No pane hangs quite true. Each has its own angle, so they flash one after
   // another as you pass: a bright bar that slides across the glass.
   if(day.x>0.&&dot(n,keyWay())>.05){
    vec3 h=keyWay()+viewDir;
    float lean=dot(h.xy,vec2(-n.y,n.x))/max(.12,dot(h.xy,n.xy))-(noiseAt(vec2(attr.z*1.7+.5,3.5))-.5)*1.1;
    float bar=uvLight.x-.5+(uvLight.y-.5)*.32-lean*6.5;
    bar=exp(-bar*bar*120.)*smoothstep(.0,.2,uvLight.y)*(1.-smoothstep(.8,1.,uvLight.y));
    if(bar>.004)col+=keyTint()*day.x*3.1*rail*bar*daylight(world+n*4.,rangeXY,2.);
   }
  }else if(attr.y==23.){
   // A lake at night: ripples break up the sky, and the shallows show at the rim.
   float far=smoothstep(180.,1400.,rangeXY);
   vec2 rip=(vec2(rippleAt(plane*vec2(.12,.29)+time*vec2(.32,-.24)),rippleAt(plane.yx*vec2(.13,.33)+9.+time*vec2(-.22,.28)))-.5)*mix(.30,.07,far);
   vec3 up=normalize(vec3(rip,1.)),r=reflect(-viewDir,up);r.z=abs(r.z);
   float edge=1.-clamp(dot(viewDir,up),0.,1.);edge*=edge;edge*=edge;
   col=paint.rgb*vec3(.13,.24,.28)*(.70+.65*rippleAt(plane*.041+vec2(time*.12,-time*.08)))*(1.+2.*bounce);
   col+=skyAt(normalize(r),1.6)*(.22+.74*edge)*(1.-dim*.75);
   col+=keyTint()*(.55*pow(max(0.,dot(r,keyWay())),42.)+.05*smoothstep(.62,.9,rippleAt(plane*vec2(.05,.40)+vec2(time*.15,0.))))*(1.-dim*.75);
   if(wide)col+=lampLight(street,(world.xy-limits.xy)/limits.zw)*.30*(.5+rip.x*2.5)*(1.-dim*.75);
   // A swimming pool is lit from below.
   col+=paint.rgb*(.20+.30*rippleAt(plane*vec2(.09,.13)+vec2(time*.22,time*.14)))*step(.9,paint.g);
  }else if(attr.y==22.){
   // Slag: the melt glows through seams in a cooling crust.
   vec2 drift=plane*.030+vec2(time*.04,-time*.03);
   float slab=noiseAt(drift)*.66+noiseAt(plane*.093+7.3-vec2(time*.08,-time*.05))*.34,far=smoothstep(260.,1300.,rangeXY);
   float pulse=.92+.16*sin(time*2.5+plane.x*.025);
   float seam=mix(1.-smoothstep(.012,.062,abs(slab-.5)),.34,far)*pulse,pool=mix(smoothstep(.70,.80,slab),.10,far)*pulse;
   col=mix(vec3(.150,.040,.026)*(.55+.9*noiseAt(plane*.31)),paint.rgb*vec3(1.05,.80,.55),clamp(seam*.85+pool,0.,1.));
   col+=vec3(.42,.12,.02)*(1.-smoothstep(.0,.17,abs(slab-.5)))*.35*pulse+vec3(.50,.36,.09)*pool;
  }else if(attr.y==1.||attr.y==6.){
   // Shared environment highlights, with a darker tint and sharper
   // horizon in the glass. No world-space grain sliding across the car.
   vec3 r=reflect(-viewDir,n);
   float edge=1.-clamp(abs(dot(viewDir,n)),0.,1.);
   edge*=edge*edge;
   vec3 sky=hour>0?sheenCol*vec3(.54,.80,1.):venue==2?vec3(.95,.43,.32):venue==3?vec3(1.,.55,.26):vec3(.38,.71,1.);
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
   // A hilltop reads the same map of roads and pavements as the ground below.
   bool terrace=attr.y==21.;
   int layer=terrace?0:int(attr.y)-10;bool road=layer==0;
   // Flat roofs are poured, whatever the walls below them are made of.
   if(side.z>.98&&layer>2&&layer<7)layer=2;
   // Timber decks keep their boards, laid across the way the pier runs.
   bool turned=layer==9;
   if(layer>7)layer=6;
   if(road&&venue>0)layer=roadSkin();
   float mottling=noiseAt(plane*.094);
   // Paint on the road stays white.
   vec3 base=n.z>.9?col:sunlit(col),bump=n;
   float grime=.82+.12*mottling+(layer<0||fine==0.?.14*noiseAt(plane*.87):.07);
   if(layer>=0){
    vec4 skin=wallAt(turned?plane.yx:plane,layer);
    vec2 slope=(skin.rg*2.-1.)*fine*(1.25-.55*day.x);
    if(turned)slope=slope.yx;
    bump=side.z>max(side.x,side.y)?vec3(slope,0.):side.x>side.y?vec3(0.,slope):vec3(slope.x,0.,slope.y);
    bump=normalize(n+bump);
    if(terrace&&wide){
     vec2 spot=(world.xy-limits.xy)/limits.zw;
     vec4 pavement=texture(plan,spot);
     base*=max(.53,pavement.a);
     vec3 plot=pavement.rgb;
     vec4 mark=texture(street,spot);vec2 coat;
     float lane=max(smoothstep(.32,.82,mark.r+.09*(mottling-.5)),smoothstep(.4,.6,plot.g)),pave=smoothstep(.4,.6,plot.r)*(1.-lane);
     if(lane>0.)base=roadWear(base,world.xy,max(mark.a,.55*plot.g),skin,mottling,noiseAt(world.xy*.62),rangeXY,coat);
     if(lane<1.){
      vec4 turf=detailAt(plane,pave>.5?2:7);
      skin=mix(turf,skin,lane);bump=normalize(n+vec3((skin.rg*2.-1.)*fine*1.25,0.));
      vec2 q=plane/34.;q.x+=.5*mod(floor(q.y),2.);
      vec2 rim=(.5-abs(fract(q)-.5))*34.;
      float near=clamp(1.25-rangeXY/950.,0.,1.);
      vec3 slab=vec3(.345,.355,.40)*(1.+(noiseAt(floor(q)*3.7+.5)-.5)*.3*near)*(1.-.5*near*(1.-smoothstep(.45,.9+rangeXY*.0024,min(rim.x,rim.y))));
      base=mix(mix(mix(day.x>0.?vec3(.170,.250,.112):vec3(.150,.262,.190),vec3(.215,.205,.175),smoothstep(.2,.6,plot.b+.4*(mottling-.5))),slab,pave),base,lane);
     }
    }
    base*=.30+1.40*skin.a;
   }
   // Raised asphalt fades in the sun like the road it joins.
   // Raised grass takes the same warm green as the ground at its foot.
   if(day.x>0.&&(road||layer==7)){
    float grass=smoothstep(1.05,1.25,base.g/max(max(base.r,base.b),.001));
    base=mix(mix(base,dot(base,vec3(.30,.59,.11))*vec3(1.05,1.,.95),layer==7?0.:.82*day.x),vec3(max(base.r,base.g*.69),base.g,min(base.b,base.g*.48)),grass);
   }
   // Snow settles on roofs, kerbs and ledges. Paint on the road stays clear.
   if(snow>0.&&n.z>.5&&(terrace||world.z>1.2)){
    float cap=snow*smoothstep(.55,.86,n.z)*(road||layer==6?smoothstep(.44,.66,mottling*.5+.5*noiseAt(plane*.031))*.72:.62+.34*smoothstep(.25,.55,mottling));
    base=mix(base,fresh*(.90+.20*mottling),cap);bump=normalize(mix(bump,n,cap*.8));
   }
   vec3 key=keyWay(),tone=keyTint();
   float sun=daylight(world+n*4.,rangeXY,2.);
   // The moon or sun rakes across the relief, the sky fills from above, and
   // the nearest street lamps wash up the walls.
   vec3 fill=(venue==0||venue==4?vec3(1.02,1.02,1.16):vec3(.92,.92,.98))*skyFill*grime*(1.+.30*(bump.z-n.z))*(1.-dim*.75);
   fill*=.74+.26*sun;
   // Sunlit ground throws warm light back up, so a wall in shade is not blue.
   fill*=mix(vec3(1.),vec3(1.25,1.10,.83),day.x*(1.-.7*max(0.,n.z)));
   fill+=tone*(1.08*sun*max(0.,dot(bump,key))-.095)*(1.-dim*.75);
   if(wide)fill+=lampLight(street,(world.xy-limits.xy)/limits.zw)*1.35*(1.-smoothstep(70.,250.,world.z))*(1.+dot(bump-n,vec3(.4,.3,.9)))*(1.-dim*.75);
   col=base*(max(fill,.12)+bounce*(1.+1.2*dot(bump-n,viewDir)));
   col+=bounce*.07;
   if(layer>=0){
    // Rain leaves a sheen on everything, strongest at a glancing angle.
    vec3 r=reflect(-viewDir,bump);
    float edge=1.-clamp(dot(viewDir,bump),0.,1.);edge*=edge;edge*=edge;
    float polish=layer==4?.34:layer==2||layer==1?.20:.12;
    col+=tone*pow(max(0.,dot(r,key)),18.)*polish*sun;
    if(r.z>-.02)col+=skyAt(r,5.)*(.05+edge)*polish;
   }
   if(attr.y==5.||turned||int(attr.y)-10==8){
    // Bridges and timber decks carry traffic, so they are lit like the road. A
    // car that passes below one leaves nothing on it.
    if(n.z>.5){
     vec4 under=vec4(0.,0.,0.,1.);
     for(int i=0;i<carCount;i++){
      vec2 q=vehicleSpace(world.xy,i);
      float here=alongside(q,world.z,i);
      if(here-lamps[i].y<14.)beneath(world.xy,q,here,i,under);
     }
     col+=under.rgb*(.62+.20*wash.a)+vec3(.41,.385,.28)*light*(.16+.95*(base.r+base.g+base.b));
     col*=under.a;
    }
   }else col*=1.-(.30+.18*wash.a)*(1.-smoothstep(.5,21.,world.z));
   col+=vec3(.14,.18,.28)*storm*(.4+.6*max(0.,n.z));
  }
 }else{
  // By day a sign is a painted thing: the sun gives it a bright and a dull side.
  if(day.x>0.){
   vec3 face=dot(n,eye-world)<0.?-n:n;
   col*=mix(1.,.76+.32*max(0.,dot(face,keyWay())),day.x);
  }
  // Neon reads above paper white, so the glow pass can pick it out.
  float hot=max(col.r,max(col.g,col.b));
  // Printed letters need a tighter halo than the bare neon tubes.
  float blaze=hdr*(1.-.85*day.x);
  col*=attr.y==4.?1.02+blaze*.23*smoothstep(.55,1.,hot):1.12+blaze*smoothstep(.45,1.05,hot);
  // Cut power to high shop neon. Road markings and brake lights stay clear.
  col*=1.-dim*.80*smoothstep(40.,78.,world.z);
 }
 // Use radial distance so a turn cannot brighten the edges of a block.
 // The last band converges on the exact sky behind it before culling.
 float fog=wide?airy(smoothstep(mix(345.,190.,weather.z),mix(2630.,980.,weather.z),rangeXY))*(lit?.83:.97):smoothstep(mix(145.,95.,weather.z),mix(1100.,530.,weather.z),d)*(lit?.44:.91);
 col=mix(col,mist(out2),fog);
 float opacity=paint.a;
 if(wide&&rangeXY>1970.){
  float fade=smoothstep(1970.,2820.,rangeXY);
  if(flip<0.)opacity*=1.-fade;
  else col=mix(col,horizonColor(normalize(world-eye)),fade);
 }
 col*=houseLights(world.xy);
 frag=vec4(col,opacity*presence*reflectionFade);
}`;


// Glow and grade. The scene is drawn into a half-float buffer, bright areas
// spread through a short chain of smaller buffers, and the result is mapped
// back to the screen with a colour grade for each venue.
const glowDown=`#version 300 es
precision highp float;
uniform sampler2D src;
uniform vec2 px;
uniform float first;
in vec2 uv;
out vec4 frag;
vec3 tap(vec2 o){
 vec3 c=min(texture(src,uv+o*px).rgb,vec3(9.));
 if(first>0.){
  // A soft knee keeps pale paint and wet asphalt out of the glow.
  float b=max(c.r,max(c.g,c.b)),k=clamp(b-.72,0.,.56);
  c*=max(b-1.,k*k/1.12)/max(b,.001);
  c/=1.+.25*b;
 }
 return c;
}
void main(){
 vec3 c=tap(vec2(0.))*.25;
 c+=(tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.125;
 c+=(tap(vec2(-2.,0.))+tap(vec2(2.,0.))+tap(vec2(0.,-2.))+tap(vec2(0.,2.)))*.0625;
 frag=vec4(c,1.);
}`;
const glowUp=`#version 300 es
precision highp float;
uniform sampler2D src;
uniform vec2 px;
in vec2 uv;
out vec4 frag;
void main(){
 vec3 c=texture(src,uv).rgb*4.;
 for(int i=0;i<4;i++){
  vec2 d=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);
  c+=texture(src,uv+d*px).rgb*2.;
  c+=texture(src,uv+(d+vec2(-d.y,d.x))*px).rgb;
 }
 frag=vec4(c/16.,1.);
}`;
// Sunlight in the lens. The first pass reads how far away everything is: red is
// open sky, green is hot air over distant ground. The second walks from each
// pixel towards the sun and counts the open sky on the way, so a roof in
// between throws a shaft of shade, and draws a star on every hard glint. The
// third adds both to the glow. None of it runs at night.
const farFS=`#version 300 es
precision highp float;
precision highp sampler2D; // Without it a phone may round the depth, and far roofs turn into sky.
uniform sampler2D src;
uniform vec2 px,tilt;
uniform vec4 lens;
uniform vec3 eye; // height of the lens, of the ground, and strength of the heat
in vec2 uv;
out vec4 frag;
void main(){
 float rise=(2.*uv.y-1.-lens.y)/lens.w,z=rise*tilt.y-tilt.x,ahead=rise*tilt.x+tilt.y;
 vec2 sum=vec2(0.);
 for(int i=0;i<4;i++){
  float d=texture(src,uv+(vec2(i&1,i>>1)*2.-1.)*px).r;
  bool open=d>.99995;
  // The road and the sky have no depth of their own.
  float away=open?z<0.?(eye.y-eye.x)/z:4000.:12./(1.0034-(2.*d-1.));
  float high=eye.x+z*min(away,2600.)-eye.y;
  sum+=vec2(open&&z>0.?1.:0.,smoothstep(420.,1250.,away*ahead)*(1.-smoothstep(24.,150.,high)));
 }
 frag=vec4(sum*vec2(.25,.25*eye.z),0.,1.);
}`;
const shaftFS=`#version 300 es
precision highp float;
uniform sampler2D src,glow;
uniform vec2 px;
uniform vec4 sun; // where it is on the screen, its strength, and the star
in vec2 uv;
out vec4 frag;
void main(){
 float open=0.,star=0.;
 if(sun.z>0.){
  vec2 way=(sun.xy-uv)/22.;
  float at=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  for(int i=0;i<22;i++)open+=texture(src,uv+way*(float(i)+at)).r;
  open/=22.;
 }
 if(sun.w>0.)for(int i=1;i<7;i++){
  float r=float(i),k=1./(1.+r*r*.32);
  for(int j=0;j<4;j++){
   vec2 d=j==0?vec2(1.,.34):j==1?vec2(-1.,-.34):j==2?vec2(-.34,1.):vec2(.34,-1.);
   vec3 c=texture(glow,uv+d*r*1.35*px).rgb;
   star+=k*max(0.,min(c.r,min(c.g,c.b))-1.15);
  }
 }
 frag=vec4(open,star*sun.w,0.,1.);
}`;
const dazzleFS=`#version 300 es
precision highp float;
uniform sampler2D src;
uniform vec2 px;
uniform vec4 sun;
uniform vec3 keyCol; // the sun's colour, already divided by the glow's strength
uniform float time;
in vec2 uv;
out vec4 frag;
void main(){
 vec4 c=texture(src,uv)*.36;
 c+=.16*(texture(src,uv+px*vec2(1.,.4))+texture(src,uv-px*vec2(1.,.4))+texture(src,uv+px*vec2(-.4,1.))+texture(src,uv-px*vec2(-.4,1.)));
 vec3 col=vec3(0.);
 if(sun.z>0.){
  float wide=px.y/px.x;
  vec2 d=(uv-sun.xy)*vec2(wide,1.);
  float far=length(d),turn=atan(d.x,-d.y);
  // Dust gives the light a grain that turns very slowly.
  float dust=.86+smoothstep(.02,.55,far)*(.10*sin(turn*11.+time*.09+1.3*sin(turn*3.))+.08*sin(turn*23.-time*.07+1.9*sin(turn*5.))+.05*sin(turn*47.+2.4*sin(turn*7.)));
  col+=c.r*c.r*dust*(.74*exp(-far*1.6)+.9*exp(-far*7.));
  // Two faint discs, the far side of the lens.
  float seen=texture(src,vec2(clamp(sun.x,.02,.98),min(sun.y,.98))).r;
  vec2 line=vec2(.5)-sun.xy;
  for(int i=0;i<2;i++){
   vec2 q=(uv-.5-line*(i==0?.22:.46))*vec2(wide,1.);
   float r=length(q),size=i==0?.045:.085;
   col+=seen*seen*(i==0?vec3(.050,.040,.020):vec3(.016,.030,.036))*(1.-smoothstep(size*.86,size,r))*(.55+.45*smoothstep(size*.4,size,r));
  }
  col*=sun.z;
 }
 frag=vec4((col+c.g*.055)*keyCol,1.);
}`;
const grade=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D src,glow,air;
uniform vec4 focus; // distance to subject, aperture, camera above pavement, depth coefficient
uniform vec4 lens;
uniform vec2 tilt;
uniform vec3 lift,gain;
uniform float bloom,rush,heat,time;
uniform vec4 mood; // lowArmor pulse, cloak tint, overdrive warmth, impact flash
in vec2 uv;
out vec4 frag;
// The road is the background on flat ground, so reconstruct its distance
// from the lens just as the sun pass does. Use optical depth, not radius.
float distanceAt(vec2 p){
 float d=texture(air,p).r;
 if(d<.99995)return 12./(focus.w-(2.*d-1.));
 float down=tilt.x-(2.*p.y-1.-lens.y)/lens.w*tilt.y;
 return down>.001?max(1.,focus.z/down):4000.;
}
vec3 portrait(vec2 p,vec3 center){
 float depth=distanceAt(p);
 // Keep the entire car sharp, including the bumper closest to the camera.
 float amount=clamp((abs(depth-focus.x)-44.)/depth,0.,1.);
 vec2 px=1./vec2(textureSize(src,0));
 float radius=focus.y*amount/px.y;
 if(radius<.45)return center;
 // A disc of samples, weighted for bright lights. Never pull a nearby
 // silhouette into the soft background around it.
 vec3 sum=center;
 float total=1.;
 vec2 arm=vec2(1.,0.);
 int taps=focus.y<.008?16:36;
 for(int i=0;i<36;i++){
  if(i>=taps)break;
  arm=mat2(-.73737,.67549,-.67549,-.73737)*arm;
  vec2 q=p+px*radius*sqrt((float(i)+.5)/float(taps))*arm;
  float away=distanceAt(q);
  vec3 col=texture(src,q).rgb;
  float weight=smoothstep(focus.x+25.,focus.x+56.,away)*step(focus.x,depth)
              +(1.-smoothstep(focus.x-48.,focus.x-20.,away))*step(depth,focus.x);
  weight*=1.+min(1.6,dot(col,col)*.36);
  sum+=col*weight;total+=weight;
 }
 return mix(center,sum/total,smoothstep(.45,1.8,radius));
}
void main(){
 vec2 c=uv-.5,at=uv;
 // Hot air bends the light: distant road and whatever stands on it wavers.
 if(heat>0.){
  float k=texture(air,uv).g;
  if(k>.01){
   // Two slow swells decide where the air is busy, so it never looks like a comb.
   vec2 q=vec2(uv.x*31.+sin(uv.y*83.-time*2.1),uv.y*57.-time*1.9);
   float busy=.35+.65*(.5+.5*sin(q.x+1.7*sin(q.y)))*(.5+.5*sin(q.y*1.31-q.x*.6));
   at+=k*heat*busy*vec2(sin(uv.y*430.-time*7.3+3.1*sin(uv.x*61.+time*1.7))+.5*sin(uv.y*917.+uv.x*140.-time*11.),.6*sin(uv.x*170.+uv.y*260.-time*5.1));
  }
 }
 vec3 col=texture(src,at).rgb;
 if(focus.y>0.)col=portrait(at,col);
 // Inside the sharp center all seven extra samples would read the same pixel.
 if(rush>0.&&dot(c,c)>.22*.22){
  float edge=smoothstep(.22,.72,length(c))*rush;
  vec3 sum=col;
  for(int i=1;i<6;i++)sum+=texture(src,uv-c*edge*.016*float(i)).rgb;
  col=mix(col,sum/6.,smoothstep(0.,.2,edge));
  col.r=mix(col.r,texture(src,uv-c*edge*.011).r,.6);
  col.b=mix(col.b,texture(src,uv+c*edge*.011).b,.6);
 }
 col+=texture(glow,uv).rgb*(bloom+mood.z*.26+mood.w*.10);
 float lum=dot(col,vec3(.2126,.7152,.0722));
 col=mix(col+lift*(1.-smoothstep(0.,.42,lum)),col*gain,smoothstep(0.,.62,lum));
 col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,1.10-mood.x*.28);
 if(mood.x>0.){float vig=smoothstep(.25,.72,length(c))*mood.x;col=mix(col,vec3(.48,.04,.06),vig*.52);}
 if(mood.y>0.){col=mix(col,col*vec3(.78,.94,1.22)+vec3(.02,.04,.09),mood.y*.42);}
 if(mood.z>0.){col*=mix(vec3(1.),vec3(1.12,1.03,.86),mood.z*.55);}
 // A hit on the player lights the edges. The fight in the middle stays clear.
 if(mood.w>0.){col+=vec3(.26,.15,.09)*mood.w*smoothstep(.26,.70,length(c));}
 col=max(col,0.);
 // Untouched up to mid grey, then a shoulder that keeps hue in the highlights.
 float top=max(col.r,max(col.g,col.b));
 vec3 each=min(col,.62)+.38*(1.-exp(-max(col-.62,0.)/.46));
 vec3 kept=col*(min(top,.62)+.38*(1.-exp(-max(top-.62,0.)/.46)))/max(top,.001);
 col=mix(each,kept,.56);
 col=mix(col,col*col*(3.-2.*col),.20);
 float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
 frag=vec4(col+grain/210.,1.);
}`;


// Plywood signs, mountains on the screen and chevrons have inward corners.
// Project onto the widest plane and clip ears only for nonconvex outlines.
// Build 37 car models. The body keeps its fine detail in pictures: colour,
// surface direction, and a mask of paint, lamps and glass.
const carVS=common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
layout(location=2) in vec3 nrm;
layout(location=3) in vec3 tint;
uniform float flip;
uniform vec3 at[4];   // origin, then the car's x, y and z directions in the world
uniform vec4 axle;    // positive radius for wheels, zero for body, negative for hinged skin
layout(location=4) in float hinged;
uniform vec2 paddle;  // opening angle, downward bend on impact
uniform vec2 roll;    // spin, steer
uniform vec4 dent;    // crushed corner: start x, reach (signed), side, depth across
uniform vec3 push;
uniform vec4 damage; // hood fold, craze, end of hood, half-width
uniform vec4 dents[8]; // local centre x/y, depth and optional spread
uniform float roof;
uniform vec4 wreck;   // collapse 0-1, ember heat 0-1, seed
out vec3 world,local,normal,color;
out vec2 radial;
out vec2 st;
out float crush;
void main(){
 bool wheel=axle.z>0.,bolt=axle.z==0.&&axle.w<0.;
 vec3 p=pos/(wheel?16000.:400.),n=nrm;
 crush=0.;radial=p.xz;
 if(wheel){
  float side=sign(axle.y),c=cos(roll.x),s=sin(roll.x),e=cos(roll.y),h=sin(roll.y);
  p=vec3(p.x*c-p.z*s,p.y*side,p.x*s+p.z*c)*vec3(axle.z,axle.w,axle.z);
  n=vec3(n.x*c-n.z*s,n.y*side,n.x*s+n.z*c);
  p=vec3(p.x*e-p.y*h+axle.x,p.x*h+p.y*e+axle.y,p.z+axle.z);
  n=vec3(n.x*e-n.y*h,n.x*h+n.y*e,n.z);
 }else if(!bolt&&dent.z!=0.){
  crush=clamp((p.x-dent.x)/dent.y,0.,1.)*clamp(p.y*dent.z/dent.w,0.,1.)*clamp((p.z-5.)/5.,0.,1.);
  p+=push*crush;
 }
 if(!wheel&&!bolt){
  vec2 place=vec2(p.x/max(1.,damage.z),p.y/max(1.,damage.w));
  for(int i=0;i<8;i++){
   if(dents[i].z==0.)continue;
   vec2 radius=max(vec2(dents[i].w),vec2(.18));
   vec2 d=(place-dents[i].xy)/radius;
   float impact=dents[i].z*exp(-dot(d,d)*3.6)*smoothstep(4.,10.,p.z);
   p.z-=impact*3.8;p.xy-=d*impact*.68;crush=max(crush,impact);
  }
  float top=smoothstep(13.,21.,p.z),inside=top*clamp(roof,0.,1.);
  p.z-=inside*(1.8+3.2*clamp((p.z-13.)/14.,0.,1.));
 }
 if(!wheel&&!bolt&&damage.x>0.){
  // A broad ridge near the nose. The front edge shortens, the centre
  // buckles high and the two fenders keep their original silhouette.
  float u=smoothstep(damage.z*.38,damage.z,p.x);
  float width=1.-smoothstep(damage.w*.45,damage.w,abs(p.y));
  float k=u*damage.x*smoothstep(6.,13.,p.z)*(1.-smoothstep(20.,29.,p.z));
  float ridge=1.-abs(2.*u-1.);
  p.x-=k*(3.6+width);
  p.z+=k*(1.+width*(4.+ridge*9.));
  n=normalize(n+vec3((u-.60)*2.,p.y*.039,0.)*width*k);
  crush=max(crush,k*.64);
 }
 if(!wheel&&!bolt&&hinged>.5){
  // The bus sign is a separate textured part of the original body.
  float reach=6.15-p.x,thickness=-p.y-17.94;
  p.x=6.15-reach*cos(paddle.x)+thickness*sin(paddle.x);
  p.y=-17.94-reach*sin(paddle.x)-thickness*cos(paddle.x);
  p.z-=reach*paddle.y;
 }
 if(!wheel&&wreck.x>0.){
  // The shell folds: panels buckle in broad creases and the roof sinks.
  float k=wreck.x,high=smoothstep(12.,26.,p.z);
  vec3 q=p*vec3(.21,.27,.31)+wreck.z;
  float fold=sin(q.x+1.7*sin(q.y))*cos(q.y*1.3+q.z);
  p.z-=k*high*(2.+1.5*sin(p.x*.16+wreck.z)+.8*fold);
  p.xy+=k*(1.-.5*high)*smoothstep(5.,12.,p.z)*vec2(1.,.8)*vec2(fold,sin(q.x*1.9+q.z*2.1));
  crush=max(crush,k*(.24+.34*abs(fold)));
 }
 local=p;normal=n;color=tint;st=uv;
 // Project the original textured sheet onto the loose panel. Keep local
 // coordinates intact for its paint mask, wrap, scratches and exact cut.
 if(axle.z<0.)p.y=axle.x*(.11+.035*clamp(abs(p.y)-12.,0.,5.));
 world=at[0]+at[1]*p.x+at[2]*p.y+at[3]*p.z;
 vec3 d=vec3(world.xy,world.z*flip)-eye;
 float a=dot(d.xy,forward),side=dot(d.xy,vec2(-forward.y,forward.x));
 float up=a*tilt.x+d.z*tilt.y,depth=a*tilt.y-d.z*tilt.x;
 gl_Position=vec4(lens.xy*depth+vec2(side,up)*lens.zw,(wide?1.0034:1.009)*depth-12.,depth);
}`;
const carFS=common+skyline+`
uniform float flip,hdr;
uniform vec3 at[4];
uniform vec4 damage;
uniform int brokenLamps;
uniform vec4 axle,state; // damage stage, brakes, alive, torn door side
uniform vec4 door;       // torn door: rear x, front x, sill z, belt z
uniform vec3 coat;
uniform vec4 wrap; // accent RGB, signed-off design number (zero for regular paint)
uniform float shade,grimeLevel;
uniform vec4 wreck;
uniform vec4 struck; // where the last hit landed, and 1 when that is known
uniform float veil;
uniform sampler2D skin,bump,parts,street,mirror;
in vec3 world,local,normal,color;
in vec2 radial;
in vec2 st;
in float crush;
out vec4 frag;
// How much of the reflected world one pixel covers. Set before anything reads
// a reflection: a single point of the skyline would sparkle on curved panels.
float spread=0.;
uniform vec2 vents;         // rear and front end of the slats, for a car that has them
uniform vec4 cabin,seat;    // rear x, front x, sill and roof; half-width, driver x, bare panes, someone inside
uniform vec3 skin3,hair3,suit3;
uniform vec2 roll;          // the driver leans with the steering
float ball(vec3 o,vec3 d,vec3 c,vec3 size){
 o=(o-c)/size;d/=size;
 float a=dot(d,d),b=dot(o,d),q=b*b-a*(dot(o,o)-1.);
 return q<0.?-1.:(-b-sqrt(q))/a;
}
// The inside of the car, traced from the window inward: two seats, a wheel, the
// driver, and daylight through the glass on the far side.
vec4 inside(vec3 o,vec3 d,vec3 light,float fine){
 light*=1.-.58*studio; // the showroom lamps stay outside
 float mid=(cabin.x+cabin.y)*.5,tall=cabin.w-cabin.z,k=tall/7.;
 vec3 low=vec3(cabin.x,-seat.x,cabin.z-9.*k),high=vec3(cabin.y,seat.x,cabin.w);
 vec3 far=(mix(low,high,step(vec3(0.),d))-o)/(d+vec3(1e-5)*(step(vec3(0.),d)*2.-1.));
 float t=max(0.,min(far.x,min(far.y,far.z)));
 vec3 at=o+d*t;
 bool pane=far.z>min(far.x,far.y)&&at.z>cabin.z+.4&&at.z<cabin.w-tall*.12;
 vec3 trim=mix(vec3(.050,.045,.058),vec3(.105,.090,.105),smoothstep(low.z,high.z,at.z));
 vec3 col=trim*(.60+light*.95);
 float clear=pane?1.:0.;
 if(at.x>cabin.y-.5&&at.z<cabin.z+.4&&at.z>cabin.z-3.*k)col+=vec3(.05,.30,.34)*(.35+.65*step(.5,fract(at.y*.6)))*state.z*.5; // dials
 float turn=clamp(roll.y,-.6,.6);
 vec3 head=vec3(seat.y,-seat.x*.46+turn*1.6*k,cabin.z+tall*.27);
 vec3 n=vec3(0.,0.,1.),paint=vec3(0.),wheel=vec3(0.);float best=t,hit=0.,grip=0.;
 for(int i=0;i<2;i++){
  // Seat backs with their headrests, for the driver and an empty one.
  vec3 c=vec3(seat.y-3.6*k,seat.x*.46*float(i*2-1),cabin.z-3.4*k),z=vec3(1.5,3.7,5.2)*k;
  float q=ball(o,d,c,z);
  if(q>0.&&q<best){best=q;hit=1.;n=normalize((o+d*q-c)/(z*z));paint=vec3(.115,.075,.085);}
  c.z=cabin.z+tall*.36;z=vec3(1.,1.9,1.35)*k;q=ball(o,d,c,z);
  if(q>0.&&q<best){best=q;hit=1.;n=normalize((o+d*q-c)/(z*z));paint=vec3(.14,.095,.10);}
 }
 if(seat.w>0.){
  vec3 c=head+vec3(-.7,0.,-4.9)*k,z=vec3(1.9,3.0,3.5)*k;float q=ball(o,d,c,z); // narrower than the seat, or it outlines it
  if(q>0.&&q<best){best=q;hit=1.;n=normalize((o+d*q-c)/(z*z));paint=suit3;}
  z=vec3(1.75,1.62,2.05)*k;q=ball(o,d,head,z);
  if(q>0.&&q<best){best=q;hit=1.;vec3 h=o+d*q-head;n=normalize(h/(z*z));paint=h.z>1.05*k?hair3:skin3;
   if(h.x>.6*k&&h.z>-.05*k&&h.z<.62*k&&abs(abs(h.y)-.66*k)<.50*k)paint=vec3(.02,.02,.03);
   else if(h.x>.6*k&&abs(h.z+.95*k)<.12*k&&abs(h.y)<.55*k)paint*=.45;}
  c=head+vec3(-.62,0.,.42)*k;z=vec3(1.80,1.90,1.95)*k;q=ball(o,d,c,z);
  if(q>0.&&q<best){vec3 h=o+d*q-head;if(h.x<.05*k||h.z>.92*k){best=q;hit=1.;n=normalize((o+d*q-c)/(z*z));paint=hair3;}}
  // Hands and rim of the wheel, a thin ring just below the sill line.
  vec3 w=vec3(seat.y+4.6*k,-seat.x*.46,cabin.z-.7*k),up=normalize(vec3(-1.,0.,.42));
  float m=dot(w-o,up)/dot(d,up);vec3 g=o+d*m-w;float r=length(g);
  if(m>0.&&m<best){
   // From the chase camera the rim is thinner than a pixel. Let it fade there
   // instead of breaking into dots.
   float soft=clamp(fine,.02,1.6*k),a=atan(g.y,g.z)-turn*2.;
   grip=(1.-smoothstep(max(0.,.36*k-soft),.36*k+soft,abs(r-2.7*k)))*min(1.,.62*k/soft);
   wheel=(abs(abs(a)-1.05)<.30?skin3*(light+.16)*.72:vec3(.030,.030,.034)*(light+.3));
  }
 }
 if(hit>0.){
  float top=.5+.5*n.z,rim=pow(1.-abs(dot(n,d)),3.);
  col=paint*((light+.16)*(.42+1.05*top)+vec3(.10,.26,.30)*max(0.,n.x)*state.z)+light*rim*.16;clear=0.;
 }
 col=mix(col,wheel,grip);
 return vec4(col,clear*(1.-grip));
}
vec3 around(vec3 r,float rough){
 // What the lacquer sees: the real sky above, wet road below, and two long
 // rows of lamps that slide over the bodywork as the car turns.
 vec3 low=haze*.42+vec3(.012,.011,.02);
 float wide1=log2(1.+spread*vec2(textureSize(dome,0)).x*.24);
 vec3 c=r.z>-.03?skyAt(r,max(1.45+4.15*rough,wide1))*1.20:low;
 c=mix(low,c,smoothstep(-.10-.6*rough,.03+.6*rough,r.z));
 vec3 tone=sheenCol;
 float over=smoothstep(.30,.92,r.z);
 float lamp=(1.-smoothstep(.05,.30,spread))*smoothstep(.80,1.,sin(r.x*9.+.6))*smoothstep(.18,.5,r.z)*(1.-smoothstep(.72,.95,abs(r.y)));
 c+=tone*(.20*over+mix(1.05*lamp,.12*over,rough));
 if(studio>0.){
  // Two long softboxes over the car and a low one by the camera. They stay
  // put while the turntable turns, so their edges trace every curve.
  float soft=.05+.55*rough+spread*2.2;
  vec2 q=r.xy/max(r.z,.05);
  q=vec2(dot(q,car[0].zw),dot(q,vec2(-car[0].w,car[0].z)));
  float bars=(1.-smoothstep(1.9,1.9+soft*3.,abs(q.x-.1)))*(1.-smoothstep(.17,.17+soft,abs(abs(q.y)-.62)))*smoothstep(.05,.16,r.z);
  float side=dot(r.xy,vec2(-forward.y,forward.x)),low=(1.-smoothstep(.035,.035+soft*.6,abs(r.z-.20)))*(1.-smoothstep(.34,.34+soft,abs(side+.42)))*step(dot(r.xy,forward),.35);
  c=c*(1.-.35*studio)+studio*(vec3(1.,.985,.96)*bars*1.75+vec3(.86,.93,1.)*low*.85)*(1.-.55*rough);
 }
 return c;
}
void main(){
 float d=1./gl_FragCoord.w;
 if(d<7.)discard;
 float range=wide?length(world.xy-eye.xy):d;
 if(wide&&range>=2820.)discard;
 bool bolt=axle.z==0.&&axle.w<0.,body=axle.z<=0.&&!bolt;
 bool panel=state.w!=0.&&local.y*state.w>8.&&local.x>door.x&&local.x<door.y&&local.z>door.z&&local.z<door.w;
 if(axle.z<0.&&!panel)discard;
 vec3 view=normalize(eye-world);
 vec3 n,col,mask=vec3(0.);
 float seam=0.,slat=0.;
 if(body){
  n=texture(bump,st).xyz*2.-1.;
  // The picture of the surface is compressed in blocks, and lacquer magnifies
  // them. Smooth it where the panel is smooth; keep every crease and louvre.
  vec3 even=texture(bump,st,2.6).xyz*2.-1.;
  float same=dot(normalize(even+vec3(1e-4)),normalize(n+vec3(1e-4)));
  seam=1.-smoothstep(.80,.97,same);
  n=mix(n,even,smoothstep(.955,.985,same));
  col=texture(skin,st).rgb;
  mask=texture(parts,st).rgb;
  // One car's panes were painted dark but never marked as glass.
  if(seat.z>0.&&mask.r<.3&&mask.g<.3&&local.z>cabin.z-.6&&local.z<cabin.w&&local.x>cabin.x&&local.x<cabin.y&&abs(local.y)>1.)mask.b=max(mask.b,1.-smoothstep(.11,.17,max(col.r,max(col.g,col.b))));
  // Panes reflect as one smooth sheet; fine louvres would only shimmer.
  // Glass takes the shape of the pane itself. The noise in its picture only sparkles.
  vec3 pane=normalize(cross(dFdx(local),dFdy(local)));
  if(dot(pane,even)<0.)pane=-pane;
  if(mask.b>.5&&local.x>vents.x&&local.x<vents.y&&abs(local.y)<10.8&&local.z>12.){
   // Slats are black trim, not windows. Each sliver of glass would mirror
   // another piece of sky, and at driving distance that is only noise.
   n=normalize(texture(bump,st,3.).xyz*2.-1.+vec3(-.25,0.,.55));
   col=max(vec3(.018,.017,.024),(col-.085)*vec3(1.55,1.55,1.75));
   mask=vec3(0.);slat=1.;
  }else if(mask.b>.5)n=pane;
  // Where two pieces of the picture meet, the neighbour's edge bleeds in and
  // points anywhere. A panel never faces that far from its own metal.
  else n=mix(pane,normalize(n+vec3(1e-4)),smoothstep(.34,.66,dot(pane,normalize(n+vec3(1e-4)))));
  // Crumpled sheet metal keeps its paint but loses its smooth face.
  if(crush>0.)n+=crush*1.5*vec3(noiseAt(local.xz*.5+29.)-.5,noiseAt(local.yz*.7+11.)-.5,noiseAt(local.xy*.6+53.)-.5);
 }else{
  // Bolted parts and special wheels carry their finish in place of a picture.
  n=normal;col=color;
  if(st.x>.4&&st.x<.6)col*=coat*(state.x>2.5?.62:1.);
 }
 // Wear follows whichever way the panel faces, so patches never stretch.
 vec3 way=abs(normalize(cross(dFdx(local),dFdy(local))));
 vec2 sheet=way.z>max(way.x,way.y)?local.xy+90.:way.x>way.y?local.yz+45.:local.xz;
 float grit=noiseAt(sheet*1.9),coarse=noiseAt(sheet*.31+7.)*.6+noiseAt(sheet*.72+31.)*.4;
 n=normalize(at[1]*n.x+at[2]*n.y+at[3]*n.z);
 if(dot(n,view)<0.)n=normalize(n-view*dot(n,view)*1.02);
 // Where the bump map turns faster than the pixels can follow, soften the shine.
 vec3 bx=dFdx(n),by=dFdy(n);
 float rough=max(smoothstep(.02,.45,dot(bx,bx)+dot(by,by)),wide?smoothstep(760.,1750.,range)*.44:0.);
 vec3 bounced=reflect(-view,n);
 spread=min(2.,max(length(dFdx(bounced)),length(dFdy(bounced))));
 rough=max(max(rough,.62*smoothstep(.10,.80,spread)),seam*.72);
 float bright=max(col.r,max(col.g,col.b));
 float stage=state.x;
 float gloss=0.,metal=0.;
 if(body){
  vec3 pigment=coat;
  if(wrap.w>0.){
   // Project from model space so the paint follows the panel through a dent,
   // with the glass, lamps and tires excluded by the original paint mask.
   float id=wrap.w-1.,side=abs(local.y),x=local.x;
   float width=1.2+mod(id,3.)*.44;
   float stripe=abs(side-3.35);
   float dash=abs(mod(x+.58*side+id,10.)-5.);
   float thin=clamp(fwidth(stripe)*.65,.07,1.4);
   float band=1.-smoothstep(width-thin,width+thin,stripe);
   float pin=1.-smoothstep(.08,.4+thin,abs(stripe-width-1.08));
   float zig=1.-smoothstep(1.15,1.15+thin,dash);
   float check=mod(floor((x+34.)*.33)+floor((local.z+side)*.33),2.);
   float graphic=mod(id,4.)<1.?band:mod(id,4.)<2.?band*(.22+.78*zig):mod(id,4.)<3.?max(band*.8,check*step(side,6.)):band*(.45+.55*check);
   float door=1.-smoothstep(1.6,1.9+thin,abs(local.z-12.));
   graphic=max(graphic,max(pin,step(7.,side)*door*(.35+.65*(mod(id,2.)<1.?zig:check))));
   if(id==11.)graphic=max(1.-smoothstep(2.6,2.7+thin,side),max(pin,step(7.,side)*door));
   pigment=mix(coat,wrap.rgb,graphic*.98);
  }
  col=mix(col,pigment*clamp(bright/shade,0.,1.12),mask.r);
  float bay=smoothstep(damage.z*.62,damage.z*.84,local.x)*step(abs(local.y),damage.w*.72)*step(5.,local.z)*step(local.z,12.);
  float engine=smoothstep(.64,.88,damage.x)*bay*mask.r;
  float ribs=step(.48,fract(local.x*.42+noiseAt(local.yz*.23+17.)*.11));
  col=mix(col,mix(vec3(.035,.031,.035),vec3(.24,.19,.15),ribs*.72),engine);
  gloss=mask.r*(stage<1.?1.:stage<2.?.82:.5);
  // Every hit adds scorched and scraped patches, worst around the dent.
  float wear=stage*.062+crush*.34+.05*step(local.z,12.);
  gloss=max(gloss,mask.r*weather.x*.24*smoothstep(.42,.80,abs(normalize(n).z)));
  float scorch=smoothstep(.66-wear,.92-wear,coarse*.74+grit*.26)*step(.5,stage);
  float scrape=smoothstep(.86-wear*.7,.91-wear*.7,noiseAt(sheet*vec2(.34,2.6)))*step(.5,stage)*mask.r;
  col=mix(col,vec3(.44,.41,.41)*(.7+.6*grit),scrape*.8);
  col=mix(col,vec3(.045,.038,.045),scorch*(stage>2.5?.86:.62));
  gloss*=1.-max(scorch,scrape*.6);
  // Reuse the local paint grain so mud follows the panel through a dent.
  float mud=grimeLevel*mask.r*(1.-smoothstep(7.,16.,local.z+7.*(.5-coarse)+3.*(.5-grit)));
  col=mix(col,vec3(.38,.255,.145)*(.62+.6*grit+.34*coarse),mud*.86);
  gloss*=1.-mud*.9;
  if(axle.z==0.&&panel){
   // The torn door leaves a dark cabin edged with bare metal.
   vec2 e=min(local.xz-door.xz,door.yw-local.xz);
   float lip=1.-smoothstep(.45,.95,min(e.x,e.y)+grit*.4);
   col=mix(vec3(.05,.043,.06)+vec3(.09,.05,.06)*step(.46,fract(local.x*.13))*step(local.z,door.w-3.5),vec3(.62,.58,.53),lip);
   mask=vec3(0.);gloss=lip*.3;
  }
 }else{
  bool own=st.x>.4&&st.x<.6;
  metal=own||st.x>.6?0.:bolt?step(.1,st.x):smoothstep(.34,.55,bright);
  gloss=own?1.:bolt&&st.x<.1?.30:0.;
 }
 float sun=daylight(world,range,2.);
 vec3 windowLight=district(world.xy).rgb*(1.-dim*.87);
 vec3 pools=localLight(world.xy)*(1.-dim*.65)+windowLight*.46;
 // Sample the same street lamps that illuminate the road. Let a moving
 // reflection sweep across paint and glass, strongest on undamaged panels.
 vec3 reflectedLamps=vec3(0.);
 if(wide&&range<540.){
  vec3 reflected=reflect(-view,n);
  vec2 sampleAt=world.xy+reflected.xy*clamp((72.-world.z)/max(.4,reflected.z),0.,110.);
  reflectedLamps=lampLight(street,(sampleAt-limits.xy)/limits.zw)*(1.-dim*.75)*(1.-smoothstep(325.,540.,range));
  reflectedLamps+=district(sampleAt).rgb*(1.-dim*.85)*.56;
  pools+=lampLight(street,(world.xy-limits.xy)/limits.zw)*(.38+.22*n.z)*(1.-dim*.75)*(1.-smoothstep(325.,540.,range));
 }
 float beam=0.;
 for(int i=0;i<carCount;i++)beam+=headlights(world.xy,world.z,i);
 beam*=ceiling(beam,1.14,.3);
 vec3 fire=combatLit(world,n);
 fire=tame(fire,.80);
 vec3 key=normalize(vec3(-.37,.69,.62));
 vec3 warm=warmCol;
 float up=n.z*.5+.5;
 vec3 light=mix(vec3(.27,.25,.33),vec3(.70,.72,.82),up*up)*skyFill*(.9+sun*.1)*(1.-dim*.65)+warm*.46*max(0.,dot(n,key))*(1.-dim*.65)+vec3(.65,.56,.41)*beam+pools*1.4+fire;
 light+=keyTint()*(.42*sun*max(0.,dot(n,keyWay())))*(1.-dim*.75);
 light+=vec3(.14,.18,.28)*storm*(.4+.6*max(0.,n.z));
 if(studio>0.){
  // White light from over the camera's shoulder shows the paint as it is. A
  // cool one behind draws the roofline out of the dark street.
  vec3 left=vec3(forward.y,-forward.x,0.),ahead=vec3(forward,0.);
  float lead=max(0.,dot(n,normalize(left*.62-ahead*.70+vec3(0.,0.,.72)))),back=max(0.,dot(n,normalize(ahead*.75-left*.45+vec3(0.,0.,.50))));
  light=mix(light,light*.42+vec3(.30,.30,.33)+vec3(1.,.97,.93)*(.74*lead+.20*max(0.,n.z))+vec3(.45,.66,1.)*.42*back,studio);
  // Turned down for pale paint, the way a photographer would, so white keeps its shape.
  light*=1.-.34*studio*smoothstep(.30,.85,dot(col,vec3(.30,.59,.11)));
 }
 float nv=clamp(dot(n,view),0.,1.),f=1.-nv;
 float fresnel=f*f;fresnel*=fresnel*f;
 vec3 r=reflect(-view,n);
 float glint=pow(max(0.,dot(r,key)),mix(70.,8.,rough))*(1.-.85*rough);
 vec3 lit=col*light;
 float shine=gloss+metal+mask.b;
 if(shine>.02){
  vec3 seen=around(r,rough)+reflectedLamps*(.5+1.2*smoothstep(-.3,.7,r.z))*(1.-.65*rough);
  // Sample the current mirrored geometry pass on lacquer and glass.
  // Reproject along the reflected ray. Beyond the edges the sky probe
  // remains continuous, including on panels facing behind the camera. That
  // pass shows the level street, so up on a hill the car does without it.
  if(flip>0.&&range<480.&&rough<.9){
   vec3 hit=world+r*mix(200.,92.,abs(r.z));
   vec3 delta=vec3(hit.xy,-max(0.,hit.z))-eye;
   float along=dot(delta.xy,forward),depth=along*tilt.y-delta.z*tilt.x;
   vec2 sideUp=vec2(dot(delta.xy,vec2(-forward.y,forward.x)),along*tilt.x+delta.z*tilt.y);
   vec2 uv=.5+.5*(lens.xy+sideUp*lens.zw/max(7.,depth));
   float edge=max(abs(uv.x-.5),abs(uv.y-.5));
   if(edge<.5&&depth>8.){
    vec4 streetView=texture(mirror,uv);
    float weight=streetView.a*(1.-smoothstep(.41,.5,edge))*(1.-smoothstep(280.,480.,range))*(1.-smoothstep(48.,72.,world.z))*(1.-rough)*(1.-smoothstep(.04,.20,spread));
    seen=mix(seen,streetView.rgb*1.32,.64*weight);
   }
  }
  // Lacquer: deep colour underneath, a clear reflection that grows at the edges.
  vec3 deep=lit*mix(vec3(1.),col*1.25,.32)*(.70+.36*nv);
  // Clear coat catches the same key as the building fronts. A narrow
  // horizon line reveals the change of curvature at a fender or door.
  float hot=pow(max(0.,dot(r,keyWay())),mix(114.,14.,rough))*sun;
  float hairline=(1.-smoothstep(.009+spread*.5,.038+rough*.09+spread,abs(r.z-.11)))/(1.+spread*9.);
  // By day the sun itself shows in the clear coat, small and hard.
  hot+=day.x*4.6*sun*(1.-smoothstep(.10,.45,rough))*pow(max(0.,dot(r,keyWay())),620.);
  vec3 rim=keyTint()*hot*1.16+warm*(.12+.33*fresnel)*hairline*(1.-rough);
  float flake=(grit-.5)*.046*(1.-rough)*(1.-smoothstep(90.,245.,range));
  lit=mix(lit,deep*(.93+flake)+seen*(.31+.69*fresnel)+warm*glint*1.12+rim,gloss);
  lit=mix(lit,col*light*.46+col*seen*1.31+warm*glint*.6+rim*.54,metal*.82);
  if(mask.b>.5){
   // Even a nearly vertical side pane picks up the band of sky just
   // above the opposite roofs. Keep the trim, cracks and cabin dark.
   vec3 city=skyAt(normalize(vec3(r.xy,.085+.14*nv)),2.15);
   float belt=smoothstep(8.,24.,local.z);
   vec3 tinted=vec3(.017,.037,.065)*light+seen*(.36+.56*fresnel)+warm*glint*.77+rim*.42;
   tinted+=(city+windowLight*.35)*(.085+.36*belt)*(1.-.60*rough);
   if(flip>0.&&range<620.&&seat.x>0.&&way.z<.88&&local.x>cabin.x-3.&&local.x<cabin.y+3.&&local.z>cabin.z-2.){
    // Look in through the pane. A steep view is clear; a glancing one is all sky.
    vec3 way3=normalize(vec3(dot(-view,at[1]),dot(-view,at[2]),dot(-view,at[3])));
    vec4 room=inside(local,way3,light,max(length(dFdx(local)),length(dFdy(local))));
    vec3 beyond=skyAt(normalize(vec3(-view.xy,max(.05,-view.z))),4.)*.62+vec3(.02,.035,.05);
    room.rgb=mix(room.rgb,beyond,room.a);
    vec3 sheen=seen*(.10+.90*fresnel)+city*(.05+.20*belt+.55*fresnel)*(1.-.6*rough)+warm*glint*.9+rim*.5;
    tinted=mix(tinted,room.rgb*vec3(.74,.90,.94)+sheen,1.-smoothstep(430.,620.,range));
   }
   if(wide&&stage<2.&&studio<.5){
    // From behind and above, a pane looks down on a dark floor and up at a dark
    // sky. Two slanted bars of street light say that there is glass. They slide
    // across as the car turns.
    float slide=local.y*.62+local.z*.95+dot(normalize(at[1].xy),vec2(.8,.6))*13.,soft=max(.55,fwidth(slide)*1.2);
    slide=fract(slide/27.)*27.;
    float bars=smoothstep(4.-soft,4.+soft,slide)*(1.-smoothstep(9.5-soft,9.5+soft,slide))+.7*smoothstep(11.6-soft,11.6+soft,slide)*(1.-smoothstep(13.-soft,13.+soft,slide));
    tinted+=(sheenCol*.55+city*.45+windowLight*.4)*bars*.26*(1.-smoothstep(300.,560.,range))*(1.-dim*.6);
   }
   if(stage>.5||damage.y>.12){
    float wear=damage.y>0.?damage.y:1.;
    // Cracks spread from one point low on each pane.
    vec2 q=way.x>way.y?local.yz:local.xz;
    q=q-vec2(3.,floor(q.y/14.)*14.+8.);
    float a=atan(q.y,q.x),l=length(q);
    float ray=abs(fract(a*1.75+noiseAt(vec2(l*.5,3.))*.35)-.5)*l;
    float ring=abs(fract(l*.23+noiseAt(vec2(a*4.,9.))*.5)-.5);
    float crack=max(1.-smoothstep(.085,.20+wear*.10,ray),(1.-smoothstep(.03,.08,ring))*.6*smoothstep(.22,.78,wear))*(1.-smoothstep(1.+6.*wear,3.+13.*wear,l));
    tinted=mix(tinted,vec3(.72,.82,.88)*(.5+.5*light),crack*.8);
    if(stage>1.5&&l<4.+3.*noiseAt(vec2(a*3.,5.)))tinted=vec3(.018,.018,.026);
   }
   lit=mix(lit,tinted,mask.b);
  }
  // Beads stay fixed on the panel. Each catches a small piece of the sky
  // opposite the key light and leaves a dark crescent on the paint.
  float rain=smoothstep(.16,.86,weather.y)*(1.-snow)*max(gloss,mask.b);
  if(rain>.01&&range<220.&&flip>0.&&n.z>-.24){
   vec2 tile=sheet*vec2(.91,way.z>.63?.91:.71);
   tile.x+=tile.y*.19;
   vec2 cell=floor(tile),uv=fract(tile)-.5;
   float sampleAt=textureLod(grain,(cell+.5)/256.,0.).r;
   vec3 seed=vec3(fract(sampleAt*vec2(37.89,81.51)),sampleAt);
   uv-=(seed.xy-.5)*.60;
   uv.x-=uv.y*.19;
   float size=.062+.13*seed.z*seed.z;
   float pixel=clamp(.37*length(fwidth(tile)),.026,.33);
   float bead=1.-smoothstep(max(0.,size-pixel),size+pixel,length(uv));
   float wet=rain*(1.-smoothstep(95.,220.,range))*(.38+.52*smoothstep(-.18,.74,n.z));
   wet*=1.-smoothstep(size*.71,size*2.15,pixel);
   vec2 spot=uv/size;
   float facing=dot(spot,vec2(-.54,.84));
   float glisten=1.-smoothstep(.04,.51+pixel*3.,length(spot-vec2(-.27,.49)));
   lit=lit*(1.-wet*bead*(.31-.30*facing))+wet*bead*(sheenCol*.27+vec3(.51,.57,.62))*glisten;
  }
 }
 if(!body&&!bolt&&range<275.){
  // A turned lip, concentric rubber ribs and angled tread, all in wheel
  // coordinates so the grooves rotate and steer with their axle.
  float radius=length(radial),pixel=fwidth(radius);
  float near=1.-smoothstep(.031,.102,pixel);
  float lip=1.-smoothstep(.012,.036+pixel,abs(radius-.68));
  float rubber=smoothstep(.71,.80,radius);
  float tread=.5+.5*cos(atan(radial.y,radial.x+.00001)*41.+local.y*2.4);
  float rib=.5+.5*sin(radius*117.);
  lit+=near*lip*(warm*.26+light*.15);
  lit+=rubber*near*(.016+.022*rib+.014*tread+glint*.16)*warm;
 }
 float lamp=mask.g;
 if(lamp>.4){
  bool rear=local.x<0.,red=col.r>col.g*2.2;
  // The lamp on the crushed corner goes dark.
  int side=local.y>0.?2:1;
  bool failed=!rear&&((brokenLamps&side)!=0);
  float on=state.z*(failed?0.:crush>.35?.12:1.);
  float power=rear&&red?mix(.95,2.3,state.y):rear?.95:1.35;
  // Moulded reflector cells break up the brake lights in close-up.
  float facet=.5+.5*cos(local.y*7.4)*cos(local.z*9.);
  float lens=mix(.84+.28*facet,1.,smoothstep(70.,154.,range));
  vec3 hot=col*power*on*lens;
  hot+=vec3(.55,.30,.20)*on*state.y*(rear&&red?1.:0.);
  lit=mix(lit,col*light*.32+hot*(1.+hdr*.55)+around(r,rough)*.12,lamp);
 }
 if(!body&&st.x>.6)lit=mix(lit*.4,col*(1.05+hdr*.85)*(1.-.35*f),state.z);
 // Under a red sky a warm car sinks into the backdrop. A cool light from
 // behind draws its outline there. Every other venue has contrast enough. It
 // stays off the tray under the car, which shows when a hill tips the tail down.
 if(wide&&(venue==2||venue==3)&&hour==0&&wreck.x<=0.){
  float back=pow(f,5.)*smoothstep(-.35,.45,n.z)*(1.-lamp)*(1.-.45*rough);
  lit+=vec3(.26,.66,1.08)*back*(body?smoothstep(9.,14.,local.z):.45)*(1.-dim*.5);
 }
 // Sills and wheel arches sit in the car's own shadow.
 lit*=.60+.40*smoothstep(0.,13.,local.z);
 if(state.z<.5)lit*=.62;
 if(wreck.x>0.){
  // Burnt out, but still the car it was. The fire started under the hood, so
  // the nose is char and the far panels keep blistered paint. Soot runs up
  // from the cabin, metal shows at the scrapes and round the empty windows,
  // and the embers breathe in the engine bay.
  float ash=smoothstep(.42,.70,coarse*.7+grit*.3),char=smoothstep(.30,.62,coarse);
  vec3 shell=mix(vec3(.030,.026,.030),vec3(.150,.070,.040),smoothstep(.45,.75,grit*.55+coarse*.45));
  shell=mix(shell,vec3(.24,.225,.23),ash*smoothstep(.1,.9,n.z)*.75);
  float heart=body?smoothstep(.12,.72,local.x/max(1.,damage.z)):0.;
  if(body){
   float soot=smoothstep(14.,30.,local.z+5.*(grit-.5));
   float kept=mask.r*(1.-.8*heart)*(1.-.35*soot)*smoothstep(.74,.46,coarse+.2*(grit-.5));
   shell=mix(shell,coat*(.60+.36*grit)+.015,kept*.92);
   float bare=smoothstep(.70,.80,noiseAt(sheet*vec2(.34,2.6)))*mask.r;
   shell=mix(shell,vec3(.36,.33,.31)*(.6+.6*grit),bare*.62);
   if(mask.b>.5)shell=vec3(.006,.005,.008);
   shell=mix(shell,vec3(.40,.37,.35),clamp(4.*mask.b*(1.-mask.b),0.,1.)*.75);
  }else if(metal>.3)shell=mix(shell,vec3(.27,.24,.23),.7);
  vec3 burnt=shell*light*1.15+around(r,rough)*.035*(1.-ash);
  float seam=(1.-smoothstep(.0,.035,abs(coarse-.47)))*smoothstep(.45,.8,grit)*.8+(mask.b>.5?.40*noiseAt(local.xz*.8+wreck.z*9.):0.)+.10*smoothstep(.55,.9,crush)*grit;
  seam*=mask.b>.5?.8:.10+1.05*heart;
  burnt+=vec3(1.9,.42,.05)*seam*wreck.y*(1.+hdr*.6);
  lit=mix(lit,burnt,min(1.,wreck.x*1.4));
 }
 if(wreck.w>0.){
  // A hit burns brightest where it landed and runs along the outline. It adds
  // hot light to the paint and never paints over it, so a red car stays red
  // even when the next shot lands before this one fades.
  vec3 gap=(local-struck.xyz)/vec3(10.,8.,8.);
  float spot=struck.w*exp(-dot(gap,gap)),rim=f*f*(body?1.:.5);
  lit*=1.+wreck.w*(.30*rim+.42*spot);
  lit+=vec3(1.05,.47,.13)*wreck.w*(.24*rim+.50*spot*spot)+vec3(.85,.80,.66)*wreck.w*pow(spot,9.)*(.55+hdr*.35);
 }
 float fog=wide?airy(smoothstep(mix(345.,190.,weather.z),mix(2630.,980.,weather.z),range))*.97:smoothstep(mix(145.,95.,weather.z),mix(1100.,530.,weather.z),d)*.91;
 lit=mix(lit,mist(normalize(world.xy-eye.xy)),fog);
 float opacity=1.;
 if(wide&&range>1970.){
  float fade=smoothstep(1970.,2820.,range);
  if(flip<0.)opacity=1.-fade;
  else lit=mix(lit,horizonColor(normalize(world-eye)),fade);
 }
 frag=vec4(lit,opacity*veil);
}`;
// Fire and smoke. Every puff is a flat picture turned to the camera, playing a
// short simulated film. One blend draws both: smoke covers, fire adds.
const puffVS=common+skyline+`
layout(location=0) in vec4 place; // centre, half size
layout(location=1) in vec4 film;  // frame, turn, floor, sheet
layout(location=2) in vec4 tint;
layout(location=3) in float heat;
uniform float flip,reflectionReach;
out vec2 at;
flat out vec4 color;
flat out vec3 litTint,air;
flat out vec3 play;
flat out float seed;
out float height;
flat out float fire;
void main(){
 vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 at=c;
 float s=sin(film.y),k=cos(film.y);
 c=vec2(c.x*k-c.y*s,c.x*s+c.y*k)*place.w;
 vec3 world=place.xyz+vec3(-forward.y,forward.x,0.)*c.x+vec3(forward*tilt.x,tilt.y)*c.y;
 height=(world.z-film.z)/max(6.,place.w*.35);
 vec3 d=vec3(world.xy,world.z*flip)-eye;
 float a=dot(d.xy,forward),side=dot(d.xy,vec2(-forward.y,forward.x));
 float up=a*tilt.x+d.z*tilt.y,depth=a*tilt.y-d.z*tilt.x;
 gl_Position=vec4(lens.xy*depth+vec2(side,up)*lens.zw,(wide?1.0034:1.009)*depth-12.,depth);
 float far=length(place.xy-eye.xy);
 play=vec3(floor(film.x),fract(film.x),film.w);
 seed=fract(dot(place.xy,vec2(.0137,.0171)))*31.;
 color=tint;fire=heat;
 // A puff right against the lens would only fog the driver's view.
 color.a*=smoothstep(26.,95.,far);
 float reflectionFade=flip<0.&&reflectionReach<2820.?1.-smoothstep(reflectionReach-160.,reflectionReach+160.,far):1.;
 color.a*=reflectionFade;fire*=reflectionFade;
 if(flip<0.&&far>reflectionReach+160.)gl_Position=vec4(2.,2.,2.,1.);
 vec3 beam=vec3(0.);
 for(int i=0;i<carCount;i++)beam+=vec3(.65,.56,.41)*headlights(place.xy,place.z,i);
 vec3 flash=combatLight(place.xy,place.z);
 vec3 lightUp=keyTint()*.55+vec3(.30,.32,.42)*skyFill+beam*.5+tame(flash,.6)*.75+vec3(.3,.36,.5)*storm;
   float fog=wide?airy(smoothstep(mix(345.,190.,weather.z),mix(2630.,980.,weather.z),far))*.95:smoothstep(mix(145.,95.,weather.z),mix(1100.,530.,weather.z),far)*.8;
 air=mist(normalize(place.xy-eye.xy))*fog;
 color.rgb*=1.-fog;litTint=color.rgb*lightUp*(1.-fog*.4);fire*=1.-fog*.55;
 if(color.a<=0.&&fire==0.)gl_Position=vec4(2.,2.,2.,1.);
}`;
const puffFS=`#version 300 es
precision highp float;
precision mediump sampler2DArray;
uniform sampler2DArray films;
uniform sampler2D grain;
uniform float hdr;
in vec2 at;
flat in vec4 color;
flat in vec3 litTint,air;
flat in vec3 play;
flat in float seed;
in float height;
flat in float fire;
out vec4 frag;
vec2 cell(vec2 p,float n,float rim){
 return (vec2(mod(n,8.),floor(n/8.))+clamp(vec2(p.x,-p.y)*.5+.5,rim,1.-rim))/8.;
}
vec3 look(vec2 p,float n){return texture(films,vec3(cell(p,n,.006),play.z)).rgb;}
// The existing grain texture supplies four random corners and the GPU
// blends them in one lookup. Sample the base level so the film stays crisp.
float grit(vec2 p){
 vec2 i=floor(p),f=fract(p);
 return textureLod(grain,(i+f*f*(3.-2.*f)+.5)/256.,0.).r;
}
void main(){
 vec2 p=at;
 float torn=0.;
 // The film rolls up into smooth balls. Tear a burst while it plays: bend it,
 // then eat into its edge, so flames lick out and no two of them look alike.
 if(play.z<.5){
  float run=(play.x+play.y)*.055;
  vec2 q=at*5.+seed;
  vec2 bend=vec2(grit(q-vec2(0.,run)),grit(q+vec2(19.7,7.3-run)))-.5;
  bend+=.55*(vec2(grit(q*2.7+bend*2.-vec2(0.,run*2.)),grit(q*2.7+vec2(5.1,31.4-run*2.)))-.5);
  p+=bend*vec2(.20,.24)*(1.-.62*smoothstep(12.,34.,play.x));
  torn=grit(q*2.1+bend*4.-vec2(0.,run*3.))*.62+grit(q*5.3-vec2(0.,run*5.))*.38;
 }
 vec3 v=mix(look(p,play.x),look(p,min(63.,play.x+1.)),play.y);
 if(play.z<.5){
  float deep=textureLod(films,vec3(cell(p,play.x,.06),0.),3.2).r;
  float left=smoothstep(torn*.86-.06,torn*.86+.20,deep);
  v.r*=left;v.b*=left*mix(.62,1.28,smoothstep(.25,.75,torn));
 }
 float base=smoothstep(-.15,1.,height);
 float cover=v.r*color.a*base,t=v.b*abs(fire)*base;
 if(cover+t<.003)discard;
 // Thin edges let more light through than the thick middle.
 vec3 smoke=litTint*(.34+1.10*v.g)+air;
 // Fire deep inside lights the smoke around it.
 if(fire>0.){float ember=textureLod(films,vec3(cell(p,play.x,.06),play.z),3.).b;smoke+=vec3(.95,.27,.055)*ember*fire*(.25+.75*v.g)*.55;}
 vec3 hot=fire<0.?color.rgb*t*2.2+t*t*.8:vec3(1.42,.27,.025)*t*(.35+.65*t)+vec3(.95,.74,.13)*t*t*t+vec3(.25,.42,.55)*pow(t,7.);
 vec3 c=smoke*cover*(1.-.55*min(1.,t))+hot*(.85+hdr*.35);
 frag=vec4(c,cover);
}`;
// Fire pools and scorch marks have immutable contours. Reuse the exact
// triangle order, including the ear clipping for concave silhouettes.
const contourOrders=new WeakMap();
function triangleOrder(points){
 if(points.length<5)return null;
 if(!Object.isFrozen(points))return triangulate(points);
 let order=contourOrders.get(points);
 if(order===undefined){order=triangulate(points);contourOrders.set(points,order);}
 return order;
}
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
// Hold the frame rate by drawing smaller when a machine really falls behind.
// One long frame is only a stumble: it takes most of a second of late frames
// to lose sharpness, and a few good seconds to win it back. A size that failed
// lately is tried again less and less often, so the picture never flickers
// between two sizes. Frames that arrive slowly but evenly at the smallest size
// are being capped by something else (a battery saver, for instance), so full
// detail comes back.
function pacer(count){
 let mean=1/60,real=1/60,uneven=0,level=0,held=0,behind=0,missed=0,wait=4,climbed=false,failed=false,capped=false,trial=false,even=0;
 const go=n=>{level=n;held=behind=missed=0;};
 return dt=>{
  if(!(dt>0)||dt>.12)return level;
  const beat=Math.min(dt,.036);
  mean+=(beat-mean)*.06;real+=(dt-real)*.06;uneven+=(Math.abs(dt-real)-uneven)*.06;held+=dt;
  even=Math.abs(dt-1/30)<.0025?even+1:0;
  // Safari holds every page to 30 frames a second in Low Power Mode. A smaller
  // picture cannot help with that, so once it is known, 30 counts as on time.
  if(capped&&mean<.024)capped=false;
  behind=(capped?real>.038:mean>.0205)?behind+dt:0;
  // A frame missed here and there for seconds on end is worth one small step.
  missed=!level&&!capped&&mean>.0182&&uneven>.0015?missed+dt:0;
  if(trial&&held>1.5){trial=false;if(even>14){capped=true;go(0);return level;}}
  if(behind>.7||missed>3){
   // Perfectly even and exactly 30: try the smallest size once to find out why.
   if(!level&&!capped&&even>14){trial=true;go(count-1);}
   else if(level<count-1){
    // A size that has just proved too much is left alone for longer each time.
    if(climbed&&held<8){wait=Math.min(90,wait*5);failed=true;}
    climbed=false;go(level+1);
   }else if(held>3&&uneven<.0015&&!capped){capped=true;go(0);}
  }else if(level&&(capped?real<.035:mean<.0174)&&held>(climbed?8:wait)){climbed=true;go(level-1);}
  // The slowdown has passed once a larger size holds.
  else if(held>45&&(climbed||!failed)){wait=4;failed=false;}
  return level;
 };
}
// Scenery models: many copies of a few shapes. Each copy has a place, a size,
// a turn (as a quaternion, so a knocked bin can tumble), a tint and a presence.
const propVS=common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec2 corner;
layout(location=2) in vec2 fold;
layout(location=3) in vec4 place;
layout(location=4) in vec4 turn;
layout(location=5) in vec4 dye;
uniform float flip,unit,finishKind;
uniform vec4 breeze; // which way the wind blows, how hard, and the match clock
out vec3 world,normal;
out vec2 uv;
out float rise;
flat out vec4 tint;
vec3 spin(vec3 v){return v+2.*cross(turn.xyz,cross(turn.xyz,v)+turn.w*v);}
// How far the wind moves a leaf that grows this high. The foot stays where it
// is. A gust crosses the map as a slow wave, and each plant keeps its own beat.
vec3 blown(vec3 off,float high){
 float t=breeze.w,beat=fract(dot(place.xy,vec2(.0137,.0191)))*6.283;
 float gust=.62+.38*sin(t*.62-dot(place.xy,vec2(.0033,-.0016)))*sin(t*.23+beat*.3);
 float give=finishKind<3.5?high*.26:finishKind<4.5?high*high/(high+34.)*.20:finishKind<5.5?high*high*.00043:high*(.018+high*.00026);
 float along=give*gust*(.62+.38*sin(t*(finishKind<4.5?2.9:1.55)+beat)),wide=give*gust*.34*sin(t*(finishKind<4.5?2.3:1.13)+beat*1.7);
 vec3 move=vec3(breeze.xy*along+vec2(-breeze.y,breeze.x)*wide,0.);
 // The leaves shiver on top of that, except on the trunk.
 bool bark=finishKind>4.5&&finishKind<5.5&&corner.x>.875&&corner.y>.5;
 if(!bark)move+=vec3(sin(t*6.1+off.y*.23+beat),cos(t*5.3+off.x*.27+beat),sin(t*7.3+(off.x+off.y)*.19))*gust*min(high,46.)*(finishKind<4.5?.012:.009);
 move*=breeze.z;
 // Grass lies down and away from a car that drives over it.
 if(finishKind<3.5)for(int i=0;i<carCount;i++){
  vec2 d=place.xy+off.xy-car[i].xy;
  float m=dot(d,d);
  if(m<3136.&&abs(lamps[i].y-place.z)<16.){
   float k=1.-m/3136.;k*=k;
   move.xy+=d/sqrt(m+9.)*high*.95*k;move.z-=high*.62*k;
  }
 }
 return move;
}
void main(){
 rise=pos.z*unit;
 world=place.xyz+spin(pos*(unit*place.w));
 if(finishKind>2.5&&breeze.z>0.)world+=blown(world-place.xyz,max(0.,rise*place.w));
 vec3 n=vec3(fold,1.-abs(fold.x)-abs(fold.y));
 float under=max(-n.z,0.);
 n.xy+=vec2(n.x<0.?under:-under,n.y<0.?under:-under);
 normal=spin(n);uv=corner;tint=dye;
 vec3 d=vec3(world.xy,world.z*flip)-eye;
 float a=dot(d.xy,forward),side=dot(d.xy,vec2(-forward.y,forward.x));
 float up=a*tilt.x+d.z*tilt.y,depth=a*tilt.y-d.z*tilt.x;
 gl_Position=vec4(lens.xy*depth+vec2(side,up)*lens.zw,(wide?1.0034:1.009)*depth-12.,depth);
}`;
const propFS=common+skyline+`
uniform float flip,hdr,smoothed,finishKind,reflectionReach; // scenery 0, collectible 1, supply crate 2, ground cover 3, bush 4, tree 5
uniform sampler2D skin,street;
in vec3 world,normal;
in vec2 uv;
in float rise;
flat in vec4 tint;
out vec4 frag;
void main(){
 float rangeXY=length(world.xy-eye.xy);
 // The road is a backdrop without depth, so buried parts must hide themselves.
 if(rangeXY>=2820.||world.z<0.)discard;
 float reflectionFade=flip<0.&&reflectionReach<2820.?1.-smoothstep(reflectionReach-160.,reflectionReach+160.,rangeXY):1.;
 if(reflectionFade<=0.)discard;
 float presence=tint.a*reflectionFade,thin=1.;
 if(presence<1.){
  // Screen-door fade needs no sorting and keeps the distant cutoff soft.
  ivec2 q=ivec2(gl_FragCoord.xy)&3;
  int a=q.x^q.y,b=((a&1)<<3)|((q.y&1)<<2)|(a&2)|((q.y&2)>>1);
  thin=smoothed>0.?clamp(presence+(float(b)-7.5)/64.,0.,1.):1.;
  if(smoothed>0.?thin<.12:presence<=(float(b)+.5)/16.)discard;
 }
 vec4 c=texture(skin,uv);
 // Alpha says what a texel is: a light, a fixed colour, or paint to be tinted.
 float lamp=1.-smoothstep(.53,.70,c.a),coat=smoothstep(.79,.96,c.a),gloss=1.;
 if(finishKind>2.5){
  // On a leaf sheet alpha is the gap between leaves instead. Averaging thins
  // it out with distance, so far leaves are given back what they lost.
  vec2 texel=uv*vec2(textureSize(skin,0)),du=dFdx(texel),dv=dFdy(texel);
  float hole=(c.a-.1)/.9*(1.+.17*clamp(.5*log2(max(dot(du,du),dot(dv,dv))),0.,5.));
  // A spray of leaves seen edge-on would be a streak. The core stands behind it.
  bool spray=finishKind<5.5?uv.x<.75:uv.y<.75?uv.x<.75:uv.x>.875&&uv.y<.875;
  if(finishKind>3.5&&spray)hole*=smoothstep(.06,.32,abs(dot(normalize(cross(dFdx(world),dFdy(world))),normalize(eye-world))));
  hole=smoothed>0.?clamp((hole-.5)/max(fwidth(hole),.06)+.5,0.,1.):step(.5,hole);
  thin*=hole;
  if(thin<.12)discard;
  lamp=0.;gloss=.28;
  coat=finishKind>4.5&&uv.x>.875&&uv.y>.5?0.:1.;
  if(finishKind>5.5){
   // Pots and palms: only the blossom is tinted, and the last corner is bulbs.
   lamp=uv.x>.875&&uv.y>.875?1.:0.;
   coat=uv.x>.875&&uv.y<.875&&uv.y>.75?1.:0.;
   // Light comes through a leaf from behind.
   if(uv.x<.5&&uv.y>.75)c.rgb*=1.+.35*max(0.,dot(normalize(world-eye),keyWay()));
  }
 }
 vec3 base=mix(c.rgb,c.rgb*tint.rgb,coat),n=normalize(normal),viewDir=normalize(eye-world);
 base=sunlit(base);
 // Leaves are painted blue-green for the night.
 if(day.x>0.&&finishKind>2.5)base*=vec3(1.16,1.,.70);
 // Grass is darkest where it meets the soil, so a clump sits in the ground.
 if(finishKind==3.)base*=mix(.30,1.18,smoothstep(0.,11.,rise));
 if(finishKind==2.){
  // Only the yellow rails take the supply color. Leave the latches, black
  // stripes and white chevrons alone so the crate reads from all sides.
  float rail=smoothstep(.11,.35,c.g-c.b)*smoothstep(.04,.17,c.r-c.g);
  base=mix(c.rgb,tint.rgb*c.r,rail);
 }
 if(snow>0.&&(finishKind<.5||finishKind>2.5))base=mix(base,fresh*(.9+.2*noiseAt(world.xy*.13)),snow*(1.-lamp)*smoothstep(.42,.80,n.z+.22*(noiseAt(world.xy*.21+world.z*.1)-.5))*.88);
 float light=0.;
 for(int i=0;i<carCount;i++)light+=headlights(world.xy,world.z,i);
 light*=ceiling(light,1.14,.3);
 vec3 pools=localLight(world.xy)*(1.-dim*.75),bounce=vec3(.65,.56,.41)*light+pools+combatLit(world,n);
 vec3 key=keyWay(),tone=keyTint();
 float sun=daylight(world,rangeXY,6.);
 vec3 fill=(venue==0||venue==4?vec3(1.02,1.02,1.16):vec3(.92,.92,.98))*skyFill*(.84+.26*n.z);
 fill*=.80+.20*sun;
 fill*=mix(vec3(1.),vec3(1.17,1.06,.86),day.x*(1.-.7*max(0.,n.z)));
 fill+=tone*(1.08*sun*max(0.,dot(n,key))-.10);
 fill+=district(world.xy).rgb*.78*(1.-smoothstep(50.,180.,world.z));
 if(wide)fill+=lampLight(street,(world.xy-limits.xy)/limits.zw)*1.35*(1.-smoothstep(70.,250.,world.z))*(.75+.5*max(0.,n.z));
 fill*=1.-dim*.62;
 vec3 col=base*(max(fill,.12)+bounce*(.72+.5*max(0.,dot(n,viewDir))))+bounce*.05;
 // Rain leaves a sheen, strongest at a glancing angle.
 vec3 r=reflect(-viewDir,n);
 float edge=1.-clamp(dot(viewDir,n),0.,1.);edge*=edge;edge*=edge;
 col+=tone*pow(max(0.,dot(r,key)),16.)*.16*sun*gloss;
 if(r.z>-.02)col+=skyAt(r,5.)*(.04+.30*edge)*.55*gloss;
 col+=vec3(.14,.18,.28)*storm*(.4+.6*max(0.,n.z));
 // Lamplight through a window is never pure yellow.
 vec3 shine=vec3(c.rg,max(c.b,.50*min(c.r,c.g)));
 col=mix(col,shine*(1.05+hdr*.50)*(1.-dim*.60)*(1.-.34*day.x),lamp);
 // Collectibles keep their identifying paint in deep shade. A narrow rim
 // catches light as they turn, without washing out the printed symbols.
 if(finishKind==1.){
  vec3 enamel=base*(1.15+.22*max(0.,n.z)+edge*.72);
  col=max(col,enamel)+tone*edge*.27+vec3(.22,.20,.14)*pow(max(0.,dot(r,normalize(vec3(-.2,.55,.8)))),18.);
 }
 vec2 out2=normalize(world.xy-eye.xy);
  col=mix(col,mist(out2),airy(smoothstep(mix(345.,190.,weather.z),mix(2630.,980.,weather.z),rangeXY))*mix(.97,.86,lamp));
 if(rangeXY>1970.)col=mix(col,horizonColor(normalize(world-eye)),smoothstep(1970.,2820.,rangeXY));
 col*=houseLights(world.xy);
 frag=vec4(col,thin);
}`;
const moodOf=s=>root.LCRSky.mood(venueIndex(s),root.LCRSky.hour(s));
const venueIndex=s=>s.arena==='airport'?6:s.arena==='pier'?5:s.arena==='suburbs'?4:s.arena==='ironworks'?3:s.arena==='drivein'?2:s.arena==='fossil'?1:0;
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
  for(const name of ['eye','forward','tilt','lens','venue','haze','car','lamps','optics','pose','carCount','flashPos','flashCol','storm','weather','roof','brokenLamps','time','dim','boostCol','mood','grain','mirror','dome','detail','fine','span','flip','signs','wide','street','limits','hour','studio','axleLine','day','airTo','airGlow','keyDir','keyCol','skyFill','groundTint','warmCol','sheenCol','cloudCol','snow','presence','hdr','src','px','first','glow','lift','gain','bloom','rush','at','axle','roll','dent','push','damage','paddle','state','door','coat','wrap','shade','grimeLevel','cabin','vents','seat','skin3','hair3','suit3','reflectionReach','finishKind','skin','bump','parts','glowMap','beamMap','films','wreck','struck','veil','unit','plan','smoothed','shadeMap','spillMap','sun','heat','air','umbra','umbraOn','breeze','focus'])u[name]=gl.getUniformLocation(p,name);
  u.dents=gl.getUniformLocation(p,'dents[0]');
  gl.useProgram(p);gl.uniform1i(u.shadeMap,4);gl.uniform1i(u.spillMap,5);
  gl.uniform1i(u.grain,0);gl.uniform1i(u.mirror,1);gl.uniform1i(u.signs,2);gl.uniform1i(u.street,3);gl.uniform1i(u.plan,15);gl.uniform1i(u.dome,9);gl.uniform1i(u.detail,10);gl.uniform1i(u.glowMap,11);gl.uniform1i(u.beamMap,12);gl.uniform1i(u.films,13);gl.uniform1f(u.presence,1);
  return u;
 }
 const scene=program(geomVS,geomFS);
 // The glow pass needs half-float targets. Without them the scene draws
 // straight to the screen, exactly as it did before Build 37.
 const post=gl.getExtension('EXT_color_buffer_float')?glowPass():null;
 // The road's lighting is smooth, so it is worked out on a picture a third of
 // the size and read back once per pixel. Older cards do it in place.
 const road=program(screenVS,background(!!post)),ground=post?groundPass():null;
 gl.useProgram(scene.p);gl.uniform1f(scene.hdr,post?1:0);
 function groundPass(){
  const look=program(screenVS,lightFS),fb=gl.createFramebuffer(),maps=[gl.createTexture(),gl.createTexture()],deep=gl.createRenderbuffer();
  function resize(w,h){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
   gl.bindRenderbuffer(gl.RENDERBUFFER,deep);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,deep);
   maps.forEach((map,i)=>{
    gl.activeTexture(gl.TEXTURE11+i);gl.bindTexture(gl.TEXTURE_2D,map);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,map,0);
   });
   gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No light buffer');
   gl.activeTexture(gl.TEXTURE1);
  }
  function draw(){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,smallW,smallH);
   for(const [unit,map] of maps.entries()){gl.activeTexture(gl.TEXTURE11+unit);gl.bindTexture(gl.TEXTURE_2D,null);}
   // Hills first, so level ground is only worked out where it shows.
   const rolls=active&&land&&hills?.n;
   if(rolls){
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(hills.light.p);gl.uniform1f(hills.light.flip,1);
    drawHills(1);
    gl.depthMask(false);
   }else gl.disable(gl.DEPTH_TEST);
   gl.useProgram(look.p);gl.bindVertexArray(null);
   gl.drawArrays(gl.TRIANGLES,0,3);
   gl.depthMask(true);
   for(const [unit,map] of maps.entries()){gl.activeTexture(gl.TEXTURE11+unit);gl.bindTexture(gl.TEXTURE_2D,map);}
   gl.activeTexture(gl.TEXTURE1);gl.enable(gl.DEPTH_TEST);
  }
  return {look,resize,draw};
 }
 function glowPass(){
  const down=program(screenVS,glowDown),up=program(screenVS,glowUp),out=program(screenVS,grade);
  const far=program(screenVS,farFS),shaft=program(screenVS,shaftFS),dazzle=program(screenVS,dazzleFS);
  gl.useProgram(out.p);gl.uniform1i(out.src,4);gl.uniform1i(out.glow,5);gl.uniform1i(out.air,11);
  gl.useProgram(shaft.p);gl.uniform1i(shaft.glow,5);
  for(const u of [down,up,far,shaft,dazzle]){gl.useProgram(u.p);gl.uniform1i(u.src,4);}
  const most=Math.max(0,...gl.getInternalformatParameter(gl.RENDERBUFFER,gl.R11F_G11F_B10F,gl.SAMPLES));
  const draw=gl.createFramebuffer(),color=gl.createRenderbuffer(),deep=gl.createRenderbuffer();
  const target=()=>({tex:gl.createTexture(),fb:gl.createFramebuffer(),w:0,h:0});
  const full=target(),chain=Array.from({length:5},target),hot=target(),rays=target();
  // The sun, the garage and the optional photo lens share one depth buffer.
  let depth=null,sized=false,works=true;
  function allot(q,w,h,format,layout){
   q.w=w;q.h=h;
   gl.bindTexture(gl.TEXTURE_2D,q.tex);
   gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,layout,gl.HALF_FLOAT,null);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.bindFramebuffer(gl.FRAMEBUFFER,q.fb);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,q.tex,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No glow buffer');
  }
  function resize(w,h){
   gl.activeTexture(gl.TEXTURE4);
   allot(full,w,h,gl.R11F_G11F_B10F,gl.RGB);sized=false;
   // Fine pixels need less smoothing. The glow is soft, so it starts at a
   // quarter of the size.
   const samples=Math.min(most,4);
   w=Math.ceil(w/2);h=Math.ceil(h/2);
   for(const q of chain){w=Math.max(2,Math.ceil(w/2));h=Math.max(2,Math.ceil(h/2));allot(q,w,h,gl.R11F_G11F_B10F,gl.RGB);}
   gl.bindFramebuffer(gl.FRAMEBUFFER,draw);
   for(const [buffer,format,slot] of [[color,gl.R11F_G11F_B10F,gl.COLOR_ATTACHMENT0],[deep,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
    gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,full.w,full.h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
   }
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No scene buffer');
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE1);
  }
  const pass=(u,from,to)=>{
   gl.bindFramebuffer(gl.FRAMEBUFFER,to.fb);gl.viewport(0,0,to.w,to.h);
   gl.bindTexture(gl.TEXTURE_2D,from.tex);gl.uniform2f(u.px,1/from.w,1/from.h);
   gl.drawArrays(gl.TRIANGLES,0,3);
  };
  function measure(){
   if(!works)return false;
   const fresh=!sized;
   if(fresh){
    sized=true;depth||=target();
    gl.activeTexture(gl.TEXTURE4);
    for(const q of [hot,rays])allot(q,chain[0].w,chain[0].h,gl.R11F_G11F_B10F,gl.RGB);
    depth.w=full.w;depth.h=full.h;
    gl.bindTexture(gl.TEXTURE_2D,depth.tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,full.w,full.h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    for(const side of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,side,gl.NEAREST);
    for(const side of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,side,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,depth.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth.tex,0);
    // A card that cannot hand its depth over keeps the plain picture.
    works=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,draw);
    if(!works)return false;
    gl.getError();
   }
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,depth.fb);
   gl.blitFramebuffer(0,0,full.w,full.h,0,0,full.w,full.h,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
   if(fresh&&gl.getError())works=false;
   return works;
  }
  // `look` is the mood's shadow tint, highlight tint and glow strength. `day`
  // says where the sun stands on the screen, and is null at night.
  function show(look,rush,mood=[0,0,0,0],day=null){
   gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);gl.bindVertexArray(null);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,draw);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,full.fb);
   gl.blitFramebuffer(0,0,full.w,full.h,0,0,full.w,full.h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   if(day&&!measure())day=null;
   const focus=view.aperture>0&&(day||measure());
   // The depth image takes the heat map's place on the still camera.
   if(focus&&day)day.heat=0;
   // The smoothed samples are spent. Saying so saves writing them to memory.
   gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);
   gl.activeTexture(gl.TEXTURE4);
   gl.useProgram(down.p);
   chain.forEach((q,i)=>{gl.uniform1f(down.first,i?0:1);pass(down,i?chain[i-1]:full,q);});
   if(day){
    gl.useProgram(far.p);gl.uniform4fv(far.lens,day.lens);gl.uniform2f(far.tilt,day.sp,day.cp);gl.uniform3f(far.eye,day.z,day.floor,1);
    pass(far,depth,hot);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,chain[0].tex);gl.activeTexture(gl.TEXTURE4);
    gl.useProgram(shaft.p);gl.uniform4f(shaft.sun,day.x,day.y,day.power,day.star);pass(shaft,hot,rays);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE4);
   }
   gl.useProgram(up.p);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
   for(let i=chain.length-1;i;i--)pass(up,chain[i],chain[i-1]);
   const [lift,gain,bloom]=look;
   if(day&&(day.power>0||day.star>0)){
    gl.useProgram(dazzle.p);gl.uniform4f(dazzle.sun,day.x,day.y,day.power,day.star);gl.uniform1f(dazzle.time,day.time);
    gl.uniform3fv(dazzle.keyCol,day.tint.map(v=>v/(bloom*1.12)));pass(dazzle,rays,chain[0]);
   }
   gl.disable(gl.BLEND);
   gl.useProgram(out.p);gl.uniform3fv(out.lift,lift);gl.uniform3fv(out.gain,gain);
   gl.uniform1f(out.bloom,bloom*1.12);gl.uniform1f(out.rush,rush);gl.uniform4fv(out.mood,mood);
   gl.uniform1f(out.heat,day?.heat||0);gl.uniform1f(out.time,day?.time||0);
   if(focus){
    gl.uniform4f(out.focus,view.subject,view.aperture,view.z-ashore,lastBoard.full?1.0034:1.009);
    gl.uniform4fv(out.lens,view.lens);gl.uniform2f(out.tilt,view.sp,view.cp);
    gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_2D,depth.tex);
   }else{
    gl.uniform4f(out.focus,0,0,0,0);
    if(day?.heat){gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_2D,hot.tex);}
   }
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,chain[0].tex);
   gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,full.tex);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
   gl.drawArrays(gl.TRIANGLES,0,3);
   // Nothing stays bound that the next frame draws into.
   if(focus||day?.heat){gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_2D,null);}
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,null);
   gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);
   gl.activeTexture(gl.TEXTURE1);gl.depthMask(true);
  }
  return {draw,resize,show,full,samples:Math.min(most,4),focus:()=>works};
 }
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
 const paving=gl.createTexture();
 gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,paving);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.activeTexture(gl.TEXTURE1);
 // Only one rivalry poster lives on the GPU. Its slot is a small strip
 // in the existing sign atlas and shares lighting, fog, depth and reflections.
 let posterTicket=0,posterKey='',posterY=0,atlasHeight=0,posterLead;
 function printPoster(s){
  const lead=s.air?.lead;if(!lead||lead===posterLead)return;
  const d=root.LCRDrivers?.cast[lead.type];
  if(!d||!s.air.sign||!posterY||typeof Image!=='function')return;
  posterLead=lead;
  const key=[d.id,lead.you,lead.them].join('-');
  if(posterKey===key)return;
  posterKey=key;
  const sheet=document.createElement('canvas'),image=new Image(),ticket=++posterTicket;
  sheet.width=640;sheet.height=224;
  const g=sheet.getContext('2d');
  const put=portrait=>{
   if(ticket!==posterTicket||gl.isContextLost())return;
   g.fillStyle='#131524';g.fillRect(0,0,640,224);
   g.fillStyle='#fdbe30';g.fillRect(4,4,632,216);
   g.fillStyle='#15131c';g.fillRect(10,10,620,204);
   if(portrait)g.drawImage(image,0,0,image.width/2,image.height,13,13,198,198);
   else{
    g.fillStyle='#c7271e';g.fillRect(13,13,198,198);
    g.fillStyle='#fff4cf';g.font='900 68px Arial';g.fillText('87.3',40,136,145);
   }
   g.fillStyle='#ffbd22';g.font='800 32px "Barlow Condensed",sans-serif';
   g.fillText(lead.you&&lead.them?'MATCH POINT':'87.3 FM   /   ON AIR',232,54,376);
   g.fillStyle='#fff4d2';g.font='800 62px "Barlow Condensed",sans-serif';g.fillText(d.name.toUpperCase(),229,121,380);
   g.fillStyle='#ae2116';g.fillRect(231,140,377,58);
   g.fillStyle='#fff4d2';g.font='800 39px "Barlow Condensed",sans-serif';
   g.fillText('YOU   '+lead.you+'   –   '+lead.them+'   RIVAL',258,182,331);
   g.fillStyle='#11112630';for(let i=0;i<224;i+=5)g.fillRect(0,i,640,1);
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,signs);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,posterY,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
   gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE1);
   panels.set('air:rival',[[4,4],[636,4],[636,220],[4,220]].map(([x,y])=>[x/1536,(posterY+y)/atlasHeight]));
   redraw();
  };
  image.onload=()=>put(true);image.onerror=()=>put(false);
  if(root.location?.protocol==='file:')put(false);else image.src='drivers/'+d.id+'.webp?v=73';
 }
 // Draw the actual shop names into the existing sign atlas. A solid keyline
 // survives the smallest mip levels better than blurred letters on a dark wall.
 function shopSign(g,x,y,name,ink,bg,style){
  const works=style==='foundry'||style==='smelter'||style==='depot'||style==='garage'||style==='quarry';
  const lodge=style==='lodge'||style==='camp'||style==='suburb'||style==='midway';
  const disc=style==='record'||style==='radio',marquee=style==='cinema'||style==='arcade'||style==='bowling';
  const marine=style==='ferry',diner=style==='diner'||style==='gas'||style==='motel'||style==='service';
  g.save();g.translate(x,y);
  g.fillStyle=bg;g.fillRect(0,0,384,96);
  const line=(points,color,width)=>{
   g.strokeStyle=color;g.lineWidth=width;g.beginPath();
   for(let i=0;i<points.length;i+=2)if(i)g.lineTo(points[i],points[i+1]);else g.moveTo(points[i],points[i+1]);
   g.stroke();
  };
  const ring=(x,y,r,c,w)=>{g.lineWidth=w;g.strokeStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();};
  g.strokeStyle=ink;g.lineWidth=2.8;g.strokeRect(8,7,368,82);
  g.fillStyle=ink;g.globalAlpha=.16;g.fillRect(10,9,364,11);g.globalAlpha=1;
  if(works){
   for(const side of [0,1])for(let i=0;i<3;i++){
    const cx=side?339:18,cy=21+i*21;
    line([cx,cy+12,cx+21,cy],ink,8);
   }
   g.font='800 67px "Barlow Condensed",Arial,sans-serif';g.fillStyle='#fff0cb';
   g.fillText(name,192,51,270);
  }else{
   // Simple silhouettes stay readable on the angled signs at street speed.
   const dot=(u,v,r,color=ink)=>{g.beginPath();g.arc(u,v,r,0,Math.PI*2);g.fillStyle=color;g.fill();};
   if(style==='arcade'&&/TICKET|PRIZE|GIFT/.test(name)){
    line([23,30,79,30,79,41,72,47,79,54,79,66,23,66,23,54,30,47,23,41,23,30],ink,4);
    for(let j=0;j<3;j++)line([60,35+j*10,60,40+j*10],'#ffe7a4',3);
    ring(44,48,7,ink,3);
   }else if(style==='arcade'){
    line([27,57,73,57,78,71,23,71,27,57],ink,4);
    line([48,56,40,33],ink,6);dot(39,29,10,ink);
    dot(36,26,3,'#ffefd3');dot(65,50,4,'#ffd779');
   }else if(style==='cinema'){
    ring(50,46,25,ink,4);ring(50,46,4,'#ffedcb',3);
    for(let i=0;i<5;i++)dot(50+Math.sin(i*1.257)*15,46+Math.cos(i*1.257)*15,4.4);
    line([48,71,83,71],ink,4);
   }else if(style==='bowling'){
    ring(50,48,26,ink,5);dot(40,41,4);dot(50,34,4);dot(53,47,4);
    line([16,68,33,68],ink,2.5);
   }else if(style==='midway'){
    // A snarling fossil skull, with the jaw open towards the marquee.
    line([22,71,23,46,34,27,52,24,78,36,81,47,51,47,43,55,75,62,72,68,42,67,33,73],ink,4);
    line([52,48,56,54,60,48,64,54,68,48,72,54,76,48],'#ffeed3',3);
    dot(43,37,5);
   }else if(style==='suburb'||style==='porch'){
    line([19,46,50,22,82,46,72,39,72,70,29,70,29,39],ink,4.5);
    line([42,70,42,51,57,51,57,70],'#fff6d3',4);line([65,32,65,23,71,23,71,39],ink,4);
   }else if(style==='shop'&&/SHOE|SNEAKER/.test(name)){
    line([24,42,38,42,42,34,59,50,75,54,79,65,24,65,24,42],ink,4);
    line([26,57,77,57],'#fff2d9',3);line([44,47,51,41,44,47,51,50,56,46],ink,3);
   }else if(disc){
    ring(52,48,25,ink,4);ring(52,48,17,ink,2);ring(52,48,6,'#fff8d8',8);
    line([61,66,78,37,78,21],'#fff8d8',3);
   }else if(lodge){
    line([21,65,44,27,64,65,21,65],ink,5);line([51,42,61,28,81,65,68,65],ink,4);
    line([36,42,44,49,51,40],'#fff7dc',4);
   }else if(marine){
    for(let i=0;i<3;i++)line([22,36+i*15,37,29+i*15,52,36+i*15,67,29+i*15,80,36+i*15],ink,5);
   }else{
    const points=[];
    for(let j=0;j<=10;j++){
     const a=j*Math.PI/5-Math.PI/2,r=j%2?12:29;
     points.push(51+Math.cos(a)*r,48+Math.sin(a)*r);
    }
    line(points,ink,4);
    if(diner)line([18,61,85,33],'#fff8e8',3);
   }
   if(marquee)for(let j=0;j<12;j++)for(const y of [14,82]){
    g.fillStyle=j%2?'#ffd891':ink;g.fillRect(91+23.5*j,y-2,6,4);
   }
   g.font=marquee?'400 43px Bungee,Arial,sans-serif':'800 66px "Barlow Condensed",Arial,sans-serif';
   g.fillStyle=ink;g.fillText(name,224,50,268);
  }
  g.restore();
 }
 function printSigns(s){
  ++posterTicket;posterKey='';posterLead=null;
  panels.clear();
  const sheet=document.createElement('canvas'),list=root.LCRStreets.signs(s);
  // Reuse the sign atlas and its mipmaps for the vehicle plates.
  // The small vehicle decals use the same mipmapped lettering as plates.
  const firstDecal=list.length;
  list.push(['TAXI','#17140f','#ffdb64'],['STOP','#fff6dc','#b71114']);
  const firstPlate=list.length;
  for(const plate of ['REWIND','HOOKED','FR33BIE','APEX','RIP-66','NO-BRK','HI-TIDE','NO-KEY','TAXI-87','TILT','LAST STOP'])list.push([plate,'#181b2b',plate==='TAXI-87'?'#f2d249':'#efdfb9']);
  // Plates the player can earn. The names match LOOKS in game.js.
  for(const plate of ['ROOKIE','HUNTER','S-RANK','NIGHT','ENDLESS','LEGEND','APEX-1','GOLD-6','CHAMP','MAYHEM','CROWN','EVEN','STUNT'])list.push([plate,'#181b2b',plate==='LEGEND'||plate==='GOLD-6'||plate==='CHAMP'||plate==='CROWN'?'#ffcf4a':plate==='EVEN'?'#6efff4':'#efdfb9']);
  const cols=4,rows=Math.max(1,Math.ceil(list.length/cols));
  posterY=rows*96;atlasHeight=posterY+(root.LCRSignal?224:0);
  sheet.width=cols*384;sheet.height=atlasHeight;
  const g=sheet.getContext('2d');
  g.textBaseline='middle';g.textAlign='center';
  list.forEach(([name,color,bg,style],i)=>{
   const x=(i%cols)*384,y=Math.floor(i/cols)*96;
   const plate=i>=firstPlate;
   const decal=i>=firstDecal&&!plate;
   if(style)shopSign(g,x,y,name,color,bg,style);
   else{
    g.fillStyle=bg;g.fillRect(x,y,384,96);
    // A plate is all lettering: a frame line would only blur into it.
    if(!plate){g.fillStyle=color;g.fillRect(x+7,y+8,370,2);g.fillRect(x+7,y+86,370,2);}
    g.fillStyle=color;
    g.shadowColor=color;g.shadowBlur=i>=firstDecal?0:4;
    g.font=decal?'900 92px Arial, sans-serif':plate?'800 104px "Barlow Condensed", Arial, sans-serif':'800 64px "Barlow Condensed", Arial, sans-serif';
    if(decal){g.save();g.translate(x+192,y+50);g.scale(1.38,1);g.fillText(name,0,0,243);g.restore();}
    else if(plate){g.save();g.translate(x+192,y+53);const wide=Math.min(1.36,336/Math.max(1,g.measureText(name)?.width||1));g.scale(wide,1);g.fillText(name,0,0);g.restore();}
    else g.fillText(name,x+192,y+50,345);
    g.shadowBlur=0;
   }
   panels.set(plate?i-firstPlate<11?i-firstPlate:'plate:'+name:decal?'car:'+name:name,[[x+3,y+4],[x+381,y+4],[x+381,y+92],[x+3,y+92]].map(([u,v])=>[u/sheet.width,v/sheet.height]));
  });
  if(root.LCRSignal){
   // The broadcast van and bus shelter use true, two-sided enamel signs.
   // Keep them clear of the portrait region when a new rival takes the lead.
   const plate=(key,x,width,label,fill,ink,size)=>{
    const y=posterY+16;
    g.fillStyle=fill;g.fillRect(x,y,width,168);
    g.strokeStyle=ink;g.lineWidth=5;g.strokeRect(x+9,y+9,width-18,150);
    g.fillStyle=ink;g.font='900 '+size+'px "Barlow Condensed",sans-serif';
    g.fillText(label,x+width/2,y+86,width-42);
    panels.set('air:'+key,[[x+2,y+2],[x+width-2,y+2],[x+width-2,y+166],[x+2,y+166]].map(([u,v])=>[u/sheet.width,v/sheet.height]));
   };
   plate('fm',660,555,'87.3  FM','#311a54','#ffe09a',132);
   plate('route',1240,190,'13','#ffbf31','#242035',142);
  }
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,signs);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE1);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,street);
  // Painted roads and lamp pools, with the way across each road beside them.
  const roads=root.LCRStreets.surface(s),{width:w,height:h}=roads,marks=roads.getContext('2d').getImageData(0,0,w,h).data;
  root.LCRStreets.across(s,w).forEach((k,i)=>{marks[i*4+3]=k;});
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,marks);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,paving);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,root.LCRStreets.plan(s));
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE1);
 }
 const mirror=gl.createTexture(),fb=gl.createFramebuffer(),depth=gl.createRenderbuffer();
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mirror);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 // The reflections are drawn at half size with smoothed edges, then resolved
 // into the mirror. Once frames run late they go back to a plain third.
 const wet=gl.createFramebuffer(),wetColor=gl.createRenderbuffer(),wetDepth=gl.createRenderbuffer();
 const wetMost=post?Math.max(0,...gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[]):0;
 let smallW=0,smallH=0,scale=1,requestedScale=1,scaledBy=0,mirrorW=0,mirrorH=0,wetSmooth=false;
 function size(w,h,share){
  // Even writing the same dimensions clears the WebGL drawing buffer.
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  scaledBy=share;
  w=Math.ceil(w*share);h=Math.ceil(h*share);
  smallW=Math.ceil(w/3);smallH=Math.ceil(h/3);
  wetSmooth=wetMost>1&&scale===1;
  // A very large screen has pixels enough in a third: there only the edges gain.
  const finer=wetSmooth&&w*h<2.6e6;
  mirrorW=finer?Math.ceil(w/2):smallW;mirrorH=finer?Math.ceil(h/2):smallH;
  // Lamps keep their extra brightness in the wet road as well.
  if(post)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,mirrorW,mirrorH,0,gl.RGBA,gl.HALF_FLOAT,null);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mirrorW,mirrorH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,mirrorW,mirrorH);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,mirror,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No reflection buffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER,wet);
  for(const [buffer,format,slot] of wetMost>1?[[wetColor,gl.RGBA16F,gl.COLOR_ATTACHMENT0],[wetDepth,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]:[]){
   gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
   // Hand the memory back while the plain mirror is in use.
   gl.renderbufferStorageMultisample(gl.RENDERBUFFER,Math.min(wetMost,4),format,wetSmooth?mirrorW:1,wetSmooth?mirrorH:1);
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
  }
  if(wetSmooth&&gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)wetSmooth=false;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  ground?.resize(smallW,smallH);post?.resize(w,h);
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
 const solids=batch(),glass=batch(),adds=batch(),cars=new Float32Array(48),lamps=new Float32Array(48),optics=new Float32Array(48),pose=new Float32Array(24),flashPos=new Float32Array(32),flashCol=new Float32Array(32);
 // One resident arena. Each range is a whole block or landmark. Keep the
 // original order in both passes and reuse GPU storage on a change of map.
 const blocks=batch(),glows=batch();
 let recording=false,laying=false,resident=null,coated=0,shadowed=0,active=false,standing=[];
 const ranges=[],fading=[];
 // The land under a map with real hills, or null on flat ground.
 let land=null,hills=null;
 function hillside(s){
  land=root.LCRHills?.landOf(s)||null;
  if(!land)return;
  if(!hills){
   const wet=program(hillVS,wetHillFS),look=program(hillVS,background(!!ground,true)),light=ground?program(hillVS,hillLightFS):null;
   hills={look,wet,light,vao:gl.createVertexArray(),verts:gl.createBuffer(),order:gl.createBuffer(),n:0,parts:[],seen:[]};
   looks.push(...[look,wet,light].filter(Boolean));
  }
  const m=root.LCRHills.mesh(land);
  gl.bindVertexArray(hills.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,hills.verts);gl.bufferData(gl.ARRAY_BUFFER,m.verts,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,hills.order);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.order,gl.STATIC_DRAW);
  gl.bindVertexArray(null);hills.n=m.order.length;hills.parts=m.parts;hills.seen=[];
 }
 // During the scene, units 4 and 5 are idle until the final glow composite.
 // Reuse them for one resident arena. Neither image is remade while driving.
 const lightField=staticLighting();
 function staticLighting(){
  const shade=gl.createTexture(),spill=gl.createTexture(),fb=gl.createFramebuffer();
  let cast=null,sow=null,posts=null,drawn='',allocated=0;
  const edge=root.matchMedia?.('(pointer: coarse)').matches?1024:2048;
  function bind(){
   gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,shade);
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,spill);
   gl.activeTexture(gl.TEXTURE1);
  }
  function filter(){
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  }
  // Complete, neutral samplers for a compact circuit opened before a full map.
  bind();gl.activeTexture(gl.TEXTURE4);filter();
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  function neutralDepth(){
   // This replaces the storage itself. The next map must allocate it again.
   allocated=0;
   gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT16,1,1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_SHORT,new Uint16Array([65535]));
  }
  neutralDepth();gl.activeTexture(gl.TEXTURE5);filter();
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  gl.activeTexture(gl.TEXTURE1);
  function bake(s){
   cast??=program(castVS,castFS);
   // Only daylight needs room for the close picture as well.
   const b=s.bounds,n=edge/2,rows=moodOf(s).day?2:1;
   drawn='';
   bind();gl.activeTexture(gl.TEXTURE5);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,root.LCRStreets.spill(s,n));
   gl.activeTexture(gl.TEXTURE4);
   if(allocated!==rows)gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT16,edge,edge*rows,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_SHORT,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shade,0);
   gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);neutralDepth();gl.activeTexture(gl.TEXTURE1);return;
   }
   allocated=rows;
   gl.viewport(0,0,edge,edge);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
   gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.useProgram(cast.p);gl.uniform3fv(cast.keyDir,moodOf(s).key);
   gl.uniform4f(cast.limits,b.left,b.top,b.width,b.height);
   gl.bindVertexArray(blocks.vao);
   // Leave out stand-in blocks, moving set pieces and anything that can fall.
   // A landmark's plain mesh still casts for the model drawn in its place.
   let start=0,count=0;
   for(const q of ranges){
    if(!q.count)continue;
    if(q.box.z>8&&(!q.standin||q.only||q.mesh)&&q.mesh!=='gallery'&&q.mesh!=='ribcage'&&q.mesh!=='subhouse'){
     if(!count)start=q.a;
     count+=q.count;
    }else if(count){gl.drawArrays(gl.TRIANGLES,start,count);count=0;}
   }
   if(count)gl.drawArrays(gl.TRIANGLES,start,count);
   gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE1);
  }
  // By day whatever stands near the lens throws a shadow too: trees, rocks,
  // barrels, pumps and street furniture. Drawn again only when the lens has
  // moved on, a model has arrived, or something near was knocked about.
  function follow(s,key,outline,restless,arrived,fallen){
   if(allocated!==2)return;
   const list=knockables(s);
   let state=0;
   for(const p of list)state=state*31+(stands(p,s)?1:2)|0;
   const stamp=[umbra[0],umbra[1],arrived,fallen,state,listings].join();
   if(stamp===drawn&&!restless)return;
   drawn=restless?'':stamp;
   const half=SPAN/2,u=key[0]/key[2],v=key[1]/key[2];
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
   gl.viewport(0,edge,edge,edge);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,edge,edge,edge);
   gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);
   const aim=q=>{gl.useProgram(q.p);gl.uniform3fv(q.keyDir,key);gl.uniform4f(q.limits,umbra[0]-half,umbra[1]-half,SPAN,SPAN);};
   if(outline){
    const near=list.filter(p=>stands(p,s)&&Math.abs(p.x+p.w/2-(p.baseZ||0)*u-umbra[0])<half+400&&Math.abs(p.y+p.h/2-(p.baseZ||0)*v-umbra[1])<half+400).map(p=>outline(s,p));
    const size=near.reduce((n,q)=>n+q.length,0);
    if(size){
     const all=new Float32Array(size);let at=0;
     for(const q of near){all.set(q,at);at+=q.length;}
     if(!posts){
      posts={vao:gl.createVertexArray(),buffer:gl.createBuffer()};
      gl.bindVertexArray(posts.vao);gl.bindBuffer(gl.ARRAY_BUFFER,posts.buffer);
      gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
     }
     aim(cast);gl.bindVertexArray(posts.vao);gl.bindBuffer(gl.ARRAY_BUFFER,posts.buffer);
     gl.bufferData(gl.ARRAY_BUFFER,all,gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,size/3);
    }
   }
   if(stock){
    sow??=program(sowVS,sowFS);aim(sow);gl.uniform1i(sow.skin,14);
    stock.cast(sow,umbra[0],umbra[1],half,u,v,fallen);
   }
   gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE1);
  }
  return {bake,bind,follow};
 }
 // What can be broken, and is therefore missing from the picture of the arena.
 // A replay shares the match's map, so a piece may be broken only later on.
 const umbra=new Float32Array(4),breakables=new WeakMap();
 let umbraOn=0,listings=0;
 const stands=(p,s)=>!p.broken||p.brokenAt>s.time;
 function knockables(s){
  // The driving lesson takes a crate away and sets another one down.
  const last=s.props[s.props.length-1],kept=breakables.get(s.props);
  if(kept&&kept.last===last&&kept.count===s.props.length)return kept.list;
  const list=s.props.filter(p=>!p.style&&p.feature!=='signal'&&p.feature!=='container'&&p.feature!=='nightCollapse');
  breakables.set(s.props,{list,last,count:s.props.length});listings++;
  return list;
 }
 // Where the close picture belongs, on the ground the car is on.
 function overcast(s){
  umbraOn=air.day&&s.full?1:0;
  if(!umbraOn)return;
  const [a,b,c]=air.key,z=s.hills?.length?root.LCRArenas.terrainAt(s,view.x,view.y).z:0;
  umbra[2]=view.x+view.fx*AHEAD-z*a/c;umbra[3]=view.y+view.fy*AHEAD-z*b/c;
  umbra[0]=Math.round(umbra[2]/STEP)*STEP;umbra[1]=Math.round(umbra[3]/STEP)*STEP;
 }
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
  const nearSq=x*x+y*y;
  if(nearSq>2821*2821)return false;
  // The reflection pass uses the same nearest point on this box.
  q.beyondMirror=view.pressure>0&&nearSq>(view.reflectionReach+160)**2;
  const a=dx*view.fx+dy*view.fy,side=dy*view.fx-dx*view.fy;
  const depth=(a+view.ax*q.rx+view.ay*q.ry)*view.cp+view.eyeDepth+view.pitch*q.z;
  const margin=view.ay*q.rx+view.ax*q.ry+q.r+2;
  return depth>0&&side<=depth*view.right+margin&&-side<=depth*view.left+margin;
 }
 const view={};
 // What the hills hide this frame, and where they leave level road in view.
 let over=null;
 const behind=q=>!!over&&over.hides(q.mx,q.my,Math.hypot(q.rx,q.ry)+q.r,q.z+q.r);
 // The same for what is drawn afresh each frame. Faces are filed by how far
 // their plane lies from the origin, so each one meets only a handful of others.
 const MANY=8192,filed=new Float32Array(MANY*11),heads=new Int32Array(2048),links=new Int32Array(MANY);
 let count=0;
 function stepped(p,bias,r,g,b){
  if(count>=MANY-1)return bias;
  const n=p.length,a=p[0];let x=0,y=0,z=0;
  if(n===3||n===4){
   // Newell's sum for triangles and quads is the cross product of
   // their diagonals. The short form covers most moving bodywork.
   const b=p[1],c=p[2],d=n===4?p[3]:a;
   const ux=c[0]-a[0],uy=c[1]-a[1],uz=c[2]-a[2],vx=d[0]-b[0],vy=d[1]-b[1],vz=d[2]-b[2];
   x=uy*vz-uz*vy;y=uz*vx-ux*vz;z=ux*vy-uy*vx;
  }else for(let i=0;i<n;i++){const u=p[i],v=p[i+1<n?i+1:0];x+=(u[1]-v[1])*(u[2]+v[2]);y+=(u[2]-v[2])*(u[0]+v[0]);z+=(u[0]-v[0])*(u[1]+v[1]);}

  if(x===0&&y===0){
   if(Math.abs(z)<2)return bias;
   z=1;
  }else{
   let l=Math.sqrt(x*x+y*y+z*z);
   if(l<2)return bias;
   if((Math.abs(z)>1e-3*l?z:Math.abs(x)>1e-3*l?x:y)<0)l=-l;
   x/=l;y/=l;z/=l;
  }
  const d=x*a[0]+y*a[1]+z*a[2],q=Math.abs(z)>.7?0:Math.abs(x)>.7?1:2,U=q===1?1:0,V=q===0?1:2;
  let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;
  for(let i=0;i<n;i++){const u=p[i][U],v=p[i][V];if(u<u0)u0=u;if(u>u1)u1=u;if(v<v0)v0=v;if(v>v1)v1=v;}
  // A sliver narrower than the overlap test can never hide a painted face.
  if(u1-u0<.399||v1-v0<.399)return bias;
  const tone=r*7+g*31+b*101,first=bias,near=Math.round(d*2),way=Math.round(x*16)*73+Math.round(y*16)*179;
  // A plane can only overlap within .12 units. Look across a half-unit
  // bucket boundary only when it is close enough, allowing for float storage.
  const start=Math.round((d-.125)*2),end=Math.round((d+.125)*2);
  for(let h=start;h<=end;h++)for(let e=heads[h+way&2047];e;e=links[e]){
   const k=e*11,gap=filed[k+3]-d;
   if(gap>.12||gap<-.12||Math.abs(filed[k]-x)>.004||Math.abs(filed[k+1]-y)>.004||Math.abs(filed[k+2]-z)>.004||Math.abs(filed[k+9]-tone)<.01||filed[k+10]<=first-.5)continue;
   if(Math.min(filed[k+5],u1)-Math.max(filed[k+4],u0)>.4&&Math.min(filed[k+7],v1)-Math.max(filed[k+6],v0)>.4&&filed[k+8]-1<bias)bias=filed[k+8]-1;
  }
  if(bias<first-12)bias=first-12;
  const e=++count,k=e*11,slot=near+way&2047;links[e]=heads[slot];heads[slot]=e;
  filed[k]=x;filed[k+1]=y;filed[k+2]=z;filed[k+3]=d;filed[k+4]=u0;filed[k+5]=u1;filed[k+6]=v0;filed[k+7]=v1;filed[k+8]=bias;filed[k+9]=tone;filed[k+10]=first;
  return bias;
 }
 // Two faces in one plane flicker: the card cannot tell which is in front. As a
 // map is recorded, whatever is painted onto an earlier face steps forward by a
 // hair, so the later one always wins. An order the drawing asked for
 // through `bias` stands. Costs nothing while driving.
 let sheets=null;
 function layered(p,bias,tone){
  const a=p[0];let x=0,y=0,z=0;
  for(let i=0;i<p.length;i++){const u=p[i],v=p[(i+1)%p.length];x+=(u[1]-v[1])*(u[2]+v[2]);y+=(u[2]-v[2])*(u[0]+v[0]);z+=(u[0]-v[0])*(u[1]+v[1]);}
  const l=Math.hypot(x,y,z);
  if(l<1)return bias;
  const flip=(Math.abs(z)>1e-3*l?z:Math.abs(x)>1e-3*l?x:y)<0?-l:l;x/=flip;y/=flip;z/=flip;
  const d=x*a[0]+y*a[1]+z*a[2],q=Math.abs(z)>.7?[0,1]:Math.abs(x)>.7?[1,2]:[0,2];
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for(const c of p){u0=Math.min(u0,c[q[0]]);u1=Math.max(u1,c[q[0]]);v0=Math.min(v0,c[q[1]]);v1=Math.max(v1,c[q[1]]);}
  const f={d,u0,u1,v0,v1,tone,bias,first:bias},way=Math.round(x*200)+'|'+Math.round(y*200)+'|'+Math.round(z*200)+'|',near=Math.round(d*4),cells=[];
  for(let i=Math.floor(u0/256);i<=Math.floor(u1/256);i++)for(let j=Math.floor(v0/256);j<=Math.floor(v1/256);j++)cells.push('|'+i+'|'+j);
  for(const cell of cells)for(let k=near-1;k<=near+1;k++)for(const o of sheets.get(way+k+cell)||[])
   if(o.tone!==tone&&o.first>bias-.5&&Math.abs(o.d-d)<.12&&Math.min(o.u1,u1)-Math.max(o.u0,u0)>.4&&Math.min(o.v1,v1)-Math.max(o.v0,v0)>.4)f.bias=Math.min(f.bias,o.bias-1);
  f.bias=Math.max(f.bias,bias-12);
  for(const cell of cells){const key=way+near+cell;if(!sheets.has(key))sheets.set(key,[]);sheets.get(key).push(f);}
  return f.bias;
 }
 function prepare(s,build){
  stock?.warmSignal(s);
  const sunny=root.LCRSky.hour(s);
  // Buildings wear other colours in the sun, so day and night are baked apart.
  const paint=+!!moodOf(s).day;
  if(resident===s.mapName&&coated===paint){
   // The shadows of the same streets fall another way under another sky.
   if(shadowed!==sunny){shadowed=sunny;lightField.bake(s);}
   printPoster(s);return;
  }
  printSigns(s);printPoster(s);
  ranges.length=0;material=0;recording=true;
  for(const b of [blocks,glows]){b.n=0;b.verts??=new Float32Array(stride*12288);}
  // `standin` names the model that takes this block's place once it has loaded.
  // `only` marks what is there just for the models, such as the lawn under them.
  const group=(x,y,r,emit,footprint,standin,only,mesh)=>{
   const a=blocks.n/stride,b=glows.n/stride;
   emit();
   const count=blocks.n/stride-a,lights=glows.n/stride-b;
   if(count||lights)ranges.push({x,y,r,a,b,count,lights,footprint,standin,only,mesh,box:bounds(a,b)});
  };
  hillside(s);
  standing=[...(root.LCRProps?.fixed(s)||[]),...(root.LCRProps?.overhead?.(s)||[]),...(root.LCRProps?.cover?.(s)||[])];
  sheets=new Map();try{build(group);}finally{recording=false;sheets=null;}
  standing.push(...(root.LCRDressing?.potted||[]));stock?.fill(standing);
  for(const b of [blocks,glows]){
   gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
   if(b.n)gl.bufferData(gl.ARRAY_BUFFER,b.verts,gl.STATIC_DRAW,0,b.n);
   b.verts=null;
  }
  lightField.bake(s);shadowed=sunny;
  resident=s.mapName;coated=paint;
 }
 // A block that comes between the lens and the driver fades out over a few
 // frames instead of vanishing at once, and fades back in once the line of
 // sight is clear. Off-screen blocks take their new state immediately.
 function scenery(visible,obstructs,dt=1,fallenMesh){
  active=true;
  over=land?root.LCRHills.outlook(land,view):null;
  for(const q of ranges){
   // Hide the one landmark whose moving pieces are now in the dynamic pass.
   q.show=(!fallenMesh||q.mesh!==fallenMesh)&&visible(q.x,q.y,q.r)&&inFrame(q.box)&&!behind(q.box)&&(!q.standin||!!q.only===!!stock?.has(q.standin));
   if(!q.show){q.fade=undefined;continue;}
   const shut=q.footprint&&obstructs(q.footprint),clear=!shut;
   q.fade=view.reset||q.fade===undefined?+clear:clear?Math.min(1,q.fade+dt/.3):Math.max(0,q.fade-dt/(shut===2?.05:.15));
   if(q.fade>0&&q.fade<1){
    q.distance=(q.box.mx-view.x)*view.fx+(q.box.my-view.y)*view.fy;
    fading.push(q);
   }
  }
  if(fading.length>1)fading.sort((a,b)=>b.distance-a.distance);
  stock?.choose(obstructs,dt,fallenMesh);gone=fallenMesh||'';
 }
 function sceneryPass(lights,reflected=false){
  if(!active)return;
  gl.bindVertexArray((lights?glows:blocks).vao);
  let start=0,n=0;
  for(const q of ranges){
   const size=lights?q.lights:q.count;
   if(!size)continue;
   if(q.show&&q.fade===1&&!(reflected&&q.box.beyondMirror)){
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
 let air=moodOf({}),silhouette=null,gone='';
 let material=0,rush=0,showroom=0,spare=0;
 // How solid the car being drawn is, with everything fixed to it.
 let veil=1,veiled=false;
 const mood=new Float32Array(4),boostRgb=new Float32Array(12*3);
 // How large to draw the 3D picture, compared with the overlay.
 const sizes=[1,.90,.78,.62],keepPace=pacer(sizes.length);
 function fineScreen(){return (root.devicePixelRatio||1)>1.3;}
 function pace(dt){
  if(!post)return;
  // The high-density overlay has already read sharpness() for this frame.
  // Change its targets together on the next frame, never at both sizes.
  const next=sizes[keepPace(dt)],size=fineScreen()?requestedScale:next;
  requestedScale=next;
  if(size!==scale){scale=size;smallW=0;}
 }
 // Paint the sky of a venue once and keep at most two domes in VRAM.
 const domeFb=gl.createFramebuffer(),domes=Array(12).fill(null);
 const domeOrder=[];
 const painters=[null,null,null];
 let painted=-1;
 function paintSky(venue,hour){
  const id=venue+7*hour;
  if(painted===id)return;
  painted=id;
  gl.activeTexture(gl.TEXTURE9);
  const idx=domeOrder.indexOf(id);
  if(idx>=0)domeOrder.splice(idx,1);
  domeOrder.push(id);
  if(domes[id]){gl.bindTexture(gl.TEXTURE_2D,domes[id]);gl.activeTexture(gl.TEXTURE1);return;}
  while(domeOrder.length>2){
   const old=domeOrder.shift();
   if(domes[old]){gl.deleteTexture(domes[old]);domes[old]=null;}
  }
  const painter=painters[hour]??=program(screenVS,root.LCRSky.paint[hour]||root.LCRSky.storyPaint);
  const sharp=(root.screen?.width||1280)*(root.devicePixelRatio||1)>1500?8192:4096;
  const w=Math.min(sharp,gl.getParameter(gl.MAX_TEXTURE_SIZE)),h=w/8;
  const dome=gl.createTexture();domes[id]=dome;
  gl.bindTexture(gl.TEXTURE_2D,dome);
  gl.texStorage2D(gl.TEXTURE_2D,Math.log2(w)+1,post?gl.R11F_G11F_B10F:gl.RGBA8,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,domeFb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,dome,0);
  gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  gl.useProgram(painter.p);gl.uniform1i(painter.venue,venue);gl.uniform1i(painter.hour,hour>2?-1:hour);gl.uniform3fv(painter.haze,air.air);gl.uniform2fv(painter.airTo,air.to);gl.uniform3fv(painter.airGlow,air.glow);gl.uniform2f(painter.px,1/w,1/h);
  gl.enable(gl.SCISSOR_TEST);
  for(let i=0;i<8;i++){gl.scissor(0,i*h/8,w,h/8);gl.drawArrays(gl.TRIANGLES,0,3);gl.flush();}
  gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.bindTexture(gl.TEXTURE_2D,dome);gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE1);
 }
 // Surface textures arrive as two grey strips, one picture for each layer. Slope math
 // runs with flat array indexing, sliced per layer so first load never hitches.
 let fine=0,matTex=null,matTexSize=0,matLoaded=false,matFailed=false;
 const LAYERS=12,spans=new Float32Array(LAYERS).fill(100);
 function initMaterials(){
  if(matLoaded)return;
  const kit=root.LCRMaterials;
  const wantSize=kit?Math.max(1,kit.size||1):1;
  if(!matTex||matTexSize!==wantSize){
   if(matTex)gl.deleteTexture(matTex);
   matTex=gl.createTexture();matTexSize=wantSize;
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D_ARRAY,matTex);
   gl.texStorage3D(gl.TEXTURE_2D_ARRAY,wantSize>1?Math.log2(wantSize)+1:1,gl.RGBA8,wantSize,wantSize,LAYERS);
   gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.activeTexture(gl.TEXTURE1);
  }
  if(!kit||typeof Image!=='function')return;
  matLoaded=true;
  spans.set(kit.span);
  const n=kit.size,grey=[],steep=[.6,1.3,1.5,1.6,1.7,1,1.6,1.1,.6,.7,.5,1.05],wrap=n-1;
  const bakeLayers=()=>{
   const [relief,tone]=grey,layer=new Uint8Array(n*n*4);
   const step=z=>{
    if(gl.isContextLost())return;
    const stop=Math.min(LAYERS,z+2);
    gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D_ARRAY,matTex);
    for(;z<stop;z++){
     const g=steep[z],zOff=z*n;
     for(let y=0;y<n;y++){
      const row=(zOff+y)*n,up=(zOff+((y-1)&wrap))*n,dn=(zOff+((y+1)&wrap))*n,outRow=y*n*4;
      for(let x=0;x<n;x++){
       const xm=(x-1)&wrap,xp=(x+1)&wrap,k=outRow+x*4,c=(row+x)*4;
       const dx=(relief[(row+xm)*4]-relief[(row+xp)*4])*g;
       const dy=(relief[(dn+x)*4]-relief[(up+x)*4])*g;
       layer[k]=dx<-128?0:dx>127?255:128+dx;
       layer[k+1]=dy<-128?0:dy>127?255:128+dy;
       layer[k+2]=relief[c];layer[k+3]=tone[c];
      }
     }
     gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,z,n,n,1,gl.RGBA,gl.UNSIGNED_BYTE,layer);
    }
    if(stop<LAYERS){gl.activeTexture(gl.TEXTURE1);setTimeout(()=>step(stop),0);return;}
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    const far=gl.getExtension('EXT_texture_filter_anisotropic');
    if(far)gl.texParameterf(gl.TEXTURE_2D_ARRAY,far.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(12,gl.getParameter(far.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.activeTexture(gl.TEXTURE1);
    fine=1;redraw();
   };
   step(0);
  };
  ['height','tone'].forEach((kind,i)=>{
   const picture=new Image();
   picture.onerror=()=>{matFailed=true;redraw();};
   picture.onload=()=>{
    try{
     const sheet=document.createElement('canvas');sheet.width=n;sheet.height=n*LAYERS;
     const g=sheet.getContext('2d',{willReadFrequently:true});
     if(!n||!g){matFailed=true;redraw();return;}
     g.drawImage(picture,0,0);
     grey[i]=g.getImageData(0,0,n,n*LAYERS).data;
     if(!grey[0]||!grey[1]||gl.isContextLost())return;
     bakeLayers();
    }catch(_){matFailed=true;redraw();}
   };
   picture.src=kit[kind];
  });
 }
 initMaterials();
 // Puffs of fire and smoke, or nothing until their films have loaded. The
 // scene then draws its simpler shapes instead.
 let films=null;
 try{films=puffs();}catch(e){console.warn('Simple effects enabled.',e.message);}
 function puffs(){
  const kit=root.LCREffects;
  if(!kit||typeof Image!=='function')return null;
  const look=program(puffVS,puffFS),SIZE=13,MOST=384;
  gl.uniform1f(look.hdr,post?1:0);
  const vao=gl.createVertexArray(),buffer=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(const [slot,n,offset] of [[0,4,0],[1,4,4],[2,4,8],[3,1,12]]){
   gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,n,gl.FLOAT,false,SIZE*4,offset*4);gl.vertexAttribDivisor(slot,1);
  }
  gl.bindVertexArray(null);
  const list=new Float32Array(SIZE*MOST),sorted=new Float32Array(SIZE*MOST),far=new Float32Array(MOST),order=[];
  let count=0,left=0,failed=false;
  const sheets=[['blast',0],['smoke',1],['flame',2]],packed=[],wanted=[];
  for(const [name,i] of sheets)['Cover','Light','Heat'].forEach((kind,k)=>{if(kit[name+kind])wanted.push([i,k,kit[name+kind]]);});
  left=wanted.length;
  let ready=false,filmsTex=null;
  const fail=()=>{
   failed=true;packed.length=0;
   if(filmsTex)gl.deleteTexture(filmsTex);
   filmsTex=null;gl.activeTexture(gl.TEXTURE1);redraw();
  };
  for(const [i,k,source] of wanted){
   const picture=new Image();
   picture.onerror=fail;
   picture.onload=()=>{
    if(failed||gl.isContextLost())return;
    try{
     const n=picture.width,sheet=document.createElement('canvas');sheet.width=sheet.height=n;
     const g=sheet.getContext('2d',{willReadFrequently:true});
     if(!n||!g)return fail();
     // Each source image carries a single channel. Fold it into its layer
     // as it arrives so six decoded RGBA images never live on in the renderer.
     g.drawImage(picture,0,0);
     const src=g.getImageData(0,0,n,n).data,dst=packed[i]??=new Uint8Array(n*n*4);
     for(let j=0;j<src.length;j+=4)dst[j+k]=src[j];
     if(--left)return;
     filmsTex=gl.createTexture();
     gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D_ARRAY,filmsTex);
     gl.texStorage3D(gl.TEXTURE_2D_ARRAY,4,gl.RGBA8,n,n,sheets.length);
     gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
     for(const [name,z] of sheets){
      const out=packed[z];
      if(!kit[name+'Light'])for(let j=1;j<out.length;j+=4)out[j]=150;
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,z,n,n,1,gl.RGBA,gl.UNSIGNED_BYTE,out);
     }
     packed.length=0;
     gl.generateMipmap(gl.TEXTURE_2D_ARRAY);gl.activeTexture(gl.TEXTURE1);
     ready=true;redraw();
    }catch(_){fail();}
   };
   picture.src=source;
  }
  return {look,clear(){count=0;},ready:()=>ready,waiting:()=>!ready&&!failed&&wanted.length>0,
   add(sheet,frame,x,y,z,size,turn,red,green,blue,alpha,heat,floor){
    const depth=(x-view.x)*view.fx+(y-view.y)*view.fy;
    if(count>=MOST||depth<-size||!(size>0)||alpha<=0&&!heat||!Number.isFinite(x+y+z+frame+turn+alpha+heat))return;
    far[count]=depth;order[count]=count;
    const k=count++*SIZE;
    list[k]=x;list[k+1]=y;list[k+2]=z;list[k+3]=size;
    list[k+4]=Math.max(0,Math.min(63,frame));list[k+5]=turn;list[k+6]=floor;list[k+7]=sheet;
    list[k+8]=red;list[k+9]=green;list[k+10]=blue;list[k+11]=alpha;list[k+12]=heat;
   },
   // Farthest first, so near smoke covers far fire.
   load(){
    if(!count)return;
    order.length=count;order.sort((a,b)=>far[b]-far[a]);
    for(let i=0;i<count;i++)for(let j=0,from=order[i]*SIZE,to=i*SIZE;j<SIZE;j++)sorted[to+j]=list[from+j];
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,sorted,gl.STREAM_DRAW,0,count*SIZE);
   },
   draw(flip){
    if(!count)return;
    gl.useProgram(look.p);gl.uniform1f(look.flip,flip);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(scene.p);
   }
  };
 }
 // If the detailed cars cannot be prepared, the drawn ones carry on.
 let garage=null;
 const looks=[road,scene];
 if(ground)looks.push(ground.look);
 function syncAssets(){
  let changed=false;
  if(!matLoaded&&root.LCRMaterials){initMaterials();changed=true;}
  if(!films&&root.LCREffects){
   try{films=puffs();if(films){looks.push(films.look);changed=true;}}catch(e){console.warn('Simple effects enabled.',e.message);}
  }
  if(!stock&&root.LCRPropModels){
   try{stock=propModels();if(stock){looks.push(stock.look);stock.fill(standing);changed=true;}}catch(e){console.warn('Simple scenery enabled.',e.message);}
  }
  if(stock&&stock.unpack())changed=true;
  if(changed)redraw();
 }
 let stock=null;
 try{stock=propModels();}catch(e){console.warn('Simple scenery enabled.',e.message);}
 if(stock)looks.push(stock.look);
 if(films)looks.push(films.look);
 try{garage=carModels();}catch(e){console.warn('Simple car models enabled.',e.message);}
 if(garage)looks.push(garage.look);
 let activeReflectionReach=0,reached=0;
 function setReflectionReach(distance){
  // A shader that joins later, with its models, has to be told as well.
  if(activeReflectionReach===distance&&reached===looks.length)return;
  activeReflectionReach=distance;reached=looks.length;
  for(const u of looks)if(u.reflectionReach){gl.useProgram(u.p);gl.uniform1f(u.reflectionReach,distance);}
 }
 function begin({ctx,w,h,f,cx,cy,F,sp,cp,cam,s,boosting,lights,storm,calm,pressure=0,photo=false,capture=false,focus=false,dt=0,time=0,dim=0,mode='',me=s.cars[0],outline=null,breeze=null}){
  view.pressure=photo?0:Math.max(0,Math.min(2,Number.isFinite(pressure)?pressure:0));
  view.reflectionReach=reflectionBudget(view.pressure,photo);
  view.aperture=photo?(focus?.014:0):mode==='garage'?.005:0;
  if(view.aperture)view.subject=cam.back*cp+(cam.z-(me.z||0)-12)*sp;
  clock=time;still=!!calm;ashore=me?.roadZ||0;stage=mode;
  const output=ctx.canvas;
  // First, so that a new drawing size takes effect whole. A frame later the
  // mirror picture would be missing, and every reflection would blink.
  if(mode!=='garage'&&!photo)pace(dt);
  else if(scale!==requestedScale)pace(0);
  // Save the still at native resolution within the normal scene budget.
  // Keep the live pace setting intact, including when the canvas size matches.
  const fullShot=capture&&output.width*output.height<=2.6e6;
  const share=!post||fullShot?1:fineScreen()?.86:scale;
  if(!smallW||scaledBy!==share||canvas.width!==output.width||canvas.height!==output.height)size(output.width,output.height,share);
  if(canvas.hidden)canvas.hidden=false;
  ctx.clearRect(0,0,w+1,h+1);
  heads.fill(0);count=0;solids.n=glass.n=adds.n=material=showroom=spare=0;veil=1;veiled=false;films?.clear();active=false;fading.length=0;
  view.x=cam.x;view.y=cam.y;view.z=cam.z;view.fx=F[0];view.fy=F[1];view.sp=sp;over=null;
  view.ax=Math.abs(F[0]);view.ay=Math.abs(F[1]);
  view.left=cx/f;view.right=(w-cx)/f;view.cp=cp;
  view.lens=[2*cx/w-1,1-2*cy/h,2*f/w,2*f/h];view.pitch=Math.abs(sp);view.eyeDepth=cam.z*sp;
  view.reset=lastBoard!==s;lastBoard=s;
  if(view.reset&&s.air?.sign){stock?.warmSignal(s);printPoster(s);}
  flashPos.fill(0);flashCol.fill(0);
  if(lights?.length)for(let i=0,j=0;i<lights.length&&j<32;i++){
   const L=lights[i];if(!(L.r>0))continue;
   flashPos[j]=L.x;flashPos[j+1]=L.y;flashPos[j+2]=L.z||0;flashPos[j+3]=L.r||0;
   flashCol[j]=L.rgb[0];flashCol[j+1]=L.rgb[1];flashCol[j+2]=L.rgb[2];flashCol[j+3]=L.intensity||0;j+=4;
  }
  // Moving objects cannot be baked into the static shadow map.
  for(const h of s.hazards||[]){
   if(h.kind!=='tram'&&h.kind!=='wheel')continue;
   const x=h.cx??h.x,y=h.cy??h.y;
   if(!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x-cam.x)+Math.abs(y-cam.y)>1400)continue;
   if(h.kind==='tram')shade(x-15,y-10,h.baseZ||0,0,80,32,.52);
   else shade(x-14,y-10,h.z||0,0,46,32,.46);
  }
  for(const h of s.hulks||[])if(Math.abs(h.x-cam.x)+Math.abs(h.y-cam.y)<1100)shade(h.x-5,h.y-3,h.roadZ||0,h.a,39,21,.53);
  const venue=venueIndex(s);
  const hour=root.LCRSky.hour(s),wx=root.LCRSky.weather(s,venue);
  air=moodOf(s);paintSky(venue,hour);overcast(s);silhouette=outline;
  rush=calm||mode==='photo'||mode==='garage'?0:rush+((boosting?1:0)-rush)*Math.min(1,dt*7);
  if(rush<.004)rush=0;
  const p0=me,hpFrac=p0&&p0.maxHp?p0.hp/p0.maxHp:1,lowA=!calm&&mode==='playing'&&p0?.hp>0&&hpFrac<.25?(1-hpFrac/.25)*(.65+.35*Math.sin(time*7)):0;
  mood[0]=lowA;
  mood[1]=!calm&&mode==='playing'&&p0?.cloak>0?Math.min(1,p0.cloak/.4):0;
  mood[2]=!calm&&mode==='playing'&&p0?.overdrive>0?Math.min(1,p0.overdrive/.5):0;
  mood[3]=!calm&&mode==='playing'&&p0?.hit>0?Math.min(1,p0.hit/.15)*.45:0;
  const carCount=Math.min(s.cars.length,cars.length/4);
  for(let i=0;i<carCount;i++){
   const c=s.cars[i],j=i*4;
   // The garage shows one car, so it gets the only shadow and the only lamps.
   const visibleCar=c&&(c.hp>0||!s.hulks)&&(i===0||mode!=='garage');
   cars[j]=visibleCar?c.x:-1e4;cars[j+1]=visibleCar?c.y:-1e4;
   cars[j+2]=Math.cos(c?.a||0);cars[j+3]=Math.sin(c?.a||0);
   lamps[j]=[29,37,33,25,35,38,37.7,37.6,34.2,37,39][c?.type]||29;
   lamps[j+1]=c?.z||0;lamps[j+2]=c?.hp>0?air.day?.08:1:0;lamps[j+3]=(c===me&&mode!=='replay'&&!photo?boosting:c?.boosting&&!(c.cloak>0))?1:0;
   // Each wet reflection belongs to its own car, including guest and replay seats.
   if(lamps[j+3]){
    const hex=c?.flame?.slice?.(1)||'14bdff',rgb=parseInt(hex.length===3?hex.split('').map(x=>x+x).join(''):hex,16);
    boostRgb[i*3]=(rgb>>16&255)/255;boostRgb[i*3+1]=(rgb>>8&255)/255;boostRgb[i*3+2]=(rgb&255)/255;
   }
   const body=s.night&&root.LCRCars?.[c?.type];
   if(body?.head){
    lamps[j]=body.head[0];optics[j]=body.head[1];optics[j+1]=body.head[2];
    optics[j+2]=body.axles[2];
    if(c.cloak>0||c.metal?.rollUntil>s.time)lamps[j+2]=0;
   }else optics.fill(0,j,j+4);
   optics[j+3]=(root.LCRDynamics?.brokenLamps(c)||0)+(c?.highBeam?4:0);
   const lie=land&&c&&!(c.deck>=0)?root.LCRArenas.terrainAt(s,c.x,c.y):null;
   pose[i*2]=c?Math.tan(Math.atan(c.grade||0)+Math.max(-.42,Math.min(.42,c.airPitch||0))):0;
   pose[i*2+1]=lie&&c.z<lie.z+3?lie.gy*cars[j+2]-lie.gx*cars[j+3]:0;
  }
  for(const u of looks){
   gl.useProgram(u.p);gl.uniform3f(u.eye,cam.x,cam.y,cam.z);
   gl.uniform2f(u.forward,F[0],F[1]);gl.uniform2f(u.tilt,sp,cp);
   gl.uniform4f(u.lens,2*cx/w-1,1-2*cy/h,2*f/w,2*f/h);
   if(s.full)gl.uniform4f(u.limits,s.bounds.left,s.bounds.top,s.bounds.width,s.bounds.height);
   gl.uniform1i(u.venue,venue);gl.uniform1i(u.wide,s.full?1:0);gl.uniform3fv(u.haze,air.air);
   gl.uniform1i(u.hour,Math.min(hour,hour>2?1:2));gl.uniform2fv(u.airTo,air.to);gl.uniform3fv(u.airGlow,air.glow);gl.uniform4fv(u.cloudCol,air.cloud);
   gl.uniform3fv(u.keyDir,air.key);gl.uniform3fv(u.keyCol,air.tint);gl.uniform3fv(u.skyFill,air.fill);gl.uniform3fv(u.groundTint,air.ground);
   gl.uniform3fv(u.warmCol,air.warm);gl.uniform3fv(u.sheenCol,air.sheen);gl.uniform1f(u.snow,air.snow);gl.uniform1f(u.studio,mode==='garage'?1:0);gl.uniform3f(u.day,air.day||0,air.key[0]/air.key[2],air.key[1]/air.key[2]);
   if(mode==='garage'&&u.axleLine){
    const axle=root.LCRCars?.[me.type]?.axles;
    gl.uniform3f(u.axleLine,axle?.[0]??-19,axle?.[1]??21,axle?.[2]??13);
   }
   gl.uniform4fv(u.umbra,umbra);gl.uniform1f(u.umbraOn,umbraOn);
   gl.uniform4f(u.breeze,breeze?.x||0,breeze?.y||0,breeze?.k||0,time||0);
   gl.uniform1i(u.carCount,carCount);gl.uniform4fv(u.car,cars);gl.uniform4fv(u.lamps,lamps);gl.uniform4fv(u.optics,optics);gl.uniform2fv(u.pose,pose);
   gl.uniform4fv(u.flashPos,flashPos);gl.uniform4fv(u.flashCol,flashCol);gl.uniform1f(u.storm,storm||0);
   gl.uniform1f(u.time,time||0);gl.uniform1f(u.dim,dim||0);gl.uniform3fv(u.boostCol,boostRgb);
   gl.uniform4f(u.weather,wx.wet||0,wx.rain||0,wx.fog||0,wx.storm||0);
   gl.uniform1f(u.fine,fine);gl.uniform1fv(u.span,spans);
  }
 }
 // Fixed scenery is recorded as if the map were flat, then laid on the land.
 // Signs and soft shades are single squares, so they are never cut.
 let whole=false;
 function landFace(pts,color,light,opacity,bias,emissive,clip,halo,deck,additive){
  laying=true;
  const put=p=>face(p,color,light,opacity,bias,emissive,clip,halo,deck,additive),up=p=>[p[0],p[1],p[2]+root.LCRHills.height(land,p[0],p[1])];
  try{if(halo||whole)put(pts.map(up));else root.LCRHills.drape(land,pts,put);}finally{laying=false;}
 }
 function face(pts,color,light,opacity,bias,emissive,clip,halo=false,deck=false,additive=false){
  if(recording&&land&&!laying)return landFace(pts,color,light,opacity,bias,emissive,clip,halo,deck,additive);
  // Fittings overlap, so they thin out faster than the one skin of the body.
  if(!recording)opacity*=veil*veil;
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
  const order=triangleOrder(pts);
  // Glass is opaque in the depth buffer. Pack the bay and its corner
  // into the free alpha component, preserving the face's depth bias.
  const pane=(kind===8||kind===9)&&pts.length===4&&opacity===1;
  const bay=pane?Math.abs(Math.round(pts[0][0]*17+pts[0][1]*31+pts[0][2]*7))%251:0;
  const flipU=pane&&pts[0][0]+pts[0][1]>pts[1][0]+pts[1][1]?1:0;
  if(!recording&&!halo&&opacity===1)bias=stepped(pts,bias,red,green,blue);
  if(recording&&!halo&&opacity===1)bias=layered(pts,bias,color+'|'+light.toFixed(2)+'|'+kind);
  for(let i=1;i<pts.length-1;i++)for(let j=0;j<3;j++){
   const corner=order?order[(i-1)*3+j]:(j?i+j-1:0),p=pts[corner];
   v[k++]=p[0];v[k++]=p[1];v[k++]=p[2];
   v[k++]=red;v[k++]=green;v[k++]=blue;v[k++]=pane?4*bay+(corner^flipU):opacity;
   v[k++]=clip;v[k++]=halo||kind===24?corner:bias;v[k++]=kind;
  }
  b.n=k;
 }
 // A four-cornered face with its own colour at each corner, already lit.
 function smooth(q,tones,clip=7){
  face(q,'#ffffff',1,1,0,true,clip);
  const v=solids.verts,from=solids.n-6*stride;
  [0,1,2,0,2,3].forEach((c,i)=>{for(let j=0;j<3;j++)v[from+i*stride+3+j]=tones[c][j];});
 }
 // Finished car models live on the graphics card. Only a transform and a
 // few settings per car change from frame to frame.
 function carModels(){
  if(typeof Image!=='function'||typeof atob!=='function')return null;
  // Where each cabin is, in the model's own units: rear, front, sill, roof,
  // half-width and the driver's place. A car with no glass has no entry.
  const cabins=[[-17,9,17,24.4,10.6,-3.5],[3,22,25.6,34.6,15,8],[4,18,28,39.5,15,8.5],[-19,7,17.4,25.6,11.6,-5],[-37,15,16.6,24.2,11.4,1.5],null,
   [-36,20,18.8,26,15.4,6],[-16,7,21.9,27.4,13,-3.5],[-19,14,14.6,25.6,14,1.5,1],[-20,10,14.2,19.4,10.4,-3],[-38,20,20,28.6,16.4,11]];
  // Where black slats cover the back: rear end, front end.
  const louvres=[[-26,-21.2],,,,,,,,,[-34,-13.9]];
  const people=[['#c98a62','#24161a','#c8232e'],['#d9a27c','#dba61c','#8a6a24'],['#8a5232','#b9b4ec','#3c4fd0'],['#4b4a36','#b9aa78','#86ab35'],['#efe2d8','#ece9f2','#46305c'],['#c47a4a','#e0551c','#4a3a30'],
   ['#b9754a','#2c2a34','#1fa09c'],['#c98452','#17131c','#df7418'],['#e2b08c','#edb91c','#a87c10'],['#e3b08e','#f4ecd4','#e42f7c'],['#7a4a2c','#d8d2c6','#6e5434']].map(q=>q.map(h=>{const v=parseInt(h.slice(1),16);return [v>>16,v>>8&255,v&255].map(x=>x/255*.8);}));
  const look=program(carVS,carFS),queue=[],loose=[];
  gl.uniform1i(look.skin,6);gl.uniform1i(look.bump,7);gl.uniform1i(look.parts,8);gl.uniform1f(look.hdr,post?1:0);
  const bytes=s=>{const raw=atob(s),out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;};
  function mesh([data,order,count],size,layout,body=false){
   const vao=gl.createVertexArray();
   gl.bindVertexArray(vao);
   const vertices=bytes(data),indices=bytes(order);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
   let panels=null;
   if(body){
    // Side ranges share the original VAO and textures. Index only triangles
    // near a possible door, once, while the model is loading.
    const v=new Int16Array(vertices.buffer),idx=new Uint16Array(indices.buffer),left=[],right=[];
    for(let i=0;i<count;i+=3){
     const a=idx[i]*6,b=idx[i+1]*6,c=idx[i+2]*6;
     if(v[a+3]||v[b+3]||v[c+3]||Math.max(v[a],v[b],v[c])< -14*400||Math.min(v[a],v[b],v[c])>25*400||
      Math.max(v[a+2],v[b+2],v[c+2])<6*400||Math.min(v[a+2],v[b+2],v[c+2])>30*400)continue;
     if(Math.min(v[a+1],v[b+1],v[c+1])< -8*400)left.push(idx[i],idx[i+1],idx[i+2]);
     if(Math.max(v[a+1],v[b+1],v[c+1])>8*400)right.push(idx[i],idx[i+1],idx[i+2]);
    }
    const all=new Uint16Array(count+left.length+right.length);
    all.set(idx);all.set(left,count);all.set(right,count+left.length);
    panels=[[left.length,count*2],[right.length,(count+left.length)*2]];
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,all,gl.STATIC_DRAW);
   }else gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
   for(const [slot,n,type,normal,offset] of layout){gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,n,type,normal,size,offset);}
   gl.bindVertexArray(null);
   return {vao,count,panels};
  }
  const models=carFiles.map(()=>({car:null,left:3,maps:[],failed:false,started:false,body:null,wheel:null}));
  // Only decode and upload a model when the grid uses it. The offline
  // installer can cache the rest without allocating textures for all cars.
  function ensure(type){
   const model=models[type];
   if(!model||model.started||model.failed)return model;
   const car=fetchCar(type);
   if(car===undefined)return model;
   if(!car){model.failed=true;return model;}
   model.started=true;model.car=car;
   try{
    model.body=mesh(car.body,12,[[0,3,gl.SHORT,false,0],[4,1,gl.SHORT,false,6],[1,2,gl.UNSIGNED_SHORT,true,8]],true);
    model.wheel=mesh(car.wheel,12,[[0,3,gl.SHORT,false,0],[2,3,gl.BYTE,true,6],[3,3,gl.UNSIGNED_BYTE,true,9]]);
   }catch(_){model.failed=true;return model;}
   ['color','normal','mask'].forEach((kind,i)=>{
    const picture=new Image();
    picture.onerror=()=>{model.failed=true;redraw();};
    picture.onload=()=>{
     if(gl.isContextLost()||model.failed)return;
     const map=gl.createTexture();
     gl.activeTexture(gl.TEXTURE6+i);gl.bindTexture(gl.TEXTURE_2D,map);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture);
     gl.generateMipmap(gl.TEXTURE_2D);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
     const sharp=gl.getExtension('EXT_texture_filter_anisotropic');
     if(sharp)gl.texParameteri(gl.TEXTURE_2D,sharp.TEXTURE_MAX_ANISOTROPY_EXT,4);
     gl.activeTexture(gl.TEXTURE1);
     model.maps[i]=map;
     if(!--model.left)redraw();
    };
    picture.src=car[kind];
   });
   return model;
  }
  // Parts bolted on in the garage are made in code the first time a car wears
  // one. A special wheel stands in for the car's own.
  function fitted(type,model,kind,id){
   const key=kind+':'+id,kept=model.fits??=new Map();
   let part=kept.get(key);
   if(part!==undefined)return part;
   const q=root.LCRFittings?.mesh(type,kind,id);
   if(!q){kept.set(key,null);return null;}
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,q.data,gl.STATIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,q.order,gl.STATIC_DRAW);
   for(const [slot,n,kind,normal,offset] of [[0,3,gl.SHORT,false,0],[1,1,gl.UNSIGNED_SHORT,true,6],[2,3,gl.BYTE,true,8],[3,3,gl.UNSIGNED_BYTE,true,11]]){gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,n,kind,normal,16,offset);}
   gl.bindVertexArray(null);
   part={vao,count:q.count,middle:q.middle};kept.set(key,part);
   return part;
  }
  function add(type,pose){
   const model=ensure(type);
   if(!model||model.left||model.failed)return null;
   pose.veil=veil;queue.length=showroom;queue[showroom++]=[model,pose];
   return model.car;
  }
  // A wheel that has come off, placed on its own.
  function wheel(type,at,spin,id,coat){
   const model=ensure(type);
   if(!model||model.left||model.failed)return;
   loose[spare++]=[model,at,spin,id&&fitted(type,model,'wheels',id)||model.wheel,false,coat];
  }
  // The same for a bolted part. `at` places its middle.
  function part(type,kind,id,at,coat){
   const model=ensure(type),q=model&&!model.left&&!model.failed&&fitted(type,model,kind,id);
   if(!q)return;
   const [x,y,z]=q.middle,to=at.slice();
   for(let i=0;i<3;i++)to[i]-=at[3+i]*x+at[6+i]*y+at[9+i]*z;
   loose[spare++]=[model,to,0,q,true,coat];
  }
  // A car between the lens and the player is see-through. It waits until the
  // rest of the scene is down. A depth-only pass first keeps its far side from
  // showing through its near side. Its reflection stays whole.
  function sheer(){
   if(!queue.some((q,i)=>i<showroom&&q[1].veil<1))return;
   gl.useProgram(look.p);gl.uniform1f(look.flip,1);
   for(let i=0;i<showroom;i++){
    const [model,o]=queue[i];
    if(!(o.veil<1))continue;
    gl.colorMask(false,false,false,false);gl.depthMask(true);
    whole(model,o);
    gl.colorMask(true,true,true,true);gl.depthMask(false);
    gl.uniform1f(look.veil,o.veil);whole(model,o);gl.uniform1f(look.veil,1);
   }
   gl.activeTexture(gl.TEXTURE1);gl.useProgram(scene.p);
  }
  function draw(flip){
   gl.useProgram(look.p);gl.uniform1f(look.flip,flip);gl.uniform1f(look.veil,1);
   // During the reflection pass never sample the active render target.
   gl.uniform1i(look.mirror,flip<0?3:1);
   gl.uniform4f(look.dent,0,0,0,0);gl.uniform4f(look.wreck,0,0,0,0);gl.uniform4f(look.state,3,0,0,0);
   for(let i=0;i<spare;i++){
    const [model,at,spin,shape,bolt,coat]=loose[i];
    if(coat)gl.uniform3fv(look.coat,coat);
    gl.uniform3fv(look.at,at);gl.uniform2f(look.roll,spin,0);
    if(bolt)gl.uniform4f(look.axle,0,0,0,-1);else gl.uniform4f(look.axle,0,.001,model.car.radius,model.car.width);
    gl.bindVertexArray(shape.vao);gl.drawElements(gl.TRIANGLES,shape.count,gl.UNSIGNED_SHORT,0);
   }
   for(let i=0;i<showroom;i++)if(flip<0||!(queue[i][1].veil<1))whole(...queue[i]);
   gl.activeTexture(gl.TEXTURE1);gl.useProgram(scene.p);
  }
  function whole(model,o){
    const car=model.car;
    model.maps.forEach((map,i)=>{gl.activeTexture(gl.TEXTURE6+i);gl.bindTexture(gl.TEXTURE_2D,map);});
    gl.uniform2f(look.paddle,o.paddle||0,o.stage>=2?.27:0);
    gl.uniform4f(look.state,o.stage,o.brakes?1:0,o.alive?1:0,o.torn);
    gl.uniform4f(look.damage,o.hood||0,o.glass||0,car.hi[0],car.hi[1]);
    gl.uniform4f(look.wreck,o.wreck||0,o.ember||0,o.seed||0,o.hit||0);
    const m=o.struck;gl.uniform4f(look.struck,m?.x||0,m?.y||0,m?.z||0,m?1:0);
    gl.uniform4fv(look.door,o.door);gl.uniform3fv(look.coat,o.coat);
    const badge=o.wrap;
    if(badge!=null&&root.LCRSignal){
     const v=parseInt((root.LCRSignal.wraps[badge]||root.LCRSignal.home)[2].slice(1),16);
     gl.uniform4f(look.wrap,(v>>16)/255,((v>>8)&255)/255,(v&255)/255,badge+1);
    }else gl.uniform4f(look.wrap,0,0,0,0);
    gl.uniform1f(look.shade,car.ref);gl.uniform1f(look.grimeLevel,o.dirt||0);
    const type=root.LCRCars.indexOf(car),room=cabins[type],who=people[type],slats=louvres[type]||[0,0];
    gl.uniform2f(look.vents,slats[0],slats[1]);
    if(room){
     gl.uniform4f(look.cabin,room[0],room[1],room[2],room[3]);gl.uniform4f(look.seat,room[4],room[5],room[6]||0,o.alive||o.stage<4?1:0);
     gl.uniform3fv(look.skin3,who[0]);gl.uniform3fv(look.hair3,who[1]);gl.uniform3fv(look.suit3,who[2]);
    }else gl.uniform4f(look.seat,0,0,0,0);
    gl.uniform2f(look.roll,0,o.steer||0);
    // Positions are stored as whole numbers, 400 to a game unit.
    gl.uniform4f(look.axle,0,0,0,0);gl.uniform4fv(look.dent,o.dent);gl.uniform3fv(look.push,o.push);
    gl.uniform1f(look.roof,o.roof||0);gl.uniform1i(look.brokenLamps,o.lamps||0);
    gl.uniform4fv(look.dents,o.dents||new Float32Array(32));
    gl.uniform3fv(look.at,o.body);
    gl.bindVertexArray(model.body.vao);gl.drawElements(gl.TRIANGLES,model.body.count,gl.UNSIGNED_SHORT,0);
    if(o.panel){
     const [count,offset]=model.body.panels[o.torn<0?0:1];
     gl.uniform3fv(look.at,o.panel);gl.uniform4f(look.axle,o.torn,0,-1,0);
     gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,offset);
    }
    const fit=o.fit;let tyre=model.wheel;
    if(fit){
     gl.uniform4f(look.axle,0,0,0,-1);
     for(const kind in fit){
      const q=fitted(type,model,kind,fit[kind]);
      if(!q)continue;
      if(kind==='wheels'){tyre=q;continue;}
      gl.uniform3fv(look.at,o.body);
      gl.bindVertexArray(q.vao);gl.drawElements(gl.TRIANGLES,q.count,gl.UNSIGNED_SHORT,0);
     }
    }
    gl.uniform3fv(look.at,o.road);gl.bindVertexArray(tyre.vao);
    const [rear,front,out]=car.axles;
    for(let i=0;i<4;i++){
     if(i===o.lost)continue;
     gl.uniform2f(look.roll,o.spin,i>1?o.steer:0);
     const wheels=o.wheels,wi=i*3,wx=i>1?front:rear,wy=i%2?-out:out;
     gl.uniform4f(look.axle,wx+(wheels?.[wi]||0),wy+(wheels?.[wi+1]||0),car.radius+(wheels?.[wi+2]||0),car.width);
     gl.drawElements(gl.TRIANGLES,tyre.count,gl.UNSIGNED_SHORT,0);
    }
  }
  // A model that cannot be made is not worth waiting for: it is drawn instead.
  const waiting=types=>types.map(ensure).some(m=>m&&m.left&&!m.failed);
  return {look,add,wheel,part,draw,sheer,waiting};
 }
 function propModels(){
  // The two scenery kits arrive independently. Combat names have their own prefix
  // and item() only requests them when their separate file has arrived.
  const packs=()=>[root.LCRPropModels,root.LCRYardModels,root.LCRCombatModels,root.LCRSignalModels,root.LCRLandmarkModels,root.LCRAirportModels].filter(Boolean),kit=root.LCRPropModels;
  if(!kit||typeof Image!=='function'||typeof atob!=='function')return null;
  const look=program(propVS,propFS),SIZE=12,MOST=4096;
  gl.uniform1i(look.skin,14);gl.uniform1f(look.hdr,post?1:0);
  const buffer=gl.createBuffer(),data=new Float32Array(SIZE*MOST),far=gl.getExtension('EXT_texture_filter_anisotropic');
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  const bytes=s=>{const raw=atob(s),out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;};
  const models=new Map(),skins=new Map(),runs=[];
  let fixed=[],used=0,sectors,requested,about=[],sown=null,arrivals=0,moving=false,moved=false;
  function picture(key,source,flat){
   if(skins.has(key))return skins.get(key);
   const skin={map:null};skins.set(key,skin);
   const image=new Image();
   image.onerror=()=>{skin.failed=true;redraw();};
   image.onload=()=>{
    if(gl.isContextLost())return;
    skin.map=gl.createTexture();
    gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,skin.map);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    if(flat)gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    else{
     gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
     if(far)gl.texParameteri(gl.TEXTURE_2D,far.TEXTURE_MAX_ANISOTROPY_EXT,4);
    }
    gl.activeTexture(gl.TEXTURE1);arrivals++;redraw();
   };
   image.src=source;
   return skin;
  }
  function get(name){
   const m=models.get(name);
   return m===undefined?loadModel(name):m;
  }
  function loadModel(name){
   const pack=packs().find(k=>k.models[name]),q=pack?.models[name];
   if(!q){
    // Optional collections can finish after the yard, or fail separately.
    // Do not save a negative lookup while the matching file is in flight.
    if(name.startsWith('signal-')&&root.LCRSignalModels===undefined)return null;
    if(name.startsWith('landmark-')&&root.LCRLandmarkModels===undefined)return null;
    if(name.startsWith('combat-')&&root.LCRCombatModels===undefined)return null;
    if(name.startsWith('air-')&&root.LCRAirportModels===undefined)return null;
    if(root.LCRYardModels!==undefined)models.set(name,null);
    return null;
   }
   const sheet=pack===kit?'kit':pack===root.LCRAirportModels?'air':'yard',skin=q.leafy?picture(sheet+' leaf',pack.leaf):picture(q.skin?name:sheet,q.skin||pack.kit,!q.skin),far=q.far?picture(name+' far',q.far):skin;
   const m={name,unit:q.unit,finish:name==='combat-cargo'?2:q.prize||name==='signal-cassette'?1:q.leafy?q.leafy+2:0,skins:[skin,far],lod:q.lod.map(([rows,order,count],i)=>{
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,bytes(rows),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,bytes(order),gl.STATIC_DRAW);
    for(const [slot,n,type,normal,offset] of [[0,3,gl.SHORT,false,0],[2,2,gl.BYTE,true,6],[1,2,gl.UNSIGNED_SHORT,true,8]]){gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,n,type,normal,12,offset);}
    for(const slot of [3,4,5]){gl.enableVertexAttribArray(slot);gl.vertexAttribDivisor(slot,1);}
    gl.bindVertexArray(null);
    // The simpler shapes share a smaller picture of their own.
    return {vao,count,skin:i?far:skin,list:[],part:[]};
   }),z:q.hi[2]/2,r:Math.hypot(Math.max(-q.lo[0],q.hi[0]),Math.max(-q.lo[1],q.hi[1]),q.hi[2]/2)};
   models.set(name,m);arrivals++;return m;
  }
  const loaded=q=>q.map,ready=m=>!!m&&m.skins.every(loaded),has=name=>ready(get(name));
  function level(d,slim,r,last,budget,q){
   return Math.min(last,d<(slim*6.5+110)*q*budget?0:d<(r*15+200)*q*budget?1:2);
  }
  // Pick what is in view, how detailed it needs to be, and how solid it is.
  // Nothing changes at once on screen: a piece coming into range fades in, and
  // a new level of detail fades in over the old one before that one goes.
  function pick(o,obstructs,dt){
   // Ground cover is only drawn close by, and most of it is far away.
   const skip=o.reach?o.reach+140:3200;
   if(Math.abs(o.x-view.x)>skip||Math.abs(o.y-view.y)>skip){o.fade=undefined;return;}
   const m=get(o.m);
   if(!ready(m))return;
   const k=o.k||1,r=m.r*k,dx=o.x-view.x,dy=o.y-view.y,d2=dx*dx+dy*dy;
   const a=dx*view.fx+dy*view.fy,side=dy*view.fx-dx*view.fy,depth=a*view.cp+view.eyeDepth+r+view.pitch*(Math.abs(o.z)+m.z*k);
   if(d2>(2821+r)*(2821+r)||depth<=0||side>depth*view.right+r*1.6||-side>depth*view.left+r*1.6||over?.hides(o.x,o.y,r,o.z+2*m.z*k)){o.fade=undefined;return;}
   o.dry=!!over&&!over.mirrors(o.x,o.y,r,o.z,o.z+2*m.z*k);
   const d=Math.sqrt(d2),reach=o.reach||Math.min(2821,900+r*40);
   const fresh=view.reset||o.fade===undefined,near=d-r<reach*(fresh||!o.fade?1:1.05),clear=near&&!(o.own&&obstructs(o.own));
   const rest=near&&o.thin||0;
   o.fade=fresh?clear?1:rest:clear?Math.min(1,o.fade+dt/.4):Math.max(rest,o.fade-dt/(near?.15:.4));
   const presence=o.fade*(o.show??1);
   if(presence<=.03)return;
   // Keep hero geometry close up. Thin distant silhouettes enter the
   // coarser mesh earlier when projected below about a twelfth of the view.
   const budget=1-.18*Math.min(1,Math.max(0,(d-r-540)/680));
   // A wide thing made of slim parts gives up its finest mesh sooner, but keeps
   // the next one for as long as its full width can be seen.
   const last=m.lod.length-1,slim=o.slim??r;
   if(fresh||o.lod===undefined){o.lod=level(d,slim,r,last,budget,1);o.mix=1;}
   else if(o.mix>=1){
    // A little slack either way, so a car on the line does not flip back and forth.
    const low=level(d,slim,r,last,budget,1.06),high=level(d,slim,r,last,budget,.94);
    const next=Math.max(low,Math.min(high,o.lod));
    if(next!==o.lod){o.was=o.lod;o.lod=next;o.mix=0;}
   }
   if(o.mix<1){
    o.mix=Math.min(1,o.mix+dt/.4);
    if(o.mix<1)add(m.lod[o.was],o,presence*Math.min(1,2-2*o.mix));
   }
   add(m.lod[o.lod],o,presence*Math.min(1,2*o.mix));
  }
  function add(l,o,presence){if(presence>.03){l.list.push(o);l.part.push(presence);}}
  function write(o,presence,j){
   const c=o.dye,q=o.q;
   data[j]=o.x;data[j+1]=o.y;data[j+2]=o.z;data[j+3]=o.k||1;
   if(q){data[j+4]=q[0];data[j+5]=q[1];data[j+6]=q[2];data[j+7]=q[3];}
   else{data[j+4]=data[j+5]=0;data[j+6]=Math.sin((o.a||0)/2);data[j+7]=Math.cos((o.a||0)/2);}
   data[j+8]=c?c[0]:1;data[j+9]=c?c[1]:1;data[j+10]=c?c[2]:1;data[j+11]=presence;
  }
  let extra=[],warmed;
  const combat=[];
  // These objects have already passed the scene's visibility check. Draw
  // exactly the current frame, including the instant a crate breaks.
  function item(name,x,y,z,a,k=1,q,paint){
   const air=name.startsWith('air-'),route=air||name.startsWith('signal-');
   if(air?!root.LCRAirportModels:route?!root.LCRSignalModels:!root.LCRCombatModels)return false;
   const m=get(route?name:'combat-'+name);
   if(!ready(m))return false;
   let dye;
   if(paint){
    const rgb=parseInt(paint.slice(1),16);
    dye=[(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255];
   }
   const d=route?Math.hypot(x-view.x,y-view.y):0;
   const step=route&&d>m.r*7+165?d>m.r*14+440?2:1:0;
   combat.push({level:m.lod[step],x,y,z,a,k,q,dye,part:veil});
   return true;
  }
  // Universal combat gear can appear anywhere. Scenery is requested by
  // the current map and the view's next ring of cells instead.
  const waiting=[],listed=new Set();
  const step=()=>{if(gl.isContextLost()||!waiting.length)return;get(waiting.shift());setTimeout(step,16);};
  // Lists what each file brings, once. True when there was something new.
  function unpack(){
   const fresh=packs().filter(k=>!listed.has(k)),idle=!waiting.length;
   for(const k of fresh){
    listed.add(k);
    // Signal pieces are requested by the current arena only.
    if(k===root.LCRCombatModels)waiting.push(...Object.keys(k.models));
   }
   if(fresh.length&&idle&&typeof setTimeout==='function')setTimeout(step,60);
   return !!fresh.length;
  }
  unpack();
  return {look,has,unpack,item,
   warmSignal(s){
    if(!root.LCRSignalModels||!s.air?.active||warmed===s.air.active)return;
    warmed=s.air.active;
    for(const i of s.air.active)if(s.props[i]?.model)get('signal-'+s.props[i].model);
    get('signal-cassette');get('signal-beacon');
   },
   waiting(list,s,me=0){
    const player=s.cars[me]||s.cars[0];
    const assets=list===fixed&&sectors?sectors.assets(player.x,player.y):list;
    let loading=false;
    for(const o of assets){
     const m=get(o.m);
     if(m&&!ready(m)&&!m.skins.some(q=>q.failed))loading=true;
    }
    return loading;
   },
   fill(list){
    fixed=list;sectors=root.LCRSectors?.index(list);requested=null;
    for(const o of list){o.fade=o.lod=undefined;if(!sectors)get(o.m);}
   },
   loose(list){extra=list;},
   arrived:()=>arrivals,
   // Something near is on the move, or has just come to rest.
   restless:()=>moving||moved,
   // Everything that throws a shadow into the square around x, y. `u` and `v`
   // say how far a shadow falls for each unit of height.
   cast(look,x,y,half,u,v,fallen){
    const sets=new Map();
    let n=0;
    for(const list of about)for(const o of list){
     // Grass lies too low to matter, and a landmark's plain mesh already casts.
     if(o.reach||o.mesh&&(o.mesh!=='ribcage'||o.mesh===fallen)||n>=MOST)continue;
     const X=o.x-o.z*u-x,Y=o.y-o.z*v-y;
     if(Math.abs(X)>half+700||Math.abs(Y)>half+700)continue;
     const m=get(o.m);
     if(!ready(m))continue;
     const r=m.r*(o.k||1)*2.6;
     if(Math.abs(X)>half+r||Math.abs(Y)>half+r)continue;
     if(!sets.has(m))sets.set(m,[]);
     sets.get(m).push(o);n++;
    }
    if(!n)return;
    n=0;
    for(const list of sets.values())for(const o of list)write(o,1,n++*SIZE);
    if(!sown){sown=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,sown);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);}
    gl.bindBuffer(gl.ARRAY_BUFFER,sown);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,n*SIZE);
    gl.activeTexture(gl.TEXTURE14);
    n=0;
    for(const [m,list] of sets){
     const l=m.lod[Math.min(1,m.lod.length-1)];
     gl.uniform1f(look.unit,m.unit);gl.uniform1f(look.finishKind,m.finish);
     if(m.finish>2)gl.bindTexture(gl.TEXTURE_2D,l.skin.map);
     gl.bindVertexArray(l.vao);gl.bindBuffer(gl.ARRAY_BUFFER,sown);
     for(let i=0;i<3;i++)gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,SIZE*4,(n*SIZE+i*4)*4);
     gl.drawElementsInstanced(gl.TRIANGLES,l.count,gl.UNSIGNED_SHORT,0,list.length);
     n+=list.length;
    }
   },
   choose(obstructs,dt,fallen){
    for(const m of models.values())if(m)for(const l of m.lod)l.list.length=l.part.length=0;
    if(active){
     const local=sectors?sectors.select(view.x,view.y):fixed;
     if(sectors&&requested!==local){
      requested=local;
      for(const o of sectors.assets(view.x,view.y))get(o.m);
     }
     // A landmark that is coming down is drawn by whatever moves it.
     for(const o of local)if(fallen&&o.mesh===fallen)o.fade=undefined;else pick(o,obstructs,dt);
     moved=moving;moving=false;
     for(const o of extra){
      if(o.live&&Math.abs(o.x-view.x)<1500&&Math.abs(o.y-view.y)<1500)moving=true;
      pick(o,obstructs,dt);
     }
     about=[local,extra];
    }
    for(const o of combat)add(o.level,o,o.part);
    combat.length=0;
    runs.length=used=0;
    for(const m of models.values())if(m)m.lod.forEach((l,i)=>{
     const n=Math.min(l.list.length,MOST-used);
     if(n<=0)return;
     // Those a puddle can show come first, so the reflection draws no others.
     let shown=0;
     for(const dry of [false,true]){
      for(let j=0;j<n;j++)if(!!l.list[j].dry===dry)write(l.list[j],l.part[j],used++*SIZE);
      if(!dry)shown=used;
     }
     runs.push([m,l,m.lod[Math.min(i+1,m.lod.length-1)],used-n,n,shown-used+n]);
    });
    extra=[];
    if(used){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used*SIZE);}
   },
   draw(flip){
    if(!used)return;
    gl.useProgram(look.p);gl.uniform1f(look.flip,flip);
    const many=flip>0&&!!post;gl.uniform1f(look.smoothed,many?1:0);if(many)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.activeTexture(gl.TEXTURE14);
    let map=null;
    for(const [m,near,less,first,all,shown] of runs){
     const n=flip<0?shown:all;if(!n)continue;
     // Reflections are small and rippled, so they take one step less detail.
     const l=flip<0?less:near;
     if(map!==l.skin.map){map=l.skin.map;gl.bindTexture(gl.TEXTURE_2D,map);}
     gl.uniform1f(look.unit,m.unit);gl.uniform1f(look.finishKind,m.finish);
     gl.bindVertexArray(l.vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
     for(let i=0;i<3;i++)gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,SIZE*4,(first*SIZE+i*4)*4);
     gl.drawElementsInstanced(gl.TRIANGLES,l.count,gl.UNSIGNED_SHORT,0,n);
    }
    if(many)gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.activeTexture(gl.TEXTURE1);gl.useProgram(scene.p);
   }
  };
 }
 // Each patch is copied into the vertex buffer before the next is drawn.
 const shadeQuad=Array.from({length:4},()=>[0,0,0,0]),shadeOrder=[0,1,2,0,2,3];
 // A soft patch of shade on the ground, long ways along `a`.
 function shade(x,y,z,a,long,wide,alpha=.5){
  const c=Math.cos(a),n=Math.sin(a),b=recording?glows:glass,H=root.LCRHills;
  const floor=land?H.height(land,x,y):0,lies=land&&(recording||Math.abs(z-floor)<14);
  function corner(i,u,v){
   const p=shadeQuad[i];
   p[0]=x+c*u*long-n*v*wide;p[1]=y+n*u*long+c*v*wide;
   p[2]=z+.45+(lies?H.height(land,p[0],p[1])-(recording?0:floor):0);
   p[3]=(u+1)*2+(v+1)/4;
  }
  function quad(u,v,U,V){corner(0,u,v);corner(1,U,v);corner(2,U,V);corner(3,u,V);}
  // Only split a patch where the corners rise or fall from its center.
  quad(-1,-1,1,1);
  const center=z+.45+(lies&&recording?floor:0);
  const flat=!lies||shadeQuad.every(p=>Math.abs(p[2]-center)<.05),m=flat?1:long>34?4:2,k=flat?1:wide>34?4:2;
  laying=true;
  try{for(let i=0;i<m;i++)for(let j=0;j<k;j++){
   if(!flat)quad(i*2/m-1,j*2/k-1,(i+1)*2/m-1,(j+1)*2/k-1);
   const from=b.n;
   face(shadeQuad,'#05060c',1,alpha,0,false,0);
   for(let e=0;e<6&&b.n>from;e++){b.verts[from+e*stride+8]=shadeQuad[shadeOrder[e]][3];b.verts[from+e*stride+9]=20;}
  }}finally{laying=false;}
 }
 function submit(b){
  gl.bindVertexArray(b.vao);gl.drawArrays(gl.TRIANGLES,0,b.n/stride);
 }
 // The blocks of hill in view, nearest first, so what they hide is never shaded.
 function survey(){
  const far=q=>Math.max(0,Math.abs(q.mx-view.x)-q.rx)+Math.max(0,Math.abs(q.my-view.y)-q.ry);
  hills.seen=hills.parts.filter(q=>inFrame(q)&&!behind(q)).sort((a,b)=>far(a)-far(b));
 }
 function drawHills(flip){
  gl.bindVertexArray(hills.vao);
  for(const q of hills.seen)if(flip>0||!q.beyondMirror)gl.drawElements(gl.TRIANGLES,q.count,gl.UNSIGNED_INT,q.from*4);
 }
 // The part of the picture where a puddle can lie. A slope holds none, so
 // nothing needs reflecting there. Ripples bend the picture a little.
 function mirrored(){
  if(!over)return true;
  const q=over.level;
  if(!q)return null;
  const at=(v,shift,scale,size)=>Math.max(0,Math.min(size,Math.round((.5+.5*(shift+scale*v))*size))),[a,b,c,d]=view.lens;
  const x0=at(q.u0-.12,a,c,mirrorW),x1=at(q.u1+.12,a,c,mirrorW),y0=at(q.v0-.16,b,d,mirrorH),y1=at(q.v1+.16,b,d,mirrorH);
  return x1>x0&&y1>y0?[x0,y0,x1-x0,y1-y0]:null;
 }
 function slopes(flip){
  if(!active||!land||!hills?.n)return;
  const look=flip<0?hills.wet:hills.look;
  gl.useProgram(look.p);gl.uniform1f(look.flip,flip);
  drawHills(flip);
 }
 // Where the sun stands on the screen, or beyond its edge, and how much of it
 // comes in. It lies well above the road, so the driver meets it as light that
 // falls in from the top. Nothing in the garage, and less for calm eyes.
 let clock=0,still=false,ashore=0,stage='';
 function sunlight(){
  if(!air.day||!post||stage==='garage')return null;
  const [a,b,c]=air.key,n=Math.hypot(a,b,c),along=(a*view.fx+b*view.fy)/n,side=(b*view.fx-a*view.fy)/n,z=c/n;
  const up=along*view.sp+z*view.cp,depth=along*view.cp-z*view.sp,[l0,l1,l2,l3]=view.lens;
  const u=Math.max(0,Math.min(1,(depth-.16)/.42)),big=Math.max(...air.tint),reach=Math.max(.08,depth);
  return {x:.5+.5*(l0+side*l2/reach),y:.5+.5*(l1+up*l3/reach),power:u*u*(3-2*u)*(still?.45:1),star:still?0:1,tint:air.tint.map(v=>v/big),
   heat:still?0:(air.heat||0)*.00105,time:clock,lens:view.lens,sp:view.sp,cp:view.cp,z:view.z,floor:ashore};
 }
 let renderedFrames=0;
 function finish(){
  // Compact maps have pickups too, but no street scenery pass.
  if(!active)stock?.choose();
  for(const b of [solids,glass,adds]){
   gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
   if(b.n)gl.bufferData(gl.ARRAY_BUFFER,b.verts,gl.STREAM_DRAW,0,b.n);
  }
  if(active&&land&&hills?.n)survey();
  if(active&&umbraOn)lightField.follow(lastBoard,air.key,silhouette,view.reset||stock?.restless(),stock?.arrived(),gone);
  ground?.draw();
  lightField.bind();
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER,wetSmooth?wet:fb);gl.viewport(0,0,mirrorW,mirrorH);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  setReflectionReach(view.reflectionReach);
  const shows=mirrored();
  if(shows){
   if(shows!==true){gl.enable(gl.SCISSOR_TEST);gl.scissor(...shows);}
   gl.useProgram(scene.p);gl.uniform1f(scene.flip,-1);sceneryPass(false,true);submit(solids);
   stock?.draw(-1);
   if(showroom||spare)garage.draw(-1);
   slopes(-1);
   // Flames burn in the puddles too.
   if(films){films.load();films.draw(-1);gl.disable(gl.BLEND);gl.depthMask(true);}
   gl.disable(gl.SCISSOR_TEST);
  }else films?.load();
  if(wetSmooth){
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb);
   gl.blitFramebuffer(0,0,mirrorW,mirrorH,0,0,mirrorW,mirrorH,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);
  }else gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);
  gl.bindFramebuffer(gl.FRAMEBUFFER,post?post.draw:null);gl.viewport(0,0,post?post.full.w:canvas.width,post?post.full.h:canvas.height);
  // Fill uncovered pixels last. Early depth rejection skips the expensive
  // road, reflection and sky shader under opaque buildings and cars.
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(scene.p);gl.uniform1f(scene.flip,1);sceneryPass(false);submit(solids);
  stock?.draw(1);
  if(showroom||spare)garage.draw(1);
  slopes(1);
  gl.depthMask(false);
  gl.useProgram(road.p);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.useProgram(scene.p);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  sceneryPass(true);submit(glass);
  if(adds.n){gl.blendFunc(gl.SRC_ALPHA,gl.ONE);submit(adds);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);}
  films?.draw(1);
  // Fade depth must never mask explosions and tracers behind a translucent wall.
  if(veiled)garage?.sheer();
  fadePass();
  gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  post?.show(air.look,rush,mood,sunlight());
  renderedFrames++;
 }
 function panel(pts,name,clip){
  const uv=panels.get(name);
  if(!uv)return;
  const b=recording?blocks:veil<1?glass:solids,offset=b.n;
  whole=true;face(pts,'#ffffff',1,1,-2,false,clip);whole=false;
  for(let i=0;i<6;i++){
   const j=offset+i*stride,q=uv[[0,1,2,0,2,3][i]];
   b.verts[j+3]=q[0];b.verts[j+4]=q[1];b.verts[j+9]=4;
  }
 }
 // True while anything this level shows is still on its way. A file that is
 // lost sets its name to 0 in index.html, so only `undefined` means it may come.
 function waiting(s,me){
  return root.LCRMaterials===undefined||matLoaded&&!fine&&!matFailed||
   root.LCREffects===undefined||!!films?.waiting()||
   !!garage?.waiting(carTypes(s))||fetchAirport(s)||
   !!s.full&&(root.LCRPropModels===undefined||root.LCRYardModels===undefined||resident!==s.mapName||!!stock?.waiting(standing,s,me)||!!stock?.waiting(root.LCRProps?.layout(s)||[],s,me));
 }
 function progress(s){
  const total=s.full?4:3;
  const done=(root.LCRMaterials!==undefined&&(!matLoaded||fine||matFailed)?1:0)+
   (root.LCREffects!==undefined&&!films?.waiting()?1:0)+
   (!garage?.waiting(carTypes(s))?1:0)+
   (s.full&&!fetchAirport(s)&&root.LCRPropModels!==undefined&&root.LCRYardModels!==undefined&&resident===s.mapName&&!stock?.waiting(standing,s)&&!stock?.waiting(root.LCRProps?.layout(s)||[],s)?1:0);
  return [done,total];
 }
 // The display canvas stays full size even when the HDR pass scales back.
 // Report the actual targets on demand without synchronizing with the GPU.
 function quality(){
  return {renderedFrames,scale,focus:!!post?.focus(),width:post?.full.w||canvas.width,height:post?.full.h||canvas.height,
   samples:post?.samples||0,mirrorW,mirrorH,mirrorSamples:wetSmooth?Math.min(wetMost,4):0,
   reflectionReach:view.reflectionReach,pressure:view.pressure,detail:!!fine,particles:!!films?.ready()};
 }
 return {begin,prepare,face,finish,panel,quality,scenery,syncAssets,waiting,progress,shade,item(...args){return stock?.item(...args);},loose(list){stock?.loose(list);},sharpness:()=>fineScreen()?requestedScale:1,car(type,pose){return garage?garage.add(type,pose):null;},wheel(...args){garage?.wheel(...args);},part(...args){garage?.part(...args);},
  release(){lastBoard=null;},
  burn({x,y,r,parts},fade,heat){
   const from=glass.n;
   for(const pts of parts)face(pts,'#000',1,Math.min(.999,fade),0,false,7);
   // Reuse the colour channels for normalised position and temperature.
   const v=glass.verts;
   for(let i=from;i<glass.n;i+=stride){
    v[i+3]=(v[i]-x)/r;v[i+4]=(v[i+1]-y)/r;v[i+5]=heat;v[i+9]=25;
   }
  },
  // Fire and smoke are ready to draw.
  smooth,films:()=>!!films?.ready(),puff(...p){if(veil<1){p[10]*=veil;p[11]*=veil;}films.add(...p);},veil(k){veil=k;if(k<1)veiled=true;},body(on,finish=1){material=on?finish:0;},
  shaft(pts,alpha){
   const saved=material;material=24;
   face(pts,'#ffedca',1,alpha,0,false,7,false,false,true);
   material=saved;
  },
  add(pts,color,alpha,clip=7){face(pts,color,1,Math.min(.99,alpha),0,true,clip,false,false,true);},
  halo(pos,radius,color,alpha,additive=false){face([pos,pos,pos,pos],color,1,Math.min(.99,alpha),0,false,radius,true,false,additive);}
 };
}
let renderer,lost=false;
const redraw=()=>root.dispatchEvent(new Event('lcr-redraw'));
// Each car is a file of its own, so a match waits only for the cars it shows.
// The number is the build that last changed the file. sw.js lists the same ones.
const carFiles=[60,60,80,81,81,60,80,60,81,80,81].map((v,i)=>'car-'+i+'.js?v='+v),asked=[];
// The model, or undefined while it may still come, or 0 once its file is lost.
function fetchCar(type){
 const cars=root.LCRCars||=[];
 if(cars[type]===undefined&&!asked[type]){
  asked[type]=true;
  const tag=root.document.createElement('script'),settle=()=>{cars[type]??=0;redraw();};
  tag.onload=tag.onerror=settle;tag.src=carFiles[type];root.document.head?.append(tag);
 }
 return cars[type];
}
// Only the airport needs its own scenery, so only its players fetch it.
let airAsked=false;
function fetchAirport(s){
 if(s.arena!=='airport'||!s.full)return false;
 if(root.LCRAirportModels===undefined&&!airAsked){
  airAsked=true;
  const tag=root.document.createElement('script'),settle=()=>{root.LCRAirportModels??=0;renderer?.syncAssets?.();redraw();};
  tag.onload=tag.onerror=settle;tag.src='airport-models.js?v=96';root.document.head?.append(tag);
 }
 return root.LCRAirportModels===undefined;
}
const carTypes=s=>(s.cars||[]).filter(c=>!c.bossKind||c.bossKind==='tide').map(c=>c.type);
const carsComing=s=>carTypes(s).map(fetchCar).includes(undefined);
// A failed allocation must release the renderer just like a lost context.
// Otherwise late asset uploads and the old drawing scale survive on Canvas.
function dropRenderer(){lost=true;renderer=null;canvas.hidden=true;redraw();}
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault();dropRenderer();
});
canvas.addEventListener('webglcontextrestored',()=>{lost=false;renderer=null;redraw();});
// Map selection and context restoration use the same preparation path.
// A normal frame just reuses the selected map's buffers and textures.
function ready(s,build,frame){
 if(lost)return null;
 try{
  if(!renderer){
   const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:true});
   if(!gl){lost=true;return null;}
   renderer=pipeline(gl);
  }
  // The whole grid, so the rivals are on their way while the menu is still up.
  carTypes(s).forEach(fetchCar);fetchAirport(s);
  if(s.full)renderer.prepare(s,group=>build(s,renderer,group));
  if(frame)renderer.begin(frame);
  return renderer;
 }catch(e){
  dropRenderer();
  console.warn('Canvas graphics enabled.',e.message);
  return null;
 }
}
function reflectionBudget(pressure=0,photo=false){
 if(photo||!Number.isFinite(pressure)||pressure<=0)return 2820;
 return 2820-630*Math.min(2,pressure);
}
root.LCRRoad={
 pacer,reflectionBudget,
 quality(){return !lost&&renderer?renderer.quality():null;},
 prepare(s,build){ready(s,build);},
 begin(options,build){return ready(options.s,build,options);},
 syncAssets(){renderer?.syncAssets?.();},
 // True once this machine has turned out to draw the simple Canvas picture.
 plain(){return lost;},
 // False on Canvas and older cards, which draw the plain shapes anyway.
 waiting(s,me){
  if(lost)return false;
  if(!renderer)return root.LCRMaterials===undefined||root.LCREffects===undefined||carsComing(s)||fetchAirport(s)||(!!s.full&&(root.LCRPropModels===undefined||root.LCRYardModels===undefined));
  return !!renderer.waiting(s,me);
 },
 progress(s){
  if(lost)return [s.full?4:3,s.full?4:3];
  if(!renderer){
   const total=s.full?4:3;
   const done=(root.LCRMaterials!==undefined?1:0)+(root.LCREffects!==undefined?1:0)+(carsComing(s)?0:1)+(s.full&&!fetchAirport(s)&&root.LCRPropModels!==undefined&&root.LCRYardModels!==undefined?1:0);
   return [done,total];
  }
  return renderer.progress(s);
 },
 // How much of the usual overlay resolution to draw, while frames run late.
 sharpness(){return renderer?.sharpness()??1;}
};
})(window);
