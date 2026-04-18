import express from 'express';
import {
  createSession, getSession, listSessions, updateSession, deleteSession, resetSession
} from '../controllers/session.controller.js';

const router = express.Router();

router.post('/create', createSession);
router.get('/user/:userId', listSessions);
router.get('/:id', getSession);
router.patch('/:id/update', updateSession);
router.delete('/:id', deleteSession);
router.post('/:id/reset', resetSession);

export default router;
