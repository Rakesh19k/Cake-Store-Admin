import { asc, desc, eq, sql } from 'drizzle-orm';
import {
  ACTIVE_DRIVER_ROUTES,
  INITIAL_CUSTOMERS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  ORDER_FLOW_DATA,
} from '../data/seedData.ts';
import { IMAGES } from '../constants/images.ts';
import type {
  ChartDataPoint,
  Customer,
  DashboardData,
  DriverRoute,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  ProductCategory,
  ReportsData,
  ThemeMode,
  TimelineEvent,
} from '../types/index.ts';
import { db } from './index.ts';
import {
  bakingWindows,
  customers,
  driverRoutes,
  monthlyRevenue,
  orderFlowMetrics,
  orders,
  products,
  reviews,
  studioSettings,
  users,
} from './schema.ts';

const DEFAULT_BAKERS_NOTE =
  'High volume of custom floral orders for Saturday morning. Ensure we have extra fresh peonies and edible gold leaf in stock by Friday.';

const INITIAL_REVIEWS = [
  {
    id: 'rev-1',
    orderId: '#SC-8288',
    customerName: 'Robert King',
    rating: 5.0,
    comment: 'Dark Cocoa Forest Tier arrived chilled and pristine for dinner.',
    verified: true,
  },
  {
    id: 'rev-2',
    orderId: '#SC-8287',
    customerName: 'Alice Lombardi',
    rating: 4.9,
    comment: 'Pressed pansies on vanilla bean buttercream were extraordinary.',
    verified: true,
  },
  {
    id: 'rev-3',
    orderId: '#SC-9042',
    customerName: 'Arjun Mehta',
    rating: 4.9,
    comment: 'Rose Lychee sponge had balanced floral notes and fresh pistachios.',
    verified: true,
  },
  {
    id: 'rev-4',
    orderId: '#SC-8289',
    customerName: 'Sarah Whitmore',
    rating: 4.8,
    comment: 'Midnight Peonies paired beautifully with the chiffon centerpiece.',
    verified: true,
  },
  {
    id: 'rev-5',
    orderId: '#SC-8291',
    customerName: 'Eleanor Maxwell',
    rating: 5.0,
    comment: 'Effortless bridal couture coordination from tasting to venue.',
    verified: true,
  },
];

const INITIAL_MONTHLY_REVENUE = [
  { month: 'May', sortOrder: 1, revenue: 21400, ordersCount: 264 },
  { month: 'Jun', sortOrder: 2, revenue: 28900, ordersCount: 312 },
  { month: 'Jul', sortOrder: 3, revenue: 25600, ordersCount: 290 },
  { month: 'Aug', sortOrder: 4, revenue: 31200, ordersCount: 348 },
  { month: 'Sep', sortOrder: 5, revenue: 34850, ordersCount: 382 },
  { month: 'Oct', sortOrder: 6, revenue: 39420, ordersCount: 424 },
];

const INITIAL_BAKING_WINDOWS = [
  { hour: '7 AM', sortOrder: 1, batch: 14 },
  { hour: '9 AM', sortOrder: 2, batch: 28 },
  { hour: '11 AM', sortOrder: 3, batch: 36 },
  { hour: '1 PM', sortOrder: 4, batch: 24 },
  { hour: '3 PM', sortOrder: 5, batch: 31 },
  { hour: '5 PM', sortOrder: 6, batch: 18 },
];

function sanitizeDbError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error('Database request failed. Please try again later.', {
    cause: error,
  });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  photoURL?: string
) {
  try {
    const safeEmail = email || 'admin@sonalicakes.com';
    const fallbackName =
      displayName?.trim() ||
      (safeEmail.split('@')[0]
        ? safeEmail
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Sonali Gupta');
    const avatar = photoURL?.trim() || IMAGES.sonaliAvatar;

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({
          email: safeEmail,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: fallbackName,
        role: 'Master Baker',
        avatar,
        themeMode: 'light',
        liveOrderAlerts: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    throw sanitizeDbError('Database user upsert failed', error);
  }
}

export async function ensureStudioSeeded(uid: string) {
  try {
    const existingProducts = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(products);

    if ((existingProducts[0]?.count ?? 0) === 0) {
      await db
        .insert(products)
        .values(
          INITIAL_PRODUCTS.map((p) => ({
            id: p.id,
            name: p.name,
            subtitle: p.subtitle,
            sku: p.sku,
            category: p.category,
            price: p.price,
            stock: p.stock,
            maxStock: p.maxStock,
            soldThisWeek: p.soldThisWeek,
            image: p.image,
          }))
        )
        .onConflictDoNothing();
    }

    const existingCustomers = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(customers);

    if ((existingCustomers[0]?.count ?? 0) === 0) {
      await db
        .insert(customers)
        .values(
          INITIAL_CUSTOMERS.map((c) => ({
            id: c.id,
            name: c.name,
            initials: c.initials,
            email: c.email,
            phone: c.phone,
            city: c.city,
            totalOrders: c.totalOrders,
            lifetimeSpend: c.lifetimeSpend,
            lastOrderDate: c.lastOrderDate,
            tier: c.tier,
            favoriteItem: c.favoriteItem,
          }))
        )
        .onConflictDoNothing();
    }

    const existingOrders = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders);

    if ((existingOrders[0]?.count ?? 0) === 0) {
      const customerRows = await db.select().from(customers);
      const emailToId = new Map(
        customerRows.map((c) => [c.email.toLowerCase(), c.id])
      );

      await db
        .insert(orders)
        .values(
          INITIAL_ORDERS.map((o) => ({
            id: o.id,
            customerId: emailToId.get(o.customerEmail.toLowerCase()) ?? null,
            customerName: o.customerName,
            customerInitials: o.customerInitials,
            customerEmail: o.customerEmail,
            customerPhone: o.customerPhone,
            collectionTitle: o.collectionTitle,
            summaryItem: o.summaryItem,
            dateDisplay: o.dateDisplay,
            scheduledDelivery: o.scheduledDelivery,
            deliveryVenue: o.deliveryVenue,
            deliveryAddress: o.deliveryAddress,
            distanceMiles: o.distanceMiles,
            routeLabel: o.routeLabel,
            total: o.total,
            status: o.status,
            internalNote: o.internalNote,
            isPriority: Boolean(o.isPriority),
            items: o.items,
            timeline: o.timeline,
          }))
        )
        .onConflictDoNothing();
    }

    const existingReviews = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reviews);

    if ((existingReviews[0]?.count ?? 0) === 0) {
      await db.insert(reviews).values(INITIAL_REVIEWS).onConflictDoNothing();
    }

    const existingFlow = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(orderFlowMetrics);

    if ((existingFlow[0]?.count ?? 0) === 0) {
      const flowRows: {
        rangeKey: string;
        label: string;
        sortOrder: number;
        completed: number;
        inProgress: number;
        revenue: number;
        target: number;
      }[] = [];

      (['7d', '30d', '90d'] as const).forEach((rangeKey) => {
        ORDER_FLOW_DATA[rangeKey].forEach((pt, idx) => {
          flowRows.push({
            rangeKey,
            label: pt.label,
            sortOrder: idx + 1,
            completed: pt.completed,
            inProgress: pt.inProgress,
            revenue: pt.revenue,
            target: pt.target,
          });
        });
      });

      await db.insert(orderFlowMetrics).values(flowRows);
    }

    const existingMonthly = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(monthlyRevenue);

    if ((existingMonthly[0]?.count ?? 0) === 0) {
      await db.insert(monthlyRevenue).values(INITIAL_MONTHLY_REVENUE);
    }

    const existingWindows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(bakingWindows);

    if ((existingWindows[0]?.count ?? 0) === 0) {
      await db.insert(bakingWindows).values(INITIAL_BAKING_WINDOWS);
    }

    const existingDrivers = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(driverRoutes);

    if ((existingDrivers[0]?.count ?? 0) === 0) {
      await db
        .insert(driverRoutes)
        .values(
          ACTIVE_DRIVER_ROUTES.map((d) => ({
            id: d.id,
            driverName: d.driverName,
            vehicle: d.vehicle,
            stopsRemaining: d.stopsRemaining,
            etaMinutes: d.etaMinutes,
            zone: d.zone,
            orderId: d.orderId,
            onTimeRate: 98.6,
          }))
        )
        .onConflictDoNothing();
    }

    await db
      .insert(studioSettings)
      .values({
        id: 1,
        bakersNote: DEFAULT_BAKERS_NOTE,
        dailyOvenCap: 36,
        updatedByUid: uid,
      })
      .onConflictDoNothing();
  } catch (error) {
    throw sanitizeDbError('Database seed check failed', error);
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  try {
    const [orderRows, topProductRows, reviewStatsRows, flowRows] =
      await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db
          .select()
          .from(products)
          .orderBy(desc(products.soldThisWeek), desc(products.price))
          .limit(3),
        db
          .select({
            avgRating: sql<number>`coalesce(round(avg(${reviews.rating})::numeric, 1)::float, 5.0)`,
            totalCount: sql<number>`count(*)::int`,
          })
          .from(reviews)
          .where(eq(reviews.verified, true)),
        db
          .select()
          .from(orderFlowMetrics)
          .orderBy(asc(orderFlowMetrics.sortOrder)),
      ]);

    const mappedOrders = orderRows.map(mapOrderRow);
    const nonRejectedOrders = mappedOrders.filter(
      (o) => o.status !== 'rejected'
    );
    const totalRevenue = Number(
      nonRejectedOrders.reduce((sum, o) => sum + o.total, 0).toFixed(2)
    );
    const inOvenCount = mappedOrders.filter(
      (o) => o.status === 'baking'
    ).length;
    const pendingCount = mappedOrders.filter(
      (o) => o.status === 'pending'
    ).length;
    const completedCount = mappedOrders.filter(
      (o) => o.status === 'completed'
    ).length;
    const completedRatePct =
      nonRejectedOrders.length > 0
        ? Math.round((completedCount / nonRejectedOrders.length) * 100)
        : 0;

    const priorityOrder =
      mappedOrders.find((o) => o.isPriority && o.status === 'pending') ?? null;

    const orderFlow: Record<'7d' | '30d' | '90d', ChartDataPoint[]> = {
      '7d': [],
      '30d': [],
      '90d': [],
    };

    for (const row of flowRows) {
      if (
        row.rangeKey === '7d' ||
        row.rangeKey === '30d' ||
        row.rangeKey === '90d'
      ) {
        orderFlow[row.rangeKey].push({
          label: row.label,
          completed: row.completed,
          inProgress: row.inProgress,
          revenue: row.revenue,
          target: row.target,
        });
      }
    }

    // Reflect live order rows from PostgreSQL in the active latest chart bucket
    const activeInProgress = mappedOrders.filter(
      (o) =>
        o.status === 'pending' ||
        o.status === 'baking' ||
        o.status === 'out_for_delivery'
    ).length;

    (['7d', '30d', '90d'] as const).forEach((key) => {
      const series = orderFlow[key];
      if (series.length > 0) {
        const latest = series[series.length - 1];
        series[series.length - 1] = {
          ...latest,
          completed: latest.completed + completedCount,
          inProgress: latest.inProgress + activeInProgress,
          revenue: Math.round(latest.revenue + totalRevenue),
        };
      }
    });

    const stats = reviewStatsRows[0] ?? { avgRating: 5.0, totalCount: 0 };

    return {
      kpis: {
        totalOrders: mappedOrders.length,
        totalRevenue,
        inOvenCount,
        pendingCount,
        averageRating: Number(stats.avgRating),
        verifiedReviewsCount: Number(stats.totalCount),
        completedRatePct,
      },
      popularTreats: topProductRows.map(mapProductRow),
      recentOrders: mappedOrders.slice(0, 5),
      priorityOrder,
      orderFlow,
    };
  } catch (error) {
    throw sanitizeDbError('Failed to fetch dashboard analytics', error);
  }
}

export async function getReportsData(): Promise<ReportsData> {
  try {
    const [orderRows, productRows, monthlyRows, windowRows, driverRows] =
      await Promise.all([
        db.select().from(orders),
        db.select().from(products),
        db.select().from(monthlyRevenue).orderBy(asc(monthlyRevenue.sortOrder)),
        db.select().from(bakingWindows).orderBy(asc(bakingWindows.sortOrder)),
        db.select().from(driverRoutes),
      ]);

    const validOrders = orderRows.filter((o) => o.status !== 'rejected');
    const totalOrderRevenue = validOrders.reduce((s, o) => s + o.total, 0);
    const avgOrderValue =
      validOrders.length > 0
        ? Number((totalOrderRevenue / validOrders.length).toFixed(2))
        : 0;

    const weeklyUnitsSold = productRows.reduce(
      (s, p) => s + p.soldThisWeek,
      0
    );

    const onTimeCourierRate =
      driverRows.length > 0
        ? Number(
            (
              driverRows.reduce((s, d) => s + d.onTimeRate, 0) /
              driverRows.length
            ).toFixed(1)
          )
        : 0;

    const cakeValue = productRows
      .filter((p) => p.category === 'Cakes')
      .reduce((sum, p) => sum + p.price * Math.max(p.soldThisWeek, 1), 0);
    const bouquetValue = productRows
      .filter((p) => p.category === 'Bouquets')
      .reduce((sum, p) => sum + p.price * Math.max(p.soldThisWeek, 1), 0);

    const mappedMonthly = monthlyRows.map((m, idx) => {
      if (idx === monthlyRows.length - 1) {
        return {
          month: m.month,
          revenue: Math.round(m.revenue + totalOrderRevenue),
          orders: m.ordersCount + validOrders.length,
        };
      }
      return {
        month: m.month,
        revenue: m.revenue,
        orders: m.ordersCount,
      };
    });

    return {
      summary: {
        avgOrderValue,
        weeklyUnitsSold,
        totalProducts: productRows.length,
        onTimeCourierRate,
      },
      monthlyRevenue: mappedMonthly,
      peakBakingWindows: windowRows.map((w) => ({
        hour: w.hour,
        batch: w.batch,
      })),
      categoryMix: [
        { name: 'Artisanal Cakes', value: Math.round(cakeValue) },
        { name: 'Floral Bouquets', value: Math.round(bouquetValue) },
      ],
    };
  } catch (error) {
    throw sanitizeDbError('Failed to fetch reports data', error);
  }
}

export async function getBootstrapData(
  uid: string,
  email: string,
  displayName?: string,
  photoURL?: string
) {
  try {
    const userRow = await getOrCreateUser(uid, email, displayName, photoURL);
    await ensureStudioSeeded(uid);

    const [
      settingsRows,
      orderRows,
      productRows,
      customerRows,
      driverRouteRows,
      dashboard,
      reports,
    ] = await Promise.all([
      db.select().from(studioSettings).where(eq(studioSettings.id, 1)).limit(1),
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(products).orderBy(desc(products.createdAt)),
      db.select().from(customers).orderBy(desc(customers.lifetimeSpend)),
      db.select().from(driverRoutes).orderBy(asc(driverRoutes.etaMinutes)),
      getDashboardData(),
      getReportsData(),
    ]);

    const settings = settingsRows[0] ?? {
      id: 1,
      bakersNote: DEFAULT_BAKERS_NOTE,
      dailyOvenCap: 36,
    };

    return {
      user: {
        uid: userRow.uid,
        name: userRow.displayName,
        role: userRow.role,
        email: userRow.email,
        avatar: userRow.avatar,
        themeMode: (userRow.themeMode === 'dark'
          ? 'dark'
          : 'light') as ThemeMode,
        liveOrderAlertsEnabled: userRow.liveOrderAlerts,
      },
      studioSettings: {
        bakersNote: settings.bakersNote,
        dailyOvenCap: settings.dailyOvenCap,
      },
      orders: orderRows.map(mapOrderRow),
      products: productRows.map(mapProductRow),
      customers: customerRows.map(mapCustomerRow),
      driverRoutes: driverRouteRows.map(mapDriverRouteRow),
      dashboard,
      reports,
    };
  } catch (error) {
    throw sanitizeDbError('Failed to load studio bootstrap data', error);
  }
}

function mapOrderRow(row: typeof orders.$inferSelect): Order {
  return {
    id: row.id,
    customerName: row.customerName,
    customerInitials: row.customerInitials,
    customerEmail: row.customerEmail,
    customerPhone: row.customerPhone,
    collectionTitle: row.collectionTitle,
    summaryItem: row.summaryItem,
    dateDisplay: row.dateDisplay,
    scheduledDelivery: row.scheduledDelivery,
    deliveryVenue: row.deliveryVenue,
    deliveryAddress: row.deliveryAddress,
    distanceMiles: row.distanceMiles,
    routeLabel: row.routeLabel,
    total: row.total,
    status: row.status as OrderStatus,
    internalNote: row.internalNote,
    isPriority: row.isPriority,
    items: (row.items ?? []) as OrderItem[],
    timeline: (row.timeline ?? []) as TimelineEvent[],
  };
}

function mapProductRow(row: typeof products.$inferSelect): Product {
  return {
    id: row.id,
    name: row.name,
    subtitle: row.subtitle,
    sku: row.sku,
    category: (row.category === 'Bouquets'
      ? 'Bouquets'
      : 'Cakes') as ProductCategory,
    price: row.price,
    stock: row.stock,
    maxStock: row.maxStock,
    soldThisWeek: row.soldThisWeek,
    image: row.image,
  };
}

function mapCustomerRow(row: typeof customers.$inferSelect): Customer {
  return {
    id: row.id,
    name: row.name,
    initials: row.initials,
    email: row.email,
    phone: row.phone,
    city: row.city,
    totalOrders: row.totalOrders,
    lifetimeSpend: row.lifetimeSpend,
    lastOrderDate: row.lastOrderDate,
    tier: row.tier as Customer['tier'],
    favoriteItem: row.favoriteItem,
  };
}

function mapDriverRouteRow(row: typeof driverRoutes.$inferSelect): DriverRoute {
  return {
    id: row.id,
    driverName: row.driverName,
    vehicle: row.vehicle,
    stopsRemaining: row.stopsRemaining,
    etaMinutes: row.etaMinutes,
    zone: row.zone,
    orderId: row.orderId,
    onTimeRate: row.onTimeRate,
  };
}

export function buildTimelineForStatus(
  timeline: TimelineEvent[],
  nextStatus: OrderStatus
): TimelineEvent[] {
  const base = timeline.map((t) => ({ ...t }));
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
      if (idx === 2) {
        return {
          ...t,
          title: 'Baking In Progress',
          timestamp: 'Confirmed · Active on Deck',
          description:
            'Currently in the tiered cooling phase. Decoration scheduled for tomorrow.',
          completed: false,
          active: true,
        };
      }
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
    if (idx === 2) {
      return {
        ...t,
        title: 'Order Declined',
        timestamp: 'Customer Notified',
        description: 'Removed from active production schedule.',
        completed: false,
        active: false,
      };
    }
    return { ...t, completed: false, active: false };
  });
}

export async function createOrderRecord(input: {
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
}): Promise<Order> {
  try {
    const existingCountRow = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders);
    const numericSuffix = 9045 + (existingCountRow[0]?.count ?? 0);
    const id = input.id?.trim() || `#SC-${numericSuffix}`;
    const initials =
      input.customerName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'GC';
    const total = Number((input.quantity * input.unitPrice).toFixed(2));
    const summaryItem =
      input.quantity > 1
        ? `${input.itemName} (x${input.quantity})`
        : input.itemName;

    const emailLower = (input.customerEmail || 'client@sonalicakes.com')
      .trim()
      .toLowerCase();
    const matchedCustomers = await db
      .select()
      .from(customers)
      .where(sql`lower(${customers.email}) = ${emailLower}`)
      .limit(1);

    const items: OrderItem[] = [
      {
        id: `item-${Date.now()}-1`,
        name: input.itemName,
        description:
          input.itemDescription || 'Artisanal signature preparation',
        quantity: input.quantity,
        price: input.unitPrice,
        image: input.image || IMAGES.roseLychee,
        tags: ['New Order'],
      },
    ];

    const timeline: TimelineEvent[] = [
      {
        id: 't1',
        title: 'Order Received',
        timestamp: 'Just now',
        description: 'Received via boutique portal.',
        completed: true,
      },
      {
        id: 't2',
        title: 'Ingredients Sourced',
        timestamp: 'Queued',
        description: 'Awaiting pantry allocation.',
        completed: false,
        active: true,
      },
      {
        id: 't3',
        title: 'Baking In Progress',
        timestamp: 'Scheduled',
        description: 'Oven slot pending confirmation.',
        completed: false,
      },
      {
        id: 't4',
        title: 'Scheduled for Delivery',
        timestamp: input.scheduledDelivery || 'Oct 26, 2024',
        description: 'Chilled courier delivery.',
        completed: false,
      },
    ];

    const inserted = await db
      .insert(orders)
      .values({
        id,
        customerId: matchedCustomers[0]?.id ?? null,
        customerName: input.customerName.trim(),
        customerInitials: initials,
        customerEmail: input.customerEmail.trim() || 'client@sonalicakes.com',
        customerPhone: input.customerPhone.trim() || '+1 (555) 201-9988',
        collectionTitle: input.itemName,
        summaryItem,
        dateDisplay: 'Just now',
        scheduledDelivery: input.scheduledDelivery || 'Oct 26, 2024',
        deliveryVenue: input.deliveryVenue.trim() || 'Private Residence',
        deliveryAddress:
          input.deliveryAddress.trim() ||
          '410 Lafayette St, New York, NY 10003',
        distanceMiles: 4.5,
        routeLabel: 'ATELIER DIRECT',
        total,
        status: 'pending',
        internalNote: 'Newly received order awaiting kitchen confirmation.',
        isPriority: Boolean(input.isPriority),
        items,
        timeline,
      })
      .returning();

    return mapOrderRow(inserted[0]);
  } catch (error) {
    throw sanitizeDbError('Failed to create order', error);
  }
}

export async function simulateOrderFromDatabase(): Promise<Order> {
  try {
    const [customerRows, productRows, existingOrdersCount] = await Promise.all([
      db.select().from(customers).orderBy(asc(customers.id)),
      db.select().from(products).orderBy(desc(products.soldThisWeek)),
      db.select({ count: sql<number>`count(*)::int` }).from(orders),
    ]);

    const orderIdx = existingOrdersCount[0]?.count ?? 0;
    const customer = customerRows[orderIdx % Math.max(customerRows.length, 1)];
    const product = productRows[orderIdx % Math.max(productRows.length, 1)];

    return await createOrderRecord({
      id: `#SC-${9045 + orderIdx}`,
      customerName: customer?.name ?? 'Boutique Guest',
      customerEmail: customer?.email ?? 'guest@sonalicakes.com',
      customerPhone: customer?.phone ?? '+1 (555) 204-8821',
      itemName: product?.name ?? 'Rose Lychee Bloom',
      itemDescription: product?.subtitle ?? 'Artisanal Signature Series',
      quantity: 1,
      unitPrice: product?.price ?? 95,
      deliveryVenue: `${customer?.city ?? 'Manhattan'} Private Delivery`,
      deliveryAddress: `${customer?.city ?? 'New York, NY'}`,
      scheduledDelivery: 'Today · 04:30 PM',
      image: product?.image ?? IMAGES.roseLychee,
      isPriority: (product?.price ?? 0) >= 85,
    });
  } catch (error) {
    throw sanitizeDbError('Failed to create live sample order', error);
  }
}

export async function updateOrderStatusRecord(
  id: string,
  nextStatus: OrderStatus
): Promise<Order | null> {
  try {
    const existing = await db
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);

    if (existing.length === 0) return null;

    const current = existing[0];
    const nextTimeline = buildTimelineForStatus(
      (current.timeline ?? []) as TimelineEvent[],
      nextStatus
    );
    const nextPriority =
      current.isPriority && nextStatus !== 'pending' ? false : current.isPriority;

    const updated = await db
      .update(orders)
      .set({
        status: nextStatus,
        timeline: nextTimeline,
        isPriority: nextPriority,
      })
      .where(eq(orders.id, id))
      .returning();

    return updated[0] ? mapOrderRow(updated[0]) : null;
  } catch (error) {
    throw sanitizeDbError('Failed to update order status', error);
  }
}

export async function updateOrderNoteRecord(
  id: string,
  note: string
): Promise<Order | null> {
  try {
    const updated = await db
      .update(orders)
      .set({ internalNote: note })
      .where(eq(orders.id, id))
      .returning();

    return updated[0] ? mapOrderRow(updated[0]) : null;
  } catch (error) {
    throw sanitizeDbError('Failed to save order note', error);
  }
}

export async function updateBakersNoteRecord(
  uid: string,
  bakersNote: string
) {
  try {
    const updated = await db
      .insert(studioSettings)
      .values({
        id: 1,
        bakersNote,
        dailyOvenCap: 36,
        updatedByUid: uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: studioSettings.id,
        set: {
          bakersNote,
          updatedByUid: uid,
          updatedAt: new Date(),
        },
      })
      .returning();

    return updated[0];
  } catch (error) {
    throw sanitizeDbError("Failed to update baker's note", error);
  }
}

export async function createProductRecord(input: {
  name: string;
  subtitle: string;
  sku: string;
  category: ProductCategory;
  price: number;
  stock: number;
}): Promise<Product> {
  try {
    const id = `prod-${Date.now()}`;
    const inserted = await db
      .insert(products)
      .values({
        id,
        name: input.name,
        subtitle: input.subtitle || 'Artisanal Creation',
        sku: input.sku || `SC-${Math.floor(100 + Math.random() * 900)}`,
        category: input.category,
        price: input.price,
        stock: input.stock,
        maxStock: Math.max(input.stock, 20),
        soldThisWeek: 0,
        image:
          input.category === 'Bouquets'
            ? IMAGES.midnightPeonies
            : IMAGES.roseLychee,
      })
      .returning();

    return mapProductRow(inserted[0]);
  } catch (error) {
    throw sanitizeDbError('Failed to create product', error);
  }
}

export async function updateProductRecord(
  id: string,
  patch: Partial<{
    name: string;
    subtitle: string;
    sku: string;
    category: ProductCategory;
    price: number;
    stock: number;
    stockDelta: number;
  }>
): Promise<Product | null> {
  try {
    const existing = await db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);

    if (existing.length === 0) return null;
    const current = existing[0];

    let nextStock = current.stock;
    if (typeof patch.stockDelta === 'number') {
      nextStock = Math.max(
        0,
        Math.min(current.maxStock + 20, current.stock + patch.stockDelta)
      );
    } else if (typeof patch.stock === 'number') {
      nextStock = Math.max(0, patch.stock);
    }

    const updated = await db
      .update(products)
      .set({
        name: patch.name ?? current.name,
        subtitle: patch.subtitle ?? current.subtitle,
        sku: patch.sku ?? current.sku,
        category: patch.category ?? current.category,
        price: patch.price ?? current.price,
        stock: nextStock,
        maxStock: Math.max(current.maxStock, nextStock),
      })
      .where(eq(products.id, id))
      .returning();

    return updated[0] ? mapProductRow(updated[0]) : null;
  } catch (error) {
    throw sanitizeDbError('Failed to update product', error);
  }
}

export async function deleteProductRecord(id: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning({ id: products.id });
    return deleted.length > 0;
  } catch (error) {
    throw sanitizeDbError('Failed to delete product', error);
  }
}

export async function updateUserPreferencesRecord(
  uid: string,
  patch: Partial<{
    displayName: string;
    role: string;
    email: string;
    themeMode: ThemeMode;
    liveOrderAlertsEnabled: boolean;
    dailyOvenCap: number;
  }>
) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length === 0) {
      throw new Error('Authenticated user record not found.');
    }

    const current = existing[0];
    const updatedUser = await db
      .update(users)
      .set({
        displayName: patch.displayName ?? current.displayName,
        role: patch.role ?? current.role,
        email: patch.email ?? current.email,
        themeMode: patch.themeMode ?? current.themeMode,
        liveOrderAlerts:
          patch.liveOrderAlertsEnabled ?? current.liveOrderAlerts,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();

    if (typeof patch.dailyOvenCap === 'number') {
      await db
        .update(studioSettings)
        .set({
          dailyOvenCap: patch.dailyOvenCap,
          updatedByUid: uid,
          updatedAt: new Date(),
        })
        .where(eq(studioSettings.id, 1));
    }

    return updatedUser[0];
  } catch (error) {
    throw sanitizeDbError('Failed to update user preferences', error);
  }
}
