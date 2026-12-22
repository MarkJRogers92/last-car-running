#!/usr/bin/env node
'use strict';
// Makes dist/effects.js: three short films of fire and smoke. Each frame is a
// small cloud marched through in 3D on the graphics card, seen from the side.
// Needs Chrome and playwright-core, and Python with Pillow to pack the pictures.
//   PLAYWRIGHT=/path/to/playwright-core node tools/build38-effects.cjs OUT_DIR
const {chromium}=require(process.env.PLAYWRIGHT||'playwright-core');
const fs=require('fs'),path=require('path');
const out=path.resolve(process.argv[2]||'effects-out');fs.mkdirSync(out,{recursive:true});
const shader=`#version 300 es
precision highp float;
uniform int film;
in vec2 uv;
out vec4 frag;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){
 vec3 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
const mat3 turn=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
float fbm(vec3 p,int n){float s=0.,a=.5,t=0.;for(int i=0;i<n;i++){s+=a*vnoise(p);t+=a;a*=.5;p=turn*p*2.03+3.1;}return s/t;}
// Rounded lumps with sharp creases between them, like a rolling cloud.
float billow(vec3 p,int n){float s=0.,a=.55,t=0.;for(int i=0;i<n;i++){s+=a*abs(2.*vnoise(p)-1.);t+=a;a*=.52;p=turn*p*2.05+7.7;}return s/t;}
vec3 way(float i){float z=1.-2.*fract(i*.618034+.31),a=i*2.399963;return vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z).xzy;}
// x: density. y: heat.
vec2 cloud(vec3 p,float t,int fine){
 if(film==2){
  // One tongue of flame, licking upward and tearing off at the top.
  float h=(p.y+.94)/1.8;
  if(h<0.||h>1.)return vec2(0.);
  vec3 q=vec3(p.x,p.y-t*7.5,p.z);
  float sway=(fbm(vec3(q.xy*vec2(.9,1.1),q.z+t*1.5),2)-.5)*1.35*h;
  float breath=.86+.25*fbm(vec3(t*4.3,2.7,8.1),2);
  float wide=(.05+.47*pow(1.-h,.75)*smoothstep(-.05,.20,h))*breath;
  float r=length(vec2(p.x+sway,p.z*1.15));
  float tear=fbm(q*vec3(3.1,1.9,3.1),fine)-.5;
  float d=1.-r/wide+tear*(1.2+2.6*h);
  d*=1.-smoothstep(.72,1.,h);
  return vec2(max(0.,d)*.25,smoothstep(.0,.85,d)*(1.25-.75*h));
 }
 bool blast=film==0;
 float grow=blast?1.-exp(-5.2*t):1.-exp(-3.*t);
 float lift=blast?t*.34:t*.10;
 vec3 c=vec3(0.,blast?-.70+.26*grow+lift:-.10+lift*.6,0.);
 float s=9.,spread=blast?.62:.36,small=blast?.24:.26,big=blast?.34:.50;
 for(int i=0;i<(blast?22:14);i++){
  float k=float(i);
  vec3 v=way(k+(blast?0.:40.));
  if(blast)v.y=v.y*.62+.40;
  float far=.35+.75*hash(vec3(k*1.7,3.3,9.1));
  vec3 at=c+v*spread*far*grow*(1.+.25*t);
  // Hot lobes keep rising; cool ones hang back near the ground.
  if(blast)at.y+=t*.26*hash(vec3(k,8.,1.));
  float r=mix(small*.55,big,grow)*(.50+.75*hash(vec3(k*2.3,5.7,2.9)));
  float d=length(p-at)-r;
  float h=clamp(.5+.5*(s-d)/.05,0.,1.);
  s=mix(s,d,h)-.05*h*(1.-h);
 }
 if(blast)s=max(s,-.99-p.y);
 if(s>.30)return vec2(0.);
 float size=mix(6.2,3.9,grow);
 vec3 q=(p-c)*size-vec3(0.,t*2.2,0.)+(blast?0.:19.);
 q+=.55*vec3(vnoise(q*.7+t*2.),vnoise(q*.7+9.),vnoise(q*.7+17.));
 float lump=billow(q,fine);
 float body=-s-(lump-.36)*(blast?.40:.36);
 // It thins from the outside in, leaving torn rags.
 float age=blast?smoothstep(.34,1.05,t):smoothstep(.22,1.,t);
 body-=age*(.02+.44*fbm(q*.8+4.,4));
 float den=smoothstep(0.,.11+.16*age,body)*(1.-.72*age);
 float heat=0.;
 if(blast){
  // The outside cools first. Fire keeps glowing down in the creases.
  float cool=smoothstep(.02,.50,t),crease=1.-lump;
  heat=smoothstep(cool*1.0-.10,cool*1.0+.42,crease*.75+body*1.1+.05)*(1.-smoothstep(.42,.74,t))*mix(.42,1.,smoothstep(.30,.78,crease+.25*(vnoise(q*2.3)-.5)));
 }
 return vec2(den,heat);
}
void main(){
 vec2 cell=uv*8.;ivec2 id=ivec2(cell);
 float n=float(id.x+(7-id.y)*8),t=film==2?n/64.:(n+.5)/64.;
 vec2 at=(fract(cell)*2.-1.);
 vec3 light=normalize(vec3(-.42,.82,.40));
 float through=1.,cover=0.,lit=0.,heat=0.;
 const int STEPS=56;
 float ds=2./float(STEPS),thick=film==2?9.:15.;
 float start=hash(vec3(gl_FragCoord.xy,1.));
 for(int i=0;i<STEPS;i++){
  vec3 p=vec3(at,1.-(float(i)+start)*ds);
  vec2 d=cloud(p,t,5);
  if(d.x<=.001&&d.y<=.001)continue;
  float a=1.-exp(-d.x*thick*ds*1.5);
  if(film!=2&&a>.004){
   float above=0.;
   for(int j=1;j<=6;j++){float r=.045*float(j)*(1.+.18*float(j));above+=cloud(p+light*r,t,3).x*.055*(1.+.3*float(j));}
   float sky=.5+.5*clamp(at.y-(-.45),-1.,1.);
   lit+=through*a*(.86*exp(-above*thick*.34)+.14*sky);
  }
  heat+=through*d.y*(film==2?ds*2.3:a*1.02);
  cover+=through*a;through*=1.-a;
  if(through<.01)break;
 }
 // Nothing may touch the edge of its frame.
 vec2 e=1.-abs(at);float edge=smoothstep(0.,.14,min(e.x,film==0?max(e.y,step(at.y,0.)*.14):e.y));
 frag=vec4(cover*edge,cover>.002?lit/cover:.6,heat*edge,1.);
}`;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
 const page=await browser.newPage();await page.setContent('<canvas width=1024 height=1024></canvas>');
 for(const [film,name] of ['blast','smoke','flame'].entries()){
  const data=await page.evaluate(([src,film])=>{
   const cv=document.querySelector('canvas'),gl=cv.getContext('webgl2',{preserveDrawingBuffer:true,alpha:false}),p=gl.createProgram();
   for(const [k,q] of [[gl.VERTEX_SHADER,`#version 300 es
out vec2 uv;void main(){uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(2.*uv-1.,0.,1.);}`],[gl.FRAGMENT_SHADER,src]]){
    const s=gl.createShader(k);gl.shaderSource(s,q);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);}
   gl.linkProgram(p);gl.useProgram(p);gl.uniform1i(gl.getUniformLocation(p,'film'),film);gl.enable(gl.SCISSOR_TEST);
   const px=new Uint8Array(4);
   for(let y=0;y<8;y++){gl.scissor(0,y*128,1024,128);gl.drawArrays(gl.TRIANGLES,0,3);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);}
   return cv.toDataURL('image/png');
  },[shader,film]);
  fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
 }
 await browser.close();
 // Grey WebP sheets keep every channel sharp; see puffs() in dist/roadgl.js.
 const pack=`
import base64,io,json,sys
from PIL import Image
out={}
for name,kinds in (('blast','CLH'),('smoke','CL'),('flame','H')):
    parts=dict(zip('CLH',Image.open(sys.argv[1]+'/'+name+'.png').convert('RGB').split()))
    for k in kinds:
        b=io.BytesIO();parts[k].save(b,'WEBP',quality=70,method=6)
        out[name+{'C':'Cover','L':'Light','H':'Heat'}[k]]='data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
        print(name,k,len(b.getvalue())//1024,'KB')
open(sys.argv[2],'w').write('// Fire and smoke, drawn by tools/build38-effects.cjs. Generated file.\\nwindow.LCREffects='+json.dumps(out,separators=(',',':'))+';\\n')
`;
 process.stdout.write(require('child_process').execFileSync('python3',['-c',pack,out,path.join(__dirname,'../dist/effects.js')]));
})().catch(e=>{console.error(e.message.slice(0,1500));process.exit(1);});
