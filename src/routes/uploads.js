import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getCloudinary } from '../config/cloudinary.js';
const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) return cb(new Error('Only JPG, PNG, WEBP and AVIF images are allowed'));
  cb(null, true);
} });
router.post('/image', requireAuth, requireAdmin, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Choose an image to upload' });
    const cloudinary = getCloudinary();
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: 'shopsphere/products', resource_type: 'image', transformation: [{ width: 1400, height: 1400, crop: 'limit' }, { quality: 'auto', fetch_format: 'auto' }] }, (error, uploaded) => error ? reject(error) : resolve(uploaded));
      stream.end(req.file.buffer);
    });
    res.status(201).json({ url: result.secure_url, publicId: result.public_id, width: result.width, height: result.height, format: result.format });
  } catch (e) { next(e); }
});
export default router;
