import api from './axios';
import { PAGE_SIZE } from '../utils/constants';

export interface Employee {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  workType: 'full-time' | 'part-time' | 'contract';
  status: 'active' | 'inactive' | 'on_leave';
  joinDate: string;
  salary: number;
  avatar?: string;
  address?: string;
  managerId?: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  status: 'P' | 'A' | 'L' | 'H' | 'HD';
  checkIn?: string;
  checkOut?: string;
  note?: string;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  month: string;
  year: number;
  baseSalary: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'pending' | 'paid' | 'processing';
  paidAt?: string;
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  leave: number;
  holiday: number;
  total: number;
}

export const hrApi = {
  // Employees
  getEmployees: (params: { page?: number; search?: string; department?: string } = {}) =>
    api.get<{ data: Employee[]; total: number }>('/employees', {
      params: { page: 1, limit: PAGE_SIZE, ...params },
    }),

  getEmployeeById: (id: string) => api.get<Employee>(`/employees/${id}`),

  createEmployee: (data: Partial<Employee>) => api.post<Employee>('/employees', data),

  updateEmployee: (id: string, data: Partial<Employee>) =>
    api.put<Employee>(`/employees/${id}`, data),

  deleteEmployee: (id: string) => api.delete(`/employees/${id}`),

  getEmployeeAttendanceSummary: (id: string, month: string, year: number) =>
    api.get<AttendanceSummary>(`/employees/${id}/attendance-summary`, {
      params: { month, year },
    }),

  getDepartments: () => api.get<string[]>('/employees/departments'),

  // Attendance
  getAttendance: (date: string) =>
    api.get<AttendanceRecord[]>('/attendance', { params: { date } }),

  markAttendance: (records: Pick<AttendanceRecord, 'employeeId' | 'date' | 'status' | 'note'>[]) =>
    api.post('/attendance', { records }),

  // Payroll
  getPayroll: (month: string, year: number) =>
    api.get<{ data: PayrollRecord[]; totalPayout: number; paidCount: number; pendingCount: number }>(
      '/payroll',
      { params: { month, year } }
    ),

  processPayroll: (month: string, year: number) =>
    api.post('/payroll/process', { month, year }),

  generatePayslip: (employeeId: string, month: string, year: number) =>
    api.get<{ url: string }>(`/payroll/${employeeId}/payslip`, {
      params: { month, year },
    }),
};
