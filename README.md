# Systematic Regime-Aware Trading Environment

An institutional-grade systematic trading framework designed to combat curve-fitting and simulate real-time paper trading. This unified full-stack monorepo operates via a strict Microservices structure, isolating UI rendering from database logic and heavy vector mathematics.

## 🚀 Key Features

* **Real-time Market Replay & WebSocket Simulation:** Step-by-step playback of historical data or live `Socket.io` Binance OHLC candle dripping.
* **Paper Trading Execution Engine:** Secure simulated trading using MongoDB. Trades process against live sliding ticks dynamically allocating a $100,000 core balance while floating P&L logic processes locally.
* **Vectorized Analytical Python Engine:** Pandas calculation microservice hosting SMA, MACD, and RSI algorithmic logic.
* **5-Stage Strategy Validation Pipeline:** Run an exhaustive Monte Carlo simulation and Walk-Forward analysis through a singular click preventing overfitted retail strategies.
* **Regime Detection System:** Native algorithms chunking data dynamically into isolated volatility limits and trend matrices. 

---

## 🏗️ Architecture Stack

1. **Frontend (Port 5173):** React, TailwindCSS, TradingView Lightweight Charts
2. **Backend Gateway (Port 5001):** Node.js Express Server, Socket.io, MongoDB Mongoose (Trading/Auth Database)
3. **Analytics Engine (Port 8000):** Python FastAPI, Pandas, NumPy 

---

## 💻 Quick Start Guide

You must launch all 3 microservices concurrently in separate terminal windows.

### 1. Launch Analytics Engine (Python)
Strict Pandas calculations logic for Backtesting + Vectorization.
```bash
cd backend-python
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Launch Gateway (Node.js)
The Mongoose server acting as the broker for Trades, Data Streams, and Proxying to Python.
Ensure you configure `.env` with your `MONGODB_URI`.
```bash
cd backend-node
npm install
npm run dev
```

### 3. Launch UI (React)
Vite frontend visualization center.
```bash
cd frontend
npm install
npm run dev
```

---

## 🎮 How to Demo the System

The UI is built with a flawless presentation flow mapping institutional systematic capabilities.

1. **Replay Mode:** Navigate to `Replay`, select a timeframe and load timeframe ticks out-of-sample using sequential `▶ Play` pacing. Watch candles render manually visualizing historical time constraints.
2. **Live Execution Mode:** Navigate to `Trading`. The WebSockets link seamlessly—ticks will animate into the chart dynamically. Fire a `Execute BUY Order` and watch the $100,000 Portfolio immediately offset your Capital, map the trade logic, and track floating positional returns against the active Binance prices.
3. **Run Backtest:** Open the `Backtest` Dashboard. Map sequential parameter logic, fire `Run Engine`, and see the generated native execution trace plotted accurately over your baseline OHLC map.
4. **Validation Pipeline Mode:** Shift the button over to `5-Stage Pipeline Mode`. Prove live if the core logic withstands out-of-sample Walk Forward, Monte-Carlo shuffles, and Regime-based collapses.
