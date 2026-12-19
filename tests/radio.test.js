import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('official station is lazy, loops all six songs and switches to and from local audio',()=>{
  const html=readFileSync('index.html','utf8');
  const dom=new Map([...html.matchAll(/id="radio-([\w-]+)"/g)].map(m=>[m[1],{
    setAttribute(){},addEventListener(){},replaceChildren(...items){this.items=items;}
  }]));
  const el=id=>dom.get(id);
  let audio;
  class Audio{
    constructor(){audio=this;}
    addEventListener(event,fn){this[event]=fn;}
    removeAttribute(){this.src=null;}
    load(){}
    play(){this.playing=true;}
    pause(){this.playing=false;}
  }
  runInNewContext(readFileSync('src/radio.js','utf8'),{
    Audio,Option:class{},URL,document:{getElementById:id=>el(id.slice(6))}
  });
  assert.equal(audio.src,undefined);
  assert.equal(el('list').items.length,6);
  el('mini-power').onclick();
  const first=audio.src,songs=new Set();
  for(let i=0;i<6;i++){
    assert.ok(existsSync(audio.src));
    songs.add(audio.src);
    audio.ended();
  }
  assert.equal(songs.size,6);
  assert.equal(audio.src,first);
  el('power').onclick();
  assert.equal(audio.playing,false);
  el('list').selectedIndex=2;
  el('list').onchange();
  assert.equal(el('mini-title').textContent,'Castles from the Ground');
  const file=new Blob(['audio']);
  file.name='demo.mp3';
  el('folder').onchange({target:{files:[file]}});
  assert.match(audio.src,/^blob:/);
  el('official').onclick();
  assert.equal(audio.src,first);
});
