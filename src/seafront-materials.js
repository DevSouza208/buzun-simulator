import {shadeHeader,shadeUniforms} from './shading.js?v=0.0.188';
import {urban} from './urban-texture.js?v=0.0.188';
import * as T from 'three';

// One tile shared by all chunks. RG = height gradients, B = cavity AO, A = height.
function reliefTile(){
  const n=256,h=new Float32Array(n*n),bytes=new Uint8Array(n*n*4);
  let seed=981;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const cells of [4,16,64,256]){
    const noise=Float32Array.from({length:cells*cells},()=>random()-.5);
    const sample=(x,y)=>noise[(y%cells)*cells+x%cells];
    for(let i=0;i<h.length;i++){
      const u=i%n*cells/n,v=Math.floor(i/n)*cells/n,x=Math.floor(u),y=Math.floor(v);
      const a=u-x,b=v-y;
      h[i]+=(1-b)*((1-a)*sample(x,y)+a*sample(x+1,y))+b*((1-a)*sample(x,y+1)+a*sample(x+1,y+1));
    }
  }
  const at=(x,y)=>h[(y&255)*n+(x&255)];
  const pack=v=>Math.round(255*Math.max(0,Math.min(1,v)));
  for(let i=0;i<h.length;i++){
    const x=i%n,y=Math.floor(i/n),l=at(x-1,y),r=at(x+1,y),b=at(x,y-1),t=at(x,y+1);
    bytes.set([pack(.5+(l-r)*.4),pack(.5+(b-t)*.4),pack(1-Math.max(0,(l+r+b+t)/4-h[i])*.48),pack(.5+h[i]*.28)],4*i);
  }
  const tile=new T.DataTexture(bytes,n,n);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.generateMipmaps=true;tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter;
  tile.needsUpdate=true;return tile;
}

const shared=`
varying vec3 coastPos;
uniform float coastNight, coastTime;
uniform bool coastDetail, coastDepth, coastLight, coastWater;
uniform sampler2D coastTile, urbanMap;
uniform bool urbanEnabled;
float coastHash(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float shoreDistance(vec2 p){
  return 52.+3.*sin(p.x/75.)+1.8*cos(p.x/33.)-p.y;
}
`;
const facadeVarying='varying vec3 coastLocal; varying vec3 coastSize; varying vec3 coastEye; varying float coastKind; varying float coastSeed;\n';
const surface=`
  vec3 coastView=normalize(cameraPosition-coastPos);
  vec3 coastN=normalize(inverseTransformDirection(normal,viewMatrix));
  vec3 coastU=abs(coastN.y)>.7?vec3(1,0,0):normalize(cross(vec3(0,1,0),coastN));
  vec3 coastV=cross(coastN,coastU);
  vec2 coastUV=vec2(dot(coastPos,coastU),dot(coastPos,coastV));
  float coastAO=1.;
  vec3 coastGlow=vec3(0.);
  float coastNear=1.-smoothstep(12.,44.,length(vViewPosition));
  if(coastDetail && coastMat<.5){
    vec2 st=coastUV*.42;
    vec4 texel=texture2D(coastTile,st);
    if(coastDepth && coastNear>0.){
      vec2 dir=vec2(dot(coastView,coastU),dot(coastView,coastV));
      st+=dir*(texel.a-.5)*.009*coastNear/max(.32,dot(coastN,coastView));
      texel=texture2D(coastTile,st);
    }
    float patchTone=texture2D(coastTile,coastUV*.031+coastPos.y*.014).a;
    diffuseColor.rgb*=1.+(patchTone-.5)*.15+(texel.a-.5)*.18;
    coastAO=texel.b;
    roughnessFactor=clamp(.87+(texel.a-.5)*.18,.65,1.);
    vec3 bump=coastU*(texel.r-.5)+coastV*(texel.g-.5);
    normal=normalize(normal+mat3(viewMatrix)*bump*.29*coastNear);
  }
`;
const facade=`
  if(urbanEnabled && coastMat<.5 && abs(coastN.y)<.45){
    float finish=coastHash(vec2(coastSeed,17.));
    vec4 facing=texture2D(urbanMap,coastUV*.5);
    if(coastSize.y>9. && finish>.42){
      diffuseColor.rgb*=.39+.92*facing.b;
    }else if(coastSize.y>.72 && coastSize.y<1.1 && coastSize.x>2.){
      diffuseColor.rgb*=.32+1.03*facing.b;
    }else{
      diffuseColor.rgb*=.82+.28*facing.r;
    }
  }
  if(coastDetail && coastMat<.5){
    float baseDist=(coastLocal.y+.5)*coastSize.y;
    float wallShade=smoothstep(0.,1.6,baseDist);
    float floorY=mod(baseDist-4.,3.);
    if(coastSize.y>10. && abs(coastN.y)<.5){
      coastAO*=mix(.64,1.,wallShade)*(1.-.17*smoothstep(2.32,3.,floorY));
      diffuseColor.rgb*=mix(vec3(.75,.72,.68),vec3(1.),wallShade);
    }
    if(coastN.y<-.8)coastAO*=.68;
  }
  if(coastMat>.5 && coastMat<1.5 && (coastDetail||coastLight||urbanEnabled)){
    vec2 pane=coastLocal.xy+.5;
    float wide=step(8.,coastSize.x);
    float bays=mix(1.,6.,wide);
    float level=floor(pane.y*max(1.,floor(coastSize.y/3.)));
    float choice=coastHash(vec2(coastSeed+floor(pane.x*bays),level+2.));
    pane=fract(pane*vec2(bays,max(1.,floor(coastSize.y/3.))));
    vec2 edge=min(pane,1.-pane);
    float frame=smoothstep(.016,.045,min(edge.x,edge.y));
    vec2 inside=pane;
    if(coastDepth)inside-=clamp(coastEye.xy/max(abs(coastEye.z),.35),vec2(-1.),vec2(1.))*.16*coastNear;
    float curtain=smoothstep(.08,.11,abs(inside.x-.5)-.13-choice*.2);
    float blind=step(.72+.23*choice,inside.y);
    if(coastDetail){
      vec3 reflected=reflect(-coastView,coastN);
      vec3 sky=mix(vec3(.035,.115,.14),vec3(.46,.72,.91),smoothstep(-.15,.6,reflected.y));
      float fresnel=pow(1.-clamp(dot(coastN,coastView),0.,1.),3.);
      diffuseColor.rgb=mix(vec3(.035,.087,.105),sky,.26+.44*fresnel);
      diffuseColor.rgb*=.66+.45*choice+.17*curtain-.14*blind;
      coastAO=mix(.42,1.,frame);
      roughnessFactor=.18;
      coastGlow=sky*(.09+.19*fresnel)*(1.-coastNight)*frame;
    }
    if(urbanEnabled){
      float slats=inside.y*14.;
      float visibility=1.-smoothstep(.16,.55,fwidth(slats));
      float shade=1.-smoothstep(.30,.46,abs(fract(slats)-.5));
      float covering=step(.54,choice)*smoothstep(.42,.52,inside.y)*visibility;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.43,.41),covering*shade*.66);
      float bar=1.-smoothstep(.013,.024,abs(pane.y-.78));
      diffuseColor.rgb*=mix(.36,1.,frame)*(1.-wide*bar*.55*coastNear);
      frame*=1.-wide*bar*.8*coastNear;
    }
    if(coastLight && choice>.48-wide*.21){
      vec3 lamp=mix(vec3(1.,.46,.16),vec3(1.,.81,.48),fract(choice*7.));
      coastGlow+=lamp*frame*coastNight*(1.1+.38*choice)*(.55+.45*pane.y)*(1.-.36*curtain-.5*blind);
    }
  }
  if(coastDetail && coastMat>1.5){
    roughnessFactor=.39;metalnessFactor=.28;
  }
  if(shadeStrength>0.){
    vec3 tint=facetTint(coastN);
    float y=(coastLocal.y+.5)*coastSize.y;
    float occlusion=0.;
    if(abs(coastN.y)<.5){
      if(coastSize.y>9.){
        float underSlab=smoothstep(2.12,2.93,mod(y-4.,3.))*step(3.1,y);
        occlusion=.31*(1.-smoothstep(0.,1.35,y))+.20*underSlab;
      }else if(coastMat>.5 && coastMat<1.5){
        occlusion=.29*smoothstep(.18,.5,coastLocal.y);
      }else if(coastSize.x>1. && coastSize.y<1.){
        occlusion=.15*smoothstep(.19,.5,coastLocal.y);
      }
    }
    diffuseColor.rgb*=tint*(1.-shadeStrength*occlusion);
  }
`;
const beach=`
  if(urbanEnabled){
    vec4 grains=texture2D(urbanMap,coastPos.xz*.27);
    if(coastPos.z< -9.75){
      diffuseColor.rgb*=.64+.56*grains.r+(texture2D(coastTile,coastPos.xz*.17).a-.5)*.46;
    }else if(coastPos.z>15.7){
      diffuseColor.rgb*=.78+.34*grains.r;
    }
  }
  if(coastDetail && coastPos.z>15.7){
    float d=shoreDistance(coastPos.xz);
    float wetSand=1.-smoothstep(0.,5.,d+.36*sin(coastTime+coastPos.x));
    float ridge=sin(coastPos.z*13.+2.*sin(coastPos.x*1.2)+sin(coastPos.x*3.));
    diffuseColor.rgb*=mix(vec3(1.11,1.03,.97),vec3(.59,.64,.67),wetSand)*(1.+.034*ridge*coastNear);
    roughnessFactor=mix(.94,.32,wetSand);
  }
`;
const sea=`
  if(coastWater){
    vec2 p=coastPos.xz;
    float d=shoreDistance(p),t=coastTime;
    float noise=texture2D(coastTile,p*.044+vec2(t*.008,0.)).a;
    float canalT=clamp((-p.y-250.)/700.,0.,1.);
    float canalX=-760.+290.*canalT*canalT*(3.-2.*canalT);
    float slope=290.*6.*canalT*(1.-canalT)/700.;
    float cd=abs(p.x-canalX)/sqrt(1.+slope*slope)-13.;
    float channel=(1.-smoothstep(-1.,3.,cd))*smoothstep(0.,40.,d);
    float wave=sin(d*2.7-t*1.9+noise*3.+sin(p.x*.53));
    float foam=1.-smoothstep(.1,1.35,abs(d+.6+.48*wave));
    foam+=.52*smoothstep(.75,1.,wave)*(1.-smoothstep(1.,7.,abs(d)));
    float sparkle=smoothstep(.74,.96,texture2D(coastTile,p*vec2(.08,.29)+vec2(.013,-.04)*t).a);
    vec3 seaColor=mix(vec3(.035,.62,.56),vec3(.026,.23,.39),smoothstep(1.,29.,abs(d)+noise*4.));
    seaColor*=.94+.13*noise+.04*wave;
    diffuseColor.rgb=mix(mix(seaColor,vec3(.89,.98,.95),clamp(foam+sparkle*.5,0.,1.)),vec3(.07,.29,.31)*(.92+.14*noise+.025*wave)+sparkle*.025,channel)*mix(1.,.085,coastNight);
  }
`;

export function seafrontMaterials(config){
  const uniforms={coastTile:{value:reliefTile()},coastTime:{value:0},coastNight:{value:0},
    coastDetail:{value:false},coastDepth:{value:false},coastLight:{value:false},coastWater:{value:false}};
  function dress(material,kind){
    const building=kind==='facade';
    material.customProgramCacheKey=()=> 'orla-'+kind;
    material.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms,urban,shadeUniforms);
      const vars=building?facadeVarying:'';
      s.vertexShader='varying vec3 coastPos;\n'+vars+(building?'attribute float finishKind;\n':'')+s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        ${building?`mat4 coastM=modelMatrix*instanceMatrix;
        coastLocal=position;coastKind=finishKind;
        coastSize=vec3(length(coastM[0].xyz),length(coastM[1].xyz),length(coastM[2].xyz));
        coastSeed=dot(coastM[3].xyz,vec3(3.71,5.33,2.67));
        coastEye=normalize(cameraPosition-coastM[3].xyz)*mat3(coastM)* (1./coastSize);
        coastPos=(coastM*vec4(transformed,1.)).xyz;`:'coastPos=(modelMatrix*vec4(transformed,1.)).xyz;'}
      `);
      s.fragmentShader=shadeHeader+shared+vars+s.fragmentShader;
      if(kind==='sea')s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+sea);
      else s.fragmentShader=s.fragmentShader
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat coastMat='+(building?'coastKind':'0.')+';\n'+surface+(building?facade:beach))
        .replace('#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=coastAO;totalEmissiveRadiance+=coastGlow;');
    };
    return material;
  }
  return {
    building:dress(new T.MeshStandardMaterial({roughness:.82}),'facade'),
    sand:dress(new T.MeshStandardMaterial({vertexColors:true,roughness:.92}),'beach'),
    sea:dress(new T.MeshBasicMaterial({color:'#639db9'}),'sea'),
    update(night,time){
      uniforms.coastNight.value=night;uniforms.coastTime.value=time;
      uniforms.coastDetail.value=config.coast;
      uniforms.coastDepth.value=config.coast&&config.depth;
      uniforms.coastLight.value=config.windows;uniforms.coastWater.value=config.surf;
    }
  };
}

// One folded, tapered blade, instanced around each crown.
export function frondGeometry(){
  const points=[],indices=[];
  for(let i=0;i<=8;i++){
    const u=i/8,w=.5*Math.pow(Math.sin(Math.PI*u),.65)+.009;
    const y=.62*Math.sin(u*Math.PI)-.46*u*u;
    points.push(u,y-w*.43,-w,u,y,0,u,y-w*.43,w);
    if(i)for(let j=0;j<2;j++){
      const k=(i-1)*3+j;
      indices.push(k,k+1,k+3,k+1,k+4,k+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
export function parasolGeometry(){
  const g=new T.ConeGeometry(.5,1,12,1,true).toNonIndexed();
  const colors=[];
  for(let i=0;i<g.attributes.position.count;i++){
    const a=i%6<3?1:.61;
    colors.push(a,a,a);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return g;
}



