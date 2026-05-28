import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { authApi, LoginPayload } from '../../api/auth.api';
import {
  saveToken, saveUser, clearAll,
  saveRefreshToken, saveRememberMe, clearRememberMe,
} from '../../services/storage.service';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar?: string;
  phone?: string;
  department?: string;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: null,
  isAuthenticated: false,
  loading: false,
  error: null,
};

export const loginThunk = createAsyncThunk(
  'auth/login',
  async (payload: LoginPayload & { rememberMe?: boolean }, { rejectWithValue }) => {
    try {
      const res = await authApi.login({ email: payload.email, password: payload.password });
      const { token, refreshToken, user } = res.data;
      await saveToken(token);
      await saveUser(user);
      if (refreshToken) await saveRefreshToken(refreshToken);
      if (payload.rememberMe) await saveRememberMe(payload.email);
      else await clearRememberMe();
      return { token, user };
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Login failed';
      return rejectWithValue(msg);
    }
  }
);

export const logoutThunk = createAsyncThunk('auth/logout', async () => {
  try { await authApi.logout(); } catch { /* ignore */ }
  await clearAll();
});

export const updateProfileThunk = createAsyncThunk(
  'auth/updateProfile',
  async (data: Partial<AuthUser>, { rejectWithValue }) => {
    try {
      const res = await authApi.updateProfile(data);
      await saveUser(res.data);
      return res.data as AuthUser;
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Update failed';
      return rejectWithValue(msg);
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, action: PayloadAction<{ user: AuthUser; token: string }>) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.isAuthenticated = true;
      state.error = null;
    },
    clearError: (state) => { state.error = null; },
    clearAuth: (state) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginThunk.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(loginThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user as AuthUser;
        state.token = action.payload.token;
        state.isAuthenticated = true;
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(logoutThunk.fulfilled, (state) => {
        state.user = null; state.token = null; state.isAuthenticated = false;
      })
      .addCase(updateProfileThunk.fulfilled, (state, action) => {
        state.user = action.payload;
      });
  },
});

export const { setCredentials, clearError, clearAuth } = authSlice.actions;
export default authSlice.reducer;
