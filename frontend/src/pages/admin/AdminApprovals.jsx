import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X, Warehouse } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../../context/AuthContext';
import {
    adminShopPath,
    fetchAdminJSON,
    invalidateAdminWorkspace,
} from '../../utils/adminWorkspace';
import Modal from '../../components/ui/Modal';
import { optimizeImage } from '../../utils/imageUtils';

export default function AdminApprovals() {
    const { user } = useAuth();
    const client = useQueryClient();
    const [params, setParams] = useSearchParams();
    const location = useLocation();
    const [action, setAction] = useState(null);
    const [busy, setBusy] = useState(false);
    const shopId = params.get('shopId');
    const productId = params.get('productId');
    const search = params.get('q') || '';
    const {
        data = [],
        isLoading,
        isError,
        refetch,
    } = useQuery({
        queryKey: ['pending-products', user?._id],
        enabled: user?.role === 'super_admin',
        queryFn: ({ signal }) =>
            fetchAdminJSON('/api/admin/catalog/products/pending', { signal }),
    });
    const products = (Array.isArray(data) ? data : []).filter(
        (item) =>
            (!shopId || (item.shopId?._id || item.shopId) === shopId) &&
            (!productId || item._id === productId) &&
            (!search ||
                (item.name + ' ' + (item.shopId?.name || ''))
                    .toLowerCase()
                    .includes(search.toLowerCase())),
    );
    const confirm = async () => {
        if (busy) return;
        setBusy(true);
        try {
            await fetchAdminJSON(
                '/api/admin/catalog/products/' +
                    action.item._id +
                    '/' +
                    action.type,
                { method: 'PUT' },
            );
            await invalidateAdminWorkspace(client, ['catalog', 'godown']);
            toast.success(
                action.type === 'approve'
                    ? 'Product approved'
                    : 'Product rejected',
            );
            setAction(null);
        } catch (error) {
            toast.error(error.message);
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="admin-page">
            <div className="admin-toolbar">
                <h1 className="text-lg font-extrabold mr-auto">
                    Product approvals
                </h1>
                <Link className="admin-button" to="/admin/godown">
                    <Warehouse size={16} />
                    Godown
                </Link>
            </div>
            <div className="admin-toolbar">
                <input
                    className="admin-search-field"
                    aria-label="Search pending products"
                    value={search}
                    onChange={(event) =>
                        setParams(
                            (previous) => {
                                const next = new URLSearchParams(previous);
                                event.target.value
                                    ? next.set('q', event.target.value)
                                    : next.delete('q');
                                return next;
                            },
                            { replace: true, state: location.state },
                        )
                    }
                    placeholder="Find a product or shop..."
                />
                {productId && (
                    <button
                        className="admin-button"
                        onClick={() =>
                            setParams(
                                (previous) => {
                                    const next = new URLSearchParams(previous);
                                    next.delete('productId');
                                    return next;
                                },
                                { state: location.state },
                            )
                        }
                    >
                        All pending products
                    </button>
                )}
                <span className="text-xs text-slate-500">
                    {isError ? '--' : products.length} pending
                </span>
            </div>
            <div className="admin-content">
                {isError ? (
                    <div role="alert" className="admin-empty">
                        <p>Could not load product approvals.</p>
                        <button
                            className="admin-button"
                            onClick={() => refetch()}
                        >
                            Try again
                        </button>
                    </div>
                ) : isLoading ? (
                    <div className="admin-empty" role="status">
                        Loading approvals...
                    </div>
                ) : !products.length ? (
                    <div className="admin-empty">
                        <p>No pending products match this view.</p>
                        <Link className="admin-button" to="/admin/approvals">
                            All approvals
                        </Link>
                    </div>
                ) : (
                    products.map((item) => (
                        <article
                            key={item._id}
                            className="flex gap-4 items-center flex-wrap py-4 border-b border-slate-200"
                        >
                            {item.image && (
                                <img
                                    src={optimizeImage(item.image, 120)}
                                    loading="lazy"
                                    alt=""
                                    className="w-14 h-14 rounded-lg object-contain bg-white border border-slate-100"
                                />
                            )}
                            <div className="flex-1 min-w-[120px]">
                                <h2 className="text-sm font-bold break-words">
                                    {item.name}
                                </h2>
                                <p className="text-sm text-slate-600 mt-1">
                                    {'\u20b9'}
                                    {item.price} {item.quantity}
                                </p>
                                {item.shopId?._id && (
                                    <Link
                                        className="text-xs text-amber-700 underline mt-2 inline-block"
                                        to={adminShopPath(item.shopId._id)}
                                        state={location.state}
                                    >
                                        {item.shopId.name} / Catalogue
                                    </Link>
                                )}
                            </div>
                            <div className="flex gap-2">
                                <button
                                    className="admin-button"
                                    onClick={() =>
                                        setAction({ item, type: 'approve' })
                                    }
                                >
                                    <Check size={15} />
                                    Approve
                                </button>
                                <button
                                    className="admin-button danger"
                                    onClick={() =>
                                        setAction({ item, type: 'reject' })
                                    }
                                >
                                    <X size={15} />
                                    Reject
                                </button>
                            </div>
                        </article>
                    ))
                )}
            </div>
            <Modal
                isOpen={!!action}
                onClose={() => !busy && setAction(null)}
                title={
                    action?.type === 'approve'
                        ? 'Approve product?'
                        : 'Reject product?'
                }
            >
                <p className="text-sm text-slate-600 mb-5">
                    {action?.item.name} /{' '}
                    {action?.item.shopId?.name || 'Unknown shop'}
                </p>
                <div className="flex justify-end gap-3">
                    <button
                        className="admin-button"
                        disabled={busy}
                        onClick={() => setAction(null)}
                    >
                        Cancel
                    </button>
                    <button
                        className={
                            'admin-button ' +
                            (action?.type === 'approve' ? 'primary' : 'danger')
                        }
                        disabled={busy}
                        onClick={confirm}
                    >
                        {busy
                            ? 'Saving...'
                            : action?.type === 'approve'
                              ? 'Approve product'
                              : 'Reject product'}
                    </button>
                </div>
            </Modal>
        </div>
    );
}
