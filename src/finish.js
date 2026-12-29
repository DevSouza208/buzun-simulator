import * as T from 'three';

// Linear scene color + depth. Alpha identifies the moving car (.4) and
// active HDR lamps (.7), leaving opaque scenery at 1.
const fragmentShader=`
varying vec2 uv0;
uniform sampler2D image,depthMap;
uniform vec2 pixel,lightUV;
uniform vec3 eye,lightDir,tint;
uniform mat4 inverseVP,previousVP,previousCarVP;
uniform float ground,shutter,day;
uniform bool grain,ao,mist,motion,bloom;
float hash(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
  vec3 f=smoothstep(0.,1.,fract(p)),i=floor(p);
  vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
  return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
             mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+1.),f.x),f.y),f.z);
}
vec3 positionAt(vec2 uv,float depth){
  vec4 world=inverseVP*vec4(uv*2.-1.,depth*2.-1.,1.);
  return world.xyz/world.w;
}
float occlusion(vec3 p,float d){
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  float occ=0.;
  float radius=clamp(.45/max(d,.1),.002,.07);
  for(int i=0;i<12;i++){
    float a=float(i)*2.39996;
    vec2 u=uv0+vec2(cos(a)*pixel.x/pixel.y,sin(a))*radius*(float(i)+1.)/12.;
    vec3 v=positionAt(u,texture2D(depthMap,u).r)-p;
    float len=max(.001,length(v));
    occ+=max(0.,dot(n,v)/len-.065)*(1.-smoothstep(.12,1.15,len));
  }
  return max(.5,1.-occ*.18);
}
vec3 glow(vec2 uv){
  vec4 tap=texture2D(image,uv);
  return abs(tap.a-.7)<.035?max(tap.rgb-1.,vec3(0.)):vec3(0.);
}
void main(){
  vec4 raw=texture2D(image,uv0);
  float depth=texture2D(depthMap,uv0).r;
  vec3 rgb=raw.rgb,p=positionAt(uv0,depth),ray=p-eye;
  float d=length(ray);
  bool car=abs(raw.a-.4)<.04;
  if(motion&&shutter>0.&&depth<1.){
    vec4 old=(car?previousCarVP:previousVP)*vec4(p,1.);
    vec2 vel=(old.xy/max(.01,old.w)*.5+.5-uv0)*shutter;
    vel*=min(1.,.035/max(length(vel),.00001));
    float count=1.;
    for(int i=1;i<=7;i++){
      vec2 u=uv0+vel*float(i)/7.;
      vec4 other=texture2D(image,u);
      if(abs(other.a-raw.a)<.04&&abs(texture2D(depthMap,u).r-depth)<.003){
        rgb+=other.rgb;count++;
      }
    }
    rgb/=count;
  }
  if(ao&&depth<1.)rgb*=occlusion(p,d);
  if(grain&&depth<1.){
    float variation=noise3(p*.32)*.13+noise3(p*2.1)*.055-.0925;
    rgb*=1.+variation+(hash(vec3(gl_FragCoord.xy,3.))-.5)*.055;
  }
  if(mist){
    float toward=pow(max(dot(normalize(ray),lightDir),0.),6.)*day;
    float path=min(165.,d),density=0.;
    for(int i=0;i<6;i++){
      float y=eye.y+ray.y/max(.001,d)*path*(float(i)+.5)/6.;
      density+=exp(-max(y-ground,0.)*.17);
    }
    float fog=1.-exp(-path*.00062*density);
    vec3 haze=mix(tint,vec3(1.15,.72,.39),toward*.7);
    rgb=mix(rgb,haze,fog);
    if(toward>.01){
      float shafts=0.;
      for(int i=0;i<16;i++){
        vec2 u=mix(uv0,lightUV,(float(i)+.5)/16.);
        if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.))))
          shafts+=step(.999999,texture2D(depthMap,u).r);
      }
      rgb+=vec3(1.,.73,.43)*shafts*.019*toward;
    }
  }
  if(bloom){
    vec3 halo=vec3(0.);
    for(int i=0;i<24;i++){
      float a=float(i)*2.39996,r=(float(i)+1.)/24.;
      halo+=glow(uv0+pixel*vec2(cos(a),sin(a))*(1.+r*r*18.))*(1.-r*.7);
    }
    rgb+=halo*.056;
  }
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createFinish(renderer,camera,hdr,renderWorld=(world,view)=>renderer.render(world,view)){
  const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const size=new T.Vector2(),vp=new T.Matrix4(),lastCar=new T.Matrix4(),invCar=new T.Matrix4();
  const values={image:null,depthMap:null,pixel:new T.Vector2(),lightUV:new T.Vector2(),
    eye:camera.position,lightDir:new T.Vector3(),tint:new T.Color(),inverseVP:new T.Matrix4(),
    previousVP:new T.Matrix4(),previousCarVP:new T.Matrix4(),ground:0,shutter:0,day:0,
    grain:false,ao:false,mist:false,motion:false,bloom:false};
  const u=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]));
  const mat=new T.ShaderMaterial({uniforms:u,fragmentShader,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'});
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat));
  let target,last=0;
  const light=new T.Vector3();
  return {
    reset(){last=0},
    draw(world,c,sun,car,post,paused){
      if(!post){
        if(target){target.dispose();target=null;last=0;u.image.value=u.depthMap.value=null}
        renderWorld(world,camera);return;
      }
      renderer.getDrawingBufferSize(size);
      if(!target||target.width!==size.x||target.height!==size.y){
        target?.dispose();
        target=new T.WebGLRenderTarget(size.x,size.y,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
          depthTexture:new T.DepthTexture(size.x,size.y)});
        u.image.value=target.texture;u.depthMap.value=target.depthTexture;
        values.pixel.set(1/size.x,1/size.y);last=0;
      }
      renderer.setRenderTarget(target);
      try{renderWorld(world,camera)}finally{renderer.setRenderTarget(null)}
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      values.inverseVP.copy(vp).invert();
      values.lightDir.subVectors(sun.position,sun.target.position).normalize();
      light.copy(camera.position).add(values.lightDir).project(camera);
      values.lightUV.set(.5+.5*light.x,.5+.5*light.y);
      values.tint.copy(world.fog.color);
      u.ground.value=car.position.y;u.day.value=Math.min(1,sun.intensity/2);
      for(const id of ['grain','ao','mist','motion','bloom'])u[id].value=c[id];
      const now=performance.now(),dt=now-last;
      u.shutter.value=last&&!paused&&dt>0&&dt<110?Math.min(1,8/dt)*(c.calmCamera ? .12 : 1):0;
      invCar.copy(car.matrixWorld).invert();
      values.previousCarVP.copy(values.previousVP).multiply(lastCar).multiply(invCar);
      renderer.toneMapping=c.aces?T.ACESFilmicToneMapping:T.NoToneMapping;
      renderer.render(scene,ortho);
      values.previousVP.copy(vp);lastCar.copy(car.matrixWorld);last=now;
    }
  };
}
