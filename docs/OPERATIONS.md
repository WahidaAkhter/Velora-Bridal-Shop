# Setup, deployment and acceptance checks

## Local development

Use Node 24 and Chrome. Install both dependency sets with `npm ci` and `npm ci --prefix server`. Run `npm run server` and `npm run dev` in separate terminals. Vite forwards /api requests to the local Express service on port 5000. Without a valid database the bundled catalog can be browsed. Orders and reservations require a server acknowledgement.

For the combined production build, run `npm run build` and then `npm start`. The same Express server serves dist, browser routes, editorial data, /api/health and /api/stylist/chat. Set PORT to change its listening port.

## Required configuration

| Location | Variable | Purpose |
| --- | --- | --- |
| .env.local or build environment | VITE_SUPABASE_URL | Active project origin |
| .env.local or build environment | VITE_SUPABASE_PUBLISHABLE_KEY | Browser publishable key |
| Build environment | VITE_BOUTIQUE_EMAIL and VITE_BOUTIQUE_ADDRESS | Optional verified public contact details. Leave blank until confirmed. |
| Build environment | SITE_URL | Public origin for sitemap generation |
| Build environment | VITE_API_ORIGIN | Optional separate Express origin without /api |
| Server runtime | FRONTEND_ORIGIN | Allowed web origin for a split deployment |
| .env.server or runtime | STYLIST_PROVIDER | ollama or openrouter |
| .env.server or runtime | OLLAMA_BASE_URL and OLLAMA_MODEL | Reachable model server and installed model, defaults to local port 11434 and qwen3:1.7b |
| .env.server or runtime | OPENROUTER_API_KEY | Server-only key if using OpenRouter |
| .env.server or runtime | SUPABASE_URL and SUPABASE_SECRET_KEY | Server-only. Settles card orders, and seeds a new database |
| .env.server or runtime | STRIPE_SECRET_KEY | Server-only Stripe test key beginning sk_test_. Live keys are refused. Leave blank to offer boutique payment only |

Rebuild after changing Vite variables. Keep privileged values out of source control and client variables.

## Database rollout

1. Start with a staging project. For an existing database, back it up and check the migration history. For a fresh one, execute SQL files in [supabase/migrations](../supabase/migrations) in numeric order, 001, 002, 003, 005, 007, 008 and 009. Apply each once. Migration 008 renames the existing order function and changes the client contract. Migration 009 replaces cash on delivery with card and boutique payment. Deploy both together with this frontend and server.
2. Use `npm run seed -- --dry-run` to check catalog payloads. Only on an empty target, run `npm run seed` with the seed credentials. Reseeding can overwrite live prices and stock.
3. Enable email sign-in and configure Google in Supabase Auth. Use the Supabase provider callback in Google, then add the web origin and /reset-password paths to Auth redirect settings. Exercise signup confirmation, reset and sign-out with test accounts.
4. Create the staff account through Auth. From the trusted database console, review existing administrators and assign the identified account using its verified UUID. Never promote through signup metadata.

```sql
select id, full_name from public.profiles where role = 'admin';
-- Replace the placeholder with the verified Auth user ID.
update public.profiles set role = 'admin' where id = '<staff-uuid>'::uuid;
```

5. Sign out, then sign back in. The staff link appears in Account. The desk is at /admin. Confirm that customer accounts cannot read staff data. Guest checkout returns an immediate invoice. Order history and self-service changes require a signed-in purchase.

## API and data contract

| Operation | Inputs and effect |
| --- | --- |
| voucher_preview, published_offers | Check a supplied code or list active advertised offers. The order transaction checks validity again. |
| place_order | Variant IDs and quantities, optional look notes, address, delivery code, voucher, expected USD total, random attempt UUID and payment method, card or boutique. Returns a stored order with item snapshots. Reuses the same attempt for a retry in the current tab. |
| manage_order | Order ID and action. Customers can cancel a pending order or request a delivered return. Dispatch requires carrier and tracking number. Staff record boutique payments before dispatch, and mark refunds after sending them. Unpaid card orders cannot be confirmed. |
| card_payment, unsettled_payments | Service role only. The Express server records a Stripe session, marks it paid after checking the amount and order with Stripe, or cancels the order and restores stock. |
| POST /api/payments/session, confirm, cancel | Opens Stripe Checkout for an order, checks the result with Stripe, or releases an unpaid order. GET /api/payments/config reports whether card payment is set up. The server also releases payments abandoned for an hour, checking every ten minutes while it is running. |
| fitting_slots, book_fitting, close_fitting | New York salon date and time, service and contact details. A pending request holds the slot. Staff can approve, reschedule, complete or cancel it. |
| save_address | Owner address ID, address fields, optional removal. Preserves a default for remaining addresses. |
| subscribe | Normalized email insert. Existing emails succeed without duplicate rows. |
| Supabase tables | Owner-specific profiles, wishlists, saved data, addresses, orders and appointments. Staff write products, inventory and vouchers through row policies. Reviews require moderation. |
| POST /api/stylist/chat | Recent user and assistant messages, current path and optional catalog matches. Returns a streamed reply. |
| GET /api/health | Process availability only. Database and AI availability must be checked separately. |

## Hosting

[render.yaml](../render.yaml) defines one Node service for the compiled site and API. Link the project branch to a hosting account, enter the environment variables and use the actual public origin for SITE_URL and OAuth. The blueprint disables automatic deployment. A static-only deployment requires a separate Express origin. Verify shop policy copy, salon details, licensed assets, delivery options, tax assumptions and returns handling with the owner before accepting customers.

## Reproduce checks

- `npm test` runs isolated PostgreSQL migrations and workflow checks plus recommendation tests. No hosted data is modified.
- `npm run lint -- --quiet` checks error-level findings. Run without --quiet for warnings.
- For browser fixtures, set the two public database variables before building. A disposable value such as https://fixture.supabase.co and a nonempty dummy publishable key works for these intercepted requests. Run `npm run build`, start Express with PORT=5098, and run `npm run test:browser` in another terminal. Chrome must be installed. The test intercepts external requests, including Supabase. Set CAPTURE=true for screenshots in .taste-skill.
- With the built server running, use `npm run test:pages` to open all registered pages, including supplemental products, in Chrome. It blocks third-party requests, checks for rendering errors and measures horizontal overflow at 390 and 1440 pixels. Set TEST_BROWSER to chrome, msedge, firefox or webkit for `npm run test:browser`. Install the relevant browsers first.
- The workflow in [.github/workflows](../.github/workflows/boutique.yml) repeats these checks in CI. The [implementation run](https://github.com/WahidaAkhter/Velora-Bridal-Shop/actions/runs/49491162267) passed on GitHub.

## Acceptance checks requiring a connected staging project

- Register two customers and a staff user. Confirm email, test OAuth and reset, sign out and verify private state isolation. Reopen the account from another device and compare saved items.
- Pay with Stripe test card 4242 4242 4242 4242, a declined card 4000 0000 0000 0002, and leave the Stripe page unpaid. Compare each order with the Stripe test dashboard.
- Submit guest and member boutique orders, retry an interrupted request, exhaust a variant and check that the failed order leaves the bag intact. Compare the invoice with database item snapshots.
- Update a price, add a variant, issue an expiring code, approve a review, approve a fitting and try an overlapping reservation. Recheck from the storefront.
- Dispatch with real test tracking data, confirm delivery, request and process a return. Reconcile the sales and stock figures manually. Staff handle physical returns and refunds outside the application.
- Verify AI provider connectivity, accessibility with a keyboard and screen reader, actual mobile performance, and consistent behavior across browsers.
