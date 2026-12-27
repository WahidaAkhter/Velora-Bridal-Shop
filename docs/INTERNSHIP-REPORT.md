# VELORA Atelier | Internship project record

**18 December 2026 · Full-stack bridal e-commerce · Cash on delivery**

## Project objective

VELORA brings gown discovery, styling advice, fitting appointments and order management into one application. The development goal was to let customers move from a wishlist item to a priced catalog purchase and give boutique staff a way to fulfill that purchase. The implementation uses React, Vite, Express, Supabase Auth, PostgreSQL and a streaming AI stylist.

## Work already present at the start

The project included a responsive shop, product search, sorting and filters, collection pages, size guidance, wishlists, comparison, recently viewed items, customer accounts, Google OAuth integration, a stylist chat and initial Supabase migrations. The existing database function calculated totals and changed stock, but the storefront disabled checkout with Supabase enabled.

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
| Browser workflow | Guest checkout reached the invoice. Staff navigation and the product editor opened. The desk fit widths of 390, 768 and 1440 pixels. | Chrome with isolated API fixtures |
| Local stylist | Express returned HTTP 200, streamed text and a completion marker for a fitting question | Ollama with qwen3:1.7b running locally |
| GitHub Actions | [Run 49491162267](https://github.com/WahidaAkhter/Velora-Bridal-Shop/actions/runs/49491162267) passed on implementation commit 845b75a | Clean Linux installation, lint, tests, build and Chrome fixtures |
| Build and lint | Production build and full lint passed | The main JavaScript bundle still triggers a size warning |

### Screenshots with sample data

[Desktop staff desk](evidence/admin1440.png) · [Tablet](evidence/admin768.png) · [Phone](evidence/admin390.png) · [Sample invoice](evidence/receipt.png)

These screenshots demonstrate the interface. Their figures are synthetic and must not be described as business revenue or actual customer activity.

## Storefront audit and fixes, 18 December 2026

I removed Gown Studio, its viewer dependencies, preview assets, purchase notes and navigation links. The accessories catalog, gown comparison and fitting calendar remain available. I also removed unverified phone numbers and showroom addresses from the contact section. The boutique can publish its verified email and address through build settings.

I split page code into separate downloads. The main JavaScript file fell from 1,735 kB to about 1,328 kB before compression. The main bundle still exceeds the build tool's warning threshold. I resolved 39 lint warnings, separated shared React state from rendering code, and corrected the way filters, appointment slots and saved carts respond to changes.

| Area | Evidence and limits |
| --- | --- |
| Route coverage | In two Chrome passes I checked 513 distinct URLs at 390 and 1440 pixels. These included 300 primary products, 100 additional product URLs and 113 other routes, including aliases and signed-out views. Each page rendered without a detected runtime error, unexpected error page or horizontal overflow. The [route test](../tests/pages.mjs) blocks external traffic and checks product titles. |
| Defects found | The first pass flagged 222 of 413 URLs. I fixed pagination wrapping, product thumbnail sizing, the mobile layout of style and bridal story pages, and a Lookbook stylesheet that failed when the external font was blocked. I also corrected the sizing of legacy and sash cards. |
| Images | I removed malformed thumbnail references and checked 1,731 distinct remaining product image paths. All 72 local paths existed and 1,659 remote images responded to HTTP checks, including retries. These checks do not establish image rights or visual accuracy. |
| Browser workflows | Chrome, Edge, Firefox and WebKit passed guest cash-on-delivery checkout, receipt, staff navigation and six account tabs with simulated API responses. WebKit ran on Windows. Physical phones and Safari on Apple devices remain untested. |
| Newsletter | Home and Lookbook signups wait for a database acknowledgement. I simulated a failed request and a successful retry on each form. Neither form claims that an invitation has been sent. |
| Access and navigation | I added a skip link, keyboard controls for product cards and the size table, clearer labels and stronger text contrast. An automated axe-core scan found no violations under the selected WCAG A and AA rules on 24 mobile page samples. A manual screen-reader review is still needed. |
| Appointments | Changing the date or service clears the old time selection. Customers can enter booking notes and staff can read them in the fitting list. |
| Hosted services | The configured Supabase hostname returned a DNS error. I could not read the hosted catalog or verify the deployment. The local Express server and Ollama model responded to a fitting question. |

The route checks cover page rendering and selected workflows. They do not certify every interaction or live transaction. The 100 supplemental URLs are editorial product views. The database seed still covers 300 distinct products.

## Payment update, 27 December 2026

I replaced cash on delivery with two choices: card payment through Stripe test mode, and reservation with payment at the boutique. The earlier sections describe the cash-on-delivery version. Stripe hosts the card form, so card details never reach the shop. The server accepts only test keys and marks an order paid after checking the order, amount and currency with Stripe. Leaving the payment page unpaid restores stock and keeps the bag. Staff record boutique payments before dispatch.

[Payment tests](../tests/payments.mjs) run the server and all migrations against a simulated Stripe service. They cover repeated clicks, cancellation, payment during cancellation, incorrect amounts, abandoned orders and outages. The hosted Supabase project is reachable again, and migrations 008 and 009 were applied to it on 27 December. This supersedes the database note in the next section. A payment through Stripe's own test environment and a complete order on the hosted database still need verification.

## Limits and next validation

The configured Supabase hostname did not resolve during this session. Migration 008 was not applied remotely. Live sign-in, OAuth callbacks, password recovery, cross-device persistence, hosted AI replies and public deployment still require verification. No gateway, automated refunds, courier integration or bulk email delivery is included. Staff record shipment and cash status manually. An approved return does not trigger a financial transfer. Customer policies and shop terms are project drafts.

## Suggested presentation structure

1. Introduce the bridal shopping problem and the three user roles.
2. Show the architecture and explain why the database calculates order totals.
3. Demonstrate a gown, the stylist and a fitting appointment.
4. Show a guest COD order and its itemized invoice.
5. Show the staff queue, fulfillment stages and stock management.
6. Explain the duplicate order, access control and booking conflict checks.
7. Close with results, deployment dependencies and follow-up work.
