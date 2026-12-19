import { Router } from 'express';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
const router = Router();
router.get('/overview', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const since = new Date(); since.setDate(since.getDate() - 29); since.setHours(0, 0, 0, 0);
    const paidFilter = { paymentStatus: 'paid', status: { $nin: ['cancelled', 'payment_failed', 'pending_payment'] } };
    const [sales, orderCount, customers, productCount, lowStock, dailySales, statusBreakdown, topProducts, categorySales, recentOrders] = await Promise.all([
      Order.aggregate([{ $match: paidFilter }, { $group: { _id: null, revenue: { $sum: '$total' }, averageOrderValue: { $avg: '$total' } } }]),
      Order.countDocuments({ ...paidFilter }),
      User.countDocuments({ role: 'customer' }),
      Product.countDocuments(),
      Product.find({ stock: { $lte: 5 } }).select('name stock category').sort({ stock: 1 }).limit(8).lean(),
      Order.aggregate([{ $match: { ...paidFilter, createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
      Order.aggregate([{ $match: paidFilter }, { $unwind: '$items' }, { $group: { _id: '$items.product', name: { $first: '$items.name' }, units: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }, { $sort: { units: -1 } }, { $limit: 5 }]),
      Order.aggregate([{ $match: paidFilter }, { $unwind: '$items' }, { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'product' } }, { $unwind: '$product' }, { $group: { _id: '$product.category', revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } }, { $sort: { revenue: -1 } }, { $limit: 6 }]),
      Order.find().sort({ createdAt: -1 }).limit(6).select('total status paymentStatus paymentMethod createdAt').lean()
    ]);
    const summary = sales[0] || { revenue: 0, averageOrderValue: 0 };
    res.json({ summary: { revenue: summary.revenue, averageOrderValue: summary.averageOrderValue, orders: orderCount, customers, products: productCount }, dailySales, statusBreakdown, topProducts, categorySales, lowStock, recentOrders });
  } catch (e) { next(e); }
});
export default router;
