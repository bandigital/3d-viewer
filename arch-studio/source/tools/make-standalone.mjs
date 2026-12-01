// Builds standalone.html: one file with the CSS, the code and the model inlined.
// Three.js itself is loaded from jsDelivr through an import map, so the page needs internet access.
// Run: npm run standalone   (needs esbuild, which comes with vite)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let esbuild;
try { esbuild = await import('esbuild'); } catch { esbuild = await import(process.env.ESBUILD_PATH || '/opt/npm-tools/node_modules/esbuild/lib/main.js'); }
const THREE = '0.170.0';

const js = (await esbuild.build({
  entryPoints: [resolve(root, 'src/main.js')], bundle: true, format: 'esm', write: false, minify: true,
  external: ['three', 'three/addons/*'], target: 'es2020',
})).outputFiles[0].text;
const css = readFileSync(resolve(root, 'src/style.css'), 'utf8');
const glb = readFileSync(resolve(root, 'public/house.glb')).toString('base64');

let html = readFileSync(resolve(root, 'index.html'), 'utf8');
html = html
  .replace('<link rel="stylesheet" href="/src/style.css" />', `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="/src/main.js"></script>', () =>
    `<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@${THREE}/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@${THREE}/examples/jsm/"}}</script>\n` +
    `<script>window.__HOUSE_GLB__="data:model/gltf-binary;base64,${glb}";</script>\n<script type="module">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`);
writeFileSync(resolve(root, 'standalone.html'), html);
console.log('standalone.html', (html.length / 1024).toFixed(0), 'KB');
