import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { authFetch } from '../../lib/firebase';
import { Order, OrderStatus } from '../../types';
import type { AppDispatch, RootState } from '../index';
import {
  fetchDashboardAnalytics,
  fetchReportsAnalytics,
} from './analyticsSlice';
import { addToast } from './uiSlice';

interface OrdersState {
  items: Order[];
  bakersNote: string;
  searchQuery: string;
  statusFilter: OrderStatus | 'all';
  priorityDismissed: boolean;
}

const initialState: OrdersState = {
  items: [],
  bakersNote: '',
  searchQuery: '',
  statusFilter: 'all',
  priorityDismissed: false,
};

export interface CreateOrderPayload {
  id?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  itemName: string;
  itemDescription: string;
  quantity: number;
  unitPrice: number;
  deliveryVenue: string;
  deliveryAddress: string;
  scheduledDelivery: string;
  image?: string;
  isPriority?: boolean;
}

function buildTimelineForStatus(order: Order, nextStatus: OrderStatus) {
  const base = order.timeline.map((t) => ({ ...t }));
  if (nextStatus === 'pending') {
    return base.map((t, idx) => ({
      ...t,
      completed: idx < 2,
      active: idx === 2,
    }));
  }
  if (nextStatus === 'baking') {
    return base.map((t, idx) => {
      if (idx < 2) return { ...t, completed: true, active: false };
      if (idx === 2)
        return {
          ...t,
          title: 'Baking In Progress',
          timestamp: 'Confirmed · Active on Deck',
          description:
            'Currently in the tiered cooling phase. Decoration scheduled for tomorrow.',
          completed: false,
          active: true,
        };
      return { ...t, completed: false, active: false };
    });
  }
  if (nextStatus === 'out_for_delivery') {
    return base.map((t, idx) => {
      if (idx < 3) return { ...t, completed: true, active: false };
      return {
        ...t,
        title: 'Out for Delivery',
        timestamp: 'Dispatched · Live Courier',
        description: 'Chilled artisanal van en route to delivery venue.',
        completed: false,
        active: true,
      };
    });
  }
  if (nextStatus === 'completed') {
    return base.map((t, idx) => {
      if (idx === 3) {
        return {
          ...t,
          title: 'Delivered & Completed',
          timestamp: 'Signed & Accepted',
          description: 'Successfully handed over in pristine condition.',
          completed: true,
          active: false,
        };
      }
      return { ...t, completed: true, active: false };
    });
  }
  return base.map((t, idx) => {
    if (idx < 2) return { ...t, completed: true, active: false };
    if (idx === 2)
      return {
        ...t,
        title: 'Order Declined',
        timestamp: 'Customer Notified',
        description: 'Removed from active production schedule.',
        completed: false,
        active: false,
      };
    return { ...t, completed: false, active: false };
  });
}

const ordersSlice = createSlice({
  name: 'orders',
  initialState,
  reducers: {
    hydrateOrders(
      state,
      action: PayloadAction<{ orders: Order[]; bakersNote: string }>
    ) {
      state.items = action.payload.orders;
      state.bakersNote = action.payload.bakersNote;
    },
    setOrderSearch(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
    setOrderStatusFilter(state, action: PayloadAction<OrderStatus | 'all'>) {
      state.statusFilter = action.payload;
    },
    upsertOrder(state, action: PayloadAction<Order>) {
      const idx = state.items.findIndex((o) => o.id === action.payload.id);
      if (idx >= 0) {
        state.items[idx] = action.payload;
      } else {
        state.items.unshift(action.payload);
      }
    },
    updateOrderStatus(
      state,
      action: PayloadAction<{ id: string; status: OrderStatus }>
    ) {
      const order = state.items.find((o) => o.id === action.payload.id);
      if (order) {
        order.status = action.payload.status;
        order.timeline = buildTimelineForStatus(order, action.payload.status);
        if (order.isPriority && action.payload.status !== 'pending') {
          order.isPriority = false;
          state.priorityDismissed = true;
        }
      }
    },
    saveOrderNote(
      state,
      action: PayloadAction<{ id: string; note: string }>
    ) {
      const order = state.items.find((o) => o.id === action.payload.id);
      if (order) {
        order.internalNote = action.payload.note;
      }
    },
    updateBakersNote(state, action: PayloadAction<string>) {
      state.bakersNote = action.payload;
    },
  },
});

export const {
  hydrateOrders,
  setOrderSearch,
  setOrderStatusFilter,
  upsertOrder,
  updateOrderStatus,
  saveOrderNote,
  updateBakersNote,
} = ordersSlice.actions;

export const createOrderWithToast =
  (payload: Omit<CreateOrderPayload, 'id'>) =>
  async (dispatch: AppDispatch, getState: () => RootState) => {
    const state = getState();
    const nextId = `#SC-${9045 + state.orders.items.length + Math.floor(Math.random() * 90)}`;

    try {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({ ...payload, id: nextId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not create order.');
      }
      const data = (await res.json()) as { order: Order };
      dispatch(upsertOrder(data.order));
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());

      if (state.ui.liveOrderAlertsEnabled) {
        const itemSummary =
          payload.quantity > 1
            ? `${payload.itemName} (x${payload.quantity})`
            : payload.itemName;
        dispatch(
          addToast({
            variant: 'order',
            title: 'New Order Received',
            orderId: data.order.id,
            customerName: data.order.customerName,
            itemSummary,
            amount: data.order.total,
            durationMs: 7500,
          })
        );
      }
      return data.order.id;
    } catch (error) {
      dispatch(
        addToast({
          title: 'Order Creation Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to save order to database.',
          variant: 'error',
        })
      );
      return null;
    }
  };

export const simulateIncomingOrder =
  () => async (dispatch: AppDispatch, getState: () => RootState) => {
    const state = getState();
    try {
      const res = await authFetch('/api/orders/simulate', {
        method: 'POST',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not create incoming order.');
      }
      const data = (await res.json()) as { order: Order };
      dispatch(upsertOrder(data.order));
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());

      if (state.ui.liveOrderAlertsEnabled) {
        dispatch(
          addToast({
            variant: 'order',
            title: 'New Order Received',
            orderId: data.order.id,
            customerName: data.order.customerName,
            itemSummary: data.order.summaryItem,
            amount: data.order.total,
            durationMs: 7500,
          })
        );
      }
      return data.order.id;
    } catch (error) {
      dispatch(
        addToast({
          title: 'Order Simulation Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to create order in database.',
          variant: 'error',
        })
      );
      return null;
    }
  };

export const persistOrderStatus =
  (payload: {
    id: string;
    status: OrderStatus;
    toastTitle?: string;
    toastDescription?: string;
    toastVariant?: 'success' | 'info' | 'warning';
  }) =>
  async (dispatch: AppDispatch) => {
    dispatch(updateOrderStatus({ id: payload.id, status: payload.status }));
    try {
      const res = await authFetch(
        `/api/orders/${encodeURIComponent(payload.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: payload.status }),
        }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to update order status.');
      }
      const data = (await res.json()) as { order: Order };
      dispatch(upsertOrder(data.order));
      dispatch(fetchDashboardAnalytics());
      dispatch(fetchReportsAnalytics());
      dispatch(
        addToast({
          title: payload.toastTitle || `Order ${payload.id} Updated`,
          description:
            payload.toastDescription ||
            `Status updated to ${payload.status.replaceAll('_', ' ')}.`,
          variant: payload.toastVariant || 'success',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Update Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to persist order status.',
          variant: 'error',
        })
      );
    }
  };

export const persistOrderNote =
  (payload: { id: string; note: string }) => async (dispatch: AppDispatch) => {
    dispatch(saveOrderNote(payload));
    try {
      const res = await authFetch(
        `/api/orders/${encodeURIComponent(payload.id)}/note`,
        {
          method: 'PATCH',
          body: JSON.stringify({ note: payload.note }),
        }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to save note.');
      }
      const data = (await res.json()) as { order: Order };
      dispatch(upsertOrder(data.order));
      dispatch(
        addToast({
          title: 'Internal Note Saved',
          description: `Kitchen note saved for ${payload.id}.`,
          variant: 'success',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Note Save Failed',
          description:
            error instanceof Error
              ? error.message
              : 'Unable to save internal note.',
          variant: 'error',
        })
      );
    }
  };

export const persistBakersNote =
  (bakersNote: string) => async (dispatch: AppDispatch) => {
    dispatch(updateBakersNote(bakersNote));
    try {
      const res = await authFetch('/api/studio/bakers-note', {
        method: 'PATCH',
        body: JSON.stringify({ bakersNote }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Failed to save Baker's Note.");
      }
      dispatch(
        addToast({
          title: "Baker's Note Updated",
          description: 'Kitchen prep advisory saved across stations.',
          variant: 'success',
        })
      );
    } catch (error) {
      dispatch(
        addToast({
          title: 'Save Failed',
          description:
            error instanceof Error
              ? error.message
              : "Unable to save Baker's Note.",
          variant: 'error',
        })
      );
    }
  };

export default ordersSlice.reducer;
