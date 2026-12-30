import {officialRoadBase} from './official-roads.js?v=0.0.184';
import {tx,tz} from './diagonal.js?v=0.0.184';
import {AXIS,LENGTH} from './boulevard.js?v=0.0.184';
import * as T from 'three';
import {END} from './orla.js?v=0.0.184';

export function lampCenter(p){
  return [p.x+p.tz*p.side*1.55,p.z-p.tx*p.side*1.55];
}

// Red stores light intensity and green stores local road height in decimetres.
export function streetLighting(network){
  const width=2048,height=1024,span=2*(END+16),depth=1024,offset=482;
  const data=new Uint8Array(width*height*2);
  for(const lamps of network.lampIndex.values())for(const p of lamps){
    const [x,z]=lampCenter(p);
    const ground=Math.round(10*officialRoadBase(x,z,network));
    const u=(x/span+.5)*width-.5,v=((z+offset)/depth+.5)*height-.5;
    const rx=11*width/span,rz=11*height/depth;
    for(let j=Math.max(0,Math.ceil(v-rz));j<=Math.min(height-1,v+rz);j++){
      for(let i=Math.max(0,Math.ceil(u-rx));i<=Math.min(width-1,u+rx);i++){
        const r2=((i-u)/rx)**2+((j-v)/rz)**2;
        if(r2>=1)continue;
        const k=2*(j*width+i);
        data[k+1]=ground;
        data[k]=Math.min(255,data[k]+Math.round(255*(1-r2)**2/(1+3*r2)));
      }
    }
  }
  const map=new T.DataTexture(data,width,height,T.RGFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const night={value:0};
  function apply(mat){
    const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-street';
    mat.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.streetNight=night;
      shader.uniforms.streetMap={value:map};
      shader.vertexShader='varying vec3 streetWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 streetP=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          streetP=instanceMatrix*streetP;
        #endif
        streetWorld=(modelMatrix*streetP).xyz;
      `);
      shader.fragmentShader='varying vec3 streetWorld; uniform sampler2D streetMap; uniform float streetNight;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(streetNight>0.001){
            // Diffuse glow below the LED frontage without per-panel lights.
            vec2 relativeXZ=streetWorld.xz-vec2(${AXIS}.0,-${LENGTH}.0);
            vec2 axis=vec2(${tx},${tz});
            float longitudinal=dot(relativeXZ,axis);
            float acrossSquare=dot(relativeXZ,vec2(-axis.y,axis.x));
            float falloff=(1.-smoothstep(56.,84.,abs(longitudinal)))*
              (1.-smoothstep(0.,40.,abs(acrossSquare+30.)));
            vec3 neon=mix(vec3(.18,.62,1.),vec3(1.,.13,.47),.5+.5*sin(.14*longitudinal));
            outgoingLight+=diffuseColor.rgb*neon*falloff*streetNight*.82;
            vec2 streetUV=(streetWorld.xz+vec2(0.,${offset}.0))/vec2(${span}.0,${depth}.0)+.5;
            vec2 lampData=texture2D(streetMap,streetUV).rg;
            float pool=lampData.r*streetNight;
            pool*=1.-smoothstep(3.,6.2,streetWorld.y-lampData.g*25.5);
            outgoingLight+=diffuseColor.rgb*vec3(2.65,2.21,1.48)*pool;
          }
          #include <opaque_fragment>
        `);
    };
    return mat;
  }
  return {apply,setNight(amount){night.value=amount},dispose(){map.dispose()}};
}



