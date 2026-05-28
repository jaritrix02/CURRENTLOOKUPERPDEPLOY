import api from './axios';
import { PAGE_SIZE } from '../utils/constants';

export interface Expense {
  id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  receiptUrl?: string;
  addedBy: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientEmail?: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  dueDate: string;
  status: 'paid' | 'unpaid' | 'overdue' | 'draft' | 'cancelled';
  items: { description: string; quantity: number; rate: number; amount: number }[];
  notes?: string;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  reference: string;
  category: string;
}

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  monthlyRevenue: { month: string; revenue: number; expense: number }[];
  topExpenseCategories: { category: string; amount: number; percent: number }[];
}

export const financeApi = {
  // Summary
  getSummary: (period?: string) =>
    api.get<FinanceSummary>('/finance/summary', { params: { period } }),

  // Expenses
  getExpenses: (params: { page?: number; category?: string; from?: string; to?: string } = {}) =>
    api.get<{ data: Expense[]; total: number; totalAmount: number }>('/expenses', {
      params: { page: 1, limit: PAGE_SIZE, ...params },
    }),

  createExpense: (data: Pick<Expense, 'amount' | 'category' | 'description' | 'date' | 'receiptUrl'>) =>
    api.post<Expense>('/expenses', data),

  deleteExpense: (id: string) => api.delete(`/expenses/${id}`),

  uploadReceipt: (id: string, formData: FormData) =>
    api.post<{ receiptUrl: string }>(`/expenses/${id}/receipt`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  // Invoices
  getInvoices: (params: { page?: number; status?: string } = {}) =>
    api.get<{ data: Invoice[]; total: number }>('/invoices', {
      params: { page: 1, limit: PAGE_SIZE, ...params },
    }),

  getInvoiceById: (id: string) => api.get<Invoice>(`/invoices/${id}`),

  createInvoice: (data: Partial<Invoice>) => api.post<Invoice>('/invoices', data),

  updateInvoice: (id: string, data: Partial<Invoice>) =>
    api.put<Invoice>(`/invoices/${id}`, data),

  // Ledger
  getLedger: (params: { page?: number; from?: string; to?: string } = {}) =>
    api.get<{ data: LedgerEntry[]; total: number }>('/finance/ledger', {
      params: { page: 1, limit: PAGE_SIZE, ...params },
    }),
};
