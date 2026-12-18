import VendorOrderContact from '../../components/admin/VendorOrderContact';
import { Link } from 'react-router-dom';
import {
    Store,
    Package,
    UsersRound,
    ClipboardCheck,
    Plus,
    Warehouse,
    Images,
    Settings,
    RefreshCw,
} from 'lucide-react';
import { useAdminOverview } from '../../hooks/useAdminOverview';
import { adminShopPath } from '../../utils/adminWorkspace';

export default function AdminHub() {
    const { data, isLoading, isError, refetch } = useAdminOverview();
    const metrics = [
        {
            label: 'Active orders',
            value: data?.orders.active,
            detail: 'Across all dates',
            to: '/admin/live-orders?date=all&status=active',
            icon: Package,
        },
        {
            label: 'Vendor requests',
            value: data?.requests.awaitingReview,
            detail: 'Pending or contacted',
            to: '/admin/vendor-requests?status=review',
            icon: UsersRound,
        },
        {
            label: 'Product approvals',
            value: data?.catalog.pendingProducts,
            detail: 'Waiting for review',
            to: '/admin/approvals',
            icon: ClipboardCheck,
        },
        {
            label: 'Shops',
            value: data?.shops.total,
            detail: data
                ? data.shops.open +
                  ' open / ' +
                  data.shops.inactive +
                  ' inactive'
                : 'Shop directory',
            to: '/admin/shops',
            icon: Store,
        },
    ];
    return (
        <div className="admin-page">
            <div className="admin-content">
                <div className="admin-page-heading">
                    <div>
                        <h1>Overview</h1>
                        <p>
                            {data
                                ? data.date + ' / Assam time'
                                : 'Marketplace operations'}
                        </p>
                    </div>
                    <Link className="admin-button primary" to="/admin/onboard">
                        <Plus size={16} />
                        Add vendor
                    </Link>
                </div>
                {isError && (
                    <div className="admin-empty" role="alert">
                        <p>Could not load the admin overview.</p>
                        <button
                            className="admin-button"
                            onClick={() => refetch()}
                        >
                            <RefreshCw size={16} />
                            Try again
                        </button>
                    </div>
                )}
                <div className="admin-metrics" aria-busy={isLoading}>
                    {metrics.map(({ label, value, detail, to, icon: Icon }) => (
                        <Link key={label} to={to}>
                            <span>
                                <Icon size={17} className="inline mr-2" />
                                {label}
                            </span>
                            <strong>
                                {isError || value === undefined ? '--' : value}
                            </strong>
                            <small>{detail}</small>
                        </Link>
                    ))}
                </div>
                {!isError && !isLoading && data && (
                    <>
                        {data.orders.recent?.length > 0 && (
                            <section className="admin-reminders">
                                <div className="admin-section-title">
                                    <h2>Recent active orders</h2>
                                    <Link to="/admin/live-orders?date=all&status=active">View all active orders</Link>
                                </div>
                                {data.orders.recent.map(order => (
                                    <article key={order._id}>
                                        <div>
                                            <strong>{order.shopId?.name || 'Shop unavailable'}</strong>
                                            <small>
                                                #{order._id.slice(-6).toUpperCase()} · {order.status.replaceAll('_', ' ')} ·{' '}
                                                {new Date(order.createdAt).toLocaleString('en-IN', {
                                                    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short',
                                                    hour: '2-digit', minute: '2-digit',
                                                })}
                                            </small>
                                        </div>
                                        <VendorOrderContact order={order} />
                                    </article>
                                ))}
                                <p>Review the message in WhatsApp and tap Send to notify the vendor.</p>
                            </section>
                        )}
                        <div className="admin-queue-grid">
                            <section>
                                <div className="admin-section-title">
                                    <h2>Vendor review queue</h2>
                                    <Link to="/admin/vendor-requests?status=review">
                                        View requests
                                    </Link>
                                </div>
                                <div className="admin-queue-list">
                                    {data.reviewQueue.length ? (
                                        data.reviewQueue.map((request) => (
                                            <Link
                                                key={request._id}
                                                to={
                                                    '/admin/vendor-requests?requestId=' +
                                                    request._id +
                                                    '&status=review'
                                                }
                                            >
                                                <UsersRound size={20} />
                                                <span>
                                                    <strong>
                                                        {request.shopName}
                                                    </strong>
                                                    <small>
                                                        {request.name} /{' '}
                                                        {request.status}
                                                    </small>
                                                </span>
                                                <span className="admin-status inactive">
                                                    Review
                                                </span>
                                            </Link>
                                        ))
                                    ) : (
                                        <p>
                                            No vendor requests awaiting review.
                                        </p>
                                    )}
                                </div>
                            </section>
                            <section>
                                <div className="admin-section-title">
                                    <h2>Product review queue</h2>
                                    <Link to="/admin/approvals">
                                        View approvals
                                    </Link>
                                </div>
                                <div className="admin-queue-list">
                                    {data.productQueue.length ? (
                                        data.productQueue.map((product) => (
                                            <Link
                                                key={product._id}
                                                to={
                                                    (product.shopId?._id
                                                        ? adminShopPath(
                                                              product.shopId
                                                                  ._id,
                                                              'approvals',
                                                          ) + '&'
                                                        : '/admin/approvals?') +
                                                    'productId=' +
                                                    product._id
                                                }
                                            >
                                                <ClipboardCheck size={20} />
                                                <span>
                                                    <strong>
                                                        {product.name}
                                                    </strong>
                                                    <small>
                                                        {product.shopId?.name ||
                                                            'Shop unavailable'}
                                                    </small>
                                                </span>
                                                <span className="admin-status inactive">
                                                    Review
                                                </span>
                                            </Link>
                                        ))
                                    ) : (
                                        <p>No products awaiting approval.</p>
                                    )}
                                </div>
                            </section>
                        </div>
                        <p className="text-sm text-slate-500 mt-6">
                            {data.orders.today} orders placed today /{' '}
                            {data.catalog.masterProducts} approved Godown
                            products
                        </p>
                    </>
                )}
                {isLoading && (
                    <div className="admin-empty" role="status">
                        Loading operations...
                    </div>
                )}
                <div className="admin-overview-links">
                    <Link className="admin-button" to="/admin/godown">
                        <Warehouse size={16} />
                        Master Godown
                    </Link>
                    <Link className="admin-button" to="/admin/banners">
                        <Images size={16} />
                        Banners
                    </Link>
                    <Link className="admin-button" to="/admin/settings">
                        <Settings size={16} />
                        Storefront settings
                    </Link>
                </div>
            </div>
        </div>
    );
}
