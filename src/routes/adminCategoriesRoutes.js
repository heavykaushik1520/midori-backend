const express = require("express");
const { isAdmin } = require("../middleware/authMiddleware");
const { initCategoryProductModels } = require("../models/categoryProductRegistry");
const { sequelize } = require("../config/db");
const slugify = require("../utils/slugify");

const router = express.Router();

router.use(isAdmin);
router.use(async (req, res, next) => {
  try {
    await initCategoryProductModels();
    return next();
  } catch (error) {
    return res.status(500).json({ message: "Failed to initialize category/product models." });
  }
});

function validateImageGallery(imageGallery) {
  if (imageGallery === undefined || imageGallery === null) {
    return null;
  }
  if (!Array.isArray(imageGallery)) {
    return "imageGallery must be an array with 1-10 items.";
  }
  if (imageGallery.length < 1 || imageGallery.length > 10) {
    return "imageGallery must be an array with 1-10 items.";
  }
  return null;
}

function parseAndValidatePrice(rawPrice) {
  const normalized =
    typeof rawPrice === "string" ? Number.parseFloat(rawPrice.trim()) : Number(rawPrice);

  if (!Number.isFinite(normalized) || normalized < 0) {
    return { error: "Product price must be a non-negative number." };
  }

  return { value: Number(normalized.toFixed(2)) };
}

router.post("/admin/categories", async (req, res) => {
  try {
    const { Category } = await initCategoryProductModels();
    const name = (req.body.name || "").trim();

    if (!name) {
      return res.status(400).json({ message: "Category name is required." });
    }

    const slug = slugify(name);
    if (!slug) {
      return res.status(400).json({ message: "Invalid category name for slug generation." });
    }

    const existing = await Category.findOne({ where: { slug } });
    if (existing) {
      return res.status(400).json({ message: "Category slug already exists." });
    }

    const category = await Category.create({ name, slug });
    return res.status(201).json(category);
  } catch (error) {
    return res.status(500).json({ message: "Failed to create category." });
  }
});

router.put("/admin/categories/:id", async (req, res) => {
  try {
    const { Category } = await initCategoryProductModels();
    const category = await Category.findByPk(req.params.id);

    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    const name = (req.body.name || "").trim();
    let slug = (req.body.slug || "").trim();
    if (!name) {
      return res.status(400).json({ message: "Category name is required." });
    }

    if (!slug) {
      slug = slugify(name);
    } else {
      slug = slugify(slug);
    }

    if (!slug) {
      return res.status(400).json({ message: "Valid slug is required." });
    }

    const duplicate = await Category.findOne({
      where: { slug },
    });
    if (duplicate && duplicate.id !== category.id) {
      return res.status(400).json({ message: "Category slug already exists." });
    }

    await category.update({ name, slug });
    return res.status(200).json(category);
  } catch (error) {
    return res.status(500).json({ message: "Failed to update category." });
  }
});

router.delete("/admin/categories/:id", async (req, res) => {
  try {
    const { Category } = await initCategoryProductModels();
    const category = await Category.findByPk(req.params.id);

    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    await category.destroy();
    return res.status(200).json({ message: "Category deleted successfully." });
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete category." });
  }
});

router.post("/admin/categories/:categoryId/products", async (req, res) => {
  try {
    const { Category, Product } = await initCategoryProductModels();
    const category = await Category.findByPk(req.params.categoryId);
    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    const name = (req.body.name || "").trim();
    if (!name) {
      return res.status(400).json({ message: "Product name is required." });
    }
    const priceValidation = parseAndValidatePrice(req.body.price);
    if (priceValidation.error) {
      return res.status(400).json({ message: priceValidation.error });
    }

    const galleryError = validateImageGallery(req.body.imageGallery);
    if (galleryError) {
      return res.status(400).json({ message: galleryError });
    }

    const categoryId = Number(req.params.categoryId);
    const maxOrder = await Product.max("displayOrder", { where: { categoryId } });
    const displayOrder = maxOrder == null ? 0 : Number(maxOrder) + 1;

    const product = await Product.create({
      categoryId,
      name,
      slug: slugify(req.body.slug || name),
      description: req.body.description || null,
      price: priceValidation.value,
      thumbnailImage: req.body.thumbnailImage || null,
      imageGallery: req.body.imageGallery || null,
      displayOrder,
    });

    return res.status(201).json(product);
  } catch (error) {
    return res.status(500).json({ message: "Failed to create product." });
  }
});

router.put("/admin/categories/:categoryId/products/reorder", async (req, res) => {
  try {
    const { Category, Product } = await initCategoryProductModels();
    const categoryId = Number(req.params.categoryId);
    const category = await Category.findByPk(categoryId);
    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    const productIds = req.body.productIds;
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ message: "productIds must be a non-empty array." });
    }

    const normalizedIds = productIds.map((id) => Number(id));
    if (normalizedIds.some((id) => !Number.isInteger(id) || id < 1)) {
      return res.status(400).json({ message: "Each product id must be a positive integer." });
    }
    if (new Set(normalizedIds).size !== normalizedIds.length) {
      return res.status(400).json({ message: "productIds must not contain duplicates." });
    }

    const inCategory = await Product.findAll({
      where: { categoryId },
      attributes: ["id"],
    });
    const idSet = new Set(inCategory.map((p) => p.id));
    if (normalizedIds.length !== idSet.size) {
      return res
        .status(400)
        .json({ message: "productIds must list every product in this category exactly once." });
    }
    for (const id of normalizedIds) {
      if (!idSet.has(id)) {
        return res.status(400).json({ message: "One or more product ids do not belong to this category." });
      }
    }

    const t = await sequelize.transaction();
    try {
      for (let i = 0; i < normalizedIds.length; i++) {
        await Product.update(
          { displayOrder: i },
          { where: { id: normalizedIds[i], categoryId }, transaction: t }
        );
      }
      await t.commit();
    } catch (err) {
      await t.rollback();
      throw err;
    }

    return res.status(200).json({ message: "Product order updated." });
  } catch (error) {
    return res.status(500).json({ message: "Failed to reorder products." });
  }
});

router.put("/admin/categories/:categoryId/products/:id", async (req, res) => {
  try {
    const { Category, Product } = await initCategoryProductModels();
    const category = await Category.findByPk(req.params.categoryId);
    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    const product = await Product.findOne({
      where: {
        id: req.params.id,
        categoryId: req.params.categoryId,
      },
    });
    if (!product) {
      return res.status(404).json({ message: "Product not found." });
    }

    const name = (req.body.name || "").trim();
    if (!name) {
      return res.status(400).json({ message: "Product name is required." });
    }
    const priceValidation = parseAndValidatePrice(req.body.price);
    if (priceValidation.error) {
      return res.status(400).json({ message: priceValidation.error });
    }

    const galleryError = validateImageGallery(req.body.imageGallery);
    if (galleryError) {
      return res.status(400).json({ message: galleryError });
    }

    await product.update({
      name,
      slug: slugify(req.body.slug || name),
      description: req.body.description || null,
      price: priceValidation.value,
      thumbnailImage: req.body.thumbnailImage || null,
      imageGallery: req.body.imageGallery || null,
    });

    return res.status(200).json(product);
  } catch (error) {
    return res.status(500).json({ message: "Failed to update product." });
  }
});

router.delete("/admin/categories/:categoryId/products/:id", async (req, res) => {
  try {
    const { Category, Product } = await initCategoryProductModels();
    const category = await Category.findByPk(req.params.categoryId);
    if (!category) {
      return res.status(404).json({ message: "Category not found." });
    }

    const product = await Product.findOne({
      where: {
        id: req.params.id,
        categoryId: req.params.categoryId,
      },
    });
    if (!product) {
      return res.status(404).json({ message: "Product not found." });
    }

    await product.destroy();
    return res.status(200).json({ message: "Product deleted successfully." });
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete product." });
  }
});

module.exports = router;
