import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { cacheGet, cacheSet } from './_lib/redis.js';
import type {
  ShopifyInventorySummary,
  ShopifyLowStockProduct,
  ShopifyOrder,
  ShopifyResponse,
} from './_lib/types.js';

const SHOPIFY_API_VERSION = '2026-10';
const LOW_STOCK_THRESHOLD = 5;
const MAX_ORDER_PAGES = 5;
const MAX_PRODUCT_PAGES = 12;
const PAGINATION_TIME_BUDGET_MS = 6500;
const DASHBOARD_CACHE_TTL_SEC = 120;

async function extractShopifyError(res: Response): Promise<string> {
  const raw = (await res.text().catch(() => '')).trim();
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      error_description?: string;
      errors?: string | Record<string, unknown>;
    };
    if (parsed.error_description) {
      return parsed.error
        ? `${parsed.error}: ${parsed.error_description}`
        : parsed.error_description;
    }
    if (typeof parsed.errors === 'string') return parsed.errors;
    if (parsed.errors && typeof parsed.errors === 'object') return JSON.stringify(parsed.errors);
    if (parsed.error) return parsed.error;
  } catch {
    // Non-JSON error body (e.g. HTML response)
  }
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
}

function parseNextPageLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  for (const segment of linkHeader.split(',')) {
    const match = segment.match(/<([^>]+)>\s*;\s*rel="?next"?/i);
    if (match?.[1]) return match[1];
  }
  return null;
}

async function resolveShopifyAccessToken(
  storeDomain: string,
  options: { bypassCache?: boolean } = {}
): Promise<{ token: string; isOAuth: boolean } | null> {
  // 1. Legacy static token (si une app legacy existe déjà)
  const staticToken = process.env.SHOPIFY_ADMIN_TOKEN?.trim();
  if (staticToken) {
    return { token: staticToken, isOAuth: false };
  }

  // 2. Nouveau flux Shopify Dev Dashboard (Client Credentials Grant)
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }

  const cacheKey = `bp:shopify:access-token:${storeDomain}:${clientId.slice(0, 8)}`;
  if (!options.bypassCache) {
    const cached = await cacheGet<string>(cacheKey);
    if (cached.data) {
      return { token: cached.data, isOAuth: true };
    }
  }

  const tokenRes = await fetch(`https://${storeDomain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  });

  if (!tokenRes.ok) {
    const detail = await extractShopifyError(tokenRes);
    throw new Error(`Shopify OAuth HTTP ${tokenRes.status}${detail ? ` — ${detail}` : ''}`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenData.access_token) {
    throw new Error('Shopify OAuth : access_token absent de la réponse');
  }

  // Cache slightly shorter than expires_in (24h -> 23h)
  const ttlSec = Math.max(300, (tokenData.expires_in ?? 86400) - 3600);
  await cacheSet(cacheKey, tokenData.access_token, ttlSec);
  return { token: tokenData.access_token, isOAuth: true };
}

function buildDemoData(storeDomain: string, error?: string): ShopifyResponse {
  const now = Date.now();
  const recentOrders: ShopifyOrder[] = [
    {
      id: 'demo-1',
      name: '#1048',
      createdAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
      customer: 'Claire M.',
      total: 485,
      currency: 'USD',
      financialStatus: 'paid',
    },
    {
      id: 'demo-2',
      name: '#1047',
      createdAt: new Date(now - 1000 * 60 * 60 * 19).toISOString(),
      customer: 'Robert H.',
      total: 312,
      currency: 'USD',
      financialStatus: 'paid',
    },
    {
      id: 'demo-3',
      name: '#1046',
      createdAt: new Date(now - 1000 * 60 * 60 * 44).toISOString(),
      customer: 'Sophie D.',
      total: 690,
      currency: 'USD',
      financialStatus: 'paid',
    },
    {
      id: 'demo-4',
      name: '#1045',
      createdAt: new Date(now - 1000 * 60 * 60 * 70).toISOString(),
      customer: 'Michael K.',
      total: 245,
      currency: 'USD',
      financialStatus: 'paid',
    },
    {
      id: 'demo-5',
      name: '#1044',
      createdAt: new Date(now - 1000 * 60 * 60 * 98).toISOString(),
      customer: 'Elena R.',
      total: 520,
      currency: 'USD',
      financialStatus: 'pending',
    },
  ];

  const lowStockProducts: ShopifyLowStockProduct[] = [
    {
      id: 'low-3',
      productId: '1003',
      variantId: '2003',
      title: 'Meursault Domaine Roulot 2021',
      variantTitle: '750 ml',
      sku: 'BP-MRS-2021',
      vendor: 'Domaine Roulot',
      productType: 'White Wine · Burgundy',
      price: 295,
      inventoryQuantity: 1,
      inventoryPolicy: 'deny',
      sold30d: 4,
      revenue30d: 1180,
      lastSoldAt: new Date(now - 1000 * 60 * 60 * 18).toISOString(),
      estimatedDaysLeft: 8,
      updatedAt: new Date(now - 1000 * 60 * 60 * 18).toISOString(),
      adminUrl: `https://${storeDomain}/admin/products/1003`,
    },
    {
      id: 'low-1',
      productId: '1001',
      variantId: '2001',
      title: 'Châteauneuf-du-Pape Vieux Télégraphe 2020',
      variantTitle: '750 ml',
      sku: 'BP-CDP-2020',
      vendor: 'Domaine du Vieux Télégraphe',
      productType: 'Red Wine · Rhône',
      price: 118,
      inventoryQuantity: 2,
      inventoryPolicy: 'deny',
      sold30d: 5,
      revenue30d: 590,
      lastSoldAt: new Date(now - 1000 * 60 * 60 * 52).toISOString(),
      estimatedDaysLeft: 12,
      updatedAt: new Date(now - 1000 * 60 * 60 * 52).toISOString(),
      adminUrl: `https://${storeDomain}/admin/products/1001`,
    },
    {
      id: 'low-2',
      productId: '1002',
      variantId: '2002',
      title: 'Bandol Domaine Tempier Rosé 2023',
      variantTitle: 'Magnum 1.5L',
      sku: 'BP-TMP-23M',
      vendor: 'Domaine Tempier',
      productType: 'Rosé · Provence',
      price: 145,
      inventoryQuantity: 3,
      inventoryPolicy: 'deny',
      sold30d: 3,
      revenue30d: 435,
      lastSoldAt: new Date(now - 1000 * 60 * 60 * 96).toISOString(),
      estimatedDaysLeft: 30,
      updatedAt: new Date(now - 1000 * 60 * 60 * 96).toISOString(),
      adminUrl: `https://${storeDomain}/admin/products/1002`,
    },
    {
      id: 'low-4',
      productId: '1004',
      variantId: '2004',
      title: 'Côte-Rôtie Domaine Jamet 2019',
      variantTitle: '750 ml',
      sku: 'BP-JMT-2019',
      vendor: 'Domaine Jamet',
      productType: 'Red Wine · Rhône',
      price: 265,
      inventoryQuantity: 4,
      inventoryPolicy: 'deny',
      sold30d: 0,
      revenue30d: 0,
      lastSoldAt: null,
      estimatedDaysLeft: null,
      updatedAt: new Date(now - 1000 * 60 * 60 * 24 * 9).toISOString(),
      adminUrl: `https://${storeDomain}/admin/products/1004`,
    },
    {
      id: 'low-5',
      productId: '1005',
      variantId: '2005',
      title: 'Sancerre Alphonse Mellot Génération XIX 2021',
      variantTitle: '750 ml',
      sku: 'BP-MLT-2021',
      vendor: 'Alphonse Mellot',
      productType: 'White Wine · Loire',
      price: 98,
      inventoryQuantity: 0,
      inventoryPolicy: 'deny',
      sold30d: 6,
      revenue30d: 588,
      lastSoldAt: new Date(now - 1000 * 60 * 60 * 28).toISOString(),
      estimatedDaysLeft: null,
      updatedAt: new Date(now - 1000 * 60 * 60 * 28).toISOString(),
      adminUrl: `https://${storeDomain}/admin/products/1005`,
    },
  ];

  const inventorySummary: ShopifyInventorySummary = {
    threshold: LOW_STOCK_THRESHOLD,
    totalActiveProducts: 420,
    totalTrackedVariants: 420,
    criticalCount: 2,
    warningCount: 2,
    lowStockCount: 4,
    outOfStockCount: 1,
    sellingAtRiskCount: 4,
    lowStockRetailValue: 2026,
    catalogTruncated: false,
    adminInventoryUrl: `https://${storeDomain}/admin/products/inventory`,
  };

  return {
    configured: false,
    storeDomain,
    revenue30d: 14820,
    currency: 'USD',
    orderCount30d: 38,
    averageOrderValue: 390,
    recentOrders,
    lowStockProducts,
    inventorySummary,
    error,
  };
}

interface RawOrderLineItem {
  product_id?: number | null;
  variant_id?: number | null;
  quantity?: number;
  price?: string;
}

interface RawOrder {
  id: number;
  name: string;
  created_at: string;
  total_price: string;
  currency: string;
  financial_status: string;
  cancelled_at?: string | null;
  customer?: { first_name?: string; last_name?: string } | null;
  line_items?: RawOrderLineItem[];
}

interface RawVariant {
  id: number;
  title: string;
  sku: string | null;
  price?: string | null;
  inventory_quantity?: number | null;
  inventory_management?: string | null;
  inventory_policy?: string | null;
  updated_at?: string | null;
}

interface RawProduct {
  id: number;
  title: string;
  vendor?: string | null;
  product_type?: string | null;
  status?: string | null;
  handle?: string | null;
  updated_at?: string | null;
  variants?: RawVariant[];
}

interface SalesAggregate {
  sold30d: number;
  revenue30d: number;
  lastSoldAt: string | null;
}

function recordSale(
  map: Map<string, SalesAggregate>,
  key: string,
  qty: number,
  revenue: number,
  createdAt: string
) {
  const existing = map.get(key);
  if (!existing) {
    map.set(key, { sold30d: qty, revenue30d: revenue, lastSoldAt: createdAt });
    return;
  }
  existing.sold30d += qty;
  existing.revenue30d += revenue;
  if (!existing.lastSoldAt || createdAt > existing.lastSoldAt) {
    existing.lastSoldAt = createdAt;
  }
}

function parseTimestamp(iso: string | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function sortInStockLow(a: ShopifyLowStockProduct, b: ShopifyLowStockProduct): number {
  const aSelling = a.sold30d > 0 ? 1 : 0;
  const bSelling = b.sold30d > 0 ? 1 : 0;
  if (aSelling !== bSelling) return bSelling - aSelling;

  if (aSelling && bSelling) {
    const aDays = a.estimatedDaysLeft ?? Number.MAX_SAFE_INTEGER;
    const bDays = b.estimatedDaysLeft ?? Number.MAX_SAFE_INTEGER;
    if (aDays !== bDays) return aDays - bDays;
    if (a.sold30d !== b.sold30d) return b.sold30d - a.sold30d;
  }

  if (a.inventoryQuantity !== b.inventoryQuantity) {
    return a.inventoryQuantity - b.inventoryQuantity;
  }

  const aPrice = a.price ?? 0;
  const bPrice = b.price ?? 0;
  if (aPrice !== bPrice) return bPrice - aPrice;

  return parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
}

function sortOutOfStock(a: ShopifyLowStockProduct, b: ShopifyLowStockProduct): number {
  const aSelling = a.sold30d > 0 ? 1 : 0;
  const bSelling = b.sold30d > 0 ? 1 : 0;
  if (aSelling !== bSelling) return bSelling - aSelling;
  if (a.sold30d !== b.sold30d) return b.sold30d - a.sold30d;

  const updatedDiff = parseTimestamp(b.updatedAt) - parseTimestamp(a.updatedAt);
  if (updatedDiff !== 0) return updatedDiff;

  return (b.price ?? 0) - (a.price ?? 0);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const storeDomain = (process.env.SHOPIFY_STORE_DOMAIN?.trim() || 'bleuprovencefinewines.com')
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');

  const hasCredentials = Boolean(
    process.env.SHOPIFY_ADMIN_TOKEN?.trim() ||
      (process.env.SHOPIFY_CLIENT_ID?.trim() && process.env.SHOPIFY_CLIENT_SECRET?.trim())
  );

  if (!hasCredentials) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(storeDomain));
  }

  const bypassCache = req.query.refresh === '1';
  const dashboardCacheKey = `bp:shopify:dashboard:v2:${storeDomain}`;
  if (!bypassCache) {
    const cached = await cacheGet<ShopifyResponse>(dashboardCacheKey);
    if (cached.data && cached.data.configured) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(cached.data);
    }
  }

  try {
    let auth = await resolveShopifyAccessToken(storeDomain);
    if (!auth) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(buildDemoData(storeDomain));
    }

    const since = new Date();
    since.setDate(since.getDate() - 30);
    const ordersUrl =
      `https://${storeDomain}/admin/api/${SHOPIFY_API_VERSION}/orders.json` +
      `?status=any&limit=250&created_at_min=${encodeURIComponent(since.toISOString())}` +
      `&fields=id,name,created_at,total_price,currency,financial_status,cancelled_at,customer,line_items`;
    const productsUrl =
      `https://${storeDomain}/admin/api/${SHOPIFY_API_VERSION}/products.json` +
      `?status=active&limit=250&fields=id,title,vendor,product_type,status,handle,updated_at,variants`;

    const buildHeaders = (token: string) => ({
      'X-Shopify-Access-Token': token,
      Accept: 'application/json',
    });

    const fetchFirstPages = (token: string) => {
      const headers = buildHeaders(token);
      return Promise.all([fetch(ordersUrl, { headers }), fetch(productsUrl, { headers })]);
    };

    const deadlineMs = Date.now() + PAGINATION_TIME_BUDGET_MS;
    let [ordersRes, productsRes] = await fetchFirstPages(auth.token);

    if (ordersRes.status === 401 && auth.isOAuth) {
      auth = await resolveShopifyAccessToken(storeDomain, { bypassCache: true });
      if (auth) {
        [ordersRes, productsRes] = await fetchFirstPages(auth.token);
      }
    }

    if (!ordersRes.ok) {
      const detail = await extractShopifyError(ordersRes);
      throw new Error(`Shopify Orders HTTP ${ordersRes.status}${detail ? ` — ${detail}` : ''}`);
    }

    const headers = buildHeaders(auth!.token);

    // 1. Collect 30-day orders (follow Link pagination up to MAX_ORDER_PAGES)
    const firstOrdersJson = (await ordersRes.json()) as { orders?: RawOrder[] };
    const orders: RawOrder[] = [...(firstOrdersJson.orders ?? [])];
    let nextOrdersUrl = parseNextPageLink(ordersRes.headers.get('link'));

    const paginateOrders = async () => {
      let page = 1;
      while (nextOrdersUrl && page < MAX_ORDER_PAGES && Date.now() < deadlineMs) {
        const nextRes = await fetch(nextOrdersUrl, { headers });
        if (!nextRes.ok) break;
        const nextJson = (await nextRes.json()) as { orders?: RawOrder[] };
        orders.push(...(nextJson.orders ?? []));
        nextOrdersUrl = parseNextPageLink(nextRes.headers.get('link'));
        page += 1;
      }
    };

    // 2. Collect active products (follow Link pagination up to MAX_PRODUCT_PAGES)
    const products: RawProduct[] = [];
    let catalogTruncated = false;

    const paginateProducts = async () => {
      if (!productsRes.ok) return;
      const firstProductsJson = (await productsRes.json()) as { products?: RawProduct[] };
      products.push(...(firstProductsJson.products ?? []));
      let nextProductsUrl = parseNextPageLink(productsRes.headers.get('link'));
      let page = 1;

      while (nextProductsUrl && page < MAX_PRODUCT_PAGES && Date.now() < deadlineMs) {
        const nextRes = await fetch(nextProductsUrl, { headers });
        if (!nextRes.ok) {
          catalogTruncated = true;
          break;
        }
        const nextJson = (await nextRes.json()) as { products?: RawProduct[] };
        products.push(...(nextJson.products ?? []));
        nextProductsUrl = parseNextPageLink(nextRes.headers.get('link'));
        page += 1;
      }

      if (nextProductsUrl) {
        catalogTruncated = true;
      }
    };

    await Promise.all([paginateOrders(), paginateProducts()]);

    // Compute 30-day revenue, counts & per-variant sales velocity
    const revenue30d = orders.reduce((sum, o) => sum + Number.parseFloat(o.total_price || '0'), 0);
    const currency = orders[0]?.currency ?? 'USD';
    const orderCount30d = orders.length;
    const averageOrderValue = orderCount30d > 0 ? revenue30d / orderCount30d : 0;

    const salesByVariantId = new Map<string, SalesAggregate>();
    const salesByProductId = new Map<string, SalesAggregate>();

    for (const order of orders) {
      if (order.cancelled_at) continue;
      for (const line of order.line_items ?? []) {
        const qty = Number(line.quantity) || 0;
        if (qty <= 0) continue;
        const unitPrice = Number.parseFloat(line.price || '0') || 0;
        const lineRevenue = qty * unitPrice;
        if (line.variant_id != null) {
          recordSale(salesByVariantId, String(line.variant_id), qty, lineRevenue, order.created_at);
        }
        if (line.product_id != null) {
          recordSale(salesByProductId, String(line.product_id), qty, lineRevenue, order.created_at);
        }
      }
    }

    const recentOrders: ShopifyOrder[] = orders.slice(0, 5).map((o) => {
      const first = o.customer?.first_name ?? '';
      const lastInitial = o.customer?.last_name ? `${o.customer.last_name[0]}.` : '';
      return {
        id: String(o.id),
        name: o.name,
        createdAt: o.created_at,
        customer: `${first} ${lastInitial}`.trim() || 'Client invité',
        total: Number.parseFloat(o.total_price || '0'),
        currency: o.currency || currency,
        financialStatus: o.financial_status,
      };
    });

    // Analyze active catalog inventory
    const inStockLow: ShopifyLowStockProduct[] = [];
    const outOfStock: ShopifyLowStockProduct[] = [];
    let totalTrackedVariants = 0;
    let criticalCount = 0;
    let warningCount = 0;
    let outOfStockCount = 0;
    let sellingAtRiskCount = 0;
    let lowStockRetailValue = 0;

    for (const product of products) {
      const variants = product.variants ?? [];
      const singleVariant = variants.length === 1;
      for (const variant of variants) {
        if (typeof variant.inventory_quantity !== 'number') continue;
        // Skip variants whose inventory is not tracked in Shopify
        if (variant.inventory_management === null) continue;

        totalTrackedVariants += 1;
        const qty = variant.inventory_quantity;
        if (qty > LOW_STOCK_THRESHOLD) continue;

        const parsedPrice =
          variant.price !== undefined && variant.price !== null
            ? Number.parseFloat(variant.price)
            : Number.NaN;
        const price = Number.isFinite(parsedPrice) ? parsedPrice : null;

        const sales =
          salesByVariantId.get(String(variant.id)) ??
          (singleVariant ? salesByProductId.get(String(product.id)) : undefined);
        const sold30d = sales?.sold30d ?? 0;
        const variantRevenue30d = Number((sales?.revenue30d ?? 0).toFixed(2));
        const lastSoldAt = sales?.lastSoldAt ?? null;
        const estimatedDaysLeft =
          qty > 0 && sold30d > 0 ? Math.max(1, Math.round((qty / sold30d) * 30)) : null;

        if (sold30d > 0) {
          sellingAtRiskCount += 1;
        }

        const item: ShopifyLowStockProduct = {
          id: `${product.id}-${variant.id}`,
          productId: String(product.id),
          variantId: String(variant.id),
          title: product.title,
          variantTitle: variant.title === 'Default Title' ? null : variant.title,
          sku: variant.sku?.trim() || null,
          vendor: product.vendor?.trim() || null,
          productType: product.product_type?.trim() || null,
          price,
          inventoryQuantity: qty,
          inventoryPolicy: variant.inventory_policy === 'continue' ? 'continue' : 'deny',
          sold30d,
          revenue30d: variantRevenue30d,
          lastSoldAt,
          estimatedDaysLeft,
          updatedAt: variant.updated_at ?? product.updated_at ?? null,
          adminUrl: `https://${storeDomain}/admin/products/${product.id}`,
        };

        if (qty <= 0) {
          outOfStockCount += 1;
          outOfStock.push(item);
        } else {
          if (qty <= 2) {
            criticalCount += 1;
          } else {
            warningCount += 1;
          }
          if (price !== null) {
            lowStockRetailValue += price * qty;
          }
          inStockLow.push(item);
        }
      }
    }

    inStockLow.sort(sortInStockLow);
    outOfStock.sort(sortOutOfStock);

    const lowStockProducts = [...inStockLow.slice(0, 60), ...outOfStock.slice(0, 40)];

    const inventorySummary: ShopifyInventorySummary = {
      threshold: LOW_STOCK_THRESHOLD,
      totalActiveProducts: products.length,
      totalTrackedVariants,
      criticalCount,
      warningCount,
      lowStockCount: criticalCount + warningCount,
      outOfStockCount,
      sellingAtRiskCount,
      lowStockRetailValue: Number(lowStockRetailValue.toFixed(2)),
      catalogTruncated,
      adminInventoryUrl: `https://${storeDomain}/admin/products/inventory`,
    };

    const payload: ShopifyResponse = {
      configured: true,
      storeDomain,
      revenue30d: Number(revenue30d.toFixed(2)),
      currency,
      orderCount30d,
      averageOrderValue: Number(averageOrderValue.toFixed(2)),
      recentOrders,
      lowStockProducts,
      inventorySummary,
    };

    await cacheSet(dashboardCacheKey, payload, DASHBOARD_CACHE_TTL_SEC);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur API Shopify';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(storeDomain, message));
  }
}
