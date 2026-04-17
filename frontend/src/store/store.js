import { configureStore } from '@reduxjs/toolkit';
import strategyReducer from './strategySlice';
import sessionReducer from './sessionSlice';

export const store = configureStore({
  reducer: {
    strategy: strategyReducer,
    session: sessionReducer,
  },
});
