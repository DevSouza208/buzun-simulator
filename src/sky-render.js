import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import { skyState } from './day-night.js?v=0.0.186';

const COLORS=[
  {fog:'#aec3f2',sky:'#fff6e5',ground:'#778a77',sun:'#fff0d2',water:'#639db9',ambient:2.3,direct:2.1},
  {fog:'#f9dfc3',sky:'#ffcfab',ground:'#777781',sun:'#ffa56a',water:'#83839e',ambient:1.35,direct:1.5},
  {fog:'#2e3a68',sky:'#91aaf0',ground:'#61697e',sun:'#9bb8ff',water:'#263957',ambient:.64,direct:.16}
].map(config=>({...config,...Object.fromEntries(['fog','sky','ground','sun','water'].map(key=>[key,new THREE.Color(config[key])]))}));

export function createSkyRenderer(scene,camera,hemisphere,sun,{onNight=()=>{},onWaterColor=()=>{}}={}){
  // One small sphere follows the camera, independent of the view distance.
  // Texture UVs are equirectangular; the background never needs chunks.
  const weights=new THREE.Vector3(1,0,0);
  const material=new THREE.ShaderMaterial({
    uniforms:{sunVector:{value:new THREE.Vector3()},warmth:{value:0},dayMap:{value:null},twilightMap:{value:null},nightMap:{value:null},weights:{value:weights}},
    vertexShader:`varying vec3 vRay; varying vec2 vSkyUv;
      void main(){vRay=position;vSkyUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec3 vRay; uniform vec3 sunVector;uniform float warmth;uniform sampler2D dayMap;
      uniform sampler2D twilightMap;
      uniform sampler2D nightMap;
      uniform vec3 weights;
      varying vec2 vSkyUv;
      void main(){
        vec3 sky=vec3(0.0);
        if(weights.x>0.0)sky+=texture2D(dayMap,vSkyUv).rgb*weights.x;
        if(weights.y>0.0)sky+=texture2D(twilightMap,vSkyUv).rgb*weights.y;
        if(weights.z>0.0)sky+=texture2D(nightMap,vSkyUv).rgb*weights.z;
        float alignment=max(0.,dot(normalize(vRay),sunVector));
        sky+=warmth*vec3(1.,.68,.36)*(.56*pow(alignment,92.)+5.*smoothstep(.99976,.99992,alignment));
        gl_FragColor=vec4(sky,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side:THREE.BackSide,depthTest:false,depthWrite:false,toneMapped:true,fog:false
  });
  const dome=new THREE.Mesh(new THREE.SphereGeometry(12,40,24),material);
  dome.name='skybox';dome.renderOrder=-10000;dome.frustumCulled=false;dome.visible=false;
  scene.add(dome);
  const loader=new THREE.TextureLoader();
  const maps=['day','morning','night'];
  const pending=maps.map(name=>new Promise((resolve,reject)=>{
    loader.load(new URL('../assets/kenney/skyboxes/'+name+'.webp',import.meta.url).href,texture=>{
      texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=THREE.RepeatWrapping;
      texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;
      resolve(texture);
    },undefined,reject);
  }));
  const ready=Promise.allSettled(pending).then(results=>{
    if(results.some(result=>result.status==='rejected')){
      for(const result of results)if(result.status==='fulfilled')result.value.dispose();
      console.warn('Buzun: skyboxes indisponíveis, usando céu de cor sólida.');
      return false;
    }
    [material.uniforms.dayMap.value,material.uniforms.twilightMap.value,material.uniforms.nightMap.value]=results.map(result=>result.value);
    dome.visible=true;return true;
  });
  const color=new THREE.Color(),direction=new THREE.Vector3();
  let lastMinute=NaN,state,lastWarm;
  const sunset=new THREE.Color('#ffcb91');
  function mixColor(target,key){
    target.setRGB(0,0,0);
    for(let i=0;i<3;i++)target.add(color.copy(COLORS[i][key]).multiplyScalar(weights.getComponent(i)));
  }
  function mixNumber(key){return COLORS.reduce((sum,c,i)=>sum+c[key]*weights.getComponent(i),0);}
  function apply(minutes,anchorX,anchorY,anchorZ,warm=false){
    // Minute-based lighting updates prevent expensive per-frame color changes.
    const minute=Math.floor(minutes);
    if(minute!==lastMinute||warm!==lastWarm){
      if(lastWarm!==warm){
        sun.castShadow=warm;
        scene.getObjectByName('city-chunks')?.traverse(o=>{
          if(o.userData.buildingShadow)o.castShadow=warm;
        });
      }
      lastWarm=warm;
      lastMinute=minute;
      state=skyState(minute);weights.set(state.day,state.twilight,state.night);
      mixColor(scene.fog.color,'fog');scene.background.copy(scene.fog.color);
      mixColor(hemisphere.color,'sky');mixColor(hemisphere.groundColor,'ground');hemisphere.intensity=mixNumber('ambient');
      mixColor(sun.color,'sun');sun.intensity=mixNumber('direct');
      mixColor(colorOutput,'water');onWaterColor(colorOutput);
      // Streetlights and headlights fade in through the late twilight.
      onNight(Math.min(1,state.night+state.twilight*.25));
      direction.fromArray(state.lightDirection).normalize();
      const amount=warm?state.day+state.twilight:0;
      if(amount>0){
        const angle=14*Math.PI/180,azimuth=Math.atan2(direction.z,direction.x);
        direction.lerp(colorDirection.set(Math.cos(azimuth)*Math.cos(angle),Math.sin(angle),Math.sin(azimuth)*Math.cos(angle)),amount).normalize();
        sun.color.lerp(sunset,amount*.8);
        sun.intensity*=1+amount*.62;
        hemisphere.intensity*=1-amount*.29;
      }
      material.uniforms.sunVector.value.copy(direction);
      material.uniforms.warmth.value=amount;
      direction.multiplyScalar(32);
      sun.shadow.radius=warm?3:1;
      sun.shadow.normalBias=warm?.016:.025;
    }
    sun.target.position.set(anchorX,anchorY,anchorZ);
    sun.position.copy(sun.target.position).add(direction);
    return state;
  }
  const colorOutput=new THREE.Color(),colorDirection=new THREE.Vector3();
  function followCamera(){dome.position.copy(camera.position);}
  return {apply,followCamera,ready,dome};
}



