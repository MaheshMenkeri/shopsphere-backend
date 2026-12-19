import mongoose from 'mongoose';
const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{ product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, name: String, image: String, quantity: { type: Number, min: 1, required: true }, price: { type: Number, min: 0, required: true } }],
  shippingAddress: { fullName: { type: String, required: true }, phone: { type: String, required: true }, line1: { type: String, required: true }, city: { type: String, required: true }, state: { type: String, required: true }, postalCode: { type: String, required: true } },
  subtotal: { type: Number, required: true }, shipping: { type: Number, default: 0 }, total: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['COD', 'RAZORPAY'], default: 'COD' },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  razorpayOrderId: { type: String, index: true, sparse: true }, razorpayPaymentId: String, paymentExpiresAt: Date,
  status: { type: String, enum: ['pending_payment', 'payment_failed', 'placed', 'processing', 'shipped', 'delivered', 'cancelled'], default: 'placed' }
}, { timestamps: true });
orderSchema.index({ createdAt: -1, status: 1 });
export default mongoose.model('Order', orderSchema);
