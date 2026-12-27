'use strict';
// Hillcrest used to stand on flat-topped blocks with ramps between them. The
// Pier and the Airport still do, so tests of cliffs and ramps keep that ground.
const A=require('../dist/arenas.js');
const flat=(x,y,w,h,z)=>({kind:'plateau',x,y,w,h,z,style:'terrace',name:''});
const ramp=(x,y,w,h,axis,z0,z1)=>({kind:'slope',x,y,w,h,axis,z0,z1,style:'hillroad'});
module.exports=function slabs(s){
 s.hills=[
  flat(-2750,-2050,2350,1450,95),ramp(-2150,-620,400,600,'y',95,0),ramp(-420,-1550,620,400,'x',95,0),
  flat(1100,-2200,3000,1450,185),ramp(140,-1550,980,400,'x',0,185),ramp(3450,-770,400,1000,'y',185,0),
  flat(-2850,1650,1700,1200,110),ramp(-2550,950,400,720,'y',0,110),ramp(-1170,2150,670,400,'x',110,0)
 ];
 const z=(x,y)=>A.terrainAt(s,x,y).z;
 for(const p of s.props)if(p.bridge===undefined)p.baseZ=z(p.x+p.w/2,p.y+p.h/2);
 for(const q of [...s.pickups,...s.pads,...s.portals])if(q.deck===undefined)q.z=z(q.x,q.y);
 for(const h of s.hazards)h.baseZ=z(h.x,h.y);
 for(const c of s.cars)if(!(c.deck>=0))c.z=c.roadZ=z(c.x,c.y);
 return s;
};
