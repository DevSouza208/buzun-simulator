import {miranteLandmarks,encostaLandmarks} from './mirante-landmarks.js?v=0.0.188';
import {screenMaterial,screensForChunk} from './light-square.js?v=0.0.188';
import {signMaterial,shopsForChunk} from './storefronts.js?v=0.0.188';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {frondGeometry,parasolGeometry} from './seafront-materials.js?v=0.0.188';
import {facade} from './orla.js?v=0.0.188';
import {mall,mallSignBoards} from './mall.js?v=0.0.188';
import {cornerBar,barSignBoards,barBuilding} from './corner-bar.js?v=0.0.188';
import {props,keyOf} from './map-edits.js?v=0.0.188';
import { accessGeometry } from './city-access.js?v=0.0.188';
import { terrainHeight } from './world.js?v=0.0.188';
import { landscapeChunk } from './official-landscape.js?v=0.0.188';
import {lodLevel,keepDetail} from './lod.js?v=0.0.188';
import { createChunkStream, chunkKey, finiteInstanceTransform } from './chunks.js?v=0.0.188';

// Modelos GLB são carregados uma vez por tipo; cada chunk usa instâncias
// que compartilham geometria e materiais. A direção não depende da rede.
export function createCity(scene,index,{shadows=true,heightAt=terrainHeight,network=null,shore=null}={}){
  const group=new THREE.Group();group.name='city-chunks';scene.add(group);
  const unitBox=new THREE.BoxGeometry(1,1,1);
  const shopSigns=network?.beachfront?signMaterial():null;
  const screens=shopSigns?screenMaterial():null;
  const landmarkSignMaterials=new Map();
  function addLandmarkSigns(chunk,lots,model,boards){
    const landmarks=lots.filter(l=>l.model.id===model.id);
    if(!landmarks.length)return;
    let landmarkSignMaterial=landmarkSignMaterials.get(model.id);
    if(!landmarkSignMaterial){
      const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144;
      const ctx=canvas.getContext('2d');
      if(model.sign){
        ctx.fillStyle='#314c46';ctx.fillRect(0,0,768,144);
        ctx.fillStyle='#f6e9cf';ctx.textAlign='center';ctx.font='bold 61px sans-serif';
        ctx.fillText(model.sign.title,384,81,720);ctx.font='bold 25px sans-serif';ctx.fillText(model.sign.subtitle,384,119,700);
      }else if(model.id===cornerBar.id){
        ctx.fillStyle='#31584b';ctx.fillRect(0,0,768,144);
        ctx.strokeStyle='#d9bd86';ctx.lineWidth=4;ctx.strokeRect(9,9,750,126);
        ctx.fillStyle='#fff1cc';ctx.textAlign='center';
        ctx.font='bold 67px Georgia,serif';ctx.fillText('BAR DA ESQUINA',384,79,700);
        ctx.font='bold 26px sans-serif';ctx.fillText('PETISCOS  •  CAFÉ  •  PORÇÕES',384,119,690);
      }else{
      ctx.fillStyle='#253e46';ctx.fillRect(0,0,768,144);
      ctx.fillStyle='#71c5c0';ctx.beginPath();ctx.moveTo(24,94);
      ctx.bezierCurveTo(53,35,86,111,120,55);ctx.lineTo(120,78);
      ctx.bezierCurveTo(88,132,51,58,24,118);ctx.closePath();ctx.fill();
      ctx.fillStyle='#fff5de';ctx.textAlign='left';
      ctx.font='bold 30px sans-serif';ctx.fillText('SHOPPING',145,43);
      ctx.font='900 76px sans-serif';ctx.fillText('ENSEADA',140,120,590);
      }
      const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
      landmarkSignMaterial=new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide});
      landmarkSignMaterials.set(model.id,landmarkSignMaterial);
    }
    const positions=[],uv=[];
    for(const lot of landmarks){
      const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
      for(const sign of boards){
        for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
          const dx=(u-.5)*sign.width,x=sign.x+Math.cos(sign.yaw)*dx,z=sign.z-Math.sin(sign.yaw)*dx;
          positions.push(lot.x+c*x+s*z,lot.base+sign.y+(v-.5)*sign.height,lot.z-s*x+c*z);
          uv.push(u,v);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,landmarkSignMaterial);mesh.name=model.id+'-signs';chunk.add(mesh);
  }

  const triangle=new THREE.Shape();
  triangle.moveTo(-.5,-.5);triangle.lineTo(.5,-.5);triangle.lineTo(0,.5);triangle.closePath();
  const gable=new THREE.ExtrudeGeometry(triangle,{depth:1,bevelEnabled:false}).translate(0,0,-.5);
  const spire=new THREE.ConeGeometry(Math.SQRT1_2,1,4).rotateY(Math.PI/4);
  function landmarkShell(model,outline=model.footprint){
    const path=new THREE.Shape();
    outline.forEach(([x,z],i)=>path[i?'lineTo':'moveTo'](x/model.width,-z/model.depth));
    path.closePath();
    return new THREE.ExtrudeGeometry(path,{depth:1,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,-.5,0);
  }
  const mallShell=landmarkShell(mall),barLotShell=landmarkShell(cornerBar),barShell=landmarkShell(cornerBar,barBuilding);
  const shapes={'mall-shell':mallShell,'bar-lot':barLotShell,'bar-building':barShell,gable,spire,crown:new THREE.IcosahedronGeometry(.5,0),box:unitBox,round:new THREE.CylinderGeometry(.5,.5,1,20),cone:parasolGeometry(),frond:frondGeometry()};
  const lowRound=new THREE.CylinderGeometry(.5,.5,1,8);
  const trunkMaterial=new THREE.MeshLambertMaterial({color:0x775a46}),treeMaterial=new THREE.MeshLambertMaterial({color:0x547c48});
  const foliage=new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
  const parasol=new THREE.MeshLambertMaterial({side:THREE.DoubleSide,vertexColors:true});
  const siteMaterial=new THREE.MeshStandardMaterial({roughness:.82});
  const accessMaterial=new THREE.MeshLambertMaterial({color:'#b6b4a8',side:THREE.DoubleSide});
  const fittedMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87});
  const foundationMaterial=new THREE.MeshLambertMaterial({color:'#a9aaa0'});
  const fallbackMaterials=Object.fromEntries(Object.entries({
    residential:'#ddc3a1',commercial:'#899da9',industrial:'#988e80'
  }).map(([k,v])=>[k,new THREE.MeshLambertMaterial({color:v})]));
  const cache=new Map(),helper=new THREE.Object3D();
  let loaderPromise;
  function load(model){
    if(!cache.has(model.id)){
      loaderPromise??=import('https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js')
        .then(({GLTFLoader})=>new GLTFLoader());
      const task=loaderPromise.then(loader=>loader.loadAsync(
        new URL('../assets/kenney/'+model.id+'.glb',import.meta.url).href
      )).then(({scene:source})=>{
        source.updateMatrixWorld(true);
        const bbox=new THREE.Box3().setFromObject(source);
        const center=bbox.getCenter(new THREE.Vector3()),parts=[];
        if(bbox.isEmpty())throw new Error('Modelo sem geometria');
        source.traverse(object=>{
          if(!object.isMesh)return;
          const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld);
          geometry.translate(-center.x,-bbox.min.y,-center.z);
          const convert=mat=>{
            if(mat.map)mat.map.userData.streamWorld=true;
            return new THREE.MeshLambertMaterial({
            color:mat.color?.clone()??0xffffff,map:mat.map??null,side:mat.side,
            transparent:mat.transparent,opacity:mat.opacity,alphaTest:mat.alphaTest,
            vertexColors:mat.vertexColors
          });};
          parts.push({geometry,material:Array.isArray(object.material)?object.material.map(convert):convert(object.material)});
        });
        if(!parts.length)throw new Error('Modelo sem malhas');
        return parts;
      }).catch(error=>{
        console.warn('Buzun: modelo indisponível, mantendo edifício de reserva:',model.id,error);
        return null;
      });
      cache.set(model.id,task);
    }
    return cache.get(model.id);
  }
  function instance(parent,geometry,material,lots,transform,castShadow=shadows){
    const records=[];
    for(const lot of lots){
      const {position,scale,yaw=lot.yaw}=transform(lot);
      const value=finiteInstanceTransform(position,scale,yaw);
      if(value)records.push({lot,value});
    }
    if(!records.length)return null;
    const mesh=new THREE.InstancedMesh(geometry,material,records.length);
    records.forEach(({value},i)=>{
      helper.position.set(...value.position);helper.scale.set(...value.scale);helper.rotation.set(0,value.yaw,0);
      helper.updateMatrix();mesh.setMatrixAt(i,helper.matrix);
    });
    mesh.userData.items=records.map(r=>r.lot);mesh.instanceMatrix.needsUpdate=true;
    mesh.computeBoundingSphere();mesh.matrixAutoUpdate=false;
    mesh.castShadow=typeof castShadow==='function'?castShadow():castShadow;
    if(typeof castShadow==='function')mesh.userData.buildingShadow=true;
    mesh.receiveShadow=true;parent.add(mesh);
    parent.userData.cullRevision=(parent.userData.cullRevision??0)+1;
    return mesh;
  }
  function showModel(parent,model,lots,level){
    const placeholder=instance(parent,unitBox,fallbackMaterials[model.category],lots,l=>({
      position:[l.x,l.base+model.height/2,l.z],scale:[l.width,model.height,l.depth]
    }),level===0?shadows:false);
    if(level!==0)return;
    load(model).then(parts=>{
      if(!parts||!parent.parent)return;
      if(placeholder){parent.remove(placeholder);placeholder.dispose();parent.userData.cullRevision=(parent.userData.cullRevision??0)+1;}
      for(const part of parts)instance(parent,part.geometry,part.material,lots,l=>({
        position:[l.x,l.base,l.z],scale:[model.scale,model.scale,model.scale],yaw:(l.yaw??0)+(model.frontYaw??0)
      }));
    });
  }
  function showLandscape(parent,items,level){
    if(level!==0){
      // Cheap tree silhouettes instead of a giant block or a GLB download.
      const trees=items.filter(l=>!l.model.id.includes('bench')),benches=items.filter(l=>l.model.id.includes('bench'));
      instance(parent,unitBox,fallbackMaterials.residential,benches,l=>({
        position:[l.x,l.y+.4,l.z],scale:[l.scale,.8,.65]
      }),false);
      instance(parent,lowRound,trunkMaterial,trees,l=>({
        position:[l.x,l.y+l.scale*.27,l.z],scale:[l.scale*.07,l.scale*.54,l.scale*.07]
      }),false);
      instance(parent,shapes.crown,treeMaterial,trees,l=>({
        position:[l.x,l.y+l.scale*.69,l.z],scale:[l.scale*.72,l.scale*.66,l.scale*.72]
      }),false);return;
    }
    const groups=new Map();
    for(const item of items){const id=item.model.id;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(item);}
    for(const list of groups.values())load(list[0].model).then(parts=>{
      if(!parts||!parent.parent)return;
      for(const part of parts)instance(parent,part.geometry,part.material,list,l=>({
        position:[l.x,l.y,l.z],scale:[l.scale,l.scale,l.scale],yaw:l.yaw
      }),false);
    });
  }
  const stream=createChunkStream({
    deferred:true,variant:lodLevel,
    create(cx,cz,_data,level=0){
      const lots=index.byChunk.get(chunkKey(cx,cz))??[];
      const edits=index.objects?.get(chunkKey(cx,cz))??[];
      const landscape=network&&!network.beachfront?landscapeChunk(cx,cz,index,network,heightAt).filter(o=>!index.removed?.has(keyOf(o))&&!index.coveredByEdit?.(o)):[];
      for(const o of edits)if(o.type==='prop'){
        const model=props[o.modelIndex];
        landscape.push({...o,model,scale:model.scale,y:heightAt(o.x,o.z)});
      }

      const sites=index.siteChunks?.get(chunkKey(cx,cz))??[];
      if(!lots.length&&!landscape.length&&!sites.length)return null;
      const chunk=new THREE.Group();chunk.name='city:'+cx+','+cz;chunk.userData.lod=level;group.add(chunk);
      const modules=[];
      for(const lot of lots)if(lot.model.modular){
        const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw);
        facade(lot.model,(x,y,z,w,h,d,color,finish=0,pitch=0,shape='box',angle=0,localYaw=0)=>modules.push({
          shape,x:lot.x+c*x+s*z,z:lot.z-s*x+c*z,w,h,d,color,
          y:y-h/2,base:lot.base,angle,yaw:lot.yaw+localYaw,lot,finish,pitch
        }),lot.shop);
      }
      if(shopSigns)shopsForChunk(chunk,lots,shopSigns,modules,network);
      if(screens)screensForChunk(chunk,lots,screens,modules);
      addLandmarkSigns(chunk,lots,mall,mallSignBoards);
      addLandmarkSigns(chunk,lots,cornerBar,barSignBoards);
      for(const model of [...miranteLandmarks,...encostaLandmarks])addLandmarkSigns(chunk,lots,model,[{...model.sign,yaw:0}]);
      for(const [shape,geometry] of Object.entries(shapes)){
        let parts=sites.filter(o=>o.shape===shape&&keepDetail(o,level));
        parts.push(...modules.filter(o=>o.shape===shape&&keepDetail(o,level,o.lot?.model)));
        // Filter invalid coordinates before allocating the batch. Missing
        // rotations are normalized, rather than infecting every building.
        const records=[];
        for(const o of parts){
          const base=Array.isArray(o.base)?heightAt(...o.base):o.base??heightAt(o.x,o.z);
          const value=finiteInstanceTransform([o.x,base+o.y+o.h/2,o.z],[o.w,o.h,o.d],o.yaw,o.pitch,o.angle);
          if(value)records.push({part:o,value});
        }
        if(!records.length)continue;
        parts=records.map(r=>r.part);
        const building=shape==='box'&&modules.length&&shore;
        const material=building?shore.building:shape==='frond'||shape==='crown'?foliage:shape==='cone'?parasol:siteMaterial;
        const source=level>0&&shape==='round'?lowRound:geometry;
        const mesh=new THREE.InstancedMesh(building?source.clone():source,material,parts.length);
        if(building){
          mesh.geometry.setAttribute('finishKind',new THREE.InstancedBufferAttribute(Float32Array.from(parts,o=>o.finish??0),1));
          mesh.userData.ownGeometry=true;
        }
        records.forEach(({part:o,value},i)=>{
          helper.position.set(...value.position);
          helper.rotation.set(value.pitch,value.yaw,value.roll,'YXZ');
          helper.scale.set(...value.scale);
          helper.updateMatrix();
          mesh.setMatrixAt(i,helper.matrix);
          mesh.setColorAt(i,new THREE.Color(o.color));
        });
        mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.matrixAutoUpdate=false;
        if(parts.some(o=>o.lot))mesh.userData.items=parts.map(o=>o.lot);
        mesh.castShadow=level===0&&(typeof shadows==='function'?shadows():shadows);mesh.userData.buildingShadow=level===0;mesh.receiveShadow=true;chunk.add(mesh);
      }
      const foundationTransform=l=>({
        position:[l.x,((l.base-(l.model.splitLevel??0))+l.bottom)/2,l.z],scale:[l.width,l.base-(l.model.splitLevel??0)-l.bottom,l.depth],yaw:l.yaw
      });
      const regularFoundations=lots.filter(l=>!l.model.irregular&&l.model.id!==mall.id&&l.model.id!==cornerBar.id),mallFoundations=lots.filter(l=>l.model.id===mall.id),barFoundations=lots.filter(l=>l.model.id===cornerBar.id);
      // Contoured masonry, foundation and slab share a single chunk mesh.
      const fitted=lots.filter(l=>l.model.irregular);
      if(fitted.length){
        const positions=[],normals=[],colors=[];
        for(const l of fitted)for(const [base,h,color] of [[l.bottom,l.base-l.bottom,l.model.lowerStorey?l.model.wall:0xa9aaa0],[l.base,l.model.floors*2.9,l.model.wall],[l.base+l.model.floors*2.9,.24,0x898982]]){
          const g=landmarkShell(l.model);
          g.scale(l.width,h,l.depth);g.rotateY(l.yaw);g.translate(l.x,base+h/2,l.z);
          const pos=g.getAttribute('position'),normal=g.getAttribute('normal'),rgb=new THREE.Color(color);
          for(let i=0;i<pos.count;i++){positions.push(pos.getX(i),pos.getY(i),pos.getZ(i));normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));colors.push(rgb.r,rgb.g,rgb.b);}
          g.dispose();
        }
        const geometry=new THREE.BufferGeometry();
        for(const [key,data] of [['position',positions],['normal',normals],['color',colors]])geometry.setAttribute(key,new THREE.Float32BufferAttribute(data,3));
        geometry.computeBoundingSphere();
        const mesh=new THREE.Mesh(geometry,fittedMaterial);mesh.name='fitted-neighborhood-houses';mesh.castShadow=level===0&&(typeof shadows==='function'?shadows():shadows);mesh.userData.buildingShadow=level===0;mesh.receiveShadow=true;chunk.add(mesh);
      }
      if(regularFoundations.length)instance(chunk,unitBox,foundationMaterial,regularFoundations,foundationTransform,false);
      if(mallFoundations.length)instance(chunk,mallShell,foundationMaterial,mallFoundations,foundationTransform,false);
      if(barFoundations.length)instance(chunk,barLotShell,foundationMaterial,barFoundations,foundationTransform,false);
      if(!network){
        const paths=lots.flatMap(l=>index.accessFor?index.accessFor(l):l.accesses);
        const data=accessGeometry(paths,heightAt);
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
        geometry.setIndex(data.indices);geometry.computeVertexNormals();
        const accesses=new THREE.Mesh(geometry,accessMaterial);accesses.name='entrance-ramps';
        accesses.receiveShadow=true;chunk.add(accesses);
      }
      const models=new Map();
      for(const lot of lots){
        if(lot.model.modular)continue;
        if(!models.has(lot.model.id))models.set(lot.model.id,[]);
        models.get(lot.model.id).push(lot);
      }
      for(const items of models.values())showModel(chunk,items[0].model,items,level);
      showLandscape(chunk,landscape,level);
      // Native per-mesh bounds refine the coarse per-pass chunk culling.
      // The render wrapper restores each root before another camera uses it.
      chunk.matrixAutoUpdate=false;
      for(const child of chunk.children){child.updateMatrix();child.matrixAutoUpdate=false;}
      return chunk;
    },
    dispose(chunk){
      if(!chunk)return;
      group.remove(chunk);
      // Dispose somente dados específicos de cada instância. Modelos e
      // materiais compartilhados continuam no cache para o próximo chunk.
      for(const object of chunk.children){
        if(object.isInstancedMesh){if(object.userData.ownGeometry)object.geometry.dispose();object.dispose();}
        else object.geometry.dispose();
      }
    }
  });
  return {invalidate:stream.invalidate,update:stream.update,pump:stream.pump,get lodCounts(){return stream.lodCounts;},get remaining(){return stream.remaining;},get size(){return stream.size;},get targetSize(){return stream.targetSize;}};
}



