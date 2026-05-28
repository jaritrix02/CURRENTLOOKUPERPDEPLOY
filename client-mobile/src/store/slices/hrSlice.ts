import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { hrApi, Employee, AttendanceRecord, PayrollRecord } from '../../api/hr.api';

interface HRState {
  employees: Employee[];
  selectedEmployee: Employee | null;
  attendanceRecords: AttendanceRecord[];
  payrollRecords: PayrollRecord[];
  payrollSummary: { totalPayout: number; paidCount: number; pendingCount: number } | null;
  departments: string[];
  total: number;
  loading: boolean;
  attendanceLoading: boolean;
  payrollLoading: boolean;
  refreshing: boolean;
  error: string | null;
  search: string;
  departmentFilter: string;
}

const initialState: HRState = {
  employees: [],
  selectedEmployee: null,
  attendanceRecords: [],
  payrollRecords: [],
  payrollSummary: null,
  departments: [],
  total: 0,
  loading: false,
  attendanceLoading: false,
  payrollLoading: false,
  refreshing: false,
  error: null,
  search: '',
  departmentFilter: '',
};

export const fetchEmployees = createAsyncThunk('hr/fetchEmployees',
  async (params: { page?: number; search?: string; department?: string }, { rejectWithValue }) => {
    try { return (await hrApi.getEmployees(params)).data; }
    catch { return rejectWithValue('Failed to load employees'); }
  }
);

export const fetchEmployeeById = createAsyncThunk('hr/fetchEmployeeById',
  async (id: string, { rejectWithValue }) => {
    try { return (await hrApi.getEmployeeById(id)).data; }
    catch { return rejectWithValue('Employee not found'); }
  }
);

export const fetchAttendance = createAsyncThunk('hr/fetchAttendance',
  async (date: string, { rejectWithValue }) => {
    try { return (await hrApi.getAttendance(date)).data; }
    catch { return rejectWithValue('Failed to load attendance'); }
  }
);

export const markAttendance = createAsyncThunk('hr/markAttendance',
  async (records: Parameters<typeof hrApi.markAttendance>[0], { rejectWithValue }) => {
    try { await hrApi.markAttendance(records); return records; }
    catch { return rejectWithValue('Failed to save attendance'); }
  }
);

export const fetchPayroll = createAsyncThunk('hr/fetchPayroll',
  async ({ month, year }: { month: string; year: number }, { rejectWithValue }) => {
    try { return (await hrApi.getPayroll(month, year)).data; }
    catch { return rejectWithValue('Failed to load payroll'); }
  }
);

export const fetchDepartments = createAsyncThunk('hr/fetchDepartments',
  async (_, { rejectWithValue }) => {
    try { return (await hrApi.getDepartments()).data; }
    catch { return rejectWithValue('Failed to load departments'); }
  }
);

const hrSlice = createSlice({
  name: 'hr',
  initialState,
  reducers: {
    setSearch: (state, action: PayloadAction<string>) => { state.search = action.payload; },
    setDepartmentFilter: (state, action: PayloadAction<string>) => { state.departmentFilter = action.payload; },
    setRefreshing: (state, action: PayloadAction<boolean>) => { state.refreshing = action.payload; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchEmployees.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchEmployees.fulfilled, (state, action) => {
        state.loading = false; state.refreshing = false;
        state.employees = action.payload.data; state.total = action.payload.total;
      })
      .addCase(fetchEmployees.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(fetchEmployeeById.fulfilled, (state, action) => { state.selectedEmployee = action.payload; })
      .addCase(fetchAttendance.pending, (state) => { state.attendanceLoading = true; })
      .addCase(fetchAttendance.fulfilled, (state, action) => {
        state.attendanceLoading = false; state.attendanceRecords = action.payload;
      })
      .addCase(fetchAttendance.rejected, (state) => { state.attendanceLoading = false; })
      .addCase(fetchPayroll.pending, (state) => { state.payrollLoading = true; })
      .addCase(fetchPayroll.fulfilled, (state, action) => {
        state.payrollLoading = false;
        state.payrollRecords = action.payload.data;
        state.payrollSummary = {
          totalPayout: action.payload.totalPayout,
          paidCount: action.payload.paidCount,
          pendingCount: action.payload.pendingCount,
        };
      })
      .addCase(fetchPayroll.rejected, (state) => { state.payrollLoading = false; })
      .addCase(fetchDepartments.fulfilled, (state, action) => { state.departments = action.payload; });
  },
});

export const { setSearch, setDepartmentFilter, setRefreshing } = hrSlice.actions;
export default hrSlice.reducer;
