const moment = require('moment-timezone');

const dayRange = (date, timezone = 'Asia/Kolkata') => {
    const day = moment.tz(date, 'YYYY-MM-DD', true, timezone);
    if (!moment.tz.zone(timezone) || !day.isValid()) {
        const error = new Error('Use a valid date in YYYY-MM-DD format');
        error.statusCode = 400;
        throw error;
    }
    return { $gte: day.clone().startOf('day').toDate(), $lt: day.clone().add(1, 'day').startOf('day').toDate() };
};

module.exports = { dayRange };
