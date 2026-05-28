import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logoutThunk } from '../store/slices/authSlice';
import { hasModuleAccess, isAdmin, isAdminOrManager } from '../utils/permissions';

export const useAuth = () => {
  const dispatch = useAppDispatch();
  const { user, isAuthenticated, loading } = useAppSelector((s) => s.auth);

  const logout = useCallback(() => {
    dispatch(logoutThunk());
  }, [dispatch]);

  const canAccess = useCallback(
    (module: string) => hasModuleAccess(user?.role, module),
    [user?.role]
  );

  return {
    user,
    isAuthenticated,
    loading,
    logout,
    canAccess,
    isAdmin: isAdmin(user?.role),
    isAdminOrManager: isAdminOrManager(user?.role),
    role: user?.role ?? '',
  };
};
