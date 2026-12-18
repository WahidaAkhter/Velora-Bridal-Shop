import { strict as assert } from 'node:assert';
import { recommend } from '../src/services/recommend.js';
const option = (name, price, stock) => ({ id: name, name, variants: [{ price, stock }] });
const picks = recommend(
  [option('Satin', 900, 1), option('Silk', 1500, 1), option('Lace', 1200, 3), option('Lace 2', 900, 0)],
  [{ role: 'user', content: 'Lace gowns under $1,300' }],
);
assert.deepEqual(
  picks.map((p) => p.product.name),
  ['Lace', 'Satin'],
);
console.log('Availability and budget ranking passed');
