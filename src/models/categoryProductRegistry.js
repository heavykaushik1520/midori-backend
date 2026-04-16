const Category = require("./category");
const Product = require("./product");

let initialized = false;
let initPromise;

async function initCategoryProductModels() {
  if (initialized) {
    return { Category, Product };
  }

  if (!initPromise) {
    initPromise = (async () => {
      Category.hasMany(Product, {
        foreignKey: "categoryId",
        as: "products",
        onDelete: "CASCADE",
        hooks: true,
      });
      Product.belongsTo(Category, {
        foreignKey: "categoryId",
        as: "category",
      });

      await Category.sync();
      await Product.sync({ alter: true });
      initialized = true;
      return { Category, Product };
    })();
  }

  return initPromise;
}

module.exports = {
  initCategoryProductModels,
  Category,
  Product,
};
