// src/models/admin.js

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Painting = sequelize.define(
  "Painting",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    thumbnailImage: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    images: {
      type: DataTypes.TEXT,
      allowNull: false,
      get() {
        const rawValue = this.getDataValue('images');
        if (!rawValue) return [];
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return rawValue.split(',').filter(Boolean);
        }
      },
      set(value) {
        if (Array.isArray(value)) {
          this.setDataValue('images', JSON.stringify(value));
        } else if (typeof value === 'string') {
          this.setDataValue('images', value);
        } else {
          this.setDataValue('images', JSON.stringify([]));
        }
      }
    },
    medium: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    size: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: {
        min: 0,
        isDecimal: true,
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    displayOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    tableName: "painting",
    timestamps: true,
  },
);

module.exports = Painting;
