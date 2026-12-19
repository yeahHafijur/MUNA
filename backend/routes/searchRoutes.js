const express = require("express");
const router = express.Router();
const { globalSearch } = require("../controllers/searchController");

router.get('/places', require('../controllers/placeSearch'));

router.post('/places/reverse', require('../controllers/placeSearch').reverse);

// Public search route
router.get("/", globalSearch);

module.exports = router;
