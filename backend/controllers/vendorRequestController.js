const VendorRequest = require('../models/VendorRequest');
const mongoose = require('mongoose');

// Create a new vendor request
const createVendorRequest = async (req, res) => {
    try {
        const { name, shopName, phone, address, vendorEmail, shopCategoryId, shopCategory, udyamNumber, shopLat, shopLng, openTime, closeTime } = req.body;

        if (!name || !shopName || !phone || !address) {
            return res.status(400).json({ message: "Name, shopName, phone, and address are required" });
        }

        // Check if user already has a pending request
        const existingRequest = await VendorRequest.findOne({ userId: req.user._id, status: 'pending' });
        if (existingRequest) {
            return res.status(400).json({ message: "You already have a pending request. Please wait for our team to contact you." });
        }

        let shopImageUrl = '';
        if (req.file) {
            const { uploadStream } = require('../utils/cloudinary');
            const result = await uploadStream(req.file.buffer, 'muna/vendor-requests');
            shopImageUrl = result.secure_url;
        }

        const vendorRequest = await VendorRequest.create({
            userId: req.user._id,
            name: name.trim(),
            shopName: shopName.trim(),
            phone: phone.trim(),
            address: address.trim(),
            vendorEmail: vendorEmail?.trim(),
            shopCategoryId,
            shopCategory: shopCategory?.trim(),
            udyamNumber: udyamNumber?.trim(),
            shopLat,
            shopLng,
            openTime: openTime || '09:00',
            closeTime: closeTime || '21:00',
            shopImage: shopImageUrl
        });

        res.status(201).json({ message: "Request submitted successfully", vendorRequest });
    } catch (error) {
        console.error("Error creating vendor request:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Get all vendor requests (Admin only)
const getVendorRequests = async (req, res) => {
    try {
        const requests = await VendorRequest.find().populate('userId', 'name email').populate('shopId', 'name isActive archivedAt').sort({ createdAt: -1 }).lean();
        res.set('Cache-Control', 'private, no-store');
        res.status(200).json(requests);
    } catch (error) {
        console.error("Error fetching vendor requests:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Update request status (Admin only)
const updateVendorRequestStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ message: 'Invalid request ID' });
        const validStatuses = ['pending', 'contacted', 'rejected'];

        if (!validStatuses.includes(status)) {
            return res.status(400).json({ message: "Invalid status" });
        }

        const request = await VendorRequest.findOneAndUpdate(
            { _id: req.params.id, status: { $ne: 'approved' } },
            { status },
            { returnDocument: 'after' }
        );

        if (!request) {
            return res.status(409).json({ message: "Request not found or already approved. Manage the linked shop instead." });
        }

        res.status(200).json({ message: "Status updated", request });
    } catch (error) {
        console.error("Error updating status:", error);
        res.status(500).json({ message: "Server error" });
    }
};

module.exports = {
    createVendorRequest,
    getVendorRequests,
    updateVendorRequestStatus
};
