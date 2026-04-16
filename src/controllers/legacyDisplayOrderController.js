const Painting = require("../models/painting");
const Jewellary = require("../models/jewellary");
const Craft = require("../models/craft");
const KeyHolder = require("../models/keyHolder");
const BottleArt = require("../models/bottleArt");
const { sequelize } = require("../config/db");
const { adjustDisplayOrder } = require("../utils/adjustDisplayOrder");

/**
 * Full list reorder: body.productIds must list every row id exactly once (same contract as category products).
 */
function makeReorderHandler(Model, labelPlural) {
  return async (req, res) => {
    try {
      const productIds = req.body.productIds;
      if (!Array.isArray(productIds) || productIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "productIds must be a non-empty array.",
        });
      }

      const normalizedIds = productIds.map((id) => Number(id));
      if (normalizedIds.some((id) => !Number.isInteger(id) || id < 1)) {
        return res.status(400).json({
          success: false,
          message: "Each id must be a positive integer.",
        });
      }
      if (new Set(normalizedIds).size !== normalizedIds.length) {
        return res.status(400).json({
          success: false,
          message: "productIds must not contain duplicates.",
        });
      }

      const allRows = await Model.findAll({ attributes: ["id"] });
      const idSet = new Set(allRows.map((p) => p.id));
      if (normalizedIds.length !== idSet.size) {
        return res.status(400).json({
          success: false,
          message: `productIds must list every ${labelPlural} exactly once.`,
        });
      }
      for (const id of normalizedIds) {
        if (!idSet.has(id)) {
          return res.status(400).json({
            success: false,
            message: "One or more ids are not valid for this catalog.",
          });
        }
      }

      const t = await sequelize.transaction();
      try {
        for (let i = 0; i < normalizedIds.length; i++) {
          await Model.update({ displayOrder: i }, { where: { id: normalizedIds[i] }, transaction: t });
        }
        await t.commit();
      } catch (err) {
        await t.rollback();
        throw err;
      }

      return res.status(200).json({
        success: true,
        message: "Display order saved.",
      });
    } catch (error) {
      console.error("legacyReorder:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to reorder items.",
      });
    }
  };
}

function makeMoveHandler(Model, notFoundLabel) {
  return async (req, res) => {
    try {
      const id = Number(req.body.id);
      const direction = req.body.direction;
      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ success: false, message: "Valid id is required." });
      }
      if (direction !== "up" && direction !== "down") {
        return res.status(400).json({
          success: false,
          message: 'direction must be "up" or "down".',
        });
      }

      const result = await adjustDisplayOrder(Model, id, direction);
      if (result.unchanged) {
        const message =
          direction === "up" ? "Already at the top of the list." : "Already at the bottom of the list.";
        return res.status(200).json({ success: true, unchanged: true, message });
      }
      return res.status(200).json({ success: true, message: "Display order updated." });
    } catch (error) {
      if (error.code === "NOT_FOUND") {
        return res.status(404).json({ success: false, message: `${notFoundLabel} not found.` });
      }
      console.error("legacyDisplayOrder:", error);
      return res.status(500).json({ success: false, message: "Failed to update display order." });
    }
  };
}

exports.movePaintingOrder = makeMoveHandler(Painting, "Painting");
exports.moveJewellaryOrder = makeMoveHandler(Jewellary, "Item");
exports.moveCraftOrder = makeMoveHandler(Craft, "Item");
exports.moveKeyHolderOrder = makeMoveHandler(KeyHolder, "Item");
exports.moveBottleArtOrder = makeMoveHandler(BottleArt, "Bottle art");

exports.reorderPaintings = makeReorderHandler(Painting, "paintings");
exports.reorderJewellaryItems = makeReorderHandler(Jewellary, "jewellery items");
exports.reorderCrafts = makeReorderHandler(Craft, "crafts");
exports.reorderKeyHolders = makeReorderHandler(KeyHolder, "key holders");
exports.reorderBottleArts = makeReorderHandler(BottleArt, "bottle arts");
