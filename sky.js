// The six skies. Each one is painted once, when its arena is chosen, into a
// panorama that wraps around the whole map. The painting can be as rich as it
// likes: while driving, the sky costs one texture read per pixel.
(function(root){
'use strict';
// Shared with every shader that fades into the distance. `haze` is the plain
// air of the venue, and one side of the horizon glows with its sun or moon.
const air=`
vec3 mist(vec2 d){
 vec2 to=venue==1?vec2(.95,.30):venue==2?vec2(.77,-.64):venue==3?vec2(.96,.28):venue==4?vec2(.86,.51):venue==5?vec2(.54,.84):vec2(.92,-.39);
 vec3 glow=venue==1?vec3(.05,.10,.12):venue==2?vec3(.44,.15,-.02):venue==3?vec3(.24,.075,-.01):venue==4?vec3(.055,.07,.13):venue==5?vec3(.16,.095,.09):vec3(.17,.035,.13);
 float k=max(0.,dot(d,to));
 return haze+glow*k*k*k;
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
const paint=`#version 300 es
precision highp float;
precision highp int;
uniform int venue;
uniform vec3 haze;
uniform vec2 px;
in vec2 uv;
out vec4 frag;
`+air+`
const float TAU=6.2831853;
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
vec3 disc(vec3 r,vec3 to,float size,vec3 lit,vec3 dark){
 vec3 u=normalize(cross(to,vec3(0,0,1))),v=cross(u,to);
 vec2 q=vec2(dot(r,u),dot(r,v))/size;
 float l=length(q);
 float maria=fbm(q*1.7+4.,5),pit=ridged(q*4.+2.,4);
 vec3 c=mix(lit,dark,smoothstep(.42,.66,maria)*.75)*(.86+.22*pit);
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
   if(r>.80)c+=smoothstep(top-.0045,top-.002,z)*(s<.5?vec3(.15,.95,1.):vec3(1.,.22,.62))*1.3;
   if(venue==0&&q>.9)c+=(1.-smoothstep(.0,.028,abs(u-.24)))*vec3(1.,.25,.6)*.8*step(z,top*.9);
  }
  col=mix(c,air*1.15,clamp(veil+.55*exp(-z*26.),0.,1.));
 }
 if(s>.90){
  // Aircraft lamp at the top of each mast.
  vec2 b=vec2((u-.5)*TAU/count,z-(h+.022+.03*q));
  col+=vec3(1.,.10,.06)*(exp(-dot(b,b)*90000.)*2.2+exp(-length(b)*230.)*.35);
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
  float fold=ridged(vec2(dot(p,vec2(1.,.3))*5.+below*1.8,below*3.4+seed),4);
  float face=clamp(.45+(h-t)*46.,0.,1.)*(.45+.75*fold);
  vec3 c=mix(rock,lit,face);
  float cap=(1.-smoothstep(.04,.30,below+.32*fold-.05))*snow;
  c=mix(c,vec3(.62,.76,.92)*(.40+.75*face),cap);
  col=mix(c,mist(d)*1.08,clamp(veil+.85*exp(-z*34.),0.,1.));
 }
}
void conifers(inout vec3 col,float az,vec2 d,float z,float count,float base,float tall,float seed,vec3 tint){
 for(int i=0;i<2;i++){
  float a=az*count+float(i)*.5,id=floor(a),u=fract(a)-.5,r=hash(vec2(mod(id,count),seed+float(i)*9.));
  float h=tall*(.45+.75*r)*(.6+.8*soft(d*5.+seed)),y=(z-base)/h;
  float tier=fract(y*6.),w=(1.-y)*(.30+.16*tier*-1.+.12)*(.75+.5*r);
  if(z<base||(y<1.&&abs(u+.1*(r-.5))<w))col=tint*(.75+.5*r);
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
 float vapor=.14+.36*fbm(vec2(d.x*8.+d.y*6.,y*35.),3);
 if(venue==1){
  // Tree lines recede up the valley. Give each hill its own silhouette
  // and keep the mist in the dips rather than on a single horizon line.
  low=air*(.97+.22*grade);
  for(int i=0;i<3;i++){
   float k=float(i),ridge=.005+k*.047+.06*soft(d*(6.+k*3.)+k);
   float a=az*(638.-k*116.),row=hash(vec2(floor(a),21.+k));
   float tip=(.005+.026*row)*(.18+.82*(1.-abs(fract(a)*2.-1.)));
   float band=smoothstep(ridge-tip-.001,ridge-tip+.001,depth);
   vec3 pine=mix(vec3(.051,.121,.157),vec3(.012,.044,.068),k*.5)*(.77+.36*row);
   low=mix(low,pine,band*.9);
   low+=vec3(.035,.064,.077)*band*smoothstep(.012,.040,depth-ridge);
  }
  return mix(low,air,vapor*.46);
 }
 if(venue==5){
  float ripple=soft(vec2(az*200.,depth*590.));
  float bay=pow(max(0.,dot(d,vec2(.58,.81))),48.);
  return air*(.44+.29*ripple)+vec3(.49,.77,.93)*bay*(.06+.34*ripple*ripple);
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
 low+=night*(windows*.61+highway*.58);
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
  vec3 wall=mix(vec3(.031,.034,.085),vec3(.115,.085,.165),smoothstep(-.02,.02,u));
  vec2 pane=vec2((u/w+1.)*5.5,y*43.);
  float home=hash(floor(pane)+i*19.);
  if(y<.91&&home>.58&&fract(pane.x)>.46&&fract(pane.y)>.5)wall+=mix(tube,vec3(1.,.81,.52),home)*.58;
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
 col+=vec3(1.8,.21,.11)*exp(-length(tip)*315.);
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
  col+=vec3(.75,1.42,1.72)*smoothstep(.29,.46,pin)*(1.-smoothstep(.001,.004,lead));
 }
 col+=vec3(1.25,.69,.25)*(1.-smoothstep(.001,.004,abs(y-deck-.008)))*step(.77,fract(x*69.));
 col+=vec3(1.87,.18,.09)*exp(-length(vec2(tower-.014,y-.232))*260.);
}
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
  // Mesas: flat tops, steep sides, strata.
  for(int i=0;i<3;i++){
   float k=float(i),n=soft(d*(2.6+1.7*k)+9.+k*13.)*.7+soft(d*(7.+4.*k)+3.*k)*.3;
   float shelf=smoothstep(.50-.02*k,.535-.02*k,n)*.62+smoothstep(.60,.625,n)*.38;
   float h=.018+(.125-.031*k)*shelf+.010*fbm(d*(26.+k*9.)+k,3)+(1.-shelf)*.016*n;
   if(z<h){
    float strata=soft(vec2(z*210.+3.*fbm(d*9.,2),k*5.));
    vec3 rock=mix(vec3(.36,.105,.185),vec3(.115,.036,.100),k*.5);
    rock*=.72+.5*strata*shelf;
    rock+=vec3(.55,.17,.05)*(1.-smoothstep(.0,.010,h-z))*side*(1.-k*.25);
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
    vec3 rock=mix(vec3(.11,.027,.090),vec3(.72,.19,.085),(.18+.82*side)*lit);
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
   if(z<h&&(leg<.0009||arms>0.))col=vec3(.075,.026,.072);
  }
 }else if(venue==3){
  // Steelworks: a lid of smoke lit from the furnaces, stacks and flares.
  float side=max(0.,dot(d,vec2(.96,.28)));
  col=mix(vec3(.74,.25,.075)*(.62+.75*side),vec3(.20,.060,.045),1.-exp(-up*5.2));
  col=mix(col,vec3(.052,.022,.030),smoothstep(.22,.95,up));
  vec2 c=clouds(plane*vec2(.60,.85)+53.,vec2(.77,.22),.36,.36);
  col=mix(col,vec3(.060,.026,.032)+vec3(1.05,.33,.09)*c.y*(.75*exp(-up*2.6)+.16)*(.65+.7*side),c.x*.90*smoothstep(.0,.10,up));
  float thin=ridged(plane*vec2(.8,1.5)+7.,5);
  col+=vec3(.42,.12,.03)*smoothstep(.62,.95,thin)*exp(-up*3.)*.5;
  towers(col,az,z,d,150.,.022,.085,19.,vec3(.155,.060,.050),.16,.46);
  // Lattice loading booms high above the smelters.
  float boom=az*12.,yard=floor(boom),crane=(fract(boom)-.43)*TAU/12.;
  float crown=.147+.094*hash(vec2(yard,42.)),strut=abs(crane);
  if(hash(vec2(yard,13.))>.26&&z<crown+.092){
   float y=z-crown-.26*crane;
   bool mast=strut<.012&&z<crown+.06&&(strut>.009||abs(strut-.010*abs(fract(z*25.)*2.-1.))<.0015);
   bool jib=crane>-.091&&crane<.204&&abs(y)<.008&&(abs(y)>.005||abs(y-.006*sin(crane*265.))<.0015);
   bool wire=crane>0.&&crane<.203&&abs(z-crown-.058+.04*crane)<.0013;
   bool hoist=abs(crane-.151)<.0014&&y<0.&&y>-.103;
   if(mast||jib||wire||hoist||(abs(crane+.044)<.021&&abs(y)<.017))col=mix(air,vec3(.06,.023,.023),.80);
   col+=vec3(2.,.27,.08)*exp(-length(vec2(crane-.203,y))*295.);
  }
  // Two ranks of works. Every stack trails its own smoke.
  for(int i=0;i<2;i++){
   float k=float(i),count=i==0?58.:34.,t=az*count+.37*k,id=floor(t),seed=11.+k*31.;
   for(int n=-1;n<=1;n++){
    float me=mod(id+float(n),count),r0=hash(vec2(me,seed)),r1=hash(vec2(me,seed+5.)),r2=hash(vec2(me,seed+9.));
    float u=(t-(id+float(n))-.5-(r1-.5)*.5)/count*TAU;
    float h=(i==0?.060:.070)+(i==0?.085:.135)*r0*r0,w=(i==0?.0034:.0062)*(1.+.6*r2);
    vec3 dark=i==0?vec3(.120,.046,.042):vec3(.050,.022,.026);
    if(r2>.14){
     float rise=max(0.,z-h),drift=u-rise*(.55+.5*r1)-1.6*rise*rise;
     float body=smoothstep(.36,.70,fbm(vec2(drift*(40.-14.*k),z*24.-r0*30.),5))*exp(-square(drift/(w*1.1+.26*rise)))*step(h,z)*exp(-rise*9.);
     col=mix(col,vec3(.115,.050,.044)+vec3(1.05,.33,.08)*(.22+.55*exp(-rise*24.)),clamp(body*1.3,0.,.9));
    }
    float flue=w*(1.+.35*(1.-z/h));
    if(z<h&&abs(u)<flue){
     col=dark*(1.+.9*u/flue)+vec3(.9,.26,.07)*.10*smoothstep(.2,1.,u/flue);
     if(fract((h-z)*46.)<.22&&z>h*.6)col+=vec3(.26,.075,.03);
     col=mix(col,air,(i==0?.36:.06)+.6*exp(-z*40.));
    }
    vec2 b=vec2(u,z-h);
    if(r2<=.14){
     // A gas flare instead of smoke.
     float lick=b.y/(.030+.012*r0),wob=.0016*sin(b.y*300.+r0*9.);
     float flame=exp(-square((b.x-wob)/(.0042*max(.15,1.1-lick*.8))))*step(0.,b.y)*step(lick,1.);
     col+=vec3(2.4,.92,.22)*flame*(1.-lick*.6)+vec3(1.,.32,.07)*exp(-length(b-vec2(0.,.012))*34.)*.60;
    }else if(r2>.72)col+=vec3(1.,.09,.04)*(exp(-dot(b,b)*70000.)*2.+exp(-length(b)*190.)*.30);
   }
   // Sheds, conveyors and cooling towers under the stacks.
   float s=az*(i==0?96.:61.),sid=floor(s),su=fract(s),sr=hash(vec2(sid,seed+17.));
   float roof=(i==0?.030:.024)+.040*sr*sr+.010*(sr>.5?abs(fract(su*3.)-.5):su);
   if(sr>.86)roof=.075+.55*pow(abs(su-.5),2.)*.05;
   if(sr>.86&&abs(su-.5)>.36-.10*sin(min(1.,z/.075)*3.1))roof=.02;
   if(z<roof){
    vec3 wall=i==0?vec3(.125,.048,.043):vec3(.046,.021,.025);
    vec2 g=vec2(su*7.,z*190.);
    if(sr<=.86)wall+=step(.80,hash(floor(g)+sid))*step(.30,fract(g.x))*step(.45,fract(g.y))*vec3(1.05,.42,.10)*.75;
    col=mix(wall,air,(i==0?.36:.05)+.55*exp(-z*42.));
   }
  }
  // Sparks carried up on the heat.
  vec2 g=vec2(az*620.,z*170.),id=floor(g),f=fract(g)-.5;
  float e=hash(id+77.);
  col+=vec3(1.6,.58,.14)*step(.985,e)*exp(-dot(f,f)*42.)*exp(-up*6.)*1.4;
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
  // A low line of distant ferries and the old lighthouse.
  towers(col,az,z,d,105.,.013,.11,11.,vec3(.038,.086,.112),.29,.47);
  crossing(col,d,z,vec2(.997,.077),1.,vec3(.042,.07,.12));
  crossing(col,d,z,vec2(-.85,.527),.62,vec3(.075,.10,.16));
  float a=atan(dot(d,vec2(-.72,.69)),dot(d,vec2(.69,.72)));
  float tower=step(abs(a),.0045+max(0.,.11-z)*.045)*step(z,.112);
  if(tower>0.)col=mix(vec3(.074,.104,.13),air,.22);
  vec2 lp=vec2(a,z-.112);
  col+=vec3(1.7,.84,.30)*(exp(-dot(lp,lp)*85000.)+exp(-length(lp)*170.)*.40);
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
  downtown(col,az,d,z,.64);
  towers(col,az,z,d,150.,.028,.171,29.,vec3(.085,.085,.165),.38,.42);
  // Two wooded hills with houses on their slopes.
  for(int i=0;i<2;i++){
   float k=float(i),h=(.052-.018*k)+(.070-.022*k)*fbm(d*(3.1+2.2*k)+5.+k*21.,3);
   float crowns=.0065*fbm(vec2(az*(520.-160.*k),k),3);
   vec3 tint=mix(vec3(.050,.062,.118),vec3(.022,.030,.062),k);
   if(z<h+crowns){
    col=tint*(.8+.5*fbm(vec2(az*260.,z*150.),3));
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
  if(tank+spire>0.)col=mix(vec3(.040,.048,.092),air,.18);
  vec2 b=vec2(a,z-.146);col+=vec3(1.,.10,.06)*(exp(-dot(b,b)*70000.)*2.+exp(-length(b)*200.)*.3);
 }
 // Keep the horizon itself at the same color as the distance fog.
 // The forest rises out of ground mist, so its foot needs a longer fade.
 if(venue==1)return mix(air,col,smoothstep(-.004,.044,z));
 return mix(air,col,smoothstep(-.004,.030,z)*.55+.45*smoothstep(-.004,.004,z));
}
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
root.LCRSky={air,paint};
})(globalThis);
