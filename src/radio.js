const el=id=>document.getElementById('radio-'+id);
const dialog=el('dialog'),audio=new Audio();
audio.preload='none';
const official=[
  'Miles_of_Blue','Asphalt_Prayers','Castles_from_the_Ground',
  'My_Whole_View','Top_Shelf_View','We_Own_the_Floor'
].map(name=>({title:name.replaceAll('_',' '),src:'./assets/radio/'+name+'.mp3'}));

let tracks=official,index=0,enabled=false,shuffle=false,objectURL=null,loaded=null;
let request=0,scanId=0;
function render(){
  const builtin=tracks===official,title=tracks[index].title;
  const station=builtin?'Rádio Buzun':'Pasta local';
  el('station').textContent=station.toUpperCase();
  el('official').setAttribute('aria-pressed',String(builtin));
  el('pick').setAttribute('aria-pressed',String(!builtin));
  el('track').textContent=title;
  el('count').textContent=(index+1)+' de '+tracks.length;
  el('list').selectedIndex=index;
  el('mini-title').textContent=enabled?title:station+' · pausada';
  el('mini-power').textContent=enabled?'Ⅱ':'▶';
  el('mini-power').setAttribute('aria-label',enabled?'Pausar rádio':'Ligar rádio');
  el('power').textContent=enabled?'Pausar':'Ligar';
  for(const id of ['power','mini-power'])el(id).setAttribute('aria-pressed',String(enabled));
}
function stop(){
  request++;
  enabled=false;
  audio.pause();
  render();
}
function release(){
  if(!loaded)return;
  audio.removeAttribute('src');
  audio.load();
  if(objectURL)URL.revokeObjectURL(objectURL);
  loaded=objectURL=null;
}
async function play(){
  const token=++request,track=tracks[index];
  try{
    if(loaded!==track||audio.error){
      release();
      audio.src=track.src??(objectURL=URL.createObjectURL(track.file));
      loaded=track;
    }
    enabled=true;
    render();
    await audio.play();
  }catch{
    if(token!==request)return;
    stop();
    el('track').textContent='Não foi possível tocar '+track.title+'. Tente outra faixa.';
  }
}
function change(i,start=enabled){
  stop();
  index=(i+tracks.length)%tracks.length;
  if(loaded!==tracks[index])release();
  if(start)play();
  else render();
}
function source(items,label,start){
  tracks=items;
  index=0;
  el('folder-name').textContent=label;
  el('list').replaceChildren(...items.map((t,i)=>new Option(t.title,String(i))));
  change(0,start);
}
function next(){
  change(index+1+(shuffle&&tracks.length>1?Math.floor(Math.random()*(tracks.length-1)):0));
}
el('list').onchange=()=>change(el('list').selectedIndex,true);
el('button').onclick=el('mini-title').onclick=()=>{if(!dialog.open)dialog.showModal();};
el('close').onclick=()=>dialog.close();
el('power').onclick=el('mini-power').onclick=()=>enabled?stop():play();
el('prev').onclick=el('mini-prev').onclick=()=>change(index-1);
el('next').onclick=el('mini-next').onclick=next;
el('shuffle').onclick=()=>{
  shuffle=!shuffle;
  el('shuffle').setAttribute('aria-pressed',String(shuffle));
};
audio.addEventListener('ended',()=>{if(enabled)next();});
function volume(){
  const v=el('volume').value;
  audio.volume=Number(v)/100;
  el('volume-value').textContent=v+'%';
  try{localStorage.setItem('buzun-radio-volume',v);}catch{}
}
try{el('volume').value=localStorage.getItem('buzun-radio-volume')??50;}catch{}
volume();
el('volume').addEventListener('input',volume);
const supported=name=>/\.(mp3|ogg|opus|wav|m4a|aac|flac|webm)$/i.test(name);
async function scan(dir,items,id){
  for await(const entry of dir.values()){
    if(id!==scanId)return;
    if(entry.kind==='directory')await scan(entry,items,id);
    else if(supported(entry.name))items.push(await entry.getFile());
  }
}
function local(files,name){
  const items=files.filter(f=>supported(f.name)).sort((a,b)=>
    (a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,undefined,{numeric:true}));
  if(!items.length){el('folder-name').textContent='Nenhuma música compatível encontrada.';return;}
  source(items.map(file=>({file,title:file.name.replace(/\.[^.]+$/,'')})),name,true);
}
el('official').onclick=()=>{scanId++;source(official,'Trilha original do Buzun',true);};
el('pick').onclick=async()=>{
  const id=++scanId;
  if(typeof window.showDirectoryPicker!=='function'){el('folder').click();return;}
  try{
    const dir=await window.showDirectoryPicker({mode:'read'}),items=[];
    if(id!==scanId)return;
    el('folder-name').textContent='Lendo '+dir.name+'…';
    await scan(dir,items,id);
    if(id===scanId)local(items,dir.name);
  }catch(error){
    if(error.name==='AbortError'||id!==scanId)return;
    el('folder-name').textContent='Toque em Pasta local para usar o seletor de arquivos.';
    el('pick').onclick=()=>el('folder').click();
  }
};
el('folder').onchange=e=>{
  const files=Array.from(e.target.files);
  if(files.length)local(files,files[0].webkitRelativePath?.split('/')[0]||'Pasta local');
  e.target.value='';
};
source(official,'Trilha original do Buzun',false);
