import * as T from 'three';
import {LUZ_ROUNDABOUT} from './plaza-roundabout.js?v=0.0.179';

// Eight original campaigns on a single static atlas. Only a clock changes at runtime.
const campaigns=[
  ['BUZUN.', 'ORLA  •  01', '#103f39','#ccf66b'],
  ['ONDA', 'RÁDIO   98.7', '#50219a','#fc779e'],
  ['LUX', 'ARCADE', '#123382','#48eeff'],
  ['SOL', 'CLUBE DE PRAIA', '#d23a33','#ffc94f'],
  ['IPÊ', 'CAFÉ   /   24 H', '#7f224f','#ffb1c1'],
  ['VOLT', 'ENERGIA', '#262347','#d7fa42'],
  ['MARÉ', 'AO VIVO', '#00757e','#5ffdd4'],
  ['LUZ', 'CINEMA', '#251d48','#ff4879']
];
export function screenMaterial(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  campaigns.forEach(([title,sub,bg,ink],i)=>{
    ctx.save();
    ctx.translate(i%2*512,Math.floor(i/2)*256);
    ctx.beginPath();ctx.rect(0,0,512,256);ctx.clip();
    ctx.fillStyle=bg;ctx.fillRect(0,0,512,256);
    ctx.fillStyle=ctx.strokeStyle=ink;
    ctx.lineWidth=8;
    for(let j=0;j<9;j++){
      if(i%4===0){
        ctx.beginPath();ctx.arc(455,56,j*15+7,0,Math.PI*2);ctx.stroke();
      }else if(i%4===1){
        const h=45+136*Math.abs(Math.cos(j*.57));
        ctx.fillRect(346+j*19,128-h/2,11,h);
      }else if(i%4===2){
        ctx.save();ctx.translate(446,130);ctx.rotate(.785);
        ctx.strokeRect(-j*11,-j*11,j*22,j*22);ctx.restore();
      }else{
        ctx.beginPath();ctx.arc(437,97,85,0,Math.PI*2);ctx.fill();
        ctx.fillRect(344,190+j*8,180,5);
      }
    }
    ctx.fillStyle='#fff';ctx.font='900 112px sans-serif';
    ctx.fillText(title,28,150,294);
    ctx.fillStyle=ink;ctx.font='bold 28px sans-serif';ctx.fillText(sub,34,200,280);
    ctx.fillRect(34,45,64,7);
    ctx.restore();
  });
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  const material=new T.MeshBasicMaterial({map,toneMapped:false});
  const clock={value:0};
  material.onBeforeRender=()=>{clock.value=performance.now()*.001%1200;};
  material.onBeforeCompile=shader=>{
    shader.uniforms.panelClock=clock;
    shader.fragmentShader='uniform float panelClock;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 panel=vMapUv;
      vec2 cell=fract(panel*vec2(2.,4.));
      float time=panelClock+floor(panel.y*4.)*1.33;
      float page=floor((time+.48*cell.x)/6.);
      panel.x=fract(panel.x+mod(page,2.)*.5);
      float sweep=max(0.,1.-abs(fract(time*.25)*1.6-.3-cell.x)*4.);
      diffuseColor.rgb*=texture2D(map,panel).rgb*(1.45+.46*sweep);
    `);
  };
  return material;
}

export function screensForChunk(chunk,lots,material,modules){
  const positions=[],uv=[];
  for(const l of lots){
    if(l.screen==null)continue;
    const c=Math.cos(l.yaw),s=Math.sin(l.yaw);
    const front=l.depth/2;
    const frame=(x,y,w,h,z,color)=>modules.push({shape:'box',x:l.x+c*x+s*(front+z),
      z:l.z-s*x+c*(front+z),w,h,d:.57,base:l.base,y:y-h/2,yaw:l.yaw,angle:0,color,lot:l});
    function panel(i,y,w,h){
      w=Math.min(w,l.width-.65);
      if(y+h/2>l.model.height-.4)return;
      frame(0,y,w+.56,h+.56,.85,0x12152a);
      for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const x=w*(a-.5),z=front+1.16;
        positions.push(l.x+c*x+s*z,l.base+y+(b-.5)*h,l.z-s*x+c*z);
        uv.push((i%2*512+3+506*a)/1024,1-(Math.floor(i/2)*256+3+250*(1-b))/1024);
      }
    }
    // Stagger the screens so shopfronts and window bays remain legible.
    const w=[19,15,18,14,20,16,19,15][l.screen];
    const bottom=[6,9,7,11,5.5,8,6,10][l.screen];
    const h=w*.51;
    panel(l.screen,bottom+h/2,w,h);
    const upper=bottom+h+1.6;
    panel((l.screen+3)%8,upper+4.3,16,8.6);
    if(l.screen%3===0&&upper+18<l.model.height)panel((l.screen+5)%8,upper+14,15,8);
    if(l.plazaLighting&&l.model.height>18){
      const dx=LUZ_ROUNDABOUT.x-l.x,dz=LUZ_ROUNDABOUT.z-l.z,side=dx*c-dz*s>=0?1:-1;
      const i=(l.screen+1)%8,w=Math.min(14,l.depth-.8),h=w*.5,y=8+h/2;
      const yaw=l.yaw+side*Math.PI/2;
      const x=l.x+c*side*(l.width/2+.64),z=l.z-s*side*(l.width/2+.64);
      modules.push({shape:'box',x,z,w:w+.5,h:h+.5,d:.38,base:l.base,y:y-h/2,yaw,angle:0,color:0x12152a,lot:l});
      const cc=Math.cos(yaw),ss=Math.sin(yaw);
      for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const u=w*(a-.5);
        positions.push(x+cc*u+ss*.25,l.base+y+(b-.5)*h,z-ss*u+cc*.25);
        uv.push((i%2*512+3+506*a)/1024,1-(Math.floor(i/2)*256+3+250*(1-b))/1024);
      }
    }
  }
  if(!positions.length)return;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const mesh=new T.Mesh(geometry,material);
  mesh.name='luz-led';chunk.add(mesh);
}

