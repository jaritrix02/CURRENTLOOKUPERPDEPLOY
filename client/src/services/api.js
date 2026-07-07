import axios from 'axios';

const configuredApiUrl = String(import.meta.env.VITE_API_URL || '').trim();
const BASE_URL = configuredApiUrl || '/api';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true'
  }
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const MUTATION_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const SKIP_REFRESH_PATHS = ['/auth/', '/notifications'];
const READ_ONLY_POST_PATHS = [
  '/locations/cities/search'
];
const RECORDS_MUTATED_EVENT = 'nexuserp:records-mutated';

const parseRequestData = (data) => {
  if (!data) return {};
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return {};
    }
  }
  if (typeof data === 'object') return data;
  return {};
};

const shouldBroadcastMutation = (config = {}) => {
  if (config.skipMutationBroadcast) return false;

  const method = String(config.method || '').toLowerCase();
  if (!MUTATION_METHODS.has(method)) return false;

  const url = String(config.url || '');
  if (SKIP_REFRESH_PATHS.some(path => url.includes(path))) return false;
  if (READ_ONLY_POST_PATHS.some(path => url.includes(path)) || /\/search(?:\?|$)/.test(url)) return false;
  if (url.includes('/upload') || url.includes('upload-document')) return false;
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) return false;

  return true;
};

const isDeleteLikeMutation = (config = {}) => {
  const method = String(config.method || '').toLowerCase();
  const url = String(config.url || '').toLowerCase();
  const data = parseRequestData(config.data);

  if (method === 'delete') return true;
  if (data?.dryRun) return false;
  return method === 'post' && (
    url.includes('/bulk-operations/delete') ||
    url.includes('/delete-selected') ||
    url.includes('/delete-bulk')
  );
};

api.interceptors.response.use((response) => {
  if (typeof window !== 'undefined' && shouldBroadcastMutation(response.config)) {
    window.setTimeout(() => {
      const detail = {
        method: response.config.method,
        url: response.config.url,
        endpoint: response.config.url,
        status: response.status,
        at: new Date().toISOString()
      };
      const recordsEvent = new CustomEvent(RECORDS_MUTATED_EVENT, {
        cancelable: true,
        detail
      });
      const recordsHandled = !window.dispatchEvent(recordsEvent);
      const mutationEvent = new CustomEvent('nexuserp:mutation', {
        cancelable: true,
        detail
      });
      const mutationHandled = !window.dispatchEvent(mutationEvent);

      if (isDeleteLikeMutation(response.config) && !recordsHandled && !mutationHandled) {
        window.dispatchEvent(new CustomEvent('nexuserp:soft-refresh', { detail }));
      }
    }, 0);
  }
  return response;
}, (error) => {
  if (error.response?.status === 401) {
    sessionStorage.removeItem('token');
    window.location.href = '/login';
  }
  const backendMessage = error.response?.data?.message;
  if (backendMessage) error.message = backendMessage;
  return Promise.reject(error);
});

export default api;
