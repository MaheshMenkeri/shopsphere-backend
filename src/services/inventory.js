import Product from '../models/Product.js';

// Reserves stock using conditional atomic updates. If any line fails, previous
// reservations are compensated before returning an error to the caller.
export async function reserveInventory(items) {
  const reserved = [];
  for (const item of items) {
    const result = await Product.updateOne(
      { _id: item.product, stock: { $gte: item.quantity } },
      { $inc: { stock: -item.quantity } }
    );
    if (result.modifiedCount !== 1) {
      for (const prior of reserved) await Product.updateOne({ _id: prior.product }, { $inc: { stock: prior.quantity } });
      const error = new Error(`Insufficient stock for ${item.name}`);
      error.status = 409;
      throw error;
    }
    reserved.push(item);
  }
}
export async function releaseInventory(items) {
  await Promise.all(items.map(item => Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } })));
}
