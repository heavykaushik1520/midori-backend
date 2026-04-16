// src/controllers/bottleArtController.js

const { Op } = require("sequelize");
const BottleArt = require("../models/bottleArt");
const fs = require("fs");
const path = require("path");
const { resolveLegacyGalleryUpdate } = require("../utils/legacyGalleryUpdate");

// =========================
// Helper Functions
// =========================

// Convert stored DB image URL to actual physical file path
function getPhysicalImagePath(imageUrl) {
  const fileName = path.basename(imageUrl);
  return path.join(__dirname, "..", "uploads", "images", fileName);
}

// Safe file delete helper
function deleteFileIfExists(imageUrl) {
  if (!imageUrl) return;

  const filePath = getPhysicalImagePath(imageUrl);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

// =========================
// Create Bottle Art
// =========================
async function createBottleArt(req, res) {
  try {
    const { title, description } = req.body;

    const thumbnailFile = req.files?.["thumbnailImage"]?.[0];
    // Upload middleware provides gallery images under "images" (same as other categories)
    const galleryFiles = req.files?.["images"];

    // Validations
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title is required and must be a valid string.",
      });
    }

    if (!description || typeof description !== "string" || !description.trim()) {
      return res.status(400).json({
        success: false,
        message: "Description is required and must be a valid string.",
      });
    }

    if (!thumbnailFile) {
      return res.status(400).json({
        success: false,
        message: "Thumbnail image is required.",
      });
    }

    if (!galleryFiles || galleryFiles.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one gallery image is required.",
      });
    }

    // Duplicate title check
    const existingBottleArt = await BottleArt.findOne({
      where: { title: title.trim() },
    });

    if (existingBottleArt) {
      return res.status(409).json({
        success: false,
        message: "Bottle art with this title already exists.",
      });
    }

    // Build image URLs
    const thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
    const galleryImage = galleryFiles.map(
      (file) => `/uploads/images/${file.filename}`
    );

    const maxOrder = await BottleArt.max("displayOrder");
    const displayOrder = maxOrder == null ? 0 : Number(maxOrder) + 1;

    // Create record
    const bottleArt = await BottleArt.create({
      title: title.trim(),
      description: description.trim(),
      thumbnailImage,
      galleryImage,
      displayOrder,
    });

    const createdBottleArt = await BottleArt.findByPk(bottleArt.id);

    return res.status(201).json({
      success: true,
      message: "Bottle art created successfully.",
      data: createdBottleArt,
    });
  } catch (error) {
    console.error("Error creating bottle art:", error);

    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(409).json({
        success: false,
        message: "Bottle art with this title already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create bottle art.",
      error: error.message,
    });
  }
}

// =========================
// Get All Bottle Arts
// =========================
async function getAllBottleArts(req, res) {
  try {
    const {
      page = 1,
      limit = 12,
      search,
      sortBy = "displayOrder",
      sortOrder = "ASC",
    } = req.query;

    const parsedPage = parseInt(page, 10);
    const parsedLimit = parseInt(limit, 10);
    const offset = (parsedPage - 1) * parsedLimit;

    const where = {};

    if (search && search.trim()) {
      where[Op.or] = [
        { title: { [Op.like]: `%${search.trim()}%` } },
        { description: { [Op.like]: `%${search.trim()}%` } },
      ];
    }

    const validSortFields = ["createdAt", "updatedAt", "title", "displayOrder"];
    const safeSortBy = validSortFields.includes(sortBy) ? sortBy : "displayOrder";
    const safeSortOrder = sortOrder.toUpperCase() === "ASC" ? "ASC" : "DESC";
    const orderClause =
      safeSortBy === "displayOrder"
        ? [["displayOrder", safeSortOrder], ["createdAt", "DESC"]]
        : [[safeSortBy, safeSortOrder]];

    const { count, rows } = await BottleArt.findAndCountAll({
      where,
      limit: parsedLimit,
      offset,
      order: orderClause,
    });

    return res.status(200).json({
      success: true,
      data: {
        totalItems: count,
        totalPages: Math.ceil(count / parsedLimit),
        currentPage: parsedPage,
        itemsPerPage: parsedLimit,
        bottleArts: rows,
      },
    });
  } catch (error) {
    console.error("Error fetching bottle arts:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch bottle arts.",
      error: error.message,
    });
  }
}

// =========================
// Get Bottle Art By ID
// =========================
async function getBottleArtById(req, res) {
  try {
    const { id } = req.params;

    const bottleArt = await BottleArt.findByPk(id);

    if (!bottleArt) {
      return res.status(404).json({
        success: false,
        message: "Bottle art not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: bottleArt,
    });
  } catch (error) {
    console.error(`Error fetching bottle art with ID ${req.params.id}:`, error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch bottle art.",
      error: error.message,
    });
  }
}

// =========================
// Update Bottle Art
// =========================
async function updateBottleArt(req, res) {
  try {
    const { id } = req.params;
    const { title, description } = req.body;

    const bottleArt = await BottleArt.findByPk(id);

    if (!bottleArt) {
      return res.status(404).json({
        success: false,
        message: "Bottle art not found.",
      });
    }

    const thumbnailFile = req.files?.["thumbnailImage"]?.[0];
    // Upload middleware provides gallery images under "images" (same as other categories)
    const galleryFiles = req.files?.["images"];

    const updatePayload = {};

    // Title update + duplicate check
    if (title && typeof title === "string" && title.trim()) {
      const trimmedTitle = title.trim();

      if (trimmedTitle !== bottleArt.title) {
        const existingBottleArt = await BottleArt.findOne({
          where: {
            title: trimmedTitle,
            id: { [Op.ne]: id },
          },
        });

        if (existingBottleArt) {
          return res.status(409).json({
            success: false,
            message: "Another bottle art with this title already exists.",
          });
        }
      }

      updatePayload.title = trimmedTitle;
    }

    // Description update
    if (description && typeof description === "string" && description.trim()) {
      updatePayload.description = description.trim();
    }

    // Thumbnail update
    if (thumbnailFile) {
      if (bottleArt.thumbnailImage) {
        deleteFileIfExists(bottleArt.thumbnailImage);
      }

      updatePayload.thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
    }

    const galleryDecision = resolveLegacyGalleryUpdate({
      currentImages: bottleArt.galleryImage || [],
      retainedImagesRaw: req.body.existingImages,
      uploadedFiles: galleryFiles,
    });
    if (galleryDecision.error) {
      return res.status(400).json({
        success: false,
        message: galleryDecision.error,
      });
    }
    if (galleryDecision.shouldUpdate) {
      galleryDecision.removedImages.forEach((imgUrl) => deleteFileIfExists(imgUrl));
      updatePayload.galleryImage = galleryDecision.nextImages;
    }

    await BottleArt.update(updatePayload, {
      where: { id },
    });

    const updatedBottleArt = await BottleArt.findByPk(id);

    return res.status(200).json({
      success: true,
      message: "Bottle art updated successfully.",
      data: updatedBottleArt,
    });
  } catch (error) {
    console.error(`Error updating bottle art with ID ${req.params.id}:`, error);

    return res.status(500).json({
      success: false,
      message: "Failed to update bottle art.",
      error: error.message,
    });
  }
}

// =========================
// Delete Bottle Art
// =========================
async function deleteBottleArt(req, res) {
  try {
    const { id } = req.params;

    const bottleArt = await BottleArt.findByPk(id);

    if (!bottleArt) {
      return res.status(404).json({
        success: false,
        message: "Bottle art not found.",
      });
    }

    // Delete thumbnail
    if (bottleArt.thumbnailImage) {
      deleteFileIfExists(bottleArt.thumbnailImage);
    }

    // Delete gallery images
    const gallery = bottleArt.galleryImage || [];
    gallery.forEach((imgUrl) => deleteFileIfExists(imgUrl));

    // Delete record
    await BottleArt.destroy({
      where: { id },
    });

    return res.status(200).json({
      success: true,
      message: "Bottle art deleted successfully.",
      data: {
        id: bottleArt.id,
        title: bottleArt.title,
      },
    });
  } catch (error) {
    console.error(`Error deleting bottle art with ID ${req.params.id}:`, error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete bottle art.",
      error: error.message,
    });
  }
}

// =========================
// Search Bottle Arts
// =========================
async function searchBottleArts(req, res) {
  try {
    const { q, page = 1, limit = 12 } = req.query;

    if (!q || !q.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a search query.",
      });
    }

    const parsedPage = parseInt(page, 10);
    const parsedLimit = parseInt(limit, 10);
    const offset = (parsedPage - 1) * parsedLimit;

    const { count, rows } = await BottleArt.findAndCountAll({
      where: {
        [Op.or]: [
          { title: { [Op.like]: `%${q.trim()}%` } },
          { description: { [Op.like]: `%${q.trim()}%` } },
        ],
      },
      limit: parsedLimit,
      offset,
      order: [["createdAt", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      data: {
        totalItems: count,
        totalPages: Math.ceil(count / parsedLimit),
        currentPage: parsedPage,
        itemsPerPage: parsedLimit,
        query: q.trim(),
        bottleArts: rows,
      },
    });
  } catch (error) {
    console.error("Error searching bottle arts:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to search bottle arts.",
      error: error.message,
    });
  }
}

module.exports = {
  createBottleArt,
  getAllBottleArts,
  getBottleArtById,
  updateBottleArt,
  deleteBottleArt,
  searchBottleArts,
};