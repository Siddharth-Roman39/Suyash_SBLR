import asyncHandler from 'express-async-handler';
import * as SessionService from '../services/session.service.js';

const PAPER_USER_ID = '000000000000000000000001';

export const createSession = asyncHandler(async (req, res) => {
  const { name, asset, timeframe, startDate, endDate } = req.body;
  if (!name || !asset || !timeframe || !startDate || !endDate) {
      res.status(400);
      throw new Error('Please provide all required fields');
  }
  const session = await SessionService.createSession({
    userId: PAPER_USER_ID,
    name, asset, timeframe, startDate, endDate
  });
  res.status(201).json(session);
});

export const getSession = asyncHandler(async (req, res) => {
  const session = await SessionService.getSessionById(req.params.id);
  if (!session) {
    res.status(404);
    throw new Error('Session not found');
  }
  res.json(session);
});

export const listSessions = asyncHandler(async (req, res) => {
  const userId = req.params.userId || PAPER_USER_ID;
  const sessions = await SessionService.getSessionsByUser(userId);
  res.json(sessions);
});

export const updateSession = asyncHandler(async (req, res) => {
  const { currentIndex, currentBalance, status, totalEquity } = req.body;
  
  // construct updates object to avoid undefined overwrites
  const updates = {};
  if (currentIndex !== undefined) updates.currentIndex = currentIndex;
  if (currentBalance !== undefined) updates.currentBalance = currentBalance;
  if (status !== undefined) updates.status = status;
  if (totalEquity !== undefined) updates.totalEquity = totalEquity;

  const session = await SessionService.updateSession(req.params.id, updates);
  res.json(session);
});

export const deleteSession = asyncHandler(async (req, res) => {
  await SessionService.deleteSession(req.params.id);
  res.json({ message: 'Session removed' });
});

export const resetSession = asyncHandler(async (req, res) => {
  const session = await SessionService.resetSessionTrades(req.params.id);
  res.json({ message: 'Session reset', session });
});
