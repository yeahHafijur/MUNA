# UI Preservation

## Current Decision

On 2026-12-17 the user authorized new product cards and shop displays while retaining the amber and emerald palette. This overrides the earlier layout restriction for those customer surfaces.

On 2026-12-02 the user asked to restore the original MUNA design and focus only on security and performance. The experimental green and bold-retail redesigns are withdrawn.

Preserve the original amber/emerald palette, typography, logo, homepage composition, bottom navigation, checkout layout and merchant/admin screens. Do not introduce a replacement visual identity without a new explicit request.

The subsequent explicit request to reorganize the admin panel is implemented separately in the [admin workspace](admin-workspace.md). Its navigation and workflows are improved using MUNA's existing identity; customer layout remains unchanged. Admin-managed header copy and featured products are now connected to their existing storefront surfaces.

## Retained Fixes

- Cookie-session validation, account-scoped queries and public-only persisted caches.
- Delivery quote invalidation, stale-response guards, double-submit prevention and checkout retry keys.
- Server-filtered, paginated customer order history and summary-based vendor metrics.
- Working authenticated wishlist operations and honest notification errors.
- Native top-layer permission/shared dialogs with focus isolation and reference-counted scroll locks, keeping the original appearance.
- Server-side security and commerce fixes documented in [stabilization notes](stabilization.md).

Generated campaign/category artwork, custom fonts, retail styles and the experimental workspace wrapper are no longer shipped. The withdrawn source and assets are archived outside the repository in the local audit artifacts.

The rollback does not imply that the project is bug-free or release-ready. Real Google sign-in, push delivery, production credentials and device checks remain separate release work.

## Verification

The production/PWA build and seven frontend unit tests pass. Isolated browser checks passed with 61 captures: customer workflows at 320, 390, 768 and 1440px; permission dialogs at five viewport sizes; and original vendor/admin overviews on mobile and desktop. Checkout quote failure, retry-key reuse, cart clearing, order pagination/filtering, wishlist removal, notification error/retry/navigation and nested address-dialog scroll locks were exercised without live API writes.

The preview at `http://127.0.0.1:5173/` is running. Its read-only shop endpoint returns 502 because the configured local API is unavailable. Real inventory and external authentication were not verified in this pass.
