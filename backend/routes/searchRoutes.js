const express = require("express");
const router = express.Router();
const { globalSearch } = require("../controllers/searchController");

router.get('/places', require('../controllers/placeSearch'));

// Public search route
router.get("/", globalSearch);

module.exports = router;
