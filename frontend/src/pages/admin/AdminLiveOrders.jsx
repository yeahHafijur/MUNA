import VendorOrderContact from '../../components/admin/VendorOrderContact';
import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, RefreshCw, ChevronDown, ChevronUp, Phone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
    adminToday,
    adminPageNumber,
    adminShopPath,
    fetchAdminJSON,
} from '../../utils/adminWorkspace';

const labels = {
    all: 'All statuses',
    active: 'Active orders',
    pending: 'Pending',
    accepted: 'Accepted',
    preparing: 'Preparing',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
};

export default function AdminLiveOrders() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const location = useLocation();
    const [expanded, setExpanded] = useState(null);
    const date = params.get('date') || adminToday();
    const status = params.get('status') || 'all';
    const shopId = params.get('shopId') || '';
    const search = params.get('q') || '';
    const page = adminPageNumber(params.get('page'));
    const live = params.get('live') !== '0';
    const update = (changes) =>
        setParams(
            (previous) => {
                const next = new URLSearchParams(previous);
                next.delete('page');
                for (const [key, value] of Object.entries(changes))
                    value ? next.set(key, value) : next.delete(key);
                return next;
            },
            { state: location.state },
        );
    const { data, isLoading, isError, refetch, isFetching } = useQuery({
        queryKey: [
            'admin-live-orders',
            user?._id,
            date,
            status,
            shopId,
            search,
            page,
        ],
        enabled: user?.role === 'super_admin',
        queryFn: ({ signal }) => {
            const query = new URLSearchParams({
                date,
                status,
                page: String(page),
                limit: '25',
                paginated: 'true',
            });
            if (shopId) query.set('shopId', shopId);
            if (search) query.set('search', search);
            return fetchAdminJSON('/api/orders/admin/all?' + query, { signal });
        },
        refetchInterval: live ? 10000 : false,
    });
    const orders = data?.orders || [];
    const pagination = data?.pagination;
    const summary = data?.summary;
    return (
        <div className="admin-page">
            <div className="admin-toolbar">
                <h1 className="text-lg font-extrabold mr-auto">Orders</h1>
                <label>
                    <input
                        type="checkbox"
                        checked={live}
                        onChange={(event) =>
                            update({ live: event.target.checked ? '' : '0' })
                        }
                    />
                    Auto refresh
                </label>
                <button
                    className="admin-icon-button"
                    aria-label="Refresh orders"
                    title="Refresh orders"
                    onClick={() => refetch()}
                    disabled={isFetching}
                >
                    <RefreshCw
                        size={17}
                        className={isFetching ? 'animate-spin' : ''}
                    />
                </button>
            </div>
            <div className="admin-toolbar">
                <label>
                    Date
                    <input
                        type="date"
                        aria-label="Order date"
                        disabled={date === 'all'}
                        value={date === 'all' ? '' : date}
                        onChange={(event) =>
                            update({ date: event.target.value || adminToday() })
                        }
                    />
                </label>
                <label>
                    <input
                        type="checkbox"
                        checked={date === 'all'}
                        onChange={(event) =>
                            update({
                                date: event.target.checked
                                    ? 'all'
                                    : adminToday(),
                            })
                        }
                    />
                    All dates
                </label>
                <label>
                    <span className="sr-only">Order status</span>
                    <select
                        aria-label="Order status"
                        value={status}
                        onChange={(event) =>
                            update({ status: event.target.value })
                        }
                    >
                        {Object.entries(labels).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </label>
                {shopId && (
                    <button
                        className="admin-button"
                        onClick={() => update({ shopId: '' })}
                    >
                        All shops
                    </button>
                )}
                <form
                    className="flex gap-2 admin-search-field"
                    onSubmit={(event) => {
                        event.preventDefault();
                        update({
                            q: new FormData(event.currentTarget)
                                .get('search')
                                .trim(),
                        });
                    }}
                >
                    <input
                        key={search}
                        name="search"
                        aria-label="Search orders"
                        defaultValue={search}
                        placeholder="Order ID, customer or shop"
                        maxLength={100}
                    />
                    <button
                        className="admin-icon-button"
                        title="Search orders"
                        aria-label="Search orders"
                    >
                        <Search size={17} />
                    </button>
                </form>
            </div>
            <div className="admin-content">
                {summary && (
                    <div
                        className="flex gap-4 flex-wrap text-xs text-slate-500 mb-4"
                        aria-label="Order totals"
                    >
                        <span>{summary.total} total</span>
                        <span>{summary.pending} pending</span>
                        <span>{summary.active} active</span>
                        <span>{summary.delivered} delivered</span>
                    </div>
                )}
                {isError ? (
                    <div role="alert" className="admin-empty">
                        <p>Could not load orders.</p>
                        <button
                            className="admin-button"
                            onClick={() => refetch()}
                        >
                            Try again
                        </button>
                    </div>
                ) : isLoading ? (
                    <div className="admin-empty" role="status">
                        Loading orders...
                    </div>
                ) : !orders.length ? (
                    <div className="admin-empty">
                        <p>No orders match these filters.</p>
                        <button
                            className="admin-button"
                            onClick={() => setParams({ date: adminToday() })}
                        >
                            Reset filters
                        </button>
                    </div>
                ) : (
                    orders.map((order) => {
                        const id = order.shopId?._id;
                        const isExpanded = expanded === order._id;
                        return (
                            <article
                                key={order._id}
                                className="admin-order-row"
                            >
                                <div>
                                    <small>
                                        #{order._id.slice(-6).toUpperCase()} /{' '}
                                        {new Date(
                                            order.createdAt,
                                        ).toLocaleString('en-IN', {
                                            timeZone: 'Asia/Kolkata',
                                            day: 'numeric',
                                            month: 'short',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                        })}
                                    </small>
                                    <strong>
                                        {order.shopId?.name ||
                                            'Shop unavailable'}
                                    </strong>
                                    <VendorOrderContact order={order} />
                                    <div className="admin-order-actions">
                                        {id && (
                                            <>
                                                <Link
                                                    to={adminShopPath(
                                                        id,
                                                        'profile',
                                                    )}
                                                >
                                                    Shop details
                                                </Link>
                                                <Link to={adminShopPath(id)}>
                                                    Catalogue
                                                </Link>
                                            </>
                                        )}
                                        <button
                                            aria-expanded={isExpanded}
                                            onClick={() =>
                                                setExpanded(
                                                    isExpanded
                                                        ? null
                                                        : order._id,
                                                )
                                            }
                                        >
                                            Items{' '}
                                            {isExpanded ? (
                                                <ChevronUp
                                                    size={13}
                                                    className="inline"
                                                />
                                            ) : (
                                                <ChevronDown
                                                    size={13}
                                                    className="inline"
                                                />
                                            )}
                                        </button>
                                    </div>
                                </div>
                                <div className="admin-order-customer">
                                    <strong>
                                        {order.customerId?.name ||
                                            'Customer unavailable'}
                                    </strong>
                                    <small>
                                        {order.customerId?.phone ||
                                            order.customerPhone ||
                                            'No phone'}
                                    </small>
                                    {(order.customerId?.phone ||
                                        order.customerPhone) && (
                                        <a
                                            className="admin-order-actions"
                                            href={
                                                'tel:' +
                                                (order.customerId?.phone ||
                                                    order.customerPhone)
                                            }
                                        >
                                            <Phone size={13} />
                                            Call customer
                                        </a>
                                    )}
                                </div>
                                <div className="text-right">
                                    <span
                                        className={
                                            'admin-status' +
                                            (order.status === 'cancelled' ||
                                            order.status === 'pending'
                                                ? ' inactive'
                                                : '')
                                        }
                                    >
                                        {labels[order.status] || order.status}
                                    </span>
                                    <p className="mt-2 font-extrabold">
                                        {'\u20b9'}
                                        {Number(
                                            order.totalAmount,
                                        ).toLocaleString('en-IN')}
                                    </p>
                                </div>
                                {isExpanded && (
                                    <div className="admin-order-details">
                                        <ul>
                                            {order.items.map((item, index) => (
                                                <li key={index}>
                                                    <span>
                                                        {item.quantity} x{' '}
                                                        {item.name}
                                                    </span>
                                                    <strong>
                                                        {'\u20b9'}
                                                        {(
                                                            item.price *
                                                            item.quantity
                                                        ).toFixed(2)}
                                                    </strong>
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="text-slate-500 mt-3">
                                            {order.deliveryLocation?.address}
                                        </p>
                                        {order.instructions && (
                                            <p className="mt-2">
                                                {order.instructions}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </article>
                        );
                    })
                )}
                {pagination?.pages > 1 && (
                    <nav className="admin-pagination" aria-label="Order pages">
                        <button
                            className="admin-button"
                            disabled={page <= 1 || isFetching}
                            onClick={() => update({ page: String(page - 1) })}
                        >
                            Previous
                        </button>
                        <span>
                            Page {page} of {pagination.pages}
                        </span>
                        <button
                            className="admin-button"
                            disabled={page >= pagination.pages || isFetching}
                            onClick={() => update({ page: String(page + 1) })}
                        >
                            Next
                        </button>
                    </nav>
                )}
            </div>
        </div>
    );
}
