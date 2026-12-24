// Optional Chrome integration pass, local files only. Invoke with
// node tools/arenas.cjs [dist/index.html] [screenshot folder]
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const [src='dist/index.html',out]=process.argv.slice(2);
async function check(browser,width,height){
 const phone=width<600||height<500;
 const page=await browser.newPage({viewport:{width,height},offline:true,isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});
 page.setDefaultTimeout(4500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request');});
 // Drive the game's ordinary frame callback in deterministic time.
 await page.addInitScript(()=>{
  // Count scenery uploads separately from animated geometry and the
  // resizable reflection target. No asset should first arrive mid-drive.
  window.uploads={geometry:0,textures:0};
  if(window.WebGL2RenderingContext){
   const proto=WebGL2RenderingContext.prototype;
   const buffer=proto.bufferData,texture=proto.texImage2D;
   proto.bufferData=function(...args){
    if(args[2]===this.STATIC_DRAW)uploads.geometry++;
    return buffer.apply(this,args);
   };
   proto.texImage2D=function(...args){
    if(args.length===6)uploads.textures++;
    return texture.apply(this,args);
   };
  }
  window.requestAnimationFrame=fn=>window.nextFrame=fn;
  window.framesRun=0;
  window.advance=(n=1)=>{while(n--)window.nextFrame(++window.framesRun*1000/60);};
  window.buttons=Array.from({length:16},()=>({value:0,pressed:false}));
  Object.defineProperty(navigator,'getGamepads',{value:()=>window.padOn?[{axes:[0,0],buttons}]:[]});
 });
 const snap=async label=>{if(out)await page.screenshot({path:path.join(out,label+'-'+width+'x'+height+'.png')});};
 const go=(n=2)=>page.evaluate(n=>advance(n),n);
 const press=async key=>{await page.keyboard.press(key);await go();};
 const click=async sel=>{if(phone)await page.tap(sel);else await page.click(sel);await go();};
 const validate=async selectors=>{
  const bad=await page.evaluate(selectors=>selectors.filter(sel=>{
   const el=document.querySelector(sel),r=el.getBoundingClientRect();
   const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return r.width<6||r.height<6||r.left<-.5||r.right>innerWidth+1||r.bottom>innerHeight+1||r.top<-.5||!el.contains(center);
  }),selectors);
  assert.deepEqual(bad,[],'Hidden or blocked at '+width+'×'+height+' '+bad.join(', '));
 };
 const gamepad=async index=>page.evaluate(index=>{
  window.padOn=true;buttons[index]={value:1,pressed:true};advance();
  buttons[index]={value:0,pressed:false};advance();
 },index);
 try{
  await page.goto(pathToFileURL(path.resolve(src)).href);
  const counts=()=>page.evaluate(()=>window.uploads);
  const initial=await counts();
  await go();
  if(await page.isVisible('#road')){
   assert.ok(initial.geometry&&initial.textures,'garage must load scenery before the first frame');
   assert.deepEqual(await counts(),initial);
  }
  await click('#settingsOpen');
  assert.equal(await page.getAttribute('#sizeButton','aria-pressed'),'true');
  await click('#settingsClose');
  assert.equal(await page.evaluate(()=>Object.keys(LCRMeshes).length),24);
  await snap('garage');
  await click('#fossilArena');
  const selected=await counts();
  if(await page.isVisible('#road')){
   assert.ok(selected.geometry>initial.geometry&&selected.textures>initial.textures,'preload on arena selection');
  }
  await click('#moreModes');await click('#explore');
  assert.deepEqual(await page.evaluate(()=>[state.full,state.explore,state.cars.length,!!intro]),[true,true,1,false]);
  await validate(['#pause','#openMap']);
  await page.keyboard.down('w');await go(59);await page.keyboard.up('w');
  assert.ok(await page.evaluate(()=>state.cars[0].x>state.starts[0][0][0]+155));
  await snap('park');
  await click('#openMap');
  const paused=await page.evaluate(()=>state.time);
  assert.equal(await page.evaluate(()=>mode),'map');
  assert.equal(await page.isVisible('#mapHunt'),false);
  await snap('chart');
  await validate(['#mapRoute']);
  await click('#mapRoute');
  assert.ok(await page.evaluate(()=>atlas.view(state).target.title==='Bone Run'&&atlas.view(state).path.length));
  await press('v');assert.equal(await page.evaluate(()=>atlas.view(state).target),null);
  await page.evaluate(()=>{
   const v=atlas.view(state),t=v.gates[0],canvas=$('chart'),r=canvas.getBoundingClientRect();
   canvas.dispatchEvent(new MouseEvent('click',{clientX:r.left+v.ox+t.x*v.k,clientY:r.top+v.oy+t.y*v.k}));
  });
  assert.ok(await page.evaluate(()=>atlas.view(state).target?.gate?.name==='NORTH BARN'&&$('mapStatus').textContent.includes('Railgun')));
  await validate(['#mapZoom','#mapClose','#mapKey [data-kind="weapon"]','#mapKey [data-kind="boost"]','#chart']);
  await click('#mapKey [data-kind="repair"]');await click('#mapZoom');
  assert.equal(await page.evaluate(()=>atlas.view(state).target.kind),'repair');
  assert.ok(await page.evaluate(()=>atlas.view(state).path.length>0));
  await snap('zoom');
  await click('#mapClear');await click('#mapZoom');await click('#chart');
  assert.ok(await page.evaluate(()=>!!atlas.view(state).target));
  assert.equal(await page.evaluate(()=>state.time),paused);
  await click('#mapClose');
  await press('c');assert.equal(await page.evaluate(()=>tactical),true);
  await snap('tactical');await press('c');
  await press('m');await press('ArrowRight');await press('Escape');
  assert.equal(await page.evaluate(()=>mode),'playing');
  assert.deepEqual(await counts(),selected,'no scenery uploads while exploring or switching cameras');
  await click('#pause');await click('#back');await click('#driveArena');await click('#start');
  await click('#radio');
  assert.equal(await page.evaluate(()=>state.mapName),'Dead Air Drive-In');
  await page.keyboard.down('w');await go(72);await page.keyboard.up('w');
  assert.equal(await page.evaluate(()=>W.equipped(state.cars[0])),'scatter');
  await press('q');assert.equal(await page.evaluate(()=>W.equipped(state.cars[0])),'standard');
  await gamepad(8);assert.equal(await page.evaluate(()=>mode),'map');
  await gamepad(10);assert.equal(await page.evaluate(()=>atlas.view(state).target.title),'Invasion');
  await gamepad(10);assert.equal(await page.evaluate(()=>atlas.view(state).target),null);
  await gamepad(15);assert.equal(await page.evaluate(()=>atlas.view(state).target.kind),'repair');
  await gamepad(1);assert.equal(await page.evaluate(()=>atlas.view(state).target),null);
  await gamepad(8);assert.equal(await page.evaluate(()=>mode),'playing');
  await gamepad(9);await gamepad(8);
  await gamepad(2);assert.equal(await page.evaluate(()=>$('explore').hidden),true);
  await page.evaluate(()=>{window.padOn=false;advance()});
  await click('#mallArena');await click('#start');
  assert.deepEqual(await page.evaluate(()=>[!!state.full,!!state.chapter,state.cars[0].x]),[false,false,170]);
  await click('#pause');await click('#back');await click('#settingsOpen');await click('#sizeButton');await click('#settingsClose');await click('#moreModes');await click('#circuit');
  assert.ok(await page.evaluate(()=>state.full&&state.chapter==='last-admission'));
  await press('Enter');
  // Inspect the actual retry flow after a knockout.
  await page.evaluate(()=>{W.damage(state,state.cars[0],1000);advance(2);});
  assert.equal(await page.evaluate(()=>mode),'ended');
  const beforeRetry=await counts();
  await click('#again');assert.ok(await page.evaluate(()=>state.cars[0].x===state.starts[1][0][0]));
  assert.deepEqual(await counts(),beforeRetry,'retry uses the same scenery');
  await click('#radio');
  for(const next of ['dead-air','lost-property','meltdown']){
   await page.evaluate(()=>{for(const c of state.cars.slice(1))W.damage(state,c,500);advance(2);});
   await click('#again');
   assert.deepEqual(await page.evaluate(()=>[state.full,state.chapter,round]),[true,next,0]);
   await click('#radio');
  }
  const loaded=await counts();
  await press('v');assert.equal(await page.evaluate(()=>atlas.view(state).target),null);
  await press('h');
  assert.ok(await page.evaluate(()=>atlas.view(state).target?.id>0&&atlas.view(state).path.length>0));
  await snap('hunt');
  await gamepad(11);assert.equal(await page.evaluate(()=>atlas.view(state).target),null);
  await press('m');await validate(['#mapHunt','#mapZoom','#mapClear','#mapClose','#chart',...await page.evaluate(()=>Array.from($('mapKey').children,b=>'[data-kind="'+b.dataset.kind+'"]'))]);
  await click('#mapHunt');
  assert.equal(await page.getAttribute('#mapHunt','aria-pressed'),'true');
  await snap('iron-map');
  await click('#mapClear');
  await page.evaluate(()=>{
   const v=atlas.view(state),target=state.cars[1],chart=$('chart'),r=chart.getBoundingClientRect();
   chart.dispatchEvent(new MouseEvent('click',{clientX:r.left+v.ox+target.x*v.k,clientY:r.top+v.oy+target.y*v.k}));
  });
  assert.equal(await page.evaluate(()=>atlas.view(state).target?.id),1);
  await click('#mapClose');
  await go(12);
  assert.deepEqual(await counts(),loaded,'no scenery uploads during a hunt');
  await gamepad(9);await gamepad(8);
  await gamepad(4);assert.ok(await page.evaluate(()=>intro>0));
  await gamepad(4);assert.deepEqual(await page.evaluate(()=>[intro,state.cars[0].boost,state.cars[0].energyCool]),[0,100,0]);
  await gamepad(4);assert.ok(await page.evaluate(()=>state.cars[0].energyCool>3&&$('costFreeze').textContent.endsWith('s')));
  await gamepad(9);await gamepad(8);
  await gamepad(3);assert.ok(await page.evaluate(()=>state.explore&&state.cars[0].alt===0));
  assert.deepEqual(errors,[]);
  console.log('Passed',width+'x'+height,await page.evaluate(()=>document.querySelector('#road').hidden?'Canvas':'WebGL'));
 }finally{await page.close();}
}
(async()=>{
 if(out)fs.mkdirSync(out,{recursive:true});
 const b=await chromium.launch({channel:process.env.LCR_BROWSER||'chrome'});
 try{for(const [w,h] of [[1280,800],[360,740],[740,360],[320,568],[1024,768],[820,780]])await check(b,w,h);}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
