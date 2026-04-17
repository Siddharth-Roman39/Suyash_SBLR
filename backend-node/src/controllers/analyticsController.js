import asyncHandler from 'express-async-handler';
import { getSessionAnalytics as getSessionAnalyticsSvc } from '../services/analytics.service.js';
import { getRegimeAnalytics } from '../services/regimeAnalytics.service.js';

/**
 * GET /api/analytics/session/:sessionId
 */
export const getSessionAnalytics = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  if (!sessionId) {
    res.status(400);
    throw new Error('sessionId is required');
  }

  const metrics = await getSessionAnalyticsSvc(sessionId);
  res.json(metrics);
});

export const getSessionRegimeAnalytics = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const analytics = await getRegimeAnalytics(sessionId);
  res.json(analytics);
});
