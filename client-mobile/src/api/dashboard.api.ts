import api from './axios';

export interface KPIStats {
  todayRevenue: number;
  revenueChange: number;
  pendingOrders: number;
  ordersChange: number;
  lowStockItems: number;
  presentToday: number;
  totalEmployees: number;
}

export interface ActivityItem {
  id: string;
  type: string;
  message: string;
  timestamp: string;
  icon: string;
  module: string;
}

export interface AlertItem {
  id: string;
  type: 'low_stock' | 'overdue_invoice' | 'attendance' | 'payroll';
  title: string;
  description: string;
  severity: 'warning' | 'error' | 'info';
  createdAt: string;
}

export const dashboardApi = {
  getStats: () => api.get<KPIStats>('/dashboard/stats'),
  getActivity: (limit = 10) => api.get<ActivityItem[]>(`/dashboard/activity?limit=${limit}`),
  getAlerts: () => api.get<AlertItem[]>('/dashboard/alerts'),
};
