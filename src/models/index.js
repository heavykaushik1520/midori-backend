const Admin = require('./admin');
const User = require('./user');
const Cart = require('./cart');
const CartItem = require('./cartItem');
const Order = require('./order');
const OrderItem = require('./orderItem');
const Painting = require('./painting');
const Jewellary = require('./jewellary');
const Craft = require('./craft');
const KeyHolder = require('./keyHolder');
const BottleArt = require('./bottleArt');

const models = {
  Admin,
  User,
  Cart,
  CartItem,
  Order,
  OrderItem,
  Painting,
  Jewellary,
  Craft,
  KeyHolder,
  BottleArt,
};

// Apply associations
Object.keys(models).forEach((key) => {
  if (models[key].associate) {
    models[key].associate(models);
  }
});

module.exports = {
  ...models,
  sequelize: Admin.sequelize,
  Sequelize: Admin.Sequelize,
};
