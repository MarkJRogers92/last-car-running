const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const W=require('../dist/world.js');
const source=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');

test('freight and dispatch use distinct visual landmarks only on the outer loading wing',()=>{
 const scripts=vm.createContext({window:{}});
 vm.runInContext(source,scripts);
 const labels=[];
 const g=new Proxy({},{get:(o,k)=>{
  if(k==='fillText')return t=>labels.push(t);
  if(k==='lineTo'||k==='moveTo')return (x,y)=>assert.ok(Number.isFinite(x)&&Number.isFinite(y));
  if(String(k).startsWith('create'))return ()=>({addColorStop(){}});
  return ()=>{};
 }});
 function approach(x,y,a,w,h){
  const s=W.create();Object.assign(s.cars[0],{x,y,a});const before=JSON.stringify(s);
  labels.length=0;scripts.window.LCR3D.draw(g,s,{w,h,dt:1/60,mode:'playing'});
  assert.equal(JSON.stringify(s),before);return labels.slice();
 }
 assert.ok(approach(1250,272,Math.PI,1280,720).includes('FREIGHT 02'));
 assert.ok(approach(1260,655,Math.PI,400,730).includes('DISPATCH 03'));
 assert.ok(!approach(1050,272,0,1280,720).some(t=>/FREIGHT|DISPATCH/.test(t)));
});
