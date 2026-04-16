// src/controllers/keyHolderController.js
const { Op } = require("sequelize");
const KeyHolder = require("../models/keyHolder");
const fs = require("fs");
const path = require("path");
const { resolveLegacyGalleryUpdate } = require("../utils/legacyGalleryUpdate");

// Create a new key holder item
async function createKeyHolder(req, res) {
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

        // if (!careInstructions || typeof careInstructions !== "string" || !careInstructions.trim()) {
        //     return res.status(400).json({ 
        //         success: false,
        //         message: "Care instructions are required." 
        //     });
        // }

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

        // Check if key holder with same title already exists
        const existingKeyHolder = await KeyHolder.findOne({
            where: {
                title: title.trim()
            }
        });

        if (existingKeyHolder) {
            return res.status(409).json({ 
                success: false,
                message: "Key holder item with this title already exists." 
            });
        }

        // Prepare image paths
        const thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        const images = galleryFiles.map(file => `/uploads/images/${file.filename}`);

        const maxOrder = await KeyHolder.max("displayOrder");
        const displayOrder = maxOrder == null ? 0 : Number(maxOrder) + 1;

        const keyHolderData = {
            title: title.trim(),
            description: description.trim(),
            careInstructions: careInstructions ? careInstructions.trim() : "",
            price: parseFloat(price),
            thumbnailImage,
            images: images, // Will be automatically JSON stringified by the model setter
            displayOrder,
        };

        const newKeyHolder = await KeyHolder.create(keyHolderData);

        // Fetch the created key holder with parsed images
        const createdKeyHolder = await KeyHolder.findByPk(newKeyHolder.id);

        res.status(201).json({
            success: true,
            message: "Key holder item created successfully",
            data: createdKeyHolder
        });

    } catch (error) {
        console.error("Error creating key holder:", error);
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ 
                success: false,
                message: "Key holder item with this title already exists." 
            });
        }
        res.status(500).json({ 
            success: false,
            message: "Failed to create key holder item", 
            error: error.message 
        });
    }
}

// Get all key holder items with pagination
async function getAllKeyHolders(req, res) {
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

        const { count, rows: keyHolderItems } = await KeyHolder.findAndCountAll({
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
                keyHolderItems: keyHolderItems
            }
        });
    } catch (error) {
        console.error("Error fetching key holder items:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch key holder items", 
            error: error.message 
        });
    }
}

// Get key holder by ID
async function getKeyHolderById(req, res) {
    try {
        const { id } = req.params;
        
        const keyHolder = await KeyHolder.findByPk(id);
        
        if (!keyHolder) {
            return res.status(404).json({ 
                success: false,
                message: "Key holder item not found" 
            });
        }
        
        res.status(200).json({
            success: true,
            data: keyHolder
        });
    } catch (error) {
        console.error(`Error fetching key holder with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch key holder item", 
            error: error.message 
        });
    }
}

// Update key holder
async function updateKeyHolder(req, res) {
    try {
        const { id } = req.params;
        const { title, description, careInstructions, price } = req.body;

        const keyHolder = await KeyHolder.findByPk(id);
        if (!keyHolder) {
            return res.status(404).json({ 
                success: false,
                message: "Key holder item not found" 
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
            if (keyHolder.thumbnailImage) {
                const imagePath = keyHolder.thumbnailImage.startsWith('/') 
                    ? keyHolder.thumbnailImage.substring(1) 
                    : keyHolder.thumbnailImage;
                const oldThumbnailPath = path.join(__dirname, '..', imagePath);
                if (fs.existsSync(oldThumbnailPath)) {
                    fs.unlinkSync(oldThumbnailPath);
                }
            }
            updatePayload.thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        }

        const galleryDecision = resolveLegacyGalleryUpdate({
            currentImages: keyHolder.images || [],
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

        await KeyHolder.update(updatePayload, {
            where: { id: id },
        });

        const updatedKeyHolder = await KeyHolder.findByPk(id);

        res.status(200).json({
            success: true,
            message: "Key holder item updated successfully",
            data: updatedKeyHolder
        });
    } catch (error) {
        console.error(`Error updating key holder with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to update key holder item", 
            error: error.message 
        });
    }
}

// Delete key holder
async function deleteKeyHolder(req, res) {
    try {
        const { id } = req.params;

        const keyHolder = await KeyHolder.findByPk(id);
        if (!keyHolder) {
            return res.status(404).json({ 
                success: false,
                message: "Key holder item not found" 
            });
        }

        // Delete associated images
        if (keyHolder.thumbnailImage) {
            const imagePath = keyHolder.thumbnailImage.startsWith('/') 
                ? keyHolder.thumbnailImage.substring(1) 
                : keyHolder.thumbnailImage;
            const thumbnailPath = path.join(__dirname, '..', imagePath);
            if (fs.existsSync(thumbnailPath)) {
                fs.unlinkSync(thumbnailPath);
            }
        }

        const images = keyHolder.images || [];
        images.forEach(imagePath => {
            const cleanPath = imagePath.startsWith('/') 
                ? imagePath.substring(1) 
                : imagePath;
            const fullPath = path.join(__dirname, '..', cleanPath);
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
            }
        });

        await KeyHolder.destroy({
            where: { id: id },
        });

        res.status(200).json({
            success: true,
            message: "Key holder item deleted successfully",
            data: {
                id: keyHolder.id,
                title: keyHolder.title
            }
        });
    } catch (error) {
        console.error(`Error deleting key holder with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to delete key holder item", 
            error: error.message 
        });
    }
}

// Search key holder items
async function searchKeyHolders(req, res) {
    try {
        const { q, page = 1, limit = 12 } = req.query;
        
        if (!q || !q.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Please provide a search query." 
            });
        }

        const offset = (parseInt(page) - 1) * parseInt(limit);

        const { count, rows: keyHolderItems } = await KeyHolder.findAndCountAll({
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
                keyHolderItems: keyHolderItems
            }
        });
    } catch (error) {
        console.error("Error searching key holder items:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to search key holder items", 
            error: error.message 
        });
    }
}

module.exports = {
    createKeyHolder,
    getAllKeyHolders,
    getKeyHolderById,
    updateKeyHolder,
    deleteKeyHolder,
    searchKeyHolders,
};
