import {
    createContext,
    useState,
    useContext,
    useEffect,
    useRef,
    useCallback,
} from 'react';
import { toast } from 'react-toastify';
import {
    CART_KEY,
    emptyCart,
    readCart,
    normalizeCart,
    addCartItem,
    cartTotal,
    cartSignature,
} from '../utils/cartState';

const CartContext = createContext();
export const useCart = () => useContext(CartContext);

export const CartProvider = ({ children }) => {
    const [state, setState] = useState(() => {
        try {
            return { ...readCart(localStorage), revision: 0 };
        } catch {
            return { ...emptyCart(), revision: 0 };
        }
    });
    const latest = useRef(state);
    const commit = useCallback((cart) => {
        if (cartSignature(cart) === cartSignature(latest.current)) return;
        const next = { ...cart, revision: latest.current.revision + 1 };
        latest.current = next;
        setState(next);
    }, []);
    useEffect(() => {
        try {
            localStorage.setItem(
                CART_KEY,
                JSON.stringify({
                    version: 2,
                    shopId: state.shopId,
                    items: state.items,
                }),
            );
            localStorage.removeItem('cartItems');
            localStorage.removeItem('cartShopId');
        } catch {
            /* Cart stays usable when browser storage is unavailable. */
        }
    }, [state]);
    useEffect(() => {
        const sync = (event) => {
            if (event.key !== CART_KEY && event.key !== null) return;
            try {
                commit(
                    event.newValue
                        ? normalizeCart(JSON.parse(event.newValue))
                        : emptyCart(),
                );
            } catch {
                /* Ignore a corrupt external write. */
            }
        };
        window.addEventListener('storage', sync);
        return () => window.removeEventListener('storage', sync);
    }, [commit]);
    const add = useCallback(
        (product, shopId, replace = false) => {
            const result = addCartItem(
                latest.current,
                product,
                shopId,
                replace,
            );
            if (result.error) {
                if (result.message) toast.warning(result.message);
                return { success: false, error: result.error };
            }
            commit(result.cart);
            if (replace) toast.success('Cart updated');
            return { success: true };
        },
        [commit],
    );
    const addToCart = useCallback(
        (product, shopId) => add(product, shopId),
        [add],
    );
    const overrideAndReplaceCart = useCallback(
        (product, shopId) => add(product, shopId, true),
        [add],
    );
    const removeFromCart = useCallback(
        (id) => {
            const current = latest.current,
                items = current.items.filter((row) => row.productId !== id);
            commit(
                items.length ? { shopId: current.shopId, items } : emptyCart(),
            );
        },
        [commit],
    );
    const updateQuantity = useCallback(
        (id, quantity) => {
            if (!Number.isInteger(quantity) || quantity > 50) {
                toast.warning('Maximum 50 units per item');
                return;
            }
            if (quantity <= 0) {
                removeFromCart(id);
                return;
            }
            const current = latest.current;
            commit({
                shopId: current.shopId,
                items: current.items.map((row) =>
                    row.productId === id ? { ...row, quantity } : row,
                ),
            });
        },
        [commit, removeFromCart],
    );
    const clearCart = useCallback(
        (expectedRevision) => {
            if (
                expectedRevision !== undefined &&
                expectedRevision !== latest.current.revision
            )
                return false;
            commit(emptyCart());
            return true;
        },
        [commit],
    );
    const getTotal = useCallback(() => cartTotal(latest.current.items), []);
    return (
        <CartContext.Provider
            value={{
                cartItems: state.items,
                cartShopId: state.shopId,
                cartRevision: state.revision,
                addToCart,
                overrideAndReplaceCart,
                replaceCart: (shopId, items) => commit(normalizeCart({ shopId, items })),
                updateQuantity,
                removeFromCart,
                clearCart,
                getTotal,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};
