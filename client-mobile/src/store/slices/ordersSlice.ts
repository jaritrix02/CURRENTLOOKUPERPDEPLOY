import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { ordersApi, Order, CreateOrderPayload, OrderListParams } from '../../api/orders.api';

interface OrdersState {
  orders: Order[];
  selectedOrder: Order | null;
  total: number;
  page: number;
  activeTab: string;
  loading: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  error: string | null;
  search: string;
}

const initialState: OrdersState = {
  orders: [],
  selectedOrder: null,
  total: 0,
  page: 1,
  activeTab: 'pending',
  loading: false,
  loadingMore: false,
  refreshing: false,
  error: null,
  search: '',
};

export const fetchOrders = createAsyncThunk(
  'orders/fetchAll',
  async (params: OrderListParams, { rejectWithValue }) => {
    try {
      const res = await ordersApi.getAll(params);
      return { ...res.data, page: params.page ?? 1 };
    } catch {
      return rejectWithValue('Failed to load orders');
    }
  }
);

export const fetchOrderById = createAsyncThunk(
  'orders/fetchById',
  async (id: string, { rejectWithValue }) => {
    try { return (await ordersApi.getById(id)).data; }
    catch { return rejectWithValue('Order not found'); }
  }
);

export const createOrder = createAsyncThunk(
  'orders/create',
  async (payload: CreateOrderPayload, { rejectWithValue }) => {
    try { return (await ordersApi.create(payload)).data; }
    catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Create failed';
      return rejectWithValue(msg);
    }
  }
);

export const updateOrderStatus = createAsyncThunk(
  'orders/updateStatus',
  async ({ id, status }: { id: string; status: string }, { rejectWithValue }) => {
    try { return (await ordersApi.updateStatus(id, status)).data; }
    catch { return rejectWithValue('Status update failed'); }
  }
);

export const deleteOrder = createAsyncThunk(
  'orders/delete',
  async (id: string, { rejectWithValue }) => {
    try { await ordersApi.delete(id); return id; }
    catch { return rejectWithValue('Delete failed'); }
  }
);

const ordersSlice = createSlice({
  name: 'orders',
  initialState,
  reducers: {
    setActiveTab: (state, action: PayloadAction<string>) => { state.activeTab = action.payload; state.page = 1; state.orders = []; },
    setSearch: (state, action: PayloadAction<string>) => { state.search = action.payload; state.page = 1; },
    setRefreshing: (state, action: PayloadAction<boolean>) => { state.refreshing = action.payload; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchOrders.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchOrders.fulfilled, (state, action) => {
        state.loading = false; state.refreshing = false; state.loadingMore = false;
        state.total = action.payload.total;
        state.orders = action.payload.page === 1 ? action.payload.data : [...state.orders, ...action.payload.data];
      })
      .addCase(fetchOrders.rejected, (state, action) => {
        state.loading = false; state.error = action.payload as string;
      })
      .addCase(fetchOrderById.fulfilled, (state, action) => { state.selectedOrder = action.payload; })
      .addCase(createOrder.fulfilled, (state, action) => { state.orders.unshift(action.payload); state.total += 1; })
      .addCase(updateOrderStatus.fulfilled, (state, action) => {
        const idx = state.orders.findIndex(o => o.id === action.payload.id);
        if (idx !== -1) state.orders[idx] = action.payload;
        if (state.selectedOrder?.id === action.payload.id) state.selectedOrder = action.payload;
      })
      .addCase(deleteOrder.fulfilled, (state, action) => {
        state.orders = state.orders.filter(o => o.id !== action.payload);
        state.total -= 1;
      });
  },
});

export const { setActiveTab, setSearch, setRefreshing } = ordersSlice.actions;
export default ordersSlice.reducer;
