import VendorFeedback from '../../components/shop/VendorFeedback';
import { Link, useOutletContext } from "react-router-dom";
import {
  ArrowRight,
  ClipboardList,
  Package,
  Warehouse,
  Settings,
} from "lucide-react";
import { money, orderLabels } from "../../utils/vendorWorkspace";
import { VendorError } from "../../components/vendor/VendorPrimitives";

export default function VendorHub() {
  const { shop, stats, statsQuery } = useOutletContext();
  if (statsQuery.isPending)
    return (
      <div className="vendor-state" role="status">
        Loading overview...
      </div>
    );
  if (statsQuery.isError)
    return (
      <VendorError
        error={statsQuery.error}
        onRetry={() => statsQuery.refetch()}
      />
    );
  return (
    <>
      <div className="vendor-metrics">
        <Link to="/vendor/orders">
          <span>Active orders</span>
          <strong>{stats.liveOrders}</strong>
        </Link>
        <Link
          to={"/vendor/orders?view=history&status=delivered&date=" + stats.date}
        >
          <span>Delivered value (today's orders)</span>
          <strong>{money(stats.todayRevenue)}</strong>
        </Link>
        <Link to="/vendor/catalog">
          <span>Catalogue items</span>
          <strong>{stats.totalProducts}</strong>
        </Link>
        <Link to="/vendor/catalog?status=out_of_stock">
          <span>Out of stock</span>
          <strong>{stats.catalog?.outOfStock ?? 0}</strong>
        </Link>
      </div>
      <section className="vendor-section">
        <h2>Order queue</h2>
        <div className="vendor-links">
          {["pending", "accepted", "preparing", "out_for_delivery"].map(
            (status) => (
              <Link key={status} to={"/vendor/orders?status=" + status}>
                <span>
                  {orderLabels[status]}
                  <span className="vendor-status">
                    {stats.orders?.[status] ?? 0}
                  </span>
                </span>
                <ArrowRight size={17} />
              </Link>
            ),
          )}
        </div>
      </section>
      <section className="vendor-section">
        <h2>Catalogue attention</h2>
        <div className="vendor-links">
          <Link to="/vendor/catalog?status=pending">
            <span>
              Awaiting approval{" "}
              <span className="vendor-status pending">
                {stats.catalog?.pending ?? 0}
              </span>
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/vendor/catalog?status=rejected">
            <span>
              Rejected items{" "}
              <span className="vendor-status rejected">
                {stats.catalog?.rejected ?? 0}
              </span>
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/vendor/catalog?status=hidden">
            <span>
              Hidden by platform{" "}
              <span className="vendor-status">
                {stats.catalog?.hidden ?? 0}
              </span>
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/vendor/import">
            <span>
              <Warehouse size={18} />
              Godown import
            </span>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>
      <section className="vendor-section">
        <h2>Shop operations</h2>
        <div className="vendor-links">
          <Link to="/vendor/orders?view=history">
            <span>
              <ClipboardList size={18} />
              Order history
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/vendor/catalog">
            <span>
              <Package size={18} />
              Products & categories
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/vendor/settings">
            <span>
              <Settings size={18} />
              Minimum order · ₹{shop.deliverySettings?.minOrderAmount ?? 0}
            </span>
            <ArrowRight size={17} />
          </Link>
          <Link to="/vendor/settings">
            <span>
              Opening hours ·{" "}
              {shop.autoSchedule?.enabled
                ? `${shop.autoSchedule.openTime} - ${shop.autoSchedule.closeTime}`
                : "Manual"}
            </span>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>
      <VendorFeedback shop={shop} inbox />
    </>
  );
}
