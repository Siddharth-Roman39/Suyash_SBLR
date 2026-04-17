import express from 'express';
import { executeTrade, getHistory, getSessionTrades, triggerOrder } from '../controllers/tradeController.js';

const router = express.Router();

router.post('/execute', executeTrade);
router.post('/trigger', triggerOrder);
router.get('/history/:userId', getHistory);
router.get('/session/:sessionId', getSessionTrades);

export default router;