import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import morgan from 'morgan';
import auth from './routes/auth.js';
import records from './routes/records.js';
const app=express();
debugger;
app.use(cors({origin:process.env.CLIENT_ORIGIN||'http://localhost:5173'}));
app.use(express.json({limit:'1mb'})); 
app.use(morgan('dev'));
app.get('/', (_req, res) => {
  res.send('Hello ShopSphere E-commerce!')
})
app.get('/api/health',(_req,res)=>res.json({status:'ok',application:'ShopSphere E-commerce'}));
app.use('/api/auth',auth); app.use('/api/products',records);
app.use((err,_req,res,_next)=>{
  console.error(err);
  res.status(err.status||500).json({message:err.message||'Server error'});
});
mongoose.connect(process.env.MONGO_URI).then(()=>
  app.listen(process.env.PORT||5000,()=>
  console.log('ShopSphere E-commerce API ready'))).catch(e=>{console.error(e);
    process.exit(1);
  });
