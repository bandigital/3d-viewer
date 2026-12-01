// Generates public/house.glb. Run: npm run build:model
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHouse, PHASES } from './house.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, process.argv[2] || 'public/house.glb');
mkdirSync(dirname(out), { recursive: true });

const { scene, counts, tris } = buildHouse();
const bytes = scene.save(out);
console.log(`wrote ${out}`);
console.log(`${(bytes / 1024).toFixed(0)} KB, ${tris} triangles, ${scene.materials.length} materials`);
PHASES.forEach((p, i) => console.log(`  phase ${i} ${p.title}: ${counts[i]} parts`));
