import express from 'express';
import { getHistoricalData } from '../controllers/marketData.controller.js';

const router = express.Router();

// GET /api/market-data?symbol=BTCUSDT&interval=1m&limit=100
router.get('/', getHistoricalData);

export default router;
