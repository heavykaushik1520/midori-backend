const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Product = sequelize.define(
  "Product",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    categoryId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "categories",
        key: "id",
      },
      onDelete: "CASCADE",
    },
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      validate: {
        min: 0,
      },
    },
    thumbnailImage: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    imageGallery: {
      type: DataTypes.JSON,
      allowNull: true,
      validate: {
        isValidGallery(value) {
          if (value === null || value === undefined) return;
          if (!Array.isArray(value)) {
            throw new Error("imageGallery must be an array.");
          }
          if (value.length < 1 || value.length > 10) {
            throw new Error("imageGallery must contain 1 to 10 items.");
          }
        },
      },
    },
    displayOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    tableName: "products",
    timestamps: true,
  }
);

module.exports = Product;
