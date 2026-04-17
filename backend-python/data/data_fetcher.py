import yfinance as yf

def fetch_data(symbol: str):
    data = yf.download(symbol, start="2015-01-01")
    if hasattr(data.columns, 'droplevel'):
        try:
            data.columns = data.columns.droplevel(1)
        except Exception:
            pass
    data = data.dropna()
    return data

# if __name__ == "__main__":
#     data = fetch_data("RELIANCE.NS")
#     print(data.head())