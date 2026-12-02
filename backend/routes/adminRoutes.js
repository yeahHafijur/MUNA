const express = require('express');
const router = express.Router();
const { onboardVendorAndShop, broadcastNotification } = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');
const { validateUploadedImages } = upload;
const { getAdminOverview, getAdminShop } = require('../controllers/adminWorkspaceController');

router.get('/overview', protect, authorize('super_admin'), getAdminOverview);
router.get('/shops/:id', protect, authorize('super_admin'), getAdminShop);

// Route to onboard a new vendor and their shop
// /api/admin/onboard
router.post('/onboard', protect, authorize('super_admin'), upload.single('image'), validateUploadedImages, onboardVendorAndShop);

// Route to broadcast notification to users
// /api/admin/broadcast
router.post('/broadcast', protect, authorize('super_admin'), broadcastNotification);

module.exports = router;
