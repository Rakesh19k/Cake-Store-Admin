import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { authFetch } from '../../lib/firebase';
import { Product, ProductCategory } from '../../types';
import type { AppDispatch } from '../index';
import {
  fetchDashboardAnalytics,
  fetchReportsAnalytics,
} from './analyticsSlice';
import { addToast } from './uiSlice';

interface InventoryState {
  items: Product[];
  categoryFilter: ProductCategory | 'All';
  searchQuery: string;
}

const initialState: InventoryState = {
  items: [],
  categoryFilter: 'All',
  searchQuery: '',
};

const inventorySlice = createSlice({
  name: 'inventory',
  initialState,
  reducers: {
    hydrateInventory(state, action: PayloadAction<Product[]>) {
      state.items = action.payload;
    },
    setInventoryCategory(
      state,
      action: PayloadAction<ProductCategory | 'All'>
    ) {
      state.categoryFilter = action.payload;
    },
    setInventorySearch(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
    adjustProductStock(
      state,
      action: PayloadAction<{ id: string; delta: number }>
    ) {
      const product = state.items.find((p) => p.id === action.payload.id);
      if (product) {
        product.stock = Math.max(
          0,
          Math.min(product.maxStock + 20, product.stock + action.payload.delta)
        );
      }
    },
    upsertProduct(state, action: PayloadAction<Product>) {
      const idx = state.items.findIndex((p) => p.id === action.payload.id);
      if (idx >= 0) {
        state.items[idx] = action.payload;
      } else {
        state.items.unshift(action.payload);
      }
    },
    deleteProduct(state, action: PayloadAction<string>) {
      state.items = state.items.filter((p) => p.id !== action.payload);
    },
  },
});

export const {
  hydrateInventory,
  setInventoryCategory,
  setInventorySearch,
  adjustProductStock,
  upsertProduct,
  deleteProduct,
} = inventorySlice.actions;

export const persistProductStockDelta =
  (payload: { id: string; delta: number }) => async (dispatch: AppDispatch) => {
    dispatch(adjustProductStock(payload));
    try {
      const res = await authFetch(
        `/api/products/${encodeURIComponent(payload.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ stockDelta: payload.delta }),
        }
      );
      if (!res.ok) {
        throw new Error('Could not update stock.');
      }
      const data = (await res.json()) as { product: Product };
      dispatch(upsertProduct(data.product));
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());
    } catch (error) {
      dispatch(
        addToast({
          title: 'Stock Sync Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to update stock level.',
          variant: 'error',
        })
      );
    }
  };

export const persistCreateProduct =
  (payload: {
    name: string;
    subtitle: string;
    sku: string;
    category: ProductCategory;
    price: number;
    stock: number;
  }) =>
  async (dispatch: AppDispatch) => {
    try {
      const res = await authFetch('/api/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not create product.');
      }
      const data = (await res.json()) as { product: Product };
      dispatch(upsertProduct(data.product));
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());
      dispatch(
        addToast({
          title: 'Product Added',
          description: `${data.product.name} saved to inventory.`,
          variant: 'success',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Create Failed',
          description:
            error instanceof Error ? error.message : 'Unable to add product.',
          variant: 'error',
        })
      );
    }
  };

export const persistUpdateProduct =
  (payload: {
    id: string;
    name: string;
    subtitle: string;
    sku: string;
    category: ProductCategory;
    price: number;
    stock: number;
  }) =>
  async (dispatch: AppDispatch) => {
    try {
      const res = await authFetch(
        `/api/products/${encodeURIComponent(payload.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not update product.');
      }
      const data = (await res.json()) as { product: Product };
      dispatch(upsertProduct(data.product));
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());
      dispatch(
        addToast({
          title: 'Product Updated',
          description: `${data.product.name} updated in inventory.`,
          variant: 'success',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Update Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to update product.',
          variant: 'error',
        })
      );
    }
  };

export const persistDeleteProduct =
  (id: string, name: string) => async (dispatch: AppDispatch) => {
    dispatch(deleteProduct(id));
    try {
      const res = await authFetch(`/api/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error('Could not remove product.');
      }
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());
      dispatch(
        addToast({
          title: 'Product Removed',
          description: `${name} removed from catalog.`,
          variant: 'info',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Delete Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to delete product.',
          variant: 'error',
        })
      );
    }
  };

export default inventorySlice.reducer;
