const mongoose = require('mongoose');
const fail = (status, message) => {
    throw Object.assign(new Error(message), { status });
};
const validId = (value) =>
    typeof value === 'string' && mongoose.isObjectIdOrHexString(value);
const pagination = (query) => ({
    page: Math.max(1, Math.min(100000, Number.parseInt(query.page) || 1)),
    limit: Math.max(1, Math.min(50, Number.parseInt(query.limit) || 20)),
});
const escapeSearch = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const requestId = (value) => {
    if (
        value !== undefined &&
        (typeof value !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(value))
    )
        fail(400, 'Invalid retry identifier');
    return value;
};
const sendError = (res, error) =>
    res
        .status(
            error.status ||
                (['ValidationError', 'CastError'].includes(error.name)
                    ? 400
                    : 500),
        )
        .json({
            message: error.status
                ? error.message
                : 'Could not complete this marketplace request. Please retry.',
        });
const publicItem = (item) => {
    const row = item.toObject ? item.toObject() : { ...item };
    delete row.clientRequestId;
    delete row.requestHash;
    delete row.imagePublicId;
    delete row.__v;
    if (row.location?.coordinates)
        row.location = {
            type: 'Point',
            coordinates: row.location.coordinates.map((value) =>
                Number(value.toFixed(3)),
            ),
        };
    if (typeof row.distanceMeters === 'number') {
        row.distanceKm = Number((row.distanceMeters / 1000).toFixed(1));
        delete row.distanceMeters;
    }
    return row;
};
module.exports = {
    fail,
    validId,
    pagination,
    escapeSearch,
    requestId,
    sendError,
    publicItem,
};
