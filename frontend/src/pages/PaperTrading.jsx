import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';
import { Activity, LayoutDashboard, ShoppingCart } from 'lucide-react';

export default function PaperTrading() {
  const [balance, setBalance] = useState(100000);
  const [isConnected, setIsConnected] = useState(false);
  const [orders, setOrders] = useState([]);
  
  // Connect to Node.js backend WebSockets
  useEffect(() => {
    const socket = io('http://localhost:5000');
    
    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));
    
    return () => {
      socket.disconnect();
    };
  }, []);

  const handleTrade = (type) => {
    const amount = 1000;
    if (type === 'BUY' && balance >= amount) {
      setBalance(b => b - amount);
      setOrders([{ type: 'BUY', symbol: 'RELIANCE.NS', price: 2950.55, time: new Date().toLocaleTimeString() }, ...orders]);
    } else if (type === 'SELL') {
      setBalance(b => b + amount);
      setOrders([{ type: 'SELL', symbol: 'RELIANCE.NS', price: 2950.55, time: new Date().toLocaleTimeString() }, ...orders]);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <header className="flex justify-between items-end mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">Paper Trading Dashboard</h1>
          <p className="text-textSecondary">Live simulated order execution and portfolio tracking.</p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-bgSecondary border border-borderDim rounded-full">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-accentGreen' : 'bg-textMuted'}`} />
          <span className="text-sm font-medium">{isConnected ? 'Broker Connected' : 'Connecting...'}</span>
        </div>
      </header>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <div className="glass-card p-6">
             <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-bold flex items-center gap-2"><Activity size={18}/> Market Data Feed</h2>
             </div>
             
             <div className="bg-bgSecondary p-8 rounded-xl border border-borderDim text-center flex flex-col items-center justify-center min-h-[300px]">
                <p className="text-textMuted mb-4">Live Price Feed Stream</p>
                <div className="text-5xl font-mono font-bold text-accentGreen">₹2,950.55</div>
                <div className="text-sm text-textSecondary mt-2">RELIANCE.NS</div>
             </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6">
             <h2 className="text-lg font-bold flex items-center gap-2 mb-4"><LayoutDashboard size={18}/> Portfolio</h2>
             <div className="space-y-4">
                <div>
                  <div className="text-xs text-textMuted font-bold uppercase tracking-wider mb-1">Available Cash</div>
                  <div className="text-3xl font-mono font-bold text-textPrimary">₹{balance.toLocaleString()}</div>
                </div>
             </div>
          </div>

          <div className="glass-card p-6">
             <h2 className="text-lg font-bold flex items-center gap-2 mb-4"><ShoppingCart size={18}/> Order Execution</h2>
             <div className="grid grid-cols-2 gap-4">
                <button onClick={() => handleTrade('BUY')} className="py-3 bg-accentGreen/10 border border-accentGreen/30 text-accentGreen rounded-xl font-bold hover:bg-accentGreen/20 transition-all">
                  BUY LONG
                </button>
                <button onClick={() => handleTrade('SELL')} className="py-3 bg-accentRed/10 border border-accentRed/30 text-accentRed rounded-xl font-bold hover:bg-accentRed/20 transition-all">
                  SELL SHORT
                </button>
             </div>
          </div>

          <div className="glass-card p-6">
            <h2 className="text-sm font-bold mb-4 text-textMuted uppercase tracking-wider">Order Ledger</h2>
            <div className="space-y-3">
              {orders.length === 0 ? <p className="text-sm text-textSecondary text-center">No recent orders</p> : null}
              {orders.slice(0, 5).map((order, i) => (
                <div key={i} className="flex justify-between items-center p-3 bg-bgSecondary rounded-lg border border-borderDim">
                  <div>
                    <span className={`text-xs font-bold ${order.type === 'BUY' ? 'text-accentGreen' : 'text-accentRed'}`}>{order.type}</span>
                    <span className="text-xs text-textPrimary ml-2">{order.symbol}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono">₹{order.price}</div>
                    <div className="text-[10px] text-textMuted tracking-wider">{order.time}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
