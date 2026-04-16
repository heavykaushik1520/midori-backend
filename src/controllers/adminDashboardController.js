// src/controllers/adminDashboardController.js
const { User, Order, Cart, CartItem } = require("../models");
const Painting = require("../models/painting");
const Jewellary = require("../models/jewellary");
const Craft = require("../models/craft");
const KeyHolder = require("../models/keyHolder");
const { Sequelize, Op } = require("sequelize");

// Get admin dashboard statistics
async function getDashboardStats(req, res) {
  try {
    // Get basic counts - count products from all product types
    // Category model may not exist, so handle it gracefully
    let totalCategories = 0;
    try {
      const Category = require("../models").Category;
      if (Category) {
        totalCategories = await Category.count();
      }
    } catch (e) {
      // Category model doesn't exist, use 0
      totalCategories = 0;
    }
    
    const [totalPaintings, totalJewellary, totalCrafts, totalKeyHolders, totalUsers, totalOrders] = await Promise.all([
      Painting.count(),
      Jewellary.count(),
      Craft.count(),
      KeyHolder.count(),
      User.count(),
      Order.count()
    ]);
    
    const totalProducts = totalPaintings + totalJewellary + totalCrafts + totalKeyHolders;

    // Calculate total revenue
    const revenueResult = await Order.findAll({
      attributes: [[Sequelize.fn('SUM', Sequelize.col('totalAmount')), 'total']],
      raw: true
    });
    const totalRevenue = parseFloat(revenueResult[0]?.total || 0);

    // Get categories with products (if Category model exists, otherwise return empty)
    let categoriesWithProducts = [];
    try {
      const Category = require("../models").Category;
      if (Category) {
        categoriesWithProducts = await Category.findAll({
          attributes: ['id', 'name']
        });
      }
    } catch (e) {
      // Category model doesn't exist, use empty array
      categoriesWithProducts = [];
    }

    // Get recent products from all product types
    const [recentPaintings, recentJewellary, recentCrafts, recentKeyHolders] = await Promise.all([
      Painting.findAll({ limit: 2, order: [['createdAt', 'DESC']] }),
      Jewellary.findAll({ limit: 2, order: [['createdAt', 'DESC']] }),
      Craft.findAll({ limit: 2, order: [['createdAt', 'DESC']] }),
      KeyHolder.findAll({ limit: 2, order: [['createdAt', 'DESC']] })
    ]);
    
    // Combine and sort by createdAt
    const recentProducts = [
      ...recentPaintings.map(p => ({ ...p.toJSON(), type: 'painting' })),
      ...recentJewellary.map(j => ({ ...j.toJSON(), type: 'jewellary' })),
      ...recentCrafts.map(c => ({ ...c.toJSON(), type: 'craft' })),
      ...recentKeyHolders.map(k => ({ ...k.toJSON(), type: 'keyHolder' }))
    ]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    // Get recent orders
    const recentOrders = await Order.findAll({
      limit: 5,
      order: [['createdAt', 'DESC']],
      include: [
        { model: User, as: 'user', attributes: ['id', 'email', 'role'], required: false }
      ]
    });

    // Calculate category statistics (if categories are used, otherwise return empty array)
    const categoryStats = categoriesWithProducts.map(category => ({
      id: category.id,
      name: category.name,
      productCount: 0 // Categories not used with new product types
    }));

    // Calculate monthly revenue (last 6 months) - simplified for cross-database compatibility
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    // Get all orders from last 6 months and calculate monthly totals in JavaScript
    const recentOrdersForRevenue = await Order.findAll({
      where: {
        createdAt: {
          [Op.gte]: sixMonthsAgo
        }
      },
      attributes: ['createdAt', 'totalAmount'],
      order: [['createdAt', 'ASC']]
    });

    // Group by month manually for cross-database compatibility
    const monthlyRevenueMap = {};
    recentOrdersForRevenue.forEach(order => {
      const monthKey = new Date(order.createdAt).toISOString().slice(0, 7); // YYYY-MM format
      if (!monthlyRevenueMap[monthKey]) {
        monthlyRevenueMap[monthKey] = 0;
      }
      monthlyRevenueMap[monthKey] += parseFloat(order.totalAmount || 0);
    });

    // Convert to array format
    const monthlyRevenue = Object.keys(monthlyRevenueMap).map(month => ({
      month,
      revenue: monthlyRevenueMap[month]
    })).sort((a, b) => a.month.localeCompare(b.month));

    res.status(200).json({
      stats: {
        totalCategories,
        totalProducts,
        totalUsers,
        totalOrders,
        totalRevenue: parseFloat(totalRevenue) || 0
      },
      categoryStats,
      recentProducts: recentProducts || [],
      recentOrders: recentOrders || [],
      monthlyRevenue: monthlyRevenue || []
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    res.status(500).json({ 
      message: "Failed to fetch dashboard statistics", 
      error: error.message 
    });
  }
}

// Get products by category for admin (deprecated - categories not used with new product types)
async function getProductsByCategory(req, res) {
  try {
    return res.status(404).json({ 
      message: "Categories are not used with the new product system. Use individual product type endpoints instead." 
    });
  } catch (error) {
    console.error("Error fetching products by category:", error);
    res.status(500).json({ 
      message: "Failed to fetch products by category", 
      error: error.message 
    });
  }
}

// Bulk delete products (admin only) - removed as Product model no longer exists
async function bulkDeleteProducts(req, res) {
  try {
    return res.status(404).json({ 
      message: "Bulk delete not available. Use individual product type delete endpoints instead." 
    });
  } catch (error) {
    console.error("Error bulk deleting products:", error);
    res.status(500).json({ 
      message: "Failed to bulk delete products", 
      error: error.message 
    });
  }
}

// Get all users with pagination (admin only)
async function getAllUsers(req, res) {
  try {
    const { page = 1, limit = 10, search } = req.query;
    const offset = (page - 1) * limit;
    
    const where = {};
    if (search) {
      // User model only has 'email' field, no 'name' field
      where[Op.or] = [
        { email: { [Op.like]: `%${search}%` } }
      ];
    }

    const { count, rows: users } = await User.findAndCountAll({
      where,
      limit: parseInt(limit),
      offset: offset,
      order: [['createdAt', 'DESC']],
      attributes: { exclude: ['password'] } // Don't return password
    });

    res.status(200).json({
      pagination: {
        totalItems: count,
        totalPages: Math.ceil(count / limit),
        currentPage: parseInt(page)
      },
      users
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({ 
      message: "Failed to fetch users", 
      error: error.message 
    });
  }
}

// Get user profile with order history (admin only)
async function getUserProfile(req, res) {
  try {
    const { userId } = req.params;
    const user = await User.findByPk(userId, {
      attributes: { exclude: ['password'] }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const orders = await Order.findAll({
      where: { userId },
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: require('../models').OrderItem,
          as: 'items'
        }
      ]
    });

    res.status(200).json({
      ...user.toJSON(),
      orderHistory: orders
    });
  } catch (error) {
    console.error("Error fetching user profile:", error);
    res.status(500).json({
      message: "Failed to fetch user profile",
      error: error.message
    });
  }
}

// Get all orders for a user (admin only)
async function getUserOrders(req, res) {
  try {
    const { userId } = req.params;
    const orders = await Order.findAll({
      where: { userId },
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: require('../models').OrderItem,
          as: 'items'
        }
      ]
    });

    res.status(200).json({ orders });
  } catch (error) {
    console.error("Error fetching user orders:", error);
    res.status(500).json({
      message: "Failed to fetch user orders",
      error: error.message
    });
  }
}

module.exports = {
  getDashboardStats,
  getProductsByCategory,
  bulkDeleteProducts,
  getAllUsers,
  getUserProfile,
  getUserOrders
};
