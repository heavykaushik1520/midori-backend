const { sequelize } = require("../config/db");

/**
 * Swap one row up or down in global display order (reindexes 0..n-1).
 */
async function adjustDisplayOrder(Model, id, direction) {
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum < 1) {
    const e = new Error("INVALID_ID");
    e.code = "INVALID_ID";
    throw e;
  }
  if (direction !== "up" && direction !== "down") {
    const e = new Error("INVALID_DIRECTION");
    e.code = "INVALID_DIRECTION";
    throw e;
  }

  const rows = await Model.findAll({
    order: [
      ["displayOrder", "ASC"],
      ["createdAt", "DESC"],
    ],
    attributes: ["id"],
  });

  const ids = rows.map((r) => r.id);
  const idx = ids.findIndex((rid) => Number(rid) === idNum);
  if (idx === -1) {
    const e = new Error("NOT_FOUND");
    e.code = "NOT_FOUND";
    throw e;
  }

  const swapWith = direction === "up" ? idx - 1 : idx + 1;
  if (swapWith < 0 || swapWith >= ids.length) {
    return { unchanged: true, direction };
  }

  const next = [...ids];
  [next[idx], next[swapWith]] = [next[swapWith], next[idx]];

  const t = await sequelize.transaction();
  try {
    for (let i = 0; i < next.length; i++) {
      await Model.update({ displayOrder: i }, { where: { id: next[i] }, transaction: t });
    }
    await t.commit();
  } catch (err) {
    await t.rollback();
    throw err;
  }

  return { unchanged: false };
}

module.exports = { adjustDisplayOrder };
