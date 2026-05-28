import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { showToast, hideToast } from '../store/slices/uiSlice';

type ToastType = 'success' | 'error' | 'warning' | 'info';

export const useToast = () => {
  const dispatch = useAppDispatch();
  const toast = useAppSelector((s) => s.ui.toast);

  const show = useCallback(
    (message: string, type: ToastType = 'info', duration = 3000) => {
      dispatch(showToast({ type, message, duration }));
    },
    [dispatch]
  );

  const success = useCallback((message: string) => show(message, 'success'), [show]);
  const error = useCallback((message: string) => show(message, 'error'), [show]);
  const warning = useCallback((message: string) => show(message, 'warning'), [show]);
  const info = useCallback((message: string) => show(message, 'info'), [show]);
  const hide = useCallback(() => dispatch(hideToast()), [dispatch]);

  return { toast, show, success, error, warning, info, hide };
};
