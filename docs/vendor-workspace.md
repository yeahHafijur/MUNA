# Connected Vendor Workspace

## Scope And Plan

Requested on 2026-12-03, with a plan before implementation. Organize the web vendor dashboard while keeping MUNA's customer identity and native navigation unchanged. Publishing the reviewed vendor changes to GitHub was subsequently authorized on 2026-12-03, before starting account/profile work. Production deployment and staging verification remain separate release steps.

1. Consolidate navigation into overview, orders, catalogue, Godown import and shop settings.
2. Merge duplicate import flows; keep category management inside the catalogue.
3. Connect order status, history, stock and settings changes to shared queries and summary counts.
4. Verify owner boundaries, failure behavior, compatibility and responsive layouts.

## Route Map

| Canonical Route    | Purpose                                                  |
| ------------------ | -------------------------------------------------------- |
| `/vendor`          | Real queue, inventory and delivered-order-value summary  |
| `/vendor/orders`   | Active queue and completed/cancelled history             |
| `/vendor/catalog`  | Products, availability, moderation status and categories |
| `/vendor/import`   | One approved-Godown single/bulk selection flow           |
| `/vendor/settings` | Minimum order, schedule and notification connection     |

`/vendor/menu`, `/vendor/godown`, `/vendor-dashboard` and `/vendor-godown` are compatibility redirects, not separate screens. Unknown `/vendor/*` paths return to the overview. The unused live-order-count hook and the old single-import Godown page are removed. The shared multi-import modal remains for the existing admin catalogue, not as another vendor flow.

## Connected Workflows

- A role-guarded layout owns one account-scoped shop query and one small summary query. Desktop navigation and the mobile menu reach every section. Guest/customer access does not mount private vendor screens.
- Queue metrics link to the matching order status. Active orders include older unresolved work. History shows only delivered/cancelled orders; date, status, search and page survive reload in the URL.
- Delivered value is explicitly based on orders placed today that are now delivered, matching the existing API and linked history filter. It is not a delivery-date accounting report for older orders completed today.
- Order lists are paginated on the server. Status changes await server confirmation; conflicts and wrong PINs remain visible without optimistic success. Customer calling, zero-coordinate map links and WhatsApp sharing remain available. COD cancellations do not claim an online refund.
- Incoming order sound is opt-in and scoped to the open workspace. It uses the shared pending count rather than downloading another order list. Foreground push updates invalidate the same summary/order queries. This is not a substitute for hosted FCM or native background alerts.
- Catalogue search, stock/moderation/category filters and pagination are server-side. Category counts cover the whole shop catalogue, including string/ObjectId legacy references and global categories. Product/category edits invalidate summaries and related storefront/admin resources.
- Main-photo cropping and up to four gallery uploads are retained. Object-URL leaks are avoided. Global categories are read-only for vendors; custom categories can be edited, deleted when unassigned, and reordered. Custom renames transactionally preserve legacy name-based product assignments.
- Vendors manage the minimum order amount and opening schedule. Only super admins can change delivery range and fees in Shops → Delivery. Scheduled opening status is calculated when saved and kept consistent with the existing cron; manual toggling is disabled while automatic scheduling is enabled. Platform suspension cannot be changed by the vendor.

## API And Safety

- `GET /api/products/vendor/catalog?paginated=true` adds scoped search/category/status filters, full counts and pagination. Calls without the flag retain the capped array response for existing native clients.
- `GET /api/master-products?paginated=true&status=approved` adds bounded Godown pages and categories; old callers retain their array response.
- `GET /api/orders/vendor?status=history` selects delivered/cancelled records. Existing active, date and search contracts remain.
- The vendor summary keeps its existing fields and adds active-status/product-attention counts. It uses three scoped aggregate queries, not complete order/catalogue downloads or lifetime completed-order scans for queue counts.
- Godown import deduplicates requested IDs and existing shop SKUs by name/pack. A transaction serializes concurrent imports per shop; approved selection changes or insertion failures roll back the whole batch. Imported products retain pack/gallery data and link to matching owned/global categories; missing shop categories are created in the same transaction. Templates with no positive price import out of stock, not as live free items.
- Product adds/edits validate names, prices, stock values and category ownership. Changes to item identity/photos return to moderation; vendors cannot overwrite approval or platform-hidden fields. Price/availability-only edits retain approval.
- New optional `Product.masterProductId` has a partial unique shop/source index. Existing products are not rewritten; matching legacy SKUs are skipped. Check index creation on staging before rollout. This does not remove existing historical duplicates.
- Private vendor query keys are not persisted. Query requests are cancellable and account-scoped. Foreground polling pauses in background tabs; real notification transport still needs staging/device checks.

## Verification

Verified on 2026-12-03: 48 backend integration tests (15 vendor, 12 admin, 21 commerce), 21 frontend tests, lint for all 16 changed/new frontend modules, seven changed/new backend JavaScript syntax checks, native TypeScript checking and the production/PWA build pass. Full legacy-project lint is not declared clean. Workbox still emits its existing `inlineDynamicImports` deprecation warning.

Browser fixtures pass at 320, 390, 768 and 1440px, with 36 vendor captures and a fresh pass of the existing 52 admin/customer captures. Vendor checks cover all five sections, mobile navigation, old/unknown route redirects, pagination/history, error/retry states, failed status/deletion writes, correct/incorrect PINs, product editing/cropping, category creation, stock toggles, sound controls, URL filter restoration, cross-page import selection, settings-to-header updates and guest/customer guards. API calls and uploaded-image responses are fixtures; no hosted writes are performed.

The local frontend is available at `http://127.0.0.1:5173/vendor`. The configured local backend is not running; sign-in/live data require a separately configured development/staging API. No production environment or customer/order data is used by these checks.

## Remaining Release Work

Coordinate the web/backend deployment and new index. Verify real Google login, FCM registration/delivery, revoked sessions, Cloudinary uploads and physical Android behavior on staging. Existing native catalogue-loading and marketplace gaps, full upload orphan cleanup, global-category legacy-name migration, and measured high-volume query/index tuning remain separate work. Exposed historical database credentials still require rotation.
