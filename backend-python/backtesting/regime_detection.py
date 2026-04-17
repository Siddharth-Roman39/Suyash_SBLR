import pandas as pd
import numpy as np

def detect_regimes(data: pd.DataFrame, trend_window=50, vol_window=20) -> pd.DataFrame:
    """
    Adds market regime classifications to the OHLCV dataframe.
    Trend: Bull (Close > SMA50), Bear (Close < SMA50)
    Volatility: High (Rolling Std > Median Vol), Low (Rolling Std < Median Vol)
    """
    df = data.copy()
    
    # 1. Trend Detection
    df['trend_sma'] = df['Close'].rolling(window=trend_window).mean()
    df['regime_trend'] = np.where(df['Close'] > df['trend_sma'], 'bull', 'bear')
    
    # 2. Volatility Detection
    # Calculate daily returns
    df['daily_return'] = df['Close'].pct_change()
    
    # Rolling standard deviation (Volatility proxy)
    df['rolling_volatility'] = df['daily_return'].rolling(window=vol_window).std()
    
    # Define threshold (e.g., expanding median or a fixed rolling median)
    median_vol = df['rolling_volatility'].expanding().median()
    df['regime_volatility'] = np.where(df['rolling_volatility'] > median_vol, 'high_vol', 'low_vol')
    
    # Combined Regime
    df['regime'] = df['regime_trend'] + '_' + df['regime_volatility']
    
    # Clean up intermediate columns to keep memory low if preferred
    df.drop(columns=['trend_sma', 'daily_return', 'rolling_volatility'], inplace=True, errors='ignore')
    
    return df
