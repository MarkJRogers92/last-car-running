'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,source}=require('./game-harness.cjs');
globalThis.LCRArenas??=A;
const streets=(()=>{const root={LCRArenas:A,LCRProps:require('../dist/props.js')};root.window=root;vm.runInContext(source('streets.js'),vm.createContext(root));return root.LCRStreets;})();
const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
function scene(){
 const root={LCRArenas:A,LCRStreets:streets};root.window=root;vm.createContext(root);
 vm.runInContext(source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw,obstructs,hides,sheerness,gatherLights,camera:()=>cam};'),root);
 const s=W.create(0,'ironworks','classic','full');
 root.LCR3D.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing'});
 return {s,api:root.LCR3D,cam:root.LCR3D.camera(),me:s.cars[0],rival:s.cars[1]};
}

test('a car between the camera and the player thins out, one beside or ahead stays solid',()=>{
 const {api,cam,me,rival}=scene(),dx=me.x-cam.x,dy=me.y-cam.y,d=Math.hypot(dx,dy);
 const at=(along,across=0)=>({...rival,z:me.z||0,a:me.a,x:cam.x+dx*along-dy/d*across,y:cam.y+dy*along+dx/d*across});
 assert.equal(api.hides(at(.5)),true);
 assert.equal(api.hides(at(1,45)),false,'side by side');
 assert.equal(api.hides(at(1.5)),false,'ahead');
 assert.equal(api.hides(at(.5,90)),false,'well off the line');
});

test('the fade is gradual both ways and never quite removes the car',()=>{
 const {api,cam,me,rival}=scene(),car={...rival,z:me.z||0,a:me.a,x:(cam.x+me.x)/2,y:(cam.y+me.y)/2},spot=[car.x,car.y];
 car.x+=9000;assert.equal(api.sheerness(car,1/60),1);
 [car.x,car.y]=spot;
 const first=api.sheerness(car,1/60);assert.ok(first<1&&first>.8);
 for(let i=0;i<60;i++)api.sheerness(car,1/60);
 const low=api.sheerness(car,1/60);assert.ok(low>.1&&low<.4);
 car.x+=9000;const back=api.sheerness(car,1/60);assert.ok(back>low&&back<.5);
 for(let i=0;i<60;i++)api.sheerness(car,1/60);
 assert.equal(api.sheerness(car,1/60),1);
});

test('steady fire on one spot does not pile up light, and separate hits keep theirs',()=>{
 const {api,s,me}=scene(),spark=(x,t)=>({type:'spark',x,y:me.y,z:10,time:t,life:.3,color:'#123456'});
 // Only the sparks, told apart by their colour, clear of the dimming round the player.
 const sum=list=>api.gatherLights(s,list,1,false,false).filter(l=>Math.abs(l.rgb[0]-0x12/255)<1e-6).reduce((n,l)=>n+l.intensity,0);
 const x=me.x+300,one=sum([spark(x,1)]),same=sum([spark(x,1),spark(x+5,1),spark(x-5,1)]),apart=sum([spark(x,1),spark(x+300,1)]);
 assert.ok(one>0);assert.ok(same<one*1.7);assert.ok(Math.abs(apart-one*2)<1e-6);
});

test('a gallery over the lens asks for the quick fade, a plain wall for the usual one',()=>{
 const {api,cam,me}=scene(),dx=me.x-cam.x,dy=me.y-cam.y,x=cam.x+dx*.25,y=cam.y+dy*.25;
 const mill=gap=>Math.abs(dx)>Math.abs(dy)?{x:x-150,y:y+gap,w:300,h:200}:{x:x+gap,y:y-150,w:200,h:300};
 const rest={name:'Mill',kind:'wall',style:'foundry',height:cam.z+60};
 assert.equal(api.obstructs({...mill(18),...rest}),2);
 assert.equal(api.obstructs({...mill(-60),...rest}),true);
});

test('drawing a crowded fight leaves the match untouched',()=>{
 const {api,cam,me,s,rival}=scene();
 rival.x=(cam.x+me.x)/2;rival.y=(cam.y+me.y)/2;
 const before=JSON.stringify(s);
 api.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing',flashes:[{type:'spark',x:me.x,y:me.y,z:10,time:s.time,life:.3,color:'#ffe29a'}]});
 assert.equal(JSON.stringify(s),before);
});
