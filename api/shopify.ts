import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { cacheGet, cacheSet } from './_lib/redis.js';
import type { ShopifyLowStockProduct, ShopifyOrder, ShopifyResponse } from './_lib/types.js';

const SHOPIFY_API_VERSION = '2026-10';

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
      id: 'low-1',
      title: 'Châteauneuf-du-Pape Vieux Télégraphe 2020',
      variantTitle: '750 ml',
      sku: 'BP-CDP-2020',
      inventoryQuantity: 2,
    },
    {
      id: 'low-2',
      title: 'Bandol Domaine Tempier Rosé 2023',
      variantTitle: 'Magnum 1.5L',
      sku: 'BP-TMP-23M',
      inventoryQuantity: 3,
    },
    {
      id: 'low-3',
      title: 'Meursault Domaine Roulot 2021',
      variantTitle: '750 ml',
      sku: 'BP-MRS-2021',
      inventoryQuantity: 1,
    },
  ];

  return {
    configured: false,
    storeDomain,
    revenue30d: 14820,
    currency: 'USD',
    orderCount30d: 38,
    averageOrderValue: 390,
    recentOrders,
    lowStockProducts,
    error,
  };
}

interface RawOrder {
  id: number;
  name: string;
  created_at: string;
  total_price: string;
  currency: string;
  financial_status: string;
  customer?: { first_name?: string; last_name?: string } | null;
}

interface RawProduct {
  id: number;
  title: string;
  variants?: Array<{
    id: number;
    title: string;
    sku: string | null;
    inventory_quantity: number;
  }>;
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

  try {
    let auth = await resolveShopifyAccessToken(storeDomain);
    if (!auth) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(buildDemoData(storeDomain));
    }

    const since = new Date();
    since.setDate(since.getDate() - 30);
    const ordersUrl = `https://${storeDomain}/admin/api/${SHOPIFY_API_VERSION}/orders.json?status=any&limit=250&created_at_min=${encodeURIComponent(
      since.toISOString()
    )}`;
    const productsUrl = `https://${storeDomain}/admin/api/${SHOPIFY_API_VERSION}/products.json?limit=100`;

    const fetchShopifyData = (token: string) => {
      const headers = {
        'X-Shopify-Access-Token': token,
        Accept: 'application/json',
      };
      return Promise.all([fetch(ordersUrl, { headers }), fetch(productsUrl, { headers })]);
    };

    let [ordersRes, productsRes] = await fetchShopifyData(auth.token);

    if (ordersRes.status === 401 && auth.isOAuth) {
      auth = await resolveShopifyAccessToken(storeDomain, { bypassCache: true });
      if (auth) {
        [ordersRes, productsRes] = await fetchShopifyData(auth.token);
      }
    }

    if (!ordersRes.ok) {
      const detail = await extractShopifyError(ordersRes);
      throw new Error(`Shopify Orders HTTP ${ordersRes.status}${detail ? ` — ${detail}` : ''}`);
    }

    const ordersJson = (await ordersRes.json()) as { orders?: RawOrder[] };
    const orders = ordersJson.orders ?? [];

    const revenue30d = orders.reduce((sum, o) => sum + Number.parseFloat(o.total_price || '0'), 0);
    const currency = orders[0]?.currency ?? 'USD';
    const orderCount30d = orders.length;
    const averageOrderValue = orderCount30d > 0 ? revenue30d / orderCount30d : 0;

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

    const lowStockProducts: ShopifyLowStockProduct[] = [];
    if (productsRes.ok) {
      const productsJson = (await productsRes.json()) as { products?: RawProduct[] };
      for (const product of productsJson.products ?? []) {
        for (const variant of product.variants ?? []) {
          if (typeof variant.inventory_quantity === 'number' && variant.inventory_quantity <= 5) {
            lowStockProducts.push({
              id: `${product.id}-${variant.id}`,
              title: product.title,
              variantTitle: variant.title === 'Default Title' ? null : variant.title,
              sku: variant.sku,
              inventoryQuantity: variant.inventory_quantity,
            });
          }
        }
      }
      lowStockProducts.sort((a, b) => a.inventoryQuantity - b.inventoryQuantity);
    }

    const payload: ShopifyResponse = {
      configured: true,
      storeDomain,
      revenue30d: Number(revenue30d.toFixed(2)),
      currency,
      orderCount30d,
      averageOrderValue: Number(averageOrderValue.toFixed(2)),
      recentOrders,
      lowStockProducts: lowStockProducts.slice(0, 8),
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur API Shopify';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoData(storeDomain, message));
  }
}
