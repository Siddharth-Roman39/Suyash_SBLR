import asyncHandler from 'express-async-handler';
import { config } from '../config/env.js';
import Strategy from '../models/strategy.model.js';
import StrategyRun from '../models/strategyRun.model.js';
import { runBacktest as runNativeBacktest, executeValidationPipeline } from '../services/engine.service.js';

const PAPER_USER_ID = '000000000000000000000001';

/**
 * Execute Backtest natively via Javascript Engine
 */
export const runBacktest = asyncHandler(async (req, res) => {
    const { strategy, data, parameters, sessionId, strategyId } = req.body;

    if (!strategy || !data || !Array.isArray(data)) {
        res.status(400);
        throw new Error('Missing require fields: strategy, data (Array)');
    }

    try {
        const json = runNativeBacktest(strategy, data, parameters || {});
        
        // Trace and record Execution history automatically if mapped tracking bound endpoints are provided safely
        if (json.metrics && sessionId && strategyId) {
            await StrategyRun.create({
                 strategyId,
                 sessionId,
                 metrics: {
                     total_return: json.metrics.cagr || json.metrics.profit,
                     sharpe_ratio: json.metrics.sharpe,
                     max_drawdown: json.metrics.drawdown,
                     win_rate: json.metrics.winRate
                 }
            });
        }

        res.json(json);
    } catch (err) {
        res.status(500);
        throw new Error(`Failed to execute Node Backtest Engine: ${err.message}`);
    }
});

/**
 * Execute Pipeline natively via Javascript Engine
 */
export const runPipeline = asyncHandler(async (req, res) => {
    const { strategy, data, parameters } = req.body;

    if (!strategy || !data || !Array.isArray(data)) {
        res.status(400);
        throw new Error('Missing require fields: strategy, data (Array)');
    }

    try {
        const json = executeValidationPipeline(strategy, data, parameters || {});
        res.json(json);
    } catch (err) {
        res.status(500);
        throw new Error(`Failed to execute Node Pipeline Engine: ${err.message}`);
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
