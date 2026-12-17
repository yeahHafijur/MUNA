const mongoose = require('mongoose');
const Shop = require('../models/Shop');
const Product = require('../models/Product');
const { normalizeOrderItems, priceOrderItems } = require('../utils/orderItems');
const {
    calculateDeliveryQuote,
    coordinates,
    toPaise,
} = require('../utils/delivery');

const previewCart = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        const { shopId, items, deliveryLocation } = req.body || {};
        if (
            typeof shopId !== 'string' ||
            !mongoose.isObjectIdOrHexString(shopId)
        )
            return res.status(400).json({ message: 'Invalid shop' });
        const normalized = normalizeOrderItems(items);
        if (
            deliveryLocation !== undefined &&
            !coordinates(deliveryLocation?.lat, deliveryLocation?.lng)
        )
            return res
                .status(400)
                .json({ message: 'Select a valid delivery location' });
        const shop = await Shop.findOne({
            _id: shopId,
            isActive: { $ne: false },
            archivedAt: null,
        })
            .select('name isOpen deliverySettings location')
            .lean();
        if (!shop)
            return res
                .status(404)
                .json({ message: 'This shop is no longer accepting orders' });
        const products = await Product.find({
            _id: { $in: [...normalized.keys()] },
            shopId,
            approvalStatus: 'approved',
            isHidden: { $ne: true },
        })
            .select('name price image inStock')
            .lean();
        const priced = priceOrderItems(normalized, products, true);
        let quote = null,
            deliveryError = '';
        if (deliveryLocation) {
            try {
                quote = calculateDeliveryQuote(
                    shop,
                    deliveryLocation.lat,
                    deliveryLocation.lng,
                );
            } catch (error) {
                deliveryError = error.message;
            }
        }
        const minimum = toPaise(shop.deliverySettings?.minOrderAmount ?? 0),
            minimumRemaining = Math.max(0, minimum - priced.subtotal) / 100;
        return res.json({
            shop: {
                _id: shop._id,
                name: shop.name,
                isOpen: shop.isOpen,
                minOrderAmount: minimum / 100,
            },
            items: priced.items,
            subtotal: priced.subtotal / 100,
            minimumRemaining,
            deliveryError,
            deliveryFee: quote?.deliveryFee ?? null,
            distance: quote ? Number(quote.distance.toFixed(2)) : null,
            total: quote
                ? (priced.subtotal + toPaise(quote.deliveryFee)) / 100
                : null,
            canCheckout:
                !!quote &&
                shop.isOpen &&
                priced.allAvailable &&
                !minimumRemaining,
        });
    } catch (error) {
        return res
            .status(error.statusCode || 500)
            .json({
                message: error.statusCode
                    ? error.message
                    : 'Could not refresh your cart. Please retry.',
            });
    }
};
module.exports = { previewCart };
