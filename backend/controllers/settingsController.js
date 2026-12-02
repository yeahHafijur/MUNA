const Settings = require('../models/Settings');

// Get Navbar Message
const getNavbarMessage = async (req, res) => {
    try {
        let setting = await Settings.findOne({ key: 'navbarMessage' });
        const configured = !!setting;
        if (!setting) {
            // Default fallback
            setting = { value: { line1: 'Your local market,', line2: 'delivered in minutes ⚡' } };
        }
        res.status(200).json({ ...setting.value, configured });
    } catch (error) {
        console.error("Error fetching navbar message:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Update Navbar Message
const updateNavbarMessage = async (req, res) => {
    try {
        const { line1, line2 } = req.body;
        if (![line1, line2].every(value => typeof value === 'string' && value.trim().length <= 100)) {
            return res.status(400).json({ message: 'Header lines must be text of at most 100 characters' });
        }
        
        let setting = await Settings.findOne({ key: 'navbarMessage' });
        
        if (setting) {
            setting.value = { line1: line1.trim(), line2: line2.trim() };
            setting.markModified('value');
            await setting.save();
        } else {
            setting = await Settings.create({
                key: 'navbarMessage',
                value: { line1: line1.trim(), line2: line2.trim() }
            });
        }
        
        res.status(200).json({ message: "Navbar message updated successfully", data: setting.value });
    } catch (error) {
        console.error("Error updating navbar message:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Get Featured Items (array of master product IDs for homepage carousel)
const getFeaturedItems = async (req, res) => {
    try {
        const MasterProduct = require('../models/MasterProduct');
        let setting = await Settings.findOne({ key: 'featuredItems' });
        if (!setting || !Array.isArray(setting.value)) {
            return res.status(200).json([]);
        }
        // Fetch actual product data for the stored IDs
        const products = await MasterProduct.find({ _id: { $in: setting.value }, status: 'approved' });
        // Maintain the saved order
        const ordered = setting.value
            .map(id => products.find(p => p._id.toString() === id.toString()))
            .filter(Boolean);
        res.status(200).json(ordered);
    } catch (error) {
        console.error("Error fetching featured items:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Update Featured Items (Super Admin only)
const updateFeaturedItems = async (req, res) => {
    try {
        const { itemIds } = req.body; // Array of master product IDs
        const mongoose = require('mongoose');
        if (!Array.isArray(itemIds) || itemIds.length > 24 || !itemIds.every(id => mongoose.isObjectIdOrHexString(id))) {
            return res.status(400).json({ message: 'Select up to 24 valid Godown products' });
        }
        const ids = [...new Set(itemIds.map(String))];
        const approved = await require('../models/MasterProduct').countDocuments({ _id: { $in: ids }, status: 'approved' });
        if (approved !== ids.length) return res.status(400).json({ message: 'Only approved Godown products can be featured' });
        let setting = await Settings.findOne({ key: 'featuredItems' });
        if (setting) {
            setting.value = ids;
            setting.markModified('value');
            await setting.save();
        } else {
            setting = await Settings.create({
                key: 'featuredItems',
                value: ids
            });
        }
        res.status(200).json({ message: "Featured items updated", data: setting.value });
    } catch (error) {
        console.error("Error updating featured items:", error);
        res.status(500).json({ message: "Server error" });
    }
};

module.exports = {
    getNavbarMessage,
    updateNavbarMessage,
    getFeaturedItems,
    updateFeaturedItems
};
