import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';

// Layout
import Layout from './components/layout/Layout';

// Pages
import Dashboard      from './pages/Dashboard';
import SessionManager from './pages/SessionManager';
import Replay         from './pages/Replay';
import Backtest       from './pages/BacktestResults';
import Trading        from './pages/Trading';
import StrategyBuilder from './pages/StrategyBuilder';
import StrategyManager from './pages/StrategyManager';
import PaperTrading   from './pages/PaperTrading';
import Journal        from './pages/Journal';

export default function App() {
  return (
    <Router>
      <Routes>
        {/* All pages share the same Layout (Sidebar + Navbar) */}
        <Route element={<Layout />}>
          <Route path="/"             element={<Dashboard />} />
          <Route path="/sessions"     element={<SessionManager />} />
          <Route path="/replay"       element={<Replay />} />
          <Route path="/backtest"     element={<Backtest />} />
          <Route path="/trading"      element={<Trading />} />
          <Route path="/strategies"   element={<StrategyManager />} />
          <Route path="/strategy"     element={<StrategyBuilder />} />
          <Route path="/paper-trading" element={<PaperTrading />} />
          <Route path="/journal"      element={<Journal />} />
        </Route>
      </Routes>
    </Router>
  );
}
