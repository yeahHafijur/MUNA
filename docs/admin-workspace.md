# Connected Admin Workspace

## Scope

Requested on 2026-12-02. Reorganize the web admin panel around daily operations without replacing MUNA's customer identity. The existing logo, amber/emerald palette and typography remain. Publishing the reviewed source to GitHub was authorized on 2026-12-03. Native-app redesign and production deployment remain outside this work.

## Navigation

| Group | Destinations |
| --- | --- |
| Operations | Overview, orders |
| Shops | Shop directory, vendor requests, add vendor |
| Catalogue | Product approvals, Master Godown, categories |
| Content & settings | Banners, storefront settings, broadcast |

Every admin route uses one role-guarded layout, desktop sidebar, mobile menu and breadcrumb. Old admin dashboard URLs redirect into the same workspace. Specialist editors remain available rather than being replaced with incomplete placeholders.

The overview shares one small summary query with navigation badges. Counts refer to the actual vendor-request and product-approval queues, not pending MasterProduct records. It does not download the shop directory and entire Godown merely to display counters.

## Workflows

- Directory search, status and page are reflected in the URL. Rows link directly to shop details, catalogue and active orders.
- Shop context remains visible across details, catalogue, orders and approvals. Directory return state preserves its search/filter URL while catalogue and order filters are changed.
- Catalogue search, category, page and activity-log state survive reload. Category counts include the entire shop catalogue and normalize legacy string/ObjectId category references.
- Shops → Delivery lets super admins set the delivery radius, base fee, included distance and rate per extra kilometre for each shop. Vendors retain minimum order control.
- Order monitoring has server-side pagination, date/status/shop/search filters, expandable items, customer calling and explicit refresh controls. Active-order links include older unresolved orders. All dates use Asia/Kolkata; delivery PINs and retry internals are excluded.
- Vendor-request review creates the owner/shop and marks the request approved in one MongoDB transaction. Concurrent onboarding for the same owner cannot create two shops. A resolved application cannot be reopened through a status toggle; manage its shop instead.
- Successful onboarding opens the new shop catalogue. Approved requests link back to their shop. Older approvals without a stored shop reference offer a directory search.
- Product moderation and catalogue/import edits invalidate related queues, counts, Godown and storefront queries.
- Banner changes refresh both management and public banner queries. Saved header text is consumed by the existing homepage header without changing its layout or brand name.
- Featured Godown selections rank matching, real shop products by name and pack quantity in the existing bestsellers feed. Hidden, unapproved, unavailable or out-of-range inventory cannot be forced into that feed. No master-catalog template is made directly orderable.

## API Changes

- `GET /api/admin/overview`: private, no-store summary with bounded review queues.
- `GET /api/admin/shops/:id`: private details, including inactive/archived context and owner contacts.
- `GET /api/orders/admin/all?paginated=true`: paged rows and aggregate filter counts. Calls without the flag retain the original array response.
- Onboarding responses now include owner/shop IDs.
- VendorRequest gains an optional `shopId` reference and a status/date index. Existing approved records are not silently rewritten.
- Header-message reads expose a `configured` flag, preserving the original default tagline until explicitly configured.
- Featured settings accept up to 24 unique approved MasterProduct IDs.

All sensitive endpoints retain server-side super-admin authorization. Admin payloads remain outside the persisted public query cache. Uploaded onboarding images are cleaned up if creation fails before commit.

## Verification And Limits

The isolated MongoDB suite tests authorization, summaries, pagination, secret exclusion, transaction rollback, concurrent onboarding, request/shop links, category compatibility and storefront settings. Browser fixtures never write to the hosted backend.

Local verification: 33 backend integration tests, 14 frontend tests, changed-module lint, 84 backend JavaScript syntax checks and the production/PWA build pass. Browser checks cover all 12 admin screens at 320, 390, 768 and 1440px (52 primary captures), with shop-context navigation, filter/category/page restoration, approval, onboarding, import, settings-to-storefront wiring, error/retry states and guest/customer/vendor access checks.

The frontend preview remains at `http://127.0.0.1:5173/admin`. The configured local API is unavailable; browser workflow verification uses isolated fixtures, not production data. New backend endpoints and schema additions need coordinated deployment before a hosted admin session can use them.

Real Google sign-in, hosted notifications and production data/index preflight remain staging work. The shop directory currently renders 20 records per page from its existing list API; Godown and other legacy lists still need measured server-side pagination as volume grows. Bulk-import idempotency and full product/moderation transaction coverage remain separate stabilization work.
