// Optional browser pass. Only opens local game files in a fresh profile.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const [dir='dist',out='playtest']=process.argv.slice(2);
async function check(){
 const browser=await chromium.launch({channel:process.env.LCR_BROWSER||undefined});
 try{
  fs.mkdirSync(out,{recursive:true});
  for(const width of [1280,360]){
   const phone=width===360;
   const page=await browser.newPage({viewport:{width,height:phone?740:800},hasTouch:phone,reducedMotion:'reduce',offline:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(pathToFileURL(path.resolve(dir,'index.html')).href);
   const click=selector=>phone?page.tap(selector):page.click(selector);
   // Preserve the fixed compact Surveyor encounter and its exact gate.
   await click('#settingsOpen');
   if(await page.locator('#sizeButton[aria-pressed="true"]').count())await click('#sizeButton');
   await click('#settingsClose');
   await click('#fossilArena');await click('#fossilRival');await click('#start');
   const shot=name=>page.screenshot({path:path.join(out,name+'-'+width+'.png')});
   await shot('radio');assert.ok(await page.isVisible('#radio'));
   if(phone){
    await click('#radio');await click('#cruise');
    const cdp=await page.context().newCDPSession(page);
    const points=await page.locator('[data-input="fire"],[data-input="boost"]').evaluateAll(buttons=>buttons.map((b,id)=>{const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,id};}));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
   }else for(const k of ['Enter','w','Shift','Space'])await page.keyboard.down(k);
   await page.waitForFunction(()=>state.cars[1].windup&&state.cars[0].cool>0);
   await shot('turn');
   await page.waitForFunction(()=>state.cars[1].alt>0&&state.props.find(p=>p.kind==='gate').broken);
   await click('#pause');const time=await page.evaluate(()=>state.time);
   await shot('pause');assert.equal(time,await page.evaluate(()=>state.time));
   await click('#again');await page.waitForFunction(()=>mode==='ended',{},{timeout:90000});
   await shot('outcome');assert.ok(await page.isVisible('#recap'));
   assert.deepEqual(errors,[]);console.log(browser.version(),width,await page.innerText('#endTitle'));
   await page.close();
  }
 }finally{await browser.close();}
}
check().catch(e=>{console.error(e.message.split('\n').filter(x=>!x.includes('--')).slice(0,12).join('\n'));process.exitCode=1;});
