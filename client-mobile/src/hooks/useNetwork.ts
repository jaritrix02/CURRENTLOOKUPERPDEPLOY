import { useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { useAppDispatch } from '../store/hooks';
import { setOnline, showToast } from '../store/slices/uiSlice';

export const useNetwork = () => {
  const [isOnline, setIsOnline] = useState(true);
  const dispatch = useAppDispatch();

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected && !!state.isInternetReachable;
      setIsOnline(online);
      dispatch(setOnline(online));
      if (online) {
        dispatch(showToast({ type: 'success', message: "You're back online. Syncing..." }));
      }
    });
    return () => unsubscribe();
  }, [dispatch]);

  return { isOnline };
};
