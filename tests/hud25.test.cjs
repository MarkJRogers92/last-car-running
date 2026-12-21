const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const js=fs.readFileSync(require.resolve('../dist/game.js'),'utf8'),html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8'),W=require('../dist/world.js');
test('inventory has every selectable slot and accessible controls',()=>{
 for(const [i,key] of W.rack.entries()){
  assert.ok(html.includes('data-slot="'+key+'"'));
  assert.ok(html.includes('id="slot'+i+'"'));
 }
 assert.match(html,/aria-controls="inventoryPanel"/);
 const c={ammo:0,seeker:3,scatter:0,napalm:0,mortar:0,rail:0,equipped:'standard'};
 assert.equal(W.selectWeapon(c,'seeker'),true);assert.equal(W.equipped(c),'seeker');
 assert.equal(W.selectWeapon(c,'rail'),false);assert.equal(W.selectWeapon(c,'invalid'),false);
 assert.equal(W.selectWeapon(c,'standard'),true);
});
test('rear camera renders live geometry, clips near plane and throttles updates',()=>{
 const snippet=js.slice(js.indexOf('function drawRearView('),js.indexOf('// A newly acquired weapon'));
 let calls=0,points=[];
 const m={createLinearGradient(){calls++;return {addColorStop(){}}},fillRect(){},beginPath(){},closePath(){},fill(){},
 moveTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));points.push([x,y])},lineTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));points.push([x,y])}};
 const state={time:0,cars:[{id:0,x:0,y:0,a:0},{id:1,x:-100,y:10,a:0,hp:20,spec:{color:'#f00',accent:'#fff'}}],props:[{x:-60,y:-20,w:30,h:40,kind:'wall'}],roads:[{width:50,pts:[-500,0,500,0]}]};
 const context=vm.createContext({rearView:{hidden:false},$:()=>({getContext:()=>m}),mirrorAt:-1,mirrorState:null,mirrorContext:null,Math});
 vm.runInContext(snippet,context);
 context.s=state;vm.runInContext('drawRearView(s)',context);assert.equal(calls,1);assert.ok(points.length>10);
 state.time=.02;vm.runInContext('drawRearView(s)',context);assert.equal(calls,1);
 state.time=.2;vm.runInContext('drawRearView(s)',context);assert.equal(calls,2);
 context.rearView.hidden=true;state.time=.4;vm.runInContext('drawRearView(s)',context);assert.equal(calls,2);
});
test('damage markers preserve independent directions and expire',()=>{
 const snippet=js.slice(js.indexOf('function drawDamageEdges('),js.indexOf('// Screen-space cue only.'));
 const marks=[];let p=[];
 const g={save(){},restore(){},beginPath(){p=[]},moveTo(x,y){p.push([x,y])},lineTo(x,y){p.push([x,y])},stroke(){marks.push([...p])}};
 const draw=vm.runInNewContext(snippet+';drawDamageEdges');
 draw(g,900,500,[{bearing:0,until:2},{bearing:Math.PI/2,until:2},{bearing:Math.PI,until:.9}],0,1,false);
 assert.equal(marks.length,4);assert.ok(marks[0][0][1]===74);assert.ok(marks[2][0][0]===890);
});
