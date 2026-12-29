import { Activity, ExternalLink } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatRelativeDate } from '../../lib/format';
import type { HealthResponse } from '../../lib/types';

interface UptimeCardProps {
  data?: HealthResponse;
  isLoading: boolean;
}

export function UptimeCard({ data, isLoading }: UptimeCardProps) {
  return (
    <Card
      title="Disponibilité & latence"
      subtitle={
        data
          ? `Vérifié ${formatRelativeDate(data.checkedAt)} (timeout 5s)`
          : 'Contrôle temps réel des 4 endpoints critiques'
      }
      icon={<Activity className="h-4 w-4" />}
    >
      {isLoading || !data ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        <ul className="space-y-2">
          {data.endpoints.map((ep) => (
            <li
              key={ep.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-sand bg-ivory-surface px-3.5 py-2.5 text-xs dark:border-midnight-border dark:bg-midnight-elevated"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    ep.ok ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                <div className="min-w-0">
                  <a
                    href={ep.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-navy hover:text-navy-light dark:text-white dark:hover:text-champagne-light"
                  >
                    {ep.label}
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                  <p className="truncate font-mono text-[10px] text-slate-600 dark:text-slate-300">
                    {ep.url}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular-nums text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {ep.latencyMs} ms
                </span>
                <Badge variant={ep.ok ? 'emerald' : 'rose'}>
                  {ep.ok ? `HTTP ${ep.status}` : ep.error ?? 'KO'}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
