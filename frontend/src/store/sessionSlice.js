import { createSlice } from '@reduxjs/toolkit';

const sessionSlice = createSlice({
  name: 'session',
  initialState: {
    activeSessionId: null,
    activeSession: null,
  },
  reducers: {
    setActiveSession: (state, action) => {
      state.activeSessionId = action.payload?._id || null;
      state.activeSession = action.payload || null;
    },
    clearActiveSession: (state) => {
      state.activeSessionId = null;
      state.activeSession = null;
    }
  }
});

export const { setActiveSession, clearActiveSession } = sessionSlice.actions;
export default sessionSlice.reducer;
