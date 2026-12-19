import { useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  Warehouse,
  Settings,
  Menu,
  RefreshCw,
  LogOut,
  ExternalLink,
  Store,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { useVendorShop, useVendorStats } from "../../hooks/useVendorShop";
import { useVendorOrderSound } from "../../hooks/useVendorOrderSound";
import {
  vendorSections,
  fetchVendorJSON,
  invalidateVendorWorkspace,
} from "../../utils/vendorWorkspace";
import Modal from "../ui/Modal";
import { VendorError } from "./VendorPrimitives";
import "./vendor.css";

const icons = {
  overview: LayoutDashboard,
  orders: ClipboardList,
  catalog: Package,
  import: Warehouse,
  settings: Settings,
};

function VendorNavigation({ stats, onNavigate }) {
  return (
    <nav aria-label="Vendor sections" className="vendor-navigation">
      {vendorSections.map((section) => {
        const Icon = icons[section.icon];
        return (
          <NavLink
            key={section.path}
            to={section.path}
            end
            onClick={onNavigate}
          >
            <Icon size={18} />
            <span>{section.label}</span>
            {section.icon === "orders" && stats?.liveOrders > 0 && (
              <small>{stats.liveOrders > 99 ? "99+" : stats.liveOrders}</small>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}

function AuthorizedWorkspace() {
  const { user, logout } = useAuth();
  const shopQuery = useVendorShop();
  const shop = shopQuery.data;
  const statsQuery = useVendorStats(!!shop);
  const sound = useVendorOrderSound(statsQuery.isError ? 0 : statsQuery.data?.orders?.pending);
  const client = useQueryClient();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const page = vendorSections.find((section) => section.path === pathname);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all(
        ["shop", "orders", "catalog"].map((area) =>
          invalidateVendorWorkspace(client, area),
        ),
      );
    } finally {
      setRefreshing(false);
    }
  };
  const toggleShop = async () => {
    if (!shop || switching) return;
    setSwitching(true);
    try {
      const updated = await fetchVendorJSON(`/api/shops/${shop._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOpen: !shop.isOpen }),
      });
      client.setQueryData(["my-shop", user._id], updated);
      await invalidateVendorWorkspace(client, "shop");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSwitching(false);
    }
  };
  const signOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  };
  const footer = (
    <div className="vendor-sidebar-footer">
      <Link to="/">
        <ExternalLink size={17} />
        Customer app
      </Link>
      <Link to="/profile">
        <Store size={17} />
        My account
      </Link>
      <button disabled={signingOut} onClick={signOut}>
        <LogOut size={17} />
        Sign out
      </button>
    </div>
  );
  return (
    <div className="vendor-workspace">
      <aside className="vendor-sidebar">
        <Link className="vendor-brand" to="/vendor">
          <img src="/muna-logo-new.png" alt="MUNA" />
          <span>Vendor workspace</span>
        </Link>
        <VendorNavigation stats={statsQuery.data} />
        {footer}
      </aside>
      <div className="vendor-main">
        <header className="vendor-topbar">
          <button
            className="vendor-icon vendor-mobile-menu"
            title="Open vendor menu"
            aria-label="Open vendor menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="vendor-heading">
            <span>MUNA / Vendor</span>
            <h1>{page?.label || "Vendor workspace"}</h1>
          </div>
          <button
            className="vendor-icon"
            title={
              sound.enabled
                ? "Mute incoming order sound"
                : "Enable incoming order sound"
            }
            aria-label={
              sound.enabled
                ? "Mute incoming order sound"
                : "Enable incoming order sound"
            }
            aria-pressed={sound.enabled}
            onClick={() =>
              sound.toggle().catch((error) => toast.error(error.message))
            }
          >
            {sound.enabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button
            className="vendor-icon"
            title="Refresh workspace"
            aria-label="Refresh workspace"
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
          </button>
        </header>
        {shop && (
          <div className="vendor-shopbar">
            <div>
              {shop.image && <img src={shop.image} alt="" />}
              <strong>{shop.name}</strong>
              {shop.isActive === false && (
                <span className="vendor-status cancelled">Suspended</span>
              )}
              {shop.autoSchedule?.enabled && (
                <Link to="/vendor/settings">Scheduled hours</Link>
              )}
            </div>
            <label className="vendor-switch">
              <input
                type="checkbox"
                checked={!!shop.isOpen}
                disabled={
                  switching || !shop.isActive || shop.autoSchedule?.enabled
                }
                onChange={toggleShop}
              />
              <span>{shop.isOpen ? "Shop open" : "Shop closed"}</span>
            </label>
          </div>
        )}
        <main className="vendor-content">
          {shopQuery.isPending ? (
            <div className="vendor-state" role="status">
              Loading shop...
            </div>
          ) : shopQuery.isError ? (
            <VendorError
              error={shopQuery.error}
              onRetry={() => shopQuery.refetch()}
            />
          ) : (
            <>
              <div hidden={shop.isActive !== false} className="vendor-notice">
                Your shop is suspended. Contact MUNA support to restore
                storefront access.
              </div>
              <Outlet
                context={{ shop, stats: statsQuery.data, statsQuery, refresh }}
              />
            </>
          )}
        </main>
      </div>
      <Modal
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Vendor workspace"
      >
        <div className="vendor-workspace vendor-menu-dialog">
          <VendorNavigation
            stats={statsQuery.data}
            onNavigate={() => setMenuOpen(false)}
          />
          {footer}
        </div>
      </Modal>
    </div>
  );
}

export default function VendorLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "vendor")
    return (
      <Navigate to={user.role === "super_admin" ? "/admin" : "/"} replace />
    );
  return <AuthorizedWorkspace />;
}
