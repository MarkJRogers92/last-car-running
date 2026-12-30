// Twenty-one skies: two for each arena after dark, and one by day, and two more
// that only the campaign shows. Each is painted
// once, when its arena is chosen, into a panorama that wraps around the whole
// map. The painting can be as rich as it likes: while driving, the sky costs one
// texture read per pixel.
(function(root){
'use strict';
// Shared with every shader that fades into the distance. `haze` is the plain
// air of the venue, and one side of the horizon glows with its sun or moon.
const air=`
uniform int hour; // 0 is the arena's own night, 1 its second mood, 2 daylight, -1 a sky of the campaign
uniform vec2 airTo;
uniform vec3 airGlow;
vec3 mist(vec2 d){
 float k=max(0.,dot(d,airTo));
 return haze+airGlow*k*k*k;
}
// Rows near the horizon get most of the panorama, because that is where the
// driver looks.
// Keep the resolution above the horizon, but use the bottom rows for the
// valley visible from a bridge, high chase rig or replay camera.
vec2 domeUV(vec3 r){
 float z=r.z<0.?r.z*.20:r.z;
 return vec2(atan(r.y,r.x)*.15915494+.5,sqrt(clamp((z+.04)/1.04,0.,1.)));
}
`;
const tools=`#version 300 es
precision highp float;
precision highp int;
uniform int venue;
uniform vec3 haze;
uniform vec2 px;
in vec2 uv;
out vec4 frag;
`+air+`
const float TAU=6.2831853;
// Lamps and lit windows on the skyline go out by day.
float dark(){return hour>1?0.:1.;}
float square(float x){return x*x;}
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float soft(vec2 p){
 vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p,int n){
 float s=0.,a=.5,t=0.;
 for(int i=0;i<n;i++){s+=a*soft(p);t+=a;a*=.5;p=mat2(1.62,1.18,-1.18,1.62)*p+17.3;}
 return s/t;
}
float ridged(vec2 p,int n){
 float s=0.,a=.5,t=0.;
 for(int i=0;i<n;i++){float v=1.-abs(2.*soft(p)-1.);s+=a*v*v;t+=a;a*=.5;p=mat2(1.62,1.18,-1.18,1.62)*p+9.1;}
 return s/t;
}
// Cloud thickness on a flat ceiling, folded over itself so banks look blown.
float bank(vec2 p,float cover,float edge){
 vec2 w=vec2(fbm(p*.7+3.1,3),fbm(p*.7+21.7,3))-.5;
 return smoothstep(cover,cover+edge,fbm(p+w*1.9,6));
}
// Thickness and how much of the light still arrives, stepping toward it.
vec2 clouds(vec2 p,vec2 to,float cover,float edge){
 float d=bank(p,cover,edge);
 if(d<=0.)return vec2(0.);
 float block=bank(p+to*.16,cover,edge)*.6+bank(p+to*.42,cover,edge)*.4;
 return vec2(d,exp(-1.9*block)*(1.-.45*d*d));
}
vec3 starfield(vec3 r,float amount){
 vec3 c=vec3(0.);
 vec2 p=vec2(atan(r.y,r.x),asin(clamp(r.z,-1.,1.)));
 for(int i=0;i<3;i++){
  float k=float(i),n=95.+75.*k;
  vec2 g=vec2(p.x*n*cos(p.y*.9),p.y*n),id=floor(g),f=fract(g)-.5;
  float h=hash(id+k*71.);
  if(h>.90){
   vec2 o=(vec2(hash(id+3.7),hash(id+9.1))-.5)*.6;
   float s=exp(-dot(f-o,f-o)*(130.-30.*k));
   c+=s*mix(vec3(.65,.80,1.),vec3(1.,.84,.66),hash(id+5.5))*(.35+2.4*pow(fract(h*97.),7.));
  }
 }
 return c*amount;
}
vec3 disc(vec3 r,vec3 to,float size,vec3 lit,vec3 dim){
 vec3 u=normalize(cross(to,vec3(0,0,1))),v=cross(u,to);
 vec2 q=vec2(dot(r,u),dot(r,v))/size;
 float l=length(q);
 float maria=fbm(q*1.7+4.,5),pit=ridged(q*4.+2.,4);
 vec3 c=mix(lit,dim,smoothstep(.42,.66,maria)*.75)*(.86+.22*pit);
 return c*(1.-.28*l*l);
}
// One rank of towers around the horizon, count of them in the full circle.
void towers(inout vec3 col,float az,float z,vec2 d,float count,float low,float high,float seed,vec3 body,float lamps,float veil){
 float a=az*count,id=floor(a),u=fract(a);
 float r=hash(vec2(id,seed)),q=hash(vec2(id,seed+7.)),s=hash(vec2(id,seed+13.));
 float centre=smoothstep(.30,.72,fbm(d*1.6+seed,2));
 float h=low+(high-low)*(.16+.84*r*r)*(.22+1.05*centre);
 float w=abs(u-.5),top=h;
 if(q>.42&&w>.30)top=h*(.62+.2*s);
 if(q>.78&&w>.17)top=min(top,h*.86);
 if(s>.90&&w<.022)top=h+.022+.03*q;
 if(q<.2)top=h-abs(u-.5)*.03;
 vec3 air=mist(d);
 if(z<top&&u>.02*s&&u<1.-.04*q){
  float up=clamp(z/max(top,.001),0.,1.);
  vec3 c=body*(.75+.5*q)*(1.+.35*(u-.5));
  float cols=3.+floor(q*5.),row=.0052+.0022*s;
  vec2 g=vec2(u*cols*(w<.3||q<=.42?1.:1.3),z/row),cell=floor(g),f=fract(g);
  float storey=hash(vec2(cell.y,id+seed)),on=hash(vec2(cell.x+id*17.,cell.y+seed*3.));
  float open=step(1.-lamps*(storey>.82?2.2:storey<.25?.25:1.),on);
  float pane=smoothstep(.12,.22,f.x)*(1.-smoothstep(.74,.86,f.x))*smoothstep(.22,.34,f.y)*(1.-smoothstep(.72,.84,f.y));
  vec3 warm=mix(vec3(1.,.66,.32),vec3(1.,.86,.62),fract(on*13.));
  vec3 tint=s<.18?vec3(.45,.86,1.):s>.86&&venue==0?vec3(1.,.42,.78):warm;
  c+=pane*(open*tint*(.45+.75*fract(on*37.))+vec3(.012,.016,.03));
  // Lit crowns and thin vertical neon on a few of them.
  if(venue==0||venue==4){
   if(r>.80)c+=smoothstep(top-.0045,top-.002,z)*(s<.5?vec3(.15,.95,1.):vec3(1.,.22,.62))*1.3*dark();
   if(venue==0&&q>.9)c+=(1.-smoothstep(.0,.028,abs(u-.24)))*vec3(1.,.25,.6)*.8*step(z,top*.9)*dark();
  }
  col=mix(c,air*1.15,clamp(veil+.55*exp(-z*26.),0.,1.));
 }
 if(s>.90){
  // Aircraft lamp at the top of each mast.
  vec2 b=vec2((u-.5)*TAU/count,z-(h+.022+.03*q));
  col+=vec3(1.,.10,.06)*(exp(-dot(b,b)*90000.)*2.2+exp(-length(b)*230.)*.35)*dark();
 }
}
// A mountain range. Faces turned to the light are paler, and snow holds on
// the high shoulders.
void range(inout vec3 col,vec2 d,float z,float seed,float freq,float base,float tall,vec3 rock,vec3 lit,float snow,float veil,float side){
 vec2 p=d*freq+seed,e=vec2(-d.y,d.x)*.012*side;
 float h=base+tall*ridged(p,6)*(.35+.9*soft(d*2.1+seed*1.7));
 float t=base+tall*ridged(p+e*freq*.4,6)*(.35+.9*soft((d+e*.4)*2.1+seed*1.7));
 if(z<h){
  float below=(h-z)/max(tall,.001);
  vec3 c;
  bool form=hour>1||hour<0;
  if(form){
   // Seen by day the slopes need a shape: spurs with a bright and a dull side,
   // snow lying where it can, and bare rock under it.
   vec2 across=vec2(-d.y,d.x),q=d*freq*9.*(1.+(h-z)*1.3)+seed,o=across*.13*dot(across,vec2(.93,.36))-d*.09;
   float spur=ridged(q,5),face=clamp(.44+(spur-ridged(q+o,5))*2.4+(h-t)*8.,0.,1.);
   c=mix(rock,lit,face);
   float lies=(1.-smoothstep(.20,.66,below+.62*(.52-spur)))*smoothstep(.14,.44,face)*snow;
   c=mix(c,mix(vec3(.64,.74,.88),vec3(1.06,1.05,1.03),face),lies);
  }else{
   float fold=ridged(vec2(dot(p,vec2(1.,.3))*5.+below*1.8,below*3.4+seed),4);
   float face=clamp(.45+(h-t)*46.,0.,1.)*(.45+.75*fold);
   c=mix(rock,lit,face);
   float cap=(1.-smoothstep(.04,.30,below+.32*fold-.05))*snow;
   c=mix(c,vec3(.62,.76,.92)*(.40+.75*face),cap);
  }
  col=mix(c,mist(d)*1.08,clamp(veil+(form?.42:.85)*exp(-z*34.),0.,1.));
 }
}
void conifers(inout vec3 col,float az,vec2 d,float z,float count,float base,float tall,float seed,vec3 tint){
 for(int i=0;i<2;i++){
  float a=az*count+float(i)*.5,id=floor(a),u=fract(a)-.5,r=hash(vec2(mod(id,count),seed+float(i)*9.));
  float h=tall*(.45+.75*r)*(.6+.8*soft(d*5.+seed)),y=(z-base)/h;
  float tier=fract(y*6.),w=(1.-y)*(.30+.16*tier*-1.+.12)*(.75+.5*r);
  if(z<base||(y<1.&&abs(u+.1*(r-.5))<w)){col=tint*(.75+.5*r);if(hour>1)col=mix(col,mist(d),.16+.62*exp(-max(z,0.)*52.));}
 }
}
// Seen below the skyline from high roads. Keep the lights broken up, with a
// dark band between districts. The first and last strips meet at the seam.
vec3 foothills(vec2 d,float az,float z){
 float depth=-z;
 vec3 air=mist(d);
 float grade=fbm(d*5.+depth*vec2(1.,3.),3);
 float y=depth+.048*grade+.013*sin(az*TAU*4.);
 vec3 low=air*(.49+.42*grade);
 if(hour>1){
  // By day it is land, and takes on the colour of the air as it goes away.
  vec3 land=venue==1?vec3(.24,.38,.20):venue==2?vec3(.62,.35,.21):venue==3?vec3(.37,.31,.27):venue==4?vec3(.27,.43,.19):venue==6?vec3(.38,.46,.28):vec3(.42,.42,.45);
  low=mix(air,land*(.72+.56*grade),.66*smoothstep(0.,.045,depth));
 }
 float vapor=.14+.36*fbm(vec2(d.x*8.+d.y*6.,y*35.),3);
 if(venue==1&&hour==1)return air*(.93+.10*grade);
 if(venue==1){
  // Tree lines recede up the valley. Give each hill its own silhouette
  // and keep the mist in the dips rather than on a single horizon line.
  low=air*(.97+.22*grade);
  for(int i=0;i<3;i++){
   float k=float(i),ridge=.005+k*.047+.06*soft(d*(6.+k*3.)+k);
   float a=az*(638.-k*116.),row=hash(vec2(floor(a),21.+k));
   float tip=(.005+.026*row)*(.18+.82*(1.-abs(fract(a)*2.-1.)));
   float band=smoothstep(ridge-tip-.001,ridge-tip+.001,depth);
   vec3 pine=(hour>1?mix(vec3(.200,.310,.240),vec3(.085,.170,.095),k*.5):mix(vec3(.051,.121,.157),vec3(.012,.044,.068),k*.5))*(.77+.36*row);
   low=mix(low,pine,band*.9);
   low+=vec3(.035,.064,.077)*band*smoothstep(.012,.040,depth-ridge);
  }
  return mix(low,air,vapor*.46);
 }
 if(venue==5){
  float ripple=soft(vec2(az*200.,depth*590.));
  float bay=pow(max(0.,dot(d,vec2(.58,.81))),48.);
  return air*(hour>1?vec3(.40,.62,.80):vec3(1.))*(.44+.29*ripple)+(hour>1?vec3(1.1,1.05,.95):hour>0?vec3(1.5,.80,.36):vec3(.49,.77,.93))*bay*(.06+.34*ripple*ripple);
 }
 vec2 cell=vec2(az*346.,y*121.),id=floor(cell),q=fract(cell);
 float lit=hash(id+47.),avenue=.067+.012*sin(d.x*9.+d.y*3.);
 float arc=y-avenue-.036*soft(d*6.+14.);
 float highway=(1.-smoothstep(.0006,.0025,abs(arc)))*(.22+.72*step(.51,fract(az*642.)))*smoothstep(.26,.65,grade);
 highway+=.36*(1.-smoothstep(.001,.003,abs(arc-.005)))*smoothstep(.30,.65,soft(d*12.));
 float windows=step(.74,lit)*step(.2,q.x)*step(q.x,.7)*step(.50,q.y)*smoothstep(.2,.62,grade);
 vec3 night=mix(vec3(1.,.46,.17),vec3(.30,.67,.93),step(.87,lit)*float(venue!=3));
 if(venue==2||venue==3)night=vec3(1.,.41,.095);
 if(venue==2)windows*=.22;
 low+=night*(windows*.61+highway*.58)*dark();
 return mix(low,air,vapor);
}
// Distinct stepped crowns, antennae and banks of lit offices on the two
// metropolitan skylines. All dimensions are angles on the panorama.
void downtown(inout vec3 col,float az,vec2 d,float z,float scale){
 float g=az*17.,i=floor(g),seed=hash(vec2(i,37.));
 if(seed<.36)return;
 float shape=hash(vec2(i+5.,16.)),shift=hash(vec2(i,91.));
 float u=(fract(g)-.5+.52*(shift-.5))*TAU/17.;
 float h=(.182+.19*hash(vec2(i,55.)))*scale,w=(.018+.018*hash(vec2(i,74.)))*scale;
 float y=z/h,side=abs(u)/w;
 if(side>1.2||y>1.21||y<.02)return;
 vec3 tube=seed>.73?vec3(.35,.89,1.45):seed>.49?vec3(1.32,.29,.55):vec3(1.36,.83,.36);
 // Stepped, sloping and split crowns. The spire only belongs on a stepped roof.
 float width=y<.66?1.:y<.79?.78:y<.91?.54:y<1.?.30:.035;
 float cap=1.15;
 if(shape<.37){
  cap=.94+.105*u/w;
  width=1.-.32*y;
 }else if(shape<.68){
  cap=side>.49?1.:.88;
  width=y<.82?1.:.85;
 }
 if(side<width&&y<cap){
  // By day the same crowns are pale stone, blue glass and painted trim.
  vec3 wall=mix(vec3(.031,.034,.085),vec3(.115,.085,.165),smoothstep(-.02,.02,u));
  if(hour>1){wall=mix(vec3(.34,.42,.54),vec3(.62,.65,.69),smoothstep(-.02,.02,u))*(.86+.22*seed);tube=tube*.16+vec3(-.06);}
  vec2 pane=vec2((u/w+1.)*5.5,y*43.);
  float home=hash(floor(pane)+i*19.);
  if(y<.91&&home>.58&&fract(pane.x)>.46&&fract(pane.y)>.5)wall+=hour>1?vec3(-.13,-.09,-.03):mix(tube,vec3(1.,.81,.52),home)*.58;
  if(shape<.68){
   if(cap-y<.019||side>width-.045)wall+=tube*.76;
   if(y<.79&&fract(y*8.+shift)<.048)wall+=tube*.3;
  }else{
   if((y<1.&&side>width-.061)||(y>.91&&y<1.))wall+=tube*.70;
   if(min(abs(y-.655),min(abs(y-.785),abs(y-.905)))<.009)wall+=tube*.73;
  }
  col=mix(wall,mist(d),clamp(.20+.55*exp(-6.*y),0.,1.));
 }
 vec2 tip=vec2(u-w*(shape<.37?.67:shape<.68?.68:0.),z-h*(shape<.37?1.01:shape<.68?1.:1.15));
 col+=vec3(1.8,.21,.11)*exp(-length(tip)*315.)*dark();
}
// Paired suspension towers, cables, hangers, roadway and marker lights.
void crossing(inout vec3 col,vec2 d,float z,vec2 center,float size,vec3 ink){
 vec2 across=vec2(-center.y,center.x);
 float x=abs(atan(dot(d,across),dot(d,center)))/size,y=z/size;
 if(x>.91||y>.26||y<0.)return;
 float tower=abs(x-.35),deck=.050-.025*x*x;
 float cable=x<.35?.078+1.12*x*x:.064+1.23*max(.0,.70-x)*max(.0,.70-x);
 float lead=abs(y-cable);
 float v=(y-deck)/.165;
 if(abs(y-deck)<.0065||(y<deck&&abs(fract((x+.04)/.126)-.5)<.038))col=ink;
 if(x<.73&&y>deck&&y<cable&&abs(fract(x*42.)-.5)<.034)col=mix(col,ink,.84);
 if(x<.73&&lead<.0019)col=ink+vec3(.14,.23,.27);
 if(y<.231&&(tower<.009&&v<0.||abs(tower-.014)<.0045||tower<.018&&fract(v*4.)<.087))col=ink;
 if(x<.72&&lead<.005){
  float pin=abs(fract(x*61.)-.5);
  col+=vec3(.75,1.42,1.72)*smoothstep(.29,.46,pin)*(1.-smoothstep(.001,.004,lead))*dark();
 }
 col+=vec3(1.25,.69,.25)*(1.-smoothstep(.001,.004,abs(y-deck-.008)))*step(.77,fract(x*69.))*dark();
 col+=vec3(1.87,.18,.09)*exp(-length(vec2(tower-.014,y-.232))*260.)*dark();
}
// Buttes, fins and pylons on the desert skyline. The colours come from the mood.
void mesas(inout vec3 col,vec2 d,float az,float z,float side,vec3 air,mat3 shade,mat2x3 fin,vec3 ink){
 // Mesas: flat tops, steep sides, strata.
 for(int i=0;i<3;i++){
  float k=float(i),n=soft(d*(2.6+1.7*k)+9.+k*13.)*.7+soft(d*(7.+4.*k)+3.*k)*.3;
  float shelf=smoothstep(.50-.02*k,.535-.02*k,n)*.62+smoothstep(.60,.625,n)*.38;
  float h=.018+(.125-.031*k)*shelf+.010*fbm(d*(26.+k*9.)+k,3)+(1.-shelf)*.016*n;
  if(z<h){
   float strata=soft(vec2(z*210.+3.*fbm(d*9.,2),k*5.));
   vec3 rock=mix(shade[0],shade[1],k*.5);
   rock*=.72+.5*strata*shelf;
   rock+=shade[2]*(1.-smoothstep(.0,.010,h-z))*side*(1.-k*.25);
   col=mix(rock,air*1.05,clamp((.46-.20*k)+.7*exp(-z*40.),0.,1.));
  }
 }
 // Narrow sandstone fins rise out of the eroded mesa shelves.
 float face=az*23.,row=floor(face),v=fract(face)-.5,salt=hash(vec2(row,7.));
 float crag=hash(vec2(row,32.));
 v+=.30*(hash(vec2(row,5.))-.5);
 float butte=(.123+.15*crag)*(.91+.09*soft(d*50.));
 if(salt>.48&&z<butte){
  float cut=z/butte,extent=.030+.074*salt+.040*step(cut,.53+.36*salt)+.023*soft(d*96.+z*29.);
  extent+=.24*(1.-smoothstep(.04,.29+.35*crag,cut));
  v+=.049*cut*sign(crag-.62)+.013*soft(vec2(row,z*83.));
  if(abs(v)<extent){
   float lit=smoothstep(-.048,.024,v*sign(dot(d,vec2(.63,.76))));
   vec3 rock=mix(fin[0],fin[1],(.18+.82*side)*lit);
   rock*=.67+.36*fbm(vec2(v*48.,z*6.),4)+.13*soft(vec2(z*240.,salt));
   col=mix(rock,air,clamp(.21+.69*exp(-z*14.),0.,1.));
  }
 }
 // Transmission towers and a lonely water tank against the light.
 float t=az*46.,id=floor(t),u=(fract(t)-.5)/46.*TAU;
 if(hash(vec2(id,8.))>.55){
  float h=.060+.012*hash(vec2(id,4.)),y=z/h,w=.0085*(1.-y)+.0012;
  float leg=min(abs(abs(u)-w),abs(abs(u)-w*abs(fract(y*5.)*2.-1.)));
  float arms=step(abs(u),.012)*step(min(abs(y-.72),abs(y-.88)),.018);
  if(z<h&&(leg<.0009||arms>0.))col=ink;
 }
}
// Two ranks of steelworks with cranes, stacks, flares and sheds.
void works(inout vec3 col,vec2 d,float az,float z,float up,vec3 air,vec3 far,vec3 mid,vec3 near,vec3 smoke,vec3 lit,float sparks){
 towers(col,az,z,d,150.,.022,.085,19.,far,.16,.46);
 // Lattice loading booms high above the smelters.
 float boom=az*12.,yard=floor(boom),crane=(fract(boom)-.43)*TAU/12.;
 float crown=.147+.094*hash(vec2(yard,42.)),strut=abs(crane);
 if(hash(vec2(yard,13.))>.26&&z<crown+.092){
  float y=z-crown-.26*crane;
  bool mast=strut<.012&&z<crown+.06&&(strut>.009||abs(strut-.010*abs(fract(z*25.)*2.-1.))<.0015);
  bool jib=crane>-.091&&crane<.204&&abs(y)<.008&&(abs(y)>.005||abs(y-.006*sin(crane*265.))<.0015);
  bool wire=crane>0.&&crane<.203&&abs(z-crown-.058+.04*crane)<.0013;
  bool hoist=abs(crane-.151)<.0014&&y<0.&&y>-.103;
  if(mast||jib||wire||hoist||(abs(crane+.044)<.021&&abs(y)<.017))col=mix(air,near*vec3(1.2,1.045,.885),.80);
  col+=vec3(2.,.27,.08)*exp(-length(vec2(crane-.203,y))*295.)*dark();
 }
 // Two ranks of works. Every stack trails its own smoke.
 for(int i=0;i<2;i++){
  float k=float(i),count=i==0?58.:34.,t=az*count+.37*k,id=floor(t),seed=11.+k*31.;
  for(int n=-1;n<=1;n++){
   float me=mod(id+float(n),count),r0=hash(vec2(me,seed)),r1=hash(vec2(me,seed+5.)),r2=hash(vec2(me,seed+9.));
   float u=(t-(id+float(n))-.5-(r1-.5)*.5)/count*TAU;
   float h=(i==0?.060:.070)+(i==0?.085:.135)*r0*r0,w=(i==0?.0034:.0062)*(1.+.6*r2);
   vec3 iron=i==0?mid:near;
   if(r2>.14){
    float rise=max(0.,z-h),drift=u-rise*(.55+.5*r1)-1.6*rise*rise;
    float body=smoothstep(.36,.70,fbm(vec2(drift*(40.-14.*k),z*24.-r0*30.),5))*exp(-square(drift/(w*1.1+.26*rise)))*step(h,z)*exp(-rise*9.);
    col=mix(col,smoke+lit*(.22+.55*exp(-rise*24.)),clamp(body*1.3,0.,.9));
   }
   float flue=w*(1.+.35*(1.-z/h));
   if(z<h&&abs(u)<flue){
    col=iron*(1.+.9*u/flue)+vec3(.9,.26,.07)*.10*smoothstep(.2,1.,u/flue);
    if(fract((h-z)*46.)<.22&&z>h*.6)col+=vec3(.26,.075,.03);
    col=mix(col,air,(i==0?.36:.06)+.6*exp(-z*40.));
   }
   vec2 b=vec2(u,z-h);
   if(r2<=.14){
    // A gas flare instead of smoke.
    float lick=b.y/(.030+.012*r0),wob=.0016*sin(b.y*300.+r0*9.);
    float flame=exp(-square((b.x-wob)/(.0042*max(.15,1.1-lick*.8))))*step(0.,b.y)*step(lick,1.);
    col+=vec3(2.4,.92,.22)*flame*(1.-lick*.6)*mix(.40,1.,dark())+vec3(1.,.32,.07)*exp(-length(b-vec2(0.,.012))*34.)*mix(.05,.60,dark());
   }else if(r2>.72)col+=vec3(1.,.09,.04)*(exp(-dot(b,b)*70000.)*2.+exp(-length(b)*190.)*.30)*dark();
  }
  // Sheds, conveyors and cooling towers under the stacks.
  float s=az*(i==0?96.:61.),sid=floor(s),su=fract(s),sr=hash(vec2(sid,seed+17.));
  float roof=(i==0?.030:.024)+.040*sr*sr+.010*(sr>.5?abs(fract(su*3.)-.5):su);
  if(sr>.86)roof=.075+.55*pow(abs(su-.5),2.)*.05;
  if(sr>.86&&abs(su-.5)>.36-.10*sin(min(1.,z/.075)*3.1))roof=.02;
  if(z<roof){
   vec3 wall=i==0?mid*vec3(1.0416667,1.0434783,1.0238095):near*vec3(.92,.9545454,.9615385);
   vec2 g=vec2(su*7.,z*190.);
   if(sr<=.86)wall+=step(.80,hash(floor(g)+sid))*step(.30,fract(g.x))*step(.45,fract(g.y))*(hour>1?vec3(-.09,-.07,-.04):vec3(1.05,.42,.10)*.75);
   col=mix(wall,air,(i==0?.36:.05)+.55*exp(-z*42.));
  }
 }
 // Sparks carried up on the heat.
 vec2 g=vec2(az*620.,z*170.),id=floor(g),f=fract(g)-.5;
 float e=hash(id+77.);
 col+=vec3(1.6,.58,.14)*step(.985,e)*exp(-dot(f,f)*42.)*exp(-up*6.)*sparks;
}
void shoreline(inout vec3 col,vec2 d,float az,float z,vec3 air,vec3 town,vec3 ink,vec3 ink2,vec3 stone){
 // A low line of distant ferries and the old lighthouse.
 towers(col,az,z,d,105.,.013,.11,11.,town,.29*dark(),.47);
 crossing(col,d,z,vec2(.997,.077),1.,ink);
 crossing(col,d,z,vec2(-.85,.527),.62,ink2);
 float a=atan(dot(d,vec2(-.72,.69)),dot(d,vec2(.69,.72)));
 float tower=step(abs(a),.0045+max(0.,.11-z)*.045)*step(z,.112);
 if(tower>0.)col=mix(stone,air,.22);
 vec2 lp=vec2(a,z-.112);
 col+=vec3(1.7,.84,.30)*(exp(-dot(lp,lp)*85000.)+exp(-length(lp)*170.)*.40)*dark();
}
// Low hills with a city spread over their feet, a control tower and the line of
// planes coming in to land. Everything keeps its place in both moods.
void airfield(inout vec3 col,vec2 d,float az,float z,vec3 air,vec3 far,vec3 near,vec3 town,float lamps,float veil){
 for(int i=0;i<2;i++){
  float k=float(i),h=(.082-.040*k)*(.42+.95*fbm(d*(2.4+1.7*k)+3.+k*17.,5));
  if(z<h){
   col=mix(far,near,k)*(.82+.30*fbm(vec2(az*(210.+90.*k),z*60.),3));
   // Streets on the slopes, brightest low down.
   vec2 g=vec2(az*(620.-170.*k),z*(330.-90.*k)),id=floor(g),f=fract(g)-.5;
   float e=hash(id+k*31.),block=smoothstep(.42,.66,soft(d*7.+k*5.)),low=exp(-z*(26.-8.*k));
   float on=step(.86-.30*block*low,e)*exp(-dot(f,f)*22.);
   col+=mix(vec3(1.35,.70,.26),vec3(.75,.92,1.20),step(.90,fract(e*41.)))*on*lamps*(.25+.95*low);
   col=mix(col,air*1.06,clamp(veil*(1.-.45*k)+.62*exp(-z*34.),0.,1.));
  }
 }
 towers(col,az,z,d,170.,.016,.092,53.,town,.30*lamps,.34+.4*veil);
 // The tower of the next field over.
 float a=atan(dot(d,vec2(-.31,.95)),dot(d,vec2(.95,.31)));
 float w=z<.096?.0046+.004*exp(-z*60.):z<.124?.0046+(z-.096)*.30:z<.131?.0105:.0009;
 if(abs(a)<w&&z<.156){
  col=mix(town*.62,air,.22+.5*veil);
  if(z>.102&&z<.121)col=mix(col,vec3(.50,1.10,.98),(.35+.5*step(.18,abs(fract(a*330.)-.5)))*max(lamps,.35));
 }
 vec2 b=vec2(a,z-.157);col+=vec3(1.7,.16,.08)*(exp(-dot(b,b)*80000.)+exp(-length(b)*200.)*.25)*dark();
 // Lamps on the way in: each one smaller, lower and further out.
 for(int i=0;i<5;i++){
  float k=float(i);
  vec2 p=vec2(atan(dot(d,vec2(-.10,.995)),dot(d,vec2(.995,.10)))-.030*k*(1.+.2*k),z-.235+.041*k);
  p.y+=.004*sin(k*4.);
  float s=1.-.13*k;
  col+=vec3(1.5,1.42,1.20)*mix(.30,1.,dark())*(exp(-dot(p,p)*52000./s)*1.9+exp(-length(p)*(120.+30.*k))*.34*dark())*s*(1.-.55*veil);
 }
}
// Vapour trails: straight, frayed behind and sharp at the plane.
float trails(vec3 r,float seed){
 vec2 p=r.xy/(max(0.,r.z)+.10);
 float sum=0.;
 for(int i=0;i<5;i++){
  float k=float(i)+seed,a=TAU*hash(vec2(k,2.)),off=(hash(vec2(k,5.))-.5)*4.4;
  vec2 u=vec2(cos(a),sin(a));
  float along=dot(p,u),old=clamp((hash(vec2(k,8.))*3.-along)*.36,0.,1.),wide=.006+.055*old;
  float side=dot(p,vec2(-u.y,u.x))-off+.05*old*(fbm(vec2(along*2.6,k*7.),3)-.5);
  sum+=exp(-square(side/wide))*step(along,hash(vec2(k,8.))*3.)*(1.-.72*old)*smoothstep(-3.4,-.6,along)*(.55+.45*fbm(vec2(along*9.,side*40.),3));
 }
 return min(sum,1.)*smoothstep(.05,.20,r.z);
}
// A small downtown, two wooded hills with houses, a water tower and a church.
void hamlet(inout vec3 col,vec2 d,float az,float z,vec3 air,vec3 town,vec3 wood,vec3 wood2,vec3 ink){
 downtown(col,az,d,z,.64);
 towers(col,az,z,d,150.,.028,.171,29.,town,.38,.42);
 // Two wooded hills with houses on their slopes.
 for(int i=0;i<2;i++){
  float k=float(i),h=(.052-.018*k)+(.070-.022*k)*fbm(d*(3.1+2.2*k)+5.+k*21.,3);
  float crowns=.0065*fbm(vec2(az*(520.-160.*k),k),3);
  vec3 tint=mix(wood,wood2,k);
  if(z<h+crowns){
   col=tint*(.8+.5*fbm(vec2(az*260.,z*150.),3));
   if(hour>1){
    // By day the trees have crowns with a bright side, and the houses gather
    // in villages. Each column is set off from the next, so no two line up.
    vec2 leaf=vec2(az*(1500.-420.*k),z*(330.-70.*k));
    col*=.86+.42*smoothstep(.26,.76,soft(leaf)+.30*(soft(leaf+vec2(-.5,.6))-soft(leaf)));
    vec2 g=vec2(az*(420.-150.*k),z*(64.-12.*k));
    float row=floor(g.x);g.y+=hash(vec2(row,k+9.));
    vec2 id=vec2(row,floor(g.y)),f=fract(g)-.5;
    float e=hash(id+k*51.),village=smoothstep(.46,.60,soft(d*(8.+3.*k)+k*17.+3.));
    f.x+=(hash(id+3.1)-.5)*.24;
    float half_=.24+.10*fract(e*13.),wall=-.02+.05*fract(e*29.),roof=wall+.30*(1.-abs(f.x)/(half_+.06));
    if(e>1.-.52*village&&z<h-.010&&f.y>-.24&&f.y<max(wall,roof)&&abs(f.x)<half_+.05){
     vec3 paint=mix(mix(vec3(.93,.90,.83),vec3(.72,.78,.82),step(.55,fract(e*17.))),vec3(.86,.70,.58),step(.8,fract(e*23.)));
     vec3 slate=mix(vec3(.40,.24,.19),vec3(.27,.30,.35),step(.5,fract(e*41.)));
     col=f.y>wall?slate*(f.x>0.?1.18:.86):abs(f.x)<half_?paint*(f.x>0.?1.04:.80):col;
    }
    col=mix(col,air,clamp((.40-.22*k)+.62*exp(-z*42.),0.,1.));
    continue;
   }
   vec2 g=vec2(az*(330.-120.*k),z*(120.-26.*k)),id=floor(g),f=fract(g)-.5;
   float e=hash(id+k*51.);
   f+=(vec2(hash(id+3.1),hash(id+7.7))-.5)*vec2(.30,.34);
   if(e>.62&&z<h-.006){
    float gable=.34-abs(f.x)*.85;
    if(abs(f.x)<.34&&f.y<gable&&f.y>-.36){
     col=vec3(.082,.082,.140)*(1.2-.5*k);
     if(f.y>gable-.17)col*=.5;
     if(abs(abs(f.x)-.15)<.062&&abs(f.y+.10)<.10)col=mix(vec3(1.35,.80,.32),vec3(.7,.95,1.35),step(.88,fract(e*31.)))*(e>.74?1.:.10);
    }
   }
   col=mix(col,air*1.05,(.36-.26*k)+.6*exp(-z*46.));
  }
 }
 // Water tower and church on the ridge.
 float a=atan(dot(d,vec2(.20,.98)),dot(d,vec2(.98,-.20)));
 float tank=step(length(vec2(a,(z-.128)*1.25)),.020)+step(abs(abs(a)-.013*(1.5-z*5.)),.0012)*step(z,.118);
 float spire=step(abs(a-.42),.010*clamp((.150-z)/.060,0.,1.));
 if(tank+spire>0.)col=mix(ink,air,.18);
 vec2 b=vec2(a,z-.146);col+=vec3(1.,.10,.06)*(exp(-dot(b,b)*70000.)*2.+exp(-length(b)*200.)*.3)*dark();
}
`;
// The skies the arenas opened with.
const first=`
vec3 shoot(vec3 r){
 vec2 d=normalize(r.xy);
 float az=atan(r.y,r.x)/TAU+.5,z=r.z,up=max(0.,z);
 vec3 air=mist(d),col;
 if(z<0.)return mix(air,foothills(d,az,z),smoothstep(0.,.018,-z));
 vec2 plane=r.xy/(up+.14);
 if(venue==0){
  // Neon city: purple night, a huge hazy moon, light thrown up at the clouds.
  vec3 to=normalize(vec3(.90,-.40,.30));
  float m=length(r-to),side=max(0.,dot(d,normalize(to.xy)));
  col=mix(vec3(.30,.085,.27)*(.55+.75*side),vec3(.030,.022,.088),1.-exp(-up*4.6));
  col=mix(col,vec3(.012,.014,.050),smoothstep(.35,1.,up));
  col+=starfield(r,smoothstep(.12,.5,up)*.9);
  col+=vec3(.62,.36,.78)*(exp(-m*5.)*.42+exp(-m*16.)*.35);
  if(m<.098)col=mix(col,disc(r,to,.098,vec3(1.28,1.08,1.22),vec3(.70,.50,.78)),1.-smoothstep(.0945,.098,m));
  vec2 c=clouds(plane*vec2(.62,.95)+5.,normalize(to.xy)*.8,.50,.30);
  vec3 under=mix(vec3(.62,.16,.46),vec3(.20,.10,.32),smoothstep(.05,.50,up));
  col=mix(col,vec3(.040,.026,.085)+under*c.y*.95+vec3(.75,.55,.95)*c.y*exp(-m*4.)*.9,c.x*.86*smoothstep(.0,.10,up));
  // Searchlights from the far side of town.
  for(int i=0;i<4;i++){
   float k=float(i),at0=.09+.245*k,lean=(hash(vec2(k,3.))-.5)*.34;
   float off=abs(fract(az-at0-lean*up+.5)-.5)*TAU,wide=.007+.055*up;
   col+=vec3(.42,.52,.95)*exp(-off*off/(wide*wide))*.34*exp(-up*3.2)*smoothstep(.0,.05,up);
  }
  towers(col,az,z,d,190.,.035,.150,2.,vec3(.105,.070,.165),.20,.52);
  downtown(col,az,d,z,.94);
  towers(col,az,z,d,118.,.028,.215,41.,vec3(.060,.045,.115),.26,.25);
  towers(col,az,z,d,74.,.018,.120,77.,vec3(.030,.026,.070),.30,.06);
 }else if(venue==1){
  // Valley night: Milky Way, a cratered moon, snow peaks and one live volcano.
  vec3 to=normalize(vec3(.94,.31,.235));
  float m=length(r-to);
  col=mix(vec3(.105,.27,.36),vec3(.016,.040,.100),1.-exp(-up*4.2));
  col=mix(col,vec3(.006,.012,.040),smoothstep(.35,1.,up));
  vec3 pole=normalize(vec3(.35,-.62,.62));
  float lane=dot(r,pole),dust=fbm(vec2(atan(r.y,r.x)*3.,lane*9.)+r.z*2.,6);
  float way=exp(-lane*lane*26.)*(.35+1.1*dust)*smoothstep(.05,.4,up);
  col+=mix(vec3(.16,.26,.44),vec3(.46,.32,.42),dust)*way*.62;
  col+=starfield(r,smoothstep(.05,.30,up)*(1.+1.6*way));
  // Aurora curtains low in the north.
  float fold=fbm(d*3.2+vec2(0.,up*.8),4)*2.-1.;
  float crease=(d.y+.45+fold*.35)*3.2;
  float curtain=exp(-crease*crease)*smoothstep(.07,.17,up)*exp(-up*4.4);
  col+=mix(vec3(.10,.85,.55),vec3(.30,.28,.85),smoothstep(.12,.42,up))*curtain*(.35+.65*ridged(d*18.,3))*.62;
  // Pleated sheets behind the peaks, luminous at the lower hem.
  float arc=.174+.055*sin(az*TAU*3.+fold*2.)+.071*fold;
  float high=up-arc,threads=.36+.64*fbm(d*vec2(152.,237.)+vec2(up*3.6,up*1.9),3);
  float silk=smoothstep(-.022,.006,high)*exp(-max(0.,high)*9.)*(.39+.55*smoothstep(-.65,.18,-d.y));
  col+=mix(vec3(.074,.92,.63),vec3(.52,.18,.92),smoothstep(.0,.14,high))*threads*silk*.88;
  col+=vec3(.42,.70,.86)*(exp(-m*6.5)*.40+exp(-m*24.)*.45);
  if(m<.062)col=mix(col,disc(r,to,.062,vec3(1.30,1.36,1.30),vec3(.72,.82,.90)),1.-smoothstep(.0595,.062,m));
  vec2 c=clouds(plane*vec2(.55,1.25)+31.,normalize(to.xy)*.8,.56,.26);
  col=mix(col,vec3(.028,.062,.100)+vec3(.34,.52,.62)*c.y*(.42+1.5*exp(-m*3.6)),c.x*.80*smoothstep(.0,.10,up));
  range(col,d,z,3.1,2.6,.040,.215,vec3(.040,.095,.150),vec3(.22,.40,.52),1.,.34,-1.);
  // The volcano, and its smoke lit from inside.
  float a=atan(dot(d,vec2(.26,.966)),dot(d,vec2(.966,-.26)));
  float cone=.205-abs(a)*.62-.012*ridged(vec2(a*30.,z*20.),3),mouth=.178;
  float rise=max(0.,z-mouth),sway=a-.10*rise-.35*rise*rise;
  float puff=fbm(vec2(sway*24.,z*13.-1.),5),plume=smoothstep(.42,.70,puff)*exp(-square(sway/(.022+.34*rise)))*step(mouth-.01,z)*exp(-rise*4.);
  col=mix(col,vec3(.060,.062,.090)+vec3(1.3,.36,.08)*exp(-rise*17.),clamp(plume*1.25,0.,.94));
  if(z<min(cone,mouth)){
   float lava=exp(-square((a-.007*sin(z*70.)-.3*(mouth-z)*.5)*170.))*smoothstep(.05,.16,z)+exp(-square((a+.006*sin(z*95.)+.42*(mouth-z)*.5)*210.))*smoothstep(.09,.17,z);
   vec3 rock=mix(vec3(.040,.070,.105),vec3(.14,.22,.29),clamp(.5+a*5.,0.,1.)*ridged(vec2(a*60.,z*9.),4));
   rock+=vec3(1.7,.44,.09)*(lava*.95+exp(-(mouth-z)*110.)*.8);
   col=mix(rock,air*1.05,.16+.8*exp(-z*36.));
  }
  range(col,d,z,17.7,4.4,.026,.110,vec3(.022,.060,.090),vec3(.085,.18,.23),.25,.16,-1.);
  conifers(col,az,d,z,340.,.020,.050,5.,vec3(.018,.052,.066));
  conifers(col,az,d,z,190.,.004,.055,23.,vec3(.008,.026,.034));
 }else if(venue==2){
  // Desert dusk: a swollen sun behind mesas, clouds burning from below.
  vec3 to=normalize(vec3(.76,-.63,.105));
  float m=length(r-to),side=max(0.,dot(d,normalize(to.xy)));
  vec3 low=mix(vec3(.58,.16,.30),vec3(1.12,.42,.12),side*side);
  col=mix(low,vec3(.32,.085,.30),1.-exp(-up*6.));
  col=mix(col,vec3(.060,.034,.150),smoothstep(.12,.52,up));
  col=mix(col,vec3(.018,.016,.070),smoothstep(.45,1.,up));
  col+=starfield(r,smoothstep(.22,.60,up));
  col+=vec3(1.15,.42,.14)*(exp(-m*4.2)*.55+exp(-m*13.)*.55);
  float bands=smoothstep(.10,.32,abs(fract((z-.02)*58.)-.5)*2.-(.105-z)*4.6);
  if(m<.115)col=mix(col,mix(vec3(1.75,.62,.22),vec3(1.95,1.32,.52),smoothstep(.02,.20,z)),(1.-smoothstep(.1125,.115,m))*mix(1.,bands,.72*step(z,.105)));
  vec2 c=clouds(plane*vec2(.42,.42)*mat2(.76,.63,-.63*2.6,.76*2.6)+11.,normalize(to.xy)*.9,.45,.30);
  vec3 fire=mix(vec3(1.35,.42,.16),vec3(.80,.16,.34),smoothstep(.06,.42,up))*(.30+1.05*side);
  col=mix(col,vec3(.115,.040,.135)+fire*c.y,c.x*.92*smoothstep(.015,.12,up));
  // Thin streaks across the sun.
  float streak=smoothstep(.60,.76,fbm(vec2(dot(d,vec2(-.63,-.77))*3.5,z*52.),4))*exp(-square((z-.10)*13.));
  col=mix(col,vec3(.40,.095,.17),streak*.70);
  mesas(col,d,az,z,side,air,mat3(.36,.105,.185,.115,.036,.100,.55,.17,.05),mat2x3(.11,.027,.090,.72,.19,.085),vec3(.075,.026,.072));
 }else if(venue==3){
  // Steelworks: a lid of smoke lit from the furnaces, stacks and flares.
  float side=max(0.,dot(d,vec2(.96,.28)));
  col=mix(vec3(.74,.25,.075)*(.62+.75*side),vec3(.20,.060,.045),1.-exp(-up*5.2));
  col=mix(col,vec3(.052,.022,.030),smoothstep(.22,.95,up));
  vec2 c=clouds(plane*vec2(.60,.85)+53.,vec2(.77,.22),.36,.36);
  col=mix(col,vec3(.060,.026,.032)+vec3(1.05,.33,.09)*c.y*(.75*exp(-up*2.6)+.16)*(.65+.7*side),c.x*.90*smoothstep(.0,.10,up));
  float thin=ridged(plane*vec2(.8,1.5)+7.,5);
  col+=vec3(.42,.12,.03)*smoothstep(.62,.95,thin)*exp(-up*3.)*.5;
  works(col,d,az,z,up,air,vec3(.155,.060,.050),vec3(.120,.046,.042),vec3(.050,.022,.026),vec3(.115,.050,.044),vec3(1.05,.33,.08),1.4);
 }else if(venue==5){
  // A blue hour sky over the bay. Bands of thin cloud catch the midway lights.
  vec3 moon=normalize(vec3(.57,.80,.23));
  float m=length(r-moon),shore=max(0.,dot(d,vec2(-.54,-.84)));
  col=mix(vec3(.17,.31,.39),vec3(.040,.068,.17),1.-exp(-up*5.));
  col=mix(col,vec3(.013,.018,.071),smoothstep(.38,1.,up));
  col+=vec3(.63,.23,.25)*exp(-up*5.)*(.33+.70*shore*shore);
  col+=vec3(.40,.65,.75)*exp(-m*7.)*.6;
  col+=starfield(r,smoothstep(.12,.50,up));
  if(m<.045)col=mix(col,disc(r,moon,.045,vec3(1.38,1.52,1.63),vec3(.75,.95,1.1)),1.-smoothstep(.043,.045,m));
  vec2 c=clouds(plane*vec2(.52,1.45)+33.,normalize(moon.xy),.46,.18);
  vec3 vapour=vec3(.09,.15,.23)+c.y*vec3(.42,.42,.50)+shore*vec3(.16,.06,.07);
  col=mix(col,vapour,c.x*.74*smoothstep(.01,.09,up));
  shoreline(col,d,az,z,air,vec3(.038,.086,.112),vec3(.042,.07,.12),vec3(.075,.10,.16),vec3(.074,.104,.13));
 }else if(venue==6){
  // The last flights in. Sodium light along the ground, cobalt over it, and
  // trails that still catch a sun long gone from the runway.
  vec3 to=normalize(vec3(.72,-.46,.34));
  float m=length(r-to),west=max(0.,dot(d,vec2(-.52,-.854)));
  col=mix(vec3(.30,.235,.27),vec3(.060,.125,.330),1.-exp(-up*8.));
  col=mix(col,vec3(.016,.040,.165),smoothstep(.16,.62,up));
  col=mix(col,vec3(.006,.012,.070),smoothstep(.55,1.,up));
  col+=vec3(.92,.36,.13)*exp(-up*12.)*(.16+.84*west*west)+vec3(.05,.30,.34)*exp(-up*5.)*west*.8;
  col+=starfield(r,smoothstep(.10,.42,up)*1.15);
  col+=vec3(.50,.66,1.)*(exp(-m*6.)*.30+exp(-m*24.)*.42);
  if(m<.044){
   vec3 u=normalize(cross(to,vec3(0.,0.,1.))),v=cross(u,to);
   vec2 q=vec2(dot(r,u),dot(r,v))/.044;
   float cut=smoothstep(-.05,.07,length(q-vec2(-.50,.30))-.94);
   col=mix(col,mix(vec3(.050,.080,.185),vec3(1.50,1.52,1.50),cut),1.-smoothstep(.042,.044,m));
  }
  col+=mix(vec3(.34,.46,.78),vec3(1.25,.52,.40),clamp(west*1.1+.25-up*.5,0.,1.))*trails(r,3.)*.62;
  // Thin high cloud, lit from under by the city.
  vec2 c=clouds(plane*vec2(.36,1.25)*mat2(.88,.47,-.47,.88)+61.,normalize(to.xy)*.8,.56,.26);
  col=mix(col,vec3(.075,.105,.225)+c.y*(vec3(.24,.32,.55)*.7+vec3(.85,.36,.24)*exp(-up*4.)*(.25+west)),c.x*.62*smoothstep(.015,.13,up));
  airfield(col,d,az,z,air,vec3(.066,.082,.150),vec3(.030,.038,.076),vec3(.060,.066,.120),1.,.20);
 }else{
  // Hill suburbs after the storm: broken moonlit cumulus over sleeping streets.
  vec3 to=normalize(vec3(.83,.50,.27));
  float m=length(r-to);
  col=mix(vec3(.17,.18,.33),vec3(.030,.044,.125),1.-exp(-up*4.4));
  col=mix(col,vec3(.010,.016,.056),smoothstep(.3,1.,up));
  col+=vec3(.42,.21,.12)*exp(-up*15.)*(.35+.65*smoothstep(.35,.7,soft(d*1.8+4.)));
  col+=starfield(r,smoothstep(.10,.45,up));
  col+=vec3(.46,.60,.95)*(exp(-m*5.2)*.42+exp(-m*20.)*.45);
  if(m<.050)col=mix(col,disc(r,to,.050,vec3(1.42,1.46,1.55),vec3(.86,.92,1.08)),1.-smoothstep(.0478,.050,m));
  vec2 c=clouds(plane*vec2(.62,.86)+71.,normalize(to.xy)*.9,.475,.23);
  float rim=c.x*(1.-c.x)*4.;
  vec3 cloud=vec3(.046,.056,.115)+vec3(.40,.50,.78)*c.y*(.40+1.5*exp(-m*3.))+vec3(.80,.92,1.25)*rim*exp(-m*3.4)*.42;
  col=mix(col,cloud,c.x*.94*smoothstep(.0,.09,up));
  // A curtain of rain under the far bank.
  float shaft=smoothstep(.45,.75,soft(d*3.3+8.))*smoothstep(.0,.05,up)*exp(-up*7.);
  col=mix(col,vec3(.105,.120,.215)*(.8+.4*fbm(vec2(az*380.,z*5.),3)),shaft*.55);
  col+=vec3(.47,.26,.19)*exp(-abs(z-.104)*12.)*(.27+.55*soft(d*4.));
  hamlet(col,d,az,z,air,vec3(.085,.085,.165),vec3(.050,.062,.118),vec3(.022,.030,.062),vec3(.040,.048,.092));
 }
 // Keep the horizon itself at the same color as the distance fog.
 // The forest rises out of ground mist, so its foot needs a longer fade.
 if(venue==1)return mix(air,col,smoothstep(-.004,.044,z));
 return mix(air,col,smoothstep(-.004,.030,z)*.55+.45*smoothstep(-.004,.004,z));
}
`;
// Their second moods. The skyline stays where it was, so a corner still leads
// to the same landmark. Only the air, the light and the weather are new.
const second=`
vec3 shoot(vec3 r){
 vec2 d=normalize(r.xy);
 float az=atan(r.y,r.x)/TAU+.5,z=r.z,up=max(0.,z);
 vec3 air=mist(d),col;
 if(z<0.)return mix(air,foothills(d,az,z),smoothstep(0.,.018,-z));
 vec2 plane=r.xy/(up+.14);
 if(venue==0){
  // First snow downtown. A low, soft ceiling holds the light of the signs.
  float side=max(0.,dot(d,vec2(.914,-.406)));
  col=mix(vec3(.385,.330,.455),vec3(.165,.170,.300),1.-exp(-up*3.4));
  col=mix(col,vec3(.090,.100,.200),smoothstep(.35,1.,up));
  col+=vec3(.36,.13,.24)*exp(-up*6.)*(.25+.75*soft(d*1.9+3.))+vec3(.05,.18,.22)*exp(-up*5.)*soft(d*2.3+19.);
  vec2 c=clouds(plane*vec2(.50,.72)+5.,vec2(.73,-.32),.40,.42);
  col=mix(col,vec3(.175,.170,.285)+vec3(.30,.20,.33)*c.y*(.55+.6*side)*(.45+.55*exp(-up*2.)),c.x*.80*smoothstep(.0,.12,up));
  towers(col,az,z,d,190.,.035,.150,2.,vec3(.215,.200,.300),.22,.66);
  downtown(col,az,d,z,.94);
  towers(col,az,z,d,118.,.028,.215,41.,vec3(.150,.145,.235),.28,.42);
  towers(col,az,z,d,74.,.018,.120,77.,vec3(.095,.095,.170),.32,.16);
  // Snow in the distance hangs like a curtain in front of the towers.
  float veil=fbm(vec2(az*46.,z*7.),4);
  col=mix(col,air*1.12,(.12+.34*smoothstep(.40,.72,veil))*exp(-up*4.5));
  vec2 g=vec2(az*900.,z*260.+az*90.),id=floor(g),f=fract(g)-.5;
  float e=hash(id+5.);
  col+=vec3(.42,.45,.56)*step(.86,e)*exp(-dot(f,f)*30.)*exp(-up*2.6)*.55;
 }else if(venue==1){
  // Thick fog in the valley. A pale disc, and pines that fade rank by rank.
  float m=length(r-normalize(vec3(.94,.31,.34)));
  col=mix(air*1.03,vec3(.225,.300,.330),smoothstep(.0,.95,up));
  col+=vec3(.34,.37,.33)*(exp(-m*2.7)*.46+exp(-m*9.)*.34);
  col=mix(col,vec3(.98,1.02,.95),(1.-smoothstep(.040,.056,m))*.62);
  float roll=fbm(plane*vec2(.34,.62)+fbm(plane*.5+7.,3)*1.3,5);
  col*=.90+.22*roll;
  // The volcano is only a warm stain now.
  float a=atan(dot(d,vec2(.26,.966)),dot(d,vec2(.966,-.26)));
  col+=vec3(.46,.15,.03)*exp(-length(vec2(a*.8,z-.19))*15.)*.8;
  vec3 far=col;
  range(far,d,z,3.1,2.6,.040,.200,vec3(.10,.15,.17),vec3(.17,.23,.25),.2,.2,-1.);
  col=mix(col,far,.13);
  vec3 t=col;conifers(t,az,d,z,340.,.034,.085,5.,vec3(.095,.150,.155));col=mix(col,t,.24);
  t=col;conifers(t,az,d,z,190.,.012,.090,23.,vec3(.060,.110,.115));col=mix(col,t,.44);
  t=col;conifers(t,az,d,z,104.,-.010,.105,41.,vec3(.032,.070,.076));col=mix(col,t,.64);
  // It pools in the low ground, and lifts here and there.
  col=mix(col,air*1.04,clamp(1.15*exp(-z*(15.+16.*soft(d*4.+2.))),0.,1.));
 }else if(venue==2){
  // Long after sundown: no lights for forty miles, and the whole Milky Way.
  vec3 to=normalize(vec3(-.52,.66,.36));
  float m=length(r-to),west=max(0.,dot(d,vec2(.77,-.638)));
  col=mix(vec3(.090,.160,.265),vec3(.020,.036,.110),1.-exp(-up*4.6));
  col=mix(col,vec3(.006,.010,.042),smoothstep(.30,1.,up));
  // The last ember of the sunset.
  col+=vec3(.52,.20,.10)*exp(-up*13.)*west*west+vec3(.05,.17,.20)*exp(-up*6.)*west;
  vec3 pole=normalize(vec3(.62,.60,.46));
  float lane=dot(r,pole),along=atan(dot(r,normalize(cross(pole,vec3(0.,0.,1.)))),dot(r,normalize(cross(pole,cross(pole,vec3(0.,0.,1.))))));
  float wisp=fbm(vec2(along*3.,lane*8.)+4.,6),core=exp(-square(along-.9)*1.1);
  float way=exp(-lane*lane*(19.-7.*core))*(.30+1.25*wisp);
  float rift=smoothstep(.44,.66,fbm(vec2(along*5.+3.,lane*17.),6))*exp(-square(lane+.03*sin(along*3.))*150.);
  way*=1.-.78*rift;way*=smoothstep(.02,.26,up);
  col+=mix(vec3(.14,.22,.46),vec3(.62,.42,.40),clamp(core*.75+wisp*.35-.12,0.,1.))*way*(.62+.62*core);
  col+=vec3(.62,.20,.36)*smoothstep(.66,.80,fbm(vec2(along*9.,lane*22.)+31.,4))*way*.55;
  col+=starfield(r,smoothstep(.02,.16,up)*(1.25+1.9*way));
  col+=starfield(r.yxz*vec3(1.,-1.,1.),smoothstep(.02,.16,up)*(.35+2.4*way));
  // A thin moon, with the dark part of the disc just showing.
  col+=vec3(.42,.58,.80)*(exp(-m*8.)*.24+exp(-m*30.)*.45);
  if(m<.036){
   vec3 u=normalize(cross(to,vec3(0.,0.,1.))),v=cross(u,to);
   vec2 q=vec2(dot(r,u),dot(r,v))/.036;
   float cut=smoothstep(-.04,.05,length(q-vec2(.42,.26))-.93);
   col=mix(col,mix(vec3(.060,.082,.135),vec3(1.45,1.50,1.52),cut),1.-smoothstep(.0345,.036,m));
  }
  float streak=smoothstep(.62,.78,fbm(vec2(dot(d,vec2(-.63,-.77))*3.5,z*46.),4))*exp(-square((z-.12)*12.));
  col=mix(col,vec3(.085,.105,.185),streak*.5);
  mesas(col,d,az,z,max(0.,dot(d,normalize(to.xy)))*.8+.15,air,mat3(.090,.115,.215,.028,.036,.085,.09,.14,.24),mat2x3(.026,.032,.080,.150,.190,.330),vec3(.022,.028,.062));
 }else if(venue==3){
  // Cold rain off the lake. The furnaces are the only warm thing for miles.
  float side=max(0.,dot(d,vec2(.96,.28))),glare=smoothstep(.42,.80,soft(d*2.7+6.));
  col=mix(vec3(.270,.330,.385),vec3(.105,.135,.185),1.-exp(-up*3.8));
  col=mix(col,vec3(.045,.060,.095),smoothstep(.22,1.,up));
  vec2 c=clouds(plane*vec2(.58,.82)+53.,vec2(.77,.22),.33,.36);
  vec3 lid=vec3(.090,.112,.150)+vec3(.20,.26,.31)*c.y*(.45+.55*exp(-up*2.));
  lid+=vec3(.95,.30,.07)*c.y*exp(-up*5.5)*(glare*.55+.35*side*side);
  col=mix(col,lid,c.x*.92*smoothstep(.0,.10,up));
  col+=vec3(.80,.26,.06)*exp(-up*17.)*(.10+.42*glare);
  // Rain falls in leaning sheets from the darkest banks.
  float sheet=smoothstep(.44,.74,soft(vec2(az*21.-z*2.6,3.)))*smoothstep(.0,.05,up)*exp(-up*4.6);
  col=mix(col,vec3(.185,.225,.275)*(.72+.5*fbm(vec2(az*420.-z*52.,z*5.),3)),sheet*.62);
  works(col,d,az,z,up,air,vec3(.105,.130,.162),vec3(.078,.098,.128),vec3(.030,.040,.058),vec3(.150,.180,.215),vec3(.42,.30,.22),.35);
 }else if(venue==5){
  // Sunrise over the bay. The storm has gone out to sea and left its last bars.
  vec3 sun=normalize(vec3(.58,.80,.060));
  float m=length(r-sun),side=max(0.,dot(d,normalize(sun.xy))),back=1.-side;
  col=mix(mix(vec3(.62,.36,.42),vec3(1.30,.66,.26),pow(side,3.)),mix(vec3(.38,.36,.58),vec3(.86,.42,.44),side*side),1.-exp(-up*8.5));
  col=mix(col,vec3(.235,.300,.560),smoothstep(.10,.46,up));
  col=mix(col,vec3(.085,.140,.370),smoothstep(.38,1.,up));
  col+=vec3(1.30,.66,.24)*(exp(-m*3.6)*.40+exp(-m*12.)*.60);
  // Broad fingers of light between the clouds.
  vec2 q=vec2(dot(r,normalize(vec3(-.80,.58,0.))),z-.06);
  float ang=atan(q.x,q.y+.015),beam=smoothstep(.46,.72,soft(vec2(ang*4.6+9.,2.)))*exp(-length(q)*2.7)*smoothstep(.05,.16,length(q))*step(0.,q.y+.02);
  col+=vec3(.95,.52,.24)*beam*.42*side;
  col+=starfield(r,smoothstep(.45,.95,up)*.35*back);
  if(m<.052)col=mix(col,vec3(2.3,1.72,.96),1.-smoothstep(.049,.052,m));
  // Long bars of cloud, gold beneath and violet above.
  vec2 c=clouds(plane*vec2(.36,1.05)*mat2(.81,.59,-.59,.81)+27.,normalize(sun.xy)*.9,.47,.24);
  vec3 under=mix(vec3(1.25,.46,.36),vec3(1.65,.86,.34),side*side)*(.28+.95*side);
  col=mix(col,mix(vec3(.255,.205,.375),vec3(.40,.27,.42),side)+under*c.y*exp(-up*1.3),c.x*.86*smoothstep(.015,.13,up));
  float bar=smoothstep(.52,.70,fbm(vec2(dot(d,vec2(-.80,.58))*2.6,z*44.),5))*exp(-square((z-.135)*13.));
  col=mix(col,mix(vec3(.42,.24,.38),vec3(1.10,.46,.26),side*side),bar*.74);
  shoreline(col,d,az,z,air,vec3(.185,.135,.205),vec3(.130,.090,.150),vec3(.215,.165,.240),vec3(.180,.120,.165));
 }else if(venue==6){
  // Dust off the plain. A flat copper sun, and a wall of it still rolling in.
  vec3 to=normalize(vec3(.72,-.46,.30));
  float m=length(r-to),side=max(0.,dot(d,normalize(to.xy)));
  col=mix(air*1.05,vec3(.330,.205,.135),smoothstep(.0,.60,up));
  col=mix(col,vec3(.175,.120,.105),smoothstep(.42,1.,up));
  col+=vec3(.95,.50,.18)*(exp(-m*2.6)*.34+exp(-m*8.)*.34);
  float roll=fbm(plane*vec2(.42,.70)+fbm(plane*.6+5.,3)*1.5,6);
  col*=.80+.40*roll;
  col=mix(col,vec3(1.62,1.06,.56),(1.-smoothstep(.052,.062,m))*(.72+.2*roll));
  airfield(col,d,az,z,air,vec3(.36,.235,.150),vec3(.285,.180,.115),vec3(.270,.170,.115),.46,.66);
  // The front: heaped like cloud, lit along its brow.
  float far=max(0.,dot(d,vec2(-.52,-.854))),crest=.035+.265*smoothstep(-.10,.95,far)*(.72+.42*fbm(d*3.6+8.,4))+.030*ridged(d*11.+2.,4);
  float heap=fbm(d*(9.9+z*17.)+1.5*fbm(d*(4.9+z*9.)+4.,3),6),edge=crest-z+.030*(heap-.5);
  float bulge=clamp(.35+1.5*(heap-.38),0.,1.);
  vec3 wall=mix(vec3(.225,.130,.080),vec3(.68,.405,.215),bulge)+vec3(.60,.32,.12)*exp(-max(0.,edge)*30.)*.50;
  col=mix(col,mix(wall,air,.10+.55*exp(-z*20.)),smoothstep(-.004,.022,edge)*smoothstep(.03,.40,far)*.94);
  // Streaks torn off along the ground.
  float blow=smoothstep(.50,.78,fbm(d*(5.4+z*64.),4))*exp(-up*7.);
  col=mix(col,air*1.22,blow*.52);
 }else{
  // The clouds have cleared. A harvest moon sits on the ridge and silvers it all.
  vec3 to=normalize(vec3(.83,.50,.285));
  float m=length(r-to),side=max(0.,dot(d,normalize(to.xy)));
  col=mix(vec3(.215,.300,.440),vec3(.050,.092,.225),1.-exp(-up*4.2));
  col=mix(col,vec3(.014,.030,.100),smoothstep(.3,1.,up));
  col+=vec3(.34,.23,.13)*exp(-up*17.)*(.3+.6*smoothstep(.35,.7,soft(d*1.8+4.)));
  col+=starfield(r,smoothstep(.06,.34,up)*(1.-.75*exp(-m*2.2))*1.15);
  col+=vec3(.62,.74,1.)*(exp(-m*3.1)*.40+exp(-m*10.)*.34);
  if(m<.112)col=mix(col,disc(r,to,.112,vec3(1.62,1.60,1.50),vec3(.98,1.02,1.08)),1.-smoothstep(.1095,.112,m));
  // Mares' tails, lit through.
  float hair=ridged(plane*vec2(.42,1.5)*mat2(.86,.5,-.5,.86)+13.,5)*smoothstep(.42,.70,fbm(plane*.36+9.,4));
  col+=vec3(.42,.52,.72)*hair*smoothstep(.03,.18,up)*(.12+.60*exp(-m*2.2));
  hamlet(col,d,az,z,air,vec3(.125,.150,.250),vec3(.095,.130,.205),vec3(.040,.060,.108),vec3(.050,.066,.118));
 }
 if(venue==1)return mix(air,col,smoothstep(-.004,.060,z));
 return mix(air,col,smoothstep(-.004,.030,z)*.55+.45*smoothstep(-.004,.004,z));
}
`;
// Daylight. The skyline keeps its place here too.
const third=`
// Fair-weather clouds a long way off: flat underneath, heaped on top, and
// brightest along the edge.
void cumulus(inout vec3 col,vec2 d,float z,float base,float tall,float seed,vec3 lit,vec3 shade,vec3 air){
 float mass=smoothstep(.43,.70,fbm(d*3.1+seed,4));
 float heap=fbm(d*(15.+z*46.)+1.6*fbm(d*(8.+z*24.)+seed,3)+seed*3.,6);
 float edge=base+tall*mass*(.55+.70*fbm(d*8.+seed*2.,4))-z+.075*(heap-.5);
 float body=smoothstep(-.002,.012,edge)*smoothstep(base-.010+.012*heap,base+.012+.012*heap,z)*smoothstep(.02,.22,mass);
 vec3 c=mix(shade,lit,clamp(.12+1.9*(heap-.34)+.55*exp(-max(edge,0.)*30.)+.35*smoothstep(base,base+tall,z),0.,1.));
 col=mix(col,mix(c,air,.12+.38*exp(-(z-base)*24.)),body*.94);
}
// Clear air from the horizon up, with the sun in it.
vec3 clear(vec3 r,vec3 sun,vec3 low,vec3 mid,vec3 high,vec3 near){
 float up=max(0.,r.z),m=length(r-sun),side=max(0.,dot(normalize(r.xy),normalize(sun.xy)));
 vec3 c=mix(mix(low,mid,1.-exp(-up*5.)),high,smoothstep(.16,.95,up));
 c+=near*exp(-up*11.)*(.35+.65*side)+vec3(1.,.93,.77)*(exp(-m*3.1)*.16+exp(-m*12.)*.50);
 return m<.034?mix(c,vec3(3.2,3.05,2.7),1.-smoothstep(.030,.034,m)):c;
}
vec3 shoot(vec3 r){
 vec2 d=normalize(r.xy);
 float az=atan(r.y,r.x)/TAU+.5,z=r.z,up=max(0.,z);
 vec3 air=mist(d),col;
 if(z<0.)return mix(air,foothills(d,az,z),smoothstep(0.,.018,-z));
 vec2 plane=r.xy/(up+.14);
 if(venue==0){
  // Late morning downtown. Glass towers against a clean blue sky.
  vec3 sun=normalize(vec3(.72,-.33,.60));
  col=clear(r,sun,vec3(.75,.82,.87),vec3(.34,.59,.88),vec3(.09,.28,.67),vec3(.13,.10,.05));
  vec2 c=clouds(plane*vec2(.50,.66)+5.,normalize(sun.xy)*.9,.585,.15);
  col=mix(col,mix(vec3(.55,.62,.74),vec3(1.11,1.09,1.05),c.y),c.x*.90*smoothstep(.12,.28,up));
  cumulus(col,d,z,.100,.150,23.,vec3(1.10,1.07,1.02),vec3(.58,.65,.76),air);
  towers(col,az,z,d,190.,.035,.150,2.,vec3(.50,.58,.69),0.,.52);
  downtown(col,az,d,z,.94);
  towers(col,az,z,d,118.,.028,.215,41.,vec3(.43,.49,.58),0.,.25);
  towers(col,az,z,d,74.,.018,.120,77.,vec3(.36,.37,.42),0.,.08);
 }else if(venue==1){
  // A bright morning in the valley: snow on the peaks, green slopes, and the
  // volcano smoking away to itself.
  vec3 sun=normalize(vec3(.72,.28,.62));
  col=clear(r,sun,vec3(.71,.84,.91),vec3(.26,.54,.88),vec3(.06,.22,.62),vec3(.10,.10,.05));
  float hair=ridged(plane*vec2(.42,1.30)*mat2(.90,-.43,.43,.90)+29.,5)*smoothstep(.46,.74,fbm(plane*.36+3.,4));
  col=mix(col,vec3(.97,.99,1.),hair*.55*smoothstep(.16,.36,up));
  cumulus(col,d,z,.130,.120,41.,vec3(1.10,1.08,1.04),vec3(.57,.66,.77),air);
  range(col,d,z,3.1,2.6,.040,.215,vec3(.27,.34,.44),vec3(.66,.68,.69),1.,.30,-1.);
  float a=atan(dot(d,vec2(.26,.966)),dot(d,vec2(.966,-.26)));
  float cone=.205-abs(a)*.62-.012*ridged(vec2(a*30.,z*20.),3),mouth=.178;
  float rise=max(0.,z-mouth),sway=a-.10*rise-.35*rise*rise;
  float puff=fbm(vec2(sway*24.,z*13.-1.),5),plume=smoothstep(.42,.70,puff)*exp(-square(sway/(.022+.34*rise)))*step(mouth-.01,z)*exp(-rise*4.);
  col=mix(col,mix(vec3(.46,.45,.47),vec3(.86,.84,.82),smoothstep(.40,.72,puff+.6*sway))+vec3(.55,.16,.03)*exp(-rise*42.),clamp(plume*1.2,0.,.92));
  if(z<min(cone,mouth)){
   vec3 rock=mix(vec3(.25,.24,.27),vec3(.58,.50,.45),clamp(.5+a*5.,0.,1.)*ridged(vec2(a*60.,z*9.),4));
   rock+=vec3(.75,.20,.04)*exp(-(mouth-z)*190.);
   col=mix(rock,air*1.02,.18+.44*exp(-z*36.));
  }
  range(col,d,z,17.7,4.4,.026,.110,vec3(.17,.28,.23),vec3(.38,.50,.28),.05,.20,-1.);
  conifers(col,az,d,z,340.,.020,.050,5.,vec3(.140,.240,.160));
  conifers(col,az,d,z,190.,.004,.055,23.,vec3(.075,.150,.085));
 }else if(venue==3){
  // Day shift. A dry haze over the yards, and steam where the smoke was red.
  vec3 sun=normalize(vec3(.66,.22,.63));
  col=clear(r,sun,vec3(.80,.80,.77),vec3(.45,.62,.80),vec3(.15,.33,.62),vec3(.16,.10,.02));
  vec2 c=clouds(plane*vec2(.56,.80)+53.,normalize(sun.xy)*.9,.555,.18);
  col=mix(col,mix(vec3(.56,.60,.67),vec3(1.10,1.06,1.),c.y),c.x*.88*smoothstep(.10,.26,up));
  cumulus(col,d,z,.120,.130,61.,vec3(1.08,1.04,.97),vec3(.60,.63,.69),air);
  works(col,d,az,z,up,air,vec3(.55,.56,.58),vec3(.42,.40,.41),vec3(.27,.235,.225),vec3(.66,.66,.67),vec3(.36,.34,.31),0.);
 }else if(venue==4){
  // A summer Saturday: heaped clouds over the hills and white houses in the trees.
  vec3 sun=normalize(vec3(.66,.42,.62));
  col=clear(r,sun,vec3(.73,.85,.92),vec3(.31,.59,.90),vec3(.08,.27,.68),vec3(.11,.09,.04));
  vec2 c=clouds(plane*vec2(.60,.74)+71.,normalize(sun.xy)*.9,.575,.15);
  col=mix(col,mix(vec3(.55,.64,.77),vec3(1.12,1.10,1.06),c.y),c.x*.92*smoothstep(.12,.28,up));
  cumulus(col,d,z,.080,.185,7.,vec3(1.11,1.09,1.04),vec3(.56,.65,.77),air);
  hamlet(col,d,az,z,air,vec3(.50,.57,.66),vec3(.24,.37,.23),vec3(.13,.25,.11),vec3(.36,.40,.46));
 }else if(venue==6){
  // Good flying weather: high thin cloud and a day's worth of trails.
  vec3 sun=normalize(vec3(.66,-.44,.60));
  col=clear(r,sun,vec3(.77,.84,.88),vec3(.35,.60,.90),vec3(.08,.26,.67),vec3(.12,.09,.04));
  float hair=ridged(plane*vec2(.36,1.25)*mat2(.88,.47,-.47,.88)+61.,5)*smoothstep(.42,.72,fbm(plane*.32+11.,4));
  col=mix(col,vec3(.97,.98,1.),hair*.55*smoothstep(.12,.32,up));
  col=mix(col,vec3(1.06,1.06,1.05),trails(r,3.)*.80);
  cumulus(col,d,z,.055,.095,31.,vec3(1.09,1.07,1.03),vec3(.58,.66,.76),air);
  airfield(col,d,az,z,air,vec3(.46,.53,.58),vec3(.40,.45,.35),vec3(.56,.60,.65),0.,.30);
 }else if(venue==2){
  // Mid-afternoon in the desert: a hard sun, a deep dry blue, red rock.
  vec3 to=normalize(vec3(.66,-.55,.60));
  float m=length(r-to),side=max(0.,dot(d,normalize(to.xy)));
  col=mix(vec3(.72,.79,.84),vec3(.34,.57,.86),1.-exp(-up*5.2));
  col=mix(col,vec3(.10,.27,.66),smoothstep(.16,.95,up));
  col+=vec3(.20,.12,.03)*exp(-up*11.)*(.45+.55*side);
  col+=vec3(1.,.90,.70)*(exp(-m*3.2)*.16+exp(-m*12.)*.50);
  if(m<.034)col=mix(col,vec3(3.2,3.0,2.5),1.-smoothstep(.030,.034,m));
  vec2 c=clouds(plane*vec2(.55,.62)+19.,normalize(to.xy)*.9,.565,.15);
  col=mix(col,mix(vec3(.50,.58,.72),vec3(1.12,1.08,1.02),c.y),c.x*.90*smoothstep(.10,.26,up));
  cumulus(col,d,z,.075,.135,5.,vec3(1.10,1.05,.97),vec3(.56,.62,.73),air);
  mesas(col,d,az,z,.72,air,mat3(.66,.44,.38,.58,.29,.19,.22,.14,.08),mat2x3(.33,.165,.130,.86,.48,.30),vec3(.27,.22,.22));
 }else{
  // The morning after the storm: washed air and a long way to see.
  vec3 sun=normalize(vec3(.50,.70,.60));
  float m=length(r-sun),side=max(0.,dot(d,normalize(sun.xy)));
  col=mix(vec3(.70,.83,.91),vec3(.29,.55,.86),1.-exp(-up*5.));
  col=mix(col,vec3(.07,.24,.63),smoothstep(.16,.95,up));
  col+=vec3(.12,.10,.05)*exp(-up*12.)*(.3+.7*side);
  col+=vec3(1.,.94,.80)*(exp(-m*3.)*.16+exp(-m*12.)*.50);
  if(m<.034)col=mix(col,vec3(3.2,3.1,2.8),1.-smoothstep(.030,.034,m));
  // Mares' tails, high up and combed by the wind.
  float hair=ridged(plane*vec2(.40,1.35)*mat2(.81,.59,-.59,.81)+13.,5)*smoothstep(.44,.72,fbm(plane*.34+6.,4));
  col=mix(col,vec3(.96,.98,1.),hair*.62*smoothstep(.14,.34,up));
  cumulus(col,d,z,.050,.150,17.,vec3(1.10,1.09,1.05),vec3(.55,.65,.77),air);
  shoreline(col,d,az,z,air,vec3(.40,.50,.60),vec3(.30,.40,.50),vec3(.42,.53,.63),vec3(.86,.85,.82));
 }
 // Whatever stands on the skyline stands on the land. Only its foot is hazy.
 return mix(air,col,smoothstep(-.004,.040,z)*.50+.50*smoothstep(-.004,.008,z));
}
`;
// Two skies that belong to the campaign alone: the evening it starts and the
// morning it ends. The shaders get -1 for `hour` here, so lamps stay lit.
const story=`
vec3 shoot(vec3 r){
 vec2 d=normalize(r.xy);
 float az=atan(r.y,r.x)/TAU+.5,z=r.z,up=max(0.,z);
 vec3 air=mist(d),col;
 if(z<0.)return mix(air,foothills(d,az,z),smoothstep(0.,.018,-z));
 vec2 plane=r.xy/(up+.14);
 bool dusk=venue==1;
 vec3 sun=normalize(dusk?vec3(.93,.34,.172):vec3(.85,.51,.128));
 float m=length(r-sun),side=max(0.,dot(d,normalize(sun.xy))),back=1.-side;
 // Fire along the horizon under the sun, rose where it turns away, blue above.
 if(dusk){
  col=mix(mix(vec3(.60,.36,.40),vec3(1.24,.66,.27),pow(side,2.6)),mix(vec3(.33,.34,.54),vec3(.80,.47,.42),side*side),1.-exp(-up*6.4));
  col=mix(col,vec3(.170,.250,.520),smoothstep(.14,.56,up));
  col=mix(col,vec3(.060,.110,.330),smoothstep(.42,1.,up));
 }else{
  col=mix(mix(vec3(.80,.55,.62),vec3(1.26,.80,.46),pow(side,2.8)),mix(vec3(.46,.55,.82),vec3(.88,.66,.68),side*side),1.-exp(-up*8.6));
  col=mix(col,vec3(.300,.480,.840),smoothstep(.09,.38,up));
  col=mix(col,vec3(.110,.250,.620),smoothstep(.36,1.,up));
 }
 col+=vec3(1.28,.68,.26)*(exp(-m*3.4)*.24+exp(-m*14.)*.46);
 // Fingers of light round the sun.
 vec2 q=vec2(dot(r,normalize(vec3(-sun.y,sun.x,0.))),z-sun.z);
 float beam=smoothstep(.46,.74,soft(vec2(atan(q.x,q.y)*4.4+7.,2.)))*exp(-length(q)*2.9)*smoothstep(.05,.17,length(q));
 col+=vec3(.92,.50,.22)*beam*.34*side;
 col+=starfield(r,smoothstep(.42,.95,up)*(dusk?.40:.14)*back);
 if(m<.050)col=mix(col,vec3(4.6,3.5,2.0),1.-smoothstep(.046,.050,m));
 // Broken cloud, lit from below on the side of the sun.
 vec2 c=clouds(plane*(dusk?vec2(.52,.80)*mat2(.80,.60,-.60,.80):vec2(.50,.86)*mat2(.86,.51,-.51,.86))+(dusk?37.:83.),normalize(sun.xy)*.9,.49,.23);
 vec3 under=mix(vec3(1.10,.42,.38),vec3(1.70,.88,.36),side*side)*(.26+.92*side);
 col=mix(col,mix(dusk?vec3(.215,.180,.330):vec3(.460,.440,.620),vec3(.44,.29,.40),side)+under*c.y*exp(-up*1.2),c.x*.84*smoothstep(.03,.16,up));
 float bar=smoothstep(.54,.72,fbm(vec2(dot(d,vec2(-sun.y,sun.x))*2.4+3.,z*40.),5))*exp(-square((z-.235)*11.));
 col=mix(col,mix(vec3(.44,.26,.40),vec3(1.16,.52,.28),side*side),bar*.62);
 if(dusk){
  // The last sun on the peaks, and a gap in them where it goes down.
  float gap=1.-.74*smoothstep(.930,.998,side);
  vec3 t=vec3(-1.);
  range(t,d,z,3.1,2.6,.040,.215*gap,vec3(.215,.180,.300),vec3(.80,.47,.36),.85,.26,-1.);
  if(t.x>=0.)col=mix(t,t*vec3(1.16,.74,.66),.85*smoothstep(.05,.16,z));
  // The volcano, a plume lit pink on one side.
  float a=atan(dot(d,vec2(.26,.966)),dot(d,vec2(.966,-.26)));
  float cone=.205-abs(a)*.62-.012*ridged(vec2(a*30.,z*20.),3),mouth=.178;
  float rise=max(0.,z-mouth),sway=a-.10*rise-.35*rise*rise;
  float puff=fbm(vec2(sway*24.,z*13.-1.),5),plume=smoothstep(.42,.70,puff)*exp(-square(sway/(.022+.34*rise)))*step(mouth-.01,z)*exp(-rise*4.);
  col=mix(col,mix(vec3(.27,.21,.31),vec3(.98,.56,.42),smoothstep(.40,.72,puff-.7*sway))+vec3(.85,.24,.04)*exp(-rise*38.),clamp(plume*1.2,0.,.92));
  if(z<min(cone,mouth)){
   vec3 rock=mix(vec3(.150,.115,.165),vec3(.56,.31,.25),clamp(.5-a*5.,0.,1.)*ridged(vec2(a*60.,z*9.),4));
   rock+=vec3(1.10,.30,.05)*exp(-(mouth-z)*150.);
   col=mix(rock,air,.16+.46*exp(-z*34.));
  }
  range(col,d,z,17.7,4.4,.026,.110*gap,vec3(.120,.118,.165),vec3(.42,.30,.22),0.,.24,-1.);
  vec3 trees=col;conifers(trees,az,d,z,340.,.020,.050,5.,vec3(.105,.115,.120));col=mix(col,trees,.82);
  conifers(col,az,d,z,190.,.004,.055,23.,vec3(.050,.062,.062));
 }else{
  hamlet(col,d,az,z,air,vec3(.270,.250,.350),vec3(.215,.215,.250),vec3(.115,.140,.135),vec3(.150,.120,.180));
 }
 return mix(air,col,smoothstep(-.004,.034,z)*.55+.45*smoothstep(-.004,.006,z));
}
`;
const main=`
void main(){
 // Two samples along the skyline, where the fine edges are. One is enough
 // for the open sky above it.
 vec3 sum=vec3(0.);
 int n=uv.y<.56?2:1;
 for(int i=0;i<n;i++){
  vec2 at=uv+(n>1?vec2(i==0?-.25:.25,i==0?-.25:.25)*px:vec2(0.));
  float z=at.y*at.y*1.04-.04,a=(at.x-.5)*TAU,w=sqrt(max(0.,1.-z*z));
  if(z<0.){z*=5.;w=sqrt(max(0.,1.-z*z));}
  sum+=shoot(vec3(cos(a)*w,sin(a)*w,z));
 }
 frag=vec4(max(sum/float(n),0.),1.);
}`;
const paint=[tools+first+main,tools+second+main,tools+third+main],storyPaint=tools+story+main;
// What each sky does to the ground under it. `air` is the colour of distance and
// `glow` brightens it toward `to`. `key` is the way to the sun or moon, in the
// colour `tint`. `cloud` is the thin moving layer and how much of it shows.
// `warm` and `sheen` are the light and the lamps on the cars. `fill` and `ground`
// tint open sky light and the road, and `look` is shadow tint, highlight tint and
// strength of the glow pass. `day` is 1 where the sun is up: lamps give way to it.
// `heat` is how much the air wavers over a distant road there.
const one=[1,1,1];
const night=(name,air,to,glow,key,tint,cloud,warm,sheen,look)=>({name,air,to,glow,key,tint,cloud,warm,sheen,fill:one,ground:one,snow:0,look});
// The light of a clear day. No lamps, no rain, and a plain picture: the sun does the work.
const day=(air,to,glow,key,tint,warm,fill,ground,heat)=>({name:'Daylight',air,to,glow,key,tint,cloud:[.98,.98,1,.055],warm,sheen:[.86,.94,1],fill,ground,snow:0,look:[[0,0,0],[1,1,1],.14],weather:{wet:0,rain:0,fog:0,storm:0},falls:'',day:1,heat});
const moods=[
 [night('Midnight',[.106,.098,.172],[.92,-.39],[.17,.035,.13],[.80,-.36,.45],[.62,.38,.74],[.46,.16,.41,.127],[.86,.94,1],[.70,.88,1],[[.010,.004,.026],[1.03,.99,1.02],.80]),
  {name:'Snow',air:[.262,.282,.392],to:[.92,-.39],glow:[.085,.025,.065],key:[.62,-.42,.66],tint:[.52,.58,.86],cloud:[.32,.33,.46,.10],warm:[.92,.96,1],sheen:[.74,.90,1],
   fill:[1.08,1.16,1.32],ground:[.92,1.02,1.12],snow:1,look:[[.006,.012,.030],[1.00,1.01,1.03],.66],
   weather:{wet:.0,rain:0,fog:.42,storm:0},falls:'snow'},
  day([.60,.67,.74],[.92,-.39],[.09,.07,.03],[.72,-.33,.60],[2.80,2.58,2.20],[1.40,1.35,1.25],[1.24,1.40,1.72],[1.42,1.42,1.50],.7)],
 [night('Aurora',[.149,.255,.347],[.95,.30],[.05,.10,.12],[.94,.31,.40],[.40,.62,.78],[0,0,0,0],[.86,.94,1],[.70,.88,1],[[0,.014,.026],[1.05,1.01,.95],.76]),
  {name:'Fog',air:[.335,.405,.405],to:[.95,.30],glow:[.13,.14,.105],key:[.88,.29,.62],tint:[.30,.33,.29],cloud:[.40,.47,.47,.16],warm:[.95,1,.94],sheen:[.80,.92,.92],
   fill:[1.06,1.16,1.14],ground:[1.02,1.06,.98],snow:0,look:[[.004,.012,.014],[1.03,1.01,.97],.80],
   weather:{wet:.30,rain:0,fog:1.12,storm:0},falls:'mist'},
  day([.46,.59,.59],[.95,.30],[.08,.07,.03],[.72,.28,.62],[2.80,2.58,2.18],[1.40,1.35,1.24],[1.24,1.42,1.72],[1.40,1.42,1.48],.35)],
 [night('Sunset',[.317,.15,.215],[.77,-.64],[.44,.15,-.02],[.76,-.63,.24],[1.25,.52,.24],[.83,.29,.20,.127],[1,.74,.60],[1,.66,.46],[[.020,.002,.022],[1.06,.99,.96],.82]),
  {name:'Stars',air:[.084,.112,.205],to:[.77,-.64],glow:[.10,.035,.005],key:[-.52,.66,.52],tint:[.40,.56,.88],cloud:[.12,.16,.28,.06],warm:[.80,.90,1],sheen:[.66,.84,1],
   fill:[.86,.96,1.18],ground:[.50,.72,1.12],snow:0,look:[[.004,.008,.028],[1.03,1.00,.99],.90],
   weather:{wet:0,rain:0,fog:0,storm:0},falls:'dust'},
  {name:'Daylight',air:[.72,.62,.56],to:[.77,-.64],glow:[.10,.06,0],key:[.66,-.55,.60],tint:[2.90,2.55,2.05],cloud:[.98,.98,1,.055],warm:[1.42,1.34,1.20],sheen:[.86,.94,1],
   fill:[1.22,1.38,1.72],ground:[1.46,1.46,1.50],snow:0,look:[[0,0,0],[1,1,1],.14],
   weather:{wet:0,rain:0,fog:0,storm:0},falls:'',day:1,heat:1}],
 // The sun is down but its light is still in the west. What faces away from it
 // is lit by the blue half of the sky, or brick, road and haze are all one brown.
 [{...night('Dusk',[.190,.118,.150],[.96,.28],[.27,.085,-.02],[.80,.24,.42],[1.18,.50,.20],[.58,.16,.065,.127],[1,.82,.68],[1,.72,.46],[[.010,.008,.016],[1.05,1,.96],.80]),
   fill:[.84,1.26,1.86],ground:[1.14,1.72,2.36]},
  {name:'Rain',air:[.172,.216,.262],to:[.96,.28],glow:[.10,.045,.010],key:[.58,.30,.72],tint:[.34,.46,.58],cloud:[.22,.27,.32,.16],warm:[.84,.93,1],sheen:[.72,.88,1],
   fill:[.96,1.10,1.22],ground:[.80,1.00,1.14],snow:0,look:[[.004,.010,.020],[1.03,1.00,.98],.86],
   weather:{wet:.62,rain:.82,fog:.34,storm:1},falls:'rain'},
  day([.63,.62,.61],[.96,.28],[.10,.07,.01],[.66,.22,.63],[2.58,2.30,1.90],[1.40,1.32,1.18],[1.24,1.38,1.66],[1.44,1.44,1.48],.9)],
 [night('Overcast',[.114,.129,.212],[.86,.51],[.055,.07,.13],[.83,.50,.48],[.46,.56,.90],[.28,.37,.55,.127],[.86,.94,1],[.70,.88,1],[[.002,.008,.030],[1.05,1,.95],.76]),
  {name:'Full moon',air:[.150,.205,.320],to:[.86,.51],glow:[.13,.15,.19],key:[.83,.50,.62],tint:[.80,.92,1.16],cloud:[.40,.50,.68,.07],warm:[.94,.98,1],sheen:[.76,.90,1],
   fill:[.98,1.08,1.24],ground:[1.06,1.18,1.26],snow:0,look:[[.002,.010,.032],[1.03,1.01,.99],.80],
   weather:{wet:.0,rain:0,fog:0,storm:0},falls:'bugs'},
  day([.45,.58,.54],[.86,.51],[.08,.07,.03],[.66,.42,.62],[2.82,2.60,2.20],[1.41,1.36,1.25],[1.24,1.42,1.72],[1.40,1.42,1.49],.4)],
 [night('Storm',[.090,.179,.223],[.54,.84],[.16,.095,.09],[.63,.72,.38],[.55,.94,.93],[.28,.37,.55,.127],[.86,.94,1],[.70,.88,1],[[.002,.014,.020],[1.02,1.01,1.04],.84]),
  {name:'Dawn',air:[.470,.360,.440],to:[.587,.81],glow:[.52,.26,.02],key:[.60,.78,.30],tint:[1.34,.86,.54],cloud:[.92,.52,.46,.12],warm:[1,.86,.70],sheen:[1,.82,.66],
   fill:[1.18,1.10,1.30],ground:[1.12,1.10,1.28],snow:0,look:[[.014,.006,.016],[1.05,1.00,.95],.74],
   weather:{wet:0,rain:0,fog:.10,storm:0},falls:'dust'},
  {name:'Daylight',air:[.54,.70,.80],to:[.587,.81],glow:[.09,.07,.03],key:[.50,.70,.60],tint:[2.80,2.60,2.25],cloud:[.98,.99,1,.055],warm:[1.40,1.36,1.26],sheen:[.84,.95,1],
   fill:[1.26,1.42,1.72],ground:[1.40,1.42,1.50],snow:0,look:[[0,0,0],[1,1,1],.14],
   weather:{wet:0,rain:0,fog:0,storm:0},falls:'',day:1,heat:.4}],
 [night('Last call',[.112,.140,.232],[-.52,-.854],[.24,.105,.02],[.72,-.46,.50],[.52,.68,1.02],[.30,.36,.62,.06],[.92,.95,1],[.74,.88,1],[[.004,.008,.030],[1.05,1.00,.97],.84]),
  {name:'Dust storm',air:[.470,.318,.205],to:[.72,-.46],glow:[.26,.15,.05],key:[.72,-.46,.50],tint:[1.12,.70,.36],cloud:[.62,.42,.27,.15],warm:[1,.84,.64],sheen:[1,.80,.58],
   fill:[1.20,1.04,.86],ground:[1.30,1.10,.86],snow:0,look:[[.016,.008,.004],[1.05,1.00,.92],.72],
   weather:{wet:0,rain:0,fog:.74,storm:0},falls:'dust'},
  day([.60,.68,.70],[.83,-.55],[.09,.07,.03],[.66,-.44,.60],[2.82,2.58,2.18],[1.40,1.35,1.24],[1.24,1.40,1.70],[1.42,1.43,1.49],.9)]
];
// The campaign starts at sundown in Fossil Falls and ends at sunrise in Hillcrest.
// These are sky 3 of those two arenas, and nothing but a chapter can ask for them.
const chapters={
 1:{name:'Sundown',air:[.500,.350,.330],to:[.94,.34],glow:[.56,.29,.02],key:[.93,.34,.27],tint:[1.55,.92,.46],cloud:[.94,.52,.38,.10],warm:[1,.84,.66],sheen:[1,.80,.60],
  fill:[1.14,1.06,1.24],ground:[1.18,1.08,1.12],snow:0,look:[[.016,.006,.014],[1.06,1.00,.93],.74],
  weather:{wet:0,rain:0,fog:.06,storm:0},falls:'dust',ink:'#ffcf8a'},
 4:{name:'Sunrise',air:[.640,.545,.625],to:[.86,.51],glow:[.42,.26,.05],key:[.85,.51,.30],tint:[1.80,1.26,.84],cloud:[.98,.74,.66,.08],warm:[1.08,.98,.88],sheen:[1,.90,.80],
  fill:[1.52,1.52,1.78],ground:[1.46,1.46,1.62],snow:0,look:[[.012,.006,.012],[1.05,1.00,.96],.68],
  weather:{wet:0,rain:0,fog:.08,storm:0},falls:'dust',ink:'#ffe2b0'}
};
// How many skies an arena has, by its name. The mall's state has none.
const order=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];
const skies=arena=>moods[Math.max(0,order.indexOf(arena))].length;
// Indoors, on the small circuits, there is no sky to change.
const hour=s=>s?.full&&s.hour>0&&(s.hour<skies(s.arena)||s.hour===3&&s.campaign&&chapters[order.indexOf(s.arena)])?s.hour:0;
const mood=(venue,h=0)=>h===3?chapters[venue]:moods[venue][h];
// The weather to draw. Grip always follows the match's own weather, so a wet
// road looks at least as wet as it is, whatever falls from the sky.
const drawn={};
function weather(s,venue){
 const w=s.weather||{};
 const h=hour(s);
 if(!h)return w;
 const m=mood(venue,h).weather;
 drawn.wet=Math.max(w.wet||0,m.wet);drawn.rain=m.rain&&Math.max(m.rain,w.rain||0);
 drawn.fog=m.fog;drawn.storm=m.storm*(w.storm||0);drawn.lightning=m.storm*(w.lightning||0);
 return drawn;
}
root.LCRSky={air,paint,storyPaint,moods,chapters,hour,mood,skies,weather};
})(globalThis);
