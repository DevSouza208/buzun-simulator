import {shadeVehicle} from './shading.js?v=0.0.173';
import {urban,updateUrban} from './urban-texture.js?v=0.0.173';
import * as T from 'three';
import { createFinish } from './finish.js?v=0.0.173';

const options=[
  ['traffic','Trânsito da cidade','Motoristas autônomos nas avenidas. Desative para dirigir sozinho e reduzir a carga.'],
  ['shading','Shading · luz e sombra','Tons frios na sombra, luz quente nas faces e sombra de contato sob o carro.'],
  ['urban','Texturas urbanas','Pedras do calçadão, placas de concreto, asfalto e revestimentos das fachadas.'],
  ['calmCamera','Câmera suave','Visão mais alta e distante, com atraso nas curvas e desfoque reduzido.'],
  ['smoothDrive','Condução progressiva','Suaviza o volante e a aceleração. Mantém a resposta do freio.'],
  ['suspension','Balanço da carroceria','Realça o peso do veículo nas curvas, arrancadas e frenagens.'],
  ['coast','Materiais da orla','Reboco, vidro, sombras de contato e areia molhada.'],
  ['depth','Profundidade da orla','Paralaxe de perto. Requer Materiais da orla.'],
  ['windows','Janelas iluminadas','Luzes variadas do entardecer ao amanhecer.'],
  ['surf','Mar em movimento','Água turquesa e espuma na beira da praia.'],
  ['sun','Sol baixo e sombras suaves','Sol quente a 14° durante o dia.'],
  ['aces','Cor de cinema · ACES','Suaviza os pontos mais claros.'],
  ['grain','Textura procedural','Manchas suaves e grão fino.'],
  ['normals','Relevo dos materiais','Fissuras no asfalto e nas calçadas.'],
  ['wet','Rugosidade da pista','Alterna trechos secos, molhados e poças.'],
  ['detail','Detalhes do veículo','Vidros, contornos e lentes independentes.'],
  ['coat','Verniz da pintura','Brilho sobre a carroceria.'],
  ['ao','Oclusão ambiental · SSAO','Escurece cantos e áreas de contato.'],
  ['mirror','Reflexos na pista','Espelho local com desfoque variável.'],
  ['mist','Neblina volumétrica','Névoa baixa com raios de sol.'],
  ['motion','Desfoque de movimento','Preserva a nitidez do carro.'],
  ['bloom','Brilho emissivo','Luzes e chamas em colisões graves.']
];
export function bindGraphics(mobile,hdr){
  const key='buzun.graphics.1',root=document.getElementById('graphics');
  const defaults={traffic:true,shading:true,urban:true,calmCamera:true,smoothDrive:true,suspension:true,coast:true,depth:!mobile,windows:true,surf:true,sun:!mobile,aces:true,detail:true,coat:!mobile,normals:!mobile,grain:!mobile};
  const config={},inputs={};
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
  function save(){try{localStorage.setItem(key,JSON.stringify(config))}catch{}}
  for(const [id,label,description] of options){
    const row=document.createElement('label'),control=document.createElement('input');
    const unavailable=!hdr&&id==='bloom';
    control.type='checkbox';control.role='switch';control.disabled=unavailable;
    control.checked=config[id]=!unavailable&&(typeof saved[id]==='boolean'?saved[id]:!!defaults[id]);
    inputs[id]=control;
    row.innerHTML='<span>'+label+'<small>'+(unavailable?'HDR indisponível neste aparelho.':description)+'</small></span>';
    row.append(control);root.append(row);
    control.onchange=()=>{config[id]=control.checked;save()};
  }
  document.getElementById('settings-default').addEventListener('click',()=>{
    if(document.getElementById('video-panel').hidden)return;
    for(const id in inputs)inputs[id].checked=config[id]=!!defaults[id];
    save();
  });
  return config;
}

// One shared surface shader per material, including chunks streamed after a change.
export function createGraphics(renderer,scene,camera,sun,sky,config,hdr,lighting,culling=null){
  const renderWorld=(world,view,pass)=>culling?culling.render(world,view,pass):renderer.render(world,view);
  const finish=createFinish(renderer,camera,hdr,renderWorld);
  const reflected=new T.PerspectiveCamera(),plane=new T.Plane(),normal=new T.Vector3();
  const point=new T.Vector3(),dir=new T.Vector3(),clip=new T.Vector4(),q=new T.Vector4();
  const dims=new T.Vector2();
  const uniforms={
    roadFlags:{value:new T.Vector3()},mirrorVP:{value:new T.Matrix4()},mirrorMap:{value:null},
    fissures:{value:null}
  };
  let mirror,previousCar,mode='',roadMode='';
  const originals=new Map();
  function reflect(car){
    renderer.getDrawingBufferSize(dims);
    mirror??=new T.WebGLRenderTarget(1,1,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    mirror.setSize(Math.max(1,dims.x>>1),Math.max(1,dims.y>>1));
    // Tangent plane under the axles, also on a sloped road.
    normal.set(0,1,0).applyQuaternion(car.quaternion);
    plane.setFromNormalAndCoplanarPoint(normal,car.position);
    reflected.position.copy(camera.position).addScaledVector(normal,-2*plane.distanceToPoint(camera.position));
    camera.getWorldDirection(dir).reflect(normal);
    reflected.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(normal);
    reflected.lookAt(point.copy(reflected.position).add(dir));
    reflected.updateMatrixWorld();
    const projection=reflected.projectionMatrix.copy(camera.projectionMatrix),m=projection.elements;
    plane.constant-=.035;
    plane.applyMatrix4(reflected.matrixWorldInverse);
    clip.set(...plane.normal.toArray(),plane.constant);
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    if(Math.abs(clip.dot(q))<.0001)return;
    clip.multiplyScalar(2/clip.dot(q));
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
    reflected.projectionMatrixInverse.copy(projection).invert();
    uniforms.mirrorVP.value.multiplyMatrices(projection,reflected.matrixWorldInverse);
    uniforms.mirrorMap.value=null;
    const auto=renderer.shadowMap.autoUpdate;
    try{
      renderer.shadowMap.autoUpdate=false;
      sky.dome.position.copy(reflected.position);
      renderer.setRenderTarget(mirror);
      renderWorld(scene,reflected,'reflection');
    }finally{
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate=auto;
      sky.followCamera();
    }
    uniforms.mirrorMap.value=mirror.texture;
  }
  function roadMaterial(mat,name){
    if(!['asphalt','sidewalk','sidewalks'].includes(name)||roadMode!=='true')return mat;
    if(!originals.has(mat)){
      const replacement=surface(mat,name==='asphalt',uniforms);
      lighting?.apply(replacement);
      originals.set(mat,replacement);
    }
    return originals.get(mat);
  }
  return function render(car,paused){
    const post=config.grain||config.ao||config.mist||config.motion||config.bloom;
    renderer.toneMapping=config.aces&&!post?T.ACESFilmicToneMapping:T.NoToneMapping;
    const next=[config.detail,config.coat,config.motion].join();
    if(previousCar!==car||mode!==next){
      prepareCar(car,config,lighting);mode=next;previousCar=car;finish.reset();
    }
    updateUrban(config.urban);
    const road=config.urban||config.normals||config.wet||config.mirror;
    const nextRoad=String(road);
    if(nextRoad!==roadMode){
      // Reuse the original Lambert materials when the effects are off.
      for(const [material,replacement] of originals)replacement.dispose();
      originals.clear();roadMode=nextRoad;
      const group=scene.children.find(c=>c.name==='official-road-chunks'||c.name==='test-road-chunks');
      if(group){
        group.userData.roadMaterial=roadMaterial;
        group.traverse(o=>{
          if(o.isMesh&&['asphalt','sidewalk','sidewalks'].includes(o.name))
            o.material=roadMaterial(o.material.userData.baseRoad??o.material,o.name);
        });
      }
    }
    if(config.normals&&!uniforms.fissures.value)uniforms.fissures.value=normalTexture();
    if(!config.normals&&uniforms.fissures.value){uniforms.fissures.value.dispose();uniforms.fissures.value=null}
    uniforms.roadFlags.value.set(+config.normals,+config.wet,0);
    if(config.mirror){reflect(car);uniforms.roadFlags.value.z=1}
    else if(mirror){mirror.dispose();mirror=null;uniforms.mirrorMap.value=null}
    finish.draw(scene,config,sun,car,post,paused);
  };
}

function normalTexture(){
  const size=512,h=new Float32Array(size*size),pixels=new Uint8Array(h.length*4);
  const at=(x,y)=>(x&511)+((y&511)<<9);
  let seed=41;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<h.length;i++)h[i]=random()*.14;
  function fracture(x,y,angle,length,depth){
    for(let i=0;i<length;i++){
      h[at(x,y)]=-.62;
      angle+=(random()-.5)*.55;
      x+=Math.cos(angle)*.72;y+=Math.sin(angle)*.72;
      if(depth&&random()<.014)fracture(x,y,angle+1,55,depth-1);
    }
  }
  for(let i=0;i<10;i++)fracture(random()*size,random()*size,random()*6.28,180,2);
  for(let i=0;i<h.length;i++){
    const x=i%size,y=i>>9;
    pixels[i*4]=128+122*(h[at(x-1,y)]-h[at(x+1,y)]);
    pixels[i*4+1]=128+122*(h[at(x,y-1)]-h[at(x,y+1)]);
    pixels[i*4+2]=246;pixels[i*4+3]=h[i]<0?115:255;
  }
  const map=new T.DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

function surface(base,asphalt,uniforms){
  const mat=new T.MeshStandardMaterial({color:base.color,map:base.map,roughness:asphalt?.85:.93,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:base.side});
  mat.userData.baseRoad=base;
  mat.customProgramCacheKey=()=>asphalt?'pavement':'stone';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,uniforms,urban);
    s.vertexShader='varying vec3 roadPoint;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nroadPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=`
      uniform vec3 roadFlags;
      uniform sampler2D urbanMap;
      uniform bool urbanEnabled;
      uniform sampler2D fissures, mirrorMap;
      uniform mat4 mirrorVP;
      varying vec3 roadPoint;
      float spot(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float field(vec2 p){
        vec2 g=floor(p),f=smoothstep(0.,1.,fract(p));
        return mix(mix(spot(g),spot(g+vec2(1,0)),f.x),mix(spot(g+vec2(0,1)),spot(g+1.),f.x),f.y);
      }
    `+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 groundUV=roadPoint.xz;
      float patchiness=field(groundUV*.21)*.78+field(groundUV*.85)*.22;
      #ifdef ROAD_ASPHALT
      if(urbanEnabled){
        vec2 gritUV=groundUV*.32;
        float grit=texture2D(urbanMap,gritUV).r;
        float mottling=texture2D(urbanMap,groundUV*.073).r;
        diffuseColor.rgb*=1.+(grit-.65)*.92+(mottling-.65)*.45+(patchiness-.5)*.25;
      }
      if(roadFlags.y>.5){
        roughnessFactor=mix(.85,.2,smoothstep(.47,.56,patchiness));
        roughnessFactor=mix(roughnessFactor,.025,smoothstep(.67,.72,patchiness));
        diffuseColor.rgb*=mix(.55,1.,roughnessFactor/.85);
      }
      #else
      if(urbanEnabled){
        vec4 tile=texture2D(urbanMap,groundUV*.25);
        float stone=groundUV.y>6.79 ? tile.a : tile.g;
        diffuseColor.rgb*=(.22+1.15*stone)*(.94+.12*patchiness);
      }
      #endif
    `).replace('#include <normal_fragment_maps>' ,`
      #include <normal_fragment_maps>
      if(roadFlags.x>.5){
        vec4 relief=texture2D(fissures,groundUV*.126+patchiness*.18);
        vec2 slope=(relief.xy-.5)*1.5*smoothstep(.04,.35,roughnessFactor);
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
        diffuseColor.rgb*=relief.a;
      }
    `).replace('#include <opaque_fragment>',`
      #ifdef ROAD_ASPHALT
      if(roadFlags.z>.5){
        vec4 p=mirrorVP*vec4(roadPoint,1.);
        vec2 uvR=p.xy/max(.001,p.w)*.5+.5;
        vec2 border=min(uvR,1.-uvR);
        float fade=smoothstep(0.,.06,min(border.x,border.y))*(1.-smoothstep(18.,55.,length(vViewPosition)));
        float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        // Even puddles diffuse reflections. Reuse the mirror mip chain.
        float blur=2.65+roughnessFactor*3.4;
        vec3 reflected=textureLod(mirrorMap,uvR,blur).rgb;
        outgoingLight=mix(outgoingLight,reflected,fade*(.30+.49*fresnel)*(1.-roughnessFactor));
      }
      #endif
      #include <opaque_fragment>
    `);
    if(asphalt)s.defines={...s.defines,ROAD_ASPHALT:1};
  };
  return mat;
}

// Split the Kenney atlas into paint, glazing, lamp lenses and remaining trim.
// Keep the original index for restoring the low-cost model on demand.
const bodyIndices=new WeakMap();
function prepareCar(car,config,lighting){
  const body=car.getObjectByName('body')??(car.name?car.userData.shell.getObjectByName(car.name):null);
  const parts=[];
  car.traverse(o=>{if(o.isMesh&&o.name!=='vehicle-lenses')parts.push(o)});
  const expired=new Set();
  for(const obj of parts){
    if(obj.userData.extra){
      obj.removeFromParent();obj.dispose();obj.geometry.dispose();expired.add(obj.material);continue;
    }
    if(obj.userData.detail)obj.visible=config.detail;
    const old=Array.isArray(obj.material)?obj.material:[obj.material];
    if(!old[0]?.isMeshLambertMaterial&&!old[0]?.isMeshPhysicalMaterial)continue;
    const base=old[0];
    const plain={map:base.map,color:base.color,side:base.side,vertexColors:base.vertexColors,
      transparent:base.transparent,opacity:base.opacity,alphaTest:base.alphaTest};
    const mark=mat=>{
      if(config.motion&&!mat.transparent){
        mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.a=.4;')};
        mat.customProgramCacheKey=()=>'moving-car';
      }
      shadeVehicle(mat);
      return lighting?.apply(mat)??mat;
    };
    if(car.userData.coachbuilt){
      const material=obj.userData.paint && config.coat
        ? new T.MeshPhysicalMaterial({...plain,clearcoat:1,clearcoatRoughness:.20,roughness:.38})
        : new T.MeshLambertMaterial(plain);
      material.depthWrite=base.depthWrite;
      material.forceSinglePass=base.forceSinglePass;
      obj.material=mark(material);
      expired.add(base);
      continue;
    }
    const trim=mark(new T.MeshLambertMaterial(plain));
    for(const m of old)expired.add(m);
    obj.material=trim;
    if(obj!==body||!obj.geometry.attributes.uv||!base.map){
      if(config.coat&&!base.map&&base.color.g>base.color.b*1.3)
        obj.material=mark(new T.MeshPhysicalMaterial({...plain,clearcoat:1,clearcoatRoughness:.19,roughness:.38}));
      continue;
    }
    const g=obj.geometry,uv=g.attributes.uv;
    if(!bodyIndices.has(g))bodyIndices.set(g,g.index?Array.from(g.index.array):Array.from({length:uv.count},(_,i)=>i));
    const indices=bodyIndices.get(g);
    const next=g.clone();next.clearGroups();bodyIndices.set(next,indices);obj.geometry=next;g.dispose();
    if(!config.detail&&!config.coat){
      next.setIndex(indices);continue;
    }
    const groups=[[],[],[],[]];
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],x=Math.floor(uv.getX(a)*8),y=Math.floor(uv.getY(a)*4);
      const part=config.detail&&y===3&&x===0?2:config.detail&&y===3&&x<=2?3:
        config.coat&&(y<2||y===2&&x===6)?1:0;
      groups[part].push(a,indices[i+1],indices[i+2]);
    }
    // A fresh geometry releases the old GPU index when switching options.
    next.setIndex(groups.flat());
    const materials=[trim];
    let start=0;
    groups.forEach((list,i)=>{
      if(!list.length)return;
      if(i){
        const finish=i===1?{roughness:.37,clearcoat:1,clearcoatRoughness:.16}:
          i===2?{color:0x668fa4,roughness:.13,metalness:.21}:{roughness:.24};
        materials.push(mark(new T.MeshPhysicalMaterial({...plain,...finish})));
      }
      next.addGroup(start,list.length,i?materials.length-1:0);start+=list.length;
    });
    obj.material=materials;
    if(groups[2].length){
      const windowMesh=new T.BufferGeometry();
      const pos=next.attributes.position;
      windowMesh.setAttribute('position',new T.Float32BufferAttribute(groups[2].flatMap(i=>[pos.getX(i),pos.getY(i),pos.getZ(i)]),3));
      const trimEdges=new T.EdgesGeometry(windowMesh,28);windowMesh.dispose();
      const vertices=trimEdges.attributes.position;
      const bar=new T.CylinderGeometry(.009,.009,1,6);
      const frame=new T.InstancedMesh(bar,mark(new T.MeshLambertMaterial({color:0x25333c})),vertices.count/2);
      const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3(0,1,0),tmp=new T.Object3D();
      for(let i=0;i<vertices.count;i+=2){
        a.fromBufferAttribute(vertices,i);b.fromBufferAttribute(vertices,i+1);
        tmp.position.lerpVectors(a,b,.5);tmp.scale.y=a.distanceTo(b);
        tmp.quaternion.setFromUnitVectors(axis,b.sub(a).normalize());tmp.updateMatrix();
        frame.setMatrixAt(i/2,tmp.matrix);
      }
      trimEdges.dispose();frame.userData.extra=true;frame.name='window-frames';obj.add(frame);
    }
  }
  for(const m of expired)m.dispose();
}



