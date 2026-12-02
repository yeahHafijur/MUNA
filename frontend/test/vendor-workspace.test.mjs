import test from "node:test";
import assert from "node:assert/strict";
import {
  vendorSections,
  vendorToday,
  vendorPageNumber,
  vendorFilters,
  nextOrderStatus,
  fetchVendorJSON,
  invalidateVendorWorkspace,
  categoryName,
} from "../src/utils/vendorWorkspace.js";
import { shouldPersistQuery } from "../src/utils/queryClient.js";

test("vendor navigation has five canonical destinations without duplicate import screens", () => {
  assert.deepEqual(
    vendorSections.map((item) => item.path),
    [
      "/vendor",
      "/vendor/orders",
      "/vendor/catalog",
      "/vendor/import",
      "/vendor/settings",
    ],
  );
});
test("vendor filters reset page, retain relevant state and permit explicit pagination", () => {
  const filters = vendorFilters(
    new URLSearchParams("view=history&date=2026-12-02&page=3"),
    { q: "Milk" },
  );
  assert.equal(filters.get("page"), null);
  assert.equal(filters.get("view"), "history");
  assert.equal(filters.get("date"), "2026-12-02");
  assert.equal(vendorFilters(filters, { page: 4 }).get("page"), "4");
});
test("vendor dates use the shop timezone, not UTC day boundaries", () => {
  assert.equal(
    vendorToday("Asia/Kolkata", new Date("2026-12-02T20:00:00Z")),
    "2026-12-03",
  );
  for (const value of ["NaN", "Infinity", "1.5", "-1", "9999999999999"])
    assert.equal(vendorPageNumber(value), 1);
});
test("vendor transitions require delivery verification and never skip preparation", () => {
  assert.equal(nextOrderStatus.pending, "accepted");
  assert.equal(nextOrderStatus.accepted, "preparing");
  assert.equal(nextOrderStatus.out_for_delivery, "delivered");
  assert.equal(nextOrderStatus.delivered, undefined);
});
test("vendor cache invalidation connects orders, overview and public inventory without private persistence", async () => {
  const keys = [];
  await invalidateVendorWorkspace(
    { invalidateQueries: ({ queryKey }) => keys.push(queryKey[0]) },
    "catalog",
  );
  for (const key of [
    "vendor-catalog",
    "vendor-hub-stats",
    "products",
    "pending-products",
  ])
    assert.ok(keys.includes(key));
  for (const key of [
    "vendor-catalog",
    "vendor-orders",
    "my-shop",
    "vendor-hub-stats",
    "vendor-godown",
  ])
    assert.equal(
      shouldPersistQuery({ queryKey: [key], state: { status: "success" } }),
      false,
    );
});
test("vendor API requests include cookies and expose failed writes instead of false success", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.credentials, "include");
    return {
      ok: false,
      status: 409,
      json: async () => ({ message: "Order changed on another device" }),
    };
  });
  await assert.rejects(
    fetchVendorJSON("/api/orders/test/status", { method: "PUT" }),
    (error) => error.status === 409 && error.message.includes("another device"),
  );
});
test("vendor category display handles populated, string-id and legacy-name values", () => {
  const categories = [{ _id: "category-id", name: "Dairy" }];
  assert.equal(categoryName("category-id", categories), "Dairy");
  assert.equal(categoryName({ _id: "category-id" }, categories), "Dairy");
  assert.equal(categoryName("Legacy", categories), "Legacy");
});
