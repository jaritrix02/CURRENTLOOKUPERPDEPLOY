import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { dashboardApi, KPIStats, ActivityItem, AlertItem } from '../../api/dashboard.api';

interface DashboardState {
  stats: KPIStats | null;
  activity: ActivityItem[];
  alerts: AlertItem[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
}

const initialState: DashboardState = {
  stats: null,
  activity: [],
  alerts: [],
  loading: false,
  refreshing: false,
  error: null,
};

export const fetchDashboard = createAsyncThunk(
  'dashboard/fetchAll',
  async (_, { rejectWithValue }) => {
    try {
      const [statsRes, activityRes, alertsRes] = await Promise.all([
        dashboardApi.getStats(),
        dashboardApi.getActivity(10),
        dashboardApi.getAlerts(),
      ]);
      return {
        stats: statsRes.data,
        activity: activityRes.data,
        alerts: alertsRes.data,
      };
    } catch (err: unknown) {
      return rejectWithValue('Failed to load dashboard');
    }
  }
);

const dashboardSlice = createSlice({
  name: 'dashboard',
  initialState,
  reducers: {
    setRefreshing: (state, action) => { state.refreshing = action.payload; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboard.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchDashboard.fulfilled, (state, action) => {
        state.loading = false;
        state.refreshing = false;
        state.stats = action.payload.stats;
        state.activity = action.payload.activity;
        state.alerts = action.payload.alerts;
      })
      .addCase(fetchDashboard.rejected, (state, action) => {
        state.loading = false;
        state.refreshing = false;
        state.error = action.payload as string;
      });
  },
});

export const { setRefreshing } = dashboardSlice.actions;
export default dashboardSlice.reducer;
