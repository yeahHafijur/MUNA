const jwt = require('jsonwebtoken');
const User = require('../models/User');

const socketAuth = async (socket, next) => {
    try {
        const token = socket.handshake.auth?.token || socket.request.cookies?.token;
        if (!token) return next(new Error('Authentication required'));
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        const user = await User.findById(decoded.id).select('_id role tokenVersion');
        if (!user || decoded.tv !== user.tokenVersion) return next(new Error('Invalid token'));
        socket.user = user;
        next();
    } catch { next(new Error('Invalid token')); }
};

module.exports = { socketAuth };
