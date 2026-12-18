// Controles de seleção independentes dos pedais e do joystick.
export const gearFromKey = code => ({Digit1:'D',Numpad1:'D',Digit2:'N',Numpad2:'N',Digit3:'R',Numpad3:'R',Digit4:'P',Numpad4:'P',KeyP:'P'})[code]??null;
export function bindGearSelector(root,request,onKeyTarget=window) {
  const buttons=[...root.querySelectorAll('[data-gear]')];
  for(const button of buttons) button.addEventListener('click',()=>request(button.dataset.gear));
  onKeyTarget.addEventListener('keydown',event=>{
    const gear=gearFromKey(event.code);
    if(!gear||event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
    if(request(gear)!==false)event.preventDefault();
  });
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
