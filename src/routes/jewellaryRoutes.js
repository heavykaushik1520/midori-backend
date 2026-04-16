// src/routes/jewellaryRoutes.js
const express = require('express');
const router = express.Router();
const { isAdmin } = require('../middleware/authMiddleware');
const upload = require('../middleware/upload');
const {
    createJewellary,
    getAllJewellary,
    getJewellaryById,
    updateJewellary,
    deleteJewellary,
    searchJewellary
} = require('../controllers/jewellaryController');
const { moveJewellaryOrder, reorderJewellaryItems } = require('../controllers/legacyDisplayOrderController');

// Public routes (no authentication required)
router.get('/jewellary', getAllJewellary);
router.get('/jewellary/search', searchJewellary);
router.get('/jewellary/:id', getJewellaryById);

// Admin-only routes (authentication required)
router.post('/jewellary', isAdmin, upload, createJewellary);
router.put('/jewellary/reorder', isAdmin, reorderJewellaryItems);
router.put('/jewellary/order', isAdmin, moveJewellaryOrder);
router.put('/jewellary/:id', isAdmin, upload, updateJewellary);
router.delete('/jewellary/:id', isAdmin, deleteJewellary);

module.exports = router;
