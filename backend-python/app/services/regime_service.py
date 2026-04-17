import pandas as pd


def detect_regimes(raw_data: list) -> list:
    """
    Detect bull/bear trend and high/low volatility per candle.
    Returns a list aligned 1:1 with input data — no NaN values guaranteed.
    """
    if not raw_data:
        return []

    df = pd.DataFrame(raw_data)

    # ── Guard: ensure required columns exist ──────────────────────────────────
    if "close" not in df.columns:
        raise ValueError("Input data must contain a 'close' field.")

    # Coerce to numeric, forward-fill any NaNs from bad data
    df["close"] = pd.to_numeric(df["close"], errors="coerce").ffill().bfill()

    n = len(df)

    # ── Trend Detection via SMA crossover ─────────────────────────────────────
    short_window = min(20, n)
    long_window  = min(50, n)

    df["SMA_short"] = df["close"].rolling(window=short_window, min_periods=1).mean()
    df["SMA_long"]  = df["close"].rolling(window=long_window,  min_periods=1).mean()

    # Default neutral -> assign bull/bear
    df["trend"] = "bear"
    df.loc[df["SMA_short"] >= df["SMA_long"], "trend"] = "bull"

    # ── Volatility Detection via rolling std vs adaptive median ───────────────
    vol_window = min(20, n)
    df["rolling_std"] = df["close"].rolling(window=vol_window, min_periods=1).std().fillna(0)

    # Dynamic threshold: rolling median of the std series (adaptive)
    med_window = min(100, n)
    df["std_median"] = (
        df["rolling_std"]
        .rolling(window=med_window, min_periods=1)
        .median()
        .fillna(0)
    )

    df["volatility"] = "low"
    df.loc[df["rolling_std"] > df["std_median"], "volatility"] = "high"

    # ── Build output — guaranteed no NaN, aligned with input ─────────────────
    results = []
    for i, row in df.iterrows():
        results.append({
            "time":       raw_data[i].get("time"),
            "trend":      row["trend"],
            "volatility": row["volatility"],
        })

    return results
