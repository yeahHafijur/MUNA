const Shop = require("../models/Shop");
const mongoose = require('mongoose');
const { getDistanceFromLatLonInKm } = require('../utils/geo');
const { coordinates, calculateDeliveryQuote } = require('../utils/delivery');

const getAllShops = async (req, res) => {
  try {
    const { lat, lng } = req.query;
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    const hasLocation = !!coordinates(lat, lng);
    if ((lat !== undefined || lng !== undefined) && !hasLocation)
      return res.status(400).json({ message: "Invalid coordinates" });

    // If coordinates provided, filter by shop's dynamic delivery range ($geoNear + maxRange)
    if (hasLocation) {
      try {
        const pipeline = [
          {
            $geoNear: {
              near: { type: "Point", coordinates: [parsedLng, parsedLat] },
              distanceField: "distance", // Distance in kilometers
              distanceMultiplier: 0.001, // Convert meters to km
              query: { isActive: true, archivedAt: null },
              spherical: true,
            },
          },
          {
            $match: {
              $expr: {
                $lte: [
                  "$distance",
                  { $ifNull: ["$deliverySettings.maxRange", 5] },
                ],
              },
            },
          },
          {
            $project: {
              name: 1,
              address: 1,
              image: 1,
              category: 1,
              isOpen: 1,
              location: 1,
              rating: 1,
              udyamNumber: 1,
              deliverySettings: 1,
              distance: 1,
            },
          },
          {
            $sort: { isOpen: -1, distance: 1 },
          },
          {
            $limit: 1000,
          },
        ];

        const shops = await Shop.aggregate(pipeline);
        return res.status(200).json(shops);
      } catch (geoError) {
        console.warn("GeoNear aggregation fallback:", geoError.message);
        // Resilient fallback to in-memory Haversine calculation
        const allShops = await Shop.find({ isActive: true, archivedAt: null })
          .select(
            "name address image category isOpen location rating udyamNumber deliverySettings",
          )
          .lean();

        const filteredShops = allShops
          .map((s) => {
            const coords = s.location?.coordinates;
            const dist =
              coords && coords.length === 2
                ? getDistanceFromLatLonInKm(
                    parsedLat,
                    parsedLng,
                    coords[1],
                    coords[0],
                  )
                : Infinity;
            return { ...s, distance: dist };
          })
          .filter((s) => {
            const maxRange = s.deliverySettings?.maxRange || 5;
            return s.distance <= maxRange;
          })
          .sort((a, b) => {
            if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
            return a.distance - b.distance;
          });

        return res.status(200).json(filteredShops);
      }
    }

    // Default: If no coordinates provided (GPS disabled/denied), return active shops with deliverySettings
    const shops = await Shop.find({ isActive: true, archivedAt: null })
      .select(
        "name address image category isOpen location rating udyamNumber deliverySettings",
      )
      .sort({ isOpen: -1 })
      .limit(1000)
      .lean();

    res.status(200).json(shops);
  } catch (error) {
    console.error("getAllShops error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

const getAllShopsForAdmin = async (req, res) => {
    try {
        const query = Shop.find({ archivedAt: null })
            .select('name address image category isOpen isActive location rating udyamNumber vendorId autoSchedule deliverySettings')
            .populate('vendorId', 'name email phone');
        const shops = await query.lean();
        res.status(200).json(shops);
    } catch (error) {
        res.status(500).json({ message: "Server Error" })
    }
};

const getShopById = async (req, res) => {
    try {
        // Public endpoint — only expose the vendor's display name, never email/phone
        const shop = await Shop.findById(req.params.id).populate('vendorId', 'name').lean();
        if (!shop || shop.isActive === false || shop.archivedAt) {
            return res.status(404).json({ message: "Shop not found" });
        }
        res.status(200).json(shop);
    } catch (error) {
        console.error("calculateDelivery error:", error); res.status(500).json({ message: "Server error" });
    }
};

// controllers/shopController.js me createShop function ko thoda sa update karein:

const getMyShop = async (req, res) => {
    try {
        const shop = await Shop.findOne({ vendorId: req.user._id, archivedAt: null }).lean();
        if (!shop) {
            return res.status(404).json({ message: "You don't have any shop" });
        }
        res.status(200).json(shop);
    } catch (error) {
        console.error("calculateDelivery error:", error); res.status(500).json({ message: "Server error" });
    }
};

const createShop = async (req, res) => {
    try {
        // Nayi fields lat aur lng ko bhi request body se nikalein
        const { name, address, image, lat, lng } = req.body;

        if (!name || !address) {
            return res.status(400).json({ message: "Please provide shop name and address" });
        }

        const existingShop = await Shop.findOne({ vendorId: req.user._id, archivedAt: null });
        if (existingShop) {
            return res.status(400).json({ message: "A vendor can only create one shop" });
        }

        // Location object banayein agar lat aur lng diye gaye hain
        let locationData = undefined;
        if (lat && lng) {
            locationData = {
                type: 'Point',
                coordinates: [parseFloat(lng), parseFloat(lat)] // [Longitude, Latitude]
            };
        }

        let finalImage = image;
        if (image && image.startsWith('data:image')) {
            const { uploadBase64 } = require('../utils/cloudinary');
            const result = await uploadBase64(image, 'muna/shops');
            finalImage = result.secure_url;
        }

        const shop = await Shop.create({
            name,
            address,
            image: finalImage,
            location: locationData, // location save kar rahe hain
            vendorId: req.user._id
        });

        res.status(201).json(shop);
    } catch (error) {
        console.error("calculateDelivery error:", error); res.status(500).json({ message: "Server error" });
    }
};

const updateShop = async (req, res) => {
  try {
    const { name, address, image } = req.body;
    const shop = await Shop.findById(req.params.id);
    if (!shop || shop.archivedAt) {
      return res.status(404).json({ message: "Shop not found" });
    }
    // Security Check: Kya ye shop ishi logged-in vendor ki hai? (Ya fir super_admin hai?)
    const isOwner =
      shop.vendorId && shop.vendorId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== "super_admin") {
      return res
        .status(403)
        .json({ message: "Not authorized to update this shop" });
    }
    if (req.body.isActive !== undefined && req.user.role !== "super_admin") {
      return res
        .status(403)
        .json({
          message: "Only an admin can change shop approval or suspension",
        });
    }
    let delivery = req.body.deliverySettings;
    if (delivery !== undefined) {
      if (!delivery || typeof delivery !== "object" || Array.isArray(delivery)) {
        return res.status(400).json({ message: "Invalid delivery settings" });
      }
      // Older Merchant Hub builds always submit all four controls together.
      // Accept only the owner-editable field, even if admin rates changed meanwhile.
      const legacyKeys = ["minOrderAmount", "minimumCharge", "chargePerKm", "maxRange"];
      if (req.user.role === "vendor" && Object.keys(req.body).length === 1 &&
          Object.keys(delivery).length === legacyKeys.length &&
          legacyKeys.every(key => Object.hasOwn(delivery, key))) {
        delivery = { minOrderAmount: delivery.minOrderAmount };
        res.set("X-Muna-Ignored-Settings", "minimumCharge,chargePerKm,maxRange");
      }
      const fields = ["minOrderAmount", "minimumCharge", "minimumDistance", "chargePerKm", "maxRange"];
      for (const [key, value] of Object.entries(delivery)) {
        if (!fields.includes(key)) {
          return res.status(400).json({ message: "Unknown delivery setting" });
        }
        if (key !== "minOrderAmount" && req.user.role !== "super_admin") {
          return res.status(403).json({ message: "Only super admins can change delivery range or charges" });
        }
        if (!Number.isFinite(value) || value < (key === "maxRange" ? 0.1 : 0) || value > 100000) {
          return res.status(400).json({ message: "Invalid delivery setting: " + key });
        }
      }
      // Update only submitted paths so a minimum-order change cannot overwrite admin rates.
      for (const [key, value] of Object.entries(delivery)) {
        shop.set("deliverySettings." + key, value);
      }
    }
    if (req.body.autoSchedule !== undefined) {
      if (!req.body.autoSchedule || typeof req.body.autoSchedule !== 'object' || Array.isArray(req.body.autoSchedule)) {
        return res.status(400).json({ message: 'Invalid opening schedule' });
      }
      const schedule = {
        ...shop.autoSchedule.toObject(),
        ...req.body.autoSchedule,
      };
      const validTime = (value) =>
        typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
      if (
        typeof schedule.enabled !== "boolean" ||
        !validTime(schedule.openTime) ||
        !validTime(schedule.closeTime) ||
        typeof schedule.timezone !== 'string' ||
        !require("moment-timezone").tz.zone(schedule.timezone) ||
        (schedule.enabled && schedule.openTime === schedule.closeTime)
      ) {
        return res
          .status(400)
          .json({
            message:
              "Check opening hours and timezone; opening and closing times must differ",
          });
      }
    }
    if (req.body.lat !== undefined || req.body.lng !== undefined) {
      if (!coordinates(req.body.lat, req.body.lng))
        return res.status(400).json({ message: "Invalid shop coordinates" });
    }
    // Super admin can change name, vendor cannot
    if (req.user.role === "super_admin" && req.body.name) {
      shop.name = req.body.name;
    }

    // Update User info if passed
    if (req.body.vendorName || req.body.vendorEmail || req.body.vendorPhone) {
      const User = require("../models/User");
      const vendor = await User.findById(shop.vendorId);
      if (vendor) {
        if (req.body.vendorName) vendor.name = req.body.vendorName;
        if (
          req.body.vendorEmail &&
          req.body.vendorEmail.trim().toLowerCase() !== vendor.email
        ) {
          if (vendor.googleId || req.user.role !== "super_admin")
            return res
              .status(400)
              .json({
                message: "A linked Google sign-in email cannot be changed here",
              });
          vendor.email = req.body.vendorEmail.trim().toLowerCase();
        }
        if (req.body.vendorPhone) vendor.phone = req.body.vendorPhone;
        await vendor.save();
      }
    }

    shop.address = req.body.address || shop.address;

    let newImage = req.body.image || shop.image;
    if (req.body.image && req.body.image.startsWith("data:image")) {
      const { uploadBase64 } = require("../utils/cloudinary");
      const result = await uploadBase64(req.body.image, "muna/shops");
      newImage = result.secure_url;
    }
    shop.image = newImage;

    if (req.body.category !== undefined) shop.category = req.body.category;
    if (req.body.udyamNumber !== undefined)
      shop.udyamNumber = req.body.udyamNumber;
    if (req.body.isActive !== undefined) shop.isActive = req.body.isActive;

    if (req.body.lat !== undefined && req.body.lng !== undefined) {
      shop.location = {
        type: "Point",
        coordinates: [parseFloat(req.body.lng), parseFloat(req.body.lat)],
      };
    }

    if (req.body.customCategories !== undefined) {
      shop.customCategories = req.body.customCategories;
    }
    if (req.body.categoriesConfig !== undefined) {
      shop.categoriesConfig = req.body.categoriesConfig;
    }
    if (req.body.isOpen !== undefined) {
      shop.isOpen = req.body.isOpen;
    }
    if (req.body.autoSchedule !== undefined) {
      shop.autoSchedule = {
        ...(shop.autoSchedule.toObject?.() || shop.autoSchedule),
        ...req.body.autoSchedule,
      };
      if (shop.autoSchedule.enabled) {
        const time = require("moment-timezone")
          .tz(shop.autoSchedule.timezone)
          .format("HH:mm");
        const { openTime, closeTime } = shop.autoSchedule;
        shop.isOpen =
          openTime < closeTime
            ? time >= openTime && time < closeTime
            : time >= openTime || time < closeTime;
      }
    }

    const updatedShop = await shop.save();
    res.status(200).json(updatedShop);
  } catch (error) {
    console.error("[Update Shop]", error.name);
    res
      .status(error.name === "ValidationError" ? 400 : 500)
      .json({
        message:
          error.name === "ValidationError"
            ? "Please check the shop settings and delivery charges"
            : "Server error",
      });
  }
};

const updateShopImage = async (req, res) => {
    try {
        const shop = await Shop.findById(req.params.id);
        if (!shop) {
            return res.status(404).json({ message: "Shop not found" });
        }
        const isOwner = shop.vendorId && shop.vendorId.toString() === req.user._id.toString();
        if (!isOwner && req.user.role !== 'super_admin') {
            return res.status(403).json({ message: "Not authorized to update this shop" });
        }
        
        if (!req.file) {
            return res.status(400).json({ message: "Image upload failed" });
        }

        const { uploadStream } = require('../utils/cloudinary');
        const result = await uploadStream(req.file.buffer, 'muna/shops');
        shop.image = result.secure_url;
        
        const updatedShop = await shop.save();
        
        res.status(200).json(updatedShop);
    } catch (error) {
        console.error("calculateDelivery error:", error); res.status(500).json({ message: "Server error" });
    }
};

const calculateDelivery = async (req, res) => {
    try {
        const { lat, lng } = req.body;
        const shop = await Shop.findById(req.params.id).select('location deliverySettings isActive archivedAt').lean();
        if (!shop) {
            return res.status(404).json({ message: "Shop not found" });
        }

        const quote = calculateDeliveryQuote(shop, lat, lng);
        res.status(200).json({ distance: Number(quote.distance.toFixed(2)), deliveryFee: quote.deliveryFee });
    } catch (error) {
        res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Could not calculate delivery' });
    }
};

const deleteShop = async (req, res) => {
    try {
        const shop = await Shop.findById(req.params.id);
        if (!shop) {
            return res.status(404).json({ message: "Shop not found" });
        }

        const isOwner = shop.vendorId && shop.vendorId.toString() === req.user._id.toString();
        if (!isOwner && req.user.role !== 'super_admin') {
            return res.status(403).json({ message: "Not authorized to delete this shop" });
        }

        const Order = require('../models/Order');
        await mongoose.connection.transaction(async session => {
            const current = await Shop.findById(shop._id).session(session);
            const active = await Order.exists({ shopId: shop._id, status: { $in: ['pending', 'accepted', 'preparing', 'out_for_delivery'] } }).session(session);
            if (active) throw Object.assign(new Error('Complete or cancel active orders before removing this shop'), { statusCode: 409 });
            // Preserve historical order references and keep global catalog records intact.
            current.isActive = false;
            current.isOpen = false;
            current.archivedAt = new Date();
            current.autoSchedule.enabled = false;
            await current.save({ session });
            const anotherShop = await Shop.exists({ vendorId: current.vendorId, archivedAt: null, _id: { $ne: current._id } }).session(session);
            if (!anotherShop) await require('../models/User').findOneAndUpdate({ _id: current.vendorId, role: 'vendor' },
                { $set: { role: 'customer' }, $inc: { tokenVersion: 1 } }, { session });
        });
        req.app.get('socketio')?.in(`user:${shop.vendorId}`).disconnectSockets(true);

        res.status(200).json({ message: "Shop deleted successfully" });
    } catch (error) {
        res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Could not remove shop' });
    }
};

module.exports = {
    getAllShops,
    getAllShopsForAdmin,
    getShopById,
    getMyShop,
    createShop,
    updateShop,
    calculateDelivery,
    updateShopImage,
    deleteShop
};
