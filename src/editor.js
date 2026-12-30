import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
import {pointInConvex} from './road-surface.js?v=0.0.186';
import {partsOf} from './paving.js?v=0.0.186';
import {ORLA_CATALOG as CITY_MODELS} from './orla-catalog.js?v=0.0.186';
import {dimensions,keyOf,props,storageKey} from './map-edits.js?v=0.0.186';

export function bindEditor({canvas,scene,edits,player,heightAt,pause,resume,refresh,focus,canOpen}){
  const button=document.getElementById('edit-map'),panel=document.createElement('aside');
  button.hidden=false;panel.id='urban-editor';panel.hidden=true;
  document.body.append(panel);
  const names=['Casa térrea A','Casa térrea H','Sobrado K','Casa com garagem','Comércio A','Comércio C','Comércio E','Torre A','Torre E','Galpão G','Galpão H','Galpão P',...CITY_MODELS.filter(m=>m.modular).map((m,i)=>m.name??('Orla '+(i+1)+' · '+m.floors+' andares'))];
  panel.innerHTML=`
    <div class="ed-row"><strong>Editar cidade</strong><button id="leave">Voltar ao jogo</button></div>
    <select aria-label="Ferramenta" id="tool"><option value="pick">Selecionar e mover</option><option value="path">Desenhar viela / calçada</option><option value="fill">Preencher área</option><option value="erase">Apagar calçada automática</option><option value="walk" hidden>Calçada antiga</option>
    <optgroup label="Construções">${names.map((name,i)=>'<option value="house:'+i+'">'+name+'</option>').join('')}</optgroup>
    <optgroup label="Árvores e objetos">${['Árvore pequena','Árvore grande','Pinheiro','Pinheiro curvo','Banco'].map((name,i)=>'<option value="prop:'+i+'">'+name+'</option>').join('')}</optgroup></select>
    <div class="ed-row"><button id="minus" aria-label="Afastar">−</button><button id="plus" aria-label="Aproximar">+</button><button id="center">Ir ao carro</button></div>
    <div id="work" hidden>
      <label id="rotation">Giro <output id="angle"></output><input id="turn" type="range" min="-180" max="180" step="5"></label>
      <div id="paving"><label>Largura <output id="widthValue"></output><input id="width" type="range" min="1" max="6" step=".5" value="2"></label>
      <label id="lengthControl">Comprimento <output id="depthValue"></output><input id="depth" type="range" min="1" max="30" step=".5" value="6"></label></div>
      <div id="stroke" hidden><div class="ed-row"><button id="backPoint">Voltar ponto</button><button id="pan">Mover mapa</button></div><small id="metres"></small></div>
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
  const preview=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide,transparent:true,opacity:.72,depthTest:false,depthWrite:false
  }));
  preview.renderOrder=1002;preview.visible=false;scene.add(preview);
  let pan=false;
  function setPan(value){
    pan=value;$('pan').textContent=pan?'Continuar desenho':'Mover mapa';
    canvas.style.cursor=pan?'grab':'';
  }
  function strokePreview(o,hover){
    const points=hover?[...o.points,hover]:o.points;
    const fill=o.mode==='fill',erase=o.mode==='erase';
    const coords=[];
    for(const poly of edits.previewParts({...o,points})){
      for(let i=2;i<poly.length;i++)for(const p of [poly[0],poly[i-1],poly[i]]){
        coords.push(p.x,heightAt(p.x,p.z)+.15,p.z);
      }
    }
    if(fill)for(const p of points){
      const y=p.y+.18;
      coords.push(p.x-.22,y,p.z-.22,p.x+.22,y,p.z-.22,p.x,y,p.z+.22);
    }
    preview.geometry.dispose();preview.geometry=new THREE.BufferGeometry();
    preview.geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    preview.visible=coords.length>0;
    const error=points.length>=2?edits.check({...o,points},player()):'';
    preview.material.color.set(error?0xff614b:erase?0xffaa36:0xb7f46b);
    const length=points.reduce((s,p,i)=>i?s+Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z):0,0);
    $('metres').textContent=length.toFixed(1)+' m · '+o.points.length+' pontos';
    $('backPoint').disabled=!o.points.length;
    if(!hover)$('apply').disabled=o.points.length<2||!!error;
    hint(fill&&points.length<3?'Toque nos cantos da área. O contorno fecha sozinho.':
      error||(erase?'Arraste sobre o piso automático. Desfazer restaura o trecho.':
      fill?'Toque nos cantos e confirme em Aplicar.':'Arraste ou marque pontos. Encaixe automático a até 65 cm da borda.'));
  }
  function ground(e){
    mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(mouse,camera);
    const hit=ray.intersectObject(scene.getObjectByName('terrain-chunks'),true)[0];
    if(!hit)return null;
    const x=Math.round(hit.point.x*10)/10,z=Math.round(hit.point.z*10)/10;
    const point={x,z,y:heightAt(x,z)};
    return draft?.type==='path'&&draft.mode!=='erase'&&!e.shiftKey?edits.snap(point,draft.id):point;
  }
  function addPoint(e,min){
    const p=ground(e);if(!p)return;
    const last=draft.points.at(-1);
    if(last&&Math.hypot(last.x-p.x,last.z-p.z)<min)return;
    if(!last){draft.x=p.x;draft.z=p.z;}
    if(draft.mode==='fill'&&draft.points.length>=3&&Math.hypot(p.x-draft.x,p.z-draft.z)<.25)return;
    draft.points.push(p);draw();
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
    setPan(false);preview.visible=false;source=draft=null;marker.visible=false;tool.value='pick';$('work').hidden=true;
    $('undo').disabled=!undo.length;hint('Toque em um objeto para editar. Arraste o mapa para navegar.');
  }
  function draw(){
    if(!draft)return;
    const o=draft;
    if(o.type==='path'){
      o.width=Number($('width').value);o.y=0;
      $('widthValue').value=o.width+' m';$('riseValue').value=o.y+' m';
      strokePreview(o);return;
    }
    o.yaw=Number($('turn').value)*Math.PI/180;
    o.y=base+Number($('rise').value);
    if(o.type==='walk'){o.width=Number($('width').value);o.depth=Number($('depth').value);}
    $('angle').value=$('turn').value+'°';
    for(const id of ['rise','width','depth'])$(id+'Value').value=$(id).value+' m';
    const {width,depth}=dimensions(o);
    marker.visible=true;marker.position.set(o.x,(o.type==='walk'?heightAt(o.x,o.z):o.y)+.1,o.z);marker.scale.set(width,.14,depth);marker.rotation.y=o.yaw;
    arrow.visible=o.type==='house';arrow.setLength(.8,.22,.2);
    const error=edits.check(o,player());
    marker.material.color.set(error?0xff634b:0xb5fa63);$('apply').disabled=!!error;
    hint(error||(o.type==='house'?'Toque para posicionar. A seta indica a frente.':'Toque no terreno para posicionar e confirme em Aplicar.'));
  }
  function prepare(o,original=null){
    setPan(false);marker.visible=preview.visible=false;
    source=original;draft=o;base=o.y;
    const path=o.type==='path';
    $('rotation').hidden=path;$('lengthControl').hidden=path;$('stroke').hidden=!path;
    if(path)o.points=o.points.slice();
    $('turn').value=Math.atan2(Math.sin(o.yaw),Math.cos(o.yaw))*180/Math.PI;
    $('rise').value=0;$('work').hidden=false;$('remove').hidden=!original;
    $('level').hidden=o.type!=='house';$('paving').hidden=o.mode==='fill'||(!path&&o.type!=='walk');if(path)$('width').value=o.width;
    if(o.type==='walk'){$('width').value=o.width;$('depth').value=o.depth;}
    draw();
  }
  function select(item){
    const id=keyOf(item),saved=edits.state.items.find(o=>o.id===id);
    const type=item.roadId?'house':'prop';
    const modelIndex=type==='house'?item.modelIndex:props.findIndex(m=>m.id===item.model?.id);
    const o=saved?{...saved}:{id,type,modelIndex,x:item.x,z:item.z,y:item.pad??item.y,yaw:item.yaw};
    tool.value=o.mode??(['walk','path'].includes(o.type)?o.type:o.type+':'+o.modelIndex);
    prepare(o,{...o});
  }
  function save(next,affected){
    try{localStorage.setItem(storageKey,JSON.stringify(next));$('saved').textContent='Salvo neste navegador';}
    catch{$('saved').textContent='Sem armazenamento. Exporte antes de sair.';}
    edits.apply(next);
    const dirty=new Set();
    for(const o of affected){
      if(o.type!=='path'){refresh(o.x,o.z);continue;}
      if(o.mode==='fill'){
        const xs=o.points.map(p=>p.x),zs=o.points.map(p=>p.z);
        for(let x=Math.min(...xs);x<=Math.max(...xs)+16;x+=32)
          for(let z=Math.min(...zs);z<=Math.max(...zs)+16;z+=32)refresh(x,z);
        continue;
      }
      for(const part of partsOf(o)){
        const p=part.polygon[0],key=Math.floor(p.x/16)+','+Math.floor(p.z/16);
        if(!dirty.has(key)){refresh(p.x,p.z);dirty.add(key);}
      }
    }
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
    if(['path','fill','erase'].includes(type))return prepare({id:'user:'+crypto.randomUUID(),type:'path',mode:type==='path'?undefined:type,x,z,y:0,yaw:0,width:Number($('width').value),points:[]});
    prepare({id:'user:'+crypto.randomUUID(),type,modelIndex:Number(i??0),x,z,y:heightAt(x,z),yaw:0,width:2,depth:6});
  };
  $('pan').onclick=()=>setPan(!pan);
  $('backPoint').onclick=()=>{draft.points.pop();draw();};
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
    canvas.setPointerCapture(e.pointerId);
    if(draft?.type==='path'&&!pan&&e.button===0){
      drag={id:e.pointerId,drawing:true};addPoint(e,.25);return;
    }
    drag={id:e.pointerId,u:e.clientX,v:e.clientY,x,z,moved:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag&&draft?.type==='path'&&!pan&&e.pointerType==='mouse'){
      const p=ground(e);if(p)strokePreview(draft,p);return;
    }
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.drawing){if(draft?.type==='path'&&draft.mode!=='fill')addPoint(e,1.5);return;}
    const dx=e.clientX-drag.u,dz=e.clientY-drag.v;
    if(Math.hypot(dx,dz)<5&&!drag.moved)return;
    drag.moved=true;
    x=Math.max(-2990,Math.min(2990,drag.x-dx*2*camera.right/innerWidth));
    z=Math.max(-2990,Math.min(2990,drag.z-dz*2*camera.top/innerHeight*1.047));view();
  });
  canvas.addEventListener('pointerleave',()=>{if(draft?.type==='path'&&!drag)draw();});
  canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id||panel.hidden)return;
    if(drag.drawing){drag=null;if(draft?.type==='path'){if(draft.mode!=='fill')addPoint(e,.25);draw();}return;}
    const moved=drag.moved;drag=null;if(moved)return;
    mouse.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);ray.setFromCamera(mouse,camera);
    if(draft?.type==='path')return;
    if(!draft){
      const hit=ray.intersectObject(scene.getObjectByName('city-chunks'),true).find(h=>h.object.userData.items?.[h.instanceId]);
      const floor=ray.intersectObject(scene.getObjectByName('official-road-chunks'),true).find(h=>h.object.name==='sidewalk');
      if(floor&&(!hit||floor.distance<hit.distance)){
        const {x,z}=floor.point;
        const item=edits.state.items.findLast(o=>['walk','path'].includes(o.type)&&o.mode!=='erase'&&
          partsOf(o).some(part=>pointInConvex(part.polygon,x,z)));
        if(item){select(item);return;}
      }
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
    if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(draft?.type==='path')$('backPoint').click();else $('undo').click();}
  },true);
  return {camera,get active(){return !panel.hidden;}};
}



