// src/routes/craftRoutes.js
const express = require('express');
const router = express.Router();
const { isAdmin } = require('../middleware/authMiddleware');
const upload = require('../middleware/upload');
const {
    createCraft,
    getAllCrafts,
    getCraftById,
    updateCraft,
    deleteCraft,
    searchCrafts
} = require('../controllers/craftController');
const { moveCraftOrder, reorderCrafts } = require('../controllers/legacyDisplayOrderController');

// Public routes (no authentication required)
router.get('/crafts', getAllCrafts);
router.get('/crafts/search', searchCrafts);
router.get('/crafts/:id', getCraftById);

// Admin-only routes (authentication required)
router.post('/crafts', isAdmin, upload, createCraft);
router.put('/crafts/reorder', isAdmin, reorderCrafts);
router.put('/crafts/order', isAdmin, moveCraftOrder);
router.put('/crafts/:id', isAdmin, upload, updateCraft);
router.delete('/crafts/:id', isAdmin, deleteCraft);

module.exports = router;
