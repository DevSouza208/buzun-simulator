import test from 'node:test';
import assert from 'node:assert/strict';
import {textureLevel,textureSize,textureBytes,distanceToBounds,createTextureStreaming,worldTexture} from '../src/texture-streaming.js';
function texture(w=1024,h=w){
  return {isTexture:true,isCanvasTexture:true,image:{width:w,height:h},generateMipmaps:true,disposals:0,dispose(){this.disposals++;}};
}
const resize=(_source,width,height)=>({width,height});
test('texture tiers preserve originals, aspect and stable transitions',()=>{
  assert.deepEqual([0,55,150,300].map(d=>textureLevel(d)),[0,1,2,3]);
  assert.equal(textureLevel(35,0),0);assert.equal(textureLevel(25,1),1);
  assert.deepEqual(textureSize(2048,1024,2),[512,256]);
  assert.deepEqual(textureSize(256,128,3),[128,64]);
  assert.equal(textureBytes(1024,1024,false),4194304);
  assert.equal(distanceToBounds({min:[0,0,0],max:[32,32,32]},[35,5,5]),3);
});
test('shared texture picks closest consumer, delays downgrade, releases and restores',()=>{
  const t=texture(),source=t.image,stream=createTextureStreaming({resize,scanMs:0});
  let uses=[[t,200],[t,10]],tick=now=>stream.tick(now,()=>uses);
  tick(0);assert.equal(t.image,source);
  uses=[[t,180]];tick(100);tick(1700);assert.equal(t.disposals,0);
  tick(2000);assert.equal(t.image.width,256);assert.equal(t.disposals,1);
  uses=[[t,5]];tick(2010);assert.equal(t.image,source);assert.equal(t.disposals,2);
  uses=[];tick(2100);tick(5101);assert.equal(stream.stats.idle,1);assert.equal(stream.stats.bytes,0);
  uses=[[t,5]];tick(5102);assert.equal(t.image,source);assert.equal(stream.stats.idle,0);
});
test('only one upgrade per frame and no managed texture for shader data or vehicles',()=>{
  const a=texture(),b=texture(),stream=createTextureStreaming({resize,scanMs:0});
  let uses=[[a,300],[b,300]];
  stream.tick(0,()=>uses);stream.tick(2000,()=>uses);stream.tick(2001,()=>uses);
  assert.equal(a.image.width,128);assert.equal(b.image.width,128);
  uses=[[a,10],[b,12]];
  stream.tick(2010,()=>uses);assert.equal(a.image.width,1024);assert.equal(b.image.width,128);
  stream.tick(2011,()=>uses);assert.equal(b.image.width,1024);
  assert.equal(worldTexture({...a,isDataTexture:true}),false);
  assert.equal(worldTexture({...a,isCanvasTexture:false}),false);
});
test('soft memory budget sacrifices distant texture tiers, not close atlas quality',()=>{
  const near=texture(2048),far=texture(2048),stream=createTextureStreaming({resize,scanMs:0,budgetMB:22.0});
  // Far 2k source starts at 1k naturally, with pressure it is cut further.
  stream.tick(0,()=>[[near,4],[far,120]]);
  assert.equal(near.image.width,2048);
  assert.equal(far.image.width,256);
});
