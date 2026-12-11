import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createOrderRecord,
  createProductRecord,
  deleteProductRecord,
  getBootstrapData,
  getDashboardData,
  getReportsData,
  simulateOrderFromDatabase,
  updateBakersNoteRecord,
  updateOrderNoteRecord,
  updateOrderStatusRecord,
  updateProductRecord,
  updateUserPreferencesRecord,
} from './src/db/queries.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import type { OrderStatus, ProductCategory, ThemeMode } from './src/types/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const VALID_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'pending',
  'baking',
  'out_for_delivery',
  'completed',
  'rejected',
]);

const VALID_CATEGORIES: ReadonlySet<ProductCategory> = new Set([
  'Cakes',
  'Bouquets',
]);

function handleRouteError(res: express.Response, context: string, error: unknown) {
  console.error(`${context}:`, error);
  const message =
    error instanceof Error
      ? error.message
      : 'An unexpected server error occurred.';
  res.status(500).json({ error: message });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Bootstrap studio workspace (authenticates via Firebase ID token, upserts user, returns Cloud SQL state)
  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? 'admin@sonalicakes.com';
      const displayName =
        typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const photoURL =
        typeof req.user!.picture === 'string' ? req.user!.picture : undefined;

      const data = await getBootstrapData(uid, email, displayName, photoURL);
      res.json(data);
    } catch (error) {
      handleRouteError(res, 'Failed to load bootstrap workspace', error);
    }
  });

  // Live Dashboard API (all KPIs, popular treats, recent orders, and Order Flow chart from PostgreSQL)
  app.get('/api/dashboard', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const data = await getDashboardData();
      res.json(data);
    } catch (error) {
      handleRouteError(res, 'Failed to load dashboard data', error);
    }
  });

  // Live Reports API (monthly revenue, baking windows, category mix, courier SLA from PostgreSQL)
  app.get('/api/reports', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const data = await getReportsData();
      res.json(data);
    } catch (error) {
      handleRouteError(res, 'Failed to load reports data', error);
    }
  });

  // Update authenticated chef profile & preferences
  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const patch: Parameters<typeof updateUserPreferencesRecord>[1] = {};
      if (typeof body.name === 'string' && body.name.trim()) {
        patch.displayName = body.name.trim().slice(0, 120);
      }
      if (typeof body.role === 'string' && body.role.trim()) {
        patch.role = body.role.trim().slice(0, 120);
      }
      if (body.themeMode === 'light' || body.themeMode === 'dark') {
        patch.themeMode = body.themeMode as ThemeMode;
      }
      if (typeof body.liveOrderAlertsEnabled === 'boolean') {
        patch.liveOrderAlertsEnabled = body.liveOrderAlertsEnabled;
      }
      if (
        typeof body.dailyOvenCap === 'number' &&
        Number.isFinite(body.dailyOvenCap)
      ) {
        patch.dailyOvenCap = Math.min(
          200,
          Math.max(10, Math.round(body.dailyOvenCap))
        );
      }

      const updated = await updateUserPreferencesRecord(uid, patch);
      res.json({
        user: {
          uid: updated.uid,
          name: updated.displayName,
          role: updated.role,
          email: updated.email,
          avatar: updated.avatar,
          themeMode: updated.themeMode,
          liveOrderAlertsEnabled: updated.liveOrderAlerts,
        },
      });
    } catch (error) {
      handleRouteError(res, 'Failed to update profile', error);
    }
  });

  // Update shared Baker's Note
  app.patch(
    '/api/studio/bakers-note',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        if (typeof body.bakersNote !== 'string') {
          res.status(400).json({ error: 'bakersNote must be a string.' });
          return;
        }
        const updated = await updateBakersNoteRecord(
          req.user!.uid,
          body.bakersNote.trim().slice(0, 1200)
        );
        res.json({ bakersNote: updated.bakersNote });
      } catch (error) {
        handleRouteError(res, "Failed to save baker's note", error);
      }
    }
  );

  // Create Order
  app.post('/api/orders', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.customerName !== 'string' || !body.customerName.trim()) {
        res.status(400).json({ error: 'Customer name is required.' });
        return;
      }
      if (typeof body.itemName !== 'string' || !body.itemName.trim()) {
        res.status(400).json({ error: 'Item name is required.' });
        return;
      }
      const quantity =
        typeof body.quantity === 'number' && Number.isFinite(body.quantity)
          ? Math.min(100, Math.max(1, Math.floor(body.quantity)))
          : 1;
      const unitPrice =
        typeof body.unitPrice === 'number' && Number.isFinite(body.unitPrice)
          ? Math.min(50000, Math.max(1, body.unitPrice))
          : 65;

      const order = await createOrderRecord({
        id: typeof body.id === 'string' ? body.id.trim().slice(0, 24) : undefined,
        customerName: body.customerName.trim().slice(0, 120),
        customerEmail:
          typeof body.customerEmail === 'string'
            ? body.customerEmail.trim().slice(0, 160)
            : '',
        customerPhone:
          typeof body.customerPhone === 'string'
            ? body.customerPhone.trim().slice(0, 40)
            : '',
        itemName: body.itemName.trim().slice(0, 160),
        itemDescription:
          typeof body.itemDescription === 'string'
            ? body.itemDescription.trim().slice(0, 280)
            : '',
        quantity,
        unitPrice,
        deliveryVenue:
          typeof body.deliveryVenue === 'string'
            ? body.deliveryVenue.trim().slice(0, 160)
            : '',
        deliveryAddress:
          typeof body.deliveryAddress === 'string'
            ? body.deliveryAddress.trim().slice(0, 240)
            : '',
        scheduledDelivery:
          typeof body.scheduledDelivery === 'string'
            ? body.scheduledDelivery.trim().slice(0, 80)
            : 'Oct 27, 2024',
        image:
          typeof body.image === 'string' &&
          body.image.startsWith('https://')
            ? body.image
            : undefined,
        isPriority: Boolean(body.isPriority),
      });

      res.status(201).json({ order });
    } catch (error) {
      handleRouteError(res, 'Failed to create order', error);
    }
  });

  // Simulate Incoming Order directly from PostgreSQL customers & products
  app.post(
    '/api/orders/simulate',
    requireAuth,
    async (_req: AuthRequest, res) => {
      try {
        const order = await simulateOrderFromDatabase();
        res.status(201).json({ order });
      } catch (error) {
        handleRouteError(res, 'Failed to simulate incoming order', error);
      }
    }
  );

  // Update Order Status
  app.patch(
    '/api/orders/:id/status',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const orderId = decodeURIComponent(String(req.params.id ?? ''));
        const body = (req.body ?? {}) as Record<string, unknown>;
        const status = body.status as OrderStatus;

        if (!VALID_STATUSES.has(status)) {
          res.status(400).json({ error: 'Invalid order status.' });
          return;
        }

        const updated = await updateOrderStatusRecord(orderId, status);
        if (!updated) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        res.json({ order: updated });
      } catch (error) {
        handleRouteError(res, 'Failed to update order status', error);
      }
    }
  );

  // Update Order Internal Note
  app.patch(
    '/api/orders/:id/note',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const orderId = decodeURIComponent(String(req.params.id ?? ''));
        const body = (req.body ?? {}) as Record<string, unknown>;
        if (typeof body.note !== 'string') {
          res.status(400).json({ error: 'note must be a string.' });
          return;
        }

        const updated = await updateOrderNoteRecord(
          orderId,
          body.note.trim().slice(0, 1200)
        );
        if (!updated) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        res.json({ order: updated });
      } catch (error) {
        handleRouteError(res, 'Failed to update order note', error);
      }
    }
  );

  // Create Product
  app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.name !== 'string' || !body.name.trim()) {
        res.status(400).json({ error: 'Product name is required.' });
        return;
      }
      const category = VALID_CATEGORIES.has(body.category as ProductCategory)
        ? (body.category as ProductCategory)
        : 'Cakes';
      const price =
        typeof body.price === 'number' && Number.isFinite(body.price)
          ? Math.min(25000, Math.max(1, body.price))
          : 65;
      const stock =
        typeof body.stock === 'number' && Number.isFinite(body.stock)
          ? Math.min(500, Math.max(0, Math.floor(body.stock)))
          : 10;

      const product = await createProductRecord({
        name: body.name.trim().slice(0, 140),
        subtitle:
          typeof body.subtitle === 'string'
            ? body.subtitle.trim().slice(0, 140)
            : 'Artisanal Creation',
        sku:
          typeof body.sku === 'string'
            ? body.sku.trim().slice(0, 40)
            : `CK-${Math.floor(100 + Math.random() * 900)}`,
        category,
        price,
        stock,
      });

      res.status(201).json({ product });
    } catch (error) {
      handleRouteError(res, 'Failed to create product', error);
    }
  });

  // Update Product or Adjust Stock
  app.patch('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = decodeURIComponent(String(req.params.id ?? ''));
      const body = (req.body ?? {}) as Record<string, unknown>;

      const patch: Parameters<typeof updateProductRecord>[1] = {};
      if (typeof body.name === 'string' && body.name.trim()) {
        patch.name = body.name.trim().slice(0, 140);
      }
      if (typeof body.subtitle === 'string') {
        patch.subtitle = body.subtitle.trim().slice(0, 140);
      }
      if (typeof body.sku === 'string' && body.sku.trim()) {
        patch.sku = body.sku.trim().slice(0, 40);
      }
      if (VALID_CATEGORIES.has(body.category as ProductCategory)) {
        patch.category = body.category as ProductCategory;
      }
      if (typeof body.price === 'number' && Number.isFinite(body.price)) {
        patch.price = Math.min(25000, Math.max(1, body.price));
      }
      if (typeof body.stock === 'number' && Number.isFinite(body.stock)) {
        patch.stock = Math.min(500, Math.max(0, Math.floor(body.stock)));
      }
      if (
        typeof body.stockDelta === 'number' &&
        Number.isFinite(body.stockDelta)
      ) {
        patch.stockDelta = Math.trunc(body.stockDelta);
      }

      const product = await updateProductRecord(id, patch);
      if (!product) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ product });
    } catch (error) {
      handleRouteError(res, 'Failed to update product', error);
    }
  });

  // Delete Product
  app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = decodeURIComponent(String(req.params.id ?? ''));
      const deleted = await deleteProductRecord(id);
      if (!deleted) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, 'Failed to delete product', error);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sonali Cakes server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
