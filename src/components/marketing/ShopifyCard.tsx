import { useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flame,
  PackageX,
  Search,
  Wine,
  X,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatCurrency, formatNumber, formatRelativeDate } from '../../lib/format';
import type {
  ShopifyInventorySummary,
  ShopifyLowStockProduct,
  ShopifyResponse,
} from '../../lib/types';

interface ShopifyCardProps {
  data?: ShopifyResponse;
  isLoading: boolean;
  compact?: boolean;
  onOpenDetail?: () => void;
}

type StockFilter = 'low' | 'critical' | 'out' | 'selling' | 'all';
type StockSort = 'priority' | 'stock_asc' | 'price_desc' | 'sold_desc';

const INITIAL_VISIBLE_ITEMS = 6;
const LOAD_MORE_STEP = 10;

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

function StockLevelBars({ quantity }: { quantity: number }) {
  const clamped = Math.max(0, Math.min(5, quantity));
  const fillClass =
    clamped <= 2
      ? 'bg-rose-500 dark:bg-rose-400'
      : 'bg-amber-500 dark:bg-amber-400';

  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((level) => (
        <span
          key={level}
          className={`h-1.5 w-2 rounded-full ${
            level <= clamped
              ? fillClass
              : 'bg-sand/80 dark:bg-midnight-border-strong'
          }`}
        />
      ))}
    </span>
  );
}

function compareByPriority(a: ShopifyLowStockProduct, b: ShopifyLowStockProduct): number {
  const aOut = a.inventoryQuantity <= 0 ? 1 : 0;
  const bOut = b.inventoryQuantity <= 0 ? 1 : 0;
  const aSelling = a.sold30d > 0 ? 1 : 0;
  const bSelling = b.sold30d > 0 ? 1 : 0;

  // Selling items with low/out stock always rise first
  if (aSelling !== bSelling) return bSelling - aSelling;
  // Among items in the same demand group, low-stock (1–5) comes before old 0-stock listings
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

export function ShopifyCard({
  data,
  isLoading,
  compact = false,
  onOpenDetail,
}: ShopifyCardProps) {
  const searchInputId = useId();
  const sortSelectId = useId();

  const [selectedFilter, setSelectedFilter] = useState<StockFilter | null>(null);
  const [sortBy, setSortBy] = useState<StockSort>('priority');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ITEMS);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  const summary = useMemo<ShopifyInventorySummary | null>(() => {
    if (!data) return null;
    return data.inventorySummary ?? buildFallbackSummary(data);
  }, [data]);

  const activeFilter: StockFilter = useMemo(() => {
    if (selectedFilter) return selectedFilter;
    if (summary && summary.lowStockCount > 0) return 'low';
    return 'all';
  }, [selectedFilter, summary]);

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
    }

    return sorted;
  }, [data?.lowStockProducts, activeFilter, searchQuery, sortBy]);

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

  const handleFilterChange = (nextFilter: StockFilter, label: string, count: number) => {
    setSelectedFilter(nextFilter);
    setVisibleCount(INITIAL_VISIBLE_ITEMS);
    setStatusAnnouncement(`Filtre ${label} appliqué, ${count} référence${count > 1 ? 's' : ''}`);
  };

  const handleSortChange = (nextSort: StockSort) => {
    setSortBy(nextSort);
    setVisibleCount(INITIAL_VISIBLE_ITEMS);
    const sortLabels: Record<StockSort, string> = {
      priority: 'Urgence et ventes',
      stock_asc: 'Stock croissant',
      price_desc: 'Prix décroissant',
      sold_desc: 'Plus vendus sur 30 jours',
    };
    setStatusAnnouncement(
      `Trié par ${sortLabels[nextSort]}, ${filteredProducts.length} référence${
        filteredProducts.length > 1 ? 's' : ''
      }`
    );
  };

  const totalAlerts = summary ? summary.lowStockCount + summary.outOfStockCount : 0;
  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredProducts.length - visibleProducts.length);

  return (
    <Card
      title="Shopify · Fine Wines"
      subtitle={data?.storeDomain ?? 'bleuprovencefinewines.com'}
      icon={<Wine className="h-4 w-4" aria-hidden="true" />}
      action={
        <div className="flex items-center gap-2">
          {compact && onOpenDetail && (
            <button
              type="button"
              onClick={onOpenDetail}
              className="rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-champagne-light dark:hover:border-champagne/60"
            >
              Voir le détail →
            </button>
          )}
          {data && !data.configured ? (
            <Badge variant="amber">Mode aperçu</Badge>
          ) : data?.configured ? (
            <Badge variant="emerald">Connecté</Badge>
          ) : null}
        </div>
      }
    >
      {isLoading || !data || !summary ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          {!data.configured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
              {data.error ? (
                <>
                  <strong>Erreur API Shopify</strong> (boutique{' '}
                  <code className="font-mono">{data.storeDomain}</code>) : {data.error}
                </>
              ) : (
                <>
                  Mode aperçu — Ajouter{' '}
                  <code className="font-mono font-semibold">SHOPIFY_CLIENT_ID</code> /{' '}
                  <code className="font-mono font-semibold">SHOPIFY_CLIENT_SECRET</code> (ou{' '}
                  <code className="font-mono font-semibold">SHOPIFY_ADMIN_TOKEN</code>) dans Vercel
                  pour suivre les vraies commandes.
                </>
              )}
            </div>
          )}

          {/* Sales KPIs */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
            <div className="col-span-2 min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:col-span-1 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                CA 30 j
              </p>
              <p className="mt-1 whitespace-nowrap tabular-nums text-[clamp(0.95rem,0.85rem+0.35vw,1.125rem)] font-bold leading-snug tracking-tight text-navy dark:text-white">
                {formatCurrency(data.revenue30d, data.currency)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Commandes
              </p>
              <p className="mt-1 whitespace-nowrap tabular-nums text-[clamp(0.95rem,0.85rem+0.35vw,1.125rem)] font-bold leading-snug tracking-tight text-navy dark:text-white">
                {formatNumber(data.orderCount30d)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Panier moy.
              </p>
              <p className="mt-1 whitespace-nowrap tabular-nums text-[clamp(0.95rem,0.85rem+0.35vw,1.125rem)] font-bold leading-snug tracking-tight text-navy dark:text-white">
                {formatCurrency(data.averageOrderValue, data.currency)}
              </p>
            </div>
          </div>

          {/* Compact inventory pulse (Vue Matinale) */}
          {compact && totalAlerts > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/90 bg-amber-50/75 px-3 py-2 text-[11px] dark:border-amber-800/60 dark:bg-amber-950/35">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-700 dark:text-slate-200">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                <span className="font-semibold text-amber-900 dark:text-amber-200">
                  Stocks ≤ {summary.threshold} :
                </span>
                <span className="tabular-nums">
                  <strong className="text-rose-700 dark:text-rose-300">{summary.criticalCount}</strong>{' '}
                  critique{summary.criticalCount > 1 ? 's' : ''} (1–2)
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  <strong className="text-amber-800 dark:text-amber-200">{summary.warningCount}</strong>{' '}
                  faible{summary.warningCount > 1 ? 's' : ''} (3–5)
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  <strong className="text-slate-900 dark:text-white">{summary.outOfStockCount}</strong>{' '}
                  rupture{summary.outOfStockCount > 1 ? 's' : ''}
                </span>
              </div>
              {summary.sellingAtRiskCount > 0 && (
                <Badge variant="rose">
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  {summary.sellingAtRiskCount} en demande (30 j)
                </Badge>
              )}
            </div>
          )}

          {!compact && (
            <>
              {/* Recent Orders */}
              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-navy/75 dark:text-slate-300">
                  Dernières commandes
                </h3>
                {data.recentOrders.length === 0 ? (
                  <p className="py-2 text-xs text-slate-600 dark:text-slate-400">
                    Aucune commande sur les 30 derniers jours.
                  </p>
                ) : (
                  <ul role="list" className="divide-y divide-sand-subtle dark:divide-midnight-border">
                    {data.recentOrders.map((order) => (
                      <li key={order.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                          <span className="font-semibold text-navy dark:text-sky-200">
                            {order.name}
                          </span>
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {order.customer}
                          </span>
                          <span className="text-[11px] text-slate-600 dark:text-slate-400">
                            {formatRelativeDate(order.createdAt)}
                          </span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap tabular-nums font-semibold text-navy dark:text-white">
                          {formatCurrency(order.total, order.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Detailed Low-Stock & Out-of-Stock Monitor */}
              <div className="space-y-3 border-t border-sand-subtle pt-4 dark:border-midnight-border/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Stocks faibles (≤ {summary.threshold})
                    <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      {formatNumber(totalAlerts)}
                    </span>
                  </h3>
                  <a
                    href={summary.adminInventoryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
                  >
                    Inventaire Shopify
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>

                {totalAlerts === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-xs text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>
                      Toutes les références actives suivies ({formatNumber(summary.totalTrackedVariants)})
                      disposent de plus de {summary.threshold} bouteilles en stock.
                    </span>
                  </div>
                ) : (
                  <>
                    {/* Inventory Breakdown Strip */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-rose-200/90 bg-rose-50/65 px-3 py-2 dark:border-rose-900/60 dark:bg-rose-950/30">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-rose-800/90 dark:text-rose-300">
                          Critiques (1–2)
                        </p>
                        <p className="mt-0.5 whitespace-nowrap tabular-nums text-base font-bold text-rose-900 dark:text-rose-200">
                          {formatNumber(summary.criticalCount)}
                        </p>
                      </div>
                      <div className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/75 px-3 py-2 dark:border-amber-800/60 dark:bg-amber-950/35">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800/90 dark:text-amber-300">
                          Faibles (3–5)
                        </p>
                        <p className="mt-0.5 whitespace-nowrap tabular-nums text-base font-bold text-amber-950 dark:text-amber-100">
                          {formatNumber(summary.warningCount)}
                        </p>
                      </div>
                      <div className="col-span-2 min-w-0 rounded-xl border border-sand bg-ivory-surface px-3 py-2 sm:col-span-1 dark:border-midnight-border dark:bg-midnight-elevated">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          Ruptures (0)
                        </p>
                        <p className="mt-0.5 whitespace-nowrap tabular-nums text-base font-bold text-navy dark:text-white">
                          {formatNumber(summary.outOfStockCount)}
                        </p>
                      </div>
                    </div>

                    {/* Catalog Scope & Value Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-sand-subtle bg-ivory-surface/70 px-3 py-2 text-[11px] text-slate-600 dark:border-midnight-border dark:bg-midnight-elevated/60 dark:text-slate-300">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span>
                          Valeur restante (1–5) :{' '}
                          <strong className="tabular-nums text-navy dark:text-white">
                            {formatCurrency(summary.lowStockRetailValue, data.currency)}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-sand-strong dark:text-slate-600">
                          •
                        </span>
                        <span>
                          Catalogue actif :{' '}
                          <strong className="tabular-nums text-navy dark:text-white">
                            {formatNumber(summary.totalTrackedVariants)}
                          </strong>{' '}
                          réf. suivies
                          {summary.catalogTruncated ? ' (partiel)' : ''}
                        </span>
                      </div>
                      {summary.sellingAtRiskCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                          <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {summary.sellingAtRiskCount} vendu{summary.sellingAtRiskCount > 1 ? 's' : ''}{' '}
                          sur 30 j
                        </span>
                      )}
                    </div>

                    {/* Filter Pills + Search & Sort Controls */}
                    <div className="space-y-2 rounded-xl border border-sand bg-ivory-surface/60 p-2.5 dark:border-midnight-border dark:bg-midnight-elevated/50">
                      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filtrer les stocks faibles">
                        {filterOptions.map((opt) => {
                          const isActive = activeFilter === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => handleFilterChange(opt.id, opt.label, opt.count)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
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
                        {data.lowStockProducts.length > 4 && (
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
                              placeholder="Vin, domaine, SKU, région…"
                              className="w-full rounded-lg border border-sand bg-white py-1.5 pl-8 pr-7 text-[11px] text-slate-800 placeholder:text-slate-400 focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/35 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-champagne dark:focus-visible:ring-champagne/45"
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
                            onChange={(e) => handleSortChange(e.target.value as StockSort)}
                            className="min-w-0 flex-1 rounded-lg border border-sand bg-white px-2 py-1.5 text-[11px] font-semibold text-navy focus-visible:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/35 sm:flex-initial dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:focus-visible:border-champagne dark:focus-visible:ring-champagne/45"
                          >
                            <option value="priority">Urgence &amp; ventes</option>
                            <option value="stock_asc">Stock croissant</option>
                            <option value="price_desc">Prix décroissant</option>
                            <option value="sold_desc">Plus vendus (30 j)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <p role="status" className="sr-only">
                      {statusAnnouncement}
                    </p>

                    {/* Low Stock Product Rows */}
                    {visibleProducts.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-sand px-4 py-5 text-center text-xs text-slate-500 dark:border-midnight-border dark:text-slate-400">
                        <PackageX className="mx-auto mb-1.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                        <p>Aucune référence ne correspond à ce filtre.</p>
                        {(searchQuery || activeFilter !== 'all') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setSelectedFilter('all');
                              setVisibleCount(INITIAL_VISIBLE_ITEMS);
                            }}
                            className="mt-2 inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
                          >
                            Voir toutes les alertes (≤ {summary.threshold})
                          </button>
                        )}
                      </div>
                    ) : (
                      <ul role="list" className="space-y-2">
                        {visibleProducts.map((item) => {
                          const isOut = item.inventoryQuantity <= 0;
                          const isCritical = item.inventoryQuantity <= 2;
                          const showVendor =
                            Boolean(item.vendor) &&
                            !normalizeText(item.title).includes(normalizeText(item.vendor ?? ''));

                          return (
                            <li
                              key={item.id}
                              className={`rounded-xl border px-3 py-2.5 text-xs transition ${
                                isOut
                                  ? 'border-rose-200/90 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/25'
                                  : isCritical
                                    ? 'border-rose-200 bg-rose-50/35 dark:border-rose-800/60 dark:bg-rose-950/20'
                                    : 'border-amber-200 bg-amber-50/70 dark:border-amber-800/60 dark:bg-amber-950/30'
                              }`}
                            >
                              {/* Row 1: Title, variant & stock status */}
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 font-semibold leading-snug text-navy dark:text-slate-100">
                                    {item.title}
                                  </p>
                                  {(item.variantTitle || showVendor || item.productType) && (
                                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                                      {item.variantTitle && (
                                        <span className="font-medium text-navy/85 dark:text-sky-200">
                                          {item.variantTitle}
                                        </span>
                                      )}
                                      {item.variantTitle && (showVendor || item.productType) && (
                                        <span aria-hidden="true">·</span>
                                      )}
                                      {showVendor && <span>{item.vendor}</span>}
                                      {showVendor && item.productType && (
                                        <span aria-hidden="true">·</span>
                                      )}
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

                              {/* Row 2: Price, SKU, policy & sales velocity */}
                              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-black/5 pt-2 text-[11px] dark:border-white/10">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-600 dark:text-slate-300">
                                  {item.price !== null && (
                                    <span className="tabular-nums font-semibold text-navy dark:text-white">
                                      {formatCurrency(item.price, data.currency)}
                                    </span>
                                  )}
                                  {item.sku && (
                                    <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 ring-1 ring-sand/80 dark:bg-midnight-card dark:text-slate-300 dark:ring-midnight-border-strong">
                                      {item.sku}
                                    </span>
                                  )}
                                  {item.inventoryPolicy === 'continue' && (
                                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/60">
                                      Précommande
                                    </span>
                                  )}
                                </div>

                                <a
                                  href={item.adminUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Gérer ${item.title} dans Shopify Admin`}
                                  className="inline-flex items-center gap-1 font-semibold text-navy/85 transition hover:text-navy dark:text-champagne-light dark:hover:text-white"
                                >
                                  Shopify
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              </div>

                              {/* Row 3: 30d sales velocity / autonomy or last update */}
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                                {item.sold30d > 0 ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                                      <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
                                      {item.sold30d} vendu{item.sold30d > 1 ? 's' : ''} / 30 j
                                      {item.revenue30d > 0 && (
                                        <span className="font-normal text-slate-600 dark:text-slate-300">
                                          ({formatCurrency(item.revenue30d, data.currency)})
                                        </span>
                                      )}
                                    </span>
                                    {item.estimatedDaysLeft !== null && (
                                      <span
                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                          item.estimatedDaysLeft <= 14
                                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200'
                                            : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                                        }`}
                                      >
                                        ~{item.estimatedDaysLeft} j d’autonomie
                                      </span>
                                    )}
                                    {item.lastSoldAt && (
                                      <span className="text-slate-500 dark:text-slate-400">
                                        · dernier achat {formatRelativeDate(item.lastSoldAt)}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-slate-500 dark:text-slate-400">
                                    Aucune vente sur 30 j
                                    {item.updatedAt
                                      ? ` · mis à jour ${formatRelativeDate(item.updatedAt)}`
                                      : ''}
                                  </span>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Expand / Collapse Footer */}
                    {(remainingCount > 0 || visibleCount > INITIAL_VISIBLE_ITEMS) && (
                      <div className="flex items-center justify-center gap-2 pt-1">
                        {remainingCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_STEP)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/60"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-sand bg-ivory-surface px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-sand-strong hover:text-navy dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-300 dark:hover:text-white"
                          >
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            Réduire
                          </button>
                        )}
                      </div>
                    )}

                    {/* Subtle note if API capped the returned subset */}
                    {((activeFilter === 'low' &&
                      summary.lowStockCount > data.lowStockProducts.filter((p) => p.inventoryQuantity > 0).length) ||
                      (activeFilter === 'out' &&
                        summary.outOfStockCount >
                          data.lowStockProducts.filter((p) => p.inventoryQuantity <= 0).length)) && (
                      <p className="text-center text-[10px] text-slate-500 dark:text-slate-400">
                        Affichage des références les plus prioritaires — consultez{' '}
                        <a
                          href={summary.adminInventoryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold underline decoration-sand-strong underline-offset-2 hover:text-navy dark:hover:text-white"
                        >
                          l’inventaire Shopify
                        </a>{' '}
                        pour la liste complète.
                      </p>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
