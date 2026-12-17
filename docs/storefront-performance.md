# Storefront performance

## Search

Run `node backend/scripts/benchmarkSearch.js` with a local mongod available. This starts a temporary replica set with 10,000 approved products, one global category and 100 open shops. Each case warms up once and reports the median of three controller calls. The results exclude network and rendering time.

| Query | Matches | Baseline at 1ff6c22 | Revised |
| --- | ---: | ---: | ---: |
| Milk | 100 | 2,829 ms | 33 ms |
| No match | 0 | 2,836 ms | 25 ms |
| Rice | 9,900 | HTTP 503 | 72 ms |
| Grocery | 10,000 | Unmeasured | 81 ms |

Matching is still case-insensitive literal substring search. It can scan the product collection. The main saving comes from filtering before joins and looking up details only for the returned page. Matching private categories are paired with their shop. Large directories fall back to joins, and hex-only queries resolve labels before counting to avoid matching string IDs in place of category names. Concurrent shop edits can change eligibility between directory and product reads. The final shop lookup rechecks visibility.

## Catalogue

Use `GET /api/products/:shopId?paginated=true`. The unfiltered first page includes full category counts. Send the returned opaque `nextCursor` with the same filters for more items, stopping at null. The optional parameters are `limit` (1–24), `category` (exact label), `q` (literal name or category substring), and `exclude` (product ID for related cards). Existing unpaged calls still receive arrays. Pages sort by stock then ID. Refresh the list to pick up stock changes that move an item before the current cursor.

## Rollout checks

1. Deploy the backend first. Verify the non-unique product index on shopId, approvalStatus, inStock descending and _id in the target database. Review query plans on shops with large catalogues.
2. Compare API latency and errors for popular, rare and empty searches with production traffic. Watch p50 and p95 separately. Confirm search results, shop eligibility, category counts, and subsequent pages.
3. Release the web and native clients. Test GPS granted, denied and delayed, manual location selection, repeat visits, add-to-cart from later pages and checkout on a real device. The web startup no longer waits on the timed splash. Location-dependent requests give GPS up to 150 ms before using the unlocated fallback. Slow GPS can still trigger a second request.
