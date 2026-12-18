export function bindGearSelector(root,request) {
  const buttons=[...root.querySelectorAll('[data-gear]')];
  for(const button of buttons)button.addEventListener('click',()=>request(button.dataset.gear));
  let selected=null;
  return {
    sync(gear){
      if(selected===gear)return;
      selected=gear;
      for(const button of buttons){
        const pressed=String(button.dataset.gear===gear);
        if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
      }
    }
  };
}
