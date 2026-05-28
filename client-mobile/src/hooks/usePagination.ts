import { useState, useCallback } from 'react';
import { PAGE_SIZE } from '../utils/constants';

interface UsePaginationOptions {
  pageSize?: number;
}

export const usePagination = ({ pageSize = PAGE_SIZE }: UsePaginationOptions = {}) => {
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const reset = useCallback(() => {
    setPage(1);
    setHasMore(true);
    setLoadingMore(false);
  }, []);

  const loadMore = useCallback(
    (currentCount: number, total: number) => {
      if (currentCount >= total) {
        setHasMore(false);
        return false;
      }
      setPage((p) => p + 1);
      setLoadingMore(true);
      return true;
    },
    []
  );

  const onFetchComplete = useCallback(
    (fetchedCount: number, total: number) => {
      setLoadingMore(false);
      setHasMore(fetchedCount < total);
    },
    []
  );

  return { page, pageSize, hasMore, loadingMore, reset, loadMore, onFetchComplete };
};
