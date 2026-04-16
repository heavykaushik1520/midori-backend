const express = require("express");
const categoriesPublicRoutes = require("./categoriesPublicRoutes");
const adminCategoriesRoutes = require("./adminCategoriesRoutes");
const adminCategoryUploadRoutes = require("./adminCategoryUploadRoutes");

const router = express.Router();

router.use(categoriesPublicRoutes);
router.use(adminCategoriesRoutes);
router.use(adminCategoryUploadRoutes);

module.exports = router;
