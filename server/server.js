import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import legacyCollectionRouter from './routes/legacyCollection.js';
import quickShipRouter from './routes/quickShip.js';
import sashesRouter from './routes/sashes.js';
import accessoriesRouter from './routes/accessories.js';
import allCollectionsRouter from './routes/allCollections.js';
import lookbooksRouter from './routes/lookbooks.js';
import ourStoryRouter from './routes/ourStory.js';
import channelsRouter from './routes/channels.js';
import stylistRouter from './routes/stylist.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env.server') });

// Loaded after dotenv because it reads its keys at import time.
const { default: paymentsRouter, sweep } = await import('./routes/payments.js');

const app = express();
const PORT = process.env.PORT || 5000;
const startTime = Date.now();

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || false,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '96kb' }));

// Serve local bridal images directly from the backend server
const PUBLIC_IMAGES_DIR = path.join(__dirname, '../public/images');
app.use('/images', express.static(PUBLIC_IMAGES_DIR, {
  maxAge: '30d',
  immutable: true
}));

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (!req.originalUrl.startsWith('/api/media')) {
      console.log(`[VELORA API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duration}ms)`);
    }
  });
  next();
});

app.get('/api/health',(_req,res)=>res.json({status:'online',uptimeSeconds:Math.floor((Date.now()-startTime)/1000)}))

// Customer records, order totals and authentication are handled by Supabase. Payments only settles card orders.
app.use('/api/legacy-collection', legacyCollectionRouter);
app.use('/api/quick-ship', quickShipRouter);
app.use('/api/sashes', sashesRouter);
app.use('/api/accessories', accessoriesRouter);
app.use('/api/collections', allCollectionsRouter);
app.use('/api/lookbooks', lookbooksRouter);
app.use('/api/our-story', ourStoryRouter);
app.use('/api/channels', channelsRouter);
app.use('/api/stylist', stylistRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api',(_req,res)=>res.status(404).json({error:'Unknown endpoint'}))
const dist=path.resolve(__dirname,'../dist')
app.use(express.static(dist))
app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')))

sweep();
setInterval(sweep, 10 * 60_000).unref();

// Start listening
app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`VELORA Luxury Bridal Backend Server`);
  console.log(`Active URL: http://localhost:${PORT}`);
  console.log(`Health Check: http://localhost:${PORT}/api/health`);
  console.log(`=========================================`);
});
