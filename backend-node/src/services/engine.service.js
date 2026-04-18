export const detectRegimes = (rawData) => {
    if (!rawData || rawData.length === 0) return [];
    
    const df = rawData.map(d => ({
        time: d.time,
        close: Number(d.close) || 0
    }));
    
    const n = df.length;
    const shortWindow = Math.min(20, n);
    const longWindow = Math.min(50, n);
    const volWindow = Math.min(20, n);
    const medWindow = Math.min(100, n);

    const calcMean = (arr) => arr.length ? arr.reduce((a,b)=>a+b,0)/arr.length : 0;
    const calcStd = (arr) => {
        if(arr.length<2) return 0;
        const mean = calcMean(arr);
        const variance = arr.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / (arr.length - 1);
        return Math.sqrt(variance);
    };
    const calcMedian = (arr) => {
        if(!arr.length) return 0;
        const sorted = [...arr].sort((a,b)=>a-b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    };

    const rollingStds = [];
    
    for (let i = 0; i < n; i++) {
        const sliceShort = df.slice(Math.max(0, i - shortWindow + 1), i + 1).map(x=>x.close);
        const sliceLong = df.slice(Math.max(0, i - longWindow + 1), i + 1).map(x=>x.close);
        const sliceVol = df.slice(Math.max(0, i - volWindow + 1), i + 1).map(x=>x.close);
        
        df[i].smaShort = calcMean(sliceShort);
        df[i].smaLong = calcMean(sliceLong);
        df[i].trend = df[i].smaShort >= df[i].smaLong ? 'bull' : 'bear';
        
        const std = calcStd(sliceVol);
        df[i].rollingStd = std;
        rollingStds.push(std);
    }
    
    for (let i = 0; i < n; i++) {
        const sliceMed = rollingStds.slice(Math.max(0, i - medWindow + 1), i + 1);
        df[i].stdMedian = calcMedian(sliceMed);
        df[i].volatility = df[i].rollingStd > df[i].stdMedian ? 'high' : 'low';
    }
    
    return df.map(row => ({
        time: row.time,
        trend: row.trend,
        volatility: row.volatility
    }));
};

export const runBacktest = (strategyName, rawData, params) => {
    let df = rawData.map(d => ({
        time: d.time,
        open: Number(d.open) || 0,
        high: Number(d.high) || 0,
        low: Number(d.low) || 0,
        close: Number(d.close) || 0,
        signal: 0
    }));
    
    const sName = strategyName.toUpperCase();
    
    if (sName === 'SMA') {
        const shortWindow = parseInt(params.shortWindow || 10);
        const longWindow = parseInt(params.longWindow || 50);
        for(let i=0; i<df.length; i++) {
            const shortSlice = df.slice(Math.max(0, i-shortWindow+1), i+1).map(x=>x.close);
            const longSlice = df.slice(Math.max(0, i-longWindow+1), i+1).map(x=>x.close);
            const smaShort = shortSlice.reduce((a,b)=>a+b,0)/shortSlice.length;
            const smaLong = longSlice.reduce((a,b)=>a+b,0)/longSlice.length;
            if (smaShort > smaLong) df[i].signal = 1;
            else if (smaShort < smaLong) df[i].signal = -1;
            else df[i].signal = i>0 ? df[i-1].signal : 0;
        }
    } else if (sName === 'RSI') {
        const window = parseInt(params.window || 14);
        for(let i=1; i<df.length; i++) {
            let upSum = 0; let downSum = 0;
            const startIdx = Math.max(1, i-window+1);
            let count = i - startIdx + 1;
            for(let j=startIdx; j<=i; j++) {
                const diff = df[j].close - df[j-1].close;
                if(diff > 0) upSum += diff;
                else downSum -= diff;
            }
            const rollUp = upSum / count;
            const rollDown = downSum / count;
            const rs = rollDown === 0 ? 10000 : rollUp / rollDown;
            const rsi = rollDown === 0 ? 100 : 100.0 - (100.0 / (1.0 + rs));
            df[i].rsi = rsi;
            if (rsi < 30) df[i].signal = 1;
            else if (rsi > 70) df[i].signal = -1;
            else df[i].signal = 0;
        }
        let lastSignal = 0;
        for(let i=0; i<df.length; i++){
            if(df[i].signal !== 0) lastSignal = df[i].signal;
            else df[i].signal = lastSignal;
        }
    } else if (sName === 'MACD') {
        const fast = parseInt(params.fast || 12);
        const slow = parseInt(params.slow || 26);
        const signalWindow = parseInt(params.signal || 9);
        
        const calcEwma = (data, span) => {
            const alpha = 2 / (span + 1);
            let ewma = [];
            ewma.push(data[0]);
            for(let i=1; i<data.length; i++){
                ewma.push(data[i] * alpha + ewma[i-1] * (1 - alpha));
            }
            return ewma;
        };
        const closes = df.map(x=>x.close);
        const emaFast = calcEwma(closes, fast);
        const emaSlow = calcEwma(closes, slow);
        const macd = emaFast.map((f, i) => f - emaSlow[i]);
        const macdSignalLine = calcEwma(macd, signalWindow);
        
        for(let i=0; i<df.length; i++) {
            if(macd[i] > macdSignalLine[i]) df[i].signal = 1;
            else if(macd[i] < macdSignalLine[i]) df[i].signal = -1;
            else df[i].signal = 0;
        }
    } else {
        throw new Error(`Unknown strategy: ${strategyName}`);
    }

    for(let i=0; i<df.length; i++) {
        df[i].position = i > 0 ? df[i-1].signal : 0;
    }
    
    const initialCapital = Number(params.initialCapital) || 100000.0;
    const commissionRate = 0.0005;
    
    const trades = [];
    const pairedTrades = [];
    let currentTrade = null;
    let grossProfit = 0.0;
    let grossLoss = 0.0;
    let totalCommission = 0.0;
    let winningTrades = 0;
    
    let currentEntryEquity = 0;
    
    df[0].returns = 0;
    df[0].strategyReturns = 0;
    df[0].equity = initialCapital;
    
    for(let i=1; i<df.length; i++) {
        df[i].returns = (df[i].close - df[i-1].close) / df[i-1].close;
        df[i].strategyReturns = df[i].position * df[i].returns;
        df[i].equity = df[i-1].equity * (1 + df[i].strategyReturns);
    }
    
    for(let i=0; i<df.length; i++) {
        const pos = df[i].position;
        const prevPos = i > 0 ? df[i-1].position : 0;
        const trigger = pos - prevPos;
        const price = df[i].close;
        const timeMs = df[i].time;
        const eq = df[i].equity;
        
        if (trigger !== 0) {
            if (prevPos !== 0 && currentTrade) {
                const rawPnl = eq - currentEntryEquity;
                const commCost = currentEntryEquity * commissionRate * 2;
                totalCommission += commCost;
                const netPnl = rawPnl - commCost;
                
                if (netPnl > 0) { grossProfit += netPnl; winningTrades++; } 
                else { grossLoss += netPnl; }
                
                trades.push({ time: timeMs, type: 'CLOSE', price: price, pnl: Number(netPnl.toFixed(2)) });

                currentTrade.exitTime = timeMs;
                currentTrade.exitPrice = price;
                let ret = (currentTrade.exitPrice - currentTrade.entryPrice) / currentTrade.entryPrice;
                if (currentTrade.type === 'SHORT') ret = -ret;
                
                currentTrade.returnPct = Number((ret * 100).toFixed(2));
                currentTrade.pnl = Number((ret * initialCapital).toFixed(2));
                currentTrade.commission = Number(commCost.toFixed(2));
                currentTrade.netPnl = Number(netPnl.toFixed(2));
                
                pairedTrades.push(currentTrade);
                currentTrade = null;
            }
            if (pos !== 0) {
                currentEntryEquity = eq;
                trades.push({ time: timeMs, type: pos === 1 ? 'BUY' : 'SELL', price: price });
                currentTrade = { entryTime: timeMs, entryPrice: price, type: pos === 1 ? 'LONG' : 'SHORT' };
            }
        }
    }
    
    if (df[df.length-1].position !== 0 && currentTrade) {
        const rawPnl = df[df.length-1].equity - currentEntryEquity;
        const commCost = currentEntryEquity * commissionRate * 2;
        totalCommission += commCost;
        const netPnl = rawPnl - commCost;
        if (netPnl > 0) { grossProfit += netPnl; winningTrades++; } 
        else { grossLoss += netPnl; }
        trades.push({ time: df[df.length-1].time, type: 'CLOSE', price: df[df.length-1].close, pnl: Number(netPnl.toFixed(2)) });

        currentTrade.exitTime = df[df.length-1].time;
        currentTrade.exitPrice = df[df.length-1].close;
        let ret = (currentTrade.exitPrice - currentTrade.entryPrice) / currentTrade.entryPrice;
        if (currentTrade.type === 'SHORT') ret = -ret;
        
        currentTrade.returnPct = Number((ret * 100).toFixed(2));
        currentTrade.pnl = Number((ret * initialCapital).toFixed(2));
        currentTrade.commission = Number(commCost.toFixed(2));
        currentTrade.netPnl = Number(netPnl.toFixed(2));
        
        pairedTrades.push(currentTrade);
        currentTrade = null;
    }
    
    let cumulativeComm = 0;
    df.forEach((row, i) => {
        const prevPos = i > 0 ? df[i-1].position : 0;
        const absDiff = Math.abs(row.position - prevPos);
        if (absDiff > 0) cumulativeComm += Number((initialCapital * commissionRate * 2).toFixed(4));
        row.netEquity = row.equity - cumulativeComm;
    });

    const totalDays = Math.max(1, df.length);
    let cagr = 0;
    const endEquity = df[df.length-1].netEquity;
    if (totalDays > 365) {
        cagr = Math.pow(endEquity / initialCapital, 365 / totalDays) - 1;
    } else {
        cagr = (endEquity / initialCapital) - 1;
    }
    
    const stratReturns = df.map(x=>x.strategyReturns);
    const meanRet = stratReturns.reduce((a,b)=>a+b,0)/stratReturns.length;
    let varianceRet = stratReturns.reduce((a,b)=>a+Math.pow(b-meanRet,2),0)/(stratReturns.length-1 || 1);
    const dailyVol = Math.sqrt(varianceRet);
    const sharpe = dailyVol !== 0 ? (meanRet / dailyVol) * Math.sqrt(365) : 0;
    
    const downsideReturns = stratReturns.map(r => r > 0 ? 0 : r);
    const meanDown = downsideReturns.reduce((a,b)=>a+b,0)/downsideReturns.length;
    let varDown = downsideReturns.reduce((a,b)=>a+Math.pow(b-meanDown,2),0)/(downsideReturns.length-1 || 1);
    const downsideVol = Math.sqrt(varDown);
    const sortino = downsideVol !== 0 ? (meanRet / downsideVol) * Math.sqrt(365) : 0;
    
    let runningMax = 0;
    let maxDrawdown = 0;
    df.forEach(row => {
        if (row.netEquity > runningMax) runningMax = row.netEquity;
        const drawdown = runningMax !== 0 ? (row.netEquity - runningMax) / runningMax : 0;
        if (drawdown < maxDrawdown) maxDrawdown = drawdown;
    });
    
    const netProfit = endEquity - initialCapital;
    const buyHoldReturn = (df[df.length-1].close / df[0].close) - 1;
    const totalRoundTrips = trades.filter(t => t.type === 'CLOSE').length;
    const profitFactor = grossLoss !== 0 ? Math.abs(grossProfit / grossLoss) : (grossProfit > 0 ? grossProfit : 0);
    const winRate = totalRoundTrips > 0 ? winningTrades / totalRoundTrips : 0;
    const expectedPayoff = totalRoundTrips > 0 ? netProfit / totalRoundTrips : 0;
    
    return {
        equityCurve: df.map(x => Number(x.netEquity.toFixed(2))),
        metrics: {
            profit: Number(netProfit.toFixed(2)),
            cagr: Number((cagr * 100).toFixed(2)),
            drawdown: Number((maxDrawdown * 100).toFixed(2)),
            sharpe: Number(sharpe.toFixed(2)),
            sortino: Number(sortino.toFixed(2)),
            grossProfit: Number(grossProfit.toFixed(2)),
            grossLoss: Number(grossLoss.toFixed(2)),
            commission: Number(totalCommission.toFixed(2)),
            buyHoldReturn: Number((buyHoldReturn * 100).toFixed(2)),
            profitFactor: Number(profitFactor.toFixed(3)),
            totalTrades: totalRoundTrips,
            winRate: Number((winRate * 100).toFixed(2)),
            expectedPayoff: Number(expectedPayoff.toFixed(4)),
            initialCapital: initialCapital
        },
        trades,
        pairedTrades
    };
};

export const executeValidationPipeline = (strategy, rawData, parameters) => {
    if (rawData.length < 50) {
        throw new Error("Insufficient data to run 5-stage pipeline. Require at least 50 periods.");
    }

    const results = {};
    let passes = 0;

    let stage1Res;
    try {
        stage1Res = runBacktest(strategy, rawData, parameters);
        const metrics1 = stage1Res.metrics;
        const s1Pass = metrics1.profit > 0 && metrics1.drawdown > -50.0;
        if (s1Pass) passes++;
        
        results.stage1 = {
            metrics: metrics1,
            passed: s1Pass,
            info: "Baseline performance over the entire dataset."
        };
    } catch (e) {
        results.stage1 = { error: e.message, passed: false };
    }

    try {
        const chunkSize = Math.floor(rawData.length / 4);
        let profitableChunks = 0;
        for(let i=0; i<4; i++){
            const chunk = i === 3 ? rawData.slice(i*chunkSize) : rawData.slice(i*chunkSize, (i+1)*chunkSize);
            if(chunk.length < 10) continue;
            const res = runBacktest(strategy, chunk, parameters);
            if(res.metrics.profit > 0) profitableChunks++;
        }
        const s2Pass = profitableChunks >= 3;
        if (s2Pass) passes++;
        results.stage2 = {
            profitableFolds: profitableChunks,
            totalFolds: 4,
            passed: s2Pass,
            info: "Tested across chronological splits to verify robust out-of-sample performance."
        };
    } catch (e) {
        results.stage2 = { error: e.message, passed: false };
    }

    try {
        const regimes = detectRegimes(rawData);
        const stage1Eq = stage1Res.equityCurve;
        
        let bullProfit = 0, bearProfit = 0, highVolProfit = 0, lowVolProfit = 0;
        for(let i=1; i<regimes.length; i++) {
            const eqDiff = stage1Eq[i] - stage1Eq[i-1];
            if(regimes[i].trend === 'bull') bullProfit += eqDiff;
            if(regimes[i].trend === 'bear') bearProfit += eqDiff;
            if(regimes[i].volatility === 'high') highVolProfit += eqDiff;
            if(regimes[i].volatility === 'low') lowVolProfit += eqDiff;
        }
        
        let profitableRegimes = 0;
        if(bullProfit > 0) profitableRegimes++;
        if(bearProfit > 0) profitableRegimes++;
        if(highVolProfit > 0) profitableRegimes++;
        if(lowVolProfit > 0) profitableRegimes++;
        
        const s3Pass = profitableRegimes >= 2;
        if(s3Pass) passes++;
        results.stage3 = {
            profitsByRegime: {
                bull: Number(bullProfit.toFixed(2)),
                bear: Number(bearProfit.toFixed(2)),
                highVolatility: Number(highVolProfit.toFixed(2)),
                lowVolatility: Number(lowVolProfit.toFixed(2))
            },
            passed: s3Pass,
            info: "Identifies if strategy collapses during adverse market regimes."
        };
    } catch (e) {
        results.stage3 = { error: e.message, passed: false };
    }

    try {
        const eq = stage1Res.equityCurve;
        if (eq.length > 1) {
            const dailyReturns = [];
            for(let i=1; i<eq.length; i++){
                dailyReturns.push(eq[i-1] !== 0 ? (eq[i]-eq[i-1])/eq[i-1] : 0);
            }
            const mcDrawdowns = [];
            for(let m=0; m<100; m++){
                const shuffled = [];
                for(let k=0; k<dailyReturns.length; k++){
                    shuffled.push(dailyReturns[Math.floor(Math.random()*dailyReturns.length)]);
                }
                
                let curRunMax = 1.0;
                let curEq = 1.0;
                let mcMaxDrawdown = 0;
                for(let r of shuffled) {
                    curEq *= (1+r);
                    if(curEq > curRunMax) curRunMax = curEq;
                    const dd = (curEq - curRunMax)/curRunMax;
                    if(dd < mcMaxDrawdown) mcMaxDrawdown = dd;
                }
                mcDrawdowns.push(mcMaxDrawdown);
            }
            mcDrawdowns.sort((a,b)=>a-b);
            const worstDd = mcDrawdowns[Math.floor(mcDrawdowns.length * 0.05)] * 100;
            const s4Pass = worstDd > -60.0;
            if (s4Pass) passes++;
            results.stage4 = {
                mc_worst_drawdown: Number(worstDd.toFixed(2)),
                passed: s4Pass,
                info: "Simulates random sequencing to verify edge against luck (100 iterations)."
            };
        } else {
            results.stage4 = { error: "Not enough curve data", passed: false };
        }
    } catch (e) {
        results.stage4 = { error: e.message, passed: false };
    }

    try {
        const splitIdx = Math.floor(rawData.length * 0.8);
        const forwardData = rawData.slice(splitIdx);
        const res5 = runBacktest(strategy, forwardData, parameters);
        const fMetrics = res5.metrics;
        
        const s5Pass = fMetrics.profit > 0;
        if(s5Pass) passes++;
        results.stage5 = {
            metrics: fMetrics,
            passed: s5Pass,
            info: "Simulates deploying algorithm live on final unseen 20% of the dataset."
        };
    } catch (e) {
        results.stage5 = { error: e.message, passed: false };
    }

    results.finalVerdict = passes >= 3 ? "PASS" : "FAIL";
    results.totalPassedStages = passes;
    results.requiredPasses = 3;
    results.strategy = strategy;
    
    // Add stage1 output for UI mapping natively!
    if (stage1Res) {
        results.stage1.equityCurve = stage1Res.equityCurve;
        results.stage1.trades = stage1Res.trades;
    }
    
    return results;
};
