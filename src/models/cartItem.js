const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const CartItem = sequelize.define('CartItem', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  cartId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'cart', // table name
      key: 'id',
    },
  },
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
    comment: 'Kept for backward compatibility with existing data, use itemId instead. No foreign key constraint.',
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
  },
}, {
  tableName: 'cart_items',
  timestamps: true,
});

//  Define associations here
CartItem.associate = ({ Cart }) => {
  CartItem.belongsTo(Cart, {
    foreignKey: 'cartId',
    as: 'cart',
  });
};

module.exports = CartItem;
