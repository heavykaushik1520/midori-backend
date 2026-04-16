// src/routes/bottleArtRoutes.js

const express = require("express");
const router = express.Router();

const { isAdmin } = require("../middleware/authMiddleware");
const upload = require("../middleware/upload");

const {
  createBottleArt,
  getAllBottleArts,
  getBottleArtById,
  updateBottleArt,
  deleteBottleArt,
  searchBottleArts,
} = require("../controllers/bottleArtController");
const { moveBottleArtOrder, reorderBottleArts } = require("../controllers/legacyDisplayOrderController");

// Public routes
router.get("/bottle-arts", getAllBottleArts);
router.get("/bottle-arts/search", searchBottleArts);
router.get("/bottle-arts/:id", getBottleArtById);

// Admin routes
router.post("/bottle-arts", isAdmin, upload, createBottleArt);
router.put("/bottle-arts/reorder", isAdmin, reorderBottleArts);
router.put("/bottle-arts/order", isAdmin, moveBottleArtOrder);
router.put("/bottle-arts/:id", isAdmin, upload, updateBottleArt);
router.delete("/bottle-arts/:id", isAdmin, deleteBottleArt);

module.exports = router;