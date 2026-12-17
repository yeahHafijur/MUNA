const express = require('express');
const router = express.Router();
const { getChatSessions, getSession, startSession, getMessages, readMessages, sendMessage, getUnreadCount } = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const { rateLimit } = require('express-rate-limit');
const messageLimiter = rateLimit({ windowMs: 60000, limit: 40, keyGenerator: req => String(req.user._id), message: { message: 'Please slow down before sending more messages.' } });

// All chat routes are protected
router.use(protect);

router.get('/unread-count', getUnreadCount);
router.get('/sessions', getChatSessions);
router.post('/sessions', startSession);
router.get('/sessions/:sessionId', getSession);
router.put('/sessions/:sessionId/read', readMessages);
router.get('/sessions/:sessionId/messages', getMessages);
router.post('/sessions/:sessionId/messages', messageLimiter, sendMessage);

module.exports = router;
