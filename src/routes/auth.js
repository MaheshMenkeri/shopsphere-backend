import {Router} from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import {requireAuth} from '../middleware/auth.js';
const r = Router();
const token = u => jwt.sign({
    id: u._id,
    name: u.name,
    email: u.email,
    role: u.role
}, process.env.JWT_SECRET, {expiresIn: '1d'});
r.post('/register', async (req, res, next) => {
    try {
        const {name, email, password} = req.body;
        if (!name || !email || !password || password.length < 8) 
            return res
                .status(400)
                .json({message: 'Name, email and password (8+ chars) required'});
        if (await User.findOne({email})) 
            return res
                .status(409)
                .json({message: 'Email already registered'});
        const u = await User.create({
            name,
            email,
            passwordHash: await bcrypt.hash(password, 12)
        });
        res
            .status(201)
            .json({
                token: token(u),
                user: {
                    id: u._id,
                    name,
                    email,
                    role: u.role
                }
            });
    } catch (e) {
        next(e);
    }
});
r.post('/login', async (req, res, next) => {
    try {
        const u = await User.findOne({email: req.body.email});
        if (!u || !await bcrypt.compare(req.body.password || '', u.passwordHash)) 
            return res
                .status(401)
                .json({message: 'Invalid credentials'});
        res.json({
            token: token(u),
            user: {
                id: u._id,
                name: u.name,
                email: u.email,
                role: u.role
            }
        });
    } catch (e) {
        next(e);
    }
});
r.get('/me', requireAuth, (req, res) => res.json({user: req.user}));
export default r;
