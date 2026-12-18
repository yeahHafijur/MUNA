export const adminGroups = [
    {
        label: 'Operations',
        items: [
            { path: '/admin', label: 'Overview', icon: 'overview' },
            {
                path: '/admin/live-orders',
                label: 'Orders',
                icon: 'orders',
                badge: 'orders',
            },
        ],
    },
    {
        label: 'Shops',
        items: [
            { path: '/admin/shops', label: 'Shop directory', icon: 'shops' },
            {
                path: '/admin/vendor-requests',
                label: 'Vendor requests',
                icon: 'requests',
                badge: 'requests',
            },
            { path: '/admin/onboard', label: 'Add vendor', icon: 'add' },
        ],
    },
    {
        label: 'Catalogue',
        items: [
            {
                path: '/admin/approvals',
                label: 'Product approvals',
                icon: 'approvals',
                badge: 'approvals',
            },
            { path: '/admin/godown', label: 'Master Godown', icon: 'godown' },
            {
                path: '/admin/categories',
                label: 'Categories',
                icon: 'categories',
            },
        ],
    },
    {
        label: 'Content & settings',
        items: [
            { path: '/admin/banners', label: 'Banners', icon: 'banners' },
            {
                path: '/admin/settings',
                label: 'Storefront settings',
                icon: 'settings',
            },
            { path: '/admin/broadcast', label: 'Broadcast', icon: 'broadcast' },
        ],
    },
];

export function adminPage(pathname) {
    if (pathname.startsWith('/admin/catalog/'))
        return {
            label: 'Shop catalogue',
            group: 'Shops',
            parent: '/admin/shops',
        };
    for (const group of adminGroups) {
        const item = group.items.find((entry) => entry.path === pathname);
        if (item) return { ...item, group: group.label };
    }
    return { label: 'Administration', group: 'Operations' };
}

export function adminToday(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}

export function adminPageNumber(value) {
    const page = Number(value);
    return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function adminShopPath(shopId, view = 'catalogue') {
    const id = encodeURIComponent(shopId);
    if (view === 'profile') return '/admin/shops?shopId=' + id;
    if (view === 'orders')
        return '/admin/live-orders?date=all&status=active&shopId=' + id;
    if (view === 'approvals') return '/admin/approvals?shopId=' + id;
    return '/admin/catalog/' + id;
}

export async function fetchAdminJSON(url, options = {}) {
    const response = await fetch(url, { credentials: 'include', ...options });
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.message || 'Could not load admin data');
        error.status = response.status;
        throw error;
    }
    return data;
}

const affectedQueries = {
  shops: [
    "admin-shops",
    "admin-shop",
    "admin-live-orders",
    "shops",
    "shop",
    "my-shop",
    "vendor-hub-stats",
  ],
  operations: ["admin-live-orders"],
  requests: ["admin-vendor-requests"],
  catalog: [
    "vendor-catalog",
    "vendor-hub-stats",
    "pending-products",
    "admin-catalog-products",
    "admin-catalog-categories",
    "admin-catalog-audit",
    "products",
    "product",
    "featured-products",
    "featured-carousel",
    "search",
  ],
  godown: [
    "master-products",
    "godown-all-items",
    "godown-items-multi",
    "vendor-godown",
  ],
  categories: [
    "vendor-catalog",
    "shop-categories",
    "global-item-categories",
    "admin-shop-categories",
    "admin-catalog-categories",
    "categories",
  ],
  content: [
    "admin-banners",
    "banners",
    "admin-settings",
    "navbar-message",
    "featured-items-admin",
    "featured-carousel",
    "featured-products",
  ],
};

export function invalidateAdminWorkspace(client, areas = []) {
    const keys = new Set([
        'admin-overview',
        ...areas.flatMap((area) => affectedQueries[area] || []),
    ]);
    return Promise.all(
        [...keys].map((key) => client.invalidateQueries({ queryKey: [key] })),
    );
}

export function vendorOrderContact({ vendorPhone, status, _id }) {
    const number = String(vendorPhone || '').replace(/[\s()-]/g, '');
    const match = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(number);
    if (!match) return null;
    const phone = '91' + match[1];
    const active = ['pending', 'accepted', 'preparing', 'out_for_delivery'].includes(status);
    const contact = { display: '+91 ' + match[1], call: 'tel:+' + phone };
    if (active && /^[a-f\d]{24}$/i.test(_id)) {
        const message = [
            'MUNA order #' + _id.slice(-6).toUpperCase(),
            status === 'pending'
                ? 'Please review this pending order in your vendor dashboard.'
                : 'Please check this order and update its status in your vendor dashboard.',
            'https://www.munahut.in/vendor/orders?q=' + _id,
        ].join('\n');
        contact.whatsapp = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
    }
    return contact;
}
