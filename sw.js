'use strict';
const CACHE='lcr-v110',ASSETS_CACHE='lcr-assets-v59',AUDIO_CACHE='lcr-audio-v34';
const version=CACHE.slice('lcr-v'.length),assetsVersion=ASSETS_CACHE.slice('lcr-assets-v'.length),audioVersion=AUDIO_CACHE.slice('lcr-audio-v'.length);
// Keep the replay format, renderer, rear view, HUD and Friends client in the same update. Reuse cached art and audio.
const shellAssets=[
 'drivers.css','drivers.js','signal.css','signal.js','tapes.js','night.css','night.js','collapse.js','collapse-fx.js','stunts.js','highlight.js','night/wheel.webp','night/sleeve.webp',
 'style.css','garage-lineup.webp','manifest.webmanifest','icon.png','bungee.woff2','barlow-condensed-600.woff2','barlow-condensed-800.woff2',
 ...'airfield airfield-fx land arenas hills shows dynamics impact motion world sky sectors roadgl landmarks props streets dressing show-fx wildlife fittings scene3d sound atlas sprint airwaves panel-damage traffic traffic-fx race routes net game'.split(' ').map(name=>name+'.js')
];
// The build that last changed each big file. One that has not changed keeps its
// number here and where it is loaded, so nobody downloads it twice. The cache
// keeps its name for the same reason.
const heavyAssets={
 materials:107,effects:93,'prop-models':92,'yard-models':93,'combat-models':71.1,'signal-models':76,'landmark-models':96,'landmark-meshes':96,'airport-models':96,
 'car-0':60,'car-1':60,'car-2':80,'car-3':81,'car-4':81,'car-5':60,'car-6':80,'car-7':60,'car-8':81,'car-9':80,'car-10':81
};
const audio=[
 'bgm','bgm-boss','bgm-suburbs',
 ...'drop emp explode freeze furnace mark rail ram rare rewind smash stoke'.split(' ').map(name=>'sfx-'+name),
 ...'airtime double engines frozen grudge0 grudge1 grudge2 grudge3 grudge4 grudge5 grudge6 grudge7 hillcrest kiln kiln2 mayday overdrive redeye start surveyor surveyor2 warden warden2 win wreck'.split(' ').map(name=>'vo-'+name)
];
const shellFiles=[new Request(self.registration.scope,{cache:'reload'}),'icon.png',...shellAssets.map(path=>path+'?v='+(path.startsWith('night/')?'77':version)),
 ...'frankie calder june surveyor marrow kiln rosie johnny mona kit knox'.split(' ').map(id=>'drivers/'+id+'.webp?v=73'),
 'drivers/warden.webp?v=85',
 ...'frankie calder june surveyor marrow kiln rosie johnny mona kit knox bus cassette laurel boombox cover'.split(' ').map(id=>'signal/'+id+'.webp?v=76')];
const assetFiles=Object.entries(heavyAssets).map(([name,v])=>name+'.js?v='+v);
const audioFiles=[
 ...Array.from({length:11},(_,i)=>'night/engine'+i+'.mp3?v=77'),
 ...'head side shear air wall roof glass drag roll mall fossil drivein ironworks suburbs pier airport strain camera arena chain'.split(' ').map(name=>'night/fx-'+name+'.mp3?v=77'),
 ...'challenge answer offer join turn name versus feud pa'.split(' ').flatMap(prefix=>Array.from({length:prefix==='pa'?8:11},(_,i)=>'night/vo-'+prefix+i+'.mp3?v=77')),
 ...['call','ahead','behind','down','up','news'].flatMap(kind=>Array.from({length:11},(_,i)=>'signal/vo-'+kind+i+'.mp3?v=76')),
 ...Array.from({length:6},(_,i)=>'signal/vo-leak'+i+'.mp3?v=76'),
 ...Array.from({length:12},(_,i)=>'signal/vo-dial'+i+'.mp3?v=76'),
 ...Array.from({length:7},(_,i)=>'signal/vo-tape'+i+'.mp3?v=76'),'signal/vo-after.mp3?v=76',
 ...'tuner rewind gridDown gridUp gate arc magnet water steam bell metal award dialIn'.split(' ').map(name=>'signal/fx-'+name+'.mp3?v=76'),
 ...'sidecut tow confetti hairpin pulse afterburn riptide crossfire eruption crane saucer bowl twister wheel repair breaker shield scatterFire seekerFire mortarFire remotePlant mineDrop cloak blowoff landing jetblast touchdown gust turbine'.split(' ').map(name=>'fm/sfx-'+name+'.mp3?v=75'),
 ...'bgm-grudge bgm-duel sfx-fare sfx-kickback sfx-crossing sfx-reentry sfx-crown sfx-payback sfx-showdown'.split(' ').map(name=>'radio/'+name+'.mp3?v=74'),
 ...Array.from({length:11},(_,i)=>'radio/vo-rematch'+i+'.mp3?v=74'),
 ...audio.map(name=>'audio/'+name+'.mp3?v='+audioVersion),
 ...['grudge','crown','returning','duel','win'].flatMap(kind=>Array.from({length:11},(_,i)=>'drivers/vo-'+kind+i+'.mp3?v=73'))
];

// Save the offline copy in small batches. The live page still loads its
// current grid immediately and never waits for these background requests.
async function fill(name,list){
 const cache=await caches.open(name);
 for(let i=0;i<list.length;i+=4){
  const batch=list.slice(i,i+4);
  if(name===CACHE){await cache.addAll(batch);continue;}
  const hits=await Promise.all(batch.map(item=>cache.match(item)));
  const missing=batch.filter((_,j)=>!hits[j]);
  if(missing.length)await cache.addAll(missing);
 }
}
async function installGame(){
 const core=path=>path.startsWith('audio/sfx-')||path.startsWith('audio/vo-start.');
 const art=path=>typeof path==='string'&&/^(drivers|signal)\//.test(path);
 await fill(CACHE,shellFiles.filter(path=>!art(path)));
 await fill(AUDIO_CACHE,audioFiles.filter(core));
 await fill(ASSETS_CACHE,assetFiles);
 await fill(CACHE,shellFiles.filter(art));
 await fill(AUDIO_CACHE,audioFiles.filter(path=>!core(path)));
 await self.skipWaiting();
}
function oldCache(k){
 for(const [prefix,v] of [['lcr-v',version],['lcr-assets-v',assetsVersion],['lcr-audio-v',audioVersion]]){
  if(k.startsWith(prefix)&&/^\d+$/.test(k.slice(prefix.length))&&Number(k.slice(prefix.length))<Number(v))return true;
 }
 return false;
}

// Big files that a newer copy has replaced.
async function dropReplaced(){
 const cache=await caches.open(ASSETS_CACHE),wanted=new Set(assetFiles.map(path=>new URL(path,self.registration.scope).href));
 for(const req of await cache.keys())if(!wanted.has(req.url))await cache.delete(req);
}

// Install a complete playable version before retiring previous caches, reusing unchanged asset/audio entries.
self.addEventListener('install',e=>{
 e.waitUntil(installGame());
});
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys()
  .then(keys=>Promise.all(keys.filter(oldCache).map(k=>caches.delete(k))))
  .then(dropReplaced)
  .then(()=>self.clients.claim()));
});

// Media elements can request just part of a track, even when starting at byte zero.
async function audioRange(response,header){
 const range=/^bytes=(\d*)-(\d*)$/.exec(header);
 if(!range||(!range[1]&&!range[2]))return response;
 const data=await response.arrayBuffer(),n=data.byteLength;
 const start=range[1]?Number(range[1]):Math.max(0,n-Number(range[2]));
 const end=range[1]&&range[2]?Math.min(n-1,Number(range[2])):n-1;
 if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}});
 return new Response(data.slice(start,end+1),{status:206,headers:{
  'Content-Type':response.headers.get('Content-Type')||'audio/mpeg','Accept-Ranges':'bytes',
  'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+n
 }});
}
// Full-length songs are optional. Store just the ones played, with one full
// download shared by the browser's overlapping byte-range requests.
const songs=new Set('mall ironworks pier drivein suburbs fossil airport sprint boss'.split(' ').map(id=>self.registration.scope+'fm/'+id+'.mp3?v=75'));
for(const id of ['deciding','callout','laststop'])songs.add(self.registration.scope+'signal/'+id+'.mp3?v=76');
for(const id of ['overtime','press'])songs.add(self.registration.scope+'night/'+id+'.mp3?v=77');
const loading=new Map();
// A media element can start before install. The browser may then satisfy a
// full fetch with that element's cached 206. Cache Storage only accepts a
// whole song. Verify both the declared range and the actual body first.
async function fetchSong(url){
 for(let attempt=0;attempt<2;attempt++){
  const r=await fetch(url,attempt?{cache:'reload'}:undefined);
  if(r.status!==206)return r;
  const range=/^bytes 0-(\d+)\/(\d+)$/i.exec(r.headers.get('Content-Range'));
  if(range&&Number(range[1])+1===Number(range[2])){
   const data=await r.arrayBuffer().catch(()=>null);
   if(data&&data.byteLength===Number(range[2]))return new Response(data,{headers:{
    'Content-Type':r.headers.get('Content-Type')||'audio/mpeg',
    'Content-Length':String(data.byteLength),'Accept-Ranges':'bytes'
   }});
  }
 }
 throw Error('Incomplete song download');
}
async function songResponse(url){
 const cache=await caches.open(AUDIO_CACHE);
 const saved=await cache.match(url);
 if(saved)return saved;
 if(!loading.has(url)){
  const job=fetchSong(url).then(async response=>{
   if(response.status===200)await cache.put(url,response.clone()).catch(()=>{});
   return response;
  }).finally(()=>loading.delete(url));
  loading.set(url,job);
 }
 return (await loading.get(url)).clone();
}
// The first song can start before this worker takes control.
self.addEventListener('message',e=>{
 if(e.data?.type==='save-song'&&songs.has(e.data.url))e.waitUntil(songResponse(e.data.url).catch(()=>{}));
});
async function serve(req,page){
 if(songs.has(req.url)){
  const song=await songResponse(req.url),range=req.headers.get('range');
  return range&&song.status===200?audioRange(song,range):song;
 }
 if(page){
  const cache=await caches.open(CACHE);
  // Check for a newer release online, retaining the last complete page for offline launches.
  try{const res=await fetch(req);if(res.ok)return res;}catch(_){}
  return (await cache.match('./'))||Response.error();
 }
 let hit=null;
 for(const name of [CACHE,ASSETS_CACHE,AUDIO_CACHE]){
  const cache=await caches.open(name);
  hit=await cache.match(req);
  if(hit)break;
 }
 if(!hit)return fetch(req);
 const range=req.headers.get('range');
 return range&&new URL(req.url).pathname.endsWith('.mp3')?audioRange(hit,range):hit;
}
self.addEventListener('fetch',e=>{
 const req=e.request,scope=self.registration.scope;
 if(req.method!=='GET'||!req.url.startsWith(scope))return;
 const path=req.url.slice(scope.length).split('?')[0];
 const page=req.mode==='navigate'&&(path===''||path==='index.html');
 e.respondWith(serve(req,page));
});
