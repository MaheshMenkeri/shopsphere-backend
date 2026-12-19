import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
await mongoose.connect(process.env.MONGO_URI);
const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) in .env');
const existing = await User.findOne({ email });
if (existing) {
  existing.role = 'admin';
  existing.name = process.env.ADMIN_NAME || existing.name;
  await existing.save();
  console.log(`Promoted ${email} to admin`);
} else {
  await User.create({ name: process.env.ADMIN_NAME || 'ShopSphere Admin', email, passwordHash: await bcrypt.hash(password, 12), role: 'admin' });
  console.log(`Admin created: ${email}`);
}
await mongoose.disconnect();
