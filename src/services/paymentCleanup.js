import Order from '../models/Order.js';
import { releaseInventory } from './inventory.js';
export async function expirePendingPayments() {
  const expired = await Order.find({ status: 'pending_payment', paymentStatus: 'pending', paymentExpiresAt: { $lte: new Date() } }).limit(100);
  for (const order of expired) {
    const changed = await Order.updateOne({ _id: order._id, status: 'pending_payment', paymentStatus: 'pending' }, { $set: { status: 'payment_failed', paymentStatus: 'failed' } });
    if (changed.modifiedCount === 1) await releaseInventory(order.items);
  }
}
