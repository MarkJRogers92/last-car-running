'use strict';
// Run with Playwright and a local copy of dist. The driver only steers and presses
// the pad buttons, so clock, collisions, checkpoints and saves run as in play.
const {chromium,webkit}=require('playwright-core'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
// Stop the server to exercise a real outage. WebKit's simulated offline
// switch can block the service worker itself on macOS.
const dist=path.join(__dirname,'../dist'),mime={'.js':'application/javascript','.html':'text/html','.css':'text/css','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const url=req.url.split('?')[0],file=path.join(dist,url==='/'?'index.html':url);
 if(!file.startsWith(dist+path.sep)||!mime[path.extname(file)]||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',mime[path.extname(file)]);res.end(fs.readFileSync(file));
});
// Hold a real download back, then give the renderer broken embedded images.
// A pending file must stop the match. A failed decode must allow the fallback.
async function checkCover(browser,url,errors){
 const page=await browser.newPage({serviceWorkers:'block'});
 page.on('pageerror',e=>errors.push(e.message));
 let pending;
 await page.route('**/effects.js*',route=>{pending=route;});
 await page.addInitScript(()=>{
  window.failedPictures=new Set();
  const {get,set}=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{get,set(value){
   for(const key of ['LCRMaterials','LCREffects','LCRPropModels','LCRYardModels']){
    const kit=window[key];
    if(!kit)continue;
    if(Object.values(kit).includes(value)||Object.values(kit.models||{}).some(m=>m.skin===value||m.far===value)){
     failedPictures.add(key);value='data:image/png;base64,AAAA';break;
    }
   }
   set.call(this,value);
  }});
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.click('#pierArena');await page.click('#start');
 await page.waitForFunction(()=>state.cars.every(c=>window.LCRCars?.[c.type])&&window.LCRMaterials&&window.LCRPropModels&&window.LCRYardModels&&holdUntil);
 await page.keyboard.press('m');
 assert.equal(await page.evaluate(()=>mode==='playing'&&!state.time&&!document.querySelector('#loading').hidden),true);
 await pending.continue();
 await page.waitForFunction(()=>!holdUntil&&state.time>.1,null,{timeout:15000});
 assert.equal(await page.evaluate(()=>failedPictures.size===4&&!LCRRoad.waiting(state)&&!document.querySelector('#road').hidden),true);
 await page.close();console.log('PASS pending file and broken material, effect and scenery images');
}
(async()=>{
 const engine=process.argv[2]==='webkit'?webkit:chromium;
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.LCR_WEBKIT}:{channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1110,height:720}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const errors=[],url='http://127.0.0.1:'+server.address().port+'/',dir=process.argv[3];
  const shot=async name=>{if(dir)await page.screenshot({path:dir+'/'+engine.name()+'-race-'+name+'.jpg',quality:91});};
  await checkCover(browser,url,errors);
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.click('#pierArena');await page.click('#moreModes');await page.click('#sprint');
  await page.waitForFunction(()=>state.sprint&&!holdUntil);
  await page.keyboard.press('m');await page.waitForFunction(()=>mode==='map');
  assert.equal(await page.isVisible('#mapKey'),false);
  await page.keyboard.press('m');await page.keyboard.press('Escape');
  await page.click('#restartSprint');await page.waitForFunction(()=>mode==='playing'&&!holdUntil);
  assert.equal(await page.evaluate(()=>state.time),0);
  console.log(engine.name(),await page.evaluate(()=>[state.mapName,state.sprint.gate.title,!document.getElementById('road').hidden]));
  await page.evaluate(()=>{
   const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
   const press=(i,on)=>{buttons[i].value=+on;buttons[i].pressed=on;};
   Object.defineProperty(navigator,'getGamepads',{value(){
    const g=state.sprint?.gate;
    if(mode!=='playing'||!g)return [];
    const p=state.cars[0],a=Math.atan2(g.y-p.y,g.x-p.x)-p.a;
    const err=Math.atan2(Math.sin(a),Math.cos(a)),d=Math.hypot(g.x-p.x,g.y-p.y),v=Math.hypot(p.vx,p.vy);
    const brake=!!g.turn&&d<Math.max(195,v*.7)&&v>215;
    press(0,true);press(1,Math.abs(err)<.17&&(d>365||!g.turn));press(6,brake);press(7,!brake);
    return [{buttons,axes:[Math.max(-1,Math.min(1,err*3.5)),0,0,0]}];
   }});
  });
  await page.waitForFunction(()=>state.sprint.splits.length>=2);await shot('pier');
  await page.waitForFunction(()=>state.sprint.splits.length>=3);await shot('coast');
  await page.waitForFunction(()=>mode==='ended');
  const record=await page.evaluate(()=>career.sprints.pier);
  assert.equal(record.splits.length,6);
  assert.equal(await page.locator('#splits li').count(),6);
  console.log('finish',record,await page.innerText('#endText'));await shot('finish');
  await page.click('#again');await page.waitForFunction(()=>state.sprint?.echo);
  await page.click('#pause');await page.click('#back');
  await page.waitForFunction(()=>!!navigator.serviceWorker?.controller);
  server.close();server.closeAllConnections();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.click('#pierArena');await page.keyboard.press('t');
  await page.waitForFunction(()=>state.sprint?.ghost&&!holdUntil);
  assert.deepEqual(await page.evaluate(()=>state.sprint.best),record);
  await page.keyboard.down('w');await page.waitForFunction(()=>state.sprint.ticks>125);
  await page.keyboard.up('w');await shot('echo');
  await page.click('#pause');await page.click('#back');
  await page.click('#start');await page.waitForFunction(()=>!holdUntil&&state.time>0);
  assert.equal(await page.evaluate(()=>!state.sprint&&state.cars.length===6),true);
  await page.keyboard.press('m');await page.waitForFunction(()=>mode==='map');
  assert.equal(await page.isVisible('#mapKey'),true);
  await page.click('[data-kind="repair"]');
  assert.equal(await page.evaluate(()=>atlas.view(state).target.kind),'repair');
  assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'drive, record, restart, offline ghost, normal match and map');
 }finally{if(server.listening)server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
