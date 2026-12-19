import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import uploadRoutes from './routes/uploads.js';
import analyticsRoutes from './routes/analytics.js';
import razorpayWebhook from './routes/razorpayWebhook.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { expirePendingPayments } from './services/paymentCleanup.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet());
// const origins = ('http://localhost:5173').split(',').map(x => x.trim());
const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(x => x.trim());
app.use(cors({ origin: origins }));
// Razorpay webhook signatures must be verified against the untouched raw request body.
app.use('/api/webhooks/razorpay', express.raw({ type: 'application/json' }), razorpayWebhook);
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.get('/', (_req, res) => res.json({ name: 'ShopSphere Pro API', version: '2.0.0' }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', application: 'ShopSphere Pro' }));
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use(notFound);
app.use(errorHandler);

const port = process.env.PORT || 5000;
connectDB(process.env.MONGO_URI).then(() => {
  app.listen(port, () => console.log(`ShopSphere API listening on ${port}`));
  expirePendingPayments().catch(console.error);
  setInterval(() => expirePendingPayments().catch(console.error), 60 * 1000).unref();
}).catch(err => { console.error('Database connection failed', err); process.exit(1); });
