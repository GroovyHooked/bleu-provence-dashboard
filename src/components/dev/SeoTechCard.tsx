import { CheckCircle2, FileCode2, Play, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatRelativeDate } from '../../lib/format';
import type { SeoTechReport } from '../../lib/types';

interface SeoTechCardProps {
  data?: SeoTechReport;
  isLoading: boolean;
  onScanNow: () => void;
  isScanning: boolean;
  compact?: boolean;
}

export function SeoTechCard({
  data,
  isLoading,
  onScanNow,
  isScanning,
  compact = false,
}: SeoTechCardProps) {
  return (
    <Card
      title="SEO technique & SSG Guard"
      subtitle={
        data
          ? `HTML brut sans JS · Scan ${formatRelativeDate(data.scannedAt)} (${data.source})`
          : 'Vérification anti-régression CSR sur bleuprovencenaples.com'
      }
      icon={
        data?.hasCriticalIssue ? (
          <ShieldAlert className="h-4 w-4 text-rose-600" />
        ) : (
          <ShieldCheck className="h-4 w-4" />
        )
      }
      action={
        <button
          type="button"
          onClick={onScanNow}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:opacity-60 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
        >
          <Play className={`h-3 w-3 ${isScanning ? 'animate-pulse' : ''}`} />
          {isScanning ? 'Scan en cours...' : 'Lancer un scan maintenant'}
        </button>
      }
    >
      {isLoading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          {data.hasCriticalIssue ? (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-700/70 dark:bg-rose-950/60 dark:text-rose-200">
              <p className="font-semibold">Alerte critique détectée</p>
              <ul className="mt-1 list-disc pl-4 text-[11px]">
                {data.criticalReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-emerald-300/80 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-700/70 dark:bg-emerald-950/55 dark:text-emerald-200">
              <span className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                Pré-rendu SSG intact — aucune régression CSR détectée.
              </span>
              <Badge variant="emerald">{data.routes.length}/{data.routes.length} OK</Badge>
            </div>
          )}

          {/* Routes table */}
          <div className="overflow-x-auto rounded-xl border border-sand-subtle dark:border-midnight-border">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sand bg-ivory-surface text-[11px] uppercase tracking-wider text-navy/80 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-200">
                  <th className="py-2.5 pl-3 pr-3 font-semibold">Route</th>
                  <th className="py-2.5 px-2 font-semibold">HTTP</th>
                  <th className="py-2.5 px-2 font-semibold">SSG</th>
                  {!compact && (
                    <>
                      <th className="py-2.5 px-2 font-semibold">Balise H1</th>
                      <th className="py-2.5 px-2 text-center font-semibold">JSON-LD</th>
                      <th className="py-2.5 pl-2 pr-3 font-semibold">Canonical</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-subtle dark:divide-midnight-border">
                {data.routes.map((route) => (
                  <tr
                    key={route.path}
                    className="align-top transition hover:bg-ivory-surface/80 dark:hover:bg-midnight-elevated/60"
                  >
                    <td className="py-2.5 pl-3 pr-3 font-mono text-[11px] font-semibold text-navy dark:text-sky-200">
                      {route.path}
                    </td>
                    <td className="py-2.5 px-2">
                      <Badge variant={route.ok ? 'emerald' : 'rose'}>
                        {route.status ?? 'ERR'}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-2">
                      {route.ssgOk ? (
                        <Badge variant="emerald">
                          <CheckCircle2 className="h-3 w-3" /> OK
                        </Badge>
                      ) : (
                        <Badge variant="rose">
                          <XCircle className="h-3 w-3" /> Alerte
                        </Badge>
                      )}
                    </td>
                    {!compact && (
                      <>
                        <td className="max-w-[220px] py-2.5 px-2 font-medium text-slate-800 dark:text-slate-200">
                          <span className="line-clamp-1">{route.h1 ?? '— Manquante —'}</span>
                          {route.issues.length > 0 && (
                            <p className="mt-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                              {route.issues[0]}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center tabular-nums">
                          <Badge variant={route.jsonLdCount > 0 ? 'navy' : 'neutral'}>
                            {route.jsonLdCount}
                          </Badge>
                        </td>
                        <td className="max-w-[180px] truncate py-2.5 pl-2 pr-3 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                          {route.canonical ?? '—'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Robots & Sitemap */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-sand bg-ivory-surface px-3.5 py-2.5 text-xs dark:border-midnight-border dark:bg-midnight-elevated">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-3.5 w-3.5 text-navy/70 dark:text-champagne-light" />
                <span className="font-mono text-[11px] font-semibold text-navy dark:text-slate-100">
                  /robots.txt
                </span>
              </div>
              <Badge variant={data.robots.ok ? 'emerald' : 'rose'}>
                {data.robots.status ?? 'ERR'} · {data.robots.ok ? 'text/plain' : 'Invalide'}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-sand bg-ivory-surface px-3.5 py-2.5 text-xs dark:border-midnight-border dark:bg-midnight-elevated">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-3.5 w-3.5 text-navy/70 dark:text-champagne-light" />
                <span className="font-mono text-[11px] font-semibold text-navy dark:text-slate-100">
                  /sitemap.xml
                </span>
              </div>
              <Badge variant={data.sitemap.ok ? 'emerald' : 'rose'}>
                {data.sitemap.status ?? 'ERR'} · {data.sitemap.locCount} URL(s)
              </Badge>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
