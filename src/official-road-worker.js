import {buildOfficialRoadChunk} from './official-roads.js?v=0.0.182';

// Transfer only generated vertex/index buffers; all GPU operations remain
// on the renderer thread. One request at a time, no geometry cache.
self.onmessage=({data:{id,input}})=>{
  try{
    const result=buildOfficialRoadChunk(input),transfer=[];
    if(result)for(const key of ['asphalt','sidewalk','white','yellow']){
      const g=result[key];
      g.positions=new Float32Array(g.positions);
      g.indices=new (g.positions.length/3>65535?Uint32Array:Uint16Array)(g.indices);
      transfer.push(g.positions.buffer,g.indices.buffer);
    }
    self.postMessage({id,result},transfer);
  }catch(error){self.postMessage({id,error:String(error?.message??error)});}
};



