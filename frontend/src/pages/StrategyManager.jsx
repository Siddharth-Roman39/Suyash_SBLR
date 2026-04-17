import React, { useState, useEffect } from 'react';
import { fetchStrategies, createStrategy, createStrategyVersion, fetchStrategyById } from '../services/api';
import { Activity, Plus, Box, Layers, PlayCircle, GitCommit, GitBranch, Terminal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const DEFAULT_USER = '000000000000000000000001';

export default function StrategyManager() {
  const [strategies, setStrategies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStrategy, setSelectedStrategy] = useState(null);
  
  // Create Modal State
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'SMA', parameters: '{}' });

  const navigate = useNavigate();

  useEffect(() => {
     loadStrategies();
  }, []);

  const loadStrategies = async () => {
      setLoading(true);
      try {
         const data = await fetchStrategies(DEFAULT_USER);
         setStrategies(data);
      } catch (err) {
         console.error(err);
      } finally {
         setLoading(false);
      }
  };

  const loadStrategyDetails = async (id) => {
      try {
         const detail = await fetchStrategyById(id);
         setSelectedStrategy(detail);
      } catch (err) {
         console.error(err);
      }
  };

  const handleCreate = async (e) => {
     e.preventDefault();
     try { 
        let params = {};
        try { params = JSON.parse(form.parameters); } catch { params = {}; }
        await createStrategy({ name: form.name, type: form.type, parameters: params, userId: DEFAULT_USER });
        setShowCreate(false);
        setForm({ name: '', type: 'SMA', parameters: '{}' });
        loadStrategies();
     } catch (err) {
        alert(err.message);
     }
  };

  const handleCreateVersion = async () => {
      if (!selectedStrategy) return;
      try {
         const newParams = prompt("Enter modified raw JSON parameters for this new mapping:", JSON.stringify(selectedStrategy.parameters));
         if (!newParams) return;
         await createStrategyVersion({ parentStrategyId: selectedStrategy._id, parameters: JSON.parse(newParams), userId: DEFAULT_USER });
         loadStrategies();
         setSelectedStrategy(null);
      } catch (err) {
         alert("Invalid JSON struct: " + err.message);
      }
  };

  return (
    <div className="p-6 space-y-6 flex h-full gap-6">
      
      {/* Left Block - Browser List */}
      <div className="w-1/3 flex flex-col space-y-4">
          <div className="flex justify-between items-center bg-bgSecondary border border-borderDim p-4 rounded-xl shrink-0">
             <div>
                <h2 className="text-xl font-bold flex items-center gap-2"><Box className="text-accentBlue" /> Strategy Lab</h2>
             </div>
             <button onClick={() => setShowCreate(true)} className="p-1.5 bg-accentBlue/20 text-accentBlue hover:bg-accentBlue/30 rounded transition-colors border border-accentBlue/50">
                 <Plus size={18} />
             </button>
          </div>

          <div className="flex-1 glass-card overflow-y-auto p-4 space-y-3 relative">
             {loading ? (
                <div className="text-textMuted text-sm text-center py-4 relative">Mapping Data Arrays...</div>
             ) : strategies.length === 0 ? (
                <div className="text-textMuted text-sm text-center py-4">No mapping algorithms established natively yet.</div>
             ) : (
                strategies.map(s => (
                   <div 
                      key={s._id} 
                      onClick={() => loadStrategyDetails(s._id)}
                      className={`p-4 border rounded-xl cursor-pointer transition-all ${selectedStrategy?._id === s._id ? 'bg-accentBlue/10 border-accentBlue/50 shadow-[0_0_15px_rgba(59,130,246,0.1)]' : 'bg-bgSecondary border-borderDim hover:border-white/20'}`}
                   >
                       <div className="flex justify-between items-start mb-2">
                           <div>
                              <h3 className="font-bold text-sm text-textPrimary">{s.name}</h3>
                              <p className="text-[10px] text-textMuted mt-0.5 tracking-wider font-mono uppercase truncate">{s._id}</p>
                           </div>
                           <span className="text-[10px] bg-white/5 border border-white/10 px-1.5 py-0.5 rounded font-bold">{s.type}</span>
                       </div>
                       <div className="flex gap-2">
                          <span className="text-[10px] font-mono text-accentPurple border border-accentPurple/30 bg-accentPurple/10 px-1.5 py-0.5 rounded">v{s.version}</span>
                       </div>
                   </div>
                ))
             )}
          </div>
      </div>

      {/* Right Block - Inspector */}
      <div className="flex-1 flex flex-col space-y-4">
          {showCreate ? (
              <div className="glass-card p-6 h-full border border-accentBlue/30 shadow-[0_0_30px_rgba(59,130,246,0.05)]">
                 <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-accentBlue"><Layers /> Synthesize Algorithm</h2>
                 <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                       <label className="block text-xs uppercase tracking-wide font-bold mb-1.5 text-textSecondary">Designation Logic Name</label>
                       <input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} className="w-full bg-bgTertiary border border-borderDim rounded-lg p-3 text-sm focus:border-accentBlue outline-none" placeholder="e.g. BTC Breakout Alpha" required />
                    </div>
                    <div>
                       <label className="block text-xs uppercase tracking-wide font-bold mb-1.5 text-textSecondary">Architecture Paradigm</label>
                       <select value={form.type} onChange={(e) => setForm({...form, type: e.target.value})} className="w-full bg-bgTertiary border border-borderDim rounded-lg p-3 text-sm focus:border-accentBlue outline-none">
                          <option value="SMA">SMA Cross</option>
                          <option value="RSI">RSI Reversion</option>
                          <option value="MACD">MACD Momentum</option>
                       </select>
                    </div>
                    <div>
                       <label className="block text-xs uppercase tracking-wide font-bold mb-1.5 text-textSecondary">JSON Execution Parameters</label>
                       <textarea value={form.parameters} onChange={(e) => setForm({...form, parameters: e.target.value})} className="w-full bg-bgTertiary border border-borderDim rounded-lg p-3 text-sm font-mono focus:border-accentBlue outline-none h-40" required placeholder='{"short_window": 10}' />
                    </div>
                    <div className="flex justify-end gap-3 pt-4">
                       <button type="button" onClick={() => setShowCreate(false)} className="px-5 py-2.5 text-sm font-bold text-textMuted hover:text-white transition">Cancel</button>
                       <button type="submit" className="px-5 py-2.5 text-sm font-bold bg-accentBlue text-white rounded-lg hover:bg-blue-600 transition shadow">Commit Structure</button>
                    </div>
                 </form>
              </div>
          ) : selectedStrategy ? (
              <div className="glass-card p-6 h-full flex flex-col border border-white/5">
                  <div className="flex justify-between items-start pb-5 border-b border-white/5 mb-5">
                      <div>
                         <h2 className="text-2xl font-bold flex items-center gap-2"><Terminal className="text-accentBlue" /> {selectedStrategy.name}</h2>
                         <div className="flex items-center gap-3 mt-3">
                             <span className="text-[10px] font-bold tracking-wider uppercase border border-borderDim bg-bgSecondary px-2 py-1 rounded shadow-sm">{selectedStrategy.type}</span>
                             <span className="text-[10px] font-bold font-mono tracking-wider uppercase text-accentPurple bg-accentPurple/10 border border-accentPurple/30 px-2 py-1 rounded shadow-sm">Version {selectedStrategy.version}</span>
                             <span className="text-xs text-textMuted">Created: {new Date(selectedStrategy.createdAt).toLocaleDateString()}</span>
                         </div>
                      </div>
                      <div className="flex gap-2">
                         <button onClick={handleCreateVersion} className="flex flex-col items-center justify-center p-2 rounded-lg bg-bgTertiary border border-borderDim hover:border-accentPurple hover:text-accentPurple transition text-textMuted group">
                            <GitBranch size={16} className="mb-1" />
                            <span className="text-[9px] font-bold tracking-widest uppercase">Fork Version</span>
                         </button>
                         <button onClick={() => navigate('/backtest')} className="flex flex-col items-center justify-center p-2 rounded-lg bg-bgTertiary border border-borderDim hover:border-accentBlue hover:text-accentBlue transition text-textMuted">
                            <PlayCircle size={16} className="mb-1" />
                            <span className="text-[9px] font-bold tracking-widest uppercase">Run Lab Test</span>
                         </button>
                      </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6 flex-1">
                      {/* Left: Logic Params */}
                      <div className="bg-bgSecondary/50 border border-white/5 rounded-xl p-4 flex flex-col">
                         <h3 className="text-xs font-bold uppercase tracking-widest text-textSecondary mb-4 flex items-center gap-2"><GitCommit size={14} className="text-accentBlue"/> Mapping Logic Layout</h3>
                         <div className="flex-1 overflow-auto">
                            <pre className="text-xs font-mono text-textPrimary bg-bgTertiary p-4 rounded-lg border border-borderDim overflow-x-auto shadow-inner">
                               {JSON.stringify(selectedStrategy.parameters, null, 2)}
                            </pre>
                         </div>
                      </div>
                      
                      {/* Right: History Runs */}
                      <div className="bg-bgSecondary/50 border border-white/5 rounded-xl p-4 flex flex-col">
                         <h3 className="text-xs font-bold uppercase tracking-widest text-textSecondary mb-4 flex items-center gap-2"><Activity size={14} className="text-accentGreen"/> Lifecycle Execution Grid</h3>
                         <div className="flex-1 overflow-auto space-y-2 pr-1 custom-scroll">
                            {selectedStrategy.runs?.length ? (
                                selectedStrategy.runs.map((r, i) => (
                                    <div key={i} className="p-3 bg-bgTertiary border border-white/5 rounded-lg flex flex-col gap-2 shadow-sm">
                                        <div className="flex justify-between items-center border-b border-white/5 pb-2">
                                            <span className="text-[10px] text-textMuted uppercase font-bold truncate pr-3 flex items-center gap-1.5"><Box size={10} /> Session ID: {r.sessionId?.name || r.sessionId}</span>
                                            <span className="text-[10px] text-textMuted font-mono">{new Date(r.createdAt).toLocaleDateString()}</span>
                                        </div>
                                        <div className="grid grid-cols-4 gap-2 pt-1">
                                            <div className="flex flex-col">
                                                <span className="text-[9px] uppercase tracking-wider text-textMuted">Profit</span>
                                                <span className={`text-xs font-mono font-bold ${r.metrics.total_return >= 0 ? 'text-accentGreen' : 'text-accentRed'}`}>{r.metrics.total_return.toFixed(2)}%</span>
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[9px] uppercase tracking-wider text-textMuted">Sharpe</span>
                                                <span className="text-xs font-mono font-bold text-accentGolden">{r.metrics.sharpe_ratio?.toFixed(2) || '0.00'}</span>
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[9px] uppercase tracking-wider text-textMuted">Drawdown</span>
                                                <span className="text-xs font-mono font-bold text-accentAmber">{r.metrics.max_drawdown?.toFixed(2) || '0.00'}%</span>
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[9px] uppercase tracking-wider text-textMuted">Win Rate</span>
                                                <span className="text-xs font-mono font-bold text-textPrimary">{r.metrics.win_rate?.toFixed(0) || '0'}%</span>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-center text-textMuted p-6">
                                    <Activity size={24} className="mb-2 opacity-30" />
                                    <p className="text-xs font-bold uppercase tracking-wider">No Execution Arrays Detected</p>
                                    <p className="text-[10px] mt-1 opacity-70 leading-relaxed">Mount this logic onto a Backtest environment to automatically record persistent metrics tracing into this grid.</p>
                                </div>
                            )}
                         </div>
                      </div>
                  </div>
              </div>
          ) : (
              <div className="glass-card flex-1 flex flex-col items-center justify-center text-textMuted border border-white/5 opacity-80">
                 <Box size={40} className="mb-4 text-white/10" />
                 <p className="text-sm font-bold uppercase tracking-widest text-textSecondary">Awaiting Selection Mapping</p>
                 <p className="text-[11px] mt-2 max-w-sm text-center">Select an array from your native Database hub laterally or Synthesize a completely custom Architecture structure.</p>
              </div>
          )}
      </div>

    </div>
  );
}
