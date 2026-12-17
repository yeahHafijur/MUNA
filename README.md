# MUNA

MUNA is a hyperlocal marketplace for neighbourhood shops. Customers browse nearby stores, place cash-on-delivery orders, and confirm handover with a delivery PIN. Vendors manage their catalog, delivery settings and order queue. The web app also contains the administrator console.

## Project Layout

| Directory | Stack | Purpose |
|---|---|---|
| `backend` | Express, MongoDB/Mongoose, Socket.IO, Firebase Admin | Shared API, order processing and notifications |
| `frontend` | React, Vite, Tailwind, TanStack Query | Customer PWA, vendor tools and admin console |
| `muna-app` | Expo SDK 55, React Native, Expo Router, NativeWind | Android customer and vendor app |

Web Daily Market supports local listings and chat. The native Daily Market entry currently shows a coming-soon screen; its draft screens are not a completed feature.

## Local Development

Use Node.js 24 and MongoDB with replica-set support. Checkout and delivery transitions use transactions. Install dependencies with `npm ci` in each package directory.

Create `backend/.env` from `backend/.env.example` and configure a development database, JWT secret and Google OAuth client ID. Set `VITE_GOOGLE_CLIENT_ID` in `frontend/.env`. Configure Cloudinary and Firebase only when testing uploads and real push delivery.

```sh
cd backend
npm run dev
```

In another terminal:

```sh
cd frontend
npm run dev
```

The web development proxy expects the API on port 5001. Native API configuration is in `muna-app/app.json`; use a reachable development host when testing on a physical device.

## Tests And Builds

```sh
cd backend
npm test
```

The backend suite starts its own temporary local MongoDB replica set, exercises the actual HTTP routes and database transactions, then removes its temporary data. It does not read `backend/.env` or connect to the application's configured database. Install `mongod` on PATH or set `MONGOD_BINARY` to its executable.

Coverage includes server-side pricing, idempotent checkout, phone-update rollback, parallel delivery/PIN attempts, cancellation races, eligibility rules, archival, account binding and session responses.

```sh
cd frontend
npm test
npm run build
```

Frontend tests verify that private queries are never persisted, account changes clear cached orders, and late responses cannot restore a previous account's data.

```sh
cd muna-app
npx tsc --noEmit
```

## Implementation Notes

- Web authentication uses an HttpOnly cookie; the native app uses SecureStore and Bearer tokens.
- Google accounts are identified by the verified Google subject. The sign-in email is not an editable profile field.
- Prices and delivery fees are recomputed on the server. A customer-scoped idempotency key identifies one checkout attempt across retries.
- Delivery and sales increments commit together. Concurrent PIN attempts are serialized by MongoDB transactions.
- Shop removal archives the shop after active orders are resolved, preserving completed order references.
- Private query caches are cleared on account changes. Only an explicit list of public resources is persisted in the browser.
- Vendor dashboard metrics are computed by a scoped summary endpoint instead of downloading order and product lists.

See [stabilization progress](docs/stabilization.md) for completed work, remaining audit items and release checks. Real Google login, push delivery and Android release behavior still require staging/device verification.

The original MUNA interface is preserved. See [UI preservation notes](docs/design-system.md); current work focuses on security, correctness and performance, not redesign.

The web [admin workspace](docs/admin-workspace.md) connects operations, shop onboarding, catalogue management and storefront content through shared navigation and scoped workflows.

The web [vendor workspace](docs/vendor-workspace.md) connects the order queue, catalogue, Godown imports and shop settings with owner-scoped data and shared navigation.

The web [account workspace](docs/account-workspace.md) connects personal details, saved addresses, checkout state and account safety while preserving the customer interface.

The [Daily Market revival](docs/daily-market.md) connects nearby listings, posting, owner controls and buyer/seller chat on web and native, with shared authorization and retry-safe writes. The local batch still needs staging/device release checks.

## Deployment

The web deployment proxies API and Socket.IO polling requests to the backend. Native API configuration and the existing Play Store package/signing identity must be preserved when shipping an update. New unique indexes require a staging preflight for duplicate data. Previously exposed credentials must be rotated before deployment or publishing the repository history.
