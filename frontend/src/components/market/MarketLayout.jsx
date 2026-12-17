import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, MessageCircle, Plus } from 'lucide-react';
import { marketPages } from '../../utils/marketplace';
import './market.css';

export default function MarketLayout() {
    const { pathname } = useLocation();
    return (
        <div className="market-workspace">
            <header className="market-header">
                <Link
                    to="/"
                    className="market-icon"
                    aria-label="Back to home"
                    title="Back to home"
                >
                    <ArrowLeft size={19} />
                </Link>
                <div>
                    <h1>Daily Market</h1>
                    <span>MUNA local buy & sell</span>
                </div>
                <Link
                    to="/chat"
                    className="market-icon"
                    aria-label="Market messages"
                    title="Market messages"
                >
                    <MessageCircle size={19} />
                </Link>
                <Link className="market-button primary" to="/daily-market/post">
                    <Plus size={17} />
                    <span>Sell</span>
                </Link>
            </header>
            <nav className="market-tabs" aria-label="Daily Market sections">
                {marketPages.map((page) => (
                    <NavLink end to={page.path} key={page.path}>
                        {page.label}
                    </NavLink>
                ))}
                {pathname.includes('/item/') && <span>Listing</span>}
                {pathname.endsWith('/post') && <span>New listing</span>}
            </nav>
            <div className="market-content">
                <Outlet />
            </div>
        </div>
    );
}
