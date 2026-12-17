# Daily Market

Local revival batch, 2026-12-03. Not committed, pushed or deployed.

## Connected Flows

- Web: `/daily-market` (nearby/search), `/daily-market/item/:id`, `/daily-market/post`, `/daily-market/mine`, `/chat`, `/chat/:sessionId`.
- Native: `/daily-market` contains Nearby and My listings; `/daily-market/[id]`, `/daily-market/post` and both chat routes use the same backend. The coming-soon screen and nonexistent draft API paths are removed.
- Public web browsing does not require login. Posting, ownership actions and conversations require a verified session. Native retains its existing app-wide login guard.
- Nearby search requires a real selected location, defaults to 10 km and permits 1-100 km. Web also supports saved account locations. There is no fallback city or 1000 km default.
- A post has one photo, title, price, optional description/public area and a 1-168 hour lifetime. Owners can mark sold, reactivate before expiry, or delete. Editing, payments, delivery bookings and reports are not offered as unfinished buttons.
- Daily Market stays separate from shop inventory, cart, checkout and delivery-PIN workflows. Existing MUNA colors and identity are preserved.

## API And Safety

- `/api/live-bazar` retains legacy array reads; `paginated=true` returns `{items,pagination}`. `/me` is owner-scoped. Public details and nearby results exclude sold/expired listings and missing sellers, even before MongoDB TTL cleanup.
- Seller phone/email and internal retry/media identifiers are not returned publicly. Public coordinates are rounded to three decimal places; map links are labelled approximate. A seller's own public description/area is still visible.
- Photo validation runs before the upload; failed inserts and explicit deletes attempt Cloudinary cleanup. Per-user posting/message limits supplement the existing global API limiter.
- `clientRequestId` binds a listing retry to its owner, normalized fields and photo bytes. `clientMessageId` binds a message retry to sender/session/text. Conflicting reuse returns 409. Clients retain IDs and form/message content after failed requests.
- Starting a conversation derives the seller from an active listing, rejects self-contact and forged sellers, and uses the existing unique buyer/seller/item index. Message insertion and last-message updates commit in one transaction.
- Push notifications carry a bounded message preview; the full message remains in the private conversation. Notification failures do not change an already committed send into an error.
- Conversation metadata, history, sends and read receipts require membership. Read receipts acknowledge only actual incoming messages in that conversation. Message history uses stable date/ID cursors; clients deduplicate HTTP/socket acknowledgements.
- Web chat uses cookie-authenticated same-origin Socket.IO polling, room leave/rejoin, live receipts and disconnected fallback refresh. Room authorization is shared in `backend/utils/chatSocket.js`; token expiry disconnects sockets and a periodic check detects revocation/deleted accounts within roughly one minute.
- Native chat refreshes only while focused and foregrounded (30-second message / 45-second inbox intervals). It does not add a new socket dependency or claim instant background delivery. Pull-to-refresh and error retry remain available.
- Market/chat/geo query data is not persisted by the web public-cache allowlist. Private query keys include account identity; account changes cancel and clear session data. Late post/chat results cannot navigate a different signed-in account.

## Verification

- Backend: 14 marketplace regressions plus the existing 61 account/admin/commerce/vendor checks. Tests use temporary local MongoDB replica sets, not `backend/.env` or production data.
- Marketplace tests cover expiry/radius/privacy, concurrent post retries, validation/upload rollback, ownership, seller binding, membership, transactional message rollback, stable cursors, socket receipts, token revocation and deleted listings/accounts.
- Frontend: all 37 unit tests pass, including seven marketplace checks. Changed frontend modules pass ESLint; the legacy full-project lint backlog is not declared clean.
- Production web/PWA build and native TypeScript/Android export pass. An export is not a signed install or physical-device test.
- Isolated Chrome checks produced 23 captures at 320, 360, 390 and 1440 px widths with no uncaught app errors or horizontal overflow. They exercise real local HTTP/database/socket routes with two users, search/radius, photo cropping/publishing, lost upload-response replay, ownership, message retry/history, expiry, denied GPS, service-error recovery and guest guards. Cloudinary/FCM are fixtures, not production integrations.

## Release Checks And Remaining Limits

1. Deploy compatible backend routes/indexes before shipping clients. Inspect existing data/index definitions in staging; do not run destructive migrations or `syncIndexes` against production blindly. MongoDB transactions require a replica set.
2. Verify actual Cloudinary credentials/upload limits, authenticated cookie proxying, two-device chat, native GPS denial/retry, keyboard/safe-area behavior and FCM taps in staging/on a physical device. Preserve the Android package and original signing key.
3. MongoDB's existing TTL index deletes expired listing documents. Expired rows are not permanent owner history, and TTL deletion does not delete the Cloudinary asset. A media-retention/cleanup job remains follow-up work. Older deleted-listing conversations without a saved snapshot can show the generic unavailable label.
4. Native chat is foreground polling; web transport uses the existing proxy-supported polling mode. Load-test large message histories and the global API rate budget before high-volume rollout. Moderation/reporting and blocking need a defined admin workflow before adding UI controls.
5. Previously exposed credentials still require rotation. This revival does not certify the whole app as bug-free.

Native APIs were checked against the pinned [Expo SDK 55](https://docs.expo.dev/versions/v55.0.0/), [Location](https://docs.expo.dev/versions/v55.0.0/sdk/location/), [ImagePicker](https://docs.expo.dev/versions/v55.0.0/sdk/imagepicker/) and [Router](https://docs.expo.dev/versions/v55.0.0/sdk/router/) documentation. No SDK/package/signing changes were made.
