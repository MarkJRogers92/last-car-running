'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,source}=require('./game-harness.cjs');
const arena=id=>W.create(0,id,'explore','full');

test('the road surface changes pitch gradually between the big jumps',()=>{
 // Follow the actual triangles, sampling the centre line every half metre.
 // Keep abrupt changes of angle above 3.5 degrees below 1% on each map.
 for(const id of ['drivein','ironworks','fossil','suburbs']){
  const s=arena(id);
  let sharp=0,total=0;
  for(const {pts} of s.roads){
   let at=0,last,pitch;
   for(let i=0;i+3<pts.length;i+=2){
    const [x,y,a,b]=pts.slice(i,i+4),len=Math.hypot(a-x,b-y);
    for(;at<len;at+=5){
     const z=A.terrainAt(s,x+(a-x)*at/len,y+(b-y)*at/len).z;
     if(last!==undefined){
      const p=Math.atan((z-last)/5);
      if(pitch!==undefined){total++;if(Math.abs(p-pitch)>3.5*Math.PI/180)sharp++;}
      pitch=p;
     }
     last=z;
    }
    at-=len;
   }
  }
  assert.ok(total>10000&&sharp/total<.01,id+' has '+sharp+' abrupt changes in '+total+' samples');
 }
});

test('the diagonal roads ease into straights and around the central blocks',()=>{
 for(const [id,x,y] of [['drivein',-3990,-387],['fossil',-3000,-1170],['suburbs',585,465],['ironworks',585,465]]){
  const {pts}=arena(id).roads.find(r=>r.pts[0]===x&&r.pts[1]===y);
  let total=0,previous;
  for(let i=0;i+3<pts.length;i+=2){
   const dx=pts[i+2]-pts[i],dy=pts[i+3]-pts[i+1],a=Math.atan2(dy,dx);
   assert.ok(Math.hypot(dx,dy)>1);
   if(previous!==undefined){
    const turn=Math.abs(a-previous);
    assert.ok(turn<.11,id+' sharp corner at '+pts[i]+','+pts[i+1]);
    total+=turn;
   }
   previous=a;
  }
  assert.ok(total>1.5,id+' keeps its bends');
 }
});

test('the kerbs meet at both edges of every chord and the dashes keep their spacing',()=>{
 const s=arena('drivein'),road=s.roads.find(r=>r.pts[0]===-3990);
 const root={LCRProps:require('../dist/props.js')};
 vm.runInNewContext(source('streets.js'),root);
 const sides=[[],[]],dashes=[];
 root.LCRStreets.pavement({s:{arena:'drivein',roads:[road],props:[],pads:[],portals:[],pickups:[]},
  group:(x,y,r,draw)=>draw(),face:(pts,c)=>{
   if(c==='#a98672')sides[(sides[0].length+sides[1].length)%2].push(pts);
   if(c==='#ffcb6a')dashes.push(pts);
  }});
 const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 for(const side of sides){
  assert.ok(side.length>100);
  for(let i=1;i<side.length;i++){
   assert.ok(gap(side[i-1][1],side[i][0])<1e-6);
   assert.ok(gap(side[i-1][2],side[i][3])<1e-6);
  }
 }
 const length=dashes.reduce((sum,p)=>sum+(gap(p[0],p[1])+gap(p[2],p[3]))/2,0);
 let run=0;
 for(let i=2;i<road.pts.length;i+=2)run+=gap(road.pts.slice(i-2,i),road.pts.slice(i,i+2));
 assert.ok(Math.abs(length-run*34/88)<34);
});
