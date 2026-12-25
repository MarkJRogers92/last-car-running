'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,setup}=require('./game-harness.cjs');
function lane(size='full'){
 const s=W.create(0,'mall','classic',size);
 s.props=[];s.pickups=[];s.hazards=[];s.pads=[];s.nextDrop=Infinity;
 s.cars.length=2;
 for(const c of s.cars)Object.assign(c,{x:620+37*c.id,y:460,a:0,vx:0,vy:0,cool:10,alt:10});
 return s;
}
function ram(from,to,size='full'){
 const s=lane(size),[p,t]=s.cars;
 for(const [c,i] of [[p,from],[t,to]])Object.assign(c,{spec:W.GARAGE[i],type:i,hp:100,maxHp:100});
 p.vx=265;
 const preview=W.ramForecast(s,p,t);
 W.step(s,{},0);
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
 near(preview.dealt,100-t.hp);near(preview.taken,100-p.hp);
 // Momentum transfer uses the original masses even when armor damage differs.
 const impulse=280/(1/p.spec.mass+1/t.spec.mass);
 near(p.vx,265-impulse/p.spec.mass);near(t.vx,impulse/t.spec.mass);
 return preview.dealt;
}
test('rams keep their shove and even-weight damage, with a smaller heavy-on-light bonus',()=>{
 for(const size of ['full','compact']){
  const same=ram(0,0,size),isFull=size==='full';
  assert.ok(Math.abs(same-190*(isFull?.062:.09))<1e-6);
  for(const i of [1,5,10])for(const j of [0,3,7,9]){
   const heavy=ram(i,j,size),light=ram(j,i,size);
   const old=Math.pow(W.GARAGE[i].mass/W.GARAGE[j].mass,isFull?.44:1);
   assert.ok(heavy>same&&heavy<same*old);
   assert.ok(light<same&&light>same/old);
   if(isFull)assert.ok(heavy/same<1.27&&light/same>.79);
  }
 }
});
const tick=(s,n,input={})=>{for(let i=0;i<n;i++)W.step(s,input,1/60);};
test('Shield gets twelve seconds between activations. Other moves recover on their own clock',()=>{
 const s=lane(),p=s.cars[0];s.cars.length=1;
 tick(s,1,{shield:true});assert.equal(W.shieldWait(p),12);assert.equal(p.shield,2.3);
 p.shield=0; // Stripping the field does not refund its charge.
 tick(s,280);p.boost=100;
 assert.equal(p.energyCool,0);assert.ok(W.shieldWait(p)>7);
 tick(s,1,{shield:true,mine:true});assert.equal(s.mines.length,1);assert.equal(p.shield,0);
 tick(s,427);p.boost=100;p.frozen=1;
 tick(s,1,{shield:true});assert.ok(p.frozen>0);assert.equal(p.boost,100);
 tick(s,14,{shield:true});assert.ok(p.shield>2);assert.equal(p.frozen,0);
 assert.equal(s.events.filter(e=>e.type==='shield').length,2);
});
test('rivals cannot chain shields on a fresh lock, even with a full tank',()=>{
 for(const skill of ['easy','normal','hard']){
  const s=lane(),[p,t]=s.cars;s.skill=skill;p.cool=t.cool=100;
  const times=[];
  for(let i=0;i<770;i++){
   // Outside Freeze range, so a second energy move cannot delay the next shield.
   Object.assign(t,{x:1100,y:460,a:Math.PI,vx:0,vy:0,boost:100,alt:1});
   s.shots=[{x:650,y:460,vx:445,vy:0,z:0,life:1,owner:0,lock:1,kind:'seeker'}];
   tick(s,1);
   if(s.events.some(e=>e.type==='shield'&&e.car===1))times.push(s.time);
   s.events.length=0;
  }
  assert.equal(times.length,2,skill);assert.ok(times[1]-times[0]>=12-1e-6,skill);
 }
});
test('shield timer stays visible after shared recharge and never offers a false thaw',()=>{
 const q=setup();q.go();q.id('start').click();q.run('skipIntro();Object.assign(state.cars[0],{boost:100,frozen:2,shieldCool:7.6})');q.go(3);
 const btn=q.id('actShield');
 assert.equal(btn.attrs['data-ready'],'false');assert.equal(btn.attrs['data-shared'],'false');
 assert.match(q.id('costShield').textContent,/7\.\ds/);
 assert.doesNotMatch(q.id('tell').textContent,/SHIELD/);assert.doesNotMatch(q.id('statusBadge').textContent,/SHIELD/);
 q.run('state.cars[0].shieldCool=0');q.go(2);
 assert.equal(btn.attrs['data-ready'],'true');assert.equal(btn.attrs['data-urgent'],'true');
 assert.match(q.id('tell').textContent,/SHIELD/);
});
test('Nova still detonates early without refreshing the shield or resetting its longer clock',()=>{
 const s=lane(),p=s.cars[0];s.cars.length=1;s.perks={nova:1,shell:2};
 tick(s,1,{shield:true});assert.equal(p.shield,5.3);assert.ok(!W.canPopShield(s,p));
 tick(s,24);assert.ok(W.canPopShield(s,p));tick(s,1,{shield:true});
 assert.equal(p.shield,0);assert.ok(W.shieldWait(p)>11);
 assert.equal(s.events.filter(e=>e.type==='nova').length,1);
});
