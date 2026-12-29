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
          className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-navy-light disabled:opacity-60 dark:bg-champagne dark:text-slate-950"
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
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
              <p className="font-semibold">Alerte critique détectée</p>
              <ul className="mt-1 list-disc pl-4 text-[11px]">
                {data.criticalReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Pré-rendu SSG intact — aucune régression CSR détectée.
              </span>
              <Badge variant="emerald">{data.routes.length}/{data.routes.length} OK</Badge>
            </div>
          )}

          {/* Routes table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sand text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                  <th className="py-2 pr-3 font-medium">Route</th>
                  <th className="py-2 px-2 font-medium">HTTP</th>
                  <th className="py-2 px-2 font-medium">SSG</th>
                  {!compact && (
                    <>
                      <th className="py-2 px-2 font-medium">Balise H1</th>
                      <th className="py-2 px-2 text-center font-medium">JSON-LD</th>
                      <th className="py-2 pl-2 font-medium">Canonical</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/60 dark:divide-slate-800">
                {data.routes.map((route) => (
                  <tr key={route.path} className="align-top hover:bg-ivory/40 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-navy dark:text-sky-200">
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
                        <td className="max-w-[220px] py-2.5 px-2 text-slate-700 dark:text-slate-300">
                          <span className="line-clamp-1">{route.h1 ?? '— Manquante —'}</span>
                          {route.issues.length > 0 && (
                            <p className="mt-0.5 text-[10px] text-rose-600 dark:text-rose-400">
                              {route.issues[0]}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center tabular-nums">
                          <Badge variant={route.jsonLdCount > 0 ? 'navy' : 'neutral'}>
                            {route.jsonLdCount}
                          </Badge>
                        </td>
                        <td className="max-w-[180px] truncate py-2.5 pl-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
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
            <div className="flex items-center justify-between rounded-xl border border-sand/80 bg-ivory/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-mono text-[11px] font-medium">/robots.txt</span>
              </div>
              <Badge variant={data.robots.ok ? 'emerald' : 'rose'}>
                {data.robots.status ?? 'ERR'} · {data.robots.ok ? 'text/plain' : 'Invalide'}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-sand/80 bg-ivory/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-mono text-[11px] font-medium">/sitemap.xml</span>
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
