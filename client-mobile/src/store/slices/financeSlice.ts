import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { financeApi, Expense, Invoice, LedgerEntry, FinanceSummary } from '../../api/finance.api';

interface FinanceState {
  summary: FinanceSummary | null;
  expenses: Expense[];
  invoices: Invoice[];
  ledgerEntries: LedgerEntry[];
  expensesTotal: number;
  invoicesTotal: number;
  ledgerTotal: number;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  activeInvoiceTab: string;
  expenseFilter: string;
}

const initialState: FinanceState = {
  summary: null, expenses: [], invoices: [], ledgerEntries: [],
  expensesTotal: 0, invoicesTotal: 0, ledgerTotal: 0,
  loading: false, refreshing: false, error: null,
  activeInvoiceTab: 'all', expenseFilter: 'month',
};

export const fetchFinanceSummary = createAsyncThunk('finance/summary',
  async (period: string | undefined, { rejectWithValue }) => {
    try { return (await financeApi.getSummary(period)).data; }
    catch { return rejectWithValue('Failed to load summary'); }
  }
);

export const fetchExpenses = createAsyncThunk('finance/expenses',
  async (params: Parameters<typeof financeApi.getExpenses>[0], { rejectWithValue }) => {
    try { return (await financeApi.getExpenses(params)).data; }
    catch { return rejectWithValue('Failed to load expenses'); }
  }
);

export const createExpense = createAsyncThunk('finance/createExpense',
  async (data: Parameters<typeof financeApi.createExpense>[0], { rejectWithValue }) => {
    try { return (await financeApi.createExpense(data)).data; }
    catch (err: unknown) {
      return rejectWithValue((err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Failed');
    }
  }
);

export const deleteExpense = createAsyncThunk('finance/deleteExpense',
  async (id: string, { rejectWithValue }) => {
    try { await financeApi.deleteExpense(id); return id; }
    catch { return rejectWithValue('Delete failed'); }
  }
);

export const fetchInvoices = createAsyncThunk('finance/invoices',
  async (params: Parameters<typeof financeApi.getInvoices>[0], { rejectWithValue }) => {
    try { return (await financeApi.getInvoices(params)).data; }
    catch { return rejectWithValue('Failed to load invoices'); }
  }
);

export const fetchLedger = createAsyncThunk('finance/ledger',
  async (params: Parameters<typeof financeApi.getLedger>[0], { rejectWithValue }) => {
    try { return (await financeApi.getLedger(params)).data; }
    catch { return rejectWithValue('Failed to load ledger'); }
  }
);

const financeSlice = createSlice({
  name: 'finance',
  initialState,
  reducers: {
    setActiveInvoiceTab: (state, action: PayloadAction<string>) => { state.activeInvoiceTab = action.payload; },
    setExpenseFilter: (state, action: PayloadAction<string>) => { state.expenseFilter = action.payload; },
    setRefreshing: (state, action: PayloadAction<boolean>) => { state.refreshing = action.payload; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFinanceSummary.pending, (state) => { state.loading = true; })
      .addCase(fetchFinanceSummary.fulfilled, (state, action) => { state.loading = false; state.summary = action.payload; })
      .addCase(fetchFinanceSummary.rejected, (state, action) => { state.loading = false; state.error = action.payload as string; })
      .addCase(fetchExpenses.fulfilled, (state, action) => {
        state.expenses = action.payload.data; state.expensesTotal = action.payload.total; state.refreshing = false;
      })
      .addCase(createExpense.fulfilled, (state, action) => { state.expenses.unshift(action.payload); })
      .addCase(deleteExpense.fulfilled, (state, action) => {
        state.expenses = state.expenses.filter(e => e.id !== action.payload);
      })
      .addCase(fetchInvoices.fulfilled, (state, action) => {
        state.invoices = action.payload.data; state.invoicesTotal = action.payload.total; state.refreshing = false;
      })
      .addCase(fetchLedger.fulfilled, (state, action) => {
        state.ledgerEntries = action.payload.data; state.ledgerTotal = action.payload.total;
      });
  },
});

export const { setActiveInvoiceTab, setExpenseFilter, setRefreshing } = financeSlice.actions;
export default financeSlice.reducer;
