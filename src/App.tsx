import React, { useCallback, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { LogOut, Loader2, RefreshCw } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { IMAGES } from './constants/images';
import { auth, authFetch, logOut } from './lib/firebase';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersPage } from './pages/OrdersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { useAppDispatch, useAppSelector } from './store';
import { hydrateAnalytics } from './store/slices/analyticsSlice';
import {
  logout,
  setAccessDeniedError,
  setAuthenticatedUser,
  setAuthReady,
  setBootstrapStatus,
} from './store/slices/authSlice';
import { hydrateCustomers } from './store/slices/customersSlice';
import { hydrateInventory } from './store/slices/inventorySlice';
import { hydrateOrders } from './store/slices/ordersSlice';
import { setTheme } from './store/slices/themeSlice';
import { hydrateUiSettings } from './store/slices/uiSlice';
import type {
  Customer,
  DashboardData,
  DriverRoute,
  Order,
  Product,
  ReportsData,
  ThemeMode,
} from './types';

interface BootstrapResponse {
  user: {
    uid: string;
    name: string;
    role: string;
    email: string;
    avatar: string;
    themeMode: ThemeMode;
    liveOrderAlertsEnabled: boolean;
  };
  studioSettings: {
    bakersNote: string;
    dailyOvenCap: number;
  };
  orders: Order[];
  products: Product[];
  customers: Customer[];
  driverRoutes: DriverRoute[];
  dashboard: DashboardData;
  reports: ReportsData;
}

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  onRetryBootstrap: () => void;
}> = ({ children, onRetryBootstrap }) => {
  const dispatch = useAppDispatch();
  const { isAuthenticated, authReady, bootstrapped, bootstrapError } =
    useAppSelector((s) => s.auth);

  const handleSignOutFromError = async () => {
    try {
      await logOut();
    } catch {
      // ignore sign-out errors
    }
    dispatch(logout());
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center liquid-canvas-bg p-6">
        <div className="liquid-glass rounded-3xl p-8 flex flex-col items-center gap-4 text-center max-w-sm w-full">
          <Loader2 className="w-8 h-8 animate-spin text-[#1e654c] dark:text-[#6ee7b7]" />
          <p className="font-serif text-xl text-[#1a241d] dark:text-[#f4f3ec]">
            Opening The Artisanal Layer...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (bootstrapError) {
    return (
      <div className="min-h-screen flex items-center justify-center liquid-canvas-bg p-6">
        <div className="liquid-glass rounded-3xl p-8 space-y-4 text-center max-w-md w-full">
          <h2 className="font-serif text-2xl text-[#1a241d] dark:text-[#f4f3ec]">
            Unable to Load Studio Data
          </h2>
          <p className="text-sm text-[#4a584d] dark:text-[#b7c4ba]">
            {bootstrapError}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onRetryBootstrap}
              className="liquid-glass-accent text-white px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 min-h-[44px]"
            >
              <RefreshCw className="w-4 h-4" />
              Retry Connection
            </button>
            <button
              type="button"
              onClick={handleSignOutFromError}
              className="liquid-glass-soft text-[#1a241d] dark:text-[#f4f3ec] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 min-h-[44px]"
            >
              <LogOut className="w-4 h-4" />
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!bootstrapped) {
    return (
      <div className="min-h-screen flex items-center justify-center liquid-canvas-bg p-6">
        <div className="liquid-glass rounded-3xl p-8 flex flex-col items-center gap-4 text-center max-w-sm w-full">
          <Loader2 className="w-8 h-8 animate-spin text-[#1e654c] dark:text-[#6ee7b7]" />
          <p className="font-serif text-xl text-[#1a241d] dark:text-[#f4f3ec]">
            Loading bakery workspace...
          </p>
        </div>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
};

export default function App() {
  const dispatch = useAppDispatch();
  const themeMode = useAppSelector((s) => s.theme.mode);

  const loadBootstrap = useCallback(async () => {
    dispatch(setBootstrapStatus({ bootstrapped: false, error: null }));
    try {
      const res = await authFetch('/api/bootstrap');
      if (res.status === 403) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        dispatch(
          setAccessDeniedError(
            body.error ||
              'Access denied: This Google account is not authorized for administrator access.'
          )
        );
        try {
          await logOut();
        } catch {
          // ensure local logout proceeds
        }
        dispatch(logout());
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not load bakery workspace.');
      }
      const data = (await res.json()) as BootstrapResponse;
      dispatch(setAccessDeniedError(null));
      dispatch(
        setAuthenticatedUser({
          uid: data.user.uid,
          name: data.user.name,
          role: data.user.role,
          email: data.user.email,
          avatar: data.user.avatar || IMAGES.sonaliAvatar,
        })
      );
      dispatch(
        hydrateOrders({
          orders: data.orders,
          bakersNote: data.studioSettings.bakersNote,
        })
      );
      dispatch(hydrateInventory(data.products));
      dispatch(hydrateCustomers(data.customers));
      dispatch(
        hydrateAnalytics({
          dashboard: data.dashboard,
          reports: data.reports,
          driverRoutes: data.driverRoutes,
        })
      );
      dispatch(
        hydrateUiSettings({
          liveOrderAlertsEnabled: data.user.liveOrderAlertsEnabled,
          dailyOvenCap: data.studioSettings.dailyOvenCap,
        })
      );
      if (data.user.themeMode === 'dark' || data.user.themeMode === 'light') {
        dispatch(setTheme(data.user.themeMode));
      }
      dispatch(setBootstrapStatus({ bootstrapped: true, error: null }));
    } catch (error) {
      dispatch(
        setBootstrapStatus({
          bootstrapped: false,
          error:
            error instanceof Error
              ? error.message
              : 'Database request failed. Please try again later.',
        })
      );
    }
  }, [dispatch]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        dispatch(logout());
        dispatch(setAuthReady(true));
        return;
      }

      dispatch(
        setAuthenticatedUser({
          uid: firebaseUser.uid,
          name:
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Sonali Gupta',
          role: 'Master Baker',
          email: firebaseUser.email || 'admin@sonalicakes.com',
          avatar: firebaseUser.photoURL || IMAGES.sonaliAvatar,
        })
      );
      await loadBootstrap();
    });

    return () => unsubscribe();
  }, [dispatch, loadBootstrap]);

  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('sonali-theme', themeMode);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [themeMode]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:orderId"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <OrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/inventory"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <InventoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customers"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <CustomersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute onRetryBootstrap={loadBootstrap}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
