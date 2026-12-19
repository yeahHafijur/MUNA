import { useState, useRef } from "react";
import { useSearchParams, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Phone, MapPin, Share2, RefreshCw } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../../components/ui/Modal";
import {
  VendorError,
  VendorEmpty,
  VendorPagination,
} from "../../components/vendor/VendorPrimitives";
import {
  fetchVendorJSON,
  invalidateVendorWorkspace,
  vendorPageNumber,
  vendorToday,
  vendorFilters,
  orderLabels,
  nextOrderStatus,
  orderCommands,
  money,
} from "../../utils/vendorWorkspace";

function shareOrder(order) {
  const location = order.deliveryLocation;
  const map =
    location?.lat != null && location?.lng != null
      ? `https://www.google.com/maps/search/?api=1&query=${location.lat},${location.lng}`
      : "";
  const text = [
    `Order #${order._id.slice(-6).toUpperCase()}`,
    (order.recipient?.name || order.customerId?.name),
    (order.recipient?.phone || order.customerId?.phone),
    location?.address,
    map,
    ...order.items.map(
      (i) => `${i.quantity} x ${i.name}: ${money(i.price * i.quantity)}`,
    ),
    order.instructions,
    `Cash on delivery: ${money(order.totalAmount)}`,
  ]
    .filter(Boolean)
    .join("\n");
  window.open(
    "https://wa.me/?text=" + encodeURIComponent(text),
    "_blank",
    "noopener,noreferrer",
  );
}

export default function VendorOrders() {
  const { shop, stats } = useOutletContext();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const [confirmation, setConfirmation] = useState(null);
  const [pin, setPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const submitting = useRef(false);
  const history = params.get("view") === "history";
  const available = history
    ? ["history", "delivered", "cancelled"]
    : ["active", "pending", "accepted", "preparing", "out_for_delivery"];
  const selected = params.get("status");
  const status = available.includes(selected) ? selected : available[0];
  const page = vendorPageNumber(params.get("page"));
  const date = history
    ? params.get("date") || vendorToday(shop.autoSchedule?.timezone)
    : "";
  const search = (params.get("q") || "").slice(0, 100);
  const query = new URLSearchParams({ status, page, limit: 20 });
  if (date && date !== "all") query.set("date", date);
  if (search) query.set("search", search);
  const ordersQuery = useQuery({
    queryKey: ["vendor-orders", shop._id, query.toString()],
    queryFn: ({ signal }) =>
      fetchVendorJSON("/api/orders/vendor?" + query, { signal }),
    staleTime: 5000,
    refetchInterval: history ? false : 20000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
  });
  const update = (changes) => setParams(vendorFilters(params, changes));
  const changeView = (view) => update({ view, status: "", date: "", q: "" });
  const confirm = (order, status) => {
    setConfirmation({ order, status });
    setPin("");
    setActionError("");
  };
  const closeConfirmation = () => {
    if (!submitting.current) setConfirmation(null);
  };
  const save = async (event) => {
    event.preventDefault();
    if (!confirmation || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setActionError("");
    try {
      await fetchVendorJSON(`/api/orders/${confirmation.order._id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: confirmation.status,
          ...(confirmation.status === "delivered" ? { deliveryOtp: pin } : {}),
        }),
      });
      setConfirmation(null);
      toast.success("Order updated");
    } catch (error) {
      setActionError(error.message);
    } finally {
      await invalidateVendorWorkspace(client, "orders");
      submitting.current = false;
      setSaving(false);
    }
  };
  const formatDate = (value) =>
    new Intl.DateTimeFormat("en-IN", {
      timeZone: shop.autoSchedule?.timezone || "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  return (
    <>
      <div className="vendor-segments" role="tablist" aria-label="Order view">
        <button
          role="tab"
          aria-selected={!history}
          onClick={() => changeView("")}
        >
          Active orders <small>{stats?.liveOrders ?? "-"}</small>
        </button>
        <button
          role="tab"
          aria-selected={history}
          onClick={() => changeView("history")}
        >
          History
        </button>
      </div>
      <form
        className="vendor-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          update({ q: data.get("q") });
        }}
      >
        <label className="vendor-search" key={search}>
          Search
          <div>
            <Search size={17} />
            <input
              name="q"
              aria-label="Search orders"
              defaultValue={search}
              maxLength={100}
              placeholder="Buyer, recipient, phone or order ID"
            />
          </div>
        </label>
        <label className="vendor-field">
          Status
          <select
            aria-label="Order status"
            value={status}
            onChange={(event) => update({ status: event.target.value })}
          >
            {available.map((value) => (
              <option key={value} value={value}>
                {orderLabels[value] || (history ? "All history" : "All active")}
              </option>
            ))}
          </select>
        </label>
        {history && (
          <label className="vendor-field">
            Date
            <input
              type="date"
              aria-label="Order date"
              value={date === "all" ? "" : date}
              onChange={(event) =>
                update({ date: event.target.value || "all" })
              }
            />
          </label>
        )}
        <button className="vendor-button" type="submit">
          <Search size={16} />
          Search
        </button>
        {history && (
          <button
            className="vendor-button"
            type="button"
            onClick={() => update({ date: date === "all" ? "" : "all" })}
          >
            {date === "all" ? "Today" : "All dates"}
          </button>
        )}
        <button
          type="button"
          className="vendor-icon"
          title="Refresh orders"
          aria-label="Refresh orders"
          disabled={ordersQuery.isFetching}
          onClick={() => ordersQuery.refetch()}
        >
          <RefreshCw size={17} />
        </button>
      </form>
      {ordersQuery.isPending ? (
        <div className="vendor-state" role="status">
          Loading orders...
        </div>
      ) : ordersQuery.isError ? (
        <VendorError
          error={ordersQuery.error}
          onRetry={() => ordersQuery.refetch()}
        />
      ) : (
        <>
          {!ordersQuery.data.orders.length && (
            <VendorEmpty
              title={
                page > 1
                  ? "No orders on this page"
                  : history
                    ? "No orders match these filters"
                    : "No active orders match these filters"
              }
            >
              {page > 1 && (
                <button
                  className="vendor-button"
                  onClick={() => update({ page: 1 })}
                >
                  First page
                </button>
              )}
            </VendorEmpty>
          )}
          <div className="vendor-orders">
            {ordersQuery.data.orders.map((order) => (
              <article className="vendor-order" key={order._id}>
                <div className="vendor-order-header">
                  <div>
                    <h3>#{order._id.slice(-6).toUpperCase()}</h3>
                    <span className={"vendor-status " + order.status}>
                      {orderLabels[order.status]}
                    </span>
                  </div>
                  <time dateTime={order.createdAt}>
                    {formatDate(order.createdAt)}
                  </time>
                </div>
                <div className="vendor-order-body">
                  <div>
                    <ul>
                      {order.items.map((item, index) => (
                        <li key={item._id || index}>
                          <span>
                            {item.quantity} × {item.name}
                          </span>
                          <span>{money(item.price * item.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    <p style={{ marginTop: 10 }}>
                      Delivery: {money(order.deliveryFee)}
                    </p>
                  </div>
                  <div className="vendor-order-customer">
                    <strong>{order.recipient ? 'Deliver to ' + order.recipient.name : order.customerId?.name || 'Customer'}</strong>
                    {order.recipient && <p>{order.recipient.phone} · Ordered by {order.customerId?.name || 'Customer'}</p>}
                    <p>
                      {order.deliveryLocation?.address || "Address unavailable"}
                    </p>
                    {order.instructions && (
                      <p>
                        <strong>Instructions:</strong> {order.instructions}
                      </p>
                    )}
                    <div>
                      {(order.recipient?.phone || order.customerId?.phone) && (
                        <a
                          className="vendor-button"
                          href={"tel:" + (order.recipient?.phone || order.customerId.phone)}
                        >
                          <Phone size={15} />
                          {order.recipient ? "Call recipient" : "Call customer"}
                        </a>
                      )}
                      {order.deliveryLocation?.lat != null &&
                        order.deliveryLocation?.lng != null && (
                          <a
                            className="vendor-button"
                            href={`https://www.google.com/maps/search/?api=1&query=${order.deliveryLocation.lat},${order.deliveryLocation.lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <MapPin size={15} />
                            Map
                          </a>
                        )}
                      <button
                        className="vendor-icon"
                        title="Share delivery details on WhatsApp"
                        aria-label="Share delivery details on WhatsApp"
                        onClick={() => shareOrder(order)}
                      >
                        <Share2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
                <div className="vendor-order-footer">
                  <span className="vendor-order-total">
                    COD {money(order.totalAmount)}
                  </span>
                  <div>
                    {["pending", "accepted", "preparing"].includes(
                      order.status,
                    ) && (
                      <button
                        className="vendor-button danger"
                        disabled={saving}
                        onClick={() => confirm(order, "cancelled")}
                      >
                        Cancel order
                      </button>
                    )}
                    {nextOrderStatus[order.status] && (
                      <button
                        className="vendor-button primary"
                        disabled={saving}
                        onClick={() =>
                          confirm(order, nextOrderStatus[order.status])
                        }
                      >
                        {orderCommands[nextOrderStatus[order.status]]}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
          <VendorPagination
            pagination={ordersQuery.data.pagination}
            busy={ordersQuery.isFetching}
            onPage={(page) => update({ page })}
          />
        </>
      )}
      <Modal
        isOpen={!!confirmation}
        onClose={closeConfirmation}
        title={
          confirmation?.status === "cancelled"
            ? "Cancel order?"
            : orderCommands[confirmation?.status] || "Update order"
        }
      >
        <form className="vendor-form" onSubmit={save}>
          <p>
            Order #{confirmation?.order._id.slice(-6).toUpperCase()} ·{" "}
            {confirmation?.order.recipient?.name || confirmation?.order.customerId?.name || "Customer"}
          </p>
          {confirmation?.status === "delivered" && (
            <label className="vendor-field">
              Customer delivery PIN
              <input
                aria-label="Customer delivery PIN"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                value={pin}
                onChange={(event) =>
                  setPin(event.target.value.replace(/\D/g, ""))
                }
              />
            </label>
          )}
          {actionError && (
            <p role="alert" className="vendor-notice">
              {actionError}
            </p>
          )}
          <div className="vendor-form-actions">
            <button
              type="button"
              className="vendor-button"
              disabled={saving}
              onClick={closeConfirmation}
            >
              Back
            </button>
            <button
              className={
                "vendor-button " +
                (confirmation?.status === "cancelled" ? "danger" : "primary")
              }
              disabled={saving}
            >
              {saving ? "Updating..." : "Confirm"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
