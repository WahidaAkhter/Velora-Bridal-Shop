# VELORA Atelier | Internship project record

**15 December 2026 · Full-stack bridal e-commerce · Cash on delivery**

## Project objective

VELORA brings gown discovery, styling advice, fitting appointments and order management into one application. The development goal was to let customers move from a saved look to a priced catalog purchase and give boutique staff a way to fulfill that purchase. The implementation uses React, Vite, Express, Supabase Auth, PostgreSQL, Three.js and a streaming AI stylist.

## Work already present at the start

The project included a responsive shop, product search, sorting and filters, collection pages, size guidance, wishlists, comparison, recently viewed items, customer accounts, Google OAuth integration, a stylist chat and initial Supabase migrations. Gown Studio, its layered previews, 3D controls, models and fitting utilities were already present in the working directory. The existing database function calculated totals and changed stock, but the storefront disabled checkout with Supabase enabled.

## Work completed in this development phase

| Area | Implementation | Evidence |
| --- | --- | --- |
| Checkout | Connected guest and member COD orders, added delivery phone, removed simulated card collection, and displayed USD due on delivery. Only a confirmed server response clears the bag. | [Checkout](../src/pages/CheckoutPage.jsx) |
| Database | Wrapped the pricing function with input checks, expected total comparison, a retry identifier and a receipt built from persisted rows. Added expiry and promotion visibility. | [Migration 008](../supabase/migrations/008_boutique.sql) |
| Order lifecycle | Added pending cancellation with stock restoration, staff fulfillment stages, shipment references, delivery confirmation and return review. | [Database checks](../tests/boutique.mjs) |
| Customer portal | Added profile editing, saved addresses and defaults, order history, appointment retrieval, saved bag restoration and wishlist sync fixes. | [Account](../src/pages/AccountPage.jsx) |
| Invoices | Replaced fixed tracking progress with stored status and included item prices, discount, delivery, tax and payment state. Supports printing or saving through the browser PDF option. | [Invoice](../src/components/modals/OrderConfirmationModal.jsx) |
| Fittings | Added New York time slots, overlap prevention, request acknowledgement, staff approval, rescheduling, completion and cancellation. Pending requests hold a slot until staff approval or cancellation. | [Booking](../src/components/modals/AppointmentModal.jsx) |
| Staff desk | Built ten sections for overview, orders, fittings, products, inventory, categories, customers, vouchers, reviews and subscribers. Added searchable records, variant editing, low stock at three or fewer units, sales by month and best sellers. Categories are assigned to products and renamed in bulk. | [Staff application](../src/pages/Desk.jsx) |
| Access control | Removed signup metadata as a source of staff roles. Restricted profile updates, scoped private state to its owner and retired public mock order, booking and authentication routes from Express. | [Migration](../supabase/migrations/008_boutique.sql) |
| Engagement | Added moderated reviews, newsletter registration, customer care pages, updated sitemap, labels and keyboard improvements. | [Customer care](../src/components/common/CustomerCare.jsx) |
| AI stylist | Added ranking by available variants, USD budget and matching style terms. Passed up to three matches into chat, added direct bag actions, clear history and account storage for the latest 40 messages. | [Ranking](../src/services/recommend.js) |
| Gown Studio | Added account saves, fabric surface detailing, mobile rendering limits, repositioned mobile controls, and purchase options for exact catalog matches. Preview accessories and shade requests travel as notes, without adding unpriced items. | [Studio](../src/pages/GownStudioPage.jsx) |
| Delivery engineering | Added a combined Express and Vite production server, environment-based API routing, a hosting blueprint, automated checks and repeatable browser fixtures. | [Runbook](OPERATIONS.md) |

## Architecture and data flow

```mermaid
flowchart LR
  C[Customer] --> UI[React storefront]
  S[Boutique staff] --> A[Admin desk]
  A --> Auth[Supabase Auth]
  UI --> Auth
  UI --> DB[(PostgreSQL with row policies)]
  A --> DB
  Auth --> DB
  UI --> API[Express]
  API --> AI[Ollama or OpenRouter]
  UI --> GLB[Three.js and layered assets]
```

### Use cases

| Actor | Main workflow |
| --- | --- |
| Guest | Browse, select a variant, apply a voucher, order by COD and keep the receipt. Book an available fitting. |
| Member | Sign in, save a fit, manage addresses, retrieve orders, cancel a pending order, request a return or submit a review. |
| Staff | Review the order queue, manage products, stock and offers, dispatch orders, confirm delivery, handle returns and moderate reviews. |

### Database relationships

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : identifies
  AUTH_USERS ||--o{ ADDRESSES : saves
  AUTH_USERS ||--o{ BOUTIQUE_STATE : owns
  AUTH_USERS ||--o{ WISHLISTS : selects
  PRODUCTS ||--o{ WISHLISTS : appears_in
  PRODUCTS ||--o{ PRODUCT_VARIANTS : offers
  PRODUCTS ||--o{ PRODUCT_REVIEWS : receives
  AUTH_USERS ||--o{ PRODUCT_REVIEWS : submits
  AUTH_USERS o|--o{ APPOINTMENTS : reserves
  AUTH_USERS o|--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  PRODUCT_VARIANTS o|--o{ ORDER_ITEMS : priced_as
```

Vouchers are validated by code. Orders keep a pricing snapshot. Newsletter addresses are independent of membership. Guest purchases have no account owner.

### Order sequence

```mermaid
sequenceDiagram
  participant C as Customer
  participant R as React
  participant D as PostgreSQL
  participant S as Staff
  C->>R: Review bag and delivery details
  R->>D: place_order with variant IDs, quantities, expected total and retry ID
  D->>D: Lock stock, validate voucher, compute prices and tax
  alt Rejected or total changed
    D-->>R: Roll back and return error
    R-->>C: Keep bag for correction
  else Accepted
    D-->>R: Persisted order and item snapshots
    R-->>C: Printable COD invoice
    S->>D: Confirm, prepare, record carrier, dispatch
    S->>D: Confirm delivery and cash collection
  end
```

## Results and test evidence

| Check | Result | Boundary |
| --- | --- | --- |
| Catalog preparation | 300 distinct products and 1,466 variant payloads | Dry run only, no hosted writes |
| PostgreSQL migrations and workflows | Passed | Isolated PGlite database with simulated Auth identities |
| Pricing example | One $100 item with 20% discount, free standard delivery and $6.40 tax resulted in $86.40 | Same request submitted twice deducted stock once |
| Access controls | Passed role-assignment, cross-account visibility and private state checks | Local database roles |
| Fitting calendar | A 10 AM two-hour fitting blocked 11:30 AM. Staff approval, rescheduling and cancellation were exercised. | Local database |
| 3D assets | Loaded 13 gown and 25 accessory GLBs and checked finite, nonempty bounds | Geometry check only |
| Browser workflow | Guest checkout reached the invoice. Staff navigation and the product editor opened. The desk fit widths of 390, 768 and 1440 pixels. | Chrome with isolated API fixtures |
| Local stylist | Express returned HTTP 200, streamed text and a completion marker for a fitting question | Ollama with qwen3:1.7b running locally |
| GitHub Actions | [Run 49491162267](https://github.com/WahidaAkhter/Velora-Bridal-Shop/actions/runs/49491162267) passed on implementation commit 845b75a | Clean Linux installation, lint, tests, build and Chrome fixtures |
| Build and lint | Production build and error-level lint passed | Large JavaScript chunks and lint warnings remain |

### Screenshots with sample data

[Desktop staff desk](evidence/admin1440.png) · [Tablet](evidence/admin768.png) · [Phone](evidence/admin390.png) · [Sample invoice](evidence/receipt.png) · [Studio preview](evidence/model.png)

These screenshots demonstrate the interface. Their figures are synthetic and must not be described as business revenue or actual customer activity.

## Limits and next validation

The configured Supabase hostname did not resolve during this session. Migration 008 was not applied remotely. Live sign-in, OAuth callbacks, password recovery, cross-device persistence, hosted AI replies and public deployment still require verification. No gateway, automated refunds, courier integration or bulk email delivery is included. Staff record shipment and cash status manually. An approved return does not trigger a financial transfer. The studio provides a visual preview. The assets have not been validated against physical patterns or individual measurements. Customer policies and shop terms are project drafts.

## Suggested presentation structure

1. Introduce the bridal shopping problem and the three user roles.
2. Show the architecture and explain why the database calculates order totals.
3. Demonstrate a gown, the stylist and a saved fitting configuration.
4. Show a guest COD order and its itemized invoice.
5. Show the staff queue, fulfillment stages and stock management.
6. Explain the duplicate order, access control and booking conflict checks.
7. Close with results, deployment dependencies and limits of the 3D preview.
