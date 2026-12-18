import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const paths = ['index.html', ...readdirSync('src').filter(name => name.endsWith('.js')).map(name => 'src/' + name)];
const asset = /(['"])(\.\/(?:src\/)?[\w-]+\.(?:js|css))(?:\?v=[\w.-]+)?\1/g;
const check = process.argv.includes('--check');
for (const path of paths) {
  const original = readFileSync(path, 'utf8');
  const updated = original.replace(asset, (_, quote, url) => quote + url + '?v=' + version + quote);
  if (original === updated) continue;
  if (check) {
    console.error('Versão de asset desatualizada:', path);
    process.exitCode = 1;
  } else {
    writeFileSync(path, updated);
  }
}
