'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {source}=require('./game-harness.cjs');

const scope='https://example.test/last-car-running/';
function worker({fail=false}={}){
 const hooks={},keys=['lcr-v53','lcr-v54','lcr-v55','lcr-v55-else','another-app-v10'],deleted=[],files=[];
 let claimed=false,skipped=false;
 const self={registration:{scope},clients:{claim(){claimed=true;}},skipWaiting(){skipped=true;},addEventListener:(k,f)=>hooks[k]=f};
 const cache={
  async addAll(list){if(fail)throw Error('short download');assert.equal(list[0].url,scope);assert.equal(list[0].cache,'reload');files.push('./',...list.slice(1));},
  async match(req){
   const key=typeof req==='string'?req:req.url.slice(scope.length);
   if(files.includes(key))return new Response(key.endsWith('v=34')?'0123456789':'snapshot');
  }
 };
 const caches={keys:async()=>keys,open:async k=>{assert.equal(k,'lcr-v54');return cache;},delete:async k=>deleted.push(k)};
 vm.runInNewContext(source('sw.js'),{self,caches,fetch:async()=>{throw Error('offline');},URL,Response,Request});
 async function emit(name,request){
  let job;hooks[name]({request,waitUntil:p=>{job=p;},respondWith:p=>{job=p;}});
  return await job;
 }
 return {emit,files,deleted,skipped:()=>skipped,claimed:()=>claimed};
}

test('first install keeps every shell file and bundled sound available before taking control',async()=>{
 const w=worker();await w.emit('install');assert.equal(w.skipped(),true);
 assert.equal(w.files.length,new Set(w.files).size);
 const root=path.resolve(__dirname,'../dist');
 for(const url of w.files)assert.ok(fs.existsSync(path.join(root,url.split('?')[0])),url);
 for(const [,url] of source('index.html').matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(w.files.includes(url),url);
 for(const [,url] of source('style.css').matchAll(/url\(([^)]+)\)/g))assert.ok(w.files.includes(url),url);
 for(const file of fs.readdirSync(path.join(root,'audio')).filter(f=>f.endsWith('.mp3')))assert.ok(w.files.includes('audio/'+file+'?v=34'),file);
 await w.emit('activate');assert.deepEqual(w.deleted,['lcr-v53']);assert.equal(w.claimed(),true);
 for(const route of ['','?via=home','index.html','index.html?test']){
  const res=await w.emit('fetch',{url:scope+route,mode:'navigate',method:'GET'});
  assert.equal(await res.text(),'snapshot');
 }
 assert.equal(await w.emit('fetch',new Request('https://example.test/other/game.js')),undefined);
});
test('failed install leaves the previous version active',async()=>{
 const w=worker({fail:true});
 await assert.rejects(w.emit('install'),/short download/);
 assert.equal(w.skipped(),false);assert.equal(w.claimed(),false);assert.deepEqual(w.deleted,[]);
});
test('offline music satisfies browser byte ranges without caching partial tracks',async()=>{
 const w=worker();await w.emit('install');
 for(const [range,data,status] of [['bytes=0-1','01',206],['bytes=5-','56789',206],['bytes=-3','789',206],['bytes=11-','',416]]){
  const res=await w.emit('fetch',new Request(scope+'audio/bgm.mp3?v=34',{headers:{Range:range}}));
  assert.equal(res.status,status);
  assert.match(res.headers.get('Content-Range'),/\/10$/);
  assert.equal(await res.text(),data);
 }
});
