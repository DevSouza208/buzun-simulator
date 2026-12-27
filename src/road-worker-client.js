import {prepareOfficialRoadChunk,buildOfficialRoadChunk} from './official-roads.js?v=0.0.111';

export function createRoadWorker(network){
  let worker=null,pending=null,id=0,timer=null;
  function fail(error){
    clearTimeout(timer);timer=null;
    worker?.terminate();worker=null;
    if(pending){const item=pending;pending=null;item.reject(error);}
  }
  try{
    if(typeof Worker!=='undefined'){
      worker=new Worker(new URL('./official-road-worker.js?v=0.0.111',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        if(!pending||data.id!==pending.id)return;
        clearTimeout(timer);timer=null;
        const item=pending;pending=null;
        if(data.error){fail(data.error);item.reject(Error(data.error));}
        else item.resolve(data.result);
      };
      worker.onerror=event=>{event.preventDefault?.();fail(Error(event.message||'Worker indisponível'));};
      worker.onmessageerror=()=>fail(Error('Resposta de chunk inválida'));
    }
  }catch(error){console.warn('Buzun: Worker indisponível, streaming por orçamento.',error);worker=null;}
  return {
    prepare(cx,cz){
      const input=prepareOfficialRoadChunk(cx,cz,network);
      if(!input)return null;
      if(!worker)return buildOfficialRoadChunk(input);
      return new Promise((resolve,reject)=>{
        const request=++id;pending={id:request,resolve,reject};
        timer=setTimeout(()=>fail(Error('Tempo limite do Worker de ruas')),10000);
        try{worker.postMessage({id:request,input},[input.heights.buffer,input.bumps.buffer,input.walks.buffer]);}
        catch(error){fail(error);}
      });
    },
    dispose(){fail(Error('Worker encerrado'));}
  };
}
