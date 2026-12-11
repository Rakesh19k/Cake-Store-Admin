import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { authFetch } from '../../lib/firebase';
import type { DashboardData, DriverRoute, ReportsData } from '../../types';
import type { AppDispatch } from '../index';

interface AnalyticsState {
  dashboard: DashboardData | null;
  reports: ReportsData | null;
  driverRoutes: DriverRoute[];
  loadingDashboard: boolean;
  loadingReports: boolean;
}

const initialState: AnalyticsState = {
  dashboard: null,
  reports: null,
  driverRoutes: [],
  loadingDashboard: false,
  loadingReports: false,
};

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState,
  reducers: {
    hydrateAnalytics(
      state,
      action: PayloadAction<{
        dashboard: DashboardData;
        reports: ReportsData;
        driverRoutes: DriverRoute[];
      }>
    ) {
      state.dashboard = action.payload.dashboard;
      state.reports = action.payload.reports;
      state.driverRoutes = action.payload.driverRoutes;
    },
    setDashboardData(state, action: PayloadAction<DashboardData>) {
      state.dashboard = action.payload;
      state.loadingDashboard = false;
    },
    setReportsData(state, action: PayloadAction<ReportsData>) {
      state.reports = action.payload;
      state.loadingReports = false;
    },
    setLoadingDashboard(state, action: PayloadAction<boolean>) {
      state.loadingDashboard = action.payload;
    },
    setLoadingReports(state, action: PayloadAction<boolean>) {
      state.loadingReports = action.payload;
    },
  },
});

export const {
  hydrateAnalytics,
  setDashboardData,
  setReportsData,
  setLoadingDashboard,
  setLoadingReports,
} = analyticsSlice.actions;

export const fetchDashboardAnalytics =
  () => async (dispatch: AppDispatch) => {
    dispatch(setLoadingDashboard(true));
    try {
      const res = await authFetch('/api/dashboard');
      if (res.ok) {
        const data = (await res.json()) as DashboardData;
        dispatch(setDashboardData(data));
      }
    } catch {
      // keep existing dashboard snapshot if refresh fails
    } finally {
      dispatch(setLoadingDashboard(false));
    }
  };

export const fetchReportsAnalytics = () => async (dispatch: AppDispatch) => {
  dispatch(setLoadingReports(true));
  try {
    const res = await authFetch('/api/reports');
    if (res.ok) {
      const data = (await res.json()) as ReportsData;
      dispatch(setReportsData(data));
    }
  } catch {
    // keep existing reports snapshot if refresh fails
  } finally {
    dispatch(setLoadingReports(false));
  }
};

export default analyticsSlice.reducer;
