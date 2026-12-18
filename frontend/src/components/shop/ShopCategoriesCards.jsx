import { shopCategoryIcon } from '../../utils/homeUtils';
import { optimizeImage } from '../../utils/imageUtils';

const ShopCategoriesCards = ({ categories, counts, total, getCatImage, setSelectedCategory }) => {
    return (
        <>
            <div className="sd-sec-head">
                <h2 className="sd-sec-title">Browse by Category</h2>
                <span className="sd-sec-count">{categories.length + 1} categories</span>
            </div>
            <div className="sd-cat-grid">
                {/* All Items card */}
                <button type="button"
                    className="sd-cat-card sd-cat-card--all"
                    onClick={() => setSelectedCategory('All')}
                >
                    <span className="sd-cat-emoji" aria-hidden="true">🛒</span>
                    <div className="sd-cat-content">
                        <div className="sd-cat-name">All Items</div>
                        <div className="sd-cat-count">{total} items</div>
                    </div>
                </button>

                {categories.map((cat) => {
                    const count = counts[cat] ?? 0;
                    const customImg = getCatImage(cat);
                    return (
                        <button type="button"
                            key={cat}
                            className={`sd-cat-card ${customImg ? 'sd-cat-card--has-img' : ''}`}
                            onClick={() => setSelectedCategory(cat)}
                        >
                            {customImg ? (
                                <>
                                    <img src={optimizeImage(customImg)} alt={cat} className="sd-cat-bg-img" />
                                    <div className="sd-cat-overlay"></div>
                                </>
                            ) : (
                                <span className="sd-cat-emoji" aria-hidden="true">{shopCategoryIcon(cat)}</span>
                            )}
                            <div className="sd-cat-content">
                                <div className="sd-cat-name">{cat}</div>
                                <div className="sd-cat-count">{count} items</div>
                            </div>
                        </button>
                    );
                })}
            </div>
        </>
    );
};

export default ShopCategoriesCards;
