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
    current_capital = initial_capital
    
    trades = []
    equity_curve = []
    
    # Trade tracking tracking state
    entry_price = 0
    in_position = False
    position_type = 0 # 1 for Long, -1 for Short
    
    # We will vectorize the log returns for metrics, but we also want an explicit equity curve
    df["returns"] = df["close"].pct_change().fillna(0)
    df["strategy_returns"] = df["position"] * df["returns"]
    
    # Generate explicit equity curve mapping
    cumulative_returns = (1 + df["strategy_returns"]).cumprod()
    df["equity"] = initial_capital * cumulative_returns
    
    # Generate imaginary trade logs (vectorized transitions)
    df["trade_trigger"] = df["position"].diff()
    
    # Extract trade triggers for the JSON output
    for idx, row in df[df["trade_trigger"] != 0].dropna().iterrows():
        # diff() non-zero means position changed
        pos = row["position"]
        if pos == 1:
            trades.append({"time": row["time"], "type": "BUY", "price": row["close"]})
        elif pos == -1:
            trades.append({"time": row["time"], "type": "SELL", "price": row["close"]})
        elif pos == 0:
            trades.append({"time": row["time"], "type": "CLOSE", "price": row["close"]})

    # 4. Metrics Calculation
    total_days = max(1, len(df))
    trading_days_per_year = 252 # standard crypto is 365, but maintaining 252 for traditional compatibility
    if total_days > 365:
        cagr = (cumulative_returns.iloc[-1] ** (365 / total_days)) - 1
    else:
        cagr = cumulative_returns.iloc[-1] - 1
        
    daily_vol = df["strategy_returns"].std()
    sharpe = (df["strategy_returns"].mean() / daily_vol) * np.sqrt(365) if daily_vol != 0 else 0
    
    running_max = cumulative_returns.cummax()
    drawdown = (cumulative_returns - running_max) / running_max
    max_drawdown = drawdown.min()
    
    profit = df["equity"].iloc[-1] - initial_capital
    
    return {
        "equityCurve": df["equity"].tolist(),
        "metrics": {
            "profit": round(profit, 2),
            "cagr": round(cagr * 100, 2),
            "drawdown": round(max_drawdown * 100, 2),
            "sharpe": round(sharpe, 2)
        },
        "trades": trades
    }
