'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../dist/roadgl.js'),'utf8');
function road(){
 const canvas={addEventListener(){},getContext(){return null;}};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas,createElement:()=>canvas},dispatchEvent(){}};root.window=root;
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../dist/sky.js'),'utf8')+src,root);
 return root.LCRRoad;
}
test('reflection detail budget only tightens for gameplay pressure',()=>{
 const budget=road().reflectionBudget;
 assert.equal(budget(),2820);
 assert.equal(budget(0),2820);
 assert.equal(budget(1),2190);
 assert.equal(budget(2),1560);
 assert.equal(budget(9),1560);
 assert.equal(budget(-1),2820);
 assert.equal(budget(NaN),2820);
 assert.equal(budget(2,true),2820,'photo views keep their full reflection distance');
});
test('pressure fade culls only distant reflected buildings, props and particles',()=>{
 assert.match(src,/function sceneryPass\(lights,reflected=false\)/);
 assert.match(src,/reflected&&q\.box\.beyondMirror/);
 assert.match(src,/q\.beyondMirror=view\.pressure>0&&nearSq>\(view\.reflectionReach\+160\)\*\*2/);
 assert.match(src,/float reflectionFade=flip<0\.\&\&wide\&\&reflectionReach<2820\.\?/);
 assert.match(src,/uniform float flip,hdr,smoothed,finishKind,reflectionReach/);
 assert.match(src,/uniform float flip,reflectionReach/);
 assert.match(src,/float reflectionFade=flip<0\.\&\&reflectionReach<2820\.\?1\.-smoothstep\(reflectionReach-160\.,reflectionReach\+160\.,far\)/);
 assert.match(src,/float reflectionFade=flip<0\.\&\&reflectionReach<2820\.\?1\.-smoothstep\(reflectionReach-160\.,reflectionReach\+160\.,rangeXY\)/);
 assert.match(src,/fire\*=reflectionFade/);
 assert.match(src,/if\(flip<0\.\&\&far>reflectionReach\+160\.\)gl_Position=/);
 assert.match(src,/sceneryPass\(false,true\)/);
 assert.match(src,/setReflectionReach\(view\.reflectionReach\)/);
 assert.match(src,/gl\.uniform1f\(scene\.flip,1\);sceneryPass\(false\)/,'direct view always draws all visible ranges');
});
test('the reflection budget does not resize targets or soften direct views',()=>{
 const size=src.slice(src.indexOf(' function size('),src.indexOf(' // Keep the opaque and translucent geometry'));
 assert.match(size,/smallW=Math\.ceil\(w\/3\);smallH=Math\.ceil\(h\/3\)/);
 assert.doesNotMatch(size,/pressure|reflectionReach/);
 const draw=src.slice(src.indexOf(' function begin({'),src.indexOf(' function face('));
 assert.ok(draw.indexOf('pace(dt);')<draw.indexOf('if(!smallW||'),'existing buffer sizing still follows the frame pacer');
 assert.match(draw,/photo\?0:Math\.max\(0,Math\.min\(2/);
});
