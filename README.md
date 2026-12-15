# VELORA Atelier

A bridal shop built with React, Vite, Express, Supabase and Three.js. The ordering flow uses cash on delivery. The database deployment and public hosting still require configuration.

- [Internship report, feature list, diagrams and screenshots](docs/INTERNSHIP-REPORT.md)
- [Setup, environment, database deployment, staff access and API reference](docs/OPERATIONS.md)
- [Latest SQL migration](supabase/migrations/008_boutique.sql)
- [Model attribution](MODEL_ASSET_CREDITS.md)

## Development

Use Node 24. Install dependencies with `npm ci` and `npm ci --prefix server`. Follow the runbook to configure Supabase. Start `npm run server` and `npm run dev` in separate terminals. The production server serves the compiled storefront and API together with `npm run build` followed by `npm start`.

## Key routes

| Route | Operation |
| --- | --- |
| /dresses | Browse, filter and compare the catalog |
| /gown-studio | Preview, save and compare looks |
| /checkout | Review address, delivery and COD total |
| /account/orders | Review invoices, shipment references, cancellations and returns |
| /account/appointments | Review and cancel fitting requests |
| /admin | Boutique desk for staff with a verified admin profile |
| /delivery, /returns, /privacy, /terms | Customer information |

## Checks

Run `npm test` to check isolated PostgreSQL workflows and GLB assets. Run `npm run lint` to review code warnings. The [browser test](tests/browser.mjs) uses intercepted responses and local Chrome. See the runbook for the required build configuration and port.

## Existing design and implementation notes

The original storefront includes responsive collection pages, editorial imagery, recently viewed items, size conversion, quick views, shareable wishlists, a wedding countdown, product metadata and sitemap generation. The stylist supports a local Ollama server or a server-side OpenRouter connection. Gown Studio combines layered photographs and illustrative garment meshes.

### 1. Fatal Runtime Exceptions & Bug Fixes
- **Product Detail Modal Crash Fix:** 
  - *Issue:* Clicking gowns in the catalog threw `ReferenceError: reviewsList is not defined` in `ProductDetailModal.jsx` (line 148), crashing the modal.
  - *Fix:* Corrected the reference to `combinedReviews.length` and added safe array checks.
- **Cart & Variant Crash Resolution:**
  - *Issue:* Over 100 gowns in the database lacked a `variants` array. Clicking "Add to Bag" threw `TypeError: Cannot read properties of undefined (reading '0')` in `AppContext.jsx`.
  - *Fix:* Implemented an automatic `defaultVariant` fallback (`Standard Atelier Sizing`, price, stock) and optional chaining `product.variants?.[0]`.
- **Order Placement Image Crash:**
  - *Issue:* Placing an order with products having only a single `image` string instead of an `images` array caused `placeOrder` to crash on `item.product.images[0]`.
  - *Fix:* Standardized fallback `i.product.images?.[0] || i.product.image || ''` across `AppContext.jsx`, `CartDrawer.jsx`, `CheckoutPage.jsx`, and `AccountPage.jsx`.
- **Feature Modal Escape Key Bug:**
  - *Issue:* Pressing `Escape` or the close icon in `WeddingDressFeatureModal.jsx` would not close the modal due to a desynchronized `activeTabOption` state.
  - *Fix:* Synchronized state unmounting and removed residual condition blockers.
