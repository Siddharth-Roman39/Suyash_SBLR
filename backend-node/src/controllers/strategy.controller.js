import asyncHandler from 'express-async-handler';
import { config } from '../config/env.js';
import Strategy from '../models/strategy.model.js';
import StrategyRun from '../models/strategyRun.model.js';

const PAPER_USER_ID = '000000000000000000000001';

// Default to port 8000 where FastAPI runs
const PYTHON_ENGINE_URL = 'http://127.0.0.1:8000';

/**
 * Proxy POST /api/strategy/backtest to Python /backtest/run
 */
export const runBacktest = asyncHandler(async (req, res) => {
    const { strategy, data, parameters, sessionId, strategyId } = req.body;

    if (!strategy || !data || !Array.isArray(data)) {
        res.status(400);
        throw new Error('Missing require fields: strategy, data (Array)');
    }

    try {
        const pyRes = await fetch(`${PYTHON_ENGINE_URL}/backtest/run`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ strategy, data, parameters: parameters || {} })
        });
        
        const json = await pyRes.json();
        
        if (!pyRes.ok) {
            res.status(pyRes.status);
            throw new Error(json.detail || 'Python Engine Error');
        }

        // Trace and record Execution history automatically if mapped tracking bound endpoints are provided safely
        if (json.metrics && sessionId && strategyId) {
            await StrategyRun.create({
                 strategyId,
                 sessionId,
                 metrics: {
                     total_return: json.metrics.total_return,
                     sharpe_ratio: json.metrics.sharpe_ratio,
                     max_drawdown: json.metrics.max_drawdown,
                     win_rate: json.metrics.win_rate // fallback natively handled safely
                 }
            });
        }

        res.json(json);
    } catch (err) {
        res.status(500);
        throw new Error(`Failed to reach Python Backtest Engine: ${err.message}`);
    }
});

/**
 * Proxy POST /api/strategy/pipeline to Python /pipeline/run
 */
export const runPipeline = asyncHandler(async (req, res) => {
    const { strategy, data, parameters } = req.body;

    if (!strategy || !data || !Array.isArray(data)) {
        res.status(400);
        throw new Error('Missing require fields: strategy, data (Array)');
    }

    try {
        const pyRes = await fetch(`${PYTHON_ENGINE_URL}/pipeline/run`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ strategy, data, parameters: parameters || {} })
        });
        
        const json = await pyRes.json();
        
        if (!pyRes.ok) {
            res.status(pyRes.status);
            throw new Error(json.detail || 'Python Engine Error');
        }

        res.json(json);
    } catch (err) {
        res.status(500);
        throw new Error(`Failed to reach Python Pipeline Engine: ${err.message}`);
    }
});

// ==== NATIVE CRUD ENDPOINTS ====

export const createStrategy = asyncHandler(async (req, res) => {
    const { name, type, parameters, userId = PAPER_USER_ID } = req.body;
    const strat = await Strategy.create({ userId, name, type: type.toUpperCase(), parameters, version: 1 });
    res.status(201).json(strat);
});

export const getStrategies = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    const strats = await Strategy.find({ userId }).sort({ createdAt: -1 }).lean();
    res.json(strats);
});

export const getStrategyById = asyncHandler(async (req, res) => {
    const strat = await Strategy.findById(req.params.id).lean();
    if (!strat) {
        res.status(404);
        throw new Error('Strategy bound not found');
    }
    
    const runs = await StrategyRun.find({ strategyId: strat._id }).populate('sessionId').sort({ createdAt: -1 }).lean();
    res.json({ ...strat, runs });
});

export const createVersion = asyncHandler(async (req, res) => {
    const { parentStrategyId, parameters, userId = PAPER_USER_ID } = req.body;
    const parent = await Strategy.findById(parentStrategyId);
    if (!parent) {
       res.status(404);
       throw new Error('Parent Strategy unidentifiable natively');
    }

    const strat = await Strategy.create({ 
       userId, 
       name: `${parent.name} (v${parent.version + 1})`, 
       type: parent.type, 
       parameters, 
       version: parent.version + 1,
       parentStrategyId: parent._id
    });
    res.status(201).json(strat);
});
