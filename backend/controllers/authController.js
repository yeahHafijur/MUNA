const jwt = require("jsonwebtoken");
const User = require('../models/User');
const mongoose = require('mongoose');

const locationSnapshot = user => ({ savedLocations: user.savedLocations || [], locationsVersion: user.locationsVersion || 0 });
const locationInput = body => {
    const location = require('../utils/delivery').coordinates(body.lat, body.lng);
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80 || !location ||
        (body.address !== undefined && (typeof body.address !== 'string' || body.address.length > 1000))) return null;
    return { name: body.name.trim(), ...location, address: (body.address || '').trim() };
};
const clearAuthCookie = res => res.cookie('token', '', { httpOnly: true, expires: new Date(0),
    secure: process.env.NODE_ENV === 'production', sameSite: 'strict' });



// Generate Token
const generateToken = (id, role, tokenVersion) => {
    return jwt.sign({ id, role, tv: tokenVersion }, process.env.JWT_SECRET, {
        expiresIn: '7d',
    });
};

// Google Sign-In: Verify Google credential token and login/register user
const { OAuth2Client } = require('google-auth-library');
const googleClient = new OAuth2Client();
// Web and native apps may use separate OAuth audiences. Only trust server configuration.
const googleAudiences = (process.env.GOOGLE_CLIENT_ID || '').split(',').map(id => id.trim()).filter(Boolean);

const googleLogin = async (req, res) => {
    const { credential } = req.body;

    if (typeof credential !== 'string' || !credential || credential.length > 10000) {
        return res.status(400).json({ message: "Google credential is required" });
    }
    if (!googleAudiences.length) return res.status(503).json({ message: 'Google sign-in is not configured on the server' });

    try {
        const ticket = await googleClient.verifyIdToken({
            idToken: credential,
            audience: googleAudiences,
        });
        const payload = ticket.getPayload();

        if (!payload) {
            return res.status(401).json({ message: "Invalid Google token" });
        }

        const { email, name, picture, sub: googleId } = payload;

        if (!email || !googleId || payload.email_verified !== true) {
            return res.status(400).json({ message: "No email address found in Google account" });
        }

        const normalizedEmail = email.trim().toLowerCase();
        let user = await User.findOne({ googleId });
        if (!user) {
            user = await User.findOne({ email: normalizedEmail });
            if (user?.googleId && user.googleId !== googleId) {
                return res.status(409).json({ message: 'This email is linked to a different Google account. Please contact support.' });
            }
        }

        if (!user) {
            // Create new user from Google info
            user = await User.create({
                name: name || "Google User",
                email: normalizedEmail,
                googleId: googleId,
                profilePic: picture,
                role: "customer"
            });
            console.log(`[Google Auth] New user registered: ${email}`);
        } else {
            // Update existing user with Google info if missing
            if (!user.googleId) {
                user.googleId = googleId;
            }
            if (picture && !user.profilePic) {
                user.profilePic = picture;
            }
            await user.save();
        }

        const token = generateToken(user._id, user.role, user.tokenVersion);

        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict', // Use strict to prevent CSRF
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
        });

        res.status(200).json({
            message: "Login successful!",
            _id: user._id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            role: user.role,
            profilePic: user.profilePic,
            savedLocations: user.savedLocations,
            locationsVersion: user.locationsVersion || 0,
            token: token
        });

    } catch (error) {
        console.error('[Google Auth]', error.name);
        res.status(error.code === 11000 ? 409 : 401).json({ message: 'Google login failed. Please sign in again.' });
    }
};

// Removed savePlayerId logic
// Save a new location for the user
const saveLocation = async (req, res) => {
    try {
        const location = locationInput(req.body || {});
        const requestedId = req.body?.locationId;
        if (!location || (requestedId !== undefined && !mongoose.isObjectIdOrHexString(requestedId))) return res.status(400).json({ message: 'Enter a valid label, address and coordinates' });
        const id = requestedId ? new mongoose.Types.ObjectId(requestedId) : new mongoose.Types.ObjectId();
        const user = await User.findOneAndUpdate({ _id: req.user._id, 'savedLocations._id': { $ne: id },
            $expr: { $lt: [{ $size: { $ifNull: ['$savedLocations', []] } }, 20] } },
            { $push: { savedLocations: { _id: id, ...location } }, $inc: { locationsVersion: 1 } },
            { returnDocument: 'after', runValidators: true });
        if (!user) {
            const current = await User.findById(req.user._id).select('savedLocations locationsVersion');
            if (!current) return res.status(404).json({ message: 'User not found' });
            const existing = current.savedLocations.id(id);
            if (existing) {
                if (Object.entries(location).some(([key, value]) => existing[key] !== value)) return res.status(409).json({ message: 'This address was already saved with different details. Refresh before editing.' });
                return res.json({ message: 'Address already saved', ...locationSnapshot(current) });
            }
            return res.status(400).json({ message: 'You can save up to 20 locations' });
        }
        return res.json({ message: 'Location saved successfully', ...locationSnapshot(user) });
    } catch (error) {
        console.error('[SaveLocation]', error.name);
        res.status(500).json({ message: "Server error" });
    }
};

// Delete a saved location
const deleteLocation = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isObjectIdOrHexString(id)) return res.status(400).json({ message: 'Invalid address ID' });
        const user = await User.findOneAndUpdate({ _id: req.user._id, 'savedLocations._id': id },
            { $pull: { savedLocations: { _id: id } }, $inc: { locationsVersion: 1 } }, { returnDocument: 'after' });
        if (!user) return res.status(404).json({ message: 'Address not found in your account' });
        return res.json({ message: 'Location deleted successfully', ...locationSnapshot(user) });
    } catch (error) {
        console.error('[DeleteLocation]', error.name);
        res.status(500).json({ message: "Server error" });
    }
};

const updateLocation = async (req, res) => {
    try {
        const location = locationInput(req.body || {});
        const version = req.body?.version;
        if (!location || !mongoose.isObjectIdOrHexString(req.params.id) ||
            (version !== undefined && (!Number.isSafeInteger(version) || version < 0))) return res.status(400).json({ message: 'Invalid address details' });
        const filter = { _id: req.user._id, 'savedLocations._id': req.params.id };
        if (version !== undefined) filter.$expr = { $eq: [{ $ifNull: ['$locationsVersion', 0] }, version] };
        const user = await User.findOneAndUpdate(filter, { $set: Object.fromEntries(Object.entries(location).map(([key, value]) => ['savedLocations.$.' + key, value])),
            $inc: { locationsVersion: 1 } }, { returnDocument: 'after', runValidators: true });
        if (!user) {
            const exists = await User.exists({ _id: req.user._id, 'savedLocations._id': req.params.id });
            return res.status(exists ? 409 : 404).json({ message: exists ? 'Addresses changed on another screen. Refresh before saving.' : 'Address not found in your account' });
        }
        return res.json({ message: 'Address updated', ...locationSnapshot(user) });
    } catch { return res.status(500).json({ message: 'Could not update this address' }); }
};

// Save FCM token for push notifications
const saveFcmToken = async (req, res) => {
    try {
        const { fcmToken } = req.body;
        if (!fcmToken) {
            return res.status(400).json({ message: "FCM token is required" });
        }

        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: "User not found" });

        if (!user.fcmTokens) {
            user.fcmTokens = [];
        }

        // Add token if not already present
        if (!user.fcmTokens.includes(fcmToken)) {
            // Keep only the latest 5 tokens to prevent unbounded growth
            if (user.fcmTokens.length >= 5) {
                user.fcmTokens.shift();
            }
            user.fcmTokens.push(fcmToken);
            await user.save();
        }

        res.status(200).json({ message: "FCM token saved successfully" });
    } catch (error) {
        console.error("[SaveFcmToken] Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

// Update user profile (Name & Email)
const updateProfile = async (req, res) => {
    try {
        const { name, email, phone } = req.body;
        
        if (typeof name !== 'string' || !name.trim() || name.length > 120) {
            return res.status(400).json({ message: "Name is required" });
        }
        
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: "User not found" });

        if (email !== undefined && (typeof email !== 'string' || email.trim().toLowerCase() !== user.email)) {
            return res.status(400).json({ message: 'Your sign-in email is managed by Google and cannot be changed here' });
        }

        if (phone !== undefined && (typeof phone !== 'string' || !/^\d{10}$/.test(phone.trim()))) {
            return res.status(400).json({ message: 'Enter a valid 10-digit phone number' });
        }
        if (phone && phone.trim() !== user.phone) {
            const trimmedPhone = phone.trim();
            const existing = await User.findOne({ phone: trimmedPhone });
            if (existing && existing._id.toString() !== user._id.toString()) {
                return res.status(400).json({ message: "This phone number is already registered" });
            }
            user.phone = trimmedPhone;
        }

        user.name = name.trim();
        
        await user.save();

        res.status(200).json({ 
            message: "Profile updated successfully", 
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                profilePic: user.profilePic,
                savedLocations: user.savedLocations,
                locationsVersion: user.locationsVersion || 0
            }
        });
    } catch (error) {
        console.error('[UpdateProfile]', error.name);
        res.status(error.code === 11000 ? 409 : 500).json({ message: error.code === 11000 ? 'This phone number is already registered' : 'Server error' });
    }
};

// Delete User Account
const deleteAccount = async (req, res) => {
    try {
        await mongoose.connection.transaction(async session => {
            // Checkout writes the same user before inserting an order.
            const user = await User.findByIdAndUpdate(req.user._id, { $inc: { __v: 1 } }, { session, returnDocument: 'after' });
            if (!user) throw Object.assign(new Error('User not found'), { status: 404 });
            if (user.role !== 'customer' || await require('../models/Shop').exists({ vendorId: user._id, archivedAt: null }).session(session)) throw Object.assign(new Error('Contact support to close a business or administrator account'), { status: 403 });
            if (await require('../models/Order').exists({ customerId: user._id, status: { $in: ['pending', 'accepted', 'preparing', 'out_for_delivery'] } }).session(session)) throw Object.assign(new Error('Complete or cancel your active orders before deleting your account'), { status: 409 });
            await require('../models/VendorFeedback').deleteMany({ customerId: user._id }, { session });
            await user.deleteOne({ session });
        });
        try { req.app.get('socketio')?.in(`user:${req.user._id}`).disconnectSockets(true); }
        catch { console.error('[DeleteAccount] Socket disconnect failed after deletion'); }
        clearAuthCookie(res);
        return res.json({ message: 'Account deleted. Existing order records are retained.' });
    } catch (error) {
        return res.status(error.status || 500).json({ message: error.status ? error.message : 'Could not delete this account' });
    }
};

const addToWishlist = async (req, res) => {
    try {
        const userId = req.user.id || req.user._id; 
        const productId = req.params.id;

        await User.findByIdAndUpdate(userId, {
            $addToSet: { wishlist: productId }
        });

        res.status(200).json({ message: 'Added to wishlist' });
    } catch (error) {
        console.error("Error adding to wishlist:", error);
        res.status(500).json({ message: 'Server error' });
    }
};

const removeFromWishlist = async (req, res) => {
    try {
        const userId = req.user.id || req.user._id;
        const productId = req.params.id;

        await User.findByIdAndUpdate(userId, {
            $pull: { wishlist: productId }
        });

        res.status(200).json({ message: 'Removed from wishlist' });
    } catch (error) {
        console.error("Error removing from wishlist:", error);
        res.status(500).json({ message: 'Server error' });
    }
};

const getWishlist = async (req, res) => {
    try {
        const userId = req.user.id || req.user._id;
        const user = await User.findById(userId).populate({
            path: 'wishlist',
            populate: { path: 'category' } // Just in case we need category details
        });
        
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.status(200).json(user.wishlist);
    } catch (error) {
        console.error("Error fetching wishlist:", error);
        res.status(500).json({ message: 'Server error fetching wishlist' });
    }
};

const logout = async (req, res) => {
    clearAuthCookie(res);
    try {
        // Best-effort FCM token cleanup (req.user may be available if token is valid)
        const { fcmToken } = req.body || {};
        if (req.user) {
            if (fcmToken) {
                const { removeFcmToken } = require('../utils/notificationService');
                try { await removeFcmToken(req.user._id, fcmToken); }
                catch { console.error('[Logout] Push-token cleanup failed'); }
            }
            // Revoke this session's token so it can't be replayed if stolen
            await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
            req.app.get('socketio')?.in(`user:${req.user._id}`).disconnectSockets(true);
        }

        res.status(200).json({ message: 'Logged out successfully' });
    } catch (error) {
        console.error('[Logout]', error.name);
        res.status(503).json({ message: 'Cookie cleared, but server session revocation could not be confirmed' });
    }
};

const getSession = (req, res) => {
    const { _id, name, email, phone, role, profilePic, savedLocations, locationsVersion } = req.user;
    res.set('Cache-Control', 'no-store');
    res.status(200).json({ _id, name, email, phone, role, profilePic, savedLocations, locationsVersion: locationsVersion || 0 });
};

const getLocations = async (req, res) => {
    try {
        const userId = req.user.id || req.user._id;
        const user = await User.findById(userId);
        
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        res.status(200).json(req.query.snapshot === 'true' ? locationSnapshot(user) : user.savedLocations || []);
    } catch (error) {
        console.error("Error fetching locations:", error);
        res.status(500).json({ message: 'Server error fetching locations' });
    }
};

module.exports = {
    getSession,
    googleLogin,
    logout,
    saveLocation,
    deleteLocation,
    updateLocation,
    getLocations,
    saveFcmToken,
    updateProfile,
    deleteAccount,
    addToWishlist,
    removeFromWishlist,
    getWishlist
};
