'use strict';
// Optional local browser regression pass. Uses disposable profiles, never the user's clipboard.
const {chromium,webkit}=require('playwright-core');
const path=require('node:path'),http=require('node:http'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist');
const types={js:'application/javascript',html:'text/html',webp:'image/webp',png:'image/png',css:'text/css',mp3:'audio/mpeg',woff2:'font/woff2',webmanifest:'application/manifest+json'};
const server=http.createServer((req,res)=>{
 let file=req.url.split('?')[0];
 if(file==='/seed'){res.setHeader('Content-Type','text/html');return res.end('<title>Other game</title>');}
 if(file==='/game/')file+='index.html';
 // The installed shell also includes driver portraits, radio, Signal and Night Shift.
 if(!/^\/game\/(?:[\w-]+\/)*[\w-]+\.[a-z0-9]+$/.test(file)){res.writeHead(404);return res.end();}
 const data=path.join(root,file.slice(6));
 if(!fs.existsSync(data)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',types[file.split('.').pop()]||'application/octet-stream');
 res.setHeader('Cache-Control','no-store');
 fs.createReadStream(data).pipe(res);
});
const errors=[];
async function open(browser,origin,touch=false){
 const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1366,height:768},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,reducedMotion:'reduce'});
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{async writeText(t){window.copied=t;}}});
 });
 if(!touch&&browser.browserType()===chromium){
  await page.goto(origin+'/seed');
  await page.evaluate(async()=>{await caches.open('another-game-v1');await caches.open('lcr-v51');});
 }
 await page.goto(origin+'/game/');
 await page.waitForFunction(()=>typeof mode==='string'&&mode==='garage');
 return page;
}
async function desktop(browser,origin){
 const p=await open(browser,origin);
 try{
  for(const looks of [false,true]){
   if(looks)await p.click('#looksOpen');
   const before=await p.evaluate(()=>garageOrbit);
   await p.mouse.move(1080,360);await p.mouse.down();await p.mouse.move(845,360,{steps:5});await p.mouse.up();
   assert.ok(Math.abs(await p.evaluate(()=>garageOrbit)-before)>1);
   if(looks)await p.click('#looksClose');
  }
  const selected=await p.evaluate(()=>dailyPlan().arena===0?'fossil':'mall');
  await p.click('#'+selected+'Arena');
  await p.click('#settingsOpen');await p.click('#skillButton');await p.click('#sizeButton');await p.click('#mutGlass');await p.click('#settingsClose');
  await p.click('#dailyRun');
  assert.deepEqual(await p.evaluate(()=>[state.full,state.skill,!!state.mutators,!!state.shows]),[true,'normal',false,true]);
  await p.click('#pause');await p.click('#back');
  assert.deepEqual(await p.evaluate(()=>[arenaMeta().id,$('arenaName').textContent===arenaMeta().name,full,prefs.skill]),[selected,true,false,'hard']);
  await p.click('#start');assert.equal(await p.evaluate(()=>state.arena||'mall'),selected);
  await p.click('#pause');await p.click('#back');
  await p.click('#onslaught');await p.evaluate(()=>{state.cars[0].hp=0;});
  await p.click('#copySummary');await p.waitForSelector('#copyStatus:visible');
  assert.match(await p.evaluate(()=>window.copied),/Onslaught .* Hard .* Compact/);
  await p.click('#again');
  assert.deepEqual(await p.evaluate(()=>[state.onslaught,state.wave,!!state.full]),[true,1,false]);
  await p.click('#pause');assert.equal(await p.isVisible('#copySummary'),false);
  console.log('PASS garage drag, Daily return, rematch, summary');
  if(browser.browserType()===chromium){
   await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
   const keys=await p.evaluate(()=>caches.keys());
   assert.ok(keys.includes('another-game-v1')&&!keys.includes('lcr-v51'));
   const ctx=p.context(),offline=await ctx.newPage();
   const session=await ctx.newCDPSession(offline);await session.send('Network.enable');
   await session.send('Network.setCacheDisabled',{cacheDisabled:true});
   await ctx.setOffline(true);
   for(const path of ['','index.html?from=home']){
    const r=await offline.goto(origin+'/game/'+path,{timeout:20000});
    assert.equal(r.fromServiceWorker(),true);
    assert.deepEqual(await offline.evaluate(async()=>{
     const art=await Promise.all(['drivers/frankie.webp?v=73','night/wheel.webp?v=77','signal/bus.webp?v=76'].map(url=>fetch(url)));
     return Promise.all(art.map(async r=>r.ok&&r.headers.get('Content-Type')==='image/webp'&&(await r.blob()).size>0));
    }),[true,true,true]);
    await offline.waitForFunction(()=>typeof mode==='string'&&mode==='garage',null,{timeout:15000});
    assert.deepEqual(await offline.evaluate(async()=>{
     const track=await fetch('audio/bgm.mp3?v=34',{headers:{Range:'bytes=0-1'}});
     return [state.cars.every(c=>window.LCRCars?.[c.type]),!!window.LCR3D,!!window.LCRArenas,track.status,(await track.arrayBuffer()).byteLength];
    }),[true,true,true,206,2]);
    await offline.click('#start');await offline.waitForFunction(()=>state.time>0);
   }
   console.log('PASS first-visit offline launches, audio byte range, cache isolation');
  }
 }finally{await p.context().close();}
}
async function mobile(browser,origin){
 const p=await open(browser,origin,true);
 try{
  const session=browser.browserType()===chromium?await p.context().newCDPSession(p):null;
  const send=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  if(session){
   await send('touchStart',[{id:1,x:285,y:175}]);
   for(const x of [257,224,189,148,109])await send('touchMove',[{id:1,x,y:175}]);
   await send('touchEnd',[]);
   assert.ok(Math.abs(await p.evaluate(()=>garageOrbit))>1);
  }
  await p.tap('#prevRide');
  assert.equal(await p.evaluate(()=>state.cars[0].type===W.GARAGE.length-1&&$('turnName').textContent===state.cars[0].spec.name),true);
  await p.tap('#fitHere');await p.tap('#looksPhoto');
  // On a fine display the preview is usually downsampled. Check the actual
  // scene pixels during the PNG repaint, then return to the preview budget.
  const photo=await p.evaluate(()=>{
   function size(capture){
    draw(0,capture);const q=window.LCRRoad?.quality();
    return [cv.width,cv.height,q?.width??cv.width,q?.height??cv.height];
   }
   return [size(false),size(true),size(false)];
  });
  assert.deepEqual(photo[1],[887,1920,887,1920]);assert.deepEqual(photo[0],photo[2]);
  await p.tap('#photoExit');await p.tap('#looksClose');await p.tap('#nextRide');
  assert.deepEqual(await p.evaluate(()=>[choice,$('menu').scrollTop]),[0,0]);
  await p.setViewportSize({width:568,height:320});
  await p.evaluate(()=>drivers.ticket(0));
  assert.ok(await p.evaluate(()=>{
   const list=$('garage').getBoundingClientRect(),ticket=$('rematchTicket').getBoundingClientRect(),driver=$('meetDriver').getBoundingClientRect();
   return list.bottom<=innerHeight&&ticket.right<driver.left&&ticket.top<driver.bottom&&ticket.width>0;
  }),'short landscape screens leave the roster in view and the ticket beside the driver');
  await p.tap('#settingsOpen');await p.tap('#steerToggle');await p.tap('#settingsClose');await p.tap('#start');
  await p.waitForFunction(()=>mode==='playing'&&!holdUntil);
  for(const [width,height] of [[390,844],[360,740],[568,320],[667,375],[740,360],[844,390]]){
   await p.setViewportSize({width,height});
   await p.waitForFunction(w=>window.innerWidth===w,width);
   const pts=await p.evaluate(()=>{
    const actions=document.getElementById('tactics').getBoundingClientRect(),radar=document.getElementById('openMap').getBoundingClientRect();
    if(actions.right>radar.left&&actions.bottom>radar.top)throw Error('Actions overlap the map');
    const controls=[document.getElementById('steerPad'),...document.querySelectorAll('#touch button:not([hidden])')];
    return controls.map(el=>{
     const r=el.getBoundingClientRect(),x=r.x+r.width*(el.id==='steerPad'?.84:.5),y=r.y+r.height/2;
     const hits=el.contains(document.elementFromPoint(x,y));
     const overlaps=controls.some(b=>{if(el===b)return false;const t=b.getBoundingClientRect();return r.left<t.right&&r.right>t.left&&r.top<t.bottom&&r.bottom>t.top;});
     return {x,y,key:el.id||el.dataset.input,ok:hits&&!overlaps&&r.width>=44&&r.height>=44&&el.scrollWidth<=el.clientWidth};
    });
   });
   assert.ok(pts.every(p=>p.ok),JSON.stringify({width,pts}));
   if(session){
    await send('touchStart',['steerPad','drift','fire'].map((k,id)=>{const {x,y}=pts.find(t=>t.key===k);return {x,y,id};}));
    assert.equal(await p.evaluate(()=>{const a=input();return a.steer>.5&&a.drift&&a.fire;}),true);
    await send('touchEnd',[]);assert.equal(await p.evaluate(()=>input().steer),0);
   }
  }
  // Simulate the reserved display edges missing from headless phone screens.
  await p.evaluate(()=>{
   const style=document.documentElement.style;
   style.setProperty('--edge-l','47px');style.setProperty('--edge-r','47px');style.setProperty('--edge-b','21px');
  });
  await p.waitForFunction(()=>radarInset===47);
  assert.ok(await p.evaluate(()=>{
   const radar=$('openMap').getBoundingClientRect();
   return cv.clientWidth===innerWidth&&radar.right===innerWidth-47-9&&
    [...document.querySelectorAll('#pause,#tactics button,#arsenal,#touch button')].every(b=>{
     const r=b.getBoundingClientRect();
     return !r.width||r.left>=47&&r.right<=innerWidth-47&&r.bottom<=innerHeight-21;
    });
  }),'landscape controls clear both cutouts and the home indicator while the road fills the width');
  await p.tap('#openMap');await p.waitForFunction(()=>mode==='map');
  assert.ok(await p.evaluate(()=>{
   const chart=$('chart'),r=chart.getBoundingClientRect(),dpi=Math.min(devicePixelRatio,2);
   const head=document.querySelector('.mapHead').getBoundingClientRect(),foot=document.querySelector('.mapFoot').getBoundingClientRect();
   return Math.abs(chart.height-r.height*dpi)<=1&&Math.abs(chart.width-r.width*dpi)<=1&&
    r.top>=head.bottom-.5&&r.bottom<=foot.top+.5&&
    [...document.querySelectorAll('#mapKey button:enabled,#mapClose')].every(b=>{
     const box=b.getBoundingClientRect();
     return b.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
    });
  }),'the map fits between its controls and the pickup list leaves Resume clear');
  const pickup=p.locator('#mapKey button:visible:enabled').first();
  await pickup.tap();assert.equal(await pickup.getAttribute('aria-pressed'),'true');
  await p.tap('#mapClose');await p.waitForFunction(()=>mode==='playing');
  await p.tap('#pause');await p.waitForFunction(()=>mode==='paused');
  await p.evaluate(()=>{for(const edge of ['l','r','b'])document.documentElement.style.removeProperty('--edge-'+edge);});
  await p.setViewportSize({width:568,height:320});await p.waitForFunction(()=>innerWidth===568);
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#pauseTools button:not([hidden]),#again,#back')].every(b=>{
   const r=b.getBoundingClientRect();
   return r.top>=0&&r.bottom<=innerHeight&&b.scrollWidth<=b.clientWidth+1&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  })),'the pause actions and both exits fit the shortest landscape phone');
  await p.tap('#again');await p.waitForFunction(()=>mode==='playing');
  console.log('PASS garage picker, native photo, ticket, safe areas, map, pause and mobile controls across six viewports'+(session?', touch rotation and simultaneous steering + drift + fire':''));
 }finally{await p.context().close();}
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const engine=process.argv[2]==='webkit'?webkit:chromium;
  const b=await engine.launch(engine===webkit?{executablePath:process.env.LCR_WEBKIT}:{channel:process.env.LCR_BROWSER||'chrome',args:['--enable-unsafe-swiftshader']});
  try{
   console.log(engine.name(),b.version());
   await desktop(b,origin);await mobile(b,origin);assert.deepEqual(errors,[]);
  }finally{await b.close();}
 }finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
