import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';

// Single batch of world-space puffs. No textures or per-frame allocations.
export function createEngineSmoke(scene,camera){
  // Only the driving camera sees damage FX. Avoid a second pass in wet roads.
  const layer=6;
  camera.layers.enable(layer);
  const count=10;
  const particles=Array.from({length:count},()=>({
    pos:new THREE.Vector3(),drift:new THREE.Vector3(),age:0,life:0
  }));
  const geometry=new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0
  ],3));
  geometry.setIndex([0,1,2,0,2,3]);
  const centers=new THREE.InstancedBufferAttribute(new Float32Array(count*4),4);
  const shades=new THREE.InstancedBufferAttribute(new Float32Array(count*2),2);
  geometry.setAttribute('centerSize',centers);
  geometry.setAttribute('shade',shades);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 centerSize;
      attribute vec2 shade;
      varying vec2 offset;
      varying vec2 tint;
      void main(){
        vec4 view=modelViewMatrix*vec4(centerSize.xyz,1.);
        // Cap projected radius and fade out before the camera enters the plume.
        float depth=-view.z;
        float radius=min(centerSize.w,max(0.,depth)*.18/projectionMatrix[1][1]);
        view.xy+=position.xy*radius;
        gl_Position=projectionMatrix*view;
        offset=position.xy;
        tint=vec2(shade.x,shade.y*smoothstep(1.,3.,depth));
      }`,
    fragmentShader:`
      varying vec2 offset;
      varying vec2 tint;
      void main(){
        float falloff=max(0.,1.-dot(offset,offset));
        gl_FragColor=vec4(vec3(.96,.98,1.)*tint.x,tint.y*falloff*falloff);
        #include <colorspace_fragment>
      }`
  });
  const cloud=new THREE.Mesh(geometry,material);
  cloud.layers.set(layer);
  cloud.frustumCulled=false;
  cloud.visible=false;
  scene.add(cloud);
  // Short HDR flare at the engine after a destructive high-speed impact.
  const flame=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`varying vec2 point;
      void main(){point=uv;gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,0.,0.,1.)+vec4(position.xy*length(modelMatrix[1].xyz),0.,0.));}`,
    fragmentShader:`varying vec2 point;uniform float time;
      void main(){
        float y=point.y,x=point.x-.5+.08*y*sin(y*9.+time*14.);
        float heat=1.-length(vec2(x*2.75,y))-.16*sin(29.*x+time*10.-y*7.)*y;
        if(heat<.12)discard;
        gl_FragColor=vec4(4.+heat*3.,.4+heat*heat*3.,.07+heat*.3,.7);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  flame.layers.set(layer);
  flame.visible=false;scene.add(flame);
  let next=0,credit=0;
  return function update(car,vehicle,health,speed,dt,night,bloom=false){
    const fire=car.userData.fire=health===0?Math.max(0,(car.userData.fire||0)-dt):0;
    flame.visible=bloom&&fire>0;
    if(flame.visible){
      const rear=/^(race|kart)/.test(vehicle.id);
      const h=Math.min(1,fire*2)*vehicle.height*.53;
      flame.position.set(0,vehicle.height*(rear?.48:.57)+h*.5,-((vehicle.centerForward??0)+(rear?-.34:.36)*vehicle.length))
        .applyQuaternion(car.quaternion).add(car.position);
      flame.scale.set(h*1.25,h,1);flame.material.uniforms.time.value=fire;
    }
    if(dt===0 || health>=45){
      if(cloud.visible)for(const p of particles)p.life=0;
      cloud.visible=false;credit=0;
      return;
    }
    dt=Math.min(dt,.15);
    const severity=1-health/45;
    const rear=vehicle.id.startsWith('kart-')||vehicle.id.startsWith('race');
    const forward=(vehicle.centerForward??0)+(rear?-.34:.36)*vehicle.length;
    const height=vehicle.height*(rear ? .48 : .57);
    credit+=dt*(1.8+severity*5.2);
    while(credit>=1){
      credit--;
      const p=particles[next];
      next=(next+1)%count;
      p.age=0;
      p.life=1.1+Math.random()*.32;
      p.pos.set((Math.random()-.5)*vehicle.width*.23,height,-forward)
        .applyQuaternion(car.quaternion).add(car.position);
      p.drift.set((Math.random()-.5)*.8,1.1+Math.random()*.65,-speed*.53)
        .applyQuaternion(car.quaternion);
    }
    let active=0;
    for(const p of particles){
      if(p.age>=p.life)continue;
      p.age+=dt;
      const t=Math.min(1,p.age/p.life);
      p.pos.addScaledVector(p.drift,dt);
      const drag=Math.exp(-1.25*dt);
      p.drift.x*=drag;p.drift.z*=drag;
      const size=(.16+t*.60)*(.85+severity*.25);
      const alpha=(.24+severity*.59)*Math.min(1,9*t)*(1-t)*(1-t);
      if(alpha<.016 || p.pos.distanceToSquared(camera.position)<1)continue;
      centers.setXYZW(active,p.pos.x,p.pos.y,p.pos.z,size);
      shades.setXY(active,(.52-.475*severity)*(1-.68*night),alpha);
      active++;
    }
    geometry.instanceCount=active;
    cloud.visible=active>0;
    centers.needsUpdate=shades.needsUpdate=true;
  };
}
