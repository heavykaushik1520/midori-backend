const express = require("express");
const { initCategoryProductModels } = require("../models/categoryProductRegistry");

const router = express.Router();

router.use(async (req, res, next) => {
  try {
    await initCategoryProductModels();
    return next();
  } catch (error) {
    return res.status(500).json({ message: "Failed to initialize category/product models." });
  }
});

router.get("/categories", async (req, res) => {
  try {
    const { Category } = await initCategoryProductModels();
    const categories = await Category.findAll({
      attributes: ["id", "name", "slug"],
      order: [["name", "ASC"]],
    });
    return res.status(200).json(categories);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch categories." });
  }
});

router.get("/categories/:slug", async (req, res) => {
  try {
    const { Category, Product } = await initCategoryProductModels();
    const category = await Category.findOne({
      where: { slug: req.params.slug },
      attributes: ["id", "name", "slug"],
      include: [
        {
          model: Product,
          as: "products",
          attributes: [
            "id",
            "categoryId",
            "name",
            "slug",
            "description",
            "price",
            "thumbnailImage",
            "imageGallery",
            "displayOrder",
          ],
        },
      ],
      order: [
        [{ model: Product, as: "products" }, "displayOrder", "ASC"],
        [{ model: Product, as: "products" }, "createdAt", "DESC"],
      ],
    });

    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    return res.status(200).json(category);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch category details." });
  }
});

module.exports = router;
