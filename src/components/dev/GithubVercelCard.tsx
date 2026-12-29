import { ExternalLink, GitBranch, GitCommit, GitPullRequest, Triangle } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatDurationSec, formatRelativeDate } from '../../lib/format';
import type { GithubVercelResponse, VercelDeployment } from '../../lib/types';

interface GithubVercelCardProps {
  data?: GithubVercelResponse;
  isLoading: boolean;
  compact?: boolean;
}

function deploymentBadge(state: string) {
  const upper = state.toUpperCase();
  if (upper === 'READY') return <Badge variant="emerald">READY</Badge>;
  if (upper === 'BUILDING' || upper === 'QUEUED' || upper === 'INITIALIZING') {
    return <Badge variant="amber">{upper}</Badge>;
  }
  if (upper === 'ERROR' || upper === 'CANCELED') {
    return <Badge variant="rose">{upper}</Badge>;
  }
  return <Badge variant="neutral">{upper}</Badge>;
}

function DeploymentRow({ d }: { d: VercelDeployment }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-sand/70 bg-ivory/40 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {deploymentBadge(d.state)}
          <span className="font-mono text-[11px] font-medium text-navy dark:text-sky-200">
            {d.branch}
          </span>
          <span className="text-[11px] text-slate-400">
            · {formatDurationSec(d.durationSec)} · {formatRelativeDate(d.createdAt)}
          </span>
        </div>
        <p className="mt-1 truncate text-[11px] text-slate-600 dark:text-slate-300">
          {d.commitMessage}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <a
          href={d.url}
          target="_blank"
          rel="noreferrer"
          title="Ouvrir l'URL"
          className="rounded-lg border border-sand px-2 py-1 text-[11px] text-slate-600 hover:border-champagne hover:text-navy dark:border-slate-700 dark:text-slate-300"
        >
          Site
        </a>
        <a
          href={d.inspectorUrl}
          target="_blank"
          rel="noreferrer"
          title="Logs Vercel"
          className="rounded-lg border border-sand px-2 py-1 text-[11px] text-slate-600 hover:border-champagne hover:text-navy dark:border-slate-700 dark:text-slate-300"
        >
          Logs
        </a>
      </div>
    </div>
  );
}

export function GithubVercelCard({ data, isLoading, compact = false }: GithubVercelCardProps) {
  return (
    <Card
      title="GitHub & Vercel"
      subtitle={data?.repo ? `Dépôt ${data.repo}` : 'Suivi des déploiements et commits'}
      icon={<GitBranch className="h-4 w-4" />}
      action={
        data?.productionDeployment ? deploymentBadge(data.productionDeployment.state) : null
      }
    >
      {isLoading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : !data.configured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <p className="font-semibold">Connecteur non configuré</p>
          <p className="mt-1 text-[11px]">
            Ajoutez les variables suivantes dans Vercel pour activer le suivi GitHub & Production :
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.missingVars.map((v) => (
              <code
                key={v}
                className="rounded-md bg-white/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900 dark:bg-slate-900 dark:text-amber-300"
              >
                {v}
              </code>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {data.errors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
              {data.errors.join(' · ')}
            </div>
          )}

          {/* Production */}
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Triangle className="h-3 w-3 fill-current" />
              Production Vercel
            </h3>
            {data.productionDeployment ? (
              <DeploymentRow d={data.productionDeployment} />
            ) : (
              <p className="text-xs text-slate-400">Aucun déploiement Production trouvé.</p>
            )}
          </div>

          {!compact && data.previewDeployments.length > 0 && (
            <div>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Dernières Previews ({data.previewDeployments.length})
              </h3>
              <div className="space-y-2">
                {data.previewDeployments.map((d) => (
                  <DeploymentRow key={d.id} d={d} />
                ))}
              </div>
            </div>
          )}

          {/* Commits & PRs */}
          {!compact && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <GitCommit className="h-3.5 w-3.5" />
                  Commits récents
                </h3>
                {data.commits.length === 0 ? (
                  <p className="text-xs text-slate-400">Aucun commit disponible.</p>
                ) : (
                  <ul className="divide-y divide-sand/60 dark:divide-slate-800">
                    {data.commits.map((c) => (
                      <li key={c.sha} className="py-2 text-xs">
                        <a
                          href={c.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group flex items-start justify-between gap-2 hover:text-navy dark:hover:text-champagne-light"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {c.message}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              <span className="font-mono">{c.shortSha}</span> · {c.author} ·{' '}
                              {formatRelativeDate(c.date)}
                            </p>
                          </div>
                          <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 opacity-0 group-hover:opacity-100" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <GitPullRequest className="h-3.5 w-3.5" />
                  Pull Requests ouvertes ({data.pullRequests.length})
                </h3>
                {data.pullRequests.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-sand py-4 text-center text-xs text-slate-400 dark:border-slate-700">
                    Aucune PR ouverte.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {data.pullRequests.map((pr) => (
                      <li key={pr.number}>
                        <a
                          href={pr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded-xl border border-sand/80 px-3 py-2 text-xs transition hover:border-champagne dark:border-slate-800"
                        >
                          <p className="font-medium text-slate-800 dark:text-slate-100">
                            #{pr.number} · {pr.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            <span className="font-mono">{pr.branch}</span> · {pr.author} ·{' '}
                            {formatRelativeDate(pr.createdAt)}
                          </p>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
