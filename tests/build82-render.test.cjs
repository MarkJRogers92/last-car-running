'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const source=fs.readFileSync(require.resolve('../dist/roadgl.js'),'utf8');

test('Build 82 GPU buffers cover twelve cars throughout lighting shaders',()=>{
 assert.match(source,/uniform vec4 car\[12\],lamps\[12\]/);
 assert.match(source,/uniform vec4 optics\[12\]/);
 assert.match(source,/cars=new Float32Array\(48\),lamps=new Float32Array\(48\),optics=new Float32Array\(48\)/);
 assert.match(source,/const carCount=Math\.min\(s\.cars\.length,cars\.length\/4\)/);
});

test('weather wetness changes puddle coverage and reflections, while fog softens distant geometry',()=>{
 assert.match(source,/uniform vec4 weather; \/\/ wetness, rain, fog, storm/);
 assert.match(source,/\.44-weather\.x\*\.22,.62-weather\.x\*\.22/);
 assert.match(source,/mix\(\(venue==0\?\.62:venue==1\?\.56:venue==3\?\.48:venue==4\?\.56:\.36\),\.91,weather\.x\)/);
 assert.match(source,/mix\(345\.,190\.,weather\.z\)/);
});

test('high beams reach farther and each front lamp can fail independently',()=>{
 assert.match(source,/uniform int brokenLamps/);
 assert.match(source,/float mask=mod\(floor\(kit\.w\),4\.\)/);
 assert.ok(source.includes('q.y<0.?mod(mask,2.):mod(floor(mask/2.),2.);'));
 assert.match(source,/float end=mix\(339\.,455\.,high\)/);
 assert.match(source,/uniform1i\(look\.brokenLamps,o\.lamps\|\|0\)/);
});

test('body deformation, roof crush, exposed engine and four independent wheel poses reach the GPU',()=>{
 assert.match(source,/uniform vec4 dents\[8\]/);
 assert.match(source,/uniform float roof/);
 assert.match(source,/p\.z-=impact\*3\.8/);
 assert.match(source,/inside\*\(1\.8\+3\.2/);
 assert.match(source,/smoothstep\(\.64,\.88,damage\.x\)\*bay\*mask\.r/);
 assert.match(source,/o\.wheels,wi=i\*3/);
});
