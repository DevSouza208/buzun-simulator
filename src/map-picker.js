import { MAP_SIZE, HALF_MAP, OFFICIAL_SPAWNS, officialElevation, officialColorAt, readMapSelection } from './official-map.js?v=0.0.187';

import {getRoadMapSpawn,getOfficialNetwork} from './official-roads.js?v=0.0.187';

function drawOverview(canvas,spawnId) {
  const ctx=canvas.getContext('2d'),size=canvas.width;
  const image=ctx.createImageData(size,size);
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
    const x=(col/(size-1)-.5)*MAP_SIZE,z=(row/(size-1)-.5)*MAP_SIZE;
    const y=officialElevation(x,z);
    const color=y<=0?[.34,.64,.78]:officialColorAt(x,z,y);
    const slope=officialElevation(x-32,z-32)-y;
    const shade=Math.max(.72,Math.min(1.12,1+slope*.008));
    const i=(row*size+col)*4;
    for(let k=0;k<3;k++)image.data[i+k]=Math.min(255,color[k]*255*(y<=0?1:shade));
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  const network=getOfficialNetwork();
  for(const kind of ['neighborhood','local','collector','avenue','diagonal','arterial','slip']){
    ctx.beginPath();
    for(const road of network.roads)if(road.kind===kind){
      road.samples.forEach((p,i)=>{const x=(p.x+HALF_MAP)/MAP_SIZE*size,z=(p.z+HALF_MAP)/MAP_SIZE*size;i?ctx.lineTo(x,z):ctx.moveTo(x,z);});
    }
    ctx.strokeStyle=kind==='arterial'||kind==='slip'?'#e4d7b8':kind==='diagonal'?'#ffcb76':kind==='avenue'?'#48525a':kind==='collector'?'#aec8c9':kind==='local'?'#e8e5d2':'#b6c2b2';
    ctx.lineWidth=kind==='slip'?.7:kind==='arterial'?1.5:kind==='diagonal'?2:kind==='avenue'?1.6:kind==='collector'?1.2:kind==='local'?.8:.45;ctx.stroke();
  }
  for(const spawn of OFFICIAL_SPAWNS){
    const point=getRoadMapSpawn(spawn.id,network);
    const x=(point.x+HALF_MAP)/MAP_SIZE*size,z=(point.z+HALF_MAP)/MAP_SIZE*size;
    ctx.beginPath();ctx.arc(x,z,spawn.id===spawnId?5:3,0,Math.PI*2);
    ctx.fillStyle=spawn.id===spawnId?'#d1ef82':'#edf4ed';ctx.fill();
    ctx.strokeStyle='#182624';ctx.lineWidth=1.5;ctx.stroke();
  }
}
export function bindMapPicker({selection=readMapSelection(location.search),onOpen,onClose}) {
  const button=document.getElementById('map-button'),dialog=document.getElementById('map-dialog');
  const select=document.getElementById('map-spawn'),canvas=document.getElementById('official-overview');
  const close=document.getElementById('map-close'),test=document.getElementById('map-test'),official=document.getElementById('map-official');
  const openPlaces=document.createElement('optgroup');openPlaces.label='Locais construídos';
  const phase2=document.createElement('optgroup');phase2.label='Fase 2 · entradas nas vias atuais';
  for(const spawn of OFFICIAL_SPAWNS){
    const option=document.createElement('option');option.value=spawn.id;option.textContent=spawn.name;
    (spawn.phase2Access?phase2:openPlaces).append(option);
  }
  select.append(openPlaces,phase2);
  select.value=selection.spawn;
  document.getElementById('map-current').textContent=selection.id==='official'?'Orla da Enseada':'Zona de teste';
  test.textContent=selection.id==='test'?'Reiniciar zona de teste':'Entrar na zona de teste';
  official.textContent=selection.id==='official'?'Explorar região':'Entrar no mapa oficial';
  function open(){
    if(dialog.open)return;
    onOpen();dialog.showModal();drawOverview(canvas,select.value);close.focus();
  }
  function navigate(id){
    const url=new URL(location.href);
    if(id==='official'){
      url.searchParams.set('map','official');url.searchParams.set('spawn',select.value);
    }else{
      url.searchParams.delete('map');url.searchParams.delete('spawn');
    }
    if(url.href===location.href) location.reload();
    else location.assign(url.href);
  }
  button.addEventListener('click',open);
  close.addEventListener('click',()=>dialog.close());
  select.addEventListener('change',()=>drawOverview(canvas,select.value));
  test.addEventListener('click',()=>navigate('test'));
  official.addEventListener('click',()=>navigate('official'));
  dialog.addEventListener('close',()=>{onClose();button.focus();});
}



