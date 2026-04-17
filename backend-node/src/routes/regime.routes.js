import express from 'express';
import { getRegimeData } from '../controllers/regime.controller.js';

const router = express.Router();

// POST /api/regime
router.post('/', getRegimeData);

export default router;
