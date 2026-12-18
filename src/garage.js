import { VEHICLE_CATALOG } from './vehicle-catalog.js?v=0.0.18';

export function bindGarage({button,dialog,list,notice,filter,close,onOpen,onClose,onSelect,getCurrent}){
  let busy=false;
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
    image.style.backgroundPosition=`${vehicle.preview%5*25}% ${Math.floor(vehicle.preview/5)*25}%`;
    const name=document.createElement('strong');name.textContent=vehicle.name;
    const meta=document.createElement('small');meta.textContent=vehicle.category;
    card.append(image,name,meta);list.append(card);cards.set(vehicle.id,card);
    card.addEventListener('click',async()=>{
      if(busy)return;
      if(getCurrent().id===vehicle.id){dialog.close();return;}
      busy=true;notice.textContent='Carregando '+vehicle.name+'…';sync();
      try{
        await onSelect(vehicle);
        busy=false;dialog.close();
      }catch(error){
        busy=false;notice.textContent='Não foi possível carregar o veículo. Tente novamente.';
        console.warn(error);sync();
      }
    });
  }
  function sync(){
    for(const item of filter.children)item.setAttribute('aria-pressed',String(item.textContent===category));
    for(const vehicle of VEHICLE_CATALOG){
      const card=cards.get(vehicle.id),selected=getCurrent().id===vehicle.id;
      card.hidden=category!=='Todos'&&category!==vehicle.category;
      card.disabled=busy;card.setAttribute('aria-pressed',String(selected));
      card.lastElementChild.textContent=selected?'Em uso':vehicle.category;
    }
    close.disabled=busy;
  }
  button.addEventListener('click',()=>{
    if(dialog.open)return;
    category='Todos';notice.textContent='Escolha um veículo para dirigir.';sync();
    onOpen();dialog.showModal();
  });
  close.addEventListener('click',()=>{if(!busy)dialog.close();});
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>{onClose();button.focus();});
}
