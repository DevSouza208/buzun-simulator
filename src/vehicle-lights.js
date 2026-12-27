import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

// Local coordinates of supplementary lamps on bodies without a painted lens.
// [distance from centre, height, depth, width, height of lens]
const mounts={
  sedan:[[.538,.635,1.619,.364,.11],[.538,.718,-1.676,.364,.11]],
  ambulance:[null,[.6,.39,-1.575,.093,.31]],
  race:[[.24,.056,1.23,.14,.068],[.19,.12,-1.28,.14,.085]],
  'race-future':[[.28,.055,1.28,.16,.068],[.18,.12,-1.33,.14,.09]],
  kart:[[.19,.178,.7834,.125,.06],[.098,.352,-.572,.095,.062]],
  tractor:[null,[.32,.82,-.76,.155,.09]],
  'tractor-police':[null,[.32,.82,-.81,.155,.09]],
  'tractor-shovel':[[.18,.56,.6629,.14,.09],[.31,.69,-1.04,.16,.09]],
  prototype:[[.70,1.03,2.22,.42,.19],[.70,1.02,-2.30,.40,.19]]
};

// Kenney's atlas shares colours with trim and roof beacons. Select only
// outward-facing triangles at the correct end, in unscaled body space.
export function lensFaces(geometry,id,front,side){
  const sign=front?1:-1;
  const mount=mounts[id.startsWith('kart-')?'kart':id]?.[front?0:1];
  if(mount){
    const [x,y,z,w,h]=mount;
    const corners=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];
    return corners.map(([a,b])=>[side*(x+a*w/2),y+b*h/2,z+sign*.003]);
  }
  const {position,uv,normal}=geometry.attributes;
  const index=geometry.index;
  const tractor=id.startsWith('tractor');
  const column=front?(tractor ? .09375 : .21875):.34375;
  const points=[];
  for(let i=0;i<(index?.count??position.count);i+=3){
    const a=index?index.getX(i):i;
    if(Math.abs(uv.getX(a)-column)>.005 || uv.getY(a)<.749 ||
       normal.getZ(a)*sign<.35 || position.getZ(a)*sign<.55 ||
       position.getX(a)*side<=0 || (tractor && position.getY(a)>.7))continue;
    for(let j=i;j<i+3;j++){
      const k=index?index.getX(j):j;
      points.push([position.getX(k),position.getY(k),position.getZ(k)]);
    }
  }
  return points;
}

export function attachVehicleLights(car,id){
  const shell=car.userData.shell;
  const body=shell.getObjectByName('body')??shell.getObjectByName(id)??shell;
  const prototype=body===shell;
  const vertices=[],zones=[],beams=[];
  for(const front of [true,false])for(const side of [-1,1]){
    // The imported model is rotated 180 degrees. Positive local X is left.
    const points=lensFaces(body.geometry,prototype && !mounts[id]?'prototype':id,front,side);
    if(!points.length)continue;
    let min=Infinity,max=-Infinity,y=0,z=-Infinity;
    for(const [px,py,pz] of points){
      min=Math.min(min,Math.abs(px));max=Math.max(max,Math.abs(px));
      y+=py;z=Math.max(z,pz);
    }
    for(const [px,py,pz] of points){
      vertices.push(prototype?-px:px,py,prototype?-pz:pz);
      zones.push((Math.abs(px)-min)/Math.max(.001,max-min),front?1:0,side);
    }
    if(front){
      const dir=prototype?-1:1;
      const x=side*(min+max)/2, cy=y/points.length;
      const beam=new THREE.SpotLight(0xfff0ca,0,65,Math.PI/6,.55,2);
      beam.position.set(x*dir,cy,(z+.025)*dir);
      beam.target.position.set((x+side*.45)*dir,cy-.85,(z+22)*dir);
      body.add(beam,beam.target);
      beams.push(beam);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('zone',new THREE.Float32BufferAttribute(zones,3));
  const state=new THREE.Vector4();
  const material=new THREE.ShaderMaterial({
    uniforms:{state:{value:state}},side:THREE.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      attribute vec3 zone;
      varying vec3 lens;
      void main(){
        lens=zone;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 lens;
      uniform vec4 state;
      void main(){
        bool front=lens.y>.5;
        bool turn=abs(state.w)>1.5 || state.w*lens.z>.5;
        vec3 c;
        if(turn && lens.x>.60) c=vec3(1.,.39,.008);
        else if(!front && state.z>.5 && lens.x<.29) c=vec3(.9,.96,1.);
        else if(!front && state.y>.5) c=vec3(1.,.025,.012);
        else if(state.x>.001) c=front?vec3(1.,.94,.69):vec3(.46,.004,.002);
        else discard;
        gl_FragColor=vec4(c*(front?4.2:2.6),.7);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const lenses=new THREE.Mesh(geometry,material);
  lenses.name='vehicle-lenses';
  body.add(lenses);
  return (amount,braking,reverse,signal)=>{
    const blink=signal==='hazard'?2:signal==='signalLeft'?1:signal==='signalRight'?-1:0;
    state.set(amount,Number(braking),Number(reverse),blink);
    lenses.visible=!!(amount||braking||reverse||blink);
    for(const beam of beams)beam.intensity=225*amount;
  };
}
