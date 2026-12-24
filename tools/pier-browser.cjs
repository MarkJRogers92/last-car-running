'use strict';
// A real browser exercises the same cached site as a player. Pass an optional
// screenshot directory as the third argument to inspect the garage and wheel.
const {chromium,webkit}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const engine=process.argv[2]==='webkit'?webkit:chromium;
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.LCR_WEBKIT}:{channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:840}});
  page.setDefaultTimeout(60000);
  const errors=[],dir=process.argv[4];
  const shot=async label=>{if(dir)await page.screenshot({path:dir+'/'+engine.name()+'-'+label+'.jpg',quality:84});};
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  await page.goto(process.argv[3]||'http://127.0.0.1:4200/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>typeof mode==='string'&&mode==='garage');
  assert.match(await page.innerText('.top'),/BUILD 63/);
  assert.equal(await page.locator('#garage .vehicle').count(),8);
  await page.click('#pierArena');
  await page.click('#garage [data-car="6"]');
  await page.waitForFunction(()=>state.arena==='pier'&&state.cars[0].type===6&&!!window.LCRCars?.[6]);
  assert.match(await page.innerText('#masteryTask'),/Riptide/);
  await shot('pier');
  console.log(engine.name(),'garage',await page.evaluate(()=>({map:state.mapName,webgl:!document.querySelector('#road').hidden,car:state.cars[0].spec.name})));
  await page.click('#start');await page.keyboard.down('e');
  await page.waitForFunction(()=>state.cars[0].alt>0);await page.keyboard.up('e');
  await page.evaluate(()=>{state.shows.next=0;});
  await page.waitForFunction(()=>state.show?.kind==='wheel'&&state.show.at>state.time);
  await shot('warn');
  await page.waitForFunction(()=>state.show?.kind==='wheel'&&state.show.d>340);
  await shot('wheel');
  await page.click('#pause');await page.click('#back');
  await page.click('#garage [data-car="7"]');await page.click('#modesOpen');await page.click('#explore');
  await page.waitForFunction(()=>state.explore&&state.cars[0].type===7&&state.arena==='pier');
  await page.keyboard.down('e');await page.waitForFunction(()=>state.fires.length>0);await page.keyboard.up('e');
  await shot('crossfire');
  await page.keyboard.press('m');await page.waitForFunction(()=>mode==='map');await shot('map');
  await page.keyboard.press('m');await page.click('#pause');await page.click('#back');
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.querySelector('#menu .card').scrollTop=0);
  await shot('phone');await page.click('#pierArena');await shot('phone2');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'both cars and specials, warning, moving wheel, Explore, map, phone layout');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
