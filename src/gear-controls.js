export function bindGearSelector(root,request) {
  const buttons=[...root.querySelectorAll('[data-gear]')];
  for(const button of buttons){
    let touch=false;
    button.addEventListener('pointerdown',event=>{touch=event.pointerType==='touch';});
    button.addEventListener('touchstart',()=>{touch=true;},{passive:true});
    button.addEventListener('click',event=>{
      const fromTouch=touch||event.pointerType==='touch'||event.sourceCapabilities?.firesTouchEvents===true;
      touch=false;
      request(button.dataset.gear,!fromTouch);
    });
    button.addEventListener('pointercancel',()=>{touch=false;});
  }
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
