'use strict';
// Play through the three duels in isolated browser storage. Fast-forward the
// final hit so the test also covers controller/keyboard selection and retry.
const {chromium,webkit}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const engine=process.argv[2]==='webkit'?webkit:chromium;
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.LCR_WEBKIT}:{channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1200,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.argv[3]||'http://127.0.0.1:4199/');
  await page.waitForFunction(()=>typeof mode==='string'&&mode==='garage');
  assert.ok((await page.innerText('#masteryTask')).length>5);
  await page.click('#moreModes');await page.click('#bossRush');
  for(const kind of ['warden','surveyor','kiln']){
   await page.waitForFunction(k=>mode==='playing'&&state.cars[1].bossKind===k,kind);
   await page.keyboard.down('w');await page.waitForFunction(()=>state.time>.12);await page.keyboard.up('w');
   await page.evaluate(()=>{const c=state.cars[1];W.damage(state,c,c.hp+1);});
   if(kind!=='kiln'){
    await page.waitForFunction(()=>mode==='perk'&&last>perkReady);
    await page.click('#perk0');
   }
  }
  await page.waitForSelector('#endTitle:visible');
  assert.equal(await page.innerText('#endTitle').then(s=>s.toLowerCase()),'boss rush clear');
  await page.click('#again');assert.equal(await page.evaluate(()=>state.cars[1].bossKind),'warden');
  await page.click('#pause');await page.click('#back');
  await page.reload();await page.waitForFunction(()=>typeof mode==='string'&&mode==='garage');
  assert.equal(await page.evaluate(()=>career.rushBest),3);assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'Boss Rush, upgrades, retry, garage, saved clear');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
