'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=path.resolve(__dirname,'../dist');
const W=require(path.join(dist,'world.js'));
const A=require(path.join(dist,'arenas.js'));
const Shows=require(path.join(dist,'shows.js'));
const source=f=>fs.readFileSync(path.join(dist,f),'utf8');

function mpSetup({search='',saved={},sessionSaved={},net=null,render=true,audio=null,focus=true,page=null}={}){
 const els=new Map(),storage=new Map(Object.entries(saved)),sessStorage=new Map(Object.entries(sessionSaved));
 const listeners={},draws=[],reloads=[],timers=[];
 let next=null,now=0;
 const ctx=new Proxy({},{
  get:(o,k)=>k in o?o[k]:/Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='measureText'?t=>({width:String(t).length*7}):()=>{},
  set:(o,k,v)=>(o[k]=v,true)
 });
 function el(tag='div'){
  const obj={
   tagName:String(tag).toUpperCase(),
   hidden:false,disabled:false,textContent:'',value:'',scrollTop:0,dataset:{},children:[],options:[],
   attrs:{},handlers:{},
   style:{setProperty(k,v){this[k]=v;}},
   classList:{
    _s:new Set(),
    add(k){this._s.add(k);},
    remove(k){this._s.delete(k);},
    contains(k){return this._s.has(k);}
   },
   setAttribute(k,v){this.attrs[k]=String(v);},
   getAttribute(k){return this.attrs[k]??null;},
   append(...q){this.children.push(...q);},
   replaceChildren(...q){this.children=[...q];},
   after(){},
   focus(){this.focused=true;if(focus)win.document.activeElement=this;},
   blur(){if(focus&&win.document.activeElement===this)win.document.activeElement=null;},
   click(){if(!this.disabled)this.onclick?.();},
   querySelectorAll:()=>[],
   addEventListener(k,f){(this.handlers[k]??=[]).push(f);},
   removeEventListener(k,f){if(this.handlers[k])this.handlers[k]=this.handlers[k].filter(x=>x!==f);},
   dispatch(k,e={}){for(const f of this.handlers[k]||[])f({target:this,preventDefault(){},...e});},
   getBoundingClientRect:()=>({left:0,top:0,width:900,height:600,right:900,bottom:600}),
   getContext:()=>ctx
  };
  return obj;
 }
 const id=k=>{if(!els.has(k))els.set(k,el());return els.get(k);};
 id('menu').firstElementChild=el();
 id('sizeButton').setAttribute('aria-pressed','true');
 id('roomPanel').hidden=true;
 id('roomLobby').hidden=true;
 id('roomRefresh').hidden=true;
 id('roomScore').hidden=true;
 id('spectatePlate').hidden=true;
 id('mpBackRoom').hidden=true;
 id('roomArena').value='mall';
 id('roomSize').value='full';
 id('roomGrid').value='6';
 id('roomGrid').options=[{value:'4',disabled:false},{value:'6',disabled:false},{value:'8',disabled:false}];
 id('roomLives').value='1';
 id('roomSkill').value='normal';
 const win={
  document:{getElementById:id,createElement:el,addEventListener:(k,f)=>(listeners['page:'+k]??=[]).push(f),activeElement:null},
  navigator:{getGamepads:()=>[],clipboard:{async writeText(t){win._copied=t;}}},
  console,URLSearchParams,
  location:{search,origin:'https://example.test',pathname:'/last-car-running/',reload(){reloads.push(true);}},
  requestAnimationFrame:f=>{next=f;return 1;},
  setInterval:(run,every)=>timers.push({run,every}),
  addEventListener:(k,f)=>(listeners[k]??=[]).push(f),
  dispatchEvent(){},
  devicePixelRatio:1,
  ResizeObserver:class{observe(){}},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},
  sessionStorage:{getItem:k=>sessStorage.get(k)??null,setItem:(k,v)=>sessStorage.set(k,String(v)),removeItem:k=>sessStorage.delete(k)},
  matchMedia:()=>({matches:false}),
  LCRArenas:A,Wreck:W,LCRShows:Shows,
  LCRCollapse:require(path.join(dist,'collapse.js')),
 };
 if(render){
  win.LCR3D={
   prepare(){},
   draw(_g,s,o){draws.push({viewCar:o.viewCar,mode:o.mode,time:s.time,cars:s.cars.length});return {heading:s.cars[o.viewCar??0]?.a||0};}
  };
 }
 if(net)win.LCRNet=net;
 if(page){win.location.protocol=page.protocol;win.navigator.serviceWorker=page.worker;}
 if(audio)win.LCRAudio={create:()=>audio};
 win.window=win;win.globalThis=win;
 const ctxVm=vm.createContext(win);
 vm.runInContext(source('atlas.js'),ctxVm);
 vm.runInContext(source('sprint.js'),ctxVm);
 for(const name of ['motion','airwaves','panel-damage','traffic','race','routes','signal','night','highlight','drivers','tapes','game']){
  vm.runInContext(source(name+'.js'),ctxVm);
 }
 const run=code=>vm.runInContext(code,ctxVm);
 const key=(k,type='keydown')=>{
  let stop=false;
  const e={key:k,repeat:false,target:win.document.activeElement,preventDefault(){},stopImmediatePropagation(){stop=true;}};
  for(const f of listeners[type]||[]){if(stop)break;f(e);}
 };
 const go=(n=1)=>{for(let i=0;i<n;i++){const f=next;next=null;assert.ok(f,'game loop stopped');f(now+=1000/60);}};
 const fire=type=>{for(const f of listeners['page:'+type]||[])f({});};
 const windowEvent=type=>{for(const f of listeners[type]||[])f({});};
 return {id,run,storage,sessStorage,key,go,fire,windowEvent,draws,reloads,timers,win};
}

function makeFakeNet(){
 let lastOpts=null,session=null;
 const calls={create:0,join:0,start:[],snaps:[],end:[],profiles:[],settings:[],predict:[],sent:[],flushed:0,closed:0};
 const api={
  RELAY_URL:'ws://127.0.0.1:4191',
  get lastOpts(){return lastOpts;},
  get session(){return session;},
  calls,
  createSession(opts){
   lastOpts=opts;
   let role=opts.role||null,code=opts.code||null,localId=role==='host'?0:1,token=opts.token||'tok-guest-1';
   let players=role==='host'?[{peerId:0,seatId:0,name:opts.name||'Host',car:opts.car||0,looks:opts.looks||null,ready:true,connected:true,aiTakeover:false}]:[];
   let lastSeenEid=0,aiSet=new Set(),guestInputs={},attached=null;
   session={
    _setPlayers(list){players=list;},
    _setAi(id,on){if(on)aiSet.add(id);else aiSet.delete(id);},
    _setGuestInputs(map){guestInputs=map;},
    _setLastSeenEid(n){lastSeenEid=n;},
    _attached(){return attached;},
    async createRoom(){calls.create++;role='host';code='ABCD';localId=0;return {code};},
    async joinRoom(c,jo){calls.join++;role='guest';code=c;if(jo?.token)token=jo.token;return {code};},
    close(){calls.closed++;},
    tick(){},
    loadingName(){return '';},
    sendLoaded(){},
    attachState(s){attached=s;},
    getRole(){return role;},
    getCode(){return code;},
    getToken(){return token;},
    getLocalId(){return localId;},
    setLocalId(id){localId=id;},
    getPlayers(){return players.map(p=>({...p}));},
    isAiTakeover(id){return aiSet.has(id);},
    updateHostProfile(p){calls.profiles.push(p);},
    updateSettings(s){calls.settings.push(s);},
    sendProfile(p){calls.profiles.push(p);return true;},
    startMatch(payload){calls.start.push(payload);return payload;},
    endMatch(payload){calls.end.push(payload);},
    broadcastSnap(s,meta){calls.snaps.push({time:s.time,tick:meta?.tick,ev:[...(meta?.ev||[])],imp:[...(meta?.imp||[])],dirtyProps:[...(s.dirtyProps||[])]});return {snap:{},lastSentEid:0};},
    getGuestInputs(){const out={};for(const [k,v] of Object.entries(guestInputs))if(!aiSet.has(Number(k)))out[k]=v;return out;},
    getGuestAcks(){return {};},
    sendInput(inp){calls.sent.push(inp);return true;},
    flushInput(){calls.flushed++;return true;},
    predictStep(s,inp,dt,po){calls.predict.push({inp:{...inp},dt,send:po?.send});if(s?.cars?.[localId])W.step(s,{[localId]:inp},dt);return calls.predict.length;},
    reconcile(){return {};},
    pushRemoteSnap(){},
    getInterpolatedCars(){return attached?attached.cars.map(c=>({...c})):null;},
    getErrorOffset(){return {x:0,y:0,remainMs:0};},
    advanceBlend(){return {x:0,y:0,remainMs:0};},
    getLastSeenEid(){return lastSeenEid;},
    getUnackedCount(){return 0;},
   };
   return session;
  }
 };
 return api;
}

test('dist/game.js preserves Build 90 invariants, DOM discipline, modeIds order, and BUILD_NUM',()=>{
 const game=source('game.js');
 const html=source('index.html');
 assert.ok(game.includes("if(mode==='playing'||dirty)"),'render gate preserved verbatim');
 const idx=game.indexOf('function drawImpactOverlay(');
 assert.ok(idx>0,'drawImpactOverlay exists');
 const tail=game.slice(idx);
 assert.ok(!/^function\s+[a-zA-Z_$]/m.test(tail.slice('function drawImpactOverlay('.length)),'drawImpactOverlay is the very last top-level function');
 const drawFn=vm.runInNewContext(tail+'; drawImpactOverlay');
 assert.equal(typeof drawFn,'function','drawImpactOverlay is self-contained');
 assert.doesNotMatch(game,/innerHTML/);
 assert.doesNotMatch(game,/querySelector\(/);
 assert.doesNotMatch(game,/classList\.toggle/);
 assert.equal((game.match(/querySelectorAll/g)||[]).length,3,'no new querySelectorAll calls added');
 assert.match(game,/replaceChildren/,'roomRoster uses replaceChildren');
 assert.match(game,/createElement\('li'\)/,'roomRoster builds li elements');
 const buildTag=Number((html.match(/BUILD\s+(\d+)/)||[])[1]);
 const q=mpSetup();
 assert.equal(q.run('BUILD_NUM'),buildTag,'BUILD_NUM matches HTML build label');
 const ids=Array.from(q.run('modeIds'));
 assert.equal(ids.indexOf('friends'),ids.indexOf('campaignOver')+1,'friends right after the campaign and its Start over');
 assert.equal(ids.indexOf('moreModes'),ids.indexOf('friends')+1,'moreModes right after friends');
});

test('?room=XXXX opens #roomPanel pre-filled and invalid codes do not',()=>{
 const q1=mpSetup({search:'?room=ab9z',net:makeFakeNet()});
 assert.equal(q1.id('roomPanel').hidden,false);
 assert.equal(q1.id('roomCodeInput').value,'AB9Z');
 const q2=mpSetup({search:'?room=bad',net:makeFakeNet()});
 assert.equal(q2.id('roomPanel').hidden,true);
});

test('pickSpectateTarget and cycleSpectate prefer surviving humans, fall back to AI, and update #spectatePlate',()=>{
 const q=mpSetup({net:makeFakeNet()});
 const s={cars:[{id:0,hp:0,spec:{name:'Tape'}},{id:1,hp:50,rivalName:'Alex',spec:{name:'Tow'}},{id:2,hp:80,rivalName:'BotA',spec:{name:'Van'}},{id:3,hp:60,rivalName:'Sam',spec:{name:'Ice'}}],humans:[0,1,3]};
 q.run('globalThis._testState='+JSON.stringify(s));
 assert.equal(q.run('pickSpectateTarget(_testState, 0, [0,1,3], 0)'),1,'prefers surviving human friend');
 s.cars[1].hp=0;
 q.run('globalThis._testState='+JSON.stringify(s));
 assert.equal(q.run('pickSpectateTarget(_testState, 1, [0,1,3], 0)'),3,'picks remaining human friend');
 s.cars[3].hp=0;
 q.run('globalThis._testState='+JSON.stringify(s));
 assert.equal(q.run('pickSpectateTarget(_testState, 3, [0,1,3], 0)'),2,'falls back to surviving AI car');

 q.run('state=_testState;mp.active=true;mp.spectating=true;mp.localId=0;mp.viewCar=2;mp.names={1:"Alex",2:"BotA",3:"Sam"};mode="playing"');
 _testRevive(q);
 function _testRevive(h){
  h.run('state.cars[1].hp=40;state.cars[2].hp=40;state.cars[3].hp=40;');
  h.run('mp.viewCar=1;updateSpectatePlate()');
  assert.equal(h.id('spectatePlate').hidden,false);
  assert.equal(h.id('spectatePlate').textContent,'Wrecked. Watching Alex.');
  assert.doesNotMatch(h.id('spectatePlate').textContent,/[\/·]/);
  h.run('cycleSpectate(1)');
  assert.equal(h.run('mp.viewCar'),2);
  assert.equal(h.id('spectatePlate').textContent,'Wrecked. Watching BotA.');
  h.run('cycleSpectate(-1)');
  assert.equal(h.run('mp.viewCar'),1);
 }
});

test('lobby persists driver name (max 12) and token, clamps compact grid to 4, handles mismatch and host leave',async()=>{
 const net=makeFakeNet();
 const q=mpSetup({net});
 q.id('friends').click();
 assert.equal(q.id('roomPanel').hidden,false);
 q.id('roomName').value='ABCDEFGHIJKLMNO';
 q.id('roomName').dispatch('change');
 assert.equal(q.storage.get('lcr_mp_name'),'ABCDEFGHIJKL');

 q.id('roomSize').value='compact';
 q.id('roomSize').dispatch('change');
 assert.equal(q.id('roomGrid').value,'4');
 assert.equal(q.id('roomGrid').options[1].disabled,true);
 assert.equal(q.id('roomGrid').options[2].disabled,true);
 q.id('roomSize').value='full';
 q.id('roomSize').dispatch('change');
 assert.equal(q.id('roomGrid').options[1].disabled,false);

 q.id('roomCodeInput').value='xy23';
 await q.id('roomJoin').onclick();
 net.lastOpts.onLobby({code:'XY23',role:'guest',localId:1,players:[{seatId:0,name:'Host',car:0,ready:true,connected:true},{seatId:1,name:'ABCDEFGHIJKL',car:0,ready:false,connected:true}],settings:{arena:'mall',size:'full',grid:6,lives:1,skill:'normal'}});
 assert.equal(q.sessStorage.get('lcr_mp_token_XY23'),'tok-guest-1');
 assert.equal(q.id('roomRoster').children.length,2);

 net.lastOpts.onMismatch({hostBuild:91,guestBuild:90});
 assert.equal(q.id('roomStatus').textContent,'Update available. Refresh to join.');
 assert.equal(q.id('roomRefresh').hidden,false);

 net.lastOpts.onHostLeft({code:'XY23'});
 assert.equal(q.id('roomStatus').textContent,'Host disconnected.');
});

test('host creates room, runs duplicate human cars, keeps stepping/broadcasting after death & pause, ends with ranked standings and no career save',async()=>{
 const net=makeFakeNet();
 const q=mpSetup({net});
 q.id('friends').click();
 q.id('roomName').value='Hostie';
 await q.id('roomCreate').onclick();
 assert.equal(q.id('roomCodeDisplay').textContent,'ABCD');
 net.session._setPlayers([
  {peerId:0,seatId:0,name:'Hostie',car:0,looks:{paint:'factory',glow:'none',plate:'factory',flame:'factory',horn:'factory'},ready:true,connected:true,aiTakeover:false},
  {peerId:1,seatId:1,name:'Guesty',car:0,looks:{paint:'bone',glow:'none',plate:'factory',flame:'factory',horn:'factory'},ready:true,connected:true,aiTakeover:false},
  {peerId:2,seatId:2,name:'BotFriend',car:2,looks:null,ready:true,connected:false,aiTakeover:true},
 ]);
 net.session._setAi(2,true);
 q.id('roomGrid').value='4';
 q.id('roomStart').click();

 assert.equal(q.run('mp.active'),true);
 assert.equal(q.run('mode'),'playing');
 assert.deepEqual(Array.from(q.run('state.humans')),[0,1,2]);
 assert.equal(q.run('state.cars[0].type'),0,'host car 0');
 assert.equal(q.run('state.cars[1].type'),0,'duplicate human car 0 allowed');
 assert.equal(q.run('state.night&&state.panels&&state.shows&&state.matchRules.bounties'),true);
 assert.equal(q.run('!state.broadcast&&!state.air&&!state.mutators&&!state.perks&&!state.tricks&&!state.assist'),true);
 assert.equal(net.calls.start.length,1);

 q.go(182); // Finish the three-second grid countdown.
 // Eliminate host car while 2 contenders remain: host keeps stepping & broadcasting while spectating.
 q.run('state.cars[0].hp=0;state.cars[0].returns=0;delete state.cars[0].backAt;');
 const snapsBefore=net.calls.snaps.length;
 const timeBefore=q.run('state.time');
 q.go(6);
 assert.equal(q.run('mp.spectating'),true);
 assert.equal(q.run('mp.viewCar'),1,'spectates surviving human friend');
 assert.equal(q.id('spectatePlate').hidden,false);
 assert.ok(q.run('state.time')>timeBefore,'host sim keeps stepping while spectating');
 assert.ok(net.calls.snaps.length>snapsBefore,'host keeps broadcasting 20 Hz snaps while spectating');
 assert.equal(q.draws.at(-1).viewCar,1,'LCR3D.draw receives viewCar=1');

 // Pause in MP toggles local pause overlay without halting simulation, hides HUD/touch, and nests Settings/Controls cleanly.
 q.id('pause').click();
 assert.equal(q.run('mp.paused'),true);
 assert.equal(q.id('result').hidden,false);
 assert.equal(q.id('heads').hidden,true);
 assert.equal(q.id('touch').hidden,true);
 assert.equal(q.id('spectatePlate').hidden,true);
 q.id('pauseSettings').click();
 assert.equal(q.run('mode'),'settings');
 assert.equal(q.id('result').hidden,true);
 assert.equal(q.id('pauseTools').hidden,true);
 assert.equal(q.id('settings').hidden,false);
 q.id('settingsClose').click();
 assert.equal(q.run('mode'),'playing');
 assert.equal(q.run('mp.paused'),true);
 assert.equal(q.id('result').hidden,false);
 assert.equal(q.id('pauseTools').hidden,false);
 assert.equal(q.id('pauseSettings').focused,true);
 q.id('pauseControls').click();
 assert.equal(q.run('mode'),'help');
 assert.equal(q.id('result').hidden,true);
 q.id('helpClose').click();
 assert.equal(q.run('mode'),'playing');
 assert.equal(q.run('mp.paused'),true);
 assert.equal(q.id('result').hidden,false);
 assert.equal(q.id('pauseControls').focused,true);
 const timePaused=q.run('state.time');
 q.go(4);
 assert.ok(q.run('state.time')>timePaused,'MP pause does not halt simulation');
 q.id('pause').click();
 assert.equal(q.run('mp.paused'),false);
 assert.equal(q.id('heads').hidden,false);
 assert.equal(q.id('spectatePlate').hidden,false);

 // Host reconnect callback clears lastWeaponRev for that seat.
 q.run('mp.lastWeaponRev[1]=5');
 net.lastOpts.onPeerStatus({seatId:1,status:'reconnected',players:net.session.getPlayers(),player:{name:'Guesty'}});
 assert.equal(q.run('mp.lastWeaponRev[1]'),undefined);

 // Finish match: only car 1 left.
 const wrecksBefore=q.run('career.totalWrecks');
 q.run('state.cars[2].hp=0;state.cars[3].hp=0;');
 q.go(3);
 assert.equal(net.calls.end.length,1);
 assert.equal(net.calls.end[0].winner,1);
 assert.equal(net.calls.end[0].standings[0].id,1);
 assert.equal(net.calls.end[0].standings[0].place,1);
 assert.equal(q.run('mode'),'ended');
 assert.equal(q.id('mpBackRoom').hidden,false);
 assert.equal(q.run('career.totalWrecks'),wrecksBefore,'no career stat saves in MP');
});

test('guest initializes from match:init, consumes events/impacts once, spectates on death, and handles mid-match host leave',async()=>{
 const net=makeFakeNet();
 const q=mpSetup({net});
 q.id('friends').click();
 q.id('roomCodeInput').value='KRMZ';
 await q.id('roomJoin').onclick();
 net.lastOpts.onMatchInit({
  localId:1,
  seed:12345,
  showSeed:67890,
  settings:{arena:'mall',size:'full',grid:4,lives:1,skill:'normal'},
  players:[
   {seatId:0,name:'Hostie',car:0,looks:null},
   {seatId:1,name:'Guesty',car:3,looks:{paint:'bone',glow:'none',plate:'factory',flame:'factory',horn:'factory'}},
  ]
 });
 assert.equal(q.run('mp.active'),true);
 assert.equal(q.run('mp.localId'),1);
 assert.equal(q.run('mp.viewCar'),1);
 assert.equal(q.run('state.cars[1].type'),3);
 assert.equal(q.run('state.cars[1].paint'),'#d8cfb8');
 net.lastOpts.onSnap({tick:0,time:0},{applied:true}); // The host releases the grid.

 q.go(3);
 assert.ok(net.calls.predict.length>=1,'guest runs predictStep');
 assert.equal(q.draws.at(-1).viewCar,1);

 // Multi-tick catch-up loop clears tap-derived one-shot flags after tick 1.
 net.calls.predict.length=0;
 q.run('tapFire=true;acc=1/60;stepMpMatch(1/60,{steer:0,gas:0,fire:false,boost:false,drift:false,special:false,freeze:false,shield:false,mine:false,hop:false,rear:false});');
 assert.equal(net.calls.predict.length,2);
 assert.equal(net.calls.predict[0].inp.fire,true);
 assert.equal(net.calls.predict[1].inp.fire,false);

 // Opening pause sends and flushes idleActions immediately.
 net.calls.sent.length=0;net.calls.flushed=0;
 q.id('pause').click();
 q.go(1);
 assert.equal(net.calls.sent.length,1);
 assert.equal(net.calls.sent[0].gas,0);
 assert.equal(net.calls.flushed,1);
 q.id('pause').click();
 q.go(1);

 // Events & impacts fire cleanly for localId 1.
 net.lastOpts.onEvents([{eid:1,type:'repair',car:1,x:100,y:100}]);
 assert.match(q.id('toast').textContent,/ARMOR RESTORED/);
 net.lastOpts.onImpacts([{eid:2,by:1,target:2,amount:15,kind:'shot',ko:true,credited:true,dx:1,dy:0}]);
 assert.equal(q.run('match.kos'),1);

 // Guest car dies -> spectate surviving human host (seat 0).
 q.run('state.cars[1].hp=0;state.cars[1].returns=0;delete state.cars[1].backAt;state.cars[0].hp=70;');
 q.go(2);
 assert.equal(q.run('mp.spectating'),true);
 assert.equal(q.run('mp.viewCar'),0);
 assert.equal(q.id('spectatePlate').textContent,'Wrecked. Watching Hostie.');

 // Host leaves mid-match.
 net.lastOpts.onHostLeft({code:'KRMZ'});
 assert.equal(q.run('mode'),'ended');
 assert.equal(q.id('endTitle').textContent,'Host disconnected');
 assert.equal(q.id('mpBackRoom').hidden,true);
});

test('solo mode remains unchanged when !mp.active',()=>{
 const q=mpSetup({net:makeFakeNet()});
 q.id('start').click();
 q.go(3);
 assert.equal(q.run('mp.active'),false);
 assert.equal(q.run('state.humans'),undefined);
 assert.equal(q.id('spectatePlate').hidden,true);
 assert.equal(q.id('mpBackRoom').hidden,true);
 assert.equal(q.draws.at(-1).viewCar,0);
});

// A guest already in a match, with Hostie in seat 0 and Guesty (this player) in seat 1.
async function guestMatch({settings={},looks={},net=makeFakeNet()}={}){
 const q=mpSetup({net});
 q.id('friends').click();
 q.id('roomCodeInput').value='KRMZ';
 await q.id('roomJoin').onclick();
 net.lastOpts.onMatchInit({localId:1,seed:12345,showSeed:67890,
  settings:{arena:'mall',size:'full',grid:4,lives:1,skill:'normal',...settings},
  players:[{seatId:0,name:'Hostie',car:0,looks:looks.host||null},{seatId:1,name:'Guesty',car:3,looks:looks.guest||null}]});
 net.lastOpts.onSnap({tick:0,time:0},{applied:true});
 return {q,net};
}

test('a room can pick the sky and its weather rule, on the full map only',async()=>{
 const net=makeFakeNet(),q=mpSetup({net});
 const plain=q.run('clampMpSettings({arena:"pier",size:"full"})');
 assert.equal(plain.sky,0);assert.equal(plain.weather,false);
 const on=q.run('clampMpSettings({arena:"pier",size:"full",sky:"1",weather:"on"})');
 assert.equal(on.sky,1);assert.equal(on.weather,true);
 const small=q.run('clampMpSettings({arena:"pier",size:"compact",sky:1,weather:true})');
 assert.equal(small.sky,0);assert.equal(small.weather,false);
 for(const arena of W.ARENAS)for(const sky of [0,1]){
  const s=q.run('buildMpBoard({arena:"'+arena.id+'",size:"full",grid:4,sky:'+sky+',weather:true},[{seatId:0,name:"A",car:0},{seatId:1,name:"B",car:1}],7,8).s');
  assert.equal(s.hour||0,sky);
  assert.equal(s.element,W.Weather.element(arena.id,sky)||undefined,arena.id);
 }
 const calm=q.run('buildMpBoard({arena:"pier",size:"full",grid:4},[{seatId:0,name:"A",car:0}],7,8).s');
 assert.ok(!calm.hour&&!calm.element);
});

test('a friend\'s parts show on their car, and a car without parts stays bare',async()=>{
 const {q}=await guestMatch();
 const kinds=JSON.parse(q.run('JSON.stringify(partKinds.map(k=>[k,LOOKS[k].find(l=>l.id!=="none").id]))'));
 assert.ok(kinds.length);
 const worn=q.run('{const c={type:3,id:2};applyCosmeticLook(c,'+JSON.stringify(Object.fromEntries(kinds))+');c}');
 for(const [k,id] of kinds)assert.equal(worn.fit[k],id);
 const bad=q.run('{const c={type:3,id:2};applyCosmeticLook(c,{'+kinds[0][0]+':"<b>"});c}');
 assert.deepEqual(Object.keys(bad.fit),[]);
 assert.equal(Object.keys(q.run('state.cars[0].fit')).length,0);
});

test('a guest\'s picture keeps the same match and cars from frame to frame, and leaves the match alone',async()=>{
 const {q,net}=await guestMatch();
 net.session.getInterpolatedCars=()=>q.run('state.cars').map(c=>({id:c.id,x:c.x+30,y:c.y,a:c.a,roadZ:12}));
 const first=q.run('mpRenderView(state)'),cars=first.cars.slice(),x=q.run('state.cars[0].x');
 const again=q.run('mpRenderView(state)');
 assert.equal(again,first);
 again.cars.forEach((c,i)=>assert.equal(c,cars[i]));
 assert.equal(first.cars[0].x,x+30,'friends are eased');assert.equal(first.cars[0].roadZ,12);
 assert.equal(first.cars[1].x,q.run('state.cars[1].x'),'this player is not');
 assert.equal(q.run('state.cars[0].x'),x,'the match itself is untouched');
 net.session.getInterpolatedCars=()=>null;
 q.run('mpRenderView(state)');
 assert.equal(first.cars[0].x,x,'nothing eased is left behind');
 assert.equal(first.props,q.run('state.props'));
});

test('while watching, a guest\'s clock fills in between updates and never runs back',async()=>{
 const {q}=await guestMatch();
 q.run('mp.spectating=true;mp.viewCar=0;state.time=10;last=1000');
 const at=ms=>q.run('last='+ms+';mpRenderView(state).time');
 assert.equal(at(1000),10);
 assert.ok(Math.abs(at(1040)-10.04)<1e-9);
 assert.ok(at(1500)<=10.1+1e-9,'a stalled update holds the picture');
 q.run('state.time=10.05');
 assert.ok(at(1510)>=10.1,'never backwards');
 q.run('state.time=10.3');
 assert.ok(Math.abs(at(1520)-10.3)<1e-9);
});

test('a wrong code, a full room and a lost line each say so, and leave nothing hanging',async()=>{
 for(const [code,text] of [[4004,'No room has that code.'],[4001,'Room is full.'],[1006,'Could not connect to room.']]){
  const net=makeFakeNet(),q=mpSetup({net});
  q.id('friends').click();
  q.id('roomCodeInput').value='KRMZ';
  await q.id('roomJoin').onclick();
  assert.equal(q.id('roomStatus').textContent,'Joining room...');
  net.lastOpts.onClose({code});
  assert.equal(q.id('roomStatus').textContent,text);
  assert.equal(q.run('mp.session'),null);
  assert.equal(q.id('roomPanel').hidden,false,'ready for another try');
 }
 const {q,net}=await guestMatch();
 net.lastOpts.onClose({code:1006});
 assert.equal(q.run('mode'),'ended');
 assert.equal(q.id('endTitle').textContent,'Connection lost');
 assert.match(q.id('endText').textContent,/Could not reconnect/);
 assert.equal(q.id('mpBackRoom').hidden,true);
 q.id('back').click();
 assert.equal(q.run('mode'),'garage');assert.equal(q.run('mp.lost'),null);
});

test('a friend\'s match waits when the host goes quiet, says so, and carries on after',async()=>{
 const {q,net}=await guestMatch(),plate=q.id('spectatePlate');
 q.go(20);
 assert.equal(plate.hidden,true,'a short gap is only the internet');
 q.go(40);
 assert.equal(plate.hidden,false);assert.equal(plate.textContent,'Waiting for the host.');
 const steps=net.calls.predict.length,time=q.run('state.time');
 q.go(60);
 assert.equal(net.calls.predict.length,steps);assert.equal(q.run('state.time'),time);
 assert.equal(net.calls.sent.at(-1).gas,0,'the car is left idling');
 net.lastOpts.onSnap({},{applied:true});
 q.go(2);
 assert.equal(plate.hidden,true);assert.ok(net.calls.predict.length>steps);
});

test('loose pieces settle on a friend\'s screen after their own car is wrecked',async()=>{
 const {q,net}=await guestMatch();
 q.run('state.cars[1].hp=0;state.cars[1].returns=0;delete state.cars[1].backAt;state.crumbs=[{x:0,y:0,z:9,vz:60,vx:50,vy:0,spin:0,k:3,life:.5,color:"#fff"}]');
 q.go(5);
 assert.ok(q.run('state.crumbs[0].x')>0);
 for(let i=0;i<40;i++){net.lastOpts.onSnap({},{});q.go(1);}
 assert.equal(q.run('state.crumbs.length'),0);
});

test('a controller cannot start a solo run from the room, and starting one leaves it',async()=>{
 const net=makeFakeNet(),q=mpSetup({net}),pad={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
 q.win.navigator.getGamepads=()=>[pad];
 q.id('friends').click();
 await q.id('roomCreate').onclick();
 for(const i of [9,0,3,4,7,10,11]){
  pad.buttons[i]={pressed:true,value:1};q.go(2);
  pad.buttons[i]={pressed:false,value:0};q.go(2);
  assert.equal(q.run('mode'),'garage','button '+i);
 }
 assert.ok(q.run('!!mp.session'));
 q.run('start()');
 assert.equal(q.run('mode'),'playing');
 assert.equal(q.run('mp.session'),null);assert.equal(net.calls.closed,1);
 assert.equal(q.id('roomPanel').hidden,true);assert.equal(q.run('mp.role'),null);
});

test('leaving full screen keeps the room\'s pause menu open',async()=>{
 const {q}=await guestMatch();
 q.go(1);q.id('pause').click();
 assert.equal(q.run('mp.paused'),true);
 q.fire('fullscreenchange');
 assert.equal(q.run('mp.paused'),true);
});

test('only plates, horns and seats this game knows are used',async()=>{
 const {q,net}=await guestMatch();
 const worn=looks=>q.run('{const c={type:3,id:2};applyCosmeticLook(c,'+JSON.stringify(looks)+');c}');
 assert.equal(worn({plate:'HUNTER',horn:'air'}).plate,'HUNTER');assert.equal(worn({plate:'HUNTER',horn:'air'}).horn,'air');
 const odd=worn({plate:'x'.repeat(5000),horn:{a:1}});
 assert.equal(odd.plate,undefined);assert.equal(odd.horn,undefined);
 net.lastOpts.onMatchInit({localId:1,seed:1,showSeed:2,settings:{arena:'mall',size:'full',grid:4},
  players:[{seatId:0,name:'Hostie',car:0},{seatId:1,name:'Guesty',car:3},{seatId:'__proto__',name:'Odd',car:0},{seatId:40,name:'Odd',car:0},null]});
 assert.deepEqual(Array.from(q.run('state.humans')),[0,1]);
});

test('a hidden guest sends idle and away immediately, even with no more frames',async()=>{
 const {q,net}=await guestMatch(),calls=[];
 net.session.sendAway=()=>calls.push('away');
 q.key('w');q.go(4);
 assert.equal(net.calls.predict.at(-1).inp.gas,1);
 q.win.document.hidden=true;q.fire('visibilitychange');
 assert.equal(net.calls.sent.at(-1)?.gas,0);
 assert.equal(net.calls.flushed,1);
 assert.deepEqual(calls,['away']);
 const before=net.calls.predict.length;
 q.go(3);
 assert.equal(net.calls.predict.length,before,'a final hidden frame cannot take the wheel back');
 assert.equal(net.calls.sent.length,1);
 q.win.document.hidden=false;q.fire('visibilitychange');q.go(3);
 assert.ok(net.calls.predict.length>before);
});

test('a late friend sees a next-round notice until the host seats them',async()=>{
 const net=makeFakeNet(),q=mpSetup({net,search:'?room=KRMZ'});
 await q.id('roomJoin').onclick();
 net.lastOpts.onQueued();
 assert.match(q.id('roomStatus').textContent,/next round/i);
 assert.equal(q.id('roomLobby').hidden,true);
 net.lastOpts.onLobby({localId:2,role:'guest',players:[{name:'Pal',seatId:2}]});
 assert.equal(q.id('roomLobby').hidden,false);
 assert.equal(q.id('roomReady').hidden,false);
});

// Two complete game loops and real sessions. The relay delivers messages between frames.
const deliver=()=>new Promise(resolve=>setImmediate(resolve));
async function connectedGames(){
 const Net=require('../dist/net.js'),relay=require('../relay/dev-relay.cjs').createMemoryRelay();
 let clock=0;
 function player(name){
  const sockets=[],messages=[],line={down:false,attempts:0};
  const transport={...relay,connect(opts){
   line.attempts++;
   if(line.down)throw new Error('Network unavailable');
   const socket=relay.connect(opts),send=socket.send;
   sockets.push(socket);
   socket.send=raw=>{messages.push(JSON.parse(raw));send(raw);};
   return socket;
  }};
  const played=[],quiet=()=>{};
  const audio=new Proxy({enabled:true,effect:(...a)=>played.push(a)},{get:(o,k)=>k in o?o[k]:quiet});
  const q=mpSetup({audio,net:{createSession:opts=>Net.createSession({...opts,relay:transport,now:()=>clock})}});
  q.go(2);q.id('friends').click();q.id('roomName').value=name;
  return {...q,sockets,messages,line,played};
 }
 const host=player('Mark'),guest=player('Pal');
 host.run('Math.random=()=>.25'); // Keep the match and show seeds reproducible.
 await host.id('roomCreate').onclick();await deliver();
 guest.id('roomCodeInput').value=host.run('mp.roomCode');
 await guest.id('roomJoin').onclick();await deliver();
 assert.equal(host.run('mp.players.length'),2);
 async function advance(n){
  for(let i=0;i<n;i+=3){
   const frames=Math.min(n-i,3);
   clock+=frames*1000/60;
   host.go(frames);await deliver();guest.go(frames);await deliver();
  }
 }
 async function start(){
  guest.id('roomReady').click();await deliver();
  host.id('roomStart').click();await deliver();
 }
 return {host,guest,advance,start};
}

test('Start warns about an unready friend once, then lets the host override',async()=>{
 const {host}=await connectedGames();
 host.id('roomStart').click();
 assert.equal(host.run('mp.active'),false);
 assert.match(host.id('roomStatus').textContent,/Pal isn't ready.*Start again/);
 host.id('roomStart').click();
 assert.equal(host.run('mp.active'),true);
});

test('a slow guest holds both clocks until a shared countdown, with live updates throughout',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 let loading=true;
 guest.win.LCRRoad={waiting:()=>loading};
 await start();
 const grid=host.run('state.cars.map(c=>[c.x,c.y,c.hp])');
 host.key('w');guest.key('w');
 await advance(90);
 assert.equal(host.run('state.time'),0);
 assert.equal(guest.run('state.time'),0);
 assert.match(host.id('spectatePlate').textContent,/Waiting for Pal/);
 assert.ok(host.messages.filter(p=>p.m?.t==='snap').length>=29);
 assert.equal(guest.messages.some(m=>m.t==='loaded'),false);
 loading=false;
 await advance(9);
 assert.equal(guest.messages.filter(m=>m.t==='loaded').length,1);
 for(const count of [3,2,1]){
  for(const q of [host,guest]){
   assert.equal(q.id('spectatePlate').hidden,false);
   assert.match(q.id('spectatePlate').textContent,new RegExp(String(count)));
   assert.equal(q.run('state.time'),0);
  }
  await advance(count===1?48:60);
 }
 assert.deepEqual(host.run('state.cars.map(c=>[c.x,c.y,c.hp])'),grid);
 assert.equal(guest.messages.some(m=>m.t==='inp'),false);
 await advance(18);
 for(const q of [host,guest]){
  assert.ok(q.run('state.time')>0);
  assert.equal(q.id('spectatePlate').hidden,true);
 }
});

test('the host keeps sending from behind its own loading sign and caps the grid wait at 20 seconds',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 host.win.LCRRoad={waiting:()=>true};
 guest.win.LCRRoad={waiting:()=>true};
 await start();
 await advance(1194);
 assert.equal(host.run('state.time'),0);
 assert.ok(host.messages.filter(p=>p.m?.t==='snap').length>=390);
 await advance(15);
 for(const q of [host,guest]){
  assert.equal(q.id('loading').hidden,true);
  assert.match(q.id('spectatePlate').textContent,/3/);
 }
 await advance(183);
 assert.ok(host.run('state.time')>0);
});

test('a guest who leaves during loading no longer delays the countdown',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 guest.win.LCRRoad={waiting:()=>true};
 await start();await advance(6);
 guest.run('leaveMpRoom()');await deliver();
 await advance(12);
 assert.equal(host.run('state.time'),0);
 assert.match(host.id('spectatePlate').textContent,/3/);
 await advance(180);
 assert.ok(host.run('state.time')>0);
});

for(const side of ['host','guest'])test('a five-second '+side+' outage restores the same game without a second countdown',async()=>{
 const games=await connectedGames(),{host,guest,advance,start}=games,cut=games[side];
 await start();await advance(204);
 host.run('state.cars[1].hp=47');
 await advance(6);
 const time=host.run('state.time'),car=guest.run('myCar()'),code=host.run('mp.roomCode');
 assert.equal(car.hp,47);
 cut.line.down=true;
 cut.sockets[0].close(1006);await deliver();
 assert.equal(cut.run('mode'),'playing');
 assert.equal(cut.id('spectatePlate').textContent,'Reconnecting.');
 assert.equal(cut.id('spectatePlate').hidden,false);
 if(side==='host')assert.equal(guest.id('spectatePlate').textContent,'Reconnecting.');
 else assert.equal(host.run('mp.session.isAiTakeover(1)'),true);
 const frozen=cut.run('state.time');
 await advance(300);
 assert.equal(cut.run('state.time'),frozen);
 assert.ok(cut.line.attempts>=5&&cut.line.attempts<=7);
 cut.line.down=false;
 await advance(144);
 assert.ok(host.run('state.time')>time);
 assert.equal(guest.run('myCar()'),car);
 assert.equal(guest.run('mp.localId'),1);
 assert.equal(host.run('mp.roomCode'),code);
 assert.equal(host.run('mp.session.isAiTakeover(1)'),false);
 // A stand-in bot can take damage or pick up a repair. Compare with the wire
 // value at the next authoritative update, before another prediction step.
 host.run('mp.session.broadcastSnap(state,{ev:[],imp:[]})');await deliver();
 const hp=require('../dist/net.js').encodeCar(host.run('state.cars[1]')).hp;
 assert.equal(guest.run('myCar().hp'),hp);
 if(side==='host')assert.equal(hp,47);
 for(const q of [host,guest]){
  assert.equal(q.run('mode'),'playing');
  assert.equal(q.id('spectatePlate').hidden,true);
 }
 guest.key('w');await advance(9);
 assert.equal(host.run('mp.session.getGuestInputs()[1].gas'),1);
});

test('an offline event freezes a silent line and retries stop after fifteen seconds',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(192);
 guest.line.down=true;guest.windowEvent('offline');await deliver();
 assert.equal(guest.id('spectatePlate').textContent,'Reconnecting.');
 await advance(890);
 assert.equal(guest.run('mode'),'playing');
 await advance(16);
 assert.equal(guest.run('mode'),'ended');
 assert.equal(guest.id('endTitle').textContent,'Connection lost');
 assert.equal(guest.id('mpBackRoom').hidden,true);
 const attempts=guest.line.attempts;
 guest.line.down=false;guest.windowEvent('online');await advance(90);
 assert.equal(guest.line.attempts,attempts);
 assert.equal(host.run('mp.session.isAiTakeover(1)'),true);
});

test('leaving cancels a pending retry and a full room is a terminal response',async()=>{
 for(const full of [true,false]){
  const {guest,advance,start}=await connectedGames();
  await start();await advance(192);
  guest.line.down=true;guest.sockets[0].close(full?4001:1006);await deliver();
  if(full){
   assert.equal(guest.run('mode'),'ended');
   assert.match(guest.id('endText').textContent,/full/i);
  }else{
   assert.equal(guest.run('mode'),'playing');
   guest.run('leaveMpRoom()');
  }
  const attempts=guest.line.attempts;
  guest.line.down=false;await advance(90);
  assert.equal(guest.line.attempts,attempts);
 }
});

for(const refresh of [false,true])test('host '+(refresh?'refresh':'Leave room')+' ends the match immediately and explains why',async()=>{
 const {host,guest,start,advance}=await connectedGames();
 await start();await advance(189);
 if(refresh)host.windowEvent('pagehide');
 else {host.id('pause').click();host.id('back').click();}
 await deliver();
 assert.equal(guest.run('mode'),'ended');
 assert.match(guest.id('endText').textContent,refresh?/page|refresh/i:/host left/i);
 assert.equal(guest.sockets.length,1);
 assert.equal(host.messages.at(-1)?.m.t,'bye');
});

test('a guest already in another tab when Start is pressed also gets a stand-in',async()=>{
 const {host,guest,start,advance}=await connectedGames();
 guest.win.document.hidden=true;guest.fire('visibilitychange');
 await start();
 assert.equal(host.run('mp.session.isAiTakeover(1)'),true);
 await advance(195);
 assert.equal(host.run('mp.session.isAiTakeover(1)'),true);
 guest.win.document.hidden=false;guest.fire('visibilitychange');
 await advance(6);
 assert.equal(host.run('mp.session.isAiTakeover(1)'),false);
});

const seatText=(q,seat)=>q.id('roomRoster').children.find(li=>li.attrs['data-seat']===String(seat))?.textContent||'';
for(const side of ['host','guest'])test('a '+side+' whose line drops in the room comes back to it, seat and Ready included',async()=>{
 const games=await connectedGames(),{host,guest,advance}=games,cut=games[side];
 guest.id('roomReady').click();await deliver();
 cut.line.down=true;cut.sockets[0].close(1006);await deliver();
 assert.equal(cut.id('roomStatus').textContent,'Reconnecting.');
 assert.equal(cut.id('roomLobby').hidden,false);
 assert.match(seatText(host,1),/Pal.*Reconnecting/);
 assert.equal(host.id('roomStart').disabled,side==='host');
 await advance(240);
 cut.line.down=false;
 await advance(260);
 for(const q of [host,guest]){
  assert.equal(q.run('mp.reconnecting'),false);
  assert.equal(q.run('mp.players.length'),2);
  assert.match(seatText(q,1),/Pal.*Ready/);
  assert.equal(q.id('roomLobby').hidden,false);
  assert.doesNotMatch(q.id('roomStatus').textContent,/Reconnecting/);
 }
 host.id('roomStart').click();await deliver();
 for(const q of [host,guest])assert.equal(q.run('mp.active&&state.humans.length'),2);
});

test('a drop on the results screen leaves both players on it, then the next round starts',async()=>{
 for(const side of ['host','guest']){
  const games=await connectedGames(),{host,guest,advance,start}=games,cut=games[side];
  await start();await advance(204);
  host.run('for(const c of state.cars)if(c.id)c.hp=0');await advance(12);
  for(const q of [host,guest])assert.equal(q.run('mode'),'ended');
  cut.line.down=true;cut.sockets[0].close(1006);await deliver();
  await advance(180);cut.line.down=false;await advance(260);
  for(const q of [host,guest]){
   assert.equal(q.run('mode'),'ended',side+' drop');
   assert.equal(q.id('endTitle').textContent.length>0&&q.id('endTitle').textContent!=='Connection lost',true);
   assert.equal(q.id('mpBackRoom').hidden,false);
   q.id('mpBackRoom').onclick();
   assert.equal(q.run('mp.players.length'),2);
  }
  await start();await advance(204);
  for(const q of [host,guest])assert.ok(q.run('mode==="playing"&&state.time>0'));
 }
});

test('a friend who drops on the results screen while the host starts again joins the new round',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(204);
 host.run('for(const c of state.cars)if(c.id)c.hp=0');await advance(12);
 const old=guest.run('state');
 guest.line.down=true;guest.sockets[0].close(1006);await deliver();
 host.id('mpBackRoom').onclick();
 assert.match(seatText(host,1),/Reconnecting/);
 host.id('roomStart').click();await deliver();
 assert.equal(host.run('mp.active'),true,'a friend who is away does not hold up the round');
 guest.line.down=false;await advance(260);
 assert.notEqual(guest.run('state'),old);
 for(const q of [host,guest])assert.ok(q.run('mode==="playing"&&state.time>0'));
 assert.equal(host.run('mp.session.isAiTakeover(1)'),false);
 guest.key('w');await advance(9);
 assert.equal(host.run('mp.session.getGuestInputs()[1].gas'),1);
});

test('a room that never comes back is closed with a reason, and another can be made',async()=>{
 const {host,guest,advance}=await connectedGames();
 for(const q of [host,guest])q.line.down=true;
 host.sockets[0].close(1006);await deliver();
 await advance(890);
 for(const q of [host,guest])assert.equal(q.id('roomStatus').textContent,'Reconnecting.');
 await advance(30);
 for(const q of [host,guest]){
  assert.equal(q.id('roomStatus').textContent,'Could not reconnect to the room.');
  assert.equal(q.id('roomLobby').hidden,true);
  assert.equal(q.run('mp.session'),null);
 }
 host.line.down=false;
 await host.id('roomCreate').onclick();await deliver();
 assert.equal(host.id('roomLobby').hidden,false);
 assert.equal(host.run('mp.reconnecting'),false);
});

test('a hidden tab still looks after its room',()=>{
 const net=makeFakeNet(),q=mpSetup({net});
 let ticks=0;
 q.run('mp.session={tick(){}}');q.win.count=()=>ticks++;
 q.run('mp.session.tick=()=>count()');
 q.go(3);assert.equal(ticks,3);
 for(const {every,run} of q.timers){assert.equal(every,1000);run();}
 assert.equal(ticks,3,'frames do it while the tab is in view');
 q.win.document.hidden=true;
 for(const {run} of q.timers)run();
 assert.equal(ticks,4);
});

test('the score is on both results screens and in the room after a round',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 for(const q of [host,guest])assert.equal(q.id('roomScore').hidden,true,'nothing to show before a round');
 const round=async loser=>{
  await start();await advance(204);
  host.run('for(const c of state.cars)if(c.id==='+loser+'||c.id>1)c.hp=0');await advance(12);
 };
 await round(1);
 for(const q of [host,guest]){
  assert.equal(q.id('endNote').hidden,false);
  assert.equal(q.id('endNote').textContent,'Rounds won: Mark 1, Pal 0.');
  q.id('mpBackRoom').onclick();
  assert.equal(q.id('roomScore').hidden,false);
  assert.equal(q.id('roomScore').textContent,'Rounds won: Mark 1, Pal 0.');
 }
 await round(0);
 for(const q of [host,guest])assert.equal(q.id('endNote').textContent,'Rounds won: Mark 1, Pal 1.');
 guest.run('leaveMpRoom()');await deliver();
 host.id('mpBackRoom').onclick();
 assert.equal(host.id('roomScore').hidden,true,'one person has nobody to keep score against');
});

test('everyone near enough hears a horn, in that driver\'s own sound, about once a second',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 for(const [q,horn] of [[host,'air'],[guest,'surf']])q.run('look.horn='+JSON.stringify(horn));
 guest.run('mp.session.sendProfile({looks:{...look}})');await deliver();
 await start();
 const played=[host.played,guest.played];
 const horns=i=>played[i].filter(([cue])=>/^horn/.test(cue)).map(([cue])=>cue);
 host.key('k');guest.key('k');await advance(6);
 assert.deepEqual([horns(0),horns(1)],[['hornAir'],['hornSurf']],'on the grid each driver hears only their own');
 await advance(204);
 played[0].length=played[1].length=0;
 host.run('Object.assign(state.cars[1],{x:state.cars[0].x+90,y:state.cars[0].y})');await advance(3);
 guest.key('k');guest.key('k');await advance(9);
 assert.deepEqual(horns(0),['hornSurf'],'two presses in one second reach a friend once');
 assert.deepEqual(horns(1),['hornSurf','hornSurf'],'and never echo back');
 const close=played[0].find(([cue])=>cue==='hornSurf')[2];
 await advance(66);
 host.key('k');host.key('k');await advance(9);
 assert.deepEqual(horns(1).slice(2),['hornAir']);
 // Farther off it is quieter, and across the map it is gone.
 played[0].length=0;
 const honkFrom=async away=>{
  await advance(66);
  host.run('Object.assign(state.cars[1],{x:state.cars[0].x+'+away+',y:state.cars[0].y,vx:0,vy:0})');
  host.run('hornFrom(1)');await advance(3);
 };
 await honkFrom(700);
 assert.ok(played[0].find(([cue])=>cue==='hornSurf')[2]<close);
 played[0].length=0;
 await honkFrom(3000);
 assert.deepEqual(horns(0),[]);
 // A wreck has no horn.
 host.run('state.cars[1].hp=0');guest.key('k');await advance(9);
 assert.deepEqual(horns(0),[]);
});

test('a horn alone stays on this page',()=>{
 const net=makeFakeNet(),q=mpSetup({net});
 q.run('start()');q.key('k');
 assert.equal(q.run('state.events.some(e=>e.type==="horn")'),false);
});

const ROOM='lcr_mp_room',roomControls=q=>['Arena','Size','Grid','Lives','Skill','Sky','Weather'].map(k=>q.id('room'+k).value);
test('the host finds the room as they last set it up',async()=>{
 const first=mpSetup({net:makeFakeNet()});
 assert.equal(first.storage.has(ROOM),false);
 first.id('friends').click();await first.id('roomCreate').onclick();
 for(const [k,v] of [['Arena','pier'],['Size','full'],['Grid','8'],['Lives','3'],['Skill','hard'],['Sky','1'],['Weather','on']])first.id('room'+k).value=v;
 first.id('roomWeather').dispatch('change');
 const saved=first.storage.get(ROOM);
 assert.deepEqual(JSON.parse(saved),{arena:'pier',size:'full',grid:8,lives:3,skill:'hard',sky:1,weather:true});

 const net=makeFakeNet(),later=mpSetup({net,saved:{[ROOM]:saved}});
 later.id('friends').click();
 assert.deepEqual(roomControls(later),['pier','full','8','3','hard','1','on']);
 await later.id('roomCreate').onclick();
 assert.deepEqual({...net.lastOpts.settings},JSON.parse(saved),'friends see it from the start');
});

test('a damaged or out of date saved room falls back setting by setting',()=>{
 for(const bad of ['{','null','7','[]','{"arena":"moon","size":"full","grid":99,"lives":"x","skill":"__proto__","sky":4,"weather":"yes"}']){
  const q=mpSetup({net:makeFakeNet(),saved:{[ROOM]:bad}});
  q.id('friends').click();
  assert.equal(q.id('roomArena').value,'mall',bad);
  assert.equal(q.id('roomGrid').value,'6',bad);
  assert.equal(q.id('roomSkill').value,'normal',bad);
 }
 const small=mpSetup({net:makeFakeNet(),saved:{[ROOM]:'{"arena":"suburbs","size":"compact","grid":8,"weather":true}'}});
 small.id('friends').click();
 assert.deepEqual([small.id('roomArena').value,small.id('roomGrid').value,small.id('roomWeather').value],['suburbs','4','off']);
});

// The page as a browser serves it, with a service worker to register.
function offlinePage({search='',returning=false}={}){
 const asked=[];
 const q=mpSetup({net:makeFakeNet(),search,page:{protocol:'https:',worker:{controller:returning?{}:null,register:f=>{asked.push(f);return Promise.resolve();}}}});
 return {...q,asked};
}
test('the offline copy waits until an invited friend is out of the room',async()=>{
 const alone=offlinePage();
 alone.windowEvent('load');
 assert.deepEqual(alone.asked,['sw.js'],'everyone else is unchanged');

 const back=offlinePage({search:'?room=KRMZ',returning:true});
 back.windowEvent('load');
 assert.deepEqual(back.asked,['sw.js'],'a returning player still gets updates');

 const invited=offlinePage({search:'?room=KRMZ'});
 invited.windowEvent('load');
 assert.deepEqual(invited.asked,[]);
 await invited.id('roomJoin').onclick();invited.go(30);
 assert.deepEqual(invited.asked,[]);
 invited.id('roomLeave').onclick();
 assert.deepEqual(invited.asked,['sw.js']);
 invited.id('friends').click();invited.id('roomClose').onclick();
 assert.deepEqual(invited.asked,['sw.js'],'once is enough');

 const shy=offlinePage({search:'?room=KRMZ'});
 shy.windowEvent('load');shy.id('roomClose').onclick();
 assert.deepEqual(shy.asked,['sw.js'],'closing the invite counts as leaving');

 const early=offlinePage({search:'?room=KRMZ'});
 early.id('roomClose').onclick();
 assert.deepEqual(early.asked,[],'never before the page has loaded');
 early.windowEvent('load');
 assert.deepEqual(early.asked,['sw.js']);

 const solo=offlinePage({search:'?room=KRMZ'});
 solo.windowEvent('load');solo.run('start()');
 assert.deepEqual(solo.asked,['sw.js'],'a match alone does not need the room');
});

test('the pause menu says how the line is, and copies a report without names or the room',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(400);
 for(const q of [host,guest]){
  assert.equal(q.id('copyLine').hidden,true);
  q.id('pause').click();
  assert.equal(q.id('copyLine').hidden,false);
  assert.equal(q.id('endNote').hidden,false);
 }
 assert.match(guest.id('endNote').textContent,/^Connection good\. \d+ ms\.$/);
 assert.equal(host.id('endNote').textContent,'Connection good.');
 await guest.id('copyLine').onclick();
 assert.equal(guest.id('copyStatus').textContent,'Connection report copied.');
 const text=guest.win._copied,build=guest.run('BUILD_NUM');
 assert.match(text,new RegExp('^Last Car Running connection report\\nBuild '+build+', '));
 assert.match(text,/\nFriend, 2 players, Mall After Midnight\n/);
 assert.match(text,/\nRound trip: middle \d+ ms, 95% within \d+ ms, worst \d+ ms\n/);
 assert.match(text,/\nBetween updates: middle \d+ ms/);
 assert.match(text,/\nCorrections: middle /);
 assert.match(text,/\nWaited for the host 0 times, reconnected 0 times$/);
 for(const secret of ['Mark','Pal',guest.run('mp.roomCode'),guest.run('mp.session.getToken()')])assert.equal(text.includes(secret),false,secret);
 await host.id('copyLine').onclick();
 assert.match(host.win._copied,/\nHost, 2 players, /);
 assert.doesNotMatch(host.win._copied,/Round trip|Corrections/);
 // Without a clipboard the report itself is shown.
 guest.win.navigator.clipboard=null;
 await guest.id('copyLine').onclick();
 assert.match(guest.id('copyStatus').textContent,/connection report/);
 // It follows the line while the menu is open, and goes when the menu does.
 guest.line.down=true;guest.sockets[0].close(1006);await advance(6);
 assert.equal(guest.id('endNote').textContent,'Reconnecting.');
 guest.line.down=false;await advance(130);
 assert.match(guest.id('endNote').textContent,/^Connection /);
 guest.id('again').click();
 assert.equal(guest.id('copyLine').hidden,true);
});

test('a slow or uneven line is called that',()=>{
 const q=mpSetup({net:makeFakeNet()});
 const say=(trip,gap)=>q.run('mp.role="guest";mp.session={lineReport:()=>('+JSON.stringify({rtt:trip&&{mid:trip},gap:gap&&{high:gap},fix:null,reconnects:0})+')};lineNote()');
 assert.equal(say(82,60),'Connection good. 82 ms.');
 assert.equal(say(160,60),'Connection fair. 160 ms.');
 assert.equal(say(60,200),'Connection fair. 60 ms.');
 assert.equal(say(400,60),'Connection poor. 400 ms.');
 assert.equal(say(60,900),'Connection poor. 60 ms.');
 assert.equal(say(null,null),'Checking the connection.');
 q.run('mp.session=null');
 assert.equal(q.run('lineNote()'),'');
});

test('the report names the browser, not the ones it claims to be',()=>{
 const q=mpSetup({net:makeFakeNet()}),name=ua=>q.run('browserName('+JSON.stringify(ua)+')');
 const mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ',win='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ';
 assert.equal(name(mac+'Chrome/143.0.0.0 Safari/537.36'),'Chrome 143 on Mac');
 assert.equal(name(win+'Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0'),'Edge 143 on Windows');
 assert.equal(name(mac+'Version/26.1 Safari/605.1.15'),'Safari 26 on Mac');
 assert.equal(name('Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0'),'Firefox 145 on Linux');
 assert.equal(name(''),'Unknown browser');
});

test('the pause menu alone has no connection report',()=>{
 const q=mpSetup({net:makeFakeNet()});
 q.run('start()');q.go(5);q.id('pause').click();
 assert.equal(q.run('mode'),'paused');
 assert.equal(q.id('copyLine').hidden,true);
});

test('somebody new to the room sees the score, and a new room starts from nothing',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(204);
 host.run('for(const c of state.cars)if(c.id)c.hp=0');await advance(12);
 for(const q of [host,guest])q.id('mpBackRoom').onclick();
 guest.run('leaveMpRoom()');await deliver();
 guest.id('roomCodeInput').value=host.run('mp.roomCode');
 await guest.id('roomJoin').onclick();await deliver();
 assert.equal(guest.id('roomScore').hidden,false);
 assert.equal(guest.id('roomScore').textContent,'Rounds won: Mark 1, Pal 0.');
 // The room is lost, and its count goes with it.
 host.run('mp.waits=3');
 host.line.down=true;host.sockets.at(-1).close(1006);await deliver();await advance(930);
 host.line.down=false;
 await host.id('roomCreate').onclick();await deliver();
 assert.equal(host.run('mp.rounds'),0);
 assert.equal(host.run('mp.waits'),0);
});

test('a line lost on the results screen says so there',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(204);
 host.run('for(const c of state.cars)if(c.id)c.hp=0');await advance(12);
 guest.line.down=true;guest.sockets[0].close(1006);await deliver();
 assert.equal(guest.id('endNote').textContent,'Reconnecting. Rounds won: Mark 1, Pal 0.');
 guest.line.down=false;await advance(130);
 assert.equal(guest.id('endNote').textContent,'Rounds won: Mark 1, Pal 0.');
 guest.line.down=true;guest.sockets.at(-1).close(1006);await deliver();await advance(930);
 assert.equal(guest.id('mpBackRoom').hidden,true);
 assert.equal(guest.id('endNote').hidden,false);
 assert.equal(guest.id('endNote').textContent,'Could not reconnect to the room. Rounds won: Mark 1, Pal 0.');
});

test('without WebGL a friend keeps the crown and protected labels',()=>{
 const net=makeFakeNet(),q=mpSetup({net});
 q.run('start()');q.go(3);
 q.win.written=[];
 const label=setup=>{
  q.win.written.length=0;
  q.run('state.humans=[0,1];state.crown=null;state.cars[1].rivalName="Pal";state.cars[1].safeUntil=0;state.time=9;'+setup+';{const w=g.fillText;g.fillText=t=>written.push(t);car(state.cars[1]);g.fillText=w;}');
  return q.win.written[0];
 };
 assert.match(label(''),/^◆ Pal$/i);
 assert.match(label('state.crown={id:1,end:20,span:15}'),/^◆ CROWN  Pal$/i);
 assert.equal(label('state.cars[1].safeUntil=20'),'PROTECTED');
 assert.doesNotMatch(label('delete state.humans'),/◆/);
});

test('a Friends guest keeps a fusion through held fire and can cancel and re-arm it',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(201);
 host.run("state.pickups=[];W.pickup(state.cars[1],'scatter');W.pickup(state.cars[1],'seeker');for(const c of state.cars.slice(2))c.frozen=50");
 await advance(9);
 guest.key('i');guest.key('Enter');
 assert.equal(guest.run('myCar().fusion'),'swarm');
 await advance(12);
 assert.equal(host.run('state.cars[1].fusion'),'swarm');
 assert.equal(guest.id('ammo').textContent,'SWARM ×3');
 guest.key(' ');await advance(51);guest.key(' ','keyup');await advance(6);
 for(const q of [host,guest]){
  assert.equal(q.run('state.cars[1].scatter'),2);
  assert.equal(q.run('state.cars[1].seeker'),1);
  assert.equal(q.run('state.cars[1].fusion'),'swarm');
  assert.equal(q.run('state.cars[0].fusion'),undefined);
 }
 assert.equal(guest.id('ammo').textContent,'SWARM ×1');
 guest.key('1');await advance(9);
 assert.equal(host.run('state.cars[1].fusion'),undefined);
 assert.equal(host.run('state.cars[1].scatter'),2);
 guest.key('i');guest.key('Enter');await advance(9);
 assert.equal(host.run('state.cars[1].fusion'),'swarm');
 guest.key(' ');await advance(10);guest.key(' ','keyup');await advance(9);
 for(const q of [host,guest]){
  assert.equal(q.run('state.cars[1].fusion'),undefined);
  assert.equal(q.run('state.cars[1].scatter'),1);
  assert.equal(q.run('state.cars[1].seeker'),0);
 }
});

test('holding Fire after a guest plants Wide Load never detonates it or spends another bomb',async()=>{
 const {host,guest,advance,start}=await connectedGames();
 await start();await advance(201);
 host.run("state.pickups=[];W.pickup(state.cars[1],'remote');W.pickup(state.cars[1],'mortar');for(const c of state.cars.slice(2))c.frozen=50");
 await advance(9);
 guest.key('i');guest.key('Enter');await advance(9);
 assert.equal(host.run('state.cars[1].fusion'),'wideload');
 guest.key(' ');await advance(69);
 assert.equal(host.run('state.remotes[0]?.radius'),185);
 assert.equal(host.run('state.cars[1].remote'),2);
 guest.key(' ','keyup');await advance(6);guest.key(' ');await advance(45);
 assert.equal(host.run('state.remotes.length'),0);
 assert.equal(host.run('state.cars[1].remote'),2);
 assert.equal(host.run('state.cars[1].mortar'),1);
 assert.equal(guest.id('ammo').textContent,'WIDE LOAD ×1');
 guest.key(' ','keyup');await advance(9);guest.key(' ');await advance(15);
 assert.equal(host.run('state.remotes[0]?.radius'),185);
 assert.equal(host.run('state.cars[1].mortar'),0);
 assert.equal(host.run('state.cars[1].fusion'),undefined);
});
