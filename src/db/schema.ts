import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { OrderItem, TimelineEvent } from '../types/index.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('Master Baker'),
  avatar: text('avatar').notNull(),
  themeMode: text('theme_mode').notNull().default('light'),
  liveOrderAlerts: boolean('live_order_alerts').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const studioSettings = pgTable('studio_settings', {
  id: integer('id').primaryKey(),
  bakersNote: text('bakers_note').notNull(),
  dailyOvenCap: integer('daily_oven_cap').notNull().default(36),
  updatedByUid: text('updated_by_uid').references(() => users.uid, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  subtitle: text('subtitle').notNull(),
  sku: text('sku').notNull(),
  category: text('category').notNull(),
  price: doublePrecision('price').notNull(),
  stock: integer('stock').notNull(),
  maxStock: integer('max_stock').notNull(),
  soldThisWeek: integer('sold_this_week').notNull().default(0),
  image: text('image').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const customers = pgTable('customers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  initials: text('initials').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  city: text('city').notNull(),
  totalOrders: integer('total_orders').notNull().default(0),
  lifetimeSpend: doublePrecision('lifetime_spend').notNull().default(0),
  lastOrderDate: text('last_order_date').notNull(),
  tier: text('tier').notNull(),
  favoriteItem: text('favorite_item').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  customerId: text('customer_id').references(() => customers.id, {
    onDelete: 'set null',
  }),
  customerName: text('customer_name').notNull(),
  customerInitials: text('customer_initials').notNull(),
  customerEmail: text('customer_email').notNull(),
  customerPhone: text('customer_phone').notNull(),
  collectionTitle: text('collection_title').notNull(),
  summaryItem: text('summary_item').notNull(),
  dateDisplay: text('date_display').notNull(),
  scheduledDelivery: text('scheduled_delivery').notNull(),
  deliveryVenue: text('delivery_venue').notNull(),
  deliveryAddress: text('delivery_address').notNull(),
  distanceMiles: doublePrecision('distance_miles').notNull().default(4.5),
  routeLabel: text('route_label').notNull().default('ATELIER DIRECT'),
  total: doublePrecision('total').notNull(),
  status: text('status').notNull().default('pending'),
  internalNote: text('internal_note').notNull().default(''),
  isPriority: boolean('is_priority').notNull().default(false),
  items: jsonb('items').$type<OrderItem[]>().notNull(),
  timeline: jsonb('timeline').$type<TimelineEvent[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  orderId: text('order_id').references(() => orders.id, {
    onDelete: 'set null',
  }),
  customerName: text('customer_name').notNull(),
  rating: doublePrecision('rating').notNull(),
  comment: text('comment').notNull().default(''),
  verified: boolean('verified').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const orderFlowMetrics = pgTable('order_flow_metrics', {
  id: serial('id').primaryKey(),
  rangeKey: text('range_key').notNull(),
  label: text('label').notNull(),
  sortOrder: integer('sort_order').notNull(),
  completed: integer('completed').notNull(),
  inProgress: integer('in_progress').notNull(),
  revenue: doublePrecision('revenue').notNull(),
  target: doublePrecision('target').notNull(),
});

export const monthlyRevenue = pgTable('monthly_revenue', {
  id: serial('id').primaryKey(),
  month: text('month').notNull(),
  sortOrder: integer('sort_order').notNull(),
  revenue: doublePrecision('revenue').notNull(),
  ordersCount: integer('orders_count').notNull(),
});

export const bakingWindows = pgTable('baking_windows', {
  id: serial('id').primaryKey(),
  hour: text('hour').notNull(),
  sortOrder: integer('sort_order').notNull(),
  batch: integer('batch').notNull(),
});

export const driverRoutes = pgTable('driver_routes', {
  id: text('id').primaryKey(),
  driverName: text('driver_name').notNull(),
  vehicle: text('vehicle').notNull(),
  stopsRemaining: integer('stops_remaining').notNull(),
  etaMinutes: integer('eta_minutes').notNull(),
  zone: text('zone').notNull(),
  orderId: text('order_id').notNull(),
  onTimeRate: doublePrecision('on_time_rate').notNull().default(98.6),
});

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  reviews: many(reviews),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  order: one(orders, {
    fields: [reviews.orderId],
    references: [orders.id],
  }),
}));
