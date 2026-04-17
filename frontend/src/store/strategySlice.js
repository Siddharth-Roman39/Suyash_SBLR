import { createSlice } from '@reduxjs/toolkit';

const strategySlice = createSlice({
  name: 'strategy',
  initialState: {
    config: {
      symbol: 'BTCUSDT',
      strategy: 'SMA',
      params: { short_window: 50, long_window: 200 }
    },
    results: null,
  },
  reducers: {
    setBacktestConfig: (state, action) => {
      state.config = action.payload;
    },
    setBacktestResults: (state, action) => {
      state.results = action.payload;
    }
  }
});

export const { setBacktestConfig, setBacktestResults } = strategySlice.actions;
export default strategySlice.reducer;
