import { createSlice, PayloadAction } from '@reduxjs/toolkit';

type ToastType = 'success' | 'error' | 'warning' | 'info';
type ThemePref = 'light' | 'dark' | 'system';

interface ToastConfig {
  visible: boolean;
  type: ToastType;
  message: string;
  duration: number;
}

interface ModalConfig {
  visible: boolean;
  title: string;
  message: string;
  onConfirmAction?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface UIState {
  toast: ToastConfig;
  modal: ModalConfig;
  themePref: ThemePref;
  isOnline: boolean;
  globalLoading: boolean;
  notificationCount: number;
  notificationPrefs: Record<string, boolean>;
}

const initialState: UIState = {
  toast: { visible: false, type: 'info', message: '', duration: 3000 },
  modal: { visible: false, title: '', message: '' },
  themePref: 'system',
  isOnline: true,
  globalLoading: false,
  notificationCount: 0,
  notificationPrefs: {
    newOrder: true,
    lowStock: true,
    overdueInvoice: true,
    attendance: true,
    payroll: true,
  },
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    showToast: (state, action: PayloadAction<{ type: ToastType; message: string; duration?: number }>) => {
      state.toast = { visible: true, ...action.payload, duration: action.payload.duration ?? 3000 };
    },
    hideToast: (state) => { state.toast.visible = false; },
    showModal: (state, action: PayloadAction<Omit<ModalConfig, 'visible'>>) => {
      state.modal = { visible: true, ...action.payload };
    },
    hideModal: (state) => { state.modal.visible = false; },
    setThemePref: (state, action: PayloadAction<ThemePref>) => { state.themePref = action.payload; },
    setOnline: (state, action: PayloadAction<boolean>) => { state.isOnline = action.payload; },
    setGlobalLoading: (state, action: PayloadAction<boolean>) => { state.globalLoading = action.payload; },
    setNotificationCount: (state, action: PayloadAction<number>) => { state.notificationCount = action.payload; },
    setNotificationPref: (state, action: PayloadAction<{ key: string; value: boolean }>) => {
      state.notificationPrefs[action.payload.key] = action.payload.value;
    },
  },
});

export const {
  showToast, hideToast, showModal, hideModal,
  setThemePref, setOnline, setGlobalLoading,
  setNotificationCount, setNotificationPref,
} = uiSlice.actions;
export default uiSlice.reducer;
