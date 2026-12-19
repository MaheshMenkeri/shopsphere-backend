import { Router } from "express";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
const router = Router();
const fields = [
  "name",
  "description",
  "price",
  "category",
  "image",
  "stock",
  "featured",
];
function clean(body) {
  const data = {};
  for (const key of fields) if (body[key] !== undefined) data[key] = body[key];
  if (data.price !== undefined) data.price = Number(data.price);
  if (data.stock !== undefined) data.stock = Number(data.stock);
  return data;
}
router.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 12));
    const filter = {};
    if (req.query.category && req.query.category !== "All")
      filter.category = req.query.category;
    if (req.query.search)
      filter.$text = { $search: String(req.query.search).slice(0, 100) };
    const sortMap = {
      newest: { createdAt: -1 },
      priceLow: { price: 1 },
      priceHigh: { price: -1 },
      name: { name: 1 },
    };
    const [items, total, categories] = await Promise.all([
      Product.find(filter)
        .sort(sortMap[req.query.sort] || { createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
      Product.distinct("category"),
    ]);
    res.json({
      items,
      page,
      pages: Math.ceil(total / limit),
      total,
      categories,
    });
  } catch (e) {
    next(e);
  }
});
router.get("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid product ID" });
    const item = await Product.findById(req.params.id);
    if (!item) return res.status(404).json({ message: "Product not found" });
    res.json(item);
  } catch (e) {
    next(e);
  }
});
router.post("/", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    res
      .status(201)
      .json(
        await Product.create({ ...clean(req.body), createdBy: req.user._id }),
      );
  } catch (e) {
    next(e);
  }
});
router.patch("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const item = await Product.findByIdAndUpdate(
      req.params.id,
      clean(req.body),
      { new: true, runValidators: true },
    );
    if (!item) return res.status(404).json({ message: "Product not found" });
    res.json(item);
  } catch (e) {
    next(e);
  }
});
router.delete("/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const item = await Product.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: "Product not found" });
    res.json({ message: "Product deleted" });
  } catch (e) {
    next(e);
  }
});
export default router;
