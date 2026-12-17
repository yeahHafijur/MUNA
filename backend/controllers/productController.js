const Product = require('../models/Product');
const Shop = require('../models/Shop');
const MasterProduct = require('../models/MasterProduct');
const ItemCategory = require("../models/ItemCategory");
const mongoose = require("mongoose");

const escapeSearch = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const skuKey = (item) =>
  [item.name, item.quantity || ""]
    .map((value) => String(value).trim().toLowerCase())
    .join("\0");
const vendorInputError = (body) => {
  if (
    body.name !== undefined &&
    (typeof body.name !== "string" ||
      !body.name.trim() ||
      body.name.length > 200)
  )
    return "Enter an item name up to 200 characters";
  if (
    body.quantity !== undefined &&
    (typeof body.quantity !== "string" || body.quantity.length > 80)
  )
    return "Invalid pack size";
  if (
    body.price !== undefined &&
    (!["number", "string"].includes(typeof body.price) ||
      String(body.price).trim() === "" ||
      !Number.isFinite(Number(body.price)) ||
      Number(body.price) < 0)
  )
    return "Enter a valid non-negative price";
  if (
    body.inStock !== undefined &&
    ![true, false, "true", "false"].includes(body.inStock)
  )
    return "Invalid stock value";
  return null;
};
const resolveVendorCategory = async (body, shop) => {
  const value = body.categoryId || body.category || "General";
  if (typeof value !== "string" || value.length > 100)
    throw Object.assign(new Error("Invalid category"), { status: 400 });
  if (mongoose.isObjectIdOrHexString(value)) {
    const category = await ItemCategory.findOne({
      _id: value,
      $or: [{ shopId: shop._id }, { isGlobal: true }],
    }).lean();
    if (!category)
      throw Object.assign(new Error("Category is not available to this shop"), {
        status: 400,
      });
  } else if (body.categoryId)
    throw Object.assign(new Error("Invalid category ID"), { status: 400 });
  return value;
};

async function loadFeatureKeys() {
    const setting = await require('../models/Settings').findOne({ key: 'featuredItems' }).lean();
    const mongoose = require('mongoose');
    const featuredIds = Array.isArray(setting?.value)
      ? setting.value
          .filter((id) => mongoose.isObjectIdOrHexString(id))
          .slice(0, 24)
      : [];
    const featured = featuredIds.length
      ? await MasterProduct.find({
          _id: { $in: featuredIds },
          status: "approved",
        })
          .select("name quantity")
          .lean()
      : [];
    return featuredIds
      .map((id) => featured.find((item) => String(item._id) === String(id)))
      .filter(Boolean)
      .map(
        (item) =>
          item.name.trim().toLowerCase() +
          "|" +
          (item.quantity || "").trim().toLowerCase(),
      );
}

const getBestsellers = async (req, res) => {
  try {
    const { coordinates } = require("../utils/delivery");
    const { getDistanceFromLatLonInKm } = require("../utils/geo");
    const location = coordinates(req.query.lat, req.query.lng);
    const hasCoordinates =
      req.query.lat !== undefined || req.query.lng !== undefined;
    const radius = Number(req.query.radius ?? 25);
    if (
      (hasCoordinates && !location) ||
      !Number.isFinite(radius) ||
      radius <= 0 ||
      radius > 100
    ) {
      return res
        .status(400)
        .json({ message: "Invalid discovery location or radius" });
    }
    const shopFilter = { isActive: true, archivedAt: null };
    if (location)
      shopFilter["location.coordinates"] = {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [location.lng, location.lat],
          },
          $maxDistance: radius * 1000,
        },
      };
    const [shops, featureKeys] = await Promise.all([
      Shop.find(shopFilter).select("_id name isOpen location deliverySettings.maxRange").lean(),
      loadFeatureKeys(),
    ]);
    const availableShops = !location
      ? shops
      : shops.filter((shop) => {
          const point = shop.location?.coordinates;
          const position =
            point?.length === 2 ? coordinates(point[1], point[0]) : null;
          return (
            position &&
            getDistanceFromLatLonInKm(
              location.lat,
              location.lng,
              position.lat,
              position.lng,
            ) <= (shop.deliverySettings?.maxRange ?? 5)
          );
        });
    if (!availableShops.length) return res.json([]);
    const pipeline = [
      {
        $match: {
          shopId: { $in: availableShops.map((shop) => shop._id) },
          inStock: true,
          approvalStatus: "approved",
          isHidden: { $ne: true },
        },
      },
    ];
    if (featureKeys.length)
      pipeline.push({
        $addFields: {
          __featuredOrder: {
            $let: {
              vars: {
                rank: {
                  $indexOfArray: [
                    { $literal: featureKeys },
                    {
                      $concat: [
                        { $toLower: { $trim: { input: "$name" } } },
                        "|",
                        {
                          $toLower: {
                            $trim: { input: { $ifNull: ["$quantity", ""] } },
                          },
                        },
                      ],
                    },
                  ],
                },
              },
              in: {
                $cond: [{ $gte: ["$$rank", 0] }, "$$rank", featureKeys.length],
              },
            },
          },
        },
      });
    pipeline.push(
      {
        $sort: {
          ...(featureKeys.length ? { __featuredOrder: 1 } : {}),
          salesCount: -1,
          isFeatured: -1,
          _id: 1,
        },
      },
      { $limit: 12 },
    );
    if (featureKeys.length) pipeline.push({ $unset: "__featuredOrder" });
    const products = await Product.aggregate(pipeline);
    const stores = new Map(availableShops.map(({ _id, name, isOpen }) => [
      String(_id), { _id, name, isOpen },
    ]));
    return res.json(products.map(product => {
      const shopId = stores.get(String(product.shopId));
      return { ...product, shopId, shopIsOpen: shopId?.isOpen !== false };
    }));
  } catch (error) {
    console.error("Bestsellers error:", error.name);
    return res
      .status(500)
      .json({ message: "Could not load featured store products" });
  }
};

const getProductsByShop = async (req, res) => {
    try {
        if (req.query.paginated === 'true') {
            return await require('../utils/catalogue').cataloguePage(req, res);
        }
        const { shopId } = req.params;
        const products = await Product.find({
            shopId: shopId,
            approvalStatus: 'approved',
            isHidden: { $ne: true }
        }).limit(500).lean();
        if (!products || products.length === 0) {
            return res.status(404).json({ message: "no products found" })
        }

        const mongoose = require('mongoose');
        const ItemCategory = require('../models/ItemCategory');
        
        const categoryIds = products
            .map(p => p.category)
            .filter(c => mongoose.Types.ObjectId.isValid(c));
            
        const categories = await ItemCategory.find({ _id: { $in: categoryIds } }).lean();
        const catMap = new Map(categories.map(c => [c._id.toString(), c]));

        const populatedProducts = products.map(p => {
            if (p.category && catMap.has(p.category.toString())) {
                p.category = catMap.get(p.category.toString());
            }
            return p;
        });

        res.status(200).json(populatedProducts);

    } catch (error) {
        res.status(500).json({
            message: "Server error"
        })
    }
};
const createProduct = async (req, res) => {
  try {
    const { name, price, category, categoryId, stock, quantity } = req.body;
    const invalid = vendorInputError(req.body);
    if (invalid || !name || price === undefined)
      return res
        .status(400)
        .json({ message: invalid || "Name and price are required" });
    const shop = await Shop.findOne({
      vendorId: req.user._id,
      archivedAt: null,
    });
    if (!shop) return res.status(404).json({ message: "Shop not found" });
    const resolvedCategory = await resolveVendorCategory(req.body, shop);
    let image = req.body.image;
    if (req.files && req.files["image"]) {
      const { uploadStream } = require("../utils/cloudinary");
      const result = await uploadStream(
        req.files["image"][0].buffer,
        "muna/products",
      );
      image = result.secure_url;
    } else if (image && image.startsWith("data:image")) {
      const { uploadBase64 } = require("../utils/cloudinary");
      const result = await uploadBase64(image, "muna/products");
      image = result.secure_url;
    }

    let galleryUrls = [];
    if (req.files && req.files["gallery"]) {
      const { uploadStream } = require("../utils/cloudinary");
      for (const file of req.files["gallery"]) {
        const result = await uploadStream(file.buffer, "muna/products");
        galleryUrls.push(result.secure_url);
      }
    }

    // Check if item already exists in Godown (case-insensitive)
    const MasterProduct = require("../models/MasterProduct");
    let godownItem = null;
    if (name && typeof name === "string") {
      // Escape regex chars to prevent regex crashes
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      godownItem = await MasterProduct.findOne({
        status: "approved",
        name: { $regex: new RegExp(`^${escapedName}$`, "i") },
        quantity: {
          $regex: "^" + escapeSearch((quantity || "").trim()) + "$",
          $options: "i",
        },
      }).lean();
    }
    const status = godownItem ? "approved" : "pending";

    const product = await Product.create({
      name: name.trim(),
      price,
      category: resolvedCategory,
      quantity: quantity || "",
      image,
      gallery: galleryUrls,
      stock: stock || 0,
      shopId: shop._id,
      inStock:
        req.body.inStock !== undefined
          ? req.body.inStock === "true" || req.body.inStock === true
          : true,
      approvalStatus: status,
    });
    res.status(200).json(product);
  } catch (error) {
    console.error("Create Product Error:", error);
    res
      .status(error.status || (error.name === "ValidationError" ? 400 : 500))
      .json({
        message: error.status ? error.message : "Could not create this item",
      });
  }
};

const getVendorCatalog = async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    const shop = await Shop.findOne({
      vendorId: req.user._id,
      archivedAt: null,
    });
    if (!shop) return res.status(404).json({ message: "Shop not found" });
    if (req.query.paginated !== "true") {
      return res
        .status(200)
        .json(await Product.find({ shopId: shop._id }).limit(500).lean());
    }
    const filter = { shopId: shop._id };
    const search = req.query.search || "";
    if (typeof search !== "string" || search.length > 100)
      return res
        .status(400)
        .json({ message: "Search is limited to 100 characters" });
    if (search) filter.name = { $regex: escapeSearch(search), $options: "i" };
    const categories = await ItemCategory.find({
      $or: [{ isGlobal: true }, { shopId: shop._id }],
    })
      .sort({ sortOrder: 1, name: 1 })
      .lean();
    if (req.query.categoryId) {
      const category = categories.find(
        (c) => String(c._id) === req.query.categoryId,
      );
      if (!category)
        return res
          .status(400)
          .json({ message: "Category is not available to this shop" });
      filter.category = {
        $in: [category._id, String(category._id), category.name],
      };
    }
    const status = req.query.status || "all";
    if (status === "in_stock") filter.inStock = true;
    else if (status === "out_of_stock") filter.inStock = false;
    else if (status === "hidden") filter.isHidden = true;
    else if (["pending", "rejected", "approved"].includes(status))
      filter.approvalStatus = status;
    else if (status !== "all")
      return res.status(400).json({ message: "Invalid catalogue status" });
    const page = Math.max(
      1,
      Math.min(100000, Number.parseInt(req.query.page) || 1),
    );
    const limit = Math.max(
      1,
      Math.min(100, Number.parseInt(req.query.limit) || 24),
    );
    const [products, total, counts] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
      Product.aggregate([
        { $match: { shopId: shop._id } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
    ]);
    return res.json({
      products,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
      categories: categories.map((category) => ({
        ...category,
        count: counts.reduce(
          (sum, row) =>
            [String(category._id), category.name].includes(String(row._id))
              ? sum + row.count
              : sum,
          0,
        ),
      })),
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

const importMultipleProducts = async (req, res) => {
  try {
    const { masterProductIds } = req.body;
    if (
      !Array.isArray(masterProductIds) ||
      !masterProductIds.length ||
      masterProductIds.length > 100 ||
      masterProductIds.some((id) => !mongoose.isObjectIdOrHexString(id))
    ) {
      return res
        .status(400)
        .json({ message: "Select between 1 and 100 valid Godown items" });
    }
    const ids = [...new Set(masterProductIds)];
    const result = await mongoose.connection.transaction(async (session) => {
      // Serialize imports for this shop, including retries from another tab/device.
      const shop = await Shop.findOneAndUpdate(
        { vendorId: req.user._id, archivedAt: null },
        { $inc: { __v: 1 } },
        { session, returnDocument: "after" },
      );
      if (!shop) {
        const error = new Error("Shop not found");
        error.status = 404;
        throw error;
      }
      const masters = await MasterProduct.find({
        _id: { $in: ids },
        status: "approved",
      })
        .session(session)
        .lean();
      if (masters.length !== ids.length) {
        const error = new Error("Some selected items are no longer approved");
        error.status = 409;
        throw error;
      }
      const existing = await Product.find({
        shopId: shop._id,
        $or: [
          { masterProductId: { $in: ids } },
          ...masters.map((mp) => ({
            name: {
              $regex: "^\\s*" + escapeSearch(mp.name.trim()) + "\\s*$",
              $options: "i",
            },
          })),
        ],
      })
        .select("name quantity masterProductId")
        .session(session)
        .lean();
      const keys = new Set(existing.map(skuKey));
      const sources = new Set(existing.map((p) => String(p.masterProductId)));
      const categories = await ItemCategory.find({ $or: [{ isGlobal: true }, { shopId: shop._id }] })
        .sort({ isGlobal: 1 }).session(session).lean();
      const categoryMap = new Map();
      for (const category of categories) {
        const key = category.name.trim().toLowerCase();
        if (!categoryMap.has(key)) categoryMap.set(key, category);
      }
      let nextSort = Math.max(-1, ...categories.filter(category => !category.isGlobal).map(category => category.sortOrder || 0)) + 1;
      const additions = [];
      for (const mp of masters) {
        const key = skuKey(mp);
        if (sources.has(String(mp._id)) || keys.has(key)) continue;
        keys.add(key);
        const price = Number.isFinite(mp.price) && mp.price > 0 ? mp.price : 0;
        const label = String(mp.category || 'General').trim();
        if (!label || label.length > 100) throw Object.assign(new Error('A selected item has an invalid category'), { status: 409 });
        const categoryKey = label.toLowerCase();
        if (!categoryMap.has(categoryKey)) {
          const [created] = await ItemCategory.create([{ name: label, shopId: shop._id, vendorId: req.user._id,
            isGlobal: false, sortOrder: nextSort++ }], { session });
          categoryMap.set(categoryKey, created);
        }
        additions.push({
          name: mp.name,
          price,
          category: categoryMap.get(categoryKey)._id,
          quantity: mp.quantity || "",
          image: mp.image,
          gallery: mp.gallery || [],
          shopId: shop._id,
          masterProductId: mp._id,
          inStock: price > 0,
          approvalStatus: "approved",
        });
      }
      const products = additions.length
        ? await Product.insertMany(additions, { session })
        : [];
      return {
        products,
        imported: products.length,
        skipped: ids.length - products.length,
      };
    });
    return res
      .status(result.imported ? 201 : 200)
      .json({
        message: `Imported ${result.imported} items; ${result.skipped} already in catalogue`,
        ...result,
      });
  } catch (error) {
    res
      .status(error.status || 500)
      .json({
        message: error.status ? error.message : "Could not import Godown items",
      });
  }
};

const updateProduct = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id))
      return res.status(400).json({ message: "Invalid product ID" });
    const invalid = vendorInputError(req.body);
    if (invalid) return res.status(400).json({ message: invalid });
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    const shop = await Shop.findOne({
      vendorId: req.user._id,
      archivedAt: null,
    });
    if (!shop) {
      return res.status(404).json({ message: "Shop not found" });
    }
    if (product.shopId.toString() !== shop._id.toString()) {
      return res
        .status(403)
        .json({ message: "You cannot update products of another shop!" });
    }
    const identityChanged =
      (req.body.name !== undefined && req.body.name.trim() !== product.name) ||
      (req.body.quantity !== undefined &&
        req.body.quantity.trim() !== product.quantity) ||
      !!req.files?.image ||
      !!req.files?.gallery ||
      req.body.image !== undefined ||
      req.body.gallery !== undefined;
    if (identityChanged) {
      product.approvalStatus = "pending";
      product.masterProductId = undefined;
    }
    product.name = req.body.name?.trim() || product.name;
    product.price =
      req.body.price !== undefined ? req.body.price : product.price;
    if (req.body.quantity !== undefined) {
      product.quantity = req.body.quantity.trim();
    }

    // Support both categoryId (ObjectId) and legacy category (string)
    if (req.body.categoryId || req.body.category) {
      product.category = await resolveVendorCategory(req.body, shop);
    }

    // Handle image: multipart file, base64, or URL
    if (req.files && req.files["image"]) {
      const { uploadStream } = require("../utils/cloudinary");
      const result = await uploadStream(
        req.files["image"][0].buffer,
        "muna/products",
      );
      product.image = result.secure_url;
    } else if (req.body.image && req.body.image.startsWith("data:image")) {
      const { uploadBase64 } = require("../utils/cloudinary");
      const result = await uploadBase64(req.body.image, "muna/products");
      product.image = result.secure_url;
    } else if (req.body.image) {
      product.image = req.body.image;
    }

    // Handle gallery
    if (req.files && req.files["gallery"]) {
      const { uploadStream } = require("../utils/cloudinary");
      let newGallery = [];
      for (const file of req.files["gallery"]) {
        const result = await uploadStream(file.buffer, "muna/products");
        newGallery.push(result.secure_url);
      }
      product.gallery = newGallery;
    } else if (req.body.gallery) {
      // If gallery is passed as an array of strings/URLs
      product.gallery = Array.isArray(req.body.gallery)
        ? req.body.gallery
        : [req.body.gallery];
    }

    product.inStock =
      req.body.inStock !== undefined ? req.body.inStock : product.inStock;
    const updatedProduct = await product.save();
    res.status(200).json(updatedProduct);
  } catch (error) {
    res
      .status(error.status || (error.name === "ValidationError" ? 400 : 500))
      .json({
        message: error.status ? error.message : "Could not update this item",
      });
  }
};
// 4. Delete Product (Private)
const deleteProduct = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id))
      return res.status(400).json({ message: "Invalid product ID" });
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    const shop = await Shop.findOne({
      vendorId: req.user._id,
      archivedAt: null,
    });
    if (!shop) {
      return res.status(404).json({ message: "Shop not found" });
    }
    if (product.shopId.toString() !== shop._id.toString()) {
      return res
        .status(403)
        .json({ message: "You cannot delete products of another shop!" });
    }
    await product.deleteOne();
    res.status(200).json({ message: "Product deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

const getProductDetail = async (req, res) => {
    try {
        const { id } = req.params;
        
        const product = await Product.findById(id).lean();

        if (!product) {
            return res.status(404).json({ message: 'Product not found' });
        }

        // Only allow viewing if approved (or if the requester is the vendor, but customer app doesn't send token, so we restrict to approved)
        const activeShop = await Shop.exists({ _id: product.shopId, isActive: true, archivedAt: null });
        if (!activeShop || product.isHidden || (product.approvalStatus && product.approvalStatus !== 'approved')) {
            return res.status(404).json({ message: 'Product not found or pending approval' });
        }

        // Populate category manually if needed since we use mixed schema types for legacy
        if (product.category) {
            const mongoose = require('mongoose');
            if (mongoose.Types.ObjectId.isValid(product.category)) {
                const Category = require('../models/ItemCategory');
                try {
                    const catInfo = await Category.findById(product.category).lean();
                    if (catInfo) product.category = catInfo;
                } catch (err) {}
            }
        }

        res.status(200).json(product);
    } catch (error) {
        console.error("Error fetching product detail:", error);
        res.status(500).json({ message: 'Server error fetching product details' });
    }
};

module.exports = {
    getBestsellers,
    getProductsByShop,
    createProduct,
    importMultipleProducts,
    updateProduct,
    deleteProduct,
    getProductDetail,
    getVendorCatalog
};
