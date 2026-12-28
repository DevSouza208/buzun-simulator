import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CAMERA_FRAMING,normalizeCameraFraming,adjustCameraFraming,calmFraming,chaseMotion} from '../src/comfort.js';
import {chaseFraming} from '../src/frame-timing.js';
import {loadCameraFraming,saveCameraFraming,CAMERA_FRAMING_STORAGE_KEY} from '../src/settings.js';

test('enquadramento padrão mais baixo e próximo, sem mudar FOV ou mira',()=>{
  for(const aspect of [.5,1.8])for(const base of [calmFraming(aspect),chaseFraming(aspect,0,40),chaseFraming(aspect,40,40)]){
    const tuned=adjustCameraFraming(base);
    assert.ok(Math.abs(tuned.height-base.height*.65)<1e-9);
    assert.ok(Math.abs(tuned.distance-base.distance*.85)<1e-9);
    assert.equal(tuned.fov,base.fov);
    assert.equal(tuned.lookAhead,base.lookAhead);
    assert.deepEqual(adjustCameraFraming(base,{height:100,distance:100}),base);
    const higher=adjustCameraFraming(base,{height:125,distance:85});
    assert.ok(higher.height>tuned.height);
    assert.equal(higher.distance,tuned.distance);
  }
});

test('ajustes da câmera são independentes, limitados e persistentes',()=>{
  const values=new Map();
  const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  assert.deepEqual(loadCameraFraming(storage),DEFAULT_CAMERA_FRAMING);
  assert.deepEqual(normalizeCameraFraming({height:null,distance:'oops'}),DEFAULT_CAMERA_FRAMING);
  assert.deepEqual(saveCameraFraming(storage,{height:10,distance:145}),{height:45,distance:130});
  assert.deepEqual(loadCameraFraming(storage),{height:45,distance:130});
  assert.deepEqual(saveCameraFraming(storage,{height:'72',distance:88}),{height:72,distance:88});
  assert.deepEqual(loadCameraFraming(storage),{height:72,distance:88});
  values.set(CAMERA_FRAMING_STORAGE_KEY,'invalid');
  assert.deepEqual(loadCameraFraming(storage),DEFAULT_CAMERA_FRAMING);
});

test('ajuste de câmera aplicado imediatamente também durante a pausa',()=>{
  const arm={},car={yaw:0,speed:0,gear:'P'};
  const base=calmFraming(16/9);
  chaseMotion(arm,car,base,0,true,true);
  const newFrame=adjustCameraFraming(base,{height:60,distance:80});
  const pose=chaseMotion(arm,car,newFrame,0,true,true);
  assert.equal(pose.height,newFrame.height);
  assert.equal(pose.distance,newFrame.distance);
});
