// src/controllers/paymentController.js
const Razorpay = require("razorpay");
const crypto = require("crypto");
const { Order } = require("../models");
const razorpay = require("../config/razorpay");

// 1. Create Razorpay Order
async function createRazorpayOrder(req, res) {
  try {
    const { orderId } = req.body; // Internal Order ID
    const userId = req.user.userId;

    if (!orderId) {
      return res.status(400).json({ message: "Order ID is required." });
    }

    // Fetch the internal order
    const order = await Order.findOne({ where: { id: orderId, userId } });

    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    // Validate order status
    if (order.status === 'paid') {
        return res.status(400).json({ message: "Order is already paid." });
    }

    if (order.status === 'cancelled') {
        return res.status(400).json({ message: "Cannot create payment for a cancelled order." });
    }

    // Check if Razorpay order already exists for this order
    if (order.razorpayOrderId) {
        // Check if the existing Razorpay order is still valid
        try {
            const existingRazorpayOrder = await razorpay.orders.fetch(order.razorpayOrderId);
            if (existingRazorpayOrder.status === 'paid') {
                // Order is already paid, update our database
                order.status = 'paid';
                await order.save();
                return res.status(400).json({ message: "Order is already paid." });
            }
            // Return existing Razorpay order details
            return res.status(200).json({
                message: "Razorpay order already exists.",
                orderId: order.id,
                razorpayOrderId: order.razorpayOrderId,
                amount: existingRazorpayOrder.amount,
                currency: existingRazorpayOrder.currency,
                key: process.env.RAZORPAY_KEY_ID
            });
        } catch (error) {
            // If Razorpay order doesn't exist, continue to create new one
            console.log("Existing Razorpay order not found, creating new one");
        }
    }

    // Razorpay expects amount in paise (multiply by 100)
    const amountInPaise = Math.round(parseFloat(order.totalAmount) * 100);
    
    if (amountInPaise < 100) {
        return res.status(400).json({ message: "Order amount must be at least ₹1.00" });
    }

    const options = {
      amount: amountInPaise, 
      currency: "INR",
      receipt: `order_rcptid_${order.id}`,
      payment_capture: 1 // Auto capture
    };

    const razorpayOrder = await razorpay.orders.create(options);

    // Save Razorpay Order ID to our database
    order.razorpayOrderId = razorpayOrder.id;
    await order.save();

    res.status(200).json({
      message: "Razorpay order created successfully.",
      orderId: order.id,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      key: process.env.RAZORPAY_KEY_ID // Send public key to frontend
    });

  } catch (error) {
    console.error("Error creating Razorpay order:", error);
    res.status(500).json({ message: "Failed to create payment order.", error: error.message });
  }
}

// 2. Verify Payment Signature
async function verifyPayment(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const userId = req.user.userId;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: "Missing payment verification details." });
    }

    // Find the order using Razorpay Order ID
    const order = await Order.findOne({ where: { razorpayOrderId: razorpay_order_id, userId } });

    if (!order) {
      return res.status(404).json({ message: "Order not found for verification." });
    }

    // Verify Signature
    // precise formula: hmac_sha256(razorpay_order_id + "|" + razorpay_payment_id, secret)
    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(body.toString())
      .digest("hex");

    // Check if order is already paid
    if (order.status === 'paid') {
        return res.status(200).json({ 
            message: "Payment already verified for this order.", 
            status: "success",
            orderId: order.id 
        });
    }

    // Check if order is cancelled
    if (order.status === 'cancelled') {
        return res.status(400).json({ 
            message: "Cannot verify payment for a cancelled order.", 
            status: "failed" 
        });
    }

    if (expectedSignature === razorpay_signature) {
      // Verify amount matches
      try {
          const razorpayPayment = await razorpay.payments.fetch(razorpay_payment_id);
          const paidAmount = razorpayPayment.amount / 100; // Convert from paise to rupees
          const orderAmount = parseFloat(order.totalAmount);

          if (Math.abs(paidAmount - orderAmount) > 0.01) {
              console.error(`Amount mismatch: Order amount: ${orderAmount}, Paid amount: ${paidAmount}`);
              return res.status(400).json({ 
                  message: "Payment amount mismatch. Please contact support.", 
                  status: "failed" 
              });
          }

          // Payment is successful
          order.status = "paid";
          order.razorpayPaymentId = razorpay_payment_id;
          await order.save();

          res.status(200).json({ 
              message: "Payment verified successfully.", 
              status: "success",
              orderId: order.id 
          });
      } catch (error) {
          console.error("Error fetching Razorpay payment details:", error);
          // Still mark as paid if signature is valid (signature verification is primary)
          order.status = "paid";
          order.razorpayPaymentId = razorpay_payment_id;
          await order.save();

          res.status(200).json({ 
              message: "Payment verified successfully.", 
              status: "success",
              orderId: order.id,
              warning: "Could not verify payment amount, but signature is valid."
          });
      }
    } else {
      res.status(400).json({ 
        message: "Invalid signature. Payment verification failed.", 
        status: "failed" 
      });
    }

  } catch (error) {
    console.error("Error verifying payment:", error);
    res.status(500).json({ message: "Failed to verify payment.", error: error.message });
  }
}

module.exports = {
  createRazorpayOrder,
  verifyPayment
};
