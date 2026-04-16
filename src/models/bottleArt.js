// src/models/bottleArt.js

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const BottleArt = sequelize.define(
  "BottleArt",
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

    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },

    thumbnailImage: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    galleryImage: {
      type: DataTypes.TEXT,
      allowNull: false,
      get() {
        const rawValue = this.getDataValue("galleryImage");
        if (!rawValue) return [];

        try {
          return JSON.parse(rawValue);
        } catch (error) {
          return rawValue.split(",").filter(Boolean);
        }
      },
      set(value) {
        if (Array.isArray(value)) {
          this.setDataValue("galleryImage", JSON.stringify(value));
        } else if (typeof value === "string") {
          this.setDataValue("galleryImage", value);
        } else {
          this.setDataValue("galleryImage", JSON.stringify([]));
        }
      },
    },
    displayOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    tableName: "bottle_art",
    timestamps: true,
  }
);

module.exports = BottleArt;