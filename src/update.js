// Check the published HTML itself so a release is offered only when its
// versioned entry point is in the page served by Pages.
const byId=id=>document.getElementById(id);
const dialog=byId('update-dialog');
const action=byId('update-action');
const status=byId('update-status');
const version=doc=>doc.title.match(/Buzun Simulator — v(\d+\.\d+\.\d+)$/)?.[1];
const current=version(document);
let pending=null;
let destination=null;

function isNewer(remote,local){
  const parts=local.split('.').map(Number);
  for(const [i,value] of remote.split('.').map(Number).entries()){
    if(value!==parts[i])return value>parts[i];
  }
  return false;
}
async function check(){
  pending?.abort();
  const request=pending=new AbortController();
  const timer=setTimeout(()=>request.abort(),10000);
  destination=null;
  action.disabled=true;
  action.textContent='Aguarde…';
  byId('update-warning').hidden=true;
  status.textContent='Buscando atualização…';
  try{
    const url=new URL(location.href);
    url.searchParams.set('_refresh',String(Date.now()));
    const response=await fetch(url,{cache:'no-store',signal:request.signal});
    if(!response.ok)throw Error();
    const remote=version(new DOMParser().parseFromString(await response.text(),'text/html'));
    if(request!==pending)return;
    if(!remote||!current||isNewer(current,remote))throw Error();
    const newer=isNewer(remote,current);
    status.textContent=newer?'Versão v'+remote+' disponível.':'Você já está na versão mais recente.';
    action.textContent=newer?'Atualizar agora':'Forçar recarregamento';
    byId('update-warning').hidden=false;
    url.searchParams.set('v',remote);
    url.searchParams.set('_refresh',String(Date.now()+1));
    destination=url.href;
  }catch{
    if(request!==pending)return;
    status.textContent='Não foi possível verificar a versão. Confira a conexão e tente de novo.';
    action.textContent='Tentar novamente';
  }finally{
    clearTimeout(timer);
    if(request===pending){pending=null;action.disabled=false;}
  }
}
byId('check-update').addEventListener('click',()=>{
  byId('update-current').textContent='Versão em uso · v'+current;
  dialog.showModal();
  check();
});
byId('update-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{pending?.abort();pending=null;});
action.addEventListener('click',()=>{
  if(destination)location.replace(destination);
  else check();
});
