import { Router } from 'express';
import crypto from 'node:crypto';
import Order from '../models/Order.js';
import { releaseInventory } from '../services/inventory.js';
const router = Router();
router.post('/', async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return res.status(503).json({ message: 'Webhook secret is not configured' });
    const signature = req.headers['x-razorpay-signature'];
    const expected = crypto.createHmac('sha256', secret).update(req.body).digest();
    const received = Buffer.from(String(signature || ''), 'hex');
    if (received.length !== expected.length || !crypto.timingSafeEqual(expected, received)) return res.status(400).json({ message: 'Invalid webhook signature' });
    const event = JSON.parse(req.body.toString('utf8'));
    const paymentEntity = event.payload?.payment?.entity;
    if (!paymentEntity?.order_id) return res.json({ received: true, ignored: true });
    const order = await Order.findOne({ razorpayOrderId: paymentEntity.order_id, paymentMethod: 'RAZORPAY' });
    if (!order) return res.json({ received: true, ignored: true });
    if (event.event === 'payment.captured' && order.status === 'pending_payment' && order.paymentStatus !== 'paid') {
      order.paymentStatus = 'paid'; order.razorpayPaymentId = paymentEntity.id; order.status = 'placed'; await order.save();
    } else if (event.event === 'payment.failed' && order.status === 'pending_payment') {
      order.paymentStatus = 'failed'; order.status = 'payment_failed'; await order.save(); await releaseInventory(order.items);
    }
    res.json({ received: true });
  } catch (error) {
    console.error('Razorpay webhook error:', error);
    res.status(500).json({ message: 'Webhook processing failed' });
  }
});
export default router;
