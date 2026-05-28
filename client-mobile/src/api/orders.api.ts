import api from './axios';
import { PAGE_SIZE } from '../utils/constants';

export interface OrderLineItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  status: 'pending' | 'processing' | 'completed' | 'cancelled' | 'shipped';
  items: OrderLineItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface CreateOrderPayload {
  customerId: string;
  items: { productId: string; quantity: number; unitPrice: number }[];
  discountPercent?: number;
  notes?: string;
}

export interface OrderListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}

export const ordersApi = {
  getAll: (params: OrderListParams = {}) =>
    api.get<{ data: Order[]; total: number }>('/orders', {
      params: { page: 1, limit: PAGE_SIZE, ...params },
    }),

  getById: (id: string) => api.get<Order>(`/orders/${id}`),

  create: (payload: CreateOrderPayload) => api.post<Order>('/orders', payload),

  update: (id: string, data: Partial<CreateOrderPayload>) =>
    api.put<Order>(`/orders/${id}`, data),

  updateStatus: (id: string, status: string) =>
    api.patch<Order>(`/orders/${id}/status`, { status }),

  delete: (id: string) => api.delete(`/orders/${id}`),

  getCustomers: (search?: string) =>
    api.get<Customer[]>('/orders/customers', { params: { search } }),
};
