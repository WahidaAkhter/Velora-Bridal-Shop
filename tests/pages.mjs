import { chromium } from 'playwright-core';
import { PATH_TO_VIEW, VALID_ACCOUNT_TABS } from '../src/routes/routeMap.js';
import { buildExtendedProducts, getAllProducts, toProductSlug } from '../src/utils/productSlug.js';
import { STYLE_ROUTES, ACCESSORY_ROUTES, COLLECTION_SLUGS, REAL_BRIDE_FEATURES } from '../src/data/routeCatalog.js';

const origin = process.env.TEST_ORIGIN || 'http://localhost:5098';
const paths = new Set([...Object.keys(PATH_TO_VIEW), '/admin']);
for (const [prefix, rows] of Object.entries({
  styles: STYLE_ROUTES, accessories: ACCESSORY_ROUTES, collections: COLLECTION_SLUGS,
  'real-brides': REAL_BRIDE_FEATURES, account: VALID_ACCOUNT_TABS
})) for (const row of rows) paths.add('/' + prefix + '/' + (row.slug || row));
const products = new Map(getAllProducts().map(p => ['/dresses/' + toProductSlug(p), p.name]));
const primaryCount = products.size;
for (const product of buildExtendedProducts()) {
  const path = "/dresses/" + toProductSlug(product);
  if (!products.has(path)) products.set(path, product.name);
}
const queue = [...paths, ...products.keys()].filter(path => !process.env.PAGE_FILTER || path.includes(process.env.PAGE_FILTER));
const count = queue.length;
const browser = await chromium.launch({channel:'chrome'});
let failures = 0, done = 0;
try {
  await Promise.all(Array.from({length: 4}, async () => {
    const page = await browser.newPage({viewport: {width:390, height:844}, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    while (queue.length) {
      const path = queue.shift();
      errors.length = 0;
      try {
        await page.setViewportSize({width:390,height:844});
        const response = await page.goto(origin + path, {waitUntil:'domcontentloaded',timeout:20000});
        if (!response.ok()) throw Error('HTTP ' + response.status());
        await page.waitForFunction(({product,admin}) => {
          const el = document.querySelector(product ? '.pdp-title' : admin ? 'body' : 'main');
          return document.body.innerText.includes('Something Went Wrong') || el?.innerText.trim() && !/^(Loading page|Opening boutique)/.test(el.innerText.trim());
        }, {product: products.has(path),admin:path==='/admin'}, {timeout:8000});
        for (const width of [390,1440]) {
          if (width !== 390) await page.setViewportSize({width,height:900});
          const state = await page.evaluate(async () => {
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const root = document.documentElement;
            return {text:(document.querySelector('main')||document.body).innerText.slice(0,130), title:document.querySelector('.pdp-title')?.textContent, overflow:root.scrollWidth-root.clientWidth};
          });
          if (/Something Went Wrong|PAGE NOT FOUND|Lost on the Aisle/i.test(state.text) || !state.text.trim()) errors.push(state.text || 'Blank page');
          if (products.has(path) && state.title !== products.get(path)) errors.push('Wrong product: '+state.title);
          if (state.overflow>1) errors.push(width+' overflow by '+state.overflow);
        }
      } catch (error) { errors.push(error.message.slice(0,120)); }
      if (errors.length) { failures++; console.log('FAIL',path, ...new Set(errors)); }
      if (++done%50===0) console.log('Checked',done);
    }
    await page.close();
  }));
} finally { await browser.close(); }
console.log({count,done,failures,primaryCount,products:products.size,other:paths.size});
if (failures || !count) process.exitCode = 1;
