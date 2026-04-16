const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { isAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

const uploadDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname || "").toLowerCase();
    cb(null, `category-product-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (!file.mimetype || !file.mimetype.startsWith("image/")) {
    return cb(new Error("Only image files are allowed."));
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { files: 10, fileSize: 20 * 1024 * 1024 },
});

router.post("/admin/upload", isAdmin, (req, res) => {
  upload.array("images", 10)(req, res, (error) => {
    if (error) {
      return res.status(400).json({ message: error.message || "Invalid upload request." });
    }

    const files = req.files || [];
    if (files.length < 1 || files.length > 10) {
      return res.status(400).json({ message: "Upload 1 to 10 images per request." });
    }

    const urls = files.map((file) => `/uploads/${file.filename}`);
    return res.status(200).json({ urls });
  });
});

module.exports = router;
