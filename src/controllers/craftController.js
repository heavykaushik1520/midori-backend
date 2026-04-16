// src/controllers/craftController.js
const { Op } = require("sequelize");
const Craft = require("../models/craft");
const fs = require("fs");
const path = require("path");
const { resolveLegacyGalleryUpdate } = require("../utils/legacyGalleryUpdate");

// Create a new craft item
async function createCraft(req, res) {
    try {
        const { title, description, price } = req.body;

        // Files are already handled by middleware
        const thumbnailFile = req.files?.['thumbnailImage']?.[0];
        const galleryFiles = req.files?.['images'];

        // Validation
        if (!title || typeof title !== "string" || !title.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Title is required and must be a valid string." 
            });
        }

        if (!description || typeof description !== "string" || !description.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Description is required." 
            });
        }

        if (!price || isNaN(price) || parseFloat(price) < 0) {
            return res.status(400).json({ 
                success: false,
                message: "Valid price is required and must be a non-negative number." 
            });
        }

        // Thumbnail is required
        if (!thumbnailFile) {
            return res.status(400).json({ 
                success: false,
                message: "Thumbnail image is required." 
            });
        }

        // Images are required (at least 1)
        if (!galleryFiles || galleryFiles.length === 0) {
            return res.status(400).json({ 
                success: false,
                message: "At least one gallery image is required." 
            });
        }

        // Check if craft with same title already exists
        const existingCraft = await Craft.findOne({
            where: {
                title: title.trim()
            }
        });

        if (existingCraft) {
            return res.status(409).json({ 
                success: false,
                message: "Craft item with this title already exists." 
            });
        }

        // Prepare image paths
        const thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        const images = galleryFiles.map(file => `/uploads/images/${file.filename}`);

        const maxOrder = await Craft.max("displayOrder");
        const displayOrder = maxOrder == null ? 0 : Number(maxOrder) + 1;

        const craftData = {
            title: title.trim(),
            description: description.trim(),
            price: parseFloat(price),
            thumbnailImage,
            images: images, // Will be automatically JSON stringified by the model setter
            displayOrder,
        };

        const newCraft = await Craft.create(craftData);

        // Fetch the created craft with parsed images
        const createdCraft = await Craft.findByPk(newCraft.id);

        res.status(201).json({
            success: true,
            message: "Craft item created successfully",
            data: createdCraft
        });

    } catch (error) {
        console.error("Error creating craft:", error);
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ 
                success: false,
                message: "Craft item with this title already exists." 
            });
        }
        res.status(500).json({ 
            success: false,
            message: "Failed to create craft item", 
            error: error.message 
        });
    }
}

// Get all craft items with pagination
async function getAllCrafts(req, res) {
    try {
        const { page = 1, limit = 12, search, sortBy = 'displayOrder', sortOrder = 'ASC' } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);
        
        const where = {};
        
        // Search functionality
        if (search) {
            where[Op.or] = [
                { title: { [Op.like]: `%${search}%` } },
                { description: { [Op.like]: `%${search}%` } }
            ];
        }

        const validSortFields = ['createdAt', 'updatedAt', 'title', 'price', 'displayOrder'];
        const sortField = validSortFields.includes(sortBy) ? sortBy : 'displayOrder';
        const dir = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        const order =
            sortField === 'displayOrder'
                ? [['displayOrder', dir], ['createdAt', 'DESC']]
                : [[sortField, dir]];

        const { count, rows: craftItems } = await Craft.findAndCountAll({
            limit: parseInt(limit),
            offset: offset,
            where,
            order,
        });

        res.status(200).json({
            success: true,
            data: {
                totalItems: count,
                totalPages: Math.ceil(count / parseInt(limit)),
                currentPage: parseInt(page),
                itemsPerPage: parseInt(limit),
                craftItems: craftItems
            }
        });
    } catch (error) {
        console.error("Error fetching craft items:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch craft items", 
            error: error.message 
        });
    }
}

// Get craft by ID
async function getCraftById(req, res) {
    try {
        const { id } = req.params;
        
        const craft = await Craft.findByPk(id);
        
        if (!craft) {
            return res.status(404).json({ 
                success: false,
                message: "Craft item not found" 
            });
        }
        
        res.status(200).json({
            success: true,
            data: craft
        });
    } catch (error) {
        console.error(`Error fetching craft with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch craft item", 
            error: error.message 
        });
    }
}

// Update craft
async function updateCraft(req, res) {
    try {
        const { id } = req.params;
        const { title, description, price } = req.body;

        const craft = await Craft.findByPk(id);
        if (!craft) {
            return res.status(404).json({ 
                success: false,
                message: "Craft item not found" 
            });
        }

        const thumbnailFile = req.files?.['thumbnailImage']?.[0];
        const galleryFiles = req.files?.['images'];

        const updatePayload = {};

        // Update text fields
        if (title && typeof title === "string" && title.trim()) {
            updatePayload.title = title.trim();
        }
        if (description && typeof description === "string" && description.trim()) {
            updatePayload.description = description.trim();
        }
        if (price !== undefined) {
            if (isNaN(price) || parseFloat(price) < 0) {
                return res.status(400).json({ 
                    success: false,
                    message: "Price must be a valid non-negative number." 
                });
            }
            updatePayload.price = parseFloat(price);
        }

        // Update thumbnail if provided
        if (thumbnailFile) {
            // Delete old thumbnail if exists
            if (craft.thumbnailImage) {
                const imagePath = craft.thumbnailImage.startsWith('/') 
                    ? craft.thumbnailImage.substring(1) 
                    : craft.thumbnailImage;
                const oldThumbnailPath = path.join(__dirname, '..', imagePath);
                if (fs.existsSync(oldThumbnailPath)) {
                    fs.unlinkSync(oldThumbnailPath);
                }
            }
            updatePayload.thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        }

        const galleryDecision = resolveLegacyGalleryUpdate({
            currentImages: craft.images || [],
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
            galleryDecision.removedImages.forEach(imagePath => {
                const cleanPath = imagePath.startsWith('/')
                    ? imagePath.substring(1)
                    : imagePath;
                const fullPath = path.join(__dirname, '..', cleanPath);
                if (fs.existsSync(fullPath)) {
                    fs.unlinkSync(fullPath);
                }
            });
            updatePayload.images = galleryDecision.nextImages;
        }

        await Craft.update(updatePayload, {
            where: { id: id },
        });

        const updatedCraft = await Craft.findByPk(id);

        res.status(200).json({
            success: true,
            message: "Craft item updated successfully",
            data: updatedCraft
        });
    } catch (error) {
        console.error(`Error updating craft with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to update craft item", 
            error: error.message 
        });
    }
}

// Delete craft
async function deleteCraft(req, res) {
    try {
        const { id } = req.params;

        const craft = await Craft.findByPk(id);
        if (!craft) {
            return res.status(404).json({ 
                success: false,
                message: "Craft item not found" 
            });
        }

        // Delete associated images
        if (craft.thumbnailImage) {
            const imagePath = craft.thumbnailImage.startsWith('/') 
                ? craft.thumbnailImage.substring(1) 
                : craft.thumbnailImage;
            const thumbnailPath = path.join(__dirname, '..', imagePath);
            if (fs.existsSync(thumbnailPath)) {
                fs.unlinkSync(thumbnailPath);
            }
        }

        const images = craft.images || [];
        images.forEach(imagePath => {
            const cleanPath = imagePath.startsWith('/') 
                ? imagePath.substring(1) 
                : imagePath;
            const fullPath = path.join(__dirname, '..', cleanPath);
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
            }
        });

        await Craft.destroy({
            where: { id: id },
        });

        res.status(200).json({
            success: true,
            message: "Craft item deleted successfully",
            data: {
                id: craft.id,
                title: craft.title
            }
        });
    } catch (error) {
        console.error(`Error deleting craft with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to delete craft item", 
            error: error.message 
        });
    }
}

// Search craft items
async function searchCrafts(req, res) {
    try {
        const { q, page = 1, limit = 12 } = req.query;
        
        if (!q || !q.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Please provide a search query." 
            });
        }

        const offset = (parseInt(page) - 1) * parseInt(limit);

        const { count, rows: craftItems } = await Craft.findAndCountAll({
            where: {
                [Op.or]: [
                    { title: { [Op.like]: `%${q}%` } },
                    { description: { [Op.like]: `%${q}%` } }
                ]
            },
            limit: parseInt(limit),
            offset: offset,
            order: [['createdAt', 'DESC']],
        });

        res.status(200).json({
            success: true,
            data: {
                totalItems: count,
                totalPages: Math.ceil(count / parseInt(limit)),
                currentPage: parseInt(page),
                itemsPerPage: parseInt(limit),
                query: q,
                craftItems: craftItems
            }
        });
    } catch (error) {
        console.error("Error searching craft items:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to search craft items", 
            error: error.message 
        });
    }
}

module.exports = {
    createCraft,
    getAllCrafts,
    getCraftById,
    updateCraft,
    deleteCraft,
    searchCrafts,
};
