import pandas as pd
import numpy as np

def sma_strategy(data, short_window=50, long_window=200):
    df = data.copy()
    df["SMA_short"] = df["Close"].rolling(window=short_window).mean()
    df["SMA_long"] = df["Close"].rolling(window=long_window).mean()

    df["signal"] = 0
    df.loc[df["SMA_short"] > df["SMA_long"], "signal"] = 1
    df.loc[df["SMA_short"] < df["SMA_long"], "signal"] = -1
    return df

def rsi_strategy(data, window=14, overbought=70, oversold=30):
    df = data.copy()
    delta = df['Close'].diff()
    up, down = delta.copy(), delta.copy()
    up[up < 0] = 0
    down[down > 0] = 0
    roll_up = up.rolling(window).mean()
    roll_down = down.abs().rolling(window).mean()
    RS = roll_up / roll_down
    df['RSI'] = 100.0 - (100.0 / (1.0 + RS))
    
    df["signal"] = 0
    df.loc[df['RSI'] < oversold, 'signal'] = 1
    df.loc[df['RSI'] > overbought, 'signal'] = -1
    # Simple carry-forward of signal for RSI
    df['signal'] = df['signal'].replace(to_replace=0, method='ffill')
    return df

def macd_strategy(data, fast=12, slow=26, signal_window=9):
    df = data.copy()
    exp1 = df['Close'].ewm(span=fast, adjust=False).mean()
    exp2 = df['Close'].ewm(span=slow, adjust=False).mean()
    df['MACD'] = exp1 - exp2
    df['Signal_Line'] = df['MACD'].ewm(span=signal_window, adjust=False).mean()
    
    df["signal"] = 0
    df.loc[df['MACD'] > df['Signal_Line'], 'signal'] = 1
    df.loc[df['MACD'] < df['Signal_Line'], 'signal'] = -1
    return df

def calculate_metrics(df):
    """Calculate performance metrics given a dataframe with 'strategy_returns'"""
    # Assuming 'strategy_returns' and 'returns' exist
    total_days = len(df)
    trading_days_per_year = 252
    
    cum_strategy = (1 + df['strategy_returns']).prod()
    cagr = (cum_strategy ** (trading_days_per_year / total_days)) - 1 if total_days > 0 else 0
    
    # Sharpe Ratio (assuming risk-free rate = 0 for simplicity)
    daily_vol = df['strategy_returns'].std()
    sharpe = (df['strategy_returns'].mean() / daily_vol) * np.sqrt(trading_days_per_year) if daily_vol != 0 else 0
    
    # Max Drawdown
    cumulative = (1 + df['strategy_returns']).cumprod()
    running_max = cumulative.cummax()
    drawdown = (cumulative - running_max) / running_max
    max_drawdown = drawdown.min()
    
    return {
        "cagr": round(cagr * 100, 2),
        "sharpeRatio": round(sharpe, 2),
        "maxDrawdown": round(max_drawdown * 100, 2)
    }