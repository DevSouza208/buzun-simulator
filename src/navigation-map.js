
import {MAP_IMAGE} from './map-image.js?v=0.0.73';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Mundo lógico 6000m de largura; imagem encaixada nesse retângulo.
const W=6000,H=6000*952/1400;
const NODES={"n1": [0.335, 0.0], "n2": [0.27, 0.13], "n3": [0.27, 0.27], "n4": [0.2, 0.27], "n5": [0.145, 0.34], "n6": [0.11, 0.44], "n7": [0.145, 0.545], "n8": [0.21, 0.555], "n9": [0.27, 0.545], "n10": [0.27, 0.43], "n11": [0.27, 0.68], "n12": [0.21, 0.8], "n13": [0.215, 0.855], "n14": [0.3, 0.855], "n15": [0.45, 0.855], "n16": [0.65, 0.855], "n17": [0.8, 0.885], "n18": [0.865, 0.8], "n19": [0.86, 0.68], "n20": [0.8, 0.66], "n21": [0.92, 0.615], "n22": [1, 0.545], "n23": [0.755, 0.46], "n24": [0.755, 0.335], "n25": [0.815, 0.245], "n26": [0.835, 0.155], "n27": [0.76, 0.125], "n28": [0.65, 0.135], "n29": [0.54, 0.17], "n30": [0.4, 0.175], "n31": [0.35, 0.21], "n32": [0.365, 0.3], "n33": [0.38, 0.425], "n34": [0.55, 0.425], "n35": [0.72, 0.425], "n36": [0.27, 0.425], "r1": [0.545, 0.425], "r2": [0.545, 0.56], "r3": [0.525, 0.68], "r4": [0.56, 0.78], "r5": [0.65, 0.855], "w1": [0.185, 0.6], "w2": [0.165, 0.7], "w3": [0.105, 0.79], "i1": [0.075, 0.75], "i2": [0.075, 0.83], "i3": [0.115, 0.875], "a1": [0.305, 0.375], "a2": [0.4, 0.3], "a3": [0.5, 0.295], "a4": [0.6, 0.3], "a5": [0.7, 0.27], "a6": [0.79, 0.29], "a7": [0.815, 0.36], "b1": [0.4, 0.225], "b2": [0.52, 0.215], "b3": [0.63, 0.17], "b4": [0.7, 0.205], "b5": [0.715, 0.27], "c1": [0.31, 0.3], "c2": [0.45, 0.375], "c3": [0.6, 0.375], "c4": [0.72, 0.375], "c5": [0.79, 0.44], "d1": [0.6, 0.425], "d2": [0.605, 0.5], "d3": [0.65, 0.465], "d4": [0.72, 0.465], "d5": [0.745, 0.55], "d6": [0.72, 0.63], "d7": [0.65, 0.685], "d8": [0.6, 0.63], "d9": [0.605, 0.56], "e1": [0.315, 0.47], "e2": [0.4, 0.475], "e3": [0.47, 0.46], "e4": [0.54, 0.51], "e5": [0.47, 0.56], "e6": [0.4, 0.6], "e7": [0.315, 0.6], "f1": [0.315, 0.7], "f2": [0.42, 0.695], "f3": [0.5, 0.66], "f4": [0.56, 0.7], "f5": [0.5, 0.755], "f6": [0.4, 0.76], "f7": [0.315, 0.76], "g1": [0.4, 0.815], "g2": [0.55, 0.815], "g3": [0.7, 0.815], "g4": [0.8, 0.76], "g5": [0.835, 0.72], "h1": [0.185, 0.375], "h2": [0.19, 0.46], "h3": [0.155, 0.545], "h4": [0.245, 0.455], "j1": [0.79, 0.46], "j2": [0.79, 0.56], "j3": [0.845, 0.5], "j4": [0.845, 0.575], "s1": [0.3, 0.79], "s2": [0.4, 0.79], "s3": [0.55, 0.79], "s4": [0.7, 0.79], "s5": [0.79, 0.79], "t1": [0.3, 0.855], "t2": [0.55, 0.855], "t3": [0.7, 0.855], "u1": [0.245, 0.68], "u2": [0.245, 0.79], "k1": [0.815, 0.2], "k2": [0.86, 0.27], "k3": [0.875, 0.36]};
const EDGES=[["n1", "n2"], ["n2", "n3"], ["n3", "n4"], ["n4", "n5"], ["n5", "n6"], ["n6", "n7"], ["n7", "n8"], ["n8", "n9"], ["n9", "n10"], ["n10", "n3"], ["n10", "n36"], ["n36", "n33"], ["n33", "n34"], ["n34", "n35"], ["n35", "n23"], ["n9", "n11"], ["n11", "n12"], ["n12", "n13"], ["n13", "n14"], ["n14", "n15"], ["n15", "n16"], ["n16", "n17"], ["n17", "n18"], ["n18", "n19"], ["n19", "n20"], ["n20", "n21"], ["n21", "n22"], ["n19", "n23"], ["n23", "n24"], ["n24", "n25"], ["n25", "n26"], ["n26", "n27"], ["n27", "n28"], ["n28", "n29"], ["n29", "n30"], ["n30", "n31"], ["n31", "n32"], ["n32", "n33"], ["n36", "n11"], ["r1", "r2"], ["r2", "r3"], ["r3", "r4"], ["r4", "r5"], ["n34", "r1"], ["n8", "w1"], ["w1", "w2"], ["w2", "n12"], ["w2", "w3"], ["w3", "i1"], ["i1", "i2"], ["i2", "i3"], ["i3", "w3"], ["a1", "a2"], ["a2", "a3"], ["a3", "a4"], ["a4", "a5"], ["a5", "a6"], ["a6", "a7"], ["a7", "n24"], ["a1", "c1"], ["c1", "n3"], ["b1", "b2"], ["b2", "b3"], ["b3", "n28"], ["b3", "b4"], ["b4", "b5"], ["b5", "a5"], ["b1", "a2"], ["c1", "c2"], ["c2", "c3"], ["c3", "c4"], ["c4", "c5"], ["c5", "n23"], ["a2", "c2"], ["a4", "c3"], ["c2", "n33"], ["d1", "d2"], ["d2", "d9"], ["d9", "d8"], ["d8", "d7"], ["d7", "d6"], ["d6", "d5"], ["d5", "d4"], ["d4", "d3"], ["d3", "d2"], ["d3", "d4"], ["d8", "d6"], ["d9", "e4"], ["d1", "n34"], ["e1", "e2"], ["e2", "e3"], ["e3", "e4"], ["e4", "e5"], ["e5", "e6"], ["e6", "e7"], ["e7", "e1"], ["e2", "e6"], ["e3", "e5"], ["e1", "f1"], ["f1", "f2"], ["f2", "f3"], ["f3", "f4"], ["f4", "d7"], ["f3", "f5"], ["f5", "f6"], ["f6", "f7"], ["f7", "f1"], ["f2", "f6"], ["f5", "g2"], ["f7", "n14"], ["g1", "g2"], ["g2", "g3"], ["g3", "g4"], ["g4", "g5"], ["g5", "n19"], ["g1", "n14"], ["g3", "n16"], ["h1", "h2"], ["h2", "h3"], ["h3", "n7"], ["h1", "a1"], ["h4", "n9"], ["h2", "h4"], ["j1", "j2"], ["j2", "n20"], ["j1", "j3"], ["j3", "j4"], ["j4", "j2"], ["j1", "n23"], ["k1", "k2"], ["k2", "k3"], ["k3", "a6"], ["n26", "k1"], ["a6", "b5"], ["c4", "d4"], ["e7", "f1"], ["d2", "e4"], ["s1", "s2"], ["s2", "s3"], ["s3", "s4"], ["s4", "s5"], ["s5", "n19"], ["s1", "n11"], ["s2", "g1"], ["s3", "g2"], ["s4", "g3"], ["t1", "t2"], ["t2", "t3"], ["t3", "n17"], ["u1", "u2"], ["u1", "n11"], ["u2", "s1"]];
const adj={};for(const id in NODES)adj[id]=[];
for(const [a,b] of EDGES){const d=Math.hypot(NODES[a][0]-NODES[b][0],NODES[a][1]-NODES[b][1]);
  adj[a].push([b,d]);adj[b].push([a,d]);}
const toWorld=([u,v])=>({x:(u-.5)*W,z:(v-.5)*H});
const toNorm=(x,z)=>[x/W+.5,z/H+.5];
function nearestNode(u,v){let best=null,bd=1e9;for(const id in NODES){const d=Math.hypot(NODES[id][0]-u,NODES[id][1]-v);if(d<bd){bd=d;best=id;}}return best;}
function route(fromUV,toUV){
  const start=nearestNode(...fromUV),goal=nearestNode(...toUV);
  const dist={[start]:0},prev={},open=new Set([start]);
  while(open.size){let cur=null,bd=1e9;for(const id of open)if(dist[id]<bd){bd=dist[id];cur=id;}
    open.delete(cur);if(cur===goal)break;
    for(const [nx,d] of adj[cur]){const nd=dist[cur]+d;
      if(dist[nx]===undefined||nd<dist[nx]){dist[nx]=nd;prev[nx]=cur;open.add(nx);}}}
  if(dist[goal]===undefined)return null;
  const path=[];let cur=goal;while(cur){path.unshift(NODES[cur]);cur=prev[cur];}
  return {path,meters:dist[goal]*W};
}
const img=new Image();let imgReady=false;img.onload=()=>{imgReady=true;};img.src=MAP_IMAGE;
export function bindNavigationMap({getPlayer,onOpen,onClose}){
  const $=id=>document.getElementById(id);
  const mini=$('minimap-canvas'),button=$('minimap-button'),dialog=$('navigation-dialog'),
        full=$('navigation-canvas'),notice=$('navigation-notice');
  $('navigation-title').textContent='Mapa de Buzun';
  let view={x:0,z:0,span:W*1.02},destination=null,currentRoute=null,lastMini=-Infinity;
  function cssSize(canvas){const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
    const dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
    return {width,height,dpr};}
  function draw(canvas,state,small=false){
    const {width,height,dpr}=cssSize(canvas),scale=width/state.span;
    const ctx=canvas.getContext('2d'),p=getPlayer();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#a8cdea';ctx.fillRect(0,0,width,height);
    const sx=x=>width/2+(x-state.x)*scale, sy=z=>height/2+(z-state.z)*scale;
    if(imgReady)ctx.drawImage(img,sx(-W/2),sy(-H/2),W*scale,H*scale);
    if(currentRoute){
      ctx.lineJoin='round';ctx.lineCap='round';
      for(const [w,c] of [[7,'#ffffff'],[4,'#1a73e8']]){
        ctx.beginPath();ctx.lineWidth=w;ctx.strokeStyle=c;
        const [pu,pv]=toNorm(p.x,p.z),pw=toWorld([pu,pv]);
        ctx.moveTo(sx(pw.x),sy(pw.z));
        for(const uv of currentRoute.path){const q=toWorld(uv);ctx.lineTo(sx(q.x),sy(q.z));}
        if(destination){const q=toWorld(destination);ctx.lineTo(sx(q.x),sy(q.z));}
        ctx.stroke();}
    }
    if(destination){const q=toWorld(destination),x=sx(q.x),y=sy(q.z);
      ctx.fillStyle='#e53935';ctx.strokeStyle='#fff';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(x,y-10,7,0,7);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(x-5,y-5);ctx.lineTo(x+5,y-5);ctx.lineTo(x,y+3);ctx.closePath();ctx.fill();}
    const px=sx(p.x),py=sy(p.z);
    ctx.save();ctx.translate(px,py);ctx.rotate(p.yaw);
    ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(7,8);ctx.lineTo(0,4);ctx.lineTo(-7,8);ctx.closePath();
    ctx.fillStyle='#1a73e8';ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.stroke();ctx.fill();ctx.restore();
    ctx.font='700 12px system-ui';ctx.fillStyle='#16324a';ctx.fillText('N',9,18);
    return {scale,sx,sy,width,height};
  }
  function drawFull(){if(dialog.open)draw(full,view);}
  function drawMini(now=performance.now(),force=false){
    if(dialog.open||!force&&now-lastMini<120)return;lastMini=now;
    const p=getPlayer();draw(mini,{x:p.x,z:p.z,span:900},true);}
  function fit(){view={x:0,z:0,span:W*1.02};}
  function open(){if(dialog.open)return;onOpen();fit();
    notice.textContent='Clique no destino para traçar a rota mais curta. Arraste para mover, role para aproximar.';
    dialog.showModal();drawFull();}
  function close(){if(dialog.open)dialog.close();}
  function zoom(factor,cx=full.clientWidth/2,cy=full.clientHeight/2){
    const scale=full.clientWidth/view.span;
    const wx=view.x+(cx-full.clientWidth/2)/scale, wz=view.z+(cy-full.clientHeight/2)/scale;
    view.span=clamp(view.span/factor,350,W*1.6);
    const ns=full.clientWidth/view.span;
    view.x=wx-(cx-full.clientWidth/2)/ns; view.z=wz-(cy-full.clientHeight/2)/ns; drawFull();}
  function setDestination(sx,sy){
    const scale=full.clientWidth/view.span;
    const wx=view.x+(sx-full.clientWidth/2)/scale, wz=view.z+(sy-full.clientHeight/2)/scale;
    destination=toNorm(wx,wz);
    const p=getPlayer();
    currentRoute=route(toNorm(p.x,p.z),destination);
    notice.textContent=currentRoute?
      'Rota mais curta: '+(currentRoute.meters>=1000?(currentRoute.meters/1000).toFixed(1).replace('.',',')+' km':Math.round(currentRoute.meters)+' m')+'. Clique em outro ponto para mudar.':
      'Não achei rota até aí. Clique numa rua.';
    drawFull();drawMini(performance.now(),true);}
  const points=new Map();let gesture=null;
  const coord=e=>{const r=full.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  const midpoint=()=>{const v=[...points.values()];
    return {x:(v[0].x+v[1].x)/2,y:(v[0].y+v[1].y)/2,d:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y)};};
  full.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;
    e.preventDefault();full.setPointerCapture(e.pointerId);const p=coord(e);points.set(e.pointerId,p);
    gesture=points.size===1?{start:p,last:p,moved:false}:{pinch:midpoint(),moved:true};});
  full.addEventListener('pointermove',e=>{if(!points.has(e.pointerId)||!gesture)return;
    const p=coord(e);points.set(e.pointerId,p);
    if(points.size>=2){const next=midpoint(),prior=gesture.pinch;
      if(prior&&prior.d>0){const scale=full.clientWidth/view.span;
        view.x-=(next.x-prior.x)/scale;view.z-=(next.y-prior.y)/scale;
        zoom(next.d/prior.d,next.x,next.y);}
      gesture={pinch:next,moved:true};return;}
    if(Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y)>5)gesture.moved=true;
    if(gesture.moved){const scale=full.clientWidth/view.span;
      view.x-=(p.x-gesture.last.x)/scale;view.z-=(p.y-gesture.last.y)/scale;drawFull();}
    gesture.last=p;});
  function release(e,cancel=false){if(!points.has(e.pointerId))return;const p=coord(e);
    const tap=!cancel&&points.size===1&&gesture&&!gesture.moved;
    points.delete(e.pointerId);
    if(points.size===1)gesture={start:[...points.values()][0],last:[...points.values()][0],moved:true};
    else if(!points.size)gesture=null;
    if(tap)setDestination(p.x,p.y);}
  full.addEventListener('pointerup',e=>release(e));
  full.addEventListener('pointercancel',e=>release(e,true));
  full.addEventListener('wheel',e=>{e.preventDefault();const p=coord(e);
    zoom(Math.exp(-clamp(e.deltaY,-200,200)*.003),p.x,p.y);},{passive:false});
  button.addEventListener('click',open);
  $('navigation-close').addEventListener('click',close);
  $('map-zoom-in').addEventListener('click',()=>zoom(1.6));
  $('map-zoom-out').addEventListener('click',()=>zoom(1/1.6));
  $('map-center-player').addEventListener('click',()=>{const p=getPlayer();view={x:p.x,z:p.z,span:900};drawFull();});
  $('map-fit').addEventListener('click',()=>{fit();drawFull();});
  dialog.addEventListener('close',()=>{points.clear();gesture=null;onClose();
    drawMini(performance.now(),true);button.focus({preventScroll:true});});
  window.addEventListener('resize',()=>{drawMini(performance.now(),true);drawFull();});
  img.addEventListener('load',()=>{drawFull();drawMini(performance.now(),true);});
  return {open,close,drawMini,get isOpen(){return dialog.open;}};
}
