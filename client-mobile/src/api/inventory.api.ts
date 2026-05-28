import api from './axios';
import { PAGE_SIZE } from '../utils/constants';

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  description?: string;
  costPrice: number;
  sellingPrice: number;
  taxPercent: number;
  quantity: number;
  reorderLevel: number;
  maxLevel: number;
  image?: string;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  createdAt: string;
  updatedAt: string;
}

export interface ProductTransaction {
  id: string;
  productId: string;
  type: 'in' | 'out';
  quantity: number;
  reference: string;
  date: string;
  note?: string;
}

export interface ProductListParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  stockStatus?: string;
}

export interface ProductFormData {
  name: string;
  sku: string;
  category: string;
  unit: string;
  description?: string;
  costPrice: number;
  sellingPrice: number;
  taxPercent?: number;
  openingQuantity: number;
  reorderLevel?: number;
  maxLevel?: number;
  image?: string;
}

export const inventoryApi = {
  getAll: (params: ProductListParams = {}) =>
    api.get<{ data: Product[]; total: number; page: number }>('/products', {
      params: { page: 1, limit: PAGE_SIZE, ...params },
    }),

  getById: (id: string) => api.get<Product>(`/products/${id}`),

  create: (data: ProductFormData) => api.post<Product>('/products', data),

  update: (id: string, data: Partial<ProductFormData>) =>
    api.put<Product>(`/products/${id}`, data),

  delete: (id: string) => api.delete(`/products/${id}`),

  getTransactions: (id: string) =>
    api.get<ProductTransaction[]>(`/products/${id}/transactions`),

  getCategories: () => api.get<string[]>('/products/categories'),

  uploadImage: (id: string, formData: FormData) =>
    api.post<{ imageUrl: string }>(`/products/${id}/image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
};
