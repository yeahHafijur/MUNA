# Stabilization Progress

Work started on 2026-11-03 from de0c674. This records the first implementation batch; it is not a declaration that every audit item is resolved.

## Implemented

- Removed hardcoded database connection credentials from the current tracked JavaScript files. Credential rotation/history remediation remains external work.
- Bound Google login to verified subjects, rejected identity mismatches, and made sign-in email immutable through profile editing.
- Added unique Google-subject and customer/request indexes; existing production duplicates must be checked before rollout.
- Made checkout transactional, including first-time phone updates; added customer-scoped idempotency keys and canonical request fingerprints.
- Enforced active-shop and approved/visible/in-stock product checks, validated quantities/coordinates, rejected negative schema prices/charges, and calculated fees in integer paise.
- Used one delivery quote helper for checkout and quote requests; removed zero-distance/Delhi fallback behavior.
- Made delivery, PIN attempt tracking and sales increments transactional. Cancellation uses an expected-state update. Failed delivery side effects roll back the transition.
- Preserved shop/order references through archival and blocked removal during active orders, including checkout/archive races.
- Prevented vendors from changing platform suspension state.
- Added scoped vendor summary metrics; web/native hubs no longer download order/catalog lists to calculate counters. Reduced web badge polling.
- Removed private browser persistence, cleared queries on account changes, and handled late responses and unavailable IndexedDB.
- Connected native 401 expiration to auth state, cleared old headers/cache, and serialized SecureStore changes.
- Added stable checkout retry keys, guarded quote responses, disabled checkout during quote failures, and fixed save-prompt dismissal.
- Repaired wishlist deletion after a browser reload and notification handling for error payloads/order routes.
- Added cookie socket authentication, configured same-origin polling proxies, and fixed web chat reconnect/order/optimistic reconciliation.
- Added explicit expiry filtering to public Live Bazar list/detail reads and tightened some catalog approval/visibility paths.
- Updated backend dependencies within existing version ranges. npm reported zero high/critical and five moderate entries after the update; web/native advisory remediation remains pending.
- Added isolated real-MongoDB regression tests, frontend cache tests, and SDK-aligned Expo instructions. The existing local Android versionCode edit is preserved.

## Verification

- Backend regression suite runs actual HTTP routes against a temporary local replica set, without loading production environment files or Firebase credentials.
- Frontend cache tests cover persistence exclusions, account isolation and late-response cancellation.
- Browser checks at 390x844 and 1440x900 cover prompt dismissal, quote failures, retry-key reuse, successful checkout, wishlist removal and notification errors, with API fixtures and no uncaught page errors.
- Mobile TypeScript checks pass. Changed frontend modules pass lint; the full legacy lint baseline still requires cleanup.
- The original-design restoration checked customer flows at four widths, permission dialogs at five sizes and nested dialogs. The subsequent admin workspace adds isolated coverage for authorization, counts, onboarding rollback/concurrency, catalogue compatibility and storefront settings. Current verification details are recorded in `docs/admin-workspace.md`; the full-project legacy lint backlog is not declared clean.
- Google/FCM credentials, production database contents, hosted Socket.IO transport and physical Android behavior have not been exercised.

## Remaining Work

- Rotate exposed database credentials, inspect access, and coordinate Git history cleanup. Source removal alone is not credential revocation.
- Complete web/native dependency triage without force-upgrading the Expo/React Native stack or accepting npm's downgrade suggestions blindly.
- Daily Market web/native contracts, owner controls and chat navigation are now connected locally and covered by isolated HTTP/socket/browser tests. Complete the staging/physical-device checks and media-retention follow-up in `docs/daily-market.md` before release.
- Finish customer/vendor history pagination UI and consistent timezone-aware date controls. Server filtering and active-status filtering are implemented.
- Align native discovery, search and recommendations with vendor delivery radii; complete hidden/inactive filtering across all public discovery endpoints.
- Transactional admin onboarding and vendor Godown imports are implemented and tested; finish admin moderation/import transaction and idempotency coverage. See `docs/vendor-workspace.md` for vendor-workspace verification.
- Normalize base64/multipart upload validation and cleanup of orphaned Cloudinary assets.
- Remove fabricated discount/MRP/ETA display data, optimize media and profile long native lists.
- Clean up remaining legacy lint errors and add full browser/native E2E coverage to the release gate.
- Add durable notification retries/outbox, operational metrics, backup/restore checks, and a staging release exercise.

## Before Release

1. Run the regression suites, web production build, targeted lint and native typecheck on the final commit.
2. Check existing Google subject duplicates before creating the unique index; verify the new order idempotency index is present. Do not automatically merge customer identities.
3. Verify real sign-in, expired/revoked sessions, account switching, order retry, vendor notifications and chat on staging.
4. Test lower-end Android devices, background/killed-app notifications, GPS permissions and the existing upload key/package identity.
5. Review remaining audit items and credential rotation before approving a GitHub push or deployment.

## Commit Style

Use short, specific messages that describe the behavior changed, for example: "Make checkout safe to retry", "Keep private data out of the browser cache", and "Calculate vendor stats on the server". Keep meaningful changes together and explain transaction, compatibility or migration decisions in the body when needed.
