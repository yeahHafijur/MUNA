# Connected Account Workspace

## Scope And Publication

Requested on 2026-12-03 after the vendor workspace. The vendor changes were published first as `92ade53` and `3107a39`; GitHub master was verified at `3107a39`. This account/profile batch remains local and is not authorized for a new commit or push yet.

The plan was to organize account navigation, separate personal details/addresses/settings, connect saved locations to checkout, strengthen logout/deletion safety, then run regressions and responsive browser checks. MUNA's customer palette, typography, logo, bottom navigation and native navigation are preserved; no new dashboard shell is imposed on customers.

## Navigation

| Route | Responsibility |
| --- | --- |
| `/profile` | Account identity, order/wishlist links, role-specific workspace, support and confirmed sign-out |
| `/profile/details` | Name and phone editing; read-only Google sign-in email |
| `/profile/addresses` | Address list, add/edit/delete, GPS or explicit coordinates, map links and refresh |
| `/profile/settings` | Notification connection, privacy/support and customer-account deletion |

Existing order, wishlist, notification and seller-application destinations are reused. Order history and wishlist return explicitly to the account instead of depending on browser history. Unknown profile paths return to the account. Guests can view the account entry but protected sections redirect to sign-in. Customer sign-in accepts only an allowlisted account return path, not arbitrary redirect URLs. Admin/vendor account pages point to their existing workspace and support-managed account closure.

## Addresses And Profile Data

- Addresses are no longer nested inside settings dialogs. One editor retains its label, address, pin and retry ID when a request fails. Editing an existing address does not silently recapture current GPS. GPS is explicit, cancellable on close, retryable and never falls back to fabricated coordinates. Zero latitude/longitude are valid.
- Add/edit/delete writes are atomic and owner-scoped. Concurrent additions cannot exceed 20 saved addresses; deleting one does not overwrite concurrent additions. Stable optional address IDs make uncertain saves repeat-safe.
- Address snapshots carry `locationsVersion`. Stale edits return a conflict, with an explicit reload action. Late reads and older mutation responses cannot replace a newer address snapshot in account state/cache. Checkout uses the same account state and sends partial updates rather than stale full-user copies.
- Profile edits validate a bounded name and ten-digit phone when present; name-only editing works before a phone is added. Google email/identity and server roles cannot be overwritten through this endpoint. Phone-index conflicts are surfaced without false success.
- Persistent remembered identity contains only `_id`, name, email, role and profile image. Phone, saved addresses, JWTs and FCM tokens are not written into this identity record; legacy identity storage is scrubbed on load. Address/query data stays out of persisted public queries. Names and email remain local identity metadata, so this is not a claim of zero personal data in browser storage.
- Account screens wait for the existing authenticated session read and show retry/expired-session states. Late session responses preserve edits made after the read started while still refreshing authoritative email/role. Session generations prevent an earlier session-read response from clearing a newer session.

## Logout And Deletion

- Logout still clears local state, private queries and the browser identity. The UI waits for the server result and distinguishes confirmed revocation from local-only sign-out when the request fails. Existing token-version behavior revokes active sessions, not just one device.
- FCM cleanup is best-effort and cannot skip token revocation. The server clears the cookie even if revocation fails, but returns an explicit failure rather than claiming confirmed logout.
- Customer deletion is transactional and blocked while orders remain active. Checkout writes the same customer record so deletion cannot race a new order into an orphaned account. Business/admin accounts require support. Failed deletion rolls back without revoking a surviving account.
- Successful deletion removes the user document, including saved addresses, expires the cookie and attempts socket disconnection. Existing order records remain; the confirmation no longer promises all orders are erased. Other linked marketplace/chat/notification records are not comprehensively purged by this change.

## API Compatibility

- The account web UI uses existing `/api/user/profile`, `/api/user/account` and `/api/user/locations` routes. New `PUT /api/user/locations/:id` updates an owned address, optionally checking its snapshot version.
- `GET /api/user/locations?snapshot=true` returns `{ savedLocations, locationsVersion }`. Calls without the flag retain the legacy array shape.
- Legacy `/api/auth/save-location`, `/api/auth/delete-location/:id`, `/api/auth/update-profile` and `/api/auth/delete-account` remain compatible with native and checkout callers. Address writes add a version to their existing response, and optional `locationId` enables replay protection for new clients.
- `User.locationsVersion` defaults to zero; existing documents do not need a bulk migration. Checkout and account deletion require the replica-set transaction support already required by commerce.

## Verification

The complete isolated backend suite passes 61 tests, including 13 new account tests for ownership, retries, concurrent limits/writes, stale versions, immutable identity, deletion rollback, checkout/deletion races and logout failure handling. The frontend suite passes 30 tests, including account routing, private identity storage, partial/versioned merges, session-read reconciliation, GPS cancellation and request errors.

Account browser checks pass with 25 captures at 320, 390, 768 and 1440px. They cover profile conflicts/saves, address editing without GPS recapture, denied GPS/manual coordinates, zero coordinates, uncertain-save retries, late reads, stale edits, failed/successful deletion, active-order blocking, guest/business roles, session expiry/retry and local-only logout warnings. All APIs are local fixtures, not hosted account writes. Fresh vendor regression checks pass with 36 captures and admin/customer checks with 52 captures, for 113 captures overall. Lint on all 14 changed/new frontend modules, five backend JavaScript syntax checks, the native TypeScript check and the final production/PWA build pass. Full legacy-project lint is not declared clean; the existing Workbox deprecation warning remains.

## Release Limits

The frontend is running at `http://127.0.0.1:5173/profile`; its configured local backend is not running. Real Google sign-in, cross-device/session behavior, Cloudinary/FCM delivery and physical Android checks remain staging work. Coordinate frontend/backend rollout before exposing address editing or relying on the new account-deletion protections. Native response compatibility is maintained, but native account UI/copy is not redesigned or comprehensively audited here. Historical credential rotation, existing global lint debt and complete linked-data retention/purge policy remain separate work.
