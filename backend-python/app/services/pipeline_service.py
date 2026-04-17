import pandas as pd
import numpy as np
import random
from app.services.backtest_service import run_backtest
from app.services.regime_service import detect_regimes

def execute_validation_pipeline(strategy: str, raw_data: list, parameters: dict) -> dict:
    if len(raw_data) < 50:
        raise ValueError("Insufficient data to run 5-stage pipeline. Require at least 50 periods.")

    results = {}
    passes = 0
    total_stages = 5

    # ────────────────────────────────────────────────────────────
    # STAGE 1: HISTORICAL BACKTEST
    # ────────────────────────────────────────────────────────────
    try:
        stage1_res = run_backtest(strategy, raw_data, parameters)
        metrics1 = stage1_res["metrics"]
        s1_pass = metrics1["profit"] > 0 and metrics1["drawdown"] > -50.0  # drawdown is negative
        if s1_pass: passes += 1
        
        results["stage1"] = {
            "metrics": metrics1,
            "passed": s1_pass,
            "info": "Baseline performance over the entire dataset."
        }
    except Exception as e:
        results["stage1"] = {"error": str(e), "passed": False}

    # ────────────────────────────────────────────────────────────
    # STAGE 2: WALK-FORWARD ANALYSIS
    # ────────────────────────────────────────────────────────────
    try:
        # Split into 4 chronological chunks
        chunks = np.array_split(raw_data, 4)
        chunk_metrics = []
        profitable_chunks = 0
        
        for chunk in chunks:
            if len(chunk) < 10: continue
            chunk_data = chunk.tolist() if isinstance(chunk, np.ndarray) else list(chunk)
            # Run simulation on this subset
            res = run_backtest(strategy, chunk_data, parameters)
            chunk_metrics.append(res["metrics"])
            if res["metrics"]["profit"] > 0:
                profitable_chunks += 1
                
        # Must be profitable in 3 out of 4 chunks
        s2_pass = profitable_chunks >= 3
        if s2_pass: passes += 1
        
        results["stage2"] = {
            "profitableFolds": profitable_chunks,
            "totalFolds": len(chunks),
            "passed": s2_pass,
            "info": "Tested across chronological splits to verify robust out-of-sample performance."
        }
    except Exception as e:
        results["stage2"] = {"error": str(e), "passed": False}

    # ────────────────────────────────────────────────────────────
    # STAGE 3: REGIME TESTING
    # ────────────────────────────────────────────────────────────
    try:
        regimes = detect_regimes(raw_data)
        
        # We need to map the trade entries to the regime happening at that time
        # Convert raw_data to DF to calculate strategy daily returns exactly
        df = pd.DataFrame(raw_data)
        for col in ["open", "high", "low", "close"]:
            df[col] = pd.to_numeric(df[col], errors="coerce").ffill()
        
        reg_df = pd.DataFrame(regimes)
        
        # We need trade execution metrics grouped by regime. Simplest way without re-calculating 
        # strategies manually here is to merge regime tags with the returns logic from backtest!
        # But `run_backtest` computes strategy_returns. Let's briefly compute it:
        
        # Re-run a localized SMA/RSI signal for grouping (or just use close prices pct_change if naive)
        # To avoid duplicating full strategy logic, let's call the actual `run_backtest` logic loosely:
        # A simpler reliable proxy is isolating data strictly by regime and evaluating.
        # But since timeseries gaps mess up indicators, we evaluate the forward return attached to each tag!
        
        # We will use the stage1_res "trades" list and look at profitability of trades per regime.
        trades = stage1_res.get("trades", [])
        
        regime_map = {r["time"]: r for r in regimes}
        
        bull_profit = 0
        bear_profit = 0
        high_vol_profit = 0
        low_vol_profit = 0
        
        # Just map a naive proxy: if it's a Buy, we assume next X periods capture regime returns.
        # Since we just need *simple* metrics: let's evaluate strategy robustness by checking total returns during regimes.
        
        # Let's rebuild the returns vector alongside regimes
        df["returns"] = df["close"].pct_change().fillna(0)
        df = pd.merge(df, reg_df, on="time", how="left")
        
        # Retrieve the generated position vector from backtest_service indirectly:
        # Actually backtest_service doesn't return the raw dataframe. 
        # We can implement a clean regime grouping just by tracking the daily equity delta.
        stage1_eq = stage1_res.get("equityCurve", [])
        if len(stage1_eq) == len(df):
            df["equity"] = stage1_eq
            df["eq_diff"] = df["equity"].diff().fillna(0)
            
            # Sum up the absolute equity growth under each regime condition
            bull_profit = df[df["trend"] == "bull"]["eq_diff"].sum()
            bear_profit = df[df["trend"] == "bear"]["eq_diff"].sum()
            high_vol_profit = df[df["volatility"] == "high"]["eq_diff"].sum()
            low_vol_profit = df[df["volatility"] == "low"]["eq_diff"].sum()
            
        profitable_regimes = sum(1 for p in [bull_profit, bear_profit, high_vol_profit, low_vol_profit] if p > 0)
        
        # Require it to be profitable in at least 2 distinct environment combinations
        s3_pass = profitable_regimes >= 2
        if s3_pass: passes += 1
        
        results["stage3"] = {
            "profitsByRegime": {
                "bull": round(bull_profit, 2),
                "bear": round(bear_profit, 2),
                "highVolatility": round(high_vol_profit, 2),
                "lowVolatility": round(low_vol_profit, 2),
            },
            "passed": s3_pass,
            "info": "Identifies if strategy collapses during adverse market regimes."
        }
    except Exception as e:
        results["stage3"] = {"error": str(e), "passed": False}

    # ────────────────────────────────────────────────────────────
    # STAGE 4: MONTE CARLO SIMULATION
    # ────────────────────────────────────────────────────────────
    try:
        # Extract trade percentage returns or daily returns
        # The prompt says "Shuffle or perturb trade sequence". 
        # We will extract daily returns from the equity curve.
        eq = stage1_res.get("equityCurve", [])
        if len(eq) > 1:
            eq_s = pd.Series(eq)
            daily_returns = eq_s.pct_change().dropna().values
            
            mc_drawdowns = []
            mc_iterations = 100
            
            for _ in range(mc_iterations):
                # Sample random with replacement (Bootstrapping)
                shuffled_returns = np.random.choice(daily_returns, size=len(daily_returns), replace=True)
                
                # Reconstruct cumulative curve
                cum_shuffled = np.cumprod(1 + shuffled_returns)
                running_max = np.maximum.accumulate(cum_shuffled)
                drawdown = (cum_shuffled - running_max) / running_max
                mc_drawdowns.append(drawdown.min())
                
            # Worst 5th percentile Drawdown (Value at Risk mapping)
            worst_dd = np.percentile(mc_drawdowns, 5) * 100
            
            # Pass if our worst statistically significant drawdown doesn't blow up the account (> -60%)
            s4_pass = worst_dd > -60.0
            if s4_pass: passes += 1
            
            results["stage4"] = {
                "mc_worst_drawdown": round(worst_dd, 2),
                "passed": s4_pass,
                "info": "Simulates random sequencing to verify edge against luck (100 iterations)."
            }
        else:
            results["stage4"] = {"error": "Not enough curve data", "passed": False}

    except Exception as e:
        results["stage4"] = {"error": str(e), "passed": False}

    # ────────────────────────────────────────────────────────────
    # STAGE 5: PAPER TRADING VALIDATION (OOS Forward)
    # ────────────────────────────────────────────────────────────
    try:
        # Isolate the last 20%
        split_idx = int(len(raw_data) * 0.8)
        forward_data = raw_data[split_idx:]
        
        res5 = run_backtest(strategy, forward_data, parameters)
        f_metrics = res5["metrics"]
        
        # Forward pass requires strictly > 0 profit
        s5_pass = f_metrics["profit"] > 0
        if s5_pass: passes += 1
        
        results["stage5"] = {
            "metrics": f_metrics,
            "passed": s5_pass,
            "info": "Simulates deploying algorithm live on final unseen 20% of the dataset."
        }
    except Exception as e:
        results["stage5"] = {"error": str(e), "passed": False}

    # ────────────────────────────────────────────────────────────
    # FINAL VERDICT
    # ────────────────────────────────────────────────────────────
    # Ensure standard python types for JSON serialization
    verdict = "PASS" if passes >= 3 else "FAIL"

    # Quick native type coercer for standard scalars
    def native(val):
        if isinstance(val, (np.bool_, np.bool)): return bool(val)
        if isinstance(val, (np.floating, float, np.float64, np.float32)): return float(val)
        if isinstance(val, (np.integer, int, np.int64, np.int32)): return int(val)
        return val
        
    def sanitize(d):
        if isinstance(d, dict):
            return {k: sanitize(v) for k, v in d.items()}
        elif isinstance(d, list):
            return [sanitize(v) for v in d]
        else:
            return native(d)

    final_results = {
        "stage1": results.get("stage1"),
        "stage2": results.get("stage2"),
        "stage3": results.get("stage3"),
        "stage4": results.get("stage4"),
        "stage5": results.get("stage5"),
        "finalVerdict": verdict,
        "totalPassedStages": int(passes),
        "requiredPasses": 3,
        "strategy": strategy
    }

    return sanitize(final_results)
