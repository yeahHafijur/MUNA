import { useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, Save } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { requestFirebaseNotificationPermission } from "../../firebase";
import {
  fetchVendorJSON,
  invalidateVendorWorkspace,
} from "../../utils/vendorWorkspace";

export default function VendorSettings() {
  const { shop } = useOutletContext();
  return <SettingsForm key={shop._id} shop={shop} />;
}

function SettingsForm({ shop }) {
  const client = useQueryClient();
  const { user } = useAuth();
  const [delivery, setDelivery] = useState({
    minOrderAmount: shop.deliverySettings?.minOrderAmount ?? 0,
    minimumCharge: shop.deliverySettings?.minimumCharge ?? 0,
    minimumDistance: shop.deliverySettings?.minimumDistance ?? 1,
    chargePerKm: shop.deliverySettings?.chargePerKm ?? 0,
    maxRange: shop.deliverySettings?.maxRange ?? 5,
  });
  const [schedule, setSchedule] = useState({
    enabled: shop.autoSchedule?.enabled ?? false,
    openTime: shop.autoSchedule?.openTime || "09:00",
    closeTime: shop.autoSchedule?.closeTime || "21:00",
    timezone: shop.autoSchedule?.timezone || "Asia/Kolkata",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [enabling, setEnabling] = useState(false);
  const [permission, setPermission] = useState(() =>
    "Notification" in window ? Notification.permission : "unsupported",
  );
  const submitting = useRef(false);
  const save = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    if (schedule.enabled && schedule.openTime === schedule.closeTime) {
      setError("Opening and closing times must differ");
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const updated = await fetchVendorJSON(`/api/shops/${shop._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliverySettings: Object.fromEntries(
            Object.entries(delivery).map(([key, value]) => [
              key,
              Number(value),
            ]),
          ),
          autoSchedule: schedule,
        }),
      });
      client.setQueryData(["my-shop", user._id], updated);
      await invalidateVendorWorkspace(client, "shop");
      toast.success("Shop settings saved");
    } catch (error) {
      setError(error.message);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };
  const enableNotifications = async () => {
    setEnabling(true);
    try {
      const fcmToken = await requestFirebaseNotificationPermission();
      setPermission(
        "Notification" in window ? Notification.permission : "unsupported",
      );
      if (!fcmToken)
        throw new Error(
          "Notifications are unavailable or blocked in browser settings",
        );
      await fetchVendorJSON("/api/auth/fcm-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fcmToken }),
      });
      toast.success("Order alerts connected");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setEnabling(false);
    }
  };
  return (
    <div className="vendor-settings-form">
      <form onSubmit={save}>
        <section className="vendor-section">
          <h2>Delivery rules</h2>
          <div className="vendor-form-row">
            {[
              ["minOrderAmount", "Minimum order amount (INR)", 0, ".01"],
              ["minimumCharge", "Base delivery charge (INR)", 0, ".01"],
              [
                "minimumDistance",
                "Distance covered by base charge (km)",
                0,
                ".1",
              ],
              ["chargePerKm", "Additional charge per km (INR)", 0, ".01"],
              ["maxRange", "Maximum delivery radius (km)", ".1", ".1"],
            ].map(([key, label, min, step]) => (
              <label className="vendor-field" key={key}>
                {label}
                <input
                  type="number"
                  required
                  min={min}
                  step={step}
                  max={100000}
                  value={delivery[key]}
                  onChange={(event) =>
                    setDelivery({ ...delivery, [key]: event.target.value })
                  }
                />
              </label>
            ))}
          </div>
        </section>
        <section className="vendor-section">
          <div className="vendor-section-heading">
            <h2>Opening hours</h2>
            <label className="vendor-switch">
              <input
                type="checkbox"
                checked={schedule.enabled}
                onChange={(event) =>
                  setSchedule({ ...schedule, enabled: event.target.checked })
                }
              />
              Automatic schedule
            </label>
          </div>
          <div className="vendor-form-row">
            <label className="vendor-field">
              Opens at
              <input
                type="time"
                required
                disabled={!schedule.enabled}
                value={schedule.openTime}
                onChange={(event) =>
                  setSchedule({ ...schedule, openTime: event.target.value })
                }
              />
            </label>
            <label className="vendor-field">
              Closes at
              <input
                type="time"
                required
                disabled={!schedule.enabled}
                value={schedule.closeTime}
                onChange={(event) =>
                  setSchedule({ ...schedule, closeTime: event.target.value })
                }
              />
            </label>
            <label className="vendor-field">
              Timezone
              <select disabled value={schedule.timezone}>
                <option value={schedule.timezone}>{schedule.timezone}</option>
              </select>
            </label>
          </div>
        </section>
        {error && (
          <p role="alert" className="vendor-notice">
            {error}
          </p>
        )}
        <div className="vendor-form-actions">
          <button className="vendor-button primary" disabled={saving}>
            <Save size={16} />
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>
      </form>
      <section className="vendor-section" style={{ marginTop: 24 }}>
        <div className="vendor-section-heading">
          <h2>Order notifications</h2>
          <span className="vendor-status">
            {permission === "granted"
              ? "Browser permission allowed"
              : permission === "denied"
                ? "Blocked in browser settings"
                : permission === "unsupported"
                  ? "Unsupported browser"
                  : "Not enabled"}
          </span>
        </div>
        <button
          className="vendor-button"
          disabled={enabling || permission === "unsupported"}
          onClick={enableNotifications}
        >
          <Bell size={17} />
          {enabling ? "Connecting..." : "Connect order alerts"}
        </button>
        <Link
          className="vendor-button"
          to="/notifications"
          style={{ marginLeft: 10 }}
        >
          Notification inbox
        </Link>
      </section>
      <section className="vendor-section">
        <h2>Shop details</h2>
        <div className="vendor-form">
          <div className="vendor-field">
            Shop name<span>{shop.name}</span>
          </div>
          <div className="vendor-field">
            Address<span>{shop.address}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
