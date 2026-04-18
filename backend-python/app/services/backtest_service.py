import pandas as pd
import numpy as np

def run_backtest(strategy_name: str, raw_data: list, params: dict) -> dict:
    # 1. Convert JSON list to DataFrame
    df = pd.DataFrame(raw_data)
    
    # Ensure standard OHLCV numeric columns
    for col in ["open", "high", "low", "close"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
        
    df.ffill(inplace=True)
    
    # 2. Select strategy
    df["signal"] = 0
    strategy_name = strategy_name.upper()
    
    if strategy_name == "SMA":
        short_window = int(params.get("shortWindow", 10))
        long_window = int(params.get("longWindow", 50))
        df["SMA_short"] = df["close"].rolling(window=short_window).mean()
        df["SMA_long"] = df["close"].rolling(window=long_window).mean()
        df.loc[df["SMA_short"] > df["SMA_long"], "signal"] = 1
        df.loc[df["SMA_short"] < df["SMA_long"], "signal"] = -1
        
    elif strategy_name == "RSI":
        window = int(params.get("window", 14))
        delta = df["close"].diff()
        up, down = delta.copy(), delta.copy()
        up[up < 0] = 0
        down[down > 0] = 0
        roll_up = up.rolling(window).mean()
        roll_down = down.abs().rolling(window).mean()
        rs = roll_up / roll_down
        df["RSI"] = 100.0 - (100.0 / (1.0 + rs))
        df.loc[df["RSI"] < 30, "signal"] = 1
        df.loc[df["RSI"] > 70, "signal"] = -1
        df["signal"] = df["signal"].replace(to_replace=0, value=np.nan).ffill().fillna(0)
        
    elif strategy_name == "MACD":
        fast = int(params.get("fast", 12))
        slow = int(params.get("slow", 26))
        signal_window = int(params.get("signal", 9))
        exp1 = df["close"].ewm(span=fast, adjust=False).mean()
        exp2 = df["close"].ewm(span=slow, adjust=False).mean()
        df["MACD"] = exp1 - exp2
        df["Signal_Line"] = df["MACD"].ewm(span=signal_window, adjust=False).mean()
        df.loc[df["MACD"] > df["Signal_Line"], "signal"] = 1
        df.loc[df["MACD"] < df["Signal_Line"], "signal"] = -1
        
    else:
        raise ValueError(f"Unknown strategy: {strategy_name}")

    # Shift signal to avoid look-ahead bias (can't trade on the close of the signal bar)
    df["position"] = df["signal"].shift(1).fillna(0)

    # 3. Simulate Equity Curve & Trades
    initial_capital = params.get("initialCapital", 100000.0)
    
    df["returns"] = df["close"].pct_change().fillna(0)
    df["strategy_returns"] = df["position"] * df["returns"]
    
    cumulative_returns = (1 + df["strategy_returns"]).cumprod()
    df["equity"] = initial_capital * cumulative_returns
    
    df["trade_trigger"] = df["position"].diff()
    
    trades = []
    paired_trades = []
    current_trade = None
    
    for idx, row in df.iterrows():
        pos = row["position"]
        trigger = row["trade_trigger"]
        
        if trigger != 0 and pd.notna(trigger):
            if current_trade is not None:
                current_trade["exitTime"] = row["time"]
                current_trade["exitPrice"] = row["close"]
                
                ret = (current_trade["exitPrice"] - current_trade["entryPrice"]) / current_trade["entryPrice"]
                if current_trade["type"] == "SHORT":
                    ret = -ret
                    
                current_trade["returnPct"] = round(ret * 100, 2)
                current_trade["pnl"] = ret * initial_capital
                commission = initial_capital * 0.0005 * 2 # 0.05% entry and exit approximate mapping
                current_trade["commission"] = commission
                current_trade["netPnl"] = round(current_trade["pnl"] - commission, 2)
                
                paired_trades.append(current_trade)
                current_trade = None
            
            if pos == 1:
                current_trade = {"entryTime": row["time"], "entryPrice": row["close"], "type": "LONG"}
                trades.append({"time": row["time"], "type": "BUY", "price": row["close"]})
            elif pos == -1:
                current_trade = {"entryTime": row["time"], "entryPrice": row["close"], "type": "SHORT"}
                trades.append({"time": row["time"], "type": "SELL", "price": row["close"]})
            elif pos == 0:
                trades.append({"time": row["time"], "type": "CLOSE", "price": row["close"]})
                
    if current_trade is not None:
        last_row = df.iloc[-1]
        current_trade["exitTime"] = last_row["time"]
        current_trade["exitPrice"] = last_row["close"]
        ret = (current_trade["exitPrice"] - current_trade["entryPrice"]) / current_trade["entryPrice"]
        if current_trade["type"] == "SHORT":
            ret = -ret
        current_trade["returnPct"] = round(ret * 100, 2)
        current_trade["pnl"] = ret * initial_capital
        commission = initial_capital * 0.0005 * 2
        current_trade["commission"] = commission
        current_trade["netPnl"] = round(current_trade["pnl"] - commission, 2)
        paired_trades.append(current_trade)

    # 4. Metrics Calculation
    total_days = max(1, len(df))
    cagr = (cumulative_returns.iloc[-1] ** (365 / total_days)) - 1 if total_days > 365 else cumulative_returns.iloc[-1] - 1
        
    daily_vol = df["strategy_returns"].std()
    sharpe = (df["strategy_returns"].mean() / daily_vol) * np.sqrt(365) if daily_vol != 0 else 0
    
    downside_returns = df[df["strategy_returns"] < 0]["strategy_returns"]
    downside_vol = downside_returns.std()
    sortino = (df["strategy_returns"].mean() / downside_vol) * np.sqrt(365) if downside_vol != 0 and pd.notna(downside_vol) else 0

    running_max = cumulative_returns.cummax()
    drawdown = (cumulative_returns - running_max) / running_max
    max_drawdown = drawdown.min()
    profit = df["equity"].iloc[-1] - initial_capital
    
    gross_profit = sum([t["netPnl"] for t in paired_trades if t["netPnl"] > 0])
    gross_loss = sum([t["netPnl"] for t in paired_trades if t["netPnl"] <= 0])
    total_trades_count = len(paired_trades)
    winning_trades = len([t for t in paired_trades if t["netPnl"] > 0])
    win_rate = (winning_trades / total_trades_count) * 100 if total_trades_count > 0 else 0
    profit_factor = abs(gross_profit / gross_loss) if gross_loss != 0 else (99.9 if gross_profit > 0 else 0)
    expected_payoff = sum([t["netPnl"] for t in paired_trades]) / total_trades_count if total_trades_count > 0 else 0
    total_commission = sum([t["commission"] for t in paired_trades])
    buy_hold_return = ((df["close"].iloc[-1] - df["close"].iloc[0]) / df["close"].iloc[0]) * 100 if len(df) > 0 else 0

    return {
        "equityCurve": df["equity"].tolist(),
        "metrics": {
            "profit": round(profit, 2),
            "grossProfit": round(gross_profit, 2),
            "grossLoss": round(gross_loss, 2),
            "cagr": round(cagr * 100, 2),
            "drawdown": round(max_drawdown * 100, 2),
            "sharpe": round(sharpe, 2),
            "sortino": round(sortino, 2),
            "totalTrades": total_trades_count,
            "winRate": round(win_rate, 2),
            "profitFactor": round(profit_factor, 2),
            "expectedPayoff": round(expected_payoff, 2),
            "commission": round(total_commission, 2),
            "initialCapital": round(initial_capital, 2),
            "buyHoldReturn": round(buy_hold_return, 2)
        },
        "trades": trades,
        "pairedTrades": paired_trades
    }
