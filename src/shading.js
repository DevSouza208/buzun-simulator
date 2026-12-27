import * as T from 'three';

export const shadeUniforms={shadeSun:{value:new T.Vector3()},shadeStrength:{value:0}};
export const shadeHeader=`
uniform vec3 shadeSun;
uniform float shadeStrength;
vec3 facetTint(vec3 n){
  float key=dot(n,shadeSun);
  float lightBand=smoothstep(-.08,.18,key);
  float highlight=smoothstep(.64,.88,key);
  vec3 tint=mix(vec3(.72,.81,.97),vec3(1.04,1.015,.98),lightBand);
  tint+=highlight*vec3(.085,.066,.035);
  tint*=mix(.73,1.,smoothstep(-.85,.15,n.y));
  return mix(vec3(1.),tint,shadeStrength);
}
`;

// Shade reflected light only. Lenses, window emission and street lighting stay independent.
export function shadeVehicle(mat){
  const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-facets';
  mat.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    Object.assign(shader.uniforms,shadeUniforms);
    shader.fragmentShader=shadeHeader+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 facetN=inverseTransformDirection(normal,viewMatrix);
      float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float rim=edge*edge*edge*smoothstep(-.2,.65,facetN.y+dot(facetN,shadeSun)*.55);
      outgoingLight*=facetTint(facetN);
      outgoingLight+=vec3(.065,.089,.115)*rim*shadeStrength;
      #include <opaque_fragment>
    `);
  };
}

// One soft footprint, aligned to the chassis rather than the rolling body.
export function contactShade(scene,camera){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    uniforms:{axle:{value:new T.Vector2()},opacityScale:{value:1}},
    vertexShader:`
      varying vec2 footprint;
      void main(){
        footprint=position.xy*2.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 footprint;
      uniform vec2 axle;
      uniform float opacityScale;
      void main(){
        vec2 p=abs(footprint);
        vec2 q=max(p-vec2(.37,.52),0.)/vec2(.62,.47);
        float body=1.-smoothstep(.04,1.,length(q));
        float tires=1.-smoothstep(.04,1.,length((p-axle)*vec2(3.5,6.)));
        gl_FragColor=vec4(0.,0.,0.,(.43*body+.32*tires)*opacityScale);
      }`
  });
  const patch=new T.Mesh(new T.PlaneGeometry(1,1),material);
  patch.name='vehicle-contact';
  patch.layers.set(7);camera.layers.enable(7);
  patch.visible=false;
  scene.add(patch);
  return (car,vehicle,sun,night,enabled)=>{
    shadeUniforms.shadeStrength.value=enabled?1-night*.85:0;
    shadeUniforms.shadeSun.value.subVectors(sun.position,sun.target.position).normalize();
    patch.visible=enabled&&car.visible;
    if(!patch.visible)return;
    const w=vehicle.width*1.55,l=vehicle.length*1.32;
    patch.position.copy(car.position);
    patch.quaternion.copy(car.quaternion);
    patch.translateY(.023);
    patch.translateZ(-(vehicle.centerForward??0));
    patch.rotateX(-Math.PI/2);
    patch.scale.set(w,l,1);
    material.uniforms.axle.value.set((vehicle.trackWidth??vehicle.width*.8)/w,(vehicle.wheelbase??vehicle.length*.6)/l);
    material.uniforms.opacityScale.value=1-night*.28;
  };
}
