export const vendorSections = [
  { path: "/vendor", label: "Overview", icon: "overview" },
  { path: "/vendor/orders", label: "Orders", icon: "orders" },
  { path: "/vendor/catalog", label: "Catalogue", icon: "catalog" },
  { path: "/vendor/import", label: "Godown import", icon: "import" },
  { path: "/vendor/settings", label: "Shop settings", icon: "settings" },
];

export const orderLabels = {
  pending: "Pending",
  accepted: "Accepted",
  preparing: "Preparing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
export const nextOrderStatus = {
  pending: "accepted",
  accepted: "preparing",
  preparing: "out_for_delivery",
  out_for_delivery: "delivered",
};
export const orderCommands = {
  accepted: "Accept order",
  preparing: "Start preparing",
  out_for_delivery: "Dispatch",
  delivered: "Verify delivery",
};

export function vendorToday(timezone = "Asia/Kolkata", date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function vendorPageNumber(value) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 && page <= 100000 ? page : 1;
}

export function vendorFilters(params, changes) {
  const next = new URLSearchParams(params);
  next.delete("page");
  for (const [key, value] of Object.entries(changes)) {
    if (value === "" || value == null || value === "all") next.delete(key);
    else next.set(key, String(value));
  }
  return next;
}

export async function fetchVendorJSON(url, options = {}) {
  const response = await fetch(url, { ...options, credentials: "include" });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an invalid response. Please retry.");
  }
  if (!response.ok) {
    const error = new Error(data.message || "Could not complete this request");
    error.status = response.status;
    throw error;
  }
  return data;
}

const affected = {
  orders: [
    "vendor-orders",
    "vendor-hub-stats",
    "liveOrderCount",
    "admin-live-orders",
    "admin-overview",
    "orders",
    "customer-orders",
  ],
  catalog: [
    "vendor-catalog",
    "vendor-hub-stats",
    "vendor-categories",
    "products",
    "product",
    "featured-products",
    "featured-carousel",
    "search",
    "pending-products",
    "admin-overview",
    "admin-catalog-products",
    "admin-catalog-categories",
  ],
  shop: [
    "my-shop",
    "vendor-hub-stats",
    "shops",
    "shop",
    "admin-shops",
    "admin-shop",
    "admin-overview",
  ],
};

export function invalidateVendorWorkspace(client, area) {
  return Promise.all(
    (affected[area] || []).map((key) =>
      client.invalidateQueries({ queryKey: [key] }),
    ),
  );
}

export function categoryName(value, categories = []) {
  const id = typeof value === "object" ? value?._id : value;
  return (
    categories.find((c) => c._id === id || c.name === id)?.name ||
    value?.name ||
    (typeof value === "string" ? value : "General")
  );
}

export const money = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
