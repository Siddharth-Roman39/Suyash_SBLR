import express from 'express';
import { runBacktest, runPipeline, createStrategy, getStrategies, getStrategyById, createVersion } from '../controllers/strategy.controller.js';

const router = express.Router();
router.post('/backtest', runBacktest);
router.post('/pipeline', runPipeline);

// Mongoose lifecycle endpoints mapping
router.post('/create', createStrategy);
router.get('/user/:userId', getStrategies);
router.post('/version', createVersion);
router.get('/:id', getStrategyById);

export default router;
