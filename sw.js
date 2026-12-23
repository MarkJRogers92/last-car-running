'use strict';
const CACHE='lcr-v59',ASSETS_CACHE='lcr-assets-v59',AUDIO_CACHE='lcr-audio-v34';
const version=CACHE.slice('lcr-v'.length),assetsVersion=ASSETS_CACHE.slice('lcr-assets-v'.length),audioVersion=AUDIO_CACHE.slice('lcr-audio-v'.length);
const shellAssets=[
 'style.css','garage-lineup.webp','manifest.webmanifest','icon.png',
 ...'arenas shows world sky roadgl landmarks props streets dressing show-fx scene3d sound atlas sprint game'.split(' ').map(name=>name+'.js')
];
const heavyAssets='materials effects car-meshes prop-models yard-models landmark-meshes'.split(' ').map(name=>name+'.js');
const audio=[
 'bgm','bgm-boss','bgm-suburbs',
 ...'drop emp explode freeze furnace mark rail ram rare rewind smash stoke'.split(' ').map(name=>'sfx-'+name),
 ...'airtime double frozen grudge0 grudge1 grudge2 grudge3 grudge4 grudge5 grudge6 grudge7 hillcrest kiln kiln2 overdrive start surveyor surveyor2 warden warden2 win wreck'.split(' ').map(name=>'vo-'+name)
];
const shellFiles=[new Request(self.registration.scope,{cache:'reload'}),'icon.png',...shellAssets.map(path=>path+'?v='+version)];
const assetFiles=heavyAssets.map(path=>path+'?v='+assetsVersion);
const audioFiles=audio.map(name=>'audio/'+name+'.mp3?v='+audioVersion);

async function fillMissing(name,list){
 const cache=await caches.open(name);
 const missing=[];
 for(const item of list)if(!(await cache.match(item)))missing.push(item);
 if(missing.length)await cache.addAll(missing);
}
function oldCache(k){
 for(const [prefix,v] of [['lcr-v',version],['lcr-assets-v',assetsVersion],['lcr-audio-v',audioVersion]]){
  if(k.startsWith(prefix)&&/^\d+$/.test(k.slice(prefix.length))&&Number(k.slice(prefix.length))<Number(v))return true;
 }
 return false;
}

// Install a complete playable version before retiring previous caches, reusing unchanged asset/audio entries.
self.addEventListener('install',e=>{
 e.waitUntil(Promise.all([
  caches.open(CACHE).then(cache=>cache.addAll(shellFiles)),
  fillMissing(ASSETS_CACHE,assetFiles),
  fillMissing(AUDIO_CACHE,audioFiles)
 ]).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys()
  .then(keys=>Promise.all(keys.filter(oldCache).map(k=>caches.delete(k))))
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
async function serve(req,page){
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
