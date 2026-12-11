import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { IMAGES } from '../../constants/images';
import { authFetch } from '../../lib/firebase';
import type { AppDispatch } from '../index';
import { addToast } from './uiSlice';

export interface AuthUser {
  uid?: string;
  name: string;
  role: string;
  email: string;
  avatar: string;
}

interface AuthState {
  isAuthenticated: boolean;
  authReady: boolean;
  bootstrapped: boolean;
  bootstrapError: string | null;
  accessDeniedError: string | null;
  user: AuthUser;
}

const initialState: AuthState = {
  isAuthenticated: false,
  authReady: false,
  bootstrapped: false,
  bootstrapError: null,
  accessDeniedError: null,
  user: {
    name: 'Sonali Gupta',
    role: 'Master Baker',
    email: 'r.rakesh2001k@gmail.com',
    avatar: IMAGES.sonaliAvatar,
  },
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthReady(state, action: PayloadAction<boolean>) {
      state.authReady = action.payload;
    },
    setAuthenticatedUser(state, action: PayloadAction<AuthUser>) {
      state.isAuthenticated = true;
      state.authReady = true;
      state.user = action.payload;
    },
    setBootstrapStatus(
      state,
      action: PayloadAction<{ bootstrapped: boolean; error: string | null }>
    ) {
      state.bootstrapped = action.payload.bootstrapped;
      state.bootstrapError = action.payload.error;
    },
    setAccessDeniedError(state, action: PayloadAction<string | null>) {
      state.accessDeniedError = action.payload;
    },
    logout(state) {
      state.isAuthenticated = false;
      state.authReady = true;
      state.bootstrapped = false;
      state.bootstrapError = null;
    },
    updateProfile(
      state,
      action: PayloadAction<{ name: string; role: string; email: string }>
    ) {
      state.user.name = action.payload.name;
      state.user.role = action.payload.role;
      state.user.email = action.payload.email;
    },
  },
});

export const {
  setAuthReady,
  setAuthenticatedUser,
  setBootstrapStatus,
  setAccessDeniedError,
  logout,
  updateProfile,
} = authSlice.actions;

export const persistProfilePreferences =
  (payload: {
    name: string;
    role: string;
    email: string;
    dailyOvenCap?: number;
  }) =>
  async (dispatch: AppDispatch) => {
    dispatch(
      updateProfile({
        name: payload.name,
        role: payload.role,
        email: payload.email,
      })
    );
    try {
      const res = await authFetch('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not save preferences.');
      }
      dispatch(
        addToast({
          title: 'Settings Saved',
          description: 'Chef profile and studio preferences saved to Cloud SQL.',
          variant: 'success',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Save Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to save settings right now.',
          variant: 'error',
        })
      );
    }
  };

export default authSlice.reducer;
