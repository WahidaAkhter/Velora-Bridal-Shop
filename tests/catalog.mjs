import { readFileSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { recommend } from '../src/services/recommend.js';
import { gownStudioAssets } from '../src/data/gownStudioAssets.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3 } from 'three';
const option = (name, price, stock) => ({ id: name, name, variants: [{ price, stock }] });
const picks = recommend(
  [option('Satin', 900, 1), option('Silk', 1500, 1), option('Lace', 1200, 3), option('Lace 2', 900, 0)],
  [{ role: 'user', content: 'Lace gowns under $1,300' }],
);
assert.deepEqual(
  picks.map((p) => p.product.name),
  ['Lace', 'Satin'],
);
const loader = new GLTFLoader();
for (const group of ['gowns', 'accessories']) {
  const files = readdirSync('public/models/' + group).filter((f) => f.endsWith('.glb'));
  for (const name of files) {
    const bytes = readFileSync('public/models/' + group + '/' + name);
    const { scene } = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      '',
    );
    const box = new Box3().setFromObject(scene);
    assert(!box.isEmpty() && [...box.min, ...box.max].every(Number.isFinite), name);
  }
  for (const item of Object.values(gownStudioAssets[group]))
    assert(files.includes(item.modelUrl.split('/').at(-1)), item.modelUrl);
  console.log('Parsed and checked geometry bounds for', files.length, group);
}
console.log('Availability and budget ranking passed');
