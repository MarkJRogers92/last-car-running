'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),W=require('../dist/world.js');
const source=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');

// Exercise the vehicle pass in isolation so the arena cannot hide invalid
// geometry, leaked paint settings, or a missing plate on one chassis.
function renderModels(){
 const root={Wreck:W};
 vm.runInNewContext(source.replace('root.LCR3D={draw};',`
  root.LCR3D={draw};
  root.vehicle=(driver,eye,renderer)=>{
   cam=eye;R=[0,1];gpu=renderer;fullMap=true;
   chassis.set(driver,{lean:.08,pitch:.06,bob:.12,spin:.42,brakes:true});
   model(driver,1,[],false,true,false,true);
  };`),{window:root});
 return root.vehicle;
}

test('all eight cars keep glass, tires and plates attached through changes in pose and damage',()=>{
 const render=renderModels(),plates=new Set();
 for(let i=0;i<W.GARAGE.length;i++){
  const c=W.create(i,'suburbs','explore','full').cars[0];
  Object.assign(c,{x:0,y:0,z:185,grade:.12,a:0});
  for(const fraction of [1,.56,.21,0]){
   c.hp=c.maxHp*fraction;
   c.rail=2;c.equipped='rail';
   const snapshot=JSON.stringify(c),materials=new Set();
   let finish=1,plate=null;
   function check(points){
    assert.ok(points.length>=3&&points.every(p=>p.length===3&&p.every(Number.isFinite)),c.spec.name);
   }
   const renderer={
    body(on,kind=1){finish=on?kind:0;},
    face(points){check(points);materials.add(finish);},
    panel(points,id){check(points);plate=id;},
    halo(p){assert.ok(p.every(Number.isFinite));},add:check
   };
   for(const x of [-125,125]){
    render(c,{x,y:x*.6,z:241},renderer);
    assert.equal(finish,1,'material restored for the next car');
   }
   assert.equal(JSON.stringify(c),snapshot);
   assert.ok(materials.has(6)&&materials.has(7));
   assert.equal(plate,fraction?i:null);
   if(fraction)plates.add(plate);
  }
 }
 assert.equal(plates.size,W.GARAGE.length);
});
