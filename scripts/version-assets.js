// Regra do projeto: toda atualização do jogo sobe o número da versão
// (campo "version" do package.json, fonte única) e roda este script
// (npm run version-assets) para propagar a versão ao index.html e aos
// imports. É pela versão exibida que o Reginaldo confere se a
// atualização entrou.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const paths = ['index.html', ...readdirSync('src').filter(name => name.endsWith('.js')).map(name => 'src/' + name)];
const asset = /(['"])(\.\/(?:src\/)?[\w-]+\.(?:js|css))(?:\?v=[\w.-]+)?\1/g;
const check = process.argv.includes('--check');
for (const path of paths) {
  const original = readFileSync(path, 'utf8');
  let updated = original.replace(asset, (_, quote, url) => quote + url + '?v=' + version + quote);
  if(path==='index.html')updated=updated.replace(/(Buzun Simulator — v|· v|SIMULATOR \/ )\d+\.\d+\.\d+/g,(_,prefix)=>prefix+version);
  if (original === updated) continue;
  if (check) {
    console.error('Versão de asset desatualizada:', path);
    process.exitCode = 1;
  } else {
    writeFileSync(path, updated);
  }
}
