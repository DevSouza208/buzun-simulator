import {PROMENADE} from './orla.js?v=0.0.183';
import {streetLighting,lampCenter} from './street-lighting.js?v=0.0.183';
import {walkContacts} from './walk-network.js?v=0.0.183';
import {pointInConvex} from './road-surface.js?v=0.0.183';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { createChunkStream,chunkAt,chunkKey } from './chunks.js?v=0.0.183';
import { officialRoadChunk,officialDrivingHeight,officialRoadBase,PAVEMENT_LIFT,TRAFFIC_LIMITS,ROAD_SIGN,roadSignPose } from './official-roads.js?v=0.0.183';
import { createRoadWorker } from './road-worker-client.js?v=0.0.183';
import { createTrafficSignals } from './traffic-signals.js?v=0.0.183';
import { officialTerrainHeight } from './official-map.js?v=0.0.183';

// The same material/geometry resources are reused by every active chunk.
// A shared world-aligned tile keeps the wave continuous at chunk seams.
function promenadeTile(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#dedacf';ctx.fillRect(0,0,512,512);
  for(const y of [152,256,360]){
    ctx.beginPath();
    for(let x=0;x<=512;x++)ctx.lineTo(x,y+32*Math.sin(x*Math.PI/256));
    ctx.lineWidth=28;ctx.strokeStyle='#3d5960';ctx.stroke();
  }
  ctx.fillStyle='#bd9569';
  for(const y of [60,449])ctx.fillRect(0,y,512,4);
  const tile=new THREE.CanvasTexture(canvas);
  tile.wrapS=THREE.RepeatWrapping;tile.colorSpace=THREE.SRGBColorSpace;
  return tile;
}
function signTexture(draw){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');ctx.scale(2,2);
  draw(ctx);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}
function stopSignTexture(){
  return signTexture(ctx=>{
    const octagon=r=>{ctx.beginPath();for(let i=0;i<8;i++){
      const a=Math.PI/8+i*Math.PI/4,x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }ctx.closePath();};
    octagon(63);ctx.fillStyle='#9c191f';ctx.fill();
    octagon(60);ctx.fillStyle='#fff';ctx.fill();
    octagon(54);ctx.fillStyle='#ba2027';ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 34px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('PARE',64,65,100);
  });
}
function yieldSignTexture(){
  return signTexture(ctx=>{
    const triangle=(scale,color)=>{ctx.beginPath();ctx.moveTo(64-61*scale,56-35*scale);ctx.lineTo(64+61*scale,56-35*scale);ctx.lineTo(64,56+67*scale);ctx.closePath();ctx.fillStyle=color;ctx.fill();};
    triangle(1,'#9c191f');triangle(.955,'#d5222d');triangle(.70,'#fffdf5');
  });
}
function humpSignTexture(){
  return signTexture(ctx=>{
    const diamond=r=>{ctx.beginPath();ctx.moveTo(64,64-r);ctx.lineTo(64+r,64);
      ctx.lineTo(64,64+r);ctx.lineTo(64-r,64);ctx.closePath();};
    diamond(62);ctx.fillStyle='#eab42b';ctx.fill();
    diamond(56);ctx.strokeStyle='#181713';ctx.lineWidth=3;ctx.stroke();
    ctx.beginPath();ctx.moveTo(27,78);ctx.lineTo(42,78);
    ctx.bezierCurveTo(51,78,47,51,64,51);ctx.bezierCurveTo(81,51,77,78,86,78);
    ctx.lineTo(101,78);ctx.lineTo(101,82);ctx.lineTo(27,82);ctx.closePath();
    ctx.fillStyle='#181713';ctx.fill();
  });
}
function speedSignTexture(limit){
  return signTexture(ctx=>{
    const circle=(r,color)=>{ctx.beginPath();ctx.arc(64,64,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
    circle(63,'#9d151b');circle(60,'#d1242b');circle(47,'#fffdf5');
    ctx.fillStyle='#181713';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 47px Arial, sans-serif';ctx.fillText(String(limit),64,58,84);
    ctx.font='bold 15px Arial, sans-serif';ctx.fillText('km/h',64,87);
  });
}
export function createOfficialRoadRender(scene,network){
  const group=new THREE.Group();group.name='official-road-chunks';scene.add(group);
  const palette={asphalt:'#42494a',sidewalk:'#b9b9ab',white:'#f1f0df',yellow:'#e0b953'};
  const materials=Object.fromEntries(Object.entries(palette).map(([k,color])=>[k,new THREE.MeshLambertMaterial({color,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})]));
  materials.sidewalk.side=THREE.DoubleSide;
  materials.sidewalk.map=promenadeTile();
  materials.sidewalk.color.set(0xffffff);
  const metal=new THREE.MeshLambertMaterial({color:'#5a6864'});
  const concrete=new THREE.MeshLambertMaterial({color:'#9a9b92'});
  const lampMaterial=new THREE.MeshLambertMaterial({color:'#e0e0c8'});
  const box=new THREE.BoxGeometry(1,1,1),cylinder=new THREE.CylinderGeometry(.5,.5,1,8);
  lampMaterial.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\nif(totalEmissiveRadiance.r>1.)gl_FragColor.a=.7;');
  };
  const signBackMaterial=new THREE.MeshLambertMaterial({color:'#858c8b'});
  const faceMaterial=map=>new THREE.MeshLambertMaterial({map,transparent:true,alphaTest:.5,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.10});
  const stopTexture=stopSignTexture(),stopFace=faceMaterial(stopTexture);
  const stopPlane=new THREE.PlaneGeometry(.84,.84),stopBack=new THREE.CylinderGeometry(.413,.413,ROAD_SIGN.backThickness,8).rotateX(Math.PI/2).rotateZ(Math.PI/8);
  const yieldTexture=yieldSignTexture(),yieldFace=faceMaterial(yieldTexture);
  const yieldPlane=new THREE.PlaneGeometry(.95,.95),yieldBack=new THREE.CylinderGeometry(.51,.51,ROAD_SIGN.backThickness,3).rotateX(Math.PI/2);
  const humpTexture=humpSignTexture(),humpFace=faceMaterial(humpTexture);
  const humpPlane=new THREE.PlaneGeometry(.94,.94);
  const humpBack=new THREE.BoxGeometry(.64,.64,ROAD_SIGN.backThickness).rotateZ(Math.PI/4);
  const speedPlane=new THREE.PlaneGeometry(.84,.84);
  const speedBack=new THREE.CylinderGeometry(.413,.413,ROAD_SIGN.backThickness,32).rotateX(Math.PI/2);
  const speedTextures=new Map([...new Set(Object.values(TRAFFIC_LIMITS))].map(limit=>[limit,speedSignTexture(limit)]));
  const speedFaces=new Map([...speedTextures].map(([limit,texture])=>[limit,faceMaterial(texture)]));
  const sharedMaterials=new Set([...Object.values(materials),metal,concrete,lampMaterial,signBackMaterial,stopFace,yieldFace,humpFace,...speedFaces.values()]);
  const sharedGeometries=new Set([box,cylinder,stopPlane,stopBack,yieldPlane,yieldBack,humpPlane,humpBack,speedPlane,speedBack]);
  const helper=new THREE.Object3D();
  const activeSignals=new Set();
  let time=0;
  const lighting=streetLighting(network);
  for(const mat of [...Object.values(materials),metal,concrete])lighting.apply(mat);
  function mesh(parent,name,data){
    if(!data.indices.length)return;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
    if(name==='sidewalk'){
      const p=geometry.attributes.position,uv=new Float32Array(p.count*2);
      for(let i=0;i<p.count;i++){
        uv[i*2]=p.getX(i)/9;
        uv[i*2+1]=Math.max(0,Math.min(1,(p.getZ(i)-6.8)/9));
      }
      geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    }
    geometry.setIndex(ArrayBuffer.isView(data.indices)?new THREE.BufferAttribute(data.indices,1):data.indices);geometry.computeVertexNormals();
    const m=new THREE.Mesh(geometry,group.userData.roadMaterial?.(materials[name],name)??materials[name]);m.name=name;m.receiveShadow=true;m.matrixAutoUpdate=false;geometry.computeBoundingSphere();parent.add(m);
  }
  function instances(parent,name,geometry,material,items){
    if(!items.length)return;
    const m=new THREE.InstancedMesh(geometry,material,items.length);m.name=name;
    items.forEach((v,i)=>{
      helper.position.set(...v.pos);helper.rotation.set(v.pitch??0,v.yaw??0,0,'YXZ');
      helper.scale.set(...v.scale);helper.updateMatrix();m.setMatrixAt(i,helper.matrix);
    });
    m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.receiveShadow=true;m.matrixAutoUpdate=false;parent.add(m);
  }
  function addProps(parent,data){
    const poles=[],arms=[],heads=[],rails=[],fascias=[],piers=[],humpFaces=[],humpBacks=[],stopFaces=[],stopBacks=[],yieldFaces=[],yieldBacks=[],speedBacks=[],speedItems=new Map();
    for(const p of data.lamps){
      const ground=officialDrivingHeight(p.x,p.z,network),height=6.1;
      poles.push({pos:[p.x,ground+height/2,p.z],scale:[.18,height,.18]});
      const inwardX=p.tz*p.side,inwardZ=-p.tx*p.side;
      const yaw=Math.atan2(inwardX,inwardZ);
      arms.push({pos:[p.x+inwardX*.75,ground+height,p.z+inwardZ*.75],scale:[.12,.12,1.5],yaw});
      const [hx,hz]=lampCenter(p);
      heads.push({pos:[hx,ground+height-.06,hz],scale:[.43,.14,.72],yaw});
    }
    for(const {road,a,b} of data.bridges){
      for(const side of [-1,1]){
        const width=road.width/2+(road.kind==='collector'&&side>0?PROMENADE:road.sidewalk)-.18;
        const x1=a.x-a.tz*side*width,z1=a.z+a.tx*side*width;
        const x2=b.x-b.tz*side*width,z2=b.z+b.tx*side*width;
        const x=(x1+x2)/2,z=(z1+z2)/2;
        const y1=officialRoadBase(x1,z1,network)+PAVEMENT_LIFT,y2=officialRoadBase(x2,z2,network)+PAVEMENT_LIFT,y=(y1+y2)/2;
        const horizontal=Math.hypot(x2-x1,z2-z1),len=Math.hypot(horizontal,y2-y1),yaw=Math.atan2(x2-x1,z2-z1),pitch=-Math.atan2(y2-y1,horizontal);
        if(len<.08)continue;
        fascias.push({pos:[x,y-.27,z],scale:[.22,.58,len+.025],yaw,pitch});
        rails.push({pos:[x,y+.83,z],scale:[.14,.14,len+.025],yaw,pitch});
        if(Math.floor(b.s/8)!==Math.floor(a.s/8))rails.push({pos:[x,y+.4,z],scale:[.16,.9,.16]});
      }
      if(Math.floor(b.s/45)!==Math.floor(a.s/45)){
        const x=(a.x+b.x)/2,z=(a.z+b.z)/2,deck=officialRoadBase(x,z,network),bottom=officialTerrainHeight(x,z);
        if(deck-bottom>1)piers.push({pos:[x,(deck+bottom)/2,z],scale:[2.2,deck-bottom,2.2]});
      }
    }
    function addSign(p,backs,faces){
      const ground=officialDrivingHeight(p.x,p.z,network),pose=roadSignPose(p,ground),{yaw}=pose;
      poles.push({pos:pose.pole,scale:[ROAD_SIGN.poleDiameter,ROAD_SIGN.poleHeight,ROAD_SIGN.poleDiameter]});
      backs.push({pos:pose.back,scale:[1,1,1],yaw});
      faces.push({pos:pose.face,scale:[1,1,1],yaw});
    }
    for(const p of data.stops??[])p.kind==="yield"?addSign(p,yieldBacks,yieldFaces):addSign(p,stopBacks,stopFaces);
    for(const p of data.humpSigns??[])addSign(p,humpBacks,humpFaces);
    for(const p of data.speedSigns??[]){
      if(!speedItems.has(p.limit))speedItems.set(p.limit,[]);
      addSign(p,speedBacks,speedItems.get(p.limit));
    }
    instances(parent,'stop-sign-backs',stopBack,signBackMaterial,stopBacks);
    instances(parent,'stop-sign-pare',stopPlane,stopFace,stopFaces);
    instances(parent,'yield-sign-backs',yieldBack,signBackMaterial,yieldBacks);
    instances(parent,'yield-sign-faces',yieldPlane,yieldFace,yieldFaces);
    instances(parent,'hump-sign-backs',humpBack,signBackMaterial,humpBacks);
    instances(parent,'hump-sign-faces',humpPlane,humpFace,humpFaces);
    instances(parent,'speed-sign-backs',speedBack,signBackMaterial,speedBacks);
    for(const [limit,items] of speedItems)instances(parent,'speed-limit-'+limit,speedPlane,speedFaces.get(limit),items);
    instances(parent,'streetlight-poles',cylinder,metal,poles);
    instances(parent,'streetlight-arms',box,metal,arms);
    instances(parent,'streetlight-heads',box,lampMaterial,heads);
    instances(parent,'bridge-railings',box,metal,rails);
    instances(parent,'bridge-fascia',box,concrete,fascias);
    instances(parent,'bridge-piers',cylinder,concrete,piers);
  }
  const contacts=new Map();
  const worker=createRoadWorker(network);
  const stream=createChunkStream({
    deferred:true,prepare:worker.prepare,
    create(cx,cz,prepared){
      const data=prepared===undefined?officialRoadChunk(cx,cz,network):prepared;if(!data)return null;
      const root=new THREE.Group();root.name='roads:'+cx+','+cz;group.add(root);
      for(const name of Object.keys(materials))mesh(root,name,data[name]);
      addProps(root,data);
      let signals=null;
      if(data.signals.length){
        const ids=new Set(data.signals.map(s=>s.nodeId));
        const layout={approaches:data.signals.map(s=>({nodeId:s.nodeId,roadId:s.groupId,signal:s})),
          junctionPlans:network.plans.filter(p=>ids.has(p.id))};
        signals=createTrafficSignals(root,layout,{heightAt:(x,z)=>officialDrivingHeight(x,z,network),initialTime:time});
        activeSignals.add(signals);
      }
      const key=chunkKey(cx,cz);
      contacts.set(key,walkContacts(data.sidewalk));
      return {root,signals,key};
    },
    dispose(chunk){
      if(!chunk)return;
      contacts.delete(chunk.key);
      if(chunk.signals)activeSignals.delete(chunk.signals);
      group.remove(chunk.root);
      chunk.root.traverse(obj=>{
        if(!obj.isMesh)return;
        if(!sharedGeometries.has(obj.geometry))obj.geometry.dispose();
        if(!sharedMaterials.has(obj.material.userData.baseRoad??obj.material))obj.material.dispose();
        if(obj.isInstancedMesh)obj.dispose();
      });
    },
  });
  return {
    ground(x,z,terrain){
      const c=chunkAt(x,z),key=chunkKey(c.x,c.z);
      if(network.asphalt.get(key)?.some(e=>pointInConvex(e.polygon,x,z)))return officialDrivingHeight(x,z,network);
      const y=contacts.get(key)?.(x,z);
      if(Number.isFinite(y))return y;
      return y===undefined?Math.max(terrain(x,z),officialDrivingHeight(x,z,network)):terrain(x,z);
    },
    invalidate(x,z,radius){worker.invalidate();stream.invalidate(x,z,radius);},
    update:stream.update,pump:stream.pump,
    get remaining(){return stream.remaining;},get targetSize(){return stream.targetSize;},get size(){return stream.size;},
    lighting,
    setNight(amount){lighting.setNight(amount);lampMaterial.emissive.set('#ffe8b0');lampMaterial.emissiveIntensity=2.2*amount;},
    get signalTime(){return time;},
    tick(dt){if(dt>0){time+=dt;for(const s of activeSignals)s.update(dt);}},
    dispose(){lighting.dispose();stream.clear();worker.dispose();scene.remove(group);stopTexture.dispose();yieldTexture.dispose();humpTexture.dispose();for(const t of speedTextures.values())t.dispose();for(const g of sharedGeometries)g.dispose();for(const m of sharedMaterials)m.dispose();},
  };
}



