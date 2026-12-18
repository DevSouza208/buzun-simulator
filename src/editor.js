import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {CITY_MODELS} from './city-models.js?v=0.0.29';
import {dimensions,keyOf,props,storageKey} from './map-edits.js?v=0.0.29';

export function bindEditor({canvas,scene,edits,player,heightAt,pause,resume,refresh,focus,canOpen}){
  const button=document.getElementById('edit-map'),panel=document.createElement('aside');
  button.hidden=false;panel.id='urban-editor';panel.hidden=true;
  document.body.append(panel);
  const names=['Casa térrea A','Casa térrea H','Sobrado K','Casa com garagem','Comércio A','Comércio C','Comércio E','Torre A','Torre E','Galpão G','Galpão H','Galpão P'];
  panel.innerHTML=`
    <div class="ed-row"><strong>Editar cidade</strong><button id="leave">Voltar ao jogo</button></div>
    <select aria-label="Ferramenta" id="tool"><option value="pick">Selecionar e mover</option><option value="walk">Calçada</option>
    <optgroup label="Construções">${names.map((name,i)=>'<option value="house:'+i+'">'+name+'</option>').join('')}</optgroup>
    <optgroup label="Árvores e objetos">${['Árvore pequena','Árvore grande','Pinheiro','Pinheiro curvo','Banco'].map((name,i)=>'<option value="prop:'+i+'">'+name+'</option>').join('')}</optgroup></select>
    <div class="ed-row"><button id="minus" aria-label="Afastar">−</button><button id="plus" aria-label="Aproximar">+</button><button id="center">Ir ao carro</button></div>
    <div id="work" hidden>
      <label>Giro <output id="angle"></output><input id="turn" type="range" min="-180" max="180" step="5"></label>
      <div id="paving"><label>Largura <output id="widthValue"></output><input id="width" type="range" min="1" max="6" step=".5" value="2"></label>
      <label>Comprimento <output id="depthValue"></output><input id="depth" type="range" min="1" max="30" step=".5" value="6"></label></div>
      <label id="level">Altura <output id="riseValue"></output><input id="rise" type="range" min="-3" max="3" step=".1" value="0"></label>
      <div class="ed-row"><button id="apply">Aplicar</button><button id="remove">Excluir</button><button id="cancel">Cancelar</button></div>
    </div>
    <div id="hint" role="status"></div>
    <div class="ed-row"><button id="undo">Desfazer</button><button id="export">Exportar JSON</button></div>
    <small id="saved"></small>`;
  const $=id=>panel.querySelector('#'+id),tool=$('tool');
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,600);
  const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
  const marker=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial({transparent:true,opacity:.5,depthTest:false}));
  marker.renderOrder=1000;marker.visible=false;scene.add(marker);
  const arrow=new THREE.ArrowHelper(new THREE.Vector3(0,0,1),new THREE.Vector3(),3,0xffffff);
  marker.add(arrow);arrow.visible=false;
  for(const part of [arrow.line,arrow.cone]){
    part.material.depthTest=false;part.material.transparent=true;part.renderOrder=1001;
  }
  const undo=[];
  let x,z,span=50,drag=null,draft=null,source=null,base=0;
  const hint=t=>$('hint').textContent=t;
  function view(){
    const ratio=innerWidth/innerHeight;
    const half=Math.min(span/2,55/Math.max(1,ratio));
    Object.assign(camera,{left:-half*ratio,right:half*ratio,top:half,bottom:-half});
    camera.position.set(x,heightAt(x,z)+145,z+45);camera.lookAt(x,heightAt(x,z),z);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();focus(x,z);
  }
  function center(){x=player().x;z=player().z;view();}
  function reset(){
    source=draft=null;marker.visible=false;tool.value='pick';$('work').hidden=true;
    $('undo').disabled=!undo.length;hint('Toque em um objeto para editar. Arraste o mapa para navegar.');
  }
  function draw(){
    if(!draft)return;
    const o=draft;
    o.yaw=Number($('turn').value)*Math.PI/180;
    o.y=base+Number($('rise').value);
    if(o.type==='walk'){o.width=Number($('width').value);o.depth=Number($('depth').value);}
    $('angle').value=$('turn').value+'°';
    for(const id of ['rise','width','depth'])$(id+'Value').value=$(id).value+' m';
    const {width,depth}=dimensions(o);
    marker.visible=true;marker.position.set(o.x,o.y+.1,o.z);marker.scale.set(width,.14,depth);marker.rotation.y=o.yaw;
    arrow.visible=o.type==='house';arrow.setLength(.8,.22,.2);
    const error=edits.check(o,player());
    marker.material.color.set(error?0xff634b:0xb5fa63);$('apply').disabled=!!error;
    hint(error||(o.type==='house'?'Toque para posicionar. A seta indica a frente.':'Toque no terreno para posicionar e confirme em Aplicar.'));
  }
  function prepare(o,original=null){
    source=original;draft=o;base=o.y;
    $('turn').value=Math.atan2(Math.sin(o.yaw),Math.cos(o.yaw))*180/Math.PI;
    $('rise').value=0;$('work').hidden=false;$('remove').hidden=!original;
    $('level').hidden=o.type==='prop';$('paving').hidden=o.type!=='walk';
    if(o.type==='walk'){$('width').value=o.width;$('depth').value=o.depth;}
    draw();
  }
  function select(item){
    const id=keyOf(item),saved=edits.state.items.find(o=>o.id===id);
    const type=item.roadId?'house':'prop';
    const modelIndex=type==='house'?item.modelIndex:props.findIndex(m=>m.id===item.model.id);
    const o=saved?{...saved}:{id,type,modelIndex,x:item.x,z:item.z,y:item.pad??item.y,yaw:item.yaw};
    tool.value=o.type==='walk'?'walk':o.type+':'+o.modelIndex;
    prepare(o,{...o});
  }
  function save(next,affected){
    try{localStorage.setItem(storageKey,JSON.stringify(next));$('saved').textContent='Salvo neste navegador';}
    catch{$('saved').textContent='Sem armazenamento. Exporte antes de sair.';}
    edits.apply(next);
    for(const o of affected)refresh(o.x,o.z);
    reset();
  }
  function commit(remove){
    if(!draft||(!remove&&edits.check(draft,player())))return;
    const state=edits.state,items=state.items.filter(o=>o.id!==draft.id),removed=new Set(state.removed);
    if(source&&!source.id.startsWith('user:'))removed.add(source.id);
    if(!remove)items.push({...draft});
    const affected=[source,draft].filter(Boolean);
    undo.push({state,affected});if(undo.length>60)undo.shift();
    save({version:1,items,removed:[...removed]},affected);
  }
  tool.onchange=()=>{
    if(tool.value==='pick')return reset();
    const [type,i]=tool.value.split(':');
    prepare({id:'user:'+crypto.randomUUID(),type,modelIndex:Number(i??0),x,z,y:heightAt(x,z),yaw:0,width:2,depth:6});
  };
  panel.oninput=e=>{if(e.target.type==='range')draw();};
  $('apply').onclick=()=>commit(false);$('remove').onclick=()=>commit(true);$('cancel').onclick=reset;
  $('undo').onclick=()=>{const prev=undo.pop();if(prev)save(prev.state,prev.affected);};
  $('export').onclick=()=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(edits.state,null,2)],{type:'application/json'}));
    link.download='buzun-edicoes.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
  function zoom(f){span=Math.min(110,Math.max(12,span*f));view();}
  $('plus').onclick=()=>zoom(.8);$('minus').onclick=()=>zoom(1.25);$('center').onclick=center;
  button.onclick=()=>{
    if(!canOpen())return;
    pause();document.body.classList.add('editing');panel.hidden=false;center();reset();
    $('saved').textContent='Edições locais · mapa oficial';
  };
  $('leave').onclick=()=>{
    drag=null;panel.hidden=true;document.body.classList.remove('editing');reset();resume();
  };
  canvas.addEventListener('wheel',e=>{if(!panel.hidden){e.preventDefault();zoom(e.deltaY>0?1.12:.89);}},{passive:false});
  canvas.addEventListener('pointerdown',e=>{
    if(panel.hidden||drag)return;
    canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,u:e.clientX,v:e.clientY,x,z,moved:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.u,dz=e.clientY-drag.v;
    if(Math.hypot(dx,dz)<5&&!drag.moved)return;
    drag.moved=true;
    x=Math.max(-2990,Math.min(2990,drag.x-dx*2*camera.right/innerWidth));
    z=Math.max(-2990,Math.min(2990,drag.z-dz*2*camera.top/innerHeight*1.047));view();
  });
  canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id||panel.hidden)return;
    const moved=drag.moved;drag=null;if(moved)return;
    mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(mouse,camera);
    if(!draft){
      const hit=ray.intersectObject(scene.getObjectByName('city-chunks'),true).find(h=>h.object.userData.items);
      if(hit)select(hit.object.userData.items[hit.instanceId]);
      else hint('Selecione uma casa, árvore, banco ou calçada criada no editor.');
      return;
    }
    const hit=ray.intersectObject(scene.getObjectByName('terrain-chunks'),true)[0];
    if(!hit)return hint('Aguarde o terreno carregar ou aproxime a câmera.');
    draft.x=Math.round(hit.point.x*2)/2;draft.z=Math.round(hit.point.z*2)/2;
    base=heightAt(draft.x,draft.z);draw();
  });
  window.addEventListener('resize',()=>{if(!panel.hidden)view();});
  window.addEventListener('keydown',e=>{
    if(panel.hidden)return;
    if(e.code==='Escape'){e.preventDefault();if(draft)reset();else $('leave').click();}
    if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('undo').click();}
  },true);
  return {camera,get active(){return !panel.hidden;}};
}
