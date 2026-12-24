'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,setup}=require('./game-harness.cjs');
const S=require('../dist/sprint.js'),Routes=require('../dist/routes.js');
function store(){
 const data=new Map();
 return {data,getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
}
function build(id='mall',slot=0,storage=store()){
 const s=W.create(2,id,'explore','full'),lib=Routes.library(storage,W.GARAGE.length),editor=Routes.edit(s,lib,slot);
 for(const [x,y,d=-1] of S.courses[id].points)assert.equal(Routes.add(s,x,y,d),'',id);
 return {s,lib,editor,storage,code:Routes.encode(id,editor.points)};
}
function finish(s,route,duration=13){
 const r=S.start(s,s.arena||'mall',route.best,route.line,{custom:route});
 while(r.gate){
  for(let t=1;t<duration;t++)S.tick(s);
  const {x,y,deck}=r.gate;Object.assign(s.cars[0],{x,y,deck});
  S.tick(s);
 }
 return r;
}
test('three route slots on each map round-trip independently with exact bridge decks',()=>{
 const storage=store();
 for(const {id} of W.ARENAS)for(let slot=0;slot<Routes.slots;slot++){
  const {s,lib,editor,code}=build(id,slot,storage);
  assert.deepEqual(Routes.decode(s,editor.start,code),editor.points);
  assert.ok(lib.save(s,editor).stored);
  const read=Routes.library(storage,W.GARAGE.length).read(s,editor.start,slot);
  assert.equal(read.code,code);assert.equal(read.slot,slot);assert.equal(read.best,null);
  assert.deepEqual(read.points,editor.points);
  assert.match(Routes.add(s,100,300,-1),/six/);
 }
 assert.equal(storage.data.size,18);
 assert.ok([...storage.data.keys()].every(k=>k.startsWith('lcr-route-v1-')));
});
test('rejects mismatched maps, wrong decks, bad numbers, overlapping gates and off-road coordinates',()=>{
 const {s,code,editor}=build(),{start,points}=editor;
 const bad=[null,{},'X'.repeat(181),code+'.',code.replace('mall','pier'),code.replace('1.','2.'),code.replace(',','<'),code.replace(',-1',',2')];
 for(const first of [[999999,0,-1],[start.x,start.y,-1],[0,0,-8],points[1],[points[0][0],points[0][1],0]]){
  bad.push(Routes.encode('mall',[first,...points.slice(1)]));
 }
 const wall=s.props.find(q=>q.kind==='wall');
 bad.push(Routes.encode('mall',[[wall.x+5,wall.y+5,-1],...points.slice(1)]));
 for(const input of bad)assert.equal(Routes.decode(s,start,input),null,String(input));
 const partial=Routes.edit(s,Routes.library(null,11));
 assert.ok(Routes.add(s,NaN,45));assert.equal(partial.points.length,0);
});
test('custom splits and ghost persist only for a faster finish on the identical course',()=>{
 const {s,lib,storage,editor,code}=build();
 const initial=lib.save(s,editor);
 const first=finish(s,initial.route);
 assert.ok(lib.finish(s,first).record);assert.equal(first.ticks,78);
 let restored=Routes.library(storage,11).read(s,editor.start,0);
 assert.equal(restored.code,code);assert.deepEqual(restored.best.splits,[13,26,39,52,65,78]);assert.deepEqual(restored.line,first.line);
 const retry=W.create(0,'mall','explore','full'),run=S.start(retry,'mall',restored.best,restored.line,{custom:restored});
 S.tick(retry);assert.ok(run.echo);assert.equal(run.gate.checkpoint,1);
 const slow=finish(W.create(1,'mall','explore','full'),restored,20);
 assert.equal(lib.finish(s,slow).record,false);
 assert.equal(lib.read(s,editor.start,0).best.splits.at(-1),78);
 const fast=finish(W.create(1,'mall','explore','full'),restored,10);
 assert.ok(lib.finish(s,fast).record);
 assert.equal(lib.save(s,editor).route.best.splits.at(-1),60);
 editor.points[0][0]-=28;
 const changed=lib.save(s,editor);
 assert.ok(changed.stored);assert.equal(changed.route.best,null);assert.equal(changed.route.line,null);
 assert.equal(storage.data.size,1);
});
test('full or corrupt storage never breaks the editor and a missing ghost leaves the splits intact',()=>{
 const {s,lib,storage,editor}=build();
 const r=finish(s,lib.save(s,editor).route);lib.finish(s,r);
 const [k]=storage.data.keys(),data=JSON.parse(storage.data.get(k));
 data.ghost.car=9;storage.data.set(k,JSON.stringify(data));
 let loaded=Routes.library(storage,11).read(s,editor.start,0);
 assert.ok(loaded.best);assert.equal(loaded.line,null);
 storage.data.set(k,'broken');assert.equal(Routes.library(storage,11).read(s,editor.start,0),null);
 const unavailable=()=>{throw Error('quota exceeded');},temporary=Routes.library({getItem:unavailable,setItem:unavailable},11);
 const save=temporary.save(s,editor);
 assert.equal(save.stored,false);assert.equal(temporary.read(s,editor.start,0).code,save.route.code);
});
test('Explore supports paste, undo, switching slots, retry, ghost replay, and confirmation before overwriting a best',()=>{
 const {id,go,key,run,storage}=setup();
 const {code}=build();go();
 function open(){id('explore').click();go();key('m');id('mapMake').click();assert.equal(run('mode'),'map');}
 function paste(code){id('routeCode').value=code;id('routeImport').click();}
 open();paste(code);assert.equal(run('state.editor.points.length'),6);
 id('routeUndo').click();assert.equal(id('routeRace').disabled,true);
 id('routeSlot').click();assert.equal(run('state.editor.points.length'),0);
 id('routeSlot').click();id('routeSlot').click();assert.equal(run('state.editor.points.length'),5);
 paste('LCR1.pier.bad');assert.equal(run('state.editor.points.length'),5);
 paste('Last Car Running · Mall · Route A · 0:43.10 · '+code);id('routeRace').click();
 assert.equal(run('state.sprint.custom.code'),code);assert.equal(run('state.sprint.ghost'),null);
 const old=run('JSON.stringify(career.sprints)');
 run('while(state.sprint.gate){const {x,y,deck}=state.sprint.gate;Object.assign(state.cars[0],{x,y,deck});Sprint.tick(state);}finishSprint(state.sprint)');
 assert.equal(run('mode'),'ended');assert.equal(run('JSON.stringify(career.sprints)'),old);
 assert.equal(id('nextSprint').hidden,true);
 id('again').click();assert.equal(run('state.sprint.custom.code'),code);assert.ok(run('state.sprint.ghost'));
 key('r');assert.equal(run('state.sprint.custom.code'),code);
 id('pause').click();id('back').click();open();
 const other=build();other.editor.points[0][0]-=30;
 const replacement=Routes.encode('mall',other.editor.points);
 paste(replacement);id('routeRace').click();
 assert.equal(run('mode'),'map');assert.match(id('routeRace').textContent,/Replace/);
 assert.equal(JSON.parse(storage.get('lcr-route-v1-mall-0')).code,code);
 id('routeRace').click();assert.equal(run('state.sprint.custom.code'),replacement);assert.equal(run('state.sprint.best'),null);
});

test('gamepad can place, undo, change slots and race a completed route without consuming a held action twice',()=>{
 const pad={index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const {id,go,run}=setup({pad,render:true});
 const tap=i=>{pad.buttons[i]={pressed:true,value:1};go(3);pad.buttons[i]={pressed:false,value:0};go(2);};
 go();id('explore').click();go();
 tap(8);tap(3);assert.equal(run('state.editor.active'),true);
 run('state.cars[0].x=-860');tap(0);assert.equal(run('state.editor.points.length'),1);
 tap(1);assert.equal(run('state.editor.points.length'),0);
 tap(5);assert.equal(run('state.editor.slot'),1);
 const {code}=build();id('routeCode').value=code;id('routeImport').click();
 tap(2);assert.equal(run('state.sprint.custom.slot'),1);assert.equal(run('state.sprint.ticks'),0);
});
