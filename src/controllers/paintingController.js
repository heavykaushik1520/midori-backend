// src/controllers/paintingController.js
const { Op } = require("sequelize");
const Painting = require("../models/painting");
const fs = require("fs");
const path = require("path");
const { resolveLegacyGalleryUpdate } = require("../utils/legacyGalleryUpdate");

// Create a new painting
async function createPainting(req, res) {
    try {
        const { title, description, medium, size, price } = req.body;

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

        // Check if painting with same title already exists
        const existingPainting = await Painting.findOne({
            where: {
                title: title.trim()
            }
        });

        if (existingPainting) {
            return res.status(409).json({ 
                success: false,
                message: "Painting with this title already exists." 
            });
        }

        // Prepare image paths
        const thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        const images = galleryFiles.map(file => `/uploads/images/${file.filename}`);

        const maxOrder = await Painting.max("displayOrder");
        const displayOrder = maxOrder == null ? 0 : Number(maxOrder) + 1;

        const paintingData = {
            title: title.trim(),
            description: description.trim(),
            price: parseFloat(price),
            thumbnailImage,
            images: images, // Will be automatically JSON stringified by the model setter
            medium: medium ? medium.trim() : null,
            size: size ? size.trim() : null,
            displayOrder,
        };

        const newPainting = await Painting.create(paintingData);

        // Fetch the created painting with parsed images
        const createdPainting = await Painting.findByPk(newPainting.id);

        res.status(201).json({
            success: true,
            message: "Painting created successfully",
            data: createdPainting
        });

    } catch (error) {
        console.error("Error creating painting:", error);
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ 
                success: false,
                message: "Painting with this title already exists." 
            });
        }
        res.status(500).json({ 
            success: false,
            message: "Failed to create painting", 
            error: error.message 
        });
    }
}

// Get all paintings with pagination
async function getAllPaintings(req, res) {
    try {
        const { page = 1, limit = 12, search, sortBy = 'displayOrder', sortOrder = 'ASC' } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);
        
        const where = {};
        
        // Search functionality
        if (search) {
            where[Op.or] = [
                { title: { [Op.like]: `%${search}%` } },
                { description: { [Op.like]: `%${search}%` } },
                { medium: { [Op.like]: `%${search}%` } }
            ];
        }

        const validSortFields = ['createdAt', 'updatedAt', 'title', 'price', 'displayOrder'];
        const sortField = validSortFields.includes(sortBy) ? sortBy : 'displayOrder';
        const dir = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        const order =
            sortField === 'displayOrder'
                ? [['displayOrder', dir], ['createdAt', 'DESC']]
                : [[sortField, dir]];

        const { count, rows: paintings } = await Painting.findAndCountAll({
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
                paintings: paintings
            }
        });
    } catch (error) {
        console.error("Error fetching paintings:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch paintings", 
            error: error.message 
        });
    }
}

// Get painting by ID
async function getPaintingById(req, res) {
    try {
        const { id } = req.params;
        
        const painting = await Painting.findByPk(id);
        
        if (!painting) {
            return res.status(404).json({ 
                success: false,
                message: "Painting not found" 
            });
        }
        
        res.status(200).json({
            success: true,
            data: painting
        });
    } catch (error) {
        console.error(`Error fetching painting with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to fetch painting", 
            error: error.message 
        });
    }
}

// Update painting
async function updatePainting(req, res) {
    try {
        const { id } = req.params;
        const { title, description, medium, size, price } = req.body;

        const painting = await Painting.findByPk(id);
        if (!painting) {
            return res.status(404).json({ 
                success: false,
                message: "Painting not found" 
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
        if (medium !== undefined) {
            updatePayload.medium = medium ? medium.trim() : null;
        }
        if (size !== undefined) {
            updatePayload.size = size ? size.trim() : null;
        }

        // Update thumbnail if provided
        if (thumbnailFile) {
            // Delete old thumbnail if exists
            if (painting.thumbnailImage) {
                const imagePath = painting.thumbnailImage.startsWith('/') 
                    ? painting.thumbnailImage.substring(1) 
                    : painting.thumbnailImage;
                const oldThumbnailPath = path.join(__dirname, '..', imagePath);
                if (fs.existsSync(oldThumbnailPath)) {
                    fs.unlinkSync(oldThumbnailPath);
                }
            }
            updatePayload.thumbnailImage = `/uploads/images/${thumbnailFile.filename}`;
        }

        const galleryDecision = resolveLegacyGalleryUpdate({
            currentImages: painting.images || [],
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

        await Painting.update(updatePayload, {
            where: { id: id },
        });

        const updatedPainting = await Painting.findByPk(id);

        res.status(200).json({
            success: true,
            message: "Painting updated successfully",
            data: updatedPainting
        });
    } catch (error) {
        console.error(`Error updating painting with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to update painting", 
            error: error.message 
        });
    }
}

// Delete painting
async function deletePainting(req, res) {
    try {
        const { id } = req.params;

        const painting = await Painting.findByPk(id);
        if (!painting) {
            return res.status(404).json({ 
                success: false,
                message: "Painting not found" 
            });
        }

        // Delete associated images
        if (painting.thumbnailImage) {
            const imagePath = painting.thumbnailImage.startsWith('/') 
                ? painting.thumbnailImage.substring(1) 
                : painting.thumbnailImage;
            const thumbnailPath = path.join(__dirname, '..', imagePath);
            if (fs.existsSync(thumbnailPath)) {
                fs.unlinkSync(thumbnailPath);
            }
        }

        const images = painting.images || [];
        images.forEach(imagePath => {
            const cleanPath = imagePath.startsWith('/') 
                ? imagePath.substring(1) 
                : imagePath;
            const fullPath = path.join(__dirname, '..', cleanPath);
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
            }
        });

        await Painting.destroy({
            where: { id: id },
        });

        res.status(200).json({
            success: true,
            message: "Painting deleted successfully",
            data: {
                id: painting.id,
                title: painting.title
            }
        });
    } catch (error) {
        console.error(`Error deleting painting with ID ${req.params.id}:`, error);
        res.status(500).json({ 
            success: false,
            message: "Failed to delete painting", 
            error: error.message 
        });
    }
}

// Search paintings
async function searchPaintings(req, res) {
    try {
        const { q, page = 1, limit = 12 } = req.query;
        
        if (!q || !q.trim()) {
            return res.status(400).json({ 
                success: false,
                message: "Please provide a search query." 
            });
        }

        const offset = (parseInt(page) - 1) * parseInt(limit);

        const { count, rows: paintings } = await Painting.findAndCountAll({
            where: {
                [Op.or]: [
                    { title: { [Op.like]: `%${q}%` } },
                    { description: { [Op.like]: `%${q}%` } },
                    { medium: { [Op.like]: `%${q}%` } }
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
                paintings: paintings
            }
        });
    } catch (error) {
        console.error("Error searching paintings:", error);
        res.status(500).json({ 
            success: false,
            message: "Failed to search paintings", 
            error: error.message 
        });
    }
}

module.exports = {
    createPainting,
    getAllPaintings,
    getPaintingById,
    updatePainting,
    deletePainting,
    searchPaintings,
};
