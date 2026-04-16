// src/controllers/cartController.js

const { Cart, CartItem } = require("../models");
const Painting = require("../models/painting");
const Jewellary = require("../models/jewellary");
const Craft = require("../models/craft");
const KeyHolder = require("../models/keyHolder");

// Helper function to fetch item by type and ID
async function fetchItemByType(productType, itemId) {
  switch (productType) {
    case 'painting':
      return await Painting.findByPk(itemId);
    case 'jewellary':
      return await Jewellary.findByPk(itemId);
    case 'craft':
      return await Craft.findByPk(itemId);
    case 'keyHolder':
      return await KeyHolder.findByPk(itemId);
    default:
      return null;
  }
}

// Helper function to format cart item for response
function formatCartItem(item, productType, quantity) {
  if (!item) return null;
  
  // Handle images array (could be JSON string or array)
  let images = [];
  if (item.images) {
    if (typeof item.images === 'string') {
      try {
        images = JSON.parse(item.images);
      } catch (e) {
        images = item.images.split(',').filter(Boolean);
      }
    } else if (Array.isArray(item.images)) {
      images = item.images;
    }
  }
  
  const formatted = {
    id: item.id,
    title: item.title,
    price: parseFloat(item.price),
    thumbnailImage: item.thumbnailImage,
    images: images,
    productType: productType,
    quantity: quantity,
  };

  // Add type-specific fields
  if (productType === 'painting') {
    formatted.medium = item.medium;
    formatted.size = item.size;
  }
  if (productType === 'jewellary' || productType === 'keyHolder') {
    formatted.careInstructions = item.careInstructions;
  }

  return formatted;
}

// Helper function to fetch cart with all items
async function getCartWithItems(userId) {
  const cart = await Cart.findOne({
    where: { userId: userId },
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

// Get the cart for the logged-in user
async function getMyCart(req, res) {
  try {
    let cart = await getCartWithItems(req.user.userId);
    
    if (!cart) {
      await Cart.create({ userId: req.user.userId });
      cart = await getCartWithItems(req.user.userId);
    }

    res.status(200).json(cart);
  } catch (error) {
    console.error("Error fetching user cart:", error);
    res
      .status(500)
      .json({ message: "Failed to fetch cart.", error: error.message });
  }
}

// Add an item to the user's cart (Increment quantity if exists)
async function addToCart(req, res) {
  try {
    const { productType, itemId, quantity } = req.body;
    
    // Default quantity to 1 if not provided
    const qtyToAdd = quantity && Number.isInteger(quantity) && quantity > 0 ? quantity : 1;

    // Validation
    if (!productType || !itemId) {
      return res.status(400).json({ message: "Invalid or missing productType or itemId." });
    }

    const validTypes = ['painting', 'jewellary', 'craft', 'keyHolder'];
    if (!validTypes.includes(productType)) {
      return res.status(400).json({ message: `Invalid productType. Must be one of: ${validTypes.join(', ')}` });
    }

    let cart = await Cart.findOne({ where: { userId: req.user.userId } });
    if (!cart) {
      cart = await Cart.create({ userId: req.user.userId });
    }

    // Verify item exists
    const item = await fetchItemByType(productType, itemId);
    if (!item) {
      return res.status(404).json({ message: `${productType} item not found.` });
    }

    // Check if item already in cart
    let cartItem = await CartItem.findOne({ 
      where: { 
        cartId: cart.id, 
        productType: productType,
        itemId: itemId 
      } 
    });

    if (cartItem) {
      // Increment quantity
      cartItem.quantity += qtyToAdd;
      await cartItem.save();
      
      const updatedCart = await getCartWithItems(req.user.userId);
      return res.status(200).json({ message: "Item quantity updated in cart.", cart: updatedCart });
    } else {
      // Create new item
      await CartItem.create({ 
        cartId: cart.id, 
        productType: productType,
        itemId: itemId,
        quantity: qtyToAdd 
      });
      
      const updatedCart = await getCartWithItems(req.user.userId);
      return res.status(201).json({ message: "Item added to cart successfully.", cart: updatedCart });
    }
  } catch (error) {
    console.error("Error adding to user cart:", error);
    res.status(500).json({ message: "Failed to add item to cart.", error: error.message });
  }
}

// Update specific item quantity in the user's cart (Set exact quantity)
async function updateCartItem(req, res) {
  try {
    const { productType, itemId, quantity } = req.body;
    
    if (!productType || !itemId) {
      return res.status(400).json({ message: "Invalid or missing productType or itemId." });
    }
    
    if (!quantity || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ message: "Quantity must be a positive integer (>= 1)." });
    }

    const cart = await Cart.findOne({ where: { userId: req.user.userId } });
    if (!cart) {
      return res.status(404).json({ message: "Cart not found for this user." });
    }

    const cartItem = await CartItem.findOne({ 
      where: { 
        cartId: cart.id, 
        productType: productType,
        itemId: itemId 
      } 
    });

    if (!cartItem) {
        return res.status(404).json({ message: "Item not found in cart." });
    }

    // Set exact quantity
    cartItem.quantity = quantity;
    await cartItem.save();

    const updatedCart = await getCartWithItems(req.user.userId);
    return res.status(200).json({ message: "Cart item updated successfully.", cart: updatedCart });

  } catch (error) {
    console.error("Error updating cart item:", error);
    res.status(500).json({ message: "Failed to update cart item.", error: error.message });
  }
}

// Delete an item from the user's cart
async function deleteCartItem(req, res) {
  try {
    const { productType, itemId } = req.params;
    
    if (!productType || !itemId) {
      return res.status(400).json({ message: "Invalid or missing productType or itemId." });
    }

    const cart = await Cart.findOne({ where: { userId: req.user.userId } });
    if (!cart) {
      return res.status(404).json({ message: "Cart not found for this user." });
    }

    const deletedRows = await CartItem.destroy({ 
      where: { 
        cartId: cart.id, 
        productType: productType,
        itemId: itemId 
      } 
    });

    if (deletedRows > 0) {
      return res.status(204).send();
    } else {
      return res.status(404).json({ message: "Item not found in cart." });
    }
  } catch (error) {
    console.error("Error deleting item from cart:", error);
    res.status(500).json({ message: "Failed to delete item from cart.", error: error.message });
  }
}

async function clearMyCart(req, res) {
  try {
    const cart = await Cart.findOne({ where: { userId: req.user.userId } });
    if (!cart) {
      return res.status(404).json({ message: "Cart not found for this user." });
    }
    await CartItem.destroy({ where: { cartId: cart.id } });
    res.status(204).send();
  } catch (error) {
    console.error("Error clearing user cart:", error);
    res.status(500).json({ message: "Failed to clear cart.", error: error.message });
  }
}

// Validate cart for checkout
async function validateCartForCheckout(req, res) {
  try {
    const cart = await getCartWithItems(req.user.userId);
    
    if (!cart || !cart.items || cart.items.length === 0) {
      return res.status(400).json({ 
        message: "Cart is empty. Add items to proceed with checkout.",
        canProceedToCheckout: false,
        cartItems: 0
      });
    }

    // Check if all items are still available
    const unavailableItems = [];
    let totalAmount = 0;

    for (const item of cart.items) {
      if (!item) {
        unavailableItems.push({ id: item.id, name: "Item not found" });
      } else {
        totalAmount += parseFloat(item.price) * item.quantity;
      }
    }

    if (unavailableItems.length > 0) {
      return res.status(400).json({
        message: "Some items in your cart are no longer available.",
        canProceedToCheckout: false,
        unavailableItems,
        cartItems: cart.items.length
      });
    }

    res.status(200).json({
      message: "Cart is valid for checkout.",
      canProceedToCheckout: true,
      cartItems: cart.items.length,
      totalAmount: totalAmount.toFixed(2),
      cart: cart
    });
  } catch (error) {
    console.error("Error validating cart for checkout:", error);
    res.status(500).json({ message: "Failed to validate cart for checkout.", error: error.message });
  }
}

module.exports = {
  getMyCart,
  addToCart,
  updateCartItem,
  deleteCartItem,
  clearMyCart,
  validateCartForCheckout,
  getCartWithItems, // Export for use in other controllers
  fetchItemByType, // Export for use in other controllers
  formatCartItem, // Export for use in other controllers
};
