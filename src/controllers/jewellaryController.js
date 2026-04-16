// src/controllers/jewellaryController.js
const { Op } = require("sequelize");
const Jewellary = require("../models/jewellary");
const fs = require("fs");
const path = require("path");
const { resolveLegacyGalleryUpdate } = require("../utils/legacyGalleryUpdate");

// Create a new jewellary item
async function createJewellary(req, res) {
    try {
        const { title, description, careInstructions, price } = req.body;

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

        if (!careInstructions || typeof careInstructions !== "string" || !careInstructions.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Care instructions are required." 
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

        // Check if jewellary with same title already exists
        const existingJewellary = await Jewellary.findOne({
            where: {
                title: title.trim()
            }
        });

        if (existingJewellary) {
            return res.status(409).json({ 
                success: false,
                message: "Jewellary item with this title already exists." 
            });
        }

        // Prepare image paths
        const thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        const images = galleryFiles.map(file => `/uploads/images/${file.filename}`);

        const maxOrder = await Jewellary.max("displayOrder");
        const displayOrder = maxOrder == null ? 0 : Number(maxOrder) + 1;

        const jewellaryData = {
            title: title.trim(),
            description: description.trim(),
            careInstructions: careInstructions.trim(),
            price: parseFloat(price),
            thumbnailImage,
            images: images, // Will be automatically JSON stringified by the model setter
            displayOrder,
        };

        const newJewellary = await Jewellary.create(jewellaryData);

        // Fetch the created jewellary with parsed images
        const createdJewellary = await Jewellary.findByPk(newJewellary.id);

        res.status(201).json({
            success: true,
            message: "Jewellary item created successfully",
            data: createdJewellary
        });

    } catch (error) {
        console.error("Error creating jewellary:", error);
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ 
                success: false,
                message: "Jewellary item with this title already exists." 
            });
        }
        res.status(500).json({ 
            success: false,
            message: "Failed to create jewellary item", 
            error: error.message 
        });
    }
}

// Get all jewellary items with pagination
async function getAllJewellary(req, res) {
    try {
        const { page = 1, limit = 12, search, sortBy = 'displayOrder', sortOrder = 'ASC' } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);
        
        const where = {};
        
        // Search functionality
        if (search) {
            where[Op.or] = [
                { title: { [Op.like]: `%${search}%` } },
                { description: { [Op.like]: `%${search}%` } },
                { careInstructions: { [Op.like]: `%${search}%` } }
            ];
        }

        const validSortFields = ['createdAt', 'updatedAt', 'title', 'price', 'displayOrder'];
        const sortField = validSortFields.includes(sortBy) ? sortBy : 'displayOrder';
        const dir = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        const order =
            sortField === 'displayOrder'
                ? [['displayOrder', dir], ['createdAt', 'DESC']]
                : [[sortField, dir]];

        const { count, rows: jewellaryItems } = await Jewellary.findAndCountAll({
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
                jewellaryItems: jewellaryItems
            }
        });
    } catch (error) {
        console.error("Error fetching jewellary items:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch jewellary items", 
            error: error.message 
        });
    }
}

// Get jewellary by ID
async function getJewellaryById(req, res) {
    try {
        const { id } = req.params;
        
        const jewellary = await Jewellary.findByPk(id);
        
        if (!jewellary) {
            return res.status(404).json({ 
                success: false,
                message: "Jewellary item not found" 
            });
        }
        
        res.status(200).json({
            success: true,
            data: jewellary
        });
    } catch (error) {
        console.error(`Error fetching jewellary with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch jewellary item", 
            error: error.message 
        });
    }
}

// Update jewellary
async function updateJewellary(req, res) {
    try {
        const { id } = req.params;
        const { title, description, careInstructions, price } = req.body;

        const jewellary = await Jewellary.findByPk(id);
        if (!jewellary) {
            return res.status(404).json({ 
                success: false,
                message: "Jewellary item not found" 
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
        if (careInstructions && typeof careInstructions === "string" && careInstructions.trim()) {
            updatePayload.careInstructions = careInstructions.trim();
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
            if (jewellary.thumbnailImage) {
                const imagePath = jewellary.thumbnailImage.startsWith('/') 
                    ? jewellary.thumbnailImage.substring(1) 
                    : jewellary.thumbnailImage;
                const oldThumbnailPath = path.join(__dirname, '..', imagePath);
                if (fs.existsSync(oldThumbnailPath)) {
                    fs.unlinkSync(oldThumbnailPath);
                }
            }
            updatePayload.thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        }

        const galleryDecision = resolveLegacyGalleryUpdate({
            currentImages: jewellary.images || [],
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

        await Jewellary.update(updatePayload, {
            where: { id: id },
        });

        const updatedJewellary = await Jewellary.findByPk(id);

        res.status(200).json({
            success: true,
            message: "Jewellary item updated successfully",
            data: updatedJewellary
        });
    } catch (error) {
        console.error(`Error updating jewellary with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to update jewellary item", 
            error: error.message 
        });
    }
}

// Delete jewellary
async function deleteJewellary(req, res) {
    try {
        const { id } = req.params;

        const jewellary = await Jewellary.findByPk(id);
        if (!jewellary) {
            return res.status(404).json({ 
                success: false,
                message: "Jewellary item not found" 
            });
        }

        // Delete associated images
        if (jewellary.thumbnailImage) {
            const imagePath = jewellary.thumbnailImage.startsWith('/') 
                ? jewellary.thumbnailImage.substring(1) 
                : jewellary.thumbnailImage;
            const thumbnailPath = path.join(__dirname, '..', imagePath);
            if (fs.existsSync(thumbnailPath)) {
                fs.unlinkSync(thumbnailPath);
            }
        }

        const images = jewellary.images || [];
        images.forEach(imagePath => {
            const cleanPath = imagePath.startsWith('/') 
                ? imagePath.substring(1) 
                : imagePath;
            const fullPath = path.join(__dirname, '..', cleanPath);
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
            }
        });

        await Jewellary.destroy({
            where: { id: id },
        });

        res.status(200).json({
            success: true,
            message: "Jewellary item deleted successfully",
            data: {
                id: jewellary.id,
                title: jewellary.title
            }
        });
    } catch (error) {
        console.error(`Error deleting jewellary with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to delete jewellary item", 
            error: error.message 
        });
    }
}

// Search jewellary items
async function searchJewellary(req, res) {
    try {
        const { q, page = 1, limit = 12 } = req.query;
        
        if (!q || !q.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Please provide a search query." 
            });
        }

        const offset = (parseInt(page) - 1) * parseInt(limit);

        const { count, rows: jewellaryItems } = await Jewellary.findAndCountAll({
            where: {
                [Op.or]: [
                    { title: { [Op.like]: `%${q}%` } },
                    { description: { [Op.like]: `%${q}%` } },
                    { careInstructions: { [Op.like]: `%${q}%` } }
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
                jewellaryItems: jewellaryItems
            }
        });
    } catch (error) {
        console.error("Error searching jewellary items:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to search jewellary items", 
            error: error.message 
        });
    }
}

module.exports = {
    createJewellary,
    getAllJewellary,
    getJewellaryById,
    updateJewellary,
    deleteJewellary,
    searchJewellary,
};
