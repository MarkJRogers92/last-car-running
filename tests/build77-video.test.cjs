'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source}=require('./game-harness.cjs');
const title={venue:'Blackwater Pier',title:'Air Mail',names:'Kit × June',detail:'An airborne knockout'};
function kit({fallback=false,disabled=false,fail=false,hidden=false}={}){
 const nodes={},$=name=>nodes[name]??={hidden:true},downloads=[],shared=[],urls=[],revoked=[],recorders=[],canvases=[];
 const closed={video:0,bus:0},pending=[];
 const ctx={fillRect(){},fillText(){},drawImage(){}};
 class Canvas{
  constructor(){canvases.push(this);}
  getContext(){return ctx;}
  captureStream(fps){
   assert.equal(fps,30);
   const video={stop(){closed.video++;}};
   return {getVideoTracks:()=>[video],tracks:[],addTrack(t){this.tracks.push(t);}};
  }
 }
 class Recorder{
  static isTypeSupported(mime){return mime.startsWith(fallback?'video/webm':'video/mp4');}
  constructor(stream,o){if(fail)throw Error('no encoder');this.stream=stream;this.mimeType=o.mimeType;recorders.push(this);this.state='inactive';}
  start(){this.state='recording';}
  stop(){
   this.state='inactive';
   pending.push(()=>{this.ondataavailable({data:new Blob(['frame'],{type:this.mimeType})});this.onstop();});
  }
 }
 const root={Blob,File,URL:{createObjectURL(f){urls.push(f);return 'blob:local-'+urls.length;},revokeObjectURL(u){revoked.push(u);}},
  HTMLCanvasElement:Canvas,MediaRecorder:disabled?undefined:Recorder,
  document:{body:{append(){}},createElement(type){if(type==='canvas')return new Canvas();
   return {click(){downloads.push([this.href,this.download]);},remove(){}};}},
  navigator:{canShare:q=>q.files[0] instanceof File,share(q){shared.push(q.files[0]);}}};
 vm.runInNewContext(source('highlight.js'),root);
 const clips=root.LCRHighlight.create($,{recordBus(){if(hidden)return;return {stream:{getAudioTracks:()=>[{kind:'game'}]},close(){closed.bus++;}};}});
 clips.reset();
 const frames=k=>{for(let i=0;i<5;i++)k.frame({width:240},{width:960,height:640},i/4,i*33);};
 return {clips,$,recorders,canvases,closed,downloads,shared,urls,revoked,frames,drain(){pending.splice(0).forEach(cb=>cb());}};
}
test('a local MP4 exports game audio once, reuses the download, and shares only on a click',async()=>{
 const k=kit(),x=k.clips.record(title,false);
 assert.ok(k.clips.supported());assert.equal(k.clips.record(title,true),undefined);
 assert.deepEqual([k.canvases[0].width,k.canvases[0].height],[1280,720]);
 assert.deepEqual(k.recorders[0].stream.tracks,[{kind:'game'}]);
 k.frames(x);x.stop(true);assert.equal(k.downloads.length,0);k.drain();
 assert.equal(k.clips.ready,true);assert.deepEqual(k.closed,{video:1,bus:1});
 assert.equal(k.downloads[0][1],'Last Car Running - Air Mail.mp4');assert.equal(k.urls[0].type,'video/mp4');
 k.clips.download();assert.deepEqual(k.downloads[0],k.downloads[1]);
 assert.equal(k.shared.length,0);await k.$('shareWreck').onclick();assert.equal(k.shared[0],k.urls[0]);
 k.clips.reset();assert.deepEqual(k.revoked,['blob:local-1']);assert.equal(k.clips.ready,false);
 assert.equal(k.$('shareWreck').hidden,true);assert.equal(k.$('saveWreck').disabled,false);
});
test('silent portrait recording falls back to WebM with no audio track',()=>{
 const k=kit({fallback:true,hidden:true}),x=k.clips.record(title,true);
 assert.deepEqual([k.canvases[0].width,k.canvases[0].height],[720,1280]);
 assert.equal(k.recorders[0].stream.tracks.length,0);k.frames(x);x.stop(true);k.drain();
 assert.equal(k.downloads[0][1],'Last Car Running - Air Mail.webm');assert.equal(k.urls[0].type,'video/webm');
 assert.deepEqual(k.closed,{video:1,bus:0});
});
test('a skipped clip, an early exit, and a late completion from the previous match leave no video',()=>{
 const k=kit();const x=k.clips.record(title);x.stop(false);assert.deepEqual(k.closed,{video:1,bus:1});
 const y=k.clips.record(title);k.frames(y);y.stop(false);k.drain();
 assert.equal(k.downloads.length,0);assert.match(k.$('clipStatus').textContent,/cancelled/);
 const z=k.clips.record(title);k.frames(z);z.stop(true);k.clips.reset();
 const fresh=k.clips.record(title);k.drain();assert.ok(k.$('saveWreck').disabled);
 assert.equal(k.urls.length,0);assert.equal(k.clips.ready,false);
 k.frames(fresh);k.clips.reset();k.drain();assert.deepEqual(k.closed,{video:4,bus:4});assert.equal(k.urls.length,0);
});
test('unsupported, failed, and truncated encoders leave replay usable and release the recording tap',()=>{
 const off=kit({disabled:true});assert.equal(off.clips.supported(),false);assert.equal(off.clips.record(title),undefined);
 const bad=kit({fail:true});assert.equal(bad.clips.record(title),undefined);
 assert.deepEqual(bad.closed,{video:1,bus:1});assert.match(bad.$('clipStatus').textContent,/watch the replay/);
 const short=kit(),x=short.clips.record(title);x.frame(null,{width:100,height:100},0,10);x.stop(true);short.drain();
 assert.equal(short.urls.length,0);assert.deepEqual(short.closed,{video:1,bus:1});
 assert.equal(short.$('saveWreck').disabled,false);
});
