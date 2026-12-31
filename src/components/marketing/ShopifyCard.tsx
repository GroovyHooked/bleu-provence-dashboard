import { Wine, AlertCircle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatCurrency, formatRelativeDate } from '../../lib/format';
import type { ShopifyResponse } from '../../lib/types';

interface ShopifyCardProps {
  data?: ShopifyResponse;
  isLoading: boolean;
  compact?: boolean;
}

export function ShopifyCard({ data, isLoading, compact = false }: ShopifyCardProps) {
  return (
    <Card
      title="Shopify · Fine Wines"
      subtitle={data?.storeDomain ?? 'bleuprovencefinewines.com'}
      icon={<Wine className="h-4 w-4" />}
      action={
        data && !data.configured ? (
          <Badge variant="amber">Mode aperçu</Badge>
        ) : data?.configured ? (
          <Badge variant="emerald">Connecté</Badge>
        ) : null
      }
    >
      {isLoading || !data ? (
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

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                CA 30 j
              </p>
              <p className="mt-1 tabular-nums text-lg font-bold tracking-tight text-navy dark:text-white">
                {formatCurrency(data.revenue30d, data.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Commandes
              </p>
              <p className="mt-1 tabular-nums text-lg font-bold tracking-tight text-navy dark:text-white">
                {data.orderCount30d}
              </p>
            </div>
            <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Panier moy.
              </p>
              <p className="mt-1 tabular-nums text-lg font-bold tracking-tight text-navy dark:text-white">
                {formatCurrency(data.averageOrderValue, data.currency)}
              </p>
            </div>
          </div>

          {!compact && (
            <>
              <div>
                <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-navy/75 dark:text-slate-300">
                  Dernières commandes
                </h3>
                {data.recentOrders.length === 0 ? (
                  <p className="py-2 text-xs text-slate-600 dark:text-slate-400">
                    Aucune commande sur les 30 derniers jours.
                  </p>
                ) : (
                  <ul className="divide-y divide-sand-subtle dark:divide-midnight-border">
                    {data.recentOrders.map((order) => (
                      <li key={order.id} className="flex items-center justify-between py-2.5 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-navy dark:text-sky-200">
                            {order.name}
                          </span>{' '}
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {order.customer}
                          </span>
                          <span className="ml-2 text-[11px] text-slate-600 dark:text-slate-400">
                            {formatRelativeDate(order.createdAt)}
                          </span>
                        </div>
                        <span className="tabular-nums font-semibold text-navy dark:text-white">
                          {formatCurrency(order.total, order.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {data.lowStockProducts.length > 0 && (
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Stocks faibles (≤ 5)
                  </h3>
                  <ul className="space-y-1.5">
                    {data.lowStockProducts.slice(0, 5).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs dark:border-amber-800/60 dark:bg-amber-950/35"
                      >
                        <span className="truncate pr-2 font-medium text-slate-800 dark:text-slate-100">
                          {item.title}
                          {item.variantTitle ? ` · ${item.variantTitle}` : ''}
                        </span>
                        <Badge variant={item.inventoryQuantity <= 2 ? 'rose' : 'amber'}>
                          {item.inventoryQuantity} restant(s)
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Card>
  );
}
