const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const OrderItem = sequelize.define(
  "OrderItem",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    orderId: { type: DataTypes.INTEGER, allowNull: false },
    productType: {
      type: DataTypes.ENUM('product', 'painting', 'jewellary', 'craft', 'keyHolder'),
      allowNull: false,
      defaultValue: 'product',
    },
    itemId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      comment: 'ID from the respective model (product, painting, jewellary, craft, or keyHolder)',
    },
    productId: { 
      type: DataTypes.INTEGER, 
      allowNull: true,
      comment: 'Kept for backward compatibility, use itemId instead',
    },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    priceAtPurchase: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    itemTitle: { 
      type: DataTypes.TEXT, 
      allowNull: false,
      comment: 'Store item title for order history',
    },
    itemImage: { 
      type: DataTypes.STRING, 
      allowNull: true,
      comment: 'Store item image URL for order history',
    },
  },
  {
    tableName: "order_items",
    timestamps: true,
  }
);

OrderItem.associate = (models) => {
  OrderItem.belongsTo(models.Order, { foreignKey: "orderId", as: "order" });
};

module.exports = OrderItem;
