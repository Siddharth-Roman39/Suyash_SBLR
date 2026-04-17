import express from 'express';
import { getSessionAnalytics, getSessionRegimeAnalytics } from '../controllers/analyticsController.js';

const router = express.Router();

router.get('/session/:sessionId', getSessionAnalytics);
router.get('/regime/:sessionId', getSessionRegimeAnalytics);

export default router;
