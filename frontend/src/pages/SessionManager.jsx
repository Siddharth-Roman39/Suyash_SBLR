import React, { useState, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Play, Plus, Trash2, Calendar, Clock, BarChart2 } from 'lucide-react';
import { listSessions, createSession, deleteSession } from '../services/api';
import { setActiveSession } from '../store/sessionSlice';

const ASSETS = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT'];
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];
const MOCK_USER = '000000000000000000000001';

export default function SessionManager() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    asset: 'BTCUSDT',
    timeframe: '1h',
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
  });

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const data = await listSessions(MOCK_USER);
      setSessions(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await createSession(form);
      fetchSessions();
      setForm({ ...form, name: '' });
    } catch (err) {
      alert(err.message);
    }
  };

  const handleResume = (session) => {
    dispatch(setActiveSession(session));
    navigate('/replay');
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete session?')) return;
    try {
      await deleteSession(id);
      fetchSessions();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-textPrimary">Sessions</h2>
        <p className="text-textSecondary text-sm mt-0.5">Manage backtesting environments</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Create Form */}
        <div className="col-span-1 glass-card p-5 h-max">
          <h3 className="font-semibold text-textPrimary mb-4 flex items-center gap-2">
            <Plus size={16} className="text-accentBlue" /> New Session
          </h3>
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="text-xs text-textMuted uppercase mb-1 block">Session Name</label>
              <input type="text" required value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-sm text-textPrimary focus:border-accentBlue/50" placeholder="e.g. Bull Run Test" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-textMuted uppercase mb-1 block">Asset</label>
                <select value={form.asset} onChange={e => setForm(p => ({...p, asset: e.target.value}))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-sm text-textPrimary">
                  {ASSETS.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-textMuted uppercase mb-1 block">Timeframe</label>
                <select value={form.timeframe} onChange={e => setForm(p => ({...p, timeframe: e.target.value}))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-sm text-textPrimary">
                  {TIMEFRAMES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
               <div>
                <label className="text-xs text-textMuted uppercase mb-1 block">Start Date</label>
                <input type="date" required value={form.startDate} onChange={e => setForm(p => ({...p, startDate: e.target.value}))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-sm text-textPrimary" />
              </div>
               <div>
                <label className="text-xs text-textMuted uppercase mb-1 block">End Date</label>
                <input type="date" required value={form.endDate} onChange={e => setForm(p => ({...p, endDate: e.target.value}))} className="w-full bg-bgSecondary border border-borderDim rounded-lg p-2 text-sm text-textPrimary" />
              </div>
            </div>
            <button type="submit" className="w-full py-2 bg-accentBlue text-white rounded-lg font-bold hover:bg-accentBlue/90 transition-colors">Start Environment</button>
          </form>
        </div>

        {/* Sessions List */}
        <div className="col-span-2 space-y-4">
          <h3 className="font-semibold text-textPrimary mb-2">Active Environments</h3>
          {loading ? (
             <p className="text-textMuted text-sm">Loading sessions...</p>
          ) : sessions.length === 0 ? (
             <p className="text-textMuted text-sm">No active sessions found. Create one to begin.</p>
          ) : (
            sessions.map(s => (
              <div key={s._id} className="glass-card p-4 flex items-center justify-between border-l-4 border-l-accentBlue/50 hover:bg-white/5 transition-colors">
                <div>
                  <h4 className="font-bold text-textPrimary flex items-center gap-2">
                    {s.name}
                    {s.status === 'completed' && <span className="text-[10px] uppercase bg-accentGreen/20 text-accentGreen px-2 py-0.5 rounded-full">Completed</span>}
                  </h4>
                  <div className="flex gap-4 mt-2 text-xs text-textMuted font-medium">
                    <span className="flex items-center gap-1"><BarChart2 size={12}/> {s.asset}</span>
                    <span className="flex items-center gap-1"><Clock size={12}/> {s.timeframe}</span>
                    <span className="flex items-center gap-1"><Calendar size={12}/> {new Date(s.startDate).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right mr-4">
                    <p className="text-xs text-textMuted uppercase">Total Equity</p>
                    <p className={`font-bold ${
                        (s.currentBalance + (s.positions || []).reduce((acc, p) => acc + (p.quantity * p.avgPrice), 0)) >= s.initialBalance ? 'text-accentGreen' : 'text-accentRed'
                    }`}>
                        ${(s.currentBalance + (s.positions || []).reduce((acc, p) => acc + (p.quantity * p.avgPrice), 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <button onClick={() => handleResume(s)} className="p-2 border border-accentGreen/30 text-accentGreen rounded-xl bg-accentGreen/10 hover:bg-accentGreen/20 transition-colors">
                    <Play size={16} />
                  </button>
                  <button onClick={() => handleDelete(s._id)} className="p-2 border border-accentRed/30 text-accentRed rounded-xl bg-accentRed/10 hover:bg-accentRed/20 transition-colors">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
