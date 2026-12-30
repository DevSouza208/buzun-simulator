import {chunkKey} from './chunks.js?v=0.0.188';
import {prepareOfficialRoadChunk,buildOfficialRoadChunk} from './official-roads.js?v=0.0.188';

export function createRoadWorker(network){
  let worker=null,pending=null,id=0,timer=null;
  // Keep only CPU geometry, never live GPU meshes. Returning through a
  // recently visited block avoids redoing the costly road tessellation.
  const cache=new Map();
  const MAX_ENTRIES=32,MAX_BYTES=24*1024*1024;
  let bytes=0,revision=0;
  function remember(key,result){
    let size=0;
    if(result)for(const k of ['asphalt','sidewalk','white','yellow']){
      const g=result[k];
      size+=(g.positions.byteLength??g.positions.length*8)+(g.indices.byteLength??g.indices.length*8);
    }
    if(size>MAX_BYTES)return result;
    if(cache.has(key)){bytes-=cache.get(key).size;cache.delete(key);}
    cache.set(key,{result,size});bytes+=size;
    while(cache.size>MAX_ENTRIES||bytes>MAX_BYTES){
      const oldest=cache.keys().next().value;bytes-=cache.get(oldest).size;cache.delete(oldest);
    }
    return result;
  }
  function invalidate(){revision++;cache.clear();bytes=0;}

  function fail(error){
    clearTimeout(timer);timer=null;
    worker?.terminate();worker=null;
    if(pending){const item=pending;pending=null;item.reject(error);}
  }
  try{
    if(typeof Worker!=='undefined'){
      worker=new Worker(new URL('./official-road-worker.js?v=0.0.188',import.meta.url),{type:'module'});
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
      const key=chunkKey(cx,cz);
      if(cache.has(key)){
        const entry=cache.get(key);cache.delete(key);cache.set(key,entry);
        return entry.result;
      }
      const input=prepareOfficialRoadChunk(cx,cz,network);
      if(!input)return null;
      if(!worker)return remember(key,buildOfficialRoadChunk(input));
      const requestRevision=revision;
      return new Promise((resolve,reject)=>{
        const request=++id;pending={id:request,resolve,reject};
        timer=setTimeout(()=>fail(Error('Tempo limite do Worker de ruas')),10000);
        try{worker.postMessage({id:request,input},[input.heights.buffer,input.bumps.buffer,input.walks.buffer]);}
        catch(error){fail(error);}
      }).then(result=>requestRevision===revision?remember(key,result):result);
    },
    invalidate,
    dispose(){invalidate();fail(Error('Worker encerrado'));}
  };
}



