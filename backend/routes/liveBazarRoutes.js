const express = require('express');
const router = express.Router();
const { postItem, getNearbyItems, getMyItems, updateStatus, deleteItem, getItemById } = require('../controllers/liveBazarController');
const { protect } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');
const { validateUploadedImages } = upload;
const { rateLimit } = require('express-rate-limit');
const postLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, keyGenerator: req => String(req.user._id), message: { message: 'Too many listings. Please try again later.' } });

// Public route to get nearby items
router.get('/', getNearbyItems);

// Protected routes
router.post('/', protect, postLimiter, upload.single('image'), validateUploadedImages, postItem);
router.get('/me', protect, getMyItems);
router.put('/:id/status', protect, updateStatus);
router.delete('/:id', protect, deleteItem);
router.get('/:id', getItemById);

module.exports = router;
