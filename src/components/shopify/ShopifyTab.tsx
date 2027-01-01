import { useId, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowDownUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  DollarSign,
  ExternalLink,
  Flame,
  LayoutGrid,
  Package,
  PackageX,
  Search,
  ShoppingBag,
  Store,
  Table2,
  TrendingUp,
  Wine,
  X,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import {
  formatCurrency,
  formatNumber,
  formatRelativeDate,
  formatShortTime,
} from '../../lib/format';
import type {
  ShopifyInventorySummary,
  ShopifyLowStockProduct,
  ShopifyResponse,
} from '../../lib/types';

interface ShopifyTabProps {
  data?: ShopifyResponse;
  isLoading: boolean;
  theme: 'light' | 'dark';
}

type StockFilter = 'all' | 'selling' | 'critical' | 'low' | 'out';
type StockSort = 'priority' | 'stock_asc' | 'price_desc' | 'sold_desc' | 'revenue_desc';
type InventoryViewMode = 'table' | 'cards';
type VelocityMetric = 'sold30d' | 'revenue30d';

const INITIAL_VISIBLE_ITEMS = 12;
const LOAD_MORE_STEP = 12;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function buildFallbackSummary(data: ShopifyResponse): ShopifyInventorySummary {
  const items = data.lowStockProducts ?? [];
  let criticalCount = 0;
  let warningCount = 0;
  let outOfStockCount = 0;
  let sellingAtRiskCount = 0;
  let lowStockRetailValue = 0;

  for (const item of items) {
    if (item.sold30d > 0) sellingAtRiskCount += 1;
    if (item.inventoryQuantity <= 0) {
      outOfStockCount += 1;
    } else {
      if (item.inventoryQuantity <= 2) criticalCount += 1;
      else warningCount += 1;
      if (item.price !== null) lowStockRetailValue += item.price * item.inventoryQuantity;
    }
  }

  return {
    threshold: 5,
    totalActiveProducts: items.length,
    totalTrackedVariants: items.length,
    criticalCount,
    warningCount,
    lowStockCount: criticalCount + warningCount,
    outOfStockCount,
    sellingAtRiskCount,
    lowStockRetailValue: Number(lowStockRetailValue.toFixed(2)),
    catalogTruncated: false,
    adminInventoryUrl: `https://${data.storeDomain}/admin/products/inventory`,
  };
}

function compareByPriority(a: ShopifyLowStockProduct, b: ShopifyLowStockProduct): number {
  const aOut = a.inventoryQuantity <= 0 ? 1 : 0;
  const bOut = b.inventoryQuantity <= 0 ? 1 : 0;
  const aSelling = a.sold30d > 0 ? 1 : 0;
  const bSelling = b.sold30d > 0 ? 1 : 0;

  if (aSelling !== bSelling) return bSelling - aSelling;
  if (aOut !== bOut) return aOut - bOut;

  if (aSelling && bSelling) {
    const aDays = a.estimatedDaysLeft ?? 0;
    const bDays = b.estimatedDaysLeft ?? 0;
    if (aDays !== bDays) return aDays - bDays;
    if (a.sold30d !== b.sold30d) return b.sold30d - a.sold30d;
  }

  if (a.inventoryQuantity !== b.inventoryQuantity) {
    return a.inventoryQuantity - b.inventoryQuantity;
  }

  return (b.price ?? 0) - (a.price ?? 0);
}

function formatFinancialStatus(status: string): {
  label: string;
  variant: 'emerald' | 'amber' | 'rose' | 'navy' | 'neutral';
} {
  const normalized = status.toLowerCase();
  if (normalized === 'paid') return { label: 'Payée', variant: 'emerald' };
  if (normalized === 'partially_paid') return { label: 'Partielle', variant: 'amber' };
  if (normalized === 'pending' || normalized === 'authorized') {
    return { label: 'En attente', variant: 'amber' };
  }
  if (normalized === 'refunded' || normalized === 'partially_refunded') {
    return { label: 'Remboursée', variant: 'rose' };
  }
  if (normalized === 'voided') return { label: 'Annulée', variant: 'neutral' };
  return { label: status || '—', variant: 'neutral' };
}

function truncateLabel(value: string, maxLength = 26): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

function StockLevelBars({ quantity }: { quantity: number }) {
  const clamped = Math.max(0, Math.min(5, quantity));
  const fillClass =
    clamped <= 2 ? 'bg-rose-500 dark:bg-rose-400' : 'bg-amber-500 dark:bg-amber-400';

  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((level) => (
        <span
          key={level}
          className={`h-1.5 w-2.5 rounded-full ${
            level <= clamped ? fillClass : 'bg-sand/80 dark:bg-midnight-border-strong'
          }`}
        />
      ))}
    </span>
  );
}

export function ShopifyTab({ data, isLoading, theme }: ShopifyTabProps) {
  const searchInputId = useId();
  const typeSelectId = useId();
  const sortSelectId = useId();

  const [selectedFilter, setSelectedFilter] = useState<StockFilter | null>(null);
  const [selectedType, setSelectedType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<StockSort>('priority');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<InventoryViewMode>('table');
  const [velocityMetric, setVelocityMetric] = useState<VelocityMetric>('sold30d');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ITEMS);

  const summary = useMemo<ShopifyInventorySummary | null>(() => {
    if (!data) return null;
    return data.inventorySummary ?? buildFallbackSummary(data);
  }, [data]);

  const activeFilter: StockFilter = useMemo(() => {
    if (selectedFilter) return selectedFilter;
    if (summary && summary.lowStockCount > 0) return 'low';
    return 'all';
  }, [selectedFilter, summary]);

  const productTypes = useMemo(() => {
    const types = new Set<string>();
    for (const item of data?.lowStockProducts ?? []) {
      if (item.productType?.trim()) types.add(item.productType.trim());
    }
    return Array.from(types).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [data?.lowStockProducts]);

  const filteredProducts = useMemo(() => {
    const items = data?.lowStockProducts ?? [];
    const normalizedQuery = normalizeText(searchQuery.trim());

    const matches = items.filter((item) => {
      if (activeFilter === 'low' && item.inventoryQuantity <= 0) return false;
      if (activeFilter === 'critical' && (item.inventoryQuantity <= 0 || item.inventoryQuantity > 2)) {
        return false;
      }
      if (activeFilter === 'out' && item.inventoryQuantity > 0) return false;
      if (activeFilter === 'selling' && item.sold30d <= 0) return false;

      if (selectedType !== 'all' && (item.productType?.trim() ?? '') !== selectedType) {
        return false;
      }

      if (normalizedQuery) {
        const haystack = normalizeText(
          [item.title, item.variantTitle, item.sku, item.vendor, item.productType]
            .filter(Boolean)
            .join(' ')
        );
        if (!haystack.includes(normalizedQuery)) return false;
      }

      return true;
    });

    const sorted = [...matches];
    if (sortBy === 'priority') {
      sorted.sort(compareByPriority);
    } else if (sortBy === 'stock_asc') {
      sorted.sort(
        (a, b) =>
          a.inventoryQuantity - b.inventoryQuantity ||
          b.sold30d - a.sold30d ||
          (b.price ?? 0) - (a.price ?? 0)
      );
    } else if (sortBy === 'price_desc') {
      sorted.sort(
        (a, b) => (b.price ?? -1) - (a.price ?? -1) || a.inventoryQuantity - b.inventoryQuantity
      );
    } else if (sortBy === 'sold_desc') {
      sorted.sort(
        (a, b) =>
          b.sold30d - a.sold30d ||
          a.inventoryQuantity - b.inventoryQuantity ||
          (b.price ?? 0) - (a.price ?? 0)
      );
    } else if (sortBy === 'revenue_desc') {
      sorted.sort(
        (a, b) =>
          b.revenue30d - a.revenue30d ||
          b.sold30d - a.sold30d ||
          a.inventoryQuantity - b.inventoryQuantity
      );
    }

    return sorted;
  }, [data?.lowStockProducts, activeFilter, selectedType, searchQuery, sortBy]);

  const filterOptions = useMemo(() => {
    if (!summary) return [];
    const opts: Array<{ id: StockFilter; label: string; count: number; tone?: 'rose' | 'amber' }> = [
      { id: 'low', label: 'Faibles (1–5)', count: summary.lowStockCount, tone: 'amber' },
      { id: 'critical', label: 'Critiques (1–2)', count: summary.criticalCount, tone: 'rose' },
      { id: 'out', label: 'Ruptures (0)', count: summary.outOfStockCount, tone: 'rose' },
    ];
    if (summary.sellingAtRiskCount > 0) {
      opts.push({
        id: 'selling',
        label: 'Vendus 30 j',
        count: summary.sellingAtRiskCount,
        tone: 'rose',
      });
    }
    opts.push({
      id: 'all',
      label: `Tous (≤ ${summary.threshold})`,
      count: summary.lowStockCount + summary.outOfStockCount,
    });
    return opts;
  }, [summary]);

  const stockBreakdownChartData = useMemo(() => {
    if (!summary) return [];
    return [
      {
        name: 'Critiques (1–2)',
        count: summary.criticalCount,
        color: theme === 'dark' ? '#fb7185' : '#e11d48',
      },
      {
        name: 'Faibles (3–5)',
        count: summary.warningCount,
        color: theme === 'dark' ? '#fbbf24' : '#d97706',
      },
      {
        name: 'Ruptures (0)',
        count: summary.outOfStockCount,
        color: theme === 'dark' ? '#94a3b8' : '#334155',
      },
    ];
  }, [summary, theme]);

  const topSellingAtRisk = useMemo(() => {
    const items = (data?.lowStockProducts ?? []).filter((item) => item.sold30d > 0);
    items.sort((a, b) =>
      velocityMetric === 'revenue30d'
        ? b.revenue30d - a.revenue30d || b.sold30d - a.sold30d
        : b.sold30d - a.sold30d || b.revenue30d - a.revenue30d
    );
    return items.slice(0, 6).map((item) => ({
      id: item.id,
      name: truncateLabel(
        item.variantTitle ? `${item.title} (${item.variantTitle})` : item.title,
        24
      ),
      fullTitle: item.variantTitle ? `${item.title} — ${item.variantTitle}` : item.title,
      sold30d: item.sold30d,
      revenue30d: item.revenue30d,
      inventoryQuantity: item.inventoryQuantity,
      estimatedDaysLeft: item.estimatedDaysLeft,
    }));
  }, [data?.lowStockProducts, velocityMetric]);

  const chartAxisColor = theme === 'dark' ? '#cbd5e1' : '#475569';
  const chartGridColor = theme === 'dark' ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#132036' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#2c3e5a' : '#e6dfd1'}`,
    borderRadius: '12px',
    fontSize: '12px',
    color: theme === 'dark' ? '#f8fafc' : '#0f172a',
  };

  if (isLoading || !data || !summary) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-72 lg:col-span-5" />
          <Skeleton className="h-72 lg:col-span-7" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const totalAlerts = summary.lowStockCount + summary.outOfStockCount;
  const healthyTrackedCount = Math.max(
    0,
    summary.totalTrackedVariants - totalAlerts
  );
  const healthyPct =
    summary.totalTrackedVariants > 0
      ? Math.round((healthyTrackedCount / summary.totalTrackedVariants) * 100)
      : 100;

  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredProducts.length - visibleProducts.length);

  const storePublicUrl = `https://${data.storeDomain}`;
  const adminBaseUrl = `https://${data.storeDomain}/admin`;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <Card
        title="Shopify · Fine Wines"
        subtitle={`Pilotage e-commerce & stocks cave — ${data.storeDomain}`}
        icon={<Wine className="h-4 w-4" aria-hidden="true" />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {data.configured ? (
              <Badge variant="emerald">Connecté</Badge>
            ) : (
              <Badge variant="amber">Mode aperçu</Badge>
            )}
            <a
              href={storePublicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/40 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              Boutique
              <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
            </a>
            <a
              href={`${adminBaseUrl}/orders`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/40 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              Commandes
              <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
            </a>
            <a
              href={summary.adminInventoryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-navy-light dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              Inventaire Admin
              <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
            </a>
          </div>
        }
      >
        {!data.configured ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
            {data.error ? (
              <>
                <strong>Erreur API Shopify</strong> (boutique{' '}
                <code className="font-mono">{data.storeDomain}</code>) : {data.error}
              </>
            ) : (
              <>
                Mode aperçu — Ajoutez{' '}
                <code className="font-mono font-semibold">SHOPIFY_CLIENT_ID</code> /{' '}
                <code className="font-mono font-semibold">SHOPIFY_CLIENT_SECRET</code> (ou{' '}
                <code className="font-mono font-semibold">SHOPIFY_ADMIN_TOKEN</code>) dans Vercel
                pour suivre les vraies commandes et le stock réel.
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Produits actifs :{' '}
                <strong className="tabular-nums text-navy dark:text-white">
                  {formatNumber(summary.totalActiveProducts)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-sand-strong dark:text-slate-600">
                •
              </span>
              <span>
                Variantes suivies :{' '}
                <strong className="tabular-nums text-navy dark:text-white">
                  {formatNumber(summary.totalTrackedVariants)}
                </strong>
                {summary.catalogTruncated ? ' (scan partiel)' : ''}
              </span>
              <span aria-hidden="true" className="text-sand-strong dark:text-slate-600">
                •
              </span>
              <span>
                Seuil d’alerte :{' '}
                <strong className="tabular-nums text-navy dark:text-white">
                  ≤ {summary.threshold} bouteilles
                </strong>
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {healthyPct}% du catalogue suivi au-dessus du seuil
            </span>
          </div>
        )}
      </Card>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-sand bg-white p-4 shadow-card dark:border-midnight-border dark:bg-midnight-card dark:shadow-card-dark">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              CA 30 jours
            </p>
            <DollarSign className="h-4 w-4 text-champagne-dark dark:text-champagne-light" aria-hidden="true" />
          </div>
          <p className="mt-2 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
            {formatCurrency(data.revenue30d, data.currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Devise : {data.currency}
          </p>
        </div>

        <div className="rounded-2xl border border-sand bg-white p-4 shadow-card dark:border-midnight-border dark:bg-midnight-card dark:shadow-card-dark">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Commandes 30 j
            </p>
            <ShoppingBag className="h-4 w-4 text-navy/70 dark:text-sky-300" aria-hidden="true" />
          </div>
          <p className="mt-2 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
            {formatNumber(data.orderCount30d)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {data.recentOrders.length} récente{data.recentOrders.length > 1 ? 's' : ''} listée
            {data.recentOrders.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="rounded-2xl border border-sand bg-white p-4 shadow-card dark:border-midnight-border dark:bg-midnight-card dark:shadow-card-dark">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Panier moyen
            </p>
            <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 tabular-nums text-2xl font-bold tracking-tight text-navy dark:text-white">
            {formatCurrency(data.averageOrderValue, data.currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Moyenne sur 30 jours
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200/90 bg-amber-50/45 p-4 shadow-card dark:border-amber-800/60 dark:bg-amber-950/25 dark:shadow-card-dark">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Alertes stock
            </p>
            <AlertCircle className="h-4 w-4 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          </div>
          <p className="mt-2 tabular-nums text-2xl font-bold tracking-tight text-amber-950 dark:text-amber-100">
            {formatNumber(totalAlerts)}
          </p>
          <p className="mt-1 text-[11px] text-amber-800/90 dark:text-amber-300/90">
            {formatNumber(summary.criticalCount)} crit. · {formatNumber(summary.warningCount)} faib. ·{' '}
            {formatNumber(summary.outOfStockCount)} rupt.
          </p>
        </div>

        <div className="col-span-2 rounded-2xl border border-rose-200/80 bg-rose-50/40 p-4 shadow-card sm:col-span-1 dark:border-rose-900/60 dark:bg-rose-950/20 dark:shadow-card-dark">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-300">
              Stock à risque (1–5)
            </p>
            <Flame className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          </div>
          <p className="mt-2 tabular-nums text-2xl font-bold tracking-tight text-rose-950 dark:text-rose-100">
            {formatCurrency(summary.lowStockRetailValue, data.currency)}
          </p>
          <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
            {summary.sellingAtRiskCount} réf. vendue{summary.sellingAtRiskCount > 1 ? 's' : ''} sur 30 j
          </p>
        </div>
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card
            title="Répartition de l’inventaire"
            subtitle={`Références sous le seuil de ${summary.threshold} bouteilles`}
            icon={<Package className="h-4 w-4" aria-hidden="true" />}
          >
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stockBreakdownChartData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: chartAxisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: chartAxisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{
                      fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
                    }}
                    contentStyle={tooltipStyle}
                    formatter={(value: number) => [`${formatNumber(value)} référence(s)`, 'Volume']}
                  />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={56}>
                    {stockBreakdownChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Catalog Health Bar */}
            <div className="mt-4 space-y-1.5 border-t border-sand-subtle pt-3.5 dark:border-midnight-border/80">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Santé du catalogue suivi ({formatNumber(summary.totalTrackedVariants)} variantes)
                </span>
                <span className="tabular-nums font-bold text-navy dark:text-white">
                  {healthyPct}% sain
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-sand/70 dark:bg-midnight-elevated">
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${healthyPct}%` }}
                  title={`${healthyTrackedCount} variantes > ${summary.threshold} bouteilles`}
                />
                {summary.totalTrackedVariants > 0 && (
                  <>
                    <div
                      className="bg-amber-500 transition-all"
                      style={{
                        width: `${(summary.warningCount / summary.totalTrackedVariants) * 100}%`,
                      }}
                      title={`${summary.warningCount} faibles (3–5)`}
                    />
                    <div
                      className="bg-rose-500 transition-all"
                      style={{
                        width: `${(summary.criticalCount / summary.totalTrackedVariants) * 100}%`,
                      }}
                      title={`${summary.criticalCount} critiques (1–2)`}
                    />
                    <div
                      className="bg-slate-600 transition-all dark:bg-slate-400"
                      style={{
                        width: `${(summary.outOfStockCount / summary.totalTrackedVariants) * 100}%`,
                      }}
                      title={`${summary.outOfStockCount} ruptures (0)`}
                    />
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Sain (&gt;{summary.threshold}) : {formatNumber(healthyTrackedCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Faibles : {formatNumber(summary.warningCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Critiques : {formatNumber(summary.criticalCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-slate-600 dark:bg-slate-400" />
                  Ruptures : {formatNumber(summary.outOfStockCount)}
                </span>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card
            title="Priorités de réapprovisionnement"
            subtitle="Références en stock faible ou rupture ayant enregistré des ventes sur 30 j"
            icon={<Flame className="h-4 w-4" aria-hidden="true" />}
            action={
              <div className="inline-flex rounded-xl border border-sand bg-ivory-surface p-0.5 dark:border-midnight-border-strong dark:bg-midnight-elevated">
                <button
                  type="button"
                  onClick={() => setVelocityMetric('sold30d')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    velocityMetric === 'sold30d'
                      ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Unités
                </button>
                <button
                  type="button"
                  onClick={() => setVelocityMetric('revenue30d')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    velocityMetric === 'revenue30d'
                      ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                      : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  CA ({data.currency})
                </button>
              </div>
            }
          >
            {topSellingAtRisk.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-sand px-4 text-center text-xs text-slate-500 dark:border-midnight-border dark:text-slate-400">
                <CheckCircle2 className="mb-2 h-6 w-6 text-emerald-500" aria-hidden="true" />
                <p className="font-semibold text-navy dark:text-white">
                  Aucune référence en alerte n’a enregistré de vente sur les 30 derniers jours.
                </p>
                <p className="mt-1">Les vins à forte rotation disposent d’un stock suffisant.</p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topSellingAtRisk}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartGridColor}
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={{ fill: chartAxisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        velocityMetric === 'revenue30d'
                          ? formatCurrency(v, data.currency)
                          : formatNumber(v)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      tick={{ fill: chartAxisColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{
                        fill: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
                      }}
                      contentStyle={tooltipStyle}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullTitle ?? ''
                      }
                      formatter={(value: number) => [
                        velocityMetric === 'revenue30d'
                          ? formatCurrency(value, data.currency)
                          : `${formatNumber(value)} bouteille(s) vendue(s)`,
                        velocityMetric === 'revenue30d' ? 'CA 30 j' : 'Ventes 30 j',
                      ]}
                    />
                    <Bar
                      dataKey={velocityMetric}
                      radius={[0, 8, 8, 0]}
                      barSize={20}
                      fill={theme === 'dark' ? '#c9a96e' : '#1b2a4a'}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Recent Orders Section */}
      <Card
        title="Dernières commandes"
        subtitle={`Aperçu des ${data.recentOrders.length} commandes les plus récentes`}
        icon={<ShoppingBag className="h-4 w-4" aria-hidden="true" />}
        action={
          <a
            href={`${adminBaseUrl}/orders`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
          >
            Toutes les commandes
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        }
      >
        {data.recentOrders.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-600 dark:text-slate-400">
            Aucune commande enregistrée sur les 30 derniers jours.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-sand-subtle text-[11px] uppercase tracking-wider text-slate-500 dark:border-midnight-border dark:text-slate-400">
                  <th className="pb-2.5 pr-4 font-semibold">Commande</th>
                  <th className="pb-2.5 pr-4 font-semibold">Client</th>
                  <th className="pb-2.5 pr-4 font-semibold">Date</th>
                  <th className="pb-2.5 pr-4 font-semibold">Statut</th>
                  <th className="pb-2.5 text-right font-semibold">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border/70">
                {data.recentOrders.map((order) => {
                  const status = formatFinancialStatus(order.financialStatus);
                  return (
                    <tr
                      key={order.id}
                      className="transition hover:bg-ivory-surface/70 dark:hover:bg-midnight-elevated/45"
                    >
                      <td className="py-3 pr-4 font-semibold text-navy dark:text-sky-200">
                        {order.name}
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-800 dark:text-slate-200">
                        {order.customer}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                        <span>{formatShortTime(order.createdAt)}</span>
                        <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          ({formatRelativeDate(order.createdAt)})
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </td>
                      <td className="py-3 text-right tabular-nums font-bold text-navy dark:text-white">
                        {formatCurrency(order.total, order.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Detailed Inventory Monitor */}
      <Card
        title={`Suivi détaillé des stocks (≤ ${summary.threshold})`}
        subtitle={`${formatNumber(filteredProducts.length)} référence${filteredProducts.length > 1 ? 's' : ''} affichée${filteredProducts.length > 1 ? 's' : ''} sur ${formatNumber(totalAlerts)} alerte${totalAlerts > 1 ? 's' : ''}`}
        icon={<AlertCircle className="h-4 w-4" aria-hidden="true" />}
        action={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-sand bg-ivory-surface p-0.5 dark:border-midnight-border-strong dark:bg-midnight-elevated">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Vue tableau"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  viewMode === 'table'
                    ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                Tableau
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Vue cartes"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  viewMode === 'cards'
                    ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Cartes
              </button>
            </div>
          </div>
        }
      >
        {totalAlerts === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 text-xs text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Toutes les références actives suivies ({formatNumber(summary.totalTrackedVariants)})
              disposent de plus de {summary.threshold} bouteilles en stock.
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="space-y-2.5 rounded-xl border border-sand bg-ivory-surface/65 p-3 dark:border-midnight-border dark:bg-midnight-elevated/50">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer les stocks faibles">
                {filterOptions.map((opt) => {
                  const isActive = activeFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setSelectedFilter(opt.id);
                        setVisibleCount(INITIAL_VISIBLE_ITEMS);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        isActive
                          ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                          : 'border border-sand bg-white text-slate-700 hover:border-champagne hover:text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200 dark:hover:border-champagne/60'
                      }`}
                    >
                      {opt.label}
                      <span
                        className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white dark:bg-midnight-canvas/20 dark:text-midnight-canvas'
                            : opt.tone === 'rose' && opt.count > 0
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                              : opt.tone === 'amber' && opt.count > 0
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-ivory-deep text-slate-700 dark:bg-midnight-elevated dark:text-slate-300'
                        }`}
                      >
                        {formatNumber(opt.count)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <label htmlFor={searchInputId} className="sr-only">
                    Rechercher un vin, domaine ou SKU
                  </label>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setVisibleCount(INITIAL_VISIBLE_ITEMS);
                    }}
                    placeholder="Rechercher un vin, domaine, SKU, région…"
                    className="w-full rounded-lg border border-sand bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/35 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-champagne dark:focus-visible:ring-champagne/45"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setVisibleCount(INITIAL_VISIBLE_ITEMS);
                      }}
                      aria-label="Effacer la recherche"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {productTypes.length > 0 && (
                  <div className="flex items-center gap-1.5 sm:shrink-0">
                    <label
                      htmlFor={typeSelectId}
                      className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Type
                    </label>
                    <select
                      id={typeSelectId}
                      value={selectedType}
                      onChange={(e) => {
                        setSelectedType(e.target.value);
                        setVisibleCount(INITIAL_VISIBLE_ITEMS);
                      }}
                      className="min-w-0 flex-1 rounded-lg border border-sand bg-white px-2 py-1.5 text-[11px] font-semibold text-navy focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/35 sm:flex-initial dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:focus-visible:border-champagne dark:focus-visible:ring-champagne/45"
                    >
                      <option value="all">Tous les types</option>
                      {productTypes.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-1.5 sm:shrink-0">
                  <label
                    htmlFor={sortSelectId}
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    <ArrowDownUp className="h-3 w-3" aria-hidden="true" />
                    Tri
                  </label>
                  <select
                    id={sortSelectId}
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as StockSort);
                      setVisibleCount(INITIAL_VISIBLE_ITEMS);
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-sand bg-white px-2 py-1.5 text-[11px] font-semibold text-navy focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/35 sm:flex-initial dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:focus-visible:border-champagne dark:focus-visible:ring-champagne/45"
                  >
                    <option value="priority">Urgence &amp; ventes</option>
                    <option value="stock_asc">Stock croissant</option>
                    <option value="sold_desc">Plus vendus (30 j)</option>
                    <option value="revenue_desc">CA 30 j décroissant</option>
                    <option value="price_desc">Prix décroissant</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Empty State */}
            {visibleProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-sand px-4 py-8 text-center text-xs text-slate-500 dark:border-midnight-border dark:text-slate-400">
                <PackageX className="mx-auto mb-2 h-5 w-5 text-slate-400" aria-hidden="true" />
                <p>Aucune référence ne correspond à vos filtres.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedType('all');
                    setSelectedFilter('all');
                    setVisibleCount(INITIAL_VISIBLE_ITEMS);
                  }}
                  className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            ) : viewMode === 'table' ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-sand-subtle text-[11px] uppercase tracking-wider text-slate-500 dark:border-midnight-border dark:text-slate-400">
                      <th className="pb-2.5 pr-4 font-semibold">Référence</th>
                      <th className="pb-2.5 pr-4 font-semibold">SKU</th>
                      <th className="pb-2.5 pr-4 text-right font-semibold">Prix</th>
                      <th className="pb-2.5 pr-4 font-semibold">Stock</th>
                      <th className="pb-2.5 pr-4 font-semibold">Ventes 30 j</th>
                      <th className="pb-2.5 pr-4 font-semibold">Autonomie</th>
                      <th className="pb-2.5 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border/70">
                    {visibleProducts.map((item) => {
                      const isOut = item.inventoryQuantity <= 0;
                      const isCritical = item.inventoryQuantity <= 2;
                      const showVendor =
                        Boolean(item.vendor) &&
                        !normalizeText(item.title).includes(normalizeText(item.vendor ?? ''));

                      return (
                        <tr
                          key={item.id}
                          className="transition hover:bg-ivory-surface/75 dark:hover:bg-midnight-elevated/45"
                        >
                          <td className="max-w-[300px] py-3 pr-4">
                            <p className="font-semibold leading-snug text-navy dark:text-slate-100">
                              {item.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {item.variantTitle && (
                                <span className="font-medium text-navy/80 dark:text-sky-200">
                                  {item.variantTitle}
                                </span>
                              )}
                              {item.variantTitle && (showVendor || item.productType) && (
                                <span aria-hidden="true">·</span>
                              )}
                              {showVendor && <span>{item.vendor}</span>}
                              {showVendor && item.productType && <span aria-hidden="true">·</span>}
                              {item.productType && <span>{item.productType}</span>}
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            {item.sku ? (
                              <span className="rounded bg-ivory-surface px-1.5 py-0.5 font-mono text-[10px] text-slate-600 ring-1 ring-sand dark:bg-midnight-elevated dark:text-slate-300 dark:ring-midnight-border-strong">
                                {item.sku}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right tabular-nums font-semibold text-navy dark:text-white">
                            {item.price !== null ? formatCurrency(item.price, data.currency) : '—'}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex flex-col items-start gap-1">
                              <div className="flex items-center gap-1.5">
                                <Badge variant={isCritical ? 'rose' : 'amber'}>
                                  {isOut
                                    ? 'Rupture · 0'
                                    : `${item.inventoryQuantity} restant${
                                        item.inventoryQuantity > 1 ? 's' : ''
                                      }`}
                                </Badge>
                                {item.inventoryPolicy === 'continue' && (
                                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/60">
                                    Précommande
                                  </span>
                                )}
                              </div>
                              <StockLevelBars quantity={item.inventoryQuantity} />
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            {item.sold30d > 0 ? (
                              <div>
                                <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                                  <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {item.sold30d} vendu{item.sold30d > 1 ? 's' : ''}
                                </span>
                                {item.revenue30d > 0 && (
                                  <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                    {formatCurrency(item.revenue30d, data.currency)}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">0 vente</span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            {item.estimatedDaysLeft !== null ? (
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                  item.estimatedDaysLeft <= 14
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                    : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                                }`}
                              >
                                ~{item.estimatedDaysLeft} j
                              </span>
                            ) : item.lastSoldAt ? (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                Dernier : {formatRelativeDate(item.lastSoldAt)}
                              </span>
                            ) : item.updatedAt ? (
                              <span className="text-[11px] text-slate-400">
                                MàJ {formatRelativeDate(item.updatedAt)}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <a
                              href={item.adminUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Gérer ${item.title} dans Shopify Admin`}
                              className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-champagne-light dark:hover:border-champagne/60"
                            >
                              Gérer
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {visibleProducts.map((item) => {
                  const isOut = item.inventoryQuantity <= 0;
                  const isCritical = item.inventoryQuantity <= 2;
                  const showVendor =
                    Boolean(item.vendor) &&
                    !normalizeText(item.title).includes(normalizeText(item.vendor ?? ''));

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-xs transition ${
                        isOut
                          ? 'border-rose-200/90 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/25'
                          : isCritical
                            ? 'border-rose-200 bg-rose-50/35 dark:border-rose-800/60 dark:bg-rose-950/20'
                            : 'border-amber-200 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-semibold leading-snug text-navy dark:text-slate-100">
                            {item.title}
                          </p>
                          {(item.variantTitle || showVendor || item.productType) && (
                            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                              {item.variantTitle && (
                                <span className="font-medium text-navy/85 dark:text-sky-200">
                                  {item.variantTitle}
                                </span>
                              )}
                              {showVendor && <span>{item.vendor}</span>}
                              {item.productType && (
                                <span className="text-slate-500 dark:text-slate-400">
                                  {item.productType}
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <Badge variant={isCritical ? 'rose' : 'amber'}>
                            {isOut
                              ? 'Rupture · 0'
                              : `${item.inventoryQuantity} restant${
                                  item.inventoryQuantity > 1 ? 's' : ''
                                }`}
                          </Badge>
                          <StockLevelBars quantity={item.inventoryQuantity} />
                        </div>
                      </div>

                      <div className="mt-3 space-y-2 border-t border-black/5 pt-2.5 dark:border-white/10">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.price !== null && (
                              <span className="tabular-nums font-bold text-navy dark:text-white">
                                {formatCurrency(item.price, data.currency)}
                              </span>
                            )}
                            {item.sku && (
                              <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 ring-1 ring-sand/80 dark:bg-midnight-card dark:text-slate-300 dark:ring-midnight-border-strong">
                                {item.sku}
                              </span>
                            )}
                          </div>
                          <a
                            href={item.adminUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-navy hover:underline dark:text-champagne-light"
                          >
                            Gérer
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {item.sold30d > 0 ? (
                            <>
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                                <Flame className="h-3 w-3" aria-hidden="true" />
                                {item.sold30d} vendu{item.sold30d > 1 ? 's' : ''} / 30 j
                              </span>
                              {item.estimatedDaysLeft !== null && (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                    item.estimatedDaysLeft <= 14
                                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                                  }`}
                                >
                                  ~{item.estimatedDaysLeft} j
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              Aucune vente sur 30 j
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {(remainingCount > 0 || visibleCount > INITIAL_VISIBLE_ITEMS) && (
              <div className="flex items-center justify-center gap-2 pt-1">
                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_STEP)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-3.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/60"
                  >
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    Afficher plus ({formatNumber(remainingCount)} autre
                    {remainingCount > 1 ? 's' : ''})
                  </button>
                )}
                {visibleCount > INITIAL_VISIBLE_ITEMS && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(INITIAL_VISIBLE_ITEMS)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-ivory-surface px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-sand-strong hover:text-navy dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-300 dark:hover:text-white"
                  >
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Réduire
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
