// src/routes/paintingRoutes.js
const express = require('express');
const router = express.Router();
const { isAdmin } = require('../middleware/authMiddleware');
const upload = require('../middleware/upload');
const {
    createPainting,
    getAllPaintings,
    getPaintingById,
    updatePainting,
    deletePainting,
    searchPaintings
} = require('../controllers/paintingController');
const { movePaintingOrder, reorderPaintings } = require('../controllers/legacyDisplayOrderController');

// Public routes (no authentication required)
router.get('/paintings', getAllPaintings);
router.get('/paintings/search', searchPaintings);
router.get('/paintings/:id', getPaintingById);

// Admin-only routes (authentication required)
router.post('/paintings', isAdmin, upload, createPainting);
router.put('/paintings/reorder', isAdmin, reorderPaintings);
router.put('/paintings/order', isAdmin, movePaintingOrder);
router.put('/paintings/:id', isAdmin, upload, updatePainting);
router.delete('/paintings/:id', isAdmin, deletePainting);

module.exports = router;
