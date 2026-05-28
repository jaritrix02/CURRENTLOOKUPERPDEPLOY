import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { inventoryApi, Product, ProductListParams } from '../../api/inventory.api';

interface InventoryState {
  products: Product[];
  selectedProduct: Product | null;
  total: number;
  page: number;
  loading: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  error: string | null;
  search: string;
  categoryFilter: string;
  stockFilter: string;
  categories: string[];
}

const initialState: InventoryState = {
  products: [],
  selectedProduct: null,
  total: 0,
  page: 1,
  loading: false,
  loadingMore: false,
  refreshing: false,
  error: null,
  search: '',
  categoryFilter: '',
  stockFilter: '',
  categories: [],
};

export const fetchProducts = createAsyncThunk(
  'inventory/fetchProducts',
  async (params: ProductListParams, { rejectWithValue }) => {
    try {
      const res = await inventoryApi.getAll(params);
      return res.data;
    } catch {
      return rejectWithValue('Failed to load products');
    }
  }
);

export const fetchProductById = createAsyncThunk(
  'inventory/fetchById',
  async (id: string, { rejectWithValue }) => {
    try {
      const res = await inventoryApi.getById(id);
      return res.data;
    } catch {
      return rejectWithValue('Product not found');
    }
  }
);

export const createProduct = createAsyncThunk(
  'inventory/create',
  async (data: Parameters<typeof inventoryApi.create>[0], { rejectWithValue }) => {
    try {
      const res = await inventoryApi.create(data);
      return res.data;
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'Create failed';
      return rejectWithValue(msg);
    }
  }
);

export const updateProduct = createAsyncThunk(
  'inventory/update',
  async ({ id, data }: { id: string; data: Parameters<typeof inventoryApi.update>[1] }, { rejectWithValue }) => {
    try {
      const res = await inventoryApi.update(id, data);
      return res.data;
    } catch {
      return rejectWithValue('Update failed');
    }
  }
);

export const deleteProduct = createAsyncThunk(
  'inventory/delete',
  async (id: string, { rejectWithValue }) => {
    try {
      await inventoryApi.delete(id);
      return id;
    } catch {
      return rejectWithValue('Delete failed');
    }
  }
);

const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {
    setSearch: (state, action: PayloadAction<string>) => { state.search = action.payload; state.page = 1; },
    setCategoryFilter: (state, action: PayloadAction<string>) => { state.categoryFilter = action.payload; state.page = 1; },
    setStockFilter: (state, action: PayloadAction<string>) => { state.stockFilter = action.payload; state.page = 1; },
    setRefreshing: (state, action: PayloadAction<boolean>) => { state.refreshing = action.payload; },
    resetFilters: (state) => { state.search = ''; state.categoryFilter = ''; state.stockFilter = ''; state.page = 1; },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => { state.loading = true; state.error = null; })
      .addCase(fetchProducts.fulfilled, (state, action) => {
        const { data, total, page } = action.payload;
        state.loading = false; state.refreshing = false; state.loadingMore = false;
        state.total = total; state.page = page;
        state.products = page === 1 ? data : [...state.products, ...data];
      })
      .addCase(fetchProducts.rejected, (state, action) => {
        state.loading = false; state.refreshing = false; state.error = action.payload as string;
      })
      .addCase(fetchProductById.fulfilled, (state, action) => { state.selectedProduct = action.payload; })
      .addCase(createProduct.fulfilled, (state, action) => { state.products.unshift(action.payload); state.total += 1; })
      .addCase(updateProduct.fulfilled, (state, action) => {
        const idx = state.products.findIndex(p => p.id === action.payload.id);
        if (idx !== -1) state.products[idx] = action.payload;
        if (state.selectedProduct?.id === action.payload.id) state.selectedProduct = action.payload;
      })
      .addCase(deleteProduct.fulfilled, (state, action) => {
        state.products = state.products.filter(p => p.id !== action.payload);
        state.total -= 1;
      });
  },
});

export const { setSearch, setCategoryFilter, setStockFilter, setRefreshing, resetFilters } = inventorySlice.actions;
export default inventorySlice.reducer;
