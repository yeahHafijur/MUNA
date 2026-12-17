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
        socket.authExpiresAt = decoded.exp ? decoded.exp * 1000 : null;
        next();
    } catch { next(new Error('Invalid token')); }
};

const currentSocketUser = async socket => {
    const user = await User.findById(socket.user?._id).select('tokenVersion');
    const valid = user && user.tokenVersion === socket.user.tokenVersion && (!socket.authExpiresAt || socket.authExpiresAt > Date.now());
    if (!valid) socket.disconnect(true);
    return !!valid;
};

module.exports = { socketAuth, currentSocketUser };
