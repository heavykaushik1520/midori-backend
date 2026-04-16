// src/controllers/guestCartController.js
const { Cart, CartItem } = require("../models");
const { fetchItemByType, formatCartItem, getCartWithItems } = require("./cartController");

// Get or Create Guest Cart
async function getGuestCart(req, res) {
    const { guestCartId } = req.params;
    const isPostRequest = req.method === 'POST';

    try {
        let cart;
        if (guestCartId) {
            cart = await fetchGuestCartWithItems(guestCartId);
            if (!cart) {
                return res.status(404).json({ message: "Guest cart not found." });
            }
        } else if (isPostRequest) {
            // Generate a simple numeric ID for guest cart if not provided
            const newGuestId = (req.body && req.body.guestCartId) || Math.floor(100000 + Math.random() * 900000);
            cart = await Cart.create({ guestCartId: newGuestId });
            return res.status(201).json({ 
                guestCartId: cart.guestCartId, 
                cart: { ...cart.toJSON(), items: [] } 
            });
        } else {
            return res.status(200).json({ 
                message: "No guestCartId provided. Create a new cart or provide an ID.", 
                items: [] 
            });
        }

        res.status(200).json(cart);
    } catch (error) {
        console.error("Error handling guest cart:", error);
        res.status(500).json({ message: "Failed to process guest cart.", error: error.message });
    }
}

// Helper function to fetch guest cart with items
async function fetchGuestCartWithItems(guestCartId) {
    const cart = await Cart.findOne({
        where: { guestCartId: guestCartId },
        include: [
            {
                model: CartItem,
                as: 'cartItems',
            },
        ],
    });

    if (!cart) {
        return null;
    }

    const items = [];
    for (const cartItem of cart.cartItems || []) {
        const item = await fetchItemByType(cartItem.productType, cartItem.itemId);
        if (item) {
            items.push(formatCartItem(item, cartItem.productType, cartItem.quantity));
        }
    }

    return {
        ...cart.toJSON(),
        items: items,
        totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
        totalAmount: items.reduce((sum, item) => sum + (item.price * item.quantity), 0).toFixed(2),
    };
}

// Add to Guest Cart (Increment)
async function addToGuestCart(req, res) {
    try {
        const { guestCartId } = req.params;
        const { productType, itemId, quantity } = req.body;

        // Validation
        if (!guestCartId) {
            return res.status(400).json({ 
                message: "Invalid request data. Guest Cart ID is required in the URL path.", 
                received: { guestCartId: req.params.guestCartId }
            });
        }

        if (!productType || !itemId) {
            return res.status(400).json({ 
                message: "Invalid request data. productType and itemId are required in the request body.", 
                received: { productType: productType, itemId: itemId }
            });
        }

        const validTypes = ['painting', 'jewellary', 'craft', 'keyHolder'];
        if (!validTypes.includes(productType)) {
            return res.status(400).json({ message: `Invalid productType. Must be one of: ${validTypes.join(', ')}` });
        }

        const qtyToAdd = quantity && Number.isInteger(quantity) && quantity > 0 ? quantity : 1;
        
        const parsedItemId = parseInt(itemId);
        if (isNaN(parsedItemId)) {
            return res.status(400).json({ message: "Invalid itemId. Must be a valid number." });
        }

        let cart = await Cart.findOne({ where: { guestCartId: guestCartId } });
        if (!cart) {
            return res.status(404).json({ message: "Guest cart not found. Please create one first." });
        }

        // Verify item exists
        const item = await fetchItemByType(productType, parsedItemId);
        if (!item) {
            return res.status(404).json({ message: `${productType} item not found.` });
        }

        let cartItem = await CartItem.findOne({ 
            where: { 
                cartId: cart.id, 
                productType: productType,
                itemId: parsedItemId 
            } 
        });

        if (cartItem) {
            cartItem.quantity += qtyToAdd;
            await cartItem.save();
        } else {
            await CartItem.create({ 
                cartId: cart.id, 
                productType: productType,
                itemId: parsedItemId,
                quantity: qtyToAdd 
            });
        }

        const updatedCart = await fetchGuestCartWithItems(guestCartId);
        res.status(200).json({ message: "Item added to guest cart.", cart: updatedCart });

    } catch (error) {
        console.error("Error adding to guest cart:", error);
        res.status(500).json({ message: "Failed to add to guest cart.", error: error.message });
    }
}

// Update Guest Cart Item (Set Quantity)
async function updateGuestCartItem(req, res) {
    try {
        const { guestCartId } = req.params;
        const { productType, itemId, quantity } = req.body;

        if (!guestCartId || !productType || !itemId) {
            return res.status(400).json({ message: "Invalid request data." });
        }
        
        const parsedItemId = parseInt(itemId);
        if (isNaN(parsedItemId)) {
            return res.status(400).json({ message: "Invalid itemId. Must be a valid number." });
        }

        if (!quantity || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
             return res.status(400).json({ message: "Quantity must be a positive integer (>= 1)." });
        }

        let cart = await Cart.findOne({ where: { guestCartId: guestCartId } });
        if (!cart) {
            return res.status(404).json({ message: "Guest cart not found." });
        }

        let cartItem = await CartItem.findOne({ 
            where: { 
                cartId: cart.id, 
                productType: productType,
                itemId: parsedItemId 
            } 
        });

        if (cartItem) {
            cartItem.quantity = quantity;
            await cartItem.save();
        } else {
            return res.status(404).json({ message: "Item not found in cart." });
        }

        const updatedCart = await fetchGuestCartWithItems(guestCartId);
        res.status(200).json({ message: "Guest cart updated successfully.", cart: updatedCart });

    } catch (error) {
        console.error("Error updating guest cart:", error);
        res.status(500).json({ message: "Failed to update guest cart.", error: error.message });
    }
}

async function deleteGuestCartItem(req, res) {
    try {
        const { guestCartId, productType, itemId } = req.params;

        if (!guestCartId || !productType || !itemId) {
            return res.status(400).json({ message: "Invalid request data." });
        }
        
        // Find the guest cart
        const cart = await Cart.findOne({ where: { guestCartId: guestCartId } });
        if (!cart) {
            return res.status(404).json({ message: "Guest cart not found." });
        }

        // Destroy the cart item
        const deletedRows = await CartItem.destroy({
            where: { 
                cartId: cart.id, 
                productType: productType,
                itemId: itemId 
            },
        });

        if (deletedRows > 0) {
            return res.status(204).send();
        } else {
            return res.status(404).json({ message: "Item not found in cart." });
        }
    } catch (error) {
        console.error("Error deleting item from guest cart:", error);
        res.status(500).json({ message: "Failed to delete item from guest cart.", error: error.message });
    }
}

async function mergeCartsOnLogin(req, res) {
    try {
        const userId = req.user.userId;
        const { guestCartId } = req.body;

        if (!guestCartId) {
            return res.status(400).json({ message: "Guest cart ID is required for merging." });
        }

        let userCart = await Cart.findOne({ where: { userId: userId } });
        if (!userCart) {
            userCart = await Cart.create({ userId: userId });
        }

        const guestCart = await Cart.findOne({ where: { guestCartId: guestCartId } });

        if (!guestCart) {
            const userCartData = await getCartWithItems(userId);
            return res.status(200).json({ message: "No guest cart found to merge.", cart: userCartData });
        }

        const guestCartItems = await CartItem.findAll({ where: { cartId: guestCart.id } });
        for (const guestItem of guestCartItems) {
            const [existingUserCartItem, created] = await CartItem.findOrCreate({
                where: {
                    cartId: userCart.id,
                    productType: guestItem.productType,
                    itemId: guestItem.itemId
                },
                defaults: {
                    quantity: guestItem.quantity
                }
            });

            if (!created) {
                // If item already existed, add quantities together
                existingUserCartItem.quantity += guestItem.quantity;
                await existingUserCartItem.save();
            }
        }

        await CartItem.destroy({ where: { cartId: guestCart.id } });
        await guestCart.destroy();

        const updatedUserCart = await getCartWithItems(userId);

        res.status(200).json({ message: "Carts merged successfully.", cart: updatedUserCart });

    } catch (error) {
        console.error("Error merging carts:", error);
        res.status(500).json({ message: "Failed to merge carts.", error: error.message });
    }
}

module.exports = {
    getGuestCart,
    addToGuestCart,
    updateGuestCartItem,
    deleteGuestCartItem,
    mergeCartsOnLogin
};
