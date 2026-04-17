import express from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './authRoutes.js';
import tradeRoutes from './tradeRoutes.js';
import userRoutes from './user.routes.js';
import strategyRoutes from './strategy.routes.js';
import marketDataRoutes from './marketData.routes.js';
import regimeRoutes from './regime.routes.js';
import sessionRoutes from './session.routes.js';
import analyticsRoutes from './analytics.routes.js';

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/trade', tradeRoutes);
router.use('/user', userRoutes);
router.use('/strategy', strategyRoutes);
router.use('/market-data', marketDataRoutes);
router.use('/regime', regimeRoutes);
router.use('/session', sessionRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
