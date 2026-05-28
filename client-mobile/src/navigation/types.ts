import { RouteProp } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';

// ─── Auth Stack ───────────────────────────────────────────────────────────────
export type AuthStackParamList = {
  Login: undefined;
  ForgotPassword: undefined;
};

// ─── Inventory Stack ──────────────────────────────────────────────────────────
export type InventoryStackParamList = {
  InventoryList: undefined;
  InventoryDetail: { productId: string };
  AddEditProduct: { productId?: string } | undefined;
};

// ─── Orders Stack ─────────────────────────────────────────────────────────────
export type OrdersStackParamList = {
  OrdersList: undefined;
  OrderDetail: { orderId: string };
  CreateOrder: undefined;
};

// ─── HR Stack ─────────────────────────────────────────────────────────────────
export type HRStackParamList = {
  EmployeeList: undefined;
  EmployeeDetail: { employeeId: string };
  Attendance: undefined;
  Payroll: undefined;
};

// ─── Finance Stack ────────────────────────────────────────────────────────────
export type FinanceStackParamList = {
  FinanceDashboard: undefined;
  Expenses: undefined;
  Invoices: undefined;
  Ledger: undefined;
};

// ─── Reports Stack ────────────────────────────────────────────────────────────
export type ReportsStackParamList = {
  Reports: undefined;
};

// ─── Profile Stack ────────────────────────────────────────────────────────────
export type ProfileStackParamList = {
  Profile: undefined;
  Settings: undefined;
};

// ─── Bottom Tab ───────────────────────────────────────────────────────────────
export type BottomTabParamList = {
  DashboardTab: undefined;
  InventoryTab: undefined;
  OrdersTab: undefined;
  HRTab: undefined;
  FinanceTab: undefined;
  ReportsTab: undefined;
  ProfileTab: undefined;
};

// ─── Helper types ─────────────────────────────────────────────────────────────
export type AuthScreenNavigationProp<T extends keyof AuthStackParamList> =
  StackNavigationProp<AuthStackParamList, T>;

export type InventoryScreenNavigationProp<T extends keyof InventoryStackParamList> =
  StackNavigationProp<InventoryStackParamList, T>;

export type InventoryScreenRouteProp<T extends keyof InventoryStackParamList> =
  RouteProp<InventoryStackParamList, T>;

export type OrdersScreenNavigationProp<T extends keyof OrdersStackParamList> =
  StackNavigationProp<OrdersStackParamList, T>;

export type OrdersScreenRouteProp<T extends keyof OrdersStackParamList> =
  RouteProp<OrdersStackParamList, T>;

export type HRScreenNavigationProp<T extends keyof HRStackParamList> =
  StackNavigationProp<HRStackParamList, T>;

export type HRScreenRouteProp<T extends keyof HRStackParamList> =
  RouteProp<HRStackParamList, T>;

export type FinanceScreenNavigationProp<T extends keyof FinanceStackParamList> =
  StackNavigationProp<FinanceStackParamList, T>;
