// src/routes/keyHolderRoutes.js
const express = require('express');
const router = express.Router();
const { isAdmin } = require('../middleware/authMiddleware');
const upload = require('../middleware/upload');
const {
    createKeyHolder,
    getAllKeyHolders,
    getKeyHolderById,
    updateKeyHolder,
    deleteKeyHolder,
    searchKeyHolders
} = require('../controllers/keyHolderController');
const { moveKeyHolderOrder, reorderKeyHolders } = require('../controllers/legacyDisplayOrderController');

// Public routes (no authentication required)
router.get('/keyholders', getAllKeyHolders);
router.get('/keyholders/search', searchKeyHolders);
router.get('/keyholders/:id', getKeyHolderById);

// Admin-only routes (authentication required)
router.post('/keyholders', isAdmin, upload, createKeyHolder);
router.put('/keyholders/reorder', isAdmin, reorderKeyHolders);
router.put('/keyholders/order', isAdmin, moveKeyHolderOrder);
router.put('/keyholders/:id', isAdmin, upload, updateKeyHolder);
router.delete('/keyholders/:id', isAdmin, deleteKeyHolder);

module.exports = router;
