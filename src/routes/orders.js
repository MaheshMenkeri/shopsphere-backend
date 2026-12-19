import { Router } from 'express';
import crypto from 'node:crypto';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getRazorpay } from '../config/razorpay.js';
import { reserveInventory, releaseInventory } from '../services/inventory.js';
const router = Router();

async function buildOrderItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 30) {
    const e = new Error('Add between 1 and 30 valid cart items'); e.status = 400; throw e;
  }
  const products = await Product.find({ _id: { $in: items.map(x => x.product) } });
  const byId = new Map(products.map(p => [String(p._id), p]));
  const result = [];
  for (const row of items) {
    const product = byId.get(String(row.product));
    const quantity = Number(row.quantity);
    if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      const e = new Error('One or more cart items are invalid'); e.status = 400; throw e;
    }
    result.push({ product: product._id, name: product.name, image: product.image, quantity, price: product.price });
  }
  return result;
}
function validateAddress(address) {
  const required = ['fullName', 'phone', 'line1', 'city', 'state', 'postalCode'];
  return required.every(key => typeof address?.[key] === 'string' && address[key].trim());
}
function totals(items) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = subtotal >= 999 ? 0 : 79;
  return { subtotal, shipping, total: subtotal + shipping };
}

// Cash-on-delivery order
router.post('/', requireAuth, async (req, res, next) => {
  try {
    if (!validateAddress(req.body.shippingAddress)) return res.status(400).json({ message: 'Complete shipping address is required' });
    const items = await buildOrderItems(req.body.items);
    await reserveInventory(items);
    try {
      const price = totals(items);
      const order = await Order.create({ user: req.user._id, items, shippingAddress: req.body.shippingAddress, ...price, paymentMethod: 'COD', paymentStatus: 'pending', status: 'placed' });
      res.status(201).json(order);
    } catch (error) {
      await releaseInventory(items);
      throw error;
    }
  } catch (e) { next(e); }
});

// Create a server-side Razorpay order. Amount is always calculated from MongoDB prices.
router.post('/razorpay/create', requireAuth, async (req, res, next) => {
  let reservedItems = [];
  let savedOrder;
  try {
    if (!validateAddress(req.body.shippingAddress)) return res.status(400).json({ message: 'Complete shipping address is required' });
    const items = await buildOrderItems(req.body.items);
    const price = totals(items);
    await reserveInventory(items);
    reservedItems = items;
    savedOrder = await Order.create({ user: req.user._id, items, shippingAddress: req.body.shippingAddress, ...price, paymentMethod: 'RAZORPAY', paymentStatus: 'pending', status: 'pending_payment', paymentExpiresAt: new Date(Date.now() + 30 * 60 * 1000) });
    const razorpayOrder = await getRazorpay().orders.create({ amount: Math.round(price.total * 100), currency: 'INR', receipt: `ss_${savedOrder._id}` });
    savedOrder.razorpayOrderId = razorpayOrder.id;
    await savedOrder.save();
    res.status(201).json({ orderId: savedOrder._id, razorpayOrderId: razorpayOrder.id, amount: razorpayOrder.amount, currency: razorpayOrder.currency, keyId: process.env.RAZORPAY_KEY_ID, name: 'ShopSphere Pro', description: `Order ${String(savedOrder._id).slice(-8)}`, prefill: { name: req.user.name, email: req.user.email } });
  } catch (e) {
    if (savedOrder) await Order.deleteOne({ _id: savedOrder._id });
    if (reservedItems.length) await releaseInventory(reservedItems);
    next(e);
  }
});

// Verify Checkout response on the server before marking the order paid.
router.post('/razorpay/verify', requireAuth, async (req, res, next) => {
  try {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const order = await Order.findOne({ _id: orderId, user: req.user._id, paymentMethod: 'RAZORPAY' });
    if (!order) return res.status(404).json({ message: 'Payment order not found' });
    if (order.paymentStatus === 'paid') return res.json({ verified: true, order });
    if (order.status !== 'pending_payment' || order.razorpayOrderId !== razorpay_order_id) return res.status(409).json({ message: 'This payment order is no longer pending' });
    const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${order.razorpayOrderId}|${razorpay_payment_id}`).digest();
    const received = Buffer.from(String(razorpay_signature || ''), 'hex');
    if (received.length !== expected.length || !crypto.timingSafeEqual(expected, received)) return res.status(400).json({ message: 'Payment signature verification failed' });
    const payment = await getRazorpay().payments.fetch(razorpay_payment_id);
    if (payment.order_id !== order.razorpayOrderId || !['captured'].includes(payment.status)) return res.status(400).json({ message: 'Razorpay payment is not valid for this order' });
    const updated = await Order.findOneAndUpdate({ _id: order._id, status: 'pending_payment', paymentStatus: 'pending' }, { $set: { paymentStatus: 'paid', razorpayPaymentId: razorpay_payment_id, status: 'placed' } }, { new: true });
    if (!updated) {
      const latest = await Order.findById(order._id);
      if (latest?.paymentStatus === 'paid') return res.json({ verified: true, order: latest });
      return res.status(409).json({ message: 'Order payment state changed. Contact support if money was deducted.' });
    }
    order.paymentStatus = updated.paymentStatus; order.razorpayPaymentId = updated.razorpayPaymentId; order.status = updated.status;
    res.json({ verified: true, order });
  } catch (e) { next(e); }
});

router.post('/razorpay/failure', requireAuth, async (req, res, next) => {
  try {
    const order = await Order.findOneAndUpdate({ _id: req.body.orderId, user: req.user._id, paymentMethod: 'RAZORPAY', status: 'pending_payment' }, { $set: { status: 'payment_failed', paymentStatus: 'failed' } }, { new: true });
    if (order) await releaseInventory(order.items);
    res.json({ message: 'Payment failure recorded', order });
  } catch (e) { next(e); }
});

router.get('/my', requireAuth, async (req, res, next) => {
  try { res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 })); } catch (e) { next(e); }
});
router.get('/', requireAuth, requireAdmin, async (_req, res, next) => {
  try { res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(500)); } catch (e) { next(e); }
});
router.patch('/:id/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const allowed = ['processing', 'shipped', 'delivered', 'cancelled'];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ message: 'Invalid order status' });
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.status === 'pending_payment' || order.status === 'payment_failed') return res.status(409).json({ message: 'Cannot update an unpaid order' });
    if (order.status === 'cancelled') return res.status(409).json({ message: 'Cancelled orders cannot be reopened' });
    if (req.body.status === 'cancelled' && order.status !== 'cancelled') await releaseInventory(order.items);
    order.status = req.body.status; await order.save();
    res.json(order);
  } catch (e) { next(e); }
});
export default router;
