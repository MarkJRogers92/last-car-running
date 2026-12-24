// A local movie made from the same 3D frame as the replay. The WebGL
// backbuffer must be copied before the browser presents it. No screen,
// microphone, tab capture, network upload, or recording during a match.
(function(root){
'use strict';
function supported(){
 return !!(root.MediaRecorder&&root.HTMLCanvasElement?.prototype?.captureStream&&root.URL?.createObjectURL);
}
function recorder(stream,hasAudio){
 const Recorder=root.MediaRecorder;
 const formats=hasAudio?
  ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']:
  ['video/mp4;codecs=avc1.42E01F','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
 for(const mimeType of formats){
  try{
   if(Recorder.isTypeSupported&&!Recorder.isTypeSupported(mimeType))continue;
   return new Recorder(stream,{mimeType,videoBitsPerSecond:6300000,audioBitsPerSecond:128000});
  }catch(_){}
 }
 return new Recorder(stream);
}
function create($,audio){
 const save=$('saveWreck'),share=$('shareWreck'),status=$('clipStatus'),wheel=$('goldenWheel');
 let generation=0,file=null,url=null,active=null;
 function note(text){
  status.hidden=!text;status.textContent=text;
 }
 function reset(){
  generation++;
  active?.stop(false);
  if(url)root.URL.revokeObjectURL(url);
  file=url=active=null;
  note('');share.hidden=true;save.disabled=false;save.textContent='Save video';
 }
 function download(){
  if(!url)return;
  const a=document.createElement('a');a.href=url;a.download=file.name;a.rel='noopener';
  document.body.append(a);a.click();a.remove();
 }
 function saveFile(blob,title){
  const ext=blob.type.includes('mp4')?'mp4':'webm';
  const name='Last Car Running - '+title.replace(/[^A-Za-z0-9 -]/g,'')+'.'+ext;
  const type=ext==='mp4'?'video/mp4':'video/webm';
  file=new File([blob],name,{type});
  url=root.URL.createObjectURL(file);
  save.textContent='Download again';
  if(root.navigator?.share&&root.navigator.canShare){
   try{share.hidden=!root.navigator.canShare({files:[file]});}catch(_){}
  }
  note(ext.toUpperCase()+' ready. '+(file.size/1048576).toFixed(1)+' MB');
  download();
 }
 share.onclick=async()=>{
  if(!file||share.hidden)return;
  const id=generation;
  try{await root.navigator.share({files:[file],title:'Last Car Running'});}
  catch(e){if(id===generation&&e.name!=='AbortError')note('Sharing unavailable. Download the video instead.');}
 };
 function record(info,portrait){
  if(!supported()||active)return;
  const id=++generation,canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false});
  const w=canvas.width=portrait?720:1280,h=canvas.height=portrait?1280:720;
  const parts=[];let stream,bus,rec,started=false,stopped=false,keep=false,frames=0,stamp=-Infinity;
  const done=()=>{
   if(stream)for(const t of stream.getVideoTracks())t.stop();
   bus?.close();bus=null;
   if(id===generation){save.disabled=false;active=null;}
  };
  const fail=()=>{
   if(id!==generation)return;
   note('Video unavailable here. You can still watch the replay.');
  };
  try{
   stream=canvas.captureStream(30);
   bus=audio?.recordBus?.();
   if(bus)for(const t of bus.stream.getAudioTracks())stream.addTrack(t);
   rec=recorder(stream,!!bus);
  }catch(_){done();fail();return;}
  rec.ondataavailable=e=>{if(e.data?.size)parts.push(e.data);};
  rec.onerror=()=>{keep=false;stopped=true;done();fail();};
  rec.onstop=()=>{
   done();
   if(!keep||id!==generation)return;
   if(frames<4||!parts.length){fail();return;}
   try{saveFile(new Blob(parts,{type:rec.mimeType||parts[0].type}),info.title);}
   catch(_){fail();}
  };
  save.disabled=true;
  function stop(complete){
   if(stopped)return;
   stopped=true;
   keep=!!complete;
   if(id===generation)note(keep?'Finishing your video…':'Recording cancelled.');
   try{if(started&&rec.state!=='inactive')rec.stop();else done();}catch(_){done();fail();}
  }
  const frame=(road,hud,progress,clock)=>{
   if(stopped||clock-stamp<26)return;
   stamp=clock;
   const scale=Math.max(w/hud.width,h/hud.height),width=hud.width*scale,height=hud.height*scale;
   const x=(w-width)/2,y=(h-height)/2;
   try{
    g.fillStyle='#080709';g.fillRect(0,0,w,h);
    if(road&&!road.hidden&&road.width)g.drawImage(road,x,y,width,height);
    g.drawImage(hud,x,y,width,height);
    // Use the same screen-printed colors and sign faces as the game. Keep all
    // identification inside safe margins for vertical and landscape videos.
    const bottom=portrait?194:112,top=portrait?106:60;
    g.fillStyle='#11100f';g.fillRect(0,0,w,top);g.fillRect(0,h-bottom,w,bottom);
    g.fillStyle='#ea351d';g.fillRect(0,top-4,w,4);
    g.fillStyle='#ffca37';g.fillRect(0,h-bottom,w*progress,5);
    const text=(s,x,y,size,width,color,face='Bungee')=>{
     g.font=(face==='Bungee'?'400 ':'800 ')+size+'px "'+face+'",sans-serif';
     g.fillStyle=color;g.textBaseline='middle';g.fillText(s.toUpperCase(),x,y,width);
    };
    text('Last Car Running',32,portrait?36:29,portrait?31:22,w-70,'#ffca37');
    if(!portrait)g.textAlign='right';
    text(info.venue,portrait?32:w-32,portrait?76:29,portrait?27:23,w*.66,'#fff3cf','Barlow Condensed');
    g.textAlign='left';
    const size=portrait?108:118,dx=portrait?28:36;
    if(wheel?.naturalWidth)g.drawImage(wheel,dx,h-bottom-size*.3,size,size);
    const inset=dx+size+18;
    text('Wreck of the Night',inset,h-bottom+(portrait?28:23),portrait?26:21,w-inset-32,'#ffedc2','Barlow Condensed');
    text(info.title,inset,h-bottom+(portrait?68:55),portrait?42:36,w-inset-30,'#ffca37');
    text(info.names,portrait?dx:inset,h-(portrait?75:23),portrait?32:25,w-(portrait?dx:inset)-32,'#fff3cf','Barlow Condensed');
    if(portrait)text(info.detail,dx,h-32,26,w-dx-30,'#ffca37','Barlow Condensed');
    if(!started){rec.start();started=true;}
    frames++;
   }catch(_){stop(false);fail();}
  };
  active={frame,stop};
  return active;
 }
 return {reset,record,supported,download,get ready(){return !!url;}};
}
root.LCRHighlight={create};
})(typeof window==='object'?window:globalThis);
