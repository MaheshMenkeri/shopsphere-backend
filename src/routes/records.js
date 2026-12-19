import { Router } from 'express'; 
import Record from '../models/Record.js'; 
import { requireAuth } from '../middleware/auth.js';
const r = Router();

r.get('/', async (_req, res, next) => { 
    try { 
        res.json(await Record.find().sort({ createdAt: -1 }).limit(200)); 
    } 
    catch (e) { 
        next(e); 
    } 
});
r.post('/', requireAuth, async (req, res, next) => { try { res.status(201).json(await Record.create({ ...req.body, createdBy: req.user.id })); } catch (e) { next(e); } });
r.patch('/:id', requireAuth, async (req, res, next) => { try { const x = await Record.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); if (!x) return res.status(404).json({ message: 'Not found' }); res.json(x); } catch (e) { next(e); } });
r.delete('/:id', requireAuth, async (req, res, next) => { try { const x = await Record.findByIdAndDelete(req.params.id); if (!x) return res.status(404).json({ message: 'Not found' }); res.status(204).end(); } catch (e) { next(e); } });

export default r;
