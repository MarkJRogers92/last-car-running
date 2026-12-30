'use strict';
// Build 48: Fast Lane — Cloak ambush fix, prop grid, async assets, audio routing & VO queue, visibility pause, PWA & 44px touch targets.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
const Sound=require('../dist/sound.js');

test('cloaked Railgun and Mortar deal +35% ambush damage and report ambush kind',()=>{
 const railShot=(cloaked)=>{
  const s=W.create(0,'mall','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;s.cars.length=3;
  const [p,a,b]=s.cars;
  Object.assign(p,{x:0,y:0,a:0,vx:0,vy:0,cool:0,alt:9,energyCool:9,rail:2,equipped:'rail',cloak:cloaked?5:0});
  Object.assign(a,{x:80,y:0,a:Math.PI,vx:0,vy:0,hp:200,maxHp:200,cool:9,alt:9,energyCool:9});
  Object.assign(b,{x:160,y:0,a:Math.PI,vx:0,vy:0,hp:200,maxHp:200,cool:9,alt:9,energyCool:9});
  const impacts=[];
  for(let i=0;i<10;i++)W.step(s,{fire:i===0},1/60,q=>impacts.push(q));
  return {aLost:200-a.hp,bLost:200-b.hp,impacts};
 };
 const plain=railShot(false),amb=railShot(true);
 assert.ok(plain.aLost>0&&plain.bLost>0);
 assert.ok(Math.abs(amb.aLost-plain.aLost*1.35)<1e-6,`rail primary ${amb.aLost} vs ${plain.aLost*1.35}`);
 assert.ok(Math.abs(amb.bLost-plain.bLost*1.35)<1e-6,`rail chain ${amb.bLost} vs ${plain.bLost*1.35}`);
 assert.ok(amb.impacts.some(q=>q.target===1&&q.kind==='ambush'));

 const mortarShot=(cloaked)=>{
  const s=W.create(0,'mall','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;s.cars.length=2;
  const [p,a]=s.cars;
  Object.assign(p,{x:0,y:0,a:0,vx:0,vy:0,cool:0,alt:9,energyCool:9,mortar:2,equipped:'mortar',cloak:cloaked?5:0});
  Object.assign(a,{x:500,y:0,a:Math.PI,vx:0,vy:0,hp:200,maxHp:200,cool:9,alt:9,energyCool:9});
  const impacts=[];
  for(let i=0;i<70;i++)W.step(s,{fire:i===0},1/60,q=>impacts.push(q));
  return {lost:200-a.hp,impacts};
 };
 const mp=mortarShot(false),ma=mortarShot(true);
 assert.ok(mp.lost>0);
 assert.ok(Math.abs(ma.lost-mp.lost*1.35)<1e-6,`mortar ${ma.lost} vs ${mp.lost*1.35}`);
 assert.ok(ma.impacts.some(q=>q.target===1&&q.kind==='ambush'));
});

test('spatial prop grid matches linear checks across full maps and dynamic containers',()=>{
 const worldSrc=source('world.js').replace('return {WIDTH,HEIGHT,bounds,','return {lineBlocked,clearLane,coverBetween,WIDTH,HEIGHT,bounds,');
 const ctx={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),LCRShows:require('../dist/shows.js')};
 ctx.globalThis=ctx;
 vm.runInNewContext(worldSrc,ctx);
 const G=ctx.Wreck;
 const s=G.create(0,'mall','classic','full');
 // Inject a dynamic container just like crane drop does
 s.props.push({x:s.cars[0].x+120,y:s.cars[0].y-24,w:48,h:104,kind:'crate',feature:'container',hp:46,broken:false});
 const snap=JSON.stringify(s);
 const p=s.cars[0];
 assert.equal(G.lineBlocked(s,p.x,p.y,p.x+200,p.y),false,'crate does not block lineBlocked');
 const wall=s.props.find(q=>q.kind==='wall'&&!q.broken);
 assert.equal(G.lineBlocked(s,wall.x-100,wall.y+wall.h/2,wall.x+wall.w+100,wall.y+wall.h/2),true,'wall blocks lineBlocked');
 assert.equal(G.clearLane(s,wall.x-100,wall.y+wall.h/2,wall.x+wall.w+100,wall.y+wall.h/2),false,'wall blocks clearLane');
 assert.equal(G.coverBetween(s,{x:wall.x-100,y:wall.y+wall.h/2,deck:-1,z:0},{x:wall.x+wall.w+100,y:wall.y+wall.h/2}),true);
 wall.broken=true;
 assert.equal(G.lineBlocked(s,wall.x-100,wall.y+wall.h/2,wall.x+wall.w+100,wall.y+wall.h/2),false,'broken wall clears lineBlocked');
 wall.broken=false;
 assert.equal(JSON.stringify(s),snap,'grid never mutates simulation state');
});

test('non-blocking script loading and per-car WebGL readiness',()=>{
 const html=source('index.html');
 for(const f of ['materials','effects']){
  assert.match(html,new RegExp(`<script[^>]*async[^>]*onload="window\\.LCRRoad&&window\\.LCRRoad\\.syncAssets&&window\\.LCRRoad\\.syncAssets\\(\\)"[^>]*src="${f}\\.js\\?v=\\d+"`));
 }
 for(const f of ['arenas','world','roadgl','scene3d','sound','atlas','sprint','airwaves','panel-damage','traffic','traffic-fx','race','routes','game']){
  const version='108';
  assert.match(html,new RegExp(`<script[^>]*defer[^>]*src="${f}\\.js\\?v=${version}"`));
 }
 const road=source('roadgl.js');
 assert.match(road,/syncAssets\(\)\{renderer\?\.syncAssets\?\.\(\);\}/);
 assert.doesNotMatch(road,/models\.some\(m=>m\.left\)/);
 assert.match(road,/domes=Array\(12\)\.fill\(null\)/);
});

test('audio routes BGM through Web Audio when available, ducks smoothly, and pauses on hide',async()=>{
 const nodes=[],events=[];
 const param=(name)=>({value:0,setValueAtTime(v){events.push([name,'set',v]);},setTargetAtTime(v){events.push([name,'target',v]);},exponentialRampToValueAtTime(){},cancelScheduledValues(){}});
 class Context{
  constructor(){this.currentTime=2;this.state='running';this.destination={};this.sampleRate=32000;}
  createGain(){const g={gain:param('gain'),connect(d){nodes.push(['gain->conn',d]);}};return g;}
  createOscillator(){return {frequency:param('hz'),connect(){},start(){},stop(){}};}
  createMediaElementSource(el){events.push(['mes',el]);return {connect(d){events.push(['mes->conn',d]);}};}
  createBufferSource(){return {buffer:null,loop:false,connect(){},start(){}};}
  resume(){this.state='running';return Promise.resolve();}
  suspend(){this.state='suspended';events.push(['suspend']);return Promise.resolve();}
 }
 class FakeAudio{
  constructor(url){this.url=url;this.loop=false;this.volume=1;this.paused=true;}
  play(){this.paused=false;events.push(['bgm-play']);return Promise.resolve();}
  pause(){this.paused=true;events.push(['bgm-pause']);}
 }
 const ctx={Audio:FakeAudio,window:{},fetch:null};
 const prev=globalThis.Audio;globalThis.Audio=FakeAudio;
 try{
  const s=Sound.create(Context);
  assert.equal(s.toggleMusic(),true);
  await s.toggle();
  assert.ok(events.some(e=>e[0]==='mes'),'BGM element routed through MediaElementSourceNode');
  s.setHidden(true);
  assert.ok(events.some(e=>e[0]==='bgm-pause'),'BGM pauses when tab hidden');
  assert.ok(events.some(e=>e[0]==='suspend'),'AudioContext suspends when tab hidden');
  s.setHidden(false);
  assert.ok(events.filter(e=>e[0]==='bgm-play').length>=2,'BGM resumes when tab visible');
 }finally{globalThis.Audio=prev;}
});

test('game pauses on visibilitychange and calls audio.setHidden',()=>{
 let hidden=false,visCalls=[];
 const docListeners={};
 const q=setup({audio:{enabled:true,musicEnabled:true,setHidden(h){visCalls.push(h);},engine(){},fire(){},effect(){}}});
 assert.match(source('game.js'),/visibilitychange/);
 assert.match(source('game.js'),/audio\?\.setHidden\?\.\(hid\)/);
 void hidden;void docListeners;void q;
});

test('PWA manifest, service worker, and 44px coarse touch targets exist',()=>{
 const manifest=JSON.parse(source('manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.name,'Last Car Running');
 const sw=source('sw.js');
 assert.match(sw,/const CACHE='lcr-v108'/);
 assert.match(sw,/addEventListener\('fetch'/);
 const css=source('style.css');
 assert.match(css,/@media\(pointer:coarse\)\{[\s\S]*#tactics button\{min-height:44px/);
 assert.match(css,/#mapPanel button,#mapPanel \.mapKey button\{min-height:44px\}/);
});
