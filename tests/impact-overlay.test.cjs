const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync(require.resolve('../dist/game.js'),'utf8');
const fragment=script.slice(script.indexOf('function drawImpactOverlay('));
const draw=vm.runInNewContext(fragment+'; drawImpactOverlay');
function capture(w,h,feedback,t=1,reduce=false){
 const marks=[],calls=[];
 let path=[];
 const g={globalAlpha:1,save(){calls.push('save')},restore(){calls.push('restore')},beginPath(){path=[]},moveTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));path.push(['M',x,y]);},lineTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y));path.push(['L',x,y]);},stroke(){marks.push({path:[...path],alpha:this.globalAlpha,ink:this.strokeStyle})}};
 draw(g,w,h,feedback,t,reduce);return {marks,calls};
}
test('extension has no effect when empty, expired, or passed invalid bearings',()=>{
 assert.deepEqual(capture(900,500,{}),{marks:[],calls:[]});
 assert.equal(capture(900,500,{out:{until:1,kind:'shot'},in:{until:2,angle:NaN}}).marks.length,0);
});
test('direction pointer matches all cardinal bearings on both desktop and phone',()=>{
 for(const [w,h] of [[900,500],[380,720]]){
  for(const [angle,x,y] of [[0,w*.5,Math.min(70,h*.28)],[Math.PI/2,w-18,h*.52],[Math.PI,w*.5,h-18],[-Math.PI/2,18,h*.52]]){
   const {marks}=capture(w,h,{in:{until:2,angle}});
   const tip=marks[0].path[1];
   assert.ok(Math.abs(tip[1]-x)<.01&&Math.abs(tip[2]-y)<.01,JSON.stringify(tip));
  }
 }
});
test('regular hits, rams, and KO use different path geometry independent of color',()=>{
 const aim={x:290,y:150};const hit=kind=>capture(558,440,{out:{until:2,...kind},aim}).marks[0].path;
 assert.equal(hit({kind:'shot'}).length,8);
 assert.equal(hit({kind:'ram'}).length,6);
 assert.equal(hit({kind:'shot',ko:true}).length,20);
 assert.ok(hit({kind:'shot'}).every(([,x,y])=>Math.abs(x-290)<20&&Math.abs(y-150)<20));
});
test('reduced motion stays steady through the end and context always restores',()=>{
 const data={out:{until:1.02,kind:'ram'},in:{until:1.08,kind:'ram',angle:Math.PI*.47}};
 const a=capture(900,500,data,1,true),b=capture(900,500,data,1,false);
 assert.deepEqual(a.calls,['save','restore']);
 assert.ok(a.marks.every(m=>m.alpha===1));
 assert.ok(b.marks.some(m=>m.alpha<1));
 assert.deepEqual(b.marks.map(m=>m.path),a.marks.map(m=>m.path));
});
