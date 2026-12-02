import { useState } from 'react';
import {
    Link,
    Navigate,
    Outlet,
    useLocation,
    useNavigate,
} from 'react-router-dom';
import { useQuery, useQueryClient, useIsFetching } from '@tanstack/react-query';
import {
    LayoutDashboard,
    Package,
    Store,
    UsersRound,
    UserPlus,
    ClipboardCheck,
    Warehouse,
    Tags,
    Images,
    Settings,
    Megaphone,
    Menu,
    RefreshCw,
    Search,
    LogOut,
    ExternalLink,
    ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdminOverview } from '../../hooks/useAdminOverview';
import {
    adminGroups,
    adminPage,
    adminShopPath,
    fetchAdminJSON,
    invalidateAdminWorkspace,
} from '../../utils/adminWorkspace';
import Modal from '../ui/Modal';
import './admin.css';

const icons = {
    overview: LayoutDashboard,
    orders: Package,
    shops: Store,
    requests: UsersRound,
    add: UserPlus,
    approvals: ClipboardCheck,
    godown: Warehouse,
    categories: Tags,
    banners: Images,
    settings: Settings,
    broadcast: Megaphone,
};

function AdminNavigation({ overview, onNavigate }) {
    const { pathname } = useLocation();
    const badges = {
        orders: overview?.orders?.active,
        requests: overview?.requests?.awaitingReview,
        approvals: overview?.catalog?.pendingProducts,
    };
    return (
        <nav aria-label="Admin sections" className="admin-navigation">
            {adminGroups.map((group) => (
                <section key={group.label}>
                    <h2>{group.label}</h2>
                    {group.items.map((item) => {
                        const Icon = icons[item.icon];
                        const active =
                            pathname === item.path ||
                            (item.path === '/admin/shops' &&
                                pathname.startsWith('/admin/catalog/'));
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                aria-current={active ? 'page' : undefined}
                                onClick={onNavigate}
                            >
                                <Icon size={18} />
                                <span>{item.label}</span>
                                {badges[item.badge] > 0 && (
                                    <small>
                                        {badges[item.badge] > 99
                                            ? '99+'
                                            : badges[item.badge]}
                                    </small>
                                )}
                            </Link>
                        );
                    })}
                </section>
            ))}
        </nav>
    );
}

function ShopContext({ shopId }) {
    const location = useLocation();
    const { data: shop, isError } = useQuery({
        queryKey: ['admin-shop', shopId],
        queryFn: ({ signal }) =>
            fetchAdminJSON('/api/admin/shops/' + shopId, { signal }),
    });
    return (
        <div className="admin-shop-context">
            <div>
                <Store size={18} />
                <strong>
                    {shop?.name ||
                        (isError ? 'Shop unavailable' : 'Loading shop...')}
                </strong>
                {shop?.isActive === false && (
                    <span className="admin-status inactive">Inactive</span>
                )}
                {shop?.archivedAt && (
                    <span className="admin-status inactive">Archived</span>
                )}
            </div>
            <nav aria-label="Selected shop">
                {[
                    ['profile', 'Shop details'],
                    ['catalogue', 'Catalogue'],
                    ['orders', 'Orders'],
                    ['approvals', 'Approvals'],
                ].map(([view, label]) => {
                    const destination = adminShopPath(shopId, view);
                    const active =
                        location.pathname === destination.split('?')[0];
                    const path = active
                        ? location.pathname + location.search
                        : destination;
                    return (
                        <Link
                            key={view}
                            to={path}
                            state={location.state}
                            aria-current={active ? 'page' : undefined}
                        >
                            {label}
                        </Link>
                    );
                })}
                <Link
                    to={
                        location.state?.shopDirectory?.startsWith(
                            '/admin/shops',
                        )
                            ? location.state.shopDirectory
                            : '/admin/shops'
                    }
                >
                    All shops
                </Link>
            </nav>
        </div>
    );
}

export default function AdminLayout() {
    const { user, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const client = useQueryClient();
    const { data: overview } = useAdminOverview();
    const fetching = useIsFetching({
        predicate: (query) => String(query.queryKey[0]).startsWith('admin-'),
    });
    const [menuOpen, setMenuOpen] = useState(false);
    const [search, setSearch] = useState('');
    const page = adminPage(location.pathname);
    const shopId = location.pathname.startsWith('/admin/catalog/')
        ? location.pathname.split('/')[3]
        : new URLSearchParams(location.search).get('shopId');
    const findShop = (event) => {
        event.preventDefault();
        setMenuOpen(false);
        navigate(
            '/admin/shops' +
                (search.trim()
                    ? '?q=' + encodeURIComponent(search.trim())
                    : ''),
        );
    };
    if (!user)
        return (
            <Navigate
                to="/login"
                replace
                state={{ from: location.pathname + location.search }}
            />
        );
    if (user.role !== 'super_admin')
        return (
            <div className="p-8 text-center">
                <h1 className="text-xl font-bold">Admin access required</h1>
                <Link className="btn-primary btn-md mt-4" to="/">
                    Return to MUNA
                </Link>
            </div>
        );
    const searchForm = (
        <form onSubmit={findShop} className="admin-global-search">
            <Search size={17} />
            <input
                aria-label="Find a shop"
                placeholder="Find a shop..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
            />
            <button
                type="submit"
                aria-label="Search shops"
                title="Search shops"
            >
                <ChevronRight size={17} />
            </button>
        </form>
    );
    return (
        <div className="admin-workspace">
            <aside className="admin-sidebar">
                <Link to="/admin" className="admin-brand">
                    <img src="/muna-logo-new.png" alt="MUNA" />
                    <span>
                        MUNA <small>Administration</small>
                    </span>
                </Link>
                <AdminNavigation overview={overview} />
                <div className="admin-sidebar-footer">
                    <Link to="/">
                        <ExternalLink size={17} />
                        Storefront
                    </Link>
                    <button
                        onClick={async () => {
                            await logout();
                            navigate('/');
                        }}
                    >
                        <LogOut size={17} />
                        Sign out
                    </button>
                </div>
            </aside>
            <div className="admin-main">
                <header className="admin-topbar">
                    <button
                        className="admin-icon-button admin-menu-toggle"
                        onClick={() => setMenuOpen(true)}
                        aria-label="Open admin menu"
                        title="Open admin menu"
                    >
                        <Menu size={21} />
                    </button>
                    <nav aria-label="Breadcrumb" className="admin-breadcrumb">
                        <Link to="/admin">MUNA</Link>
                        <ChevronRight size={14} />
                        {page.parent && (
                            <>
                                <Link
                                    className="admin-parent-crumb"
                                    to={page.parent}
                                >
                                    Shops
                                </Link>
                                <ChevronRight
                                    className="admin-parent-crumb"
                                    size={14}
                                />
                            </>
                        )}
                        <span aria-current="page">{page.label}</span>
                    </nav>
                    {searchForm}
                    <button
                        className="admin-icon-button"
                        aria-label="Refresh admin data"
                        title="Refresh admin data"
                        disabled={fetching > 0}
                        onClick={() =>
                            invalidateAdminWorkspace(client, [
                                'operations',
                                'shops',
                                'requests',
                                'catalog',
                                'godown',
                                'categories',
                                'content',
                            ])
                        }
                    >
                        <RefreshCw
                            size={18}
                            className={fetching ? 'animate-spin' : ''}
                        />
                    </button>
                    <span className="admin-account">
                        {user.name?.split(' ')[0]}
                    </span>
                </header>
                {shopId && <ShopContext key={shopId} shopId={shopId} />}
                <main id="admin-content" className="admin-route">
                    <Outlet />
                </main>
            </div>
            <Modal
                isOpen={menuOpen}
                onClose={() => setMenuOpen(false)}
                title="Administration"
            >
                <div className="admin-mobile-menu">
                    {searchForm}
                    <AdminNavigation
                        overview={overview}
                        onNavigate={() => setMenuOpen(false)}
                    />
                    <div className="flex gap-3 mt-4">
                        <Link
                            className="btn-outline btn-md"
                            onClick={() => setMenuOpen(false)}
                            to="/"
                        >
                            Storefront
                        </Link>
                        <button
                            className="btn-outline btn-md"
                            onClick={async () => {
                                setMenuOpen(false);
                                await logout();
                                navigate('/');
                            }}
                        >
                            Sign out
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
