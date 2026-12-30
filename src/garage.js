import { vehiclePerformance } from './driving.js?v=0.0.181';
import { VEHICLE_CATALOG } from './vehicle-catalog.js?v=0.0.181';

function vehiclePicture(element,vehicle){
  const sedan=vehicle.id==='sedan';
  const file=element.id==='garage-preview-thumb'?'sedan-rear-110.webp':'sedan-110.webp';
  element.style.backgroundImage=sedan?`url('./assets/${file}')`:'';
  element.style.backgroundRepeat=sedan?'no-repeat':'';
  element.style.backgroundSize=sedan?'contain':'';
  element.style.backgroundPosition=sedan?'center':`${vehicle.preview%5*25}% ${Math.floor(vehicle.preview/5)*25}%`;
}

export function bindGarage({button,dialog,list,notice,filter,close,onOpen,onClose,onSelect,getCurrent}){
  let busy=false, pending=null;
  const select=document.getElementById('garage-select');
  const preview=document.getElementById('garage-preview');
  preview.removeAttribute('aria-hidden');
  const details=document.createElement('div');details.className='garage-details';preview.append(details);
  const metrics=[['Velocidade máxima','maxKph','km/h'],['Aceleração','acceleration','m/s²'],['Frenagem','braking','m/s²']];
  const maxima=metrics.map(([,key])=>Math.max(1,...VEHICLE_CATALOG.map(v=>vehiclePerformance(v)[key])));
  const cards=new Map();
  const categories=['Todos',...new Set(VEHICLE_CATALOG.map(v=>v.category))];
  let category='Todos';
  for(const label of categories){
    const item=document.createElement('button');
    item.type='button';item.textContent=label;
    item.addEventListener('click',()=>{category=label;sync();});
    filter.append(item);
  }
  for(const vehicle of VEHICLE_CATALOG){
    const card=document.createElement('button');card.type='button';card.className='vehicle-card';
    const image=document.createElement('span');image.className='vehicle-thumb';image.setAttribute('aria-hidden','true');
    vehiclePicture(image,vehicle);
    const name=document.createElement('strong');name.textContent=vehicle.name;
    const meta=document.createElement('small');meta.textContent=vehicle.category;
    const stats=vehiclePerformance(vehicle),spec=document.createElement('span');
    spec.className='vehicle-specs';
    const speed=document.createElement('strong');speed.className='vehicle-max';speed.textContent=stats.maxKph+' km/h';
    const acceleration=document.createElement('span');acceleration.textContent='Acel. '+stats.acceleration.toLocaleString('pt-BR')+' m/s²';
    const braking=document.createElement('span');braking.textContent='Freio '+stats.braking.toLocaleString('pt-BR')+' m/s²';
    spec.append(speed,acceleration,braking);
    card.append(image,name,spec,meta);list.append(card);cards.set(vehicle.id,card);
    card.addEventListener('click',()=>{if(!busy){pending=vehicle;sync();}});
  }
  async function confirm(){
    if(busy||!pending)return;
    if(getCurrent().id===pending.id){dialog.close();return;}
    busy=true;notice.textContent='Carregando '+pending.name+'…';sync();
    try{await onSelect(pending);busy=false;dialog.close();}
    catch(error){busy=false;notice.textContent='Não foi possível carregar o veículo. Tente novamente.';console.warn(error);sync();}
  }
  function sync(){
    for(const item of filter.children)item.setAttribute('aria-pressed',String(item.textContent===category));
    for(const vehicle of VEHICLE_CATALOG){
      const card=cards.get(vehicle.id),selected=pending?.id===vehicle.id;
      card.hidden=category!=='Todos'&&category!==vehicle.category;
      card.disabled=busy;card.setAttribute('aria-pressed',String(selected));
      card.lastElementChild.textContent=getCurrent().id===vehicle.id?'Em uso':vehicle.category;
    }
    close.disabled=busy;
    const current=pending||getCurrent();
    select.disabled=busy;select.textContent='Dirigir veículo';
    const stats=vehiclePerformance(current);
    details.replaceChildren();
    metrics.forEach(([label,key,unit],i)=>{const row=document.createElement('div');row.className='garage-metric';const heading=document.createElement('span');heading.textContent=label;const value=document.createElement('strong');value.textContent=stats[key].toLocaleString('pt-BR')+' '+unit;const bar=document.createElement('span');bar.className='garage-meter';const fill=document.createElement('i');fill.style.width=Math.min(100,100*stats[key]/maxima[i])+'%';bar.append(fill);row.append(heading,value,bar);details.append(row);});
    const thumb=document.getElementById('garage-preview-thumb');
    if(thumb){vehiclePicture(thumb,current);
      document.getElementById('garage-preview-name').textContent=current.name;}
  }
  button.addEventListener('click',()=>{
    if(dialog.open)return;
    category='Todos';pending=getCurrent();notice.textContent='Escolha um veículo para dirigir.';sync();
    onOpen();dialog.showModal();
  });
  close.addEventListener('click',()=>{if(!busy)dialog.close();});
  select.addEventListener('click',confirm);
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>{onClose();button.focus();});
}



