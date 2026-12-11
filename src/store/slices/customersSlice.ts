import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Customer } from '../../types';

interface CustomersState {
  items: Customer[];
}

const initialState: CustomersState = {
  items: [],
};

const customersSlice = createSlice({
  name: 'customers',
  initialState,
  reducers: {
    hydrateCustomers(state, action: PayloadAction<Customer[]>) {
      state.items = action.payload;
    },
  },
});

export const { hydrateCustomers } = customersSlice.actions;
export default customersSlice.reducer;
