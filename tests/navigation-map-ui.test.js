import test from 'node:test';
import assert from 'node:assert/strict';
import {bindNavigationMap} from '../src/navigation-map.js';

test('minimapa abre a tela cheia; arrastar não teleporta e tocar fecha após destino válido',()=>{
  const original={document:globalThis.document,window:globalThis.window,Path2D:globalThis.Path2D};
  const noop=()=>{};
  class FakePath{moveTo(){}lineTo(){}closePath(){}}
  const ctx=new Proxy({}, {get(obj,key){return obj[key]??noop;},set(obj,key,value){obj[key]=value;return true;}});
  function element(width=600,height=400){
    const events=new Map();
    return {width,height,clientWidth:width,clientHeight:height,open:false,
      addEventListener(type,fn){events.set(type,fn);},
      fire(type,data={}){events.get(type)?.({preventDefault:noop,...data});},
      getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0}),setPointerCapture:noop,focus:noop,
      showModal(){this.open=true;},close(){this.open=false;this.fire('close');}};
  }
  const ids=Object.fromEntries(['minimap-button','minimap-canvas','navigation-dialog','navigation-canvas','navigation-notice','navigation-title','navigation-close','map-zoom-in','map-zoom-out','map-center-player','map-fit'].map(id=>[id,element()]));
  ids['minimap-canvas'].clientWidth=ids['minimap-canvas'].clientHeight=180;
  globalThis.Path2D=FakePath;
  globalThis.document={getElementById:id=>ids[id]};
  globalThis.window={devicePixelRatio:1,addEventListener:noop};
  try{
    const p={x:0,z:0,yaw:0};let opened=0,closed=0,dest=null;
    const map=bindNavigationMap({official:false,network:null,cityIndex:null,getPlayer:()=>p,
      validTeleport:()=>true,onTeleport:pose=>{dest=pose;return true;},onOpen:()=>opened++,onClose:()=>closed++});
    map.drawMini(0,true);
    ids['minimap-button'].fire('click');assert.equal(map.isOpen,true);assert.equal(opened,1);
    const c=ids['navigation-canvas'];
    const pt=(x,y)=>({pointerType:'mouse',pointerId:1,button:0,clientX:x,clientY:y});
    c.fire('pointerdown',pt(300,200));c.fire('pointermove',pt(330,210));c.fire('pointerup',pt(330,210));
    assert.equal(dest,null);assert.equal(map.isOpen,true);
    ids['map-fit'].fire('click');ids['map-zoom-in'].fire('click');ids['map-center-player'].fire('click');
    c.fire('pointerdown',pt(300,200));c.fire('pointerup',pt(300,200));
    assert.ok(dest);assert.equal(map.isOpen,false);assert.equal(closed,1);
    assert.ok(Math.hypot(dest.x,dest.z)<10);
  }finally{
    for(const [k,v] of Object.entries(original)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}
  }
});
