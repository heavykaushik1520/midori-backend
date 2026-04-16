// src/controllers/checkoutController.js

const { Cart, CartItem, Order, OrderItem } = require("../models");
const { getCartWithItems } = require("./cartController");


// Get checkout summary (cart validation + total calculation)
async function getCheckoutSummary(req, res) {
  try {
    const userId = req.user.userId;

    // Get user's cart with all items
    const cart = await getCartWithItems(userId);

    if (!cart || !cart.items || cart.items.length === 0) {
      return res.status(400).json({
        message: "Cart is empty. Add items to proceed with checkout.",
        canProceed: false,
        cartItems: 0,
        totalAmount: 0
      });
    }

    // Validate items and calculate totals
    const unavailableItems = [];
    let totalAmount = 0;
    let totalItems = 0;

    for (const item of cart.items) {
      if (!item) {
        unavailableItems.push({
          id: item.id,
          name: "Item not found"
        });
      } else {
        const quantity = item.quantity;
        const price = parseFloat(item.price);
        totalAmount += price * quantity;
        totalItems += quantity;
      }
    }

    if (unavailableItems.length > 0) {
      return res.status(400).json({
        message: "Some items in your cart are no longer available.",
        canProceed: false,
        unavailableItems,
        cartItems: cart.items.length
      });
    }

    // Calculate shipping (you can add shipping logic here)
    const shippingCost = totalAmount > 1000 ? 0 : 50; // Free shipping above ₹1000
    const finalTotal = totalAmount + shippingCost;

    res.status(200).json({
      message: "Checkout summary generated successfully.",
      canProceed: true,
      summary: {
        cartItems: cart.items.length,
        totalItems,
        subtotal: totalAmount.toFixed(2),
        shipping: shippingCost.toFixed(2),
        totalAmount: finalTotal.toFixed(2),
        items: cart.items.map(item => ({
          id: item.id,
          title: item.title,
          price: item.price,
          quantity: item.quantity,
          productType: item.productType,
          image: item.thumbnailImage || (item.images && item.images[0]) || null,
          total: (parseFloat(item.price) * item.quantity).toFixed(2)
        }))
      }
    });

  } catch (error) {
    console.error("Error getting checkout summary:", error);
    res.status(500).json({
      message: "Failed to get checkout summary.",
      error: error.message
    });
  }
}

// Validate shipping address
async function validateShippingAddress(req, res) {
  try {
    const {
      firstName,
      lastName,
      mobileNumber,
      emailAddress,
      fullAddress,
      townOrCity,
      country,
      state,
      pinCode,
    } = req.body;

    // Comprehensive validation
    const validationErrors = [];

    if (!firstName || typeof firstName !== "string" || !firstName.trim()) {
      validationErrors.push("First Name is required and must be a non-empty string.");
    }
    if (!lastName || typeof lastName !== "string" || !lastName.trim()) {
      validationErrors.push("Last Name is required and must be a non-empty string.");
    }
    if (!mobileNumber || !/^\d{10}$/.test(String(mobileNumber))) {
      validationErrors.push("Mobile Number is required and must be exactly 10 digits.");
    }
    if (!emailAddress || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress)) {
      validationErrors.push("Valid Email Address is required.");
    }
    if (!fullAddress || typeof fullAddress !== "string" || !fullAddress.trim()) {
      validationErrors.push("Full Address is required and must be a non-empty string.");
    }
    if (!townOrCity || typeof townOrCity !== "string" || !townOrCity.trim()) {
      validationErrors.push("Town or City is required and must be a non-empty string.");
    }
    if (!country || typeof country !== "string" || !country.trim()) {
      validationErrors.push("Country is required and must be a non-empty string.");
    }
    if (!state || typeof state !== "string" || !state.trim()) {
      validationErrors.push("State is required and must be a non-empty string.");
    }
    if (!pinCode || !/^\d{6}$/.test(String(pinCode))) {
      validationErrors.push("Pin Code is required and must be exactly 6 digits.");
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({
        message: "Address validation failed.",
        errors: validationErrors,
        isValid: false
      });
    }

    // Additional validation for Indian addresses
    if (country.toLowerCase() === 'india') {
      const commonUtils = require("./commonUtils");
      const validatePinCode = commonUtils.isValidIndianPincode(pinCode);
      if (!validatePinCode) {
        return res.status(400).json({
          message: "Invalid Indian pin code format.",
          isValid: false
        });
      }

      const isRealPinCode = commonUtils.isRealPincode(pinCode);
      if (!isRealPinCode) {
        return res.status(400).json({
          message: "Pin code does not exist in India.",
          isValid: false
        });
      }
    }

    res.status(200).json({
      message: "Shipping address is valid.",
      isValid: true,
      address: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        mobileNumber: parseInt(mobileNumber),
        emailAddress: emailAddress.trim(),
        fullAddress: fullAddress.trim(),
        townOrCity: townOrCity.trim(),
        country: country.trim(),
        state: state.trim(),
        pinCode: parseInt(pinCode)
      }
    });

  } catch (error) {
    console.error("Error validating shipping address:", error);
    res.status(500).json({
      message: "Failed to validate shipping address.",
      error: error.message
    });
  }
}

// Get available payment methods
async function getPaymentMethods(req, res) {
  try {
    // You can make this dynamic based on order amount, user location, etc.
    const paymentMethods = [
      {
        id: "razorpay",
        name: "Credit/Debit Card",
        description: "Pay with Visa, Mastercard, RuPay",
        icon: "credit-card",
        enabled: true
      },
      {
        id: "razorpay_upi",
        name: "UPI",
        description: "Pay with UPI apps like GPay, PhonePe, Paytm",
        icon: "upi",
        enabled: true
      },
      {
        id: "razorpay_wallet",
        name: "Digital Wallet",
        description: "Pay with Paytm, Mobikwik, Freecharge",
        icon: "wallet",
        enabled: true
      },
      {
        id: "razorpay_netbanking",
        name: "Net Banking",
        description: "Pay with your bank account",
        icon: "bank",
        enabled: true
      }
    ];

    res.status(200).json({
      message: "Payment methods retrieved successfully.",
      paymentMethods
    });

  } catch (error) {
    console.error("Error getting payment methods:", error);
    res.status(500).json({
      message: "Failed to get payment methods.",
      error: error.message
    });
  }
}

module.exports = {
  getCheckoutSummary,
  validateShippingAddress,
  getPaymentMethods
};
