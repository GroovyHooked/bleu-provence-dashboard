import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileEdit,
  Link2,
  Mail,
  RefreshCw,
  Unplug,
  Users,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatNumber, formatRelativeDate } from '../../lib/format';
import type { ConstantContactResponse } from '../../lib/types';

interface ConstantContactCardProps {
  data?: ConstantContactResponse;
  isLoading: boolean;
  isFetching?: boolean;
  compact?: boolean;
  onRefresh?: () => void;
  onDisconnect?: () => void;
  isDisconnecting?: boolean;
  onOpenDetail?: () => void;
  detailLabel?: string;
  composerSlot?: ReactNode;
}

function formatPct(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} %`;
}

export function ConstantContactCard({
  data,
  isLoading,
  isFetching = false,
  compact = false,
  onRefresh,
  onDisconnect,
  isDisconnecting = false,
  onOpenDetail,
  detailLabel = 'Voir le détail →',
  composerSlot,
}: ConstantContactCardProps) {
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const badge = !data ? null : data.connected ? (
    <Badge variant="emerald">Connecté</Badge>
  ) : data.oauthAppConfigured ? (
    <Badge variant="amber">À connecter</Badge>
  ) : (
    <Badge variant="neutral">Non configuré</Badge>
  );

  const recentSent = data?.campaigns.slice(0, compact ? 3 : 8) ?? [];
  const drafts = data?.drafts.slice(0, compact ? 2 : 6) ?? [];

  return (
    <Card
      title="Constant Contact · Newsletters"
      subtitle={
        data?.connected
          ? `${data.kpis.sentCampaignsCount} campagne(s) suivie(s) · ${data.kpis.draftCampaignsCount} brouillon(s)`
          : 'Campagnes email, stats & brouillons Bleu Provence'
      }
      icon={<Mail className="h-4 w-4" aria-hidden="true" />}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {compact && onOpenDetail && (
            <button
              type="button"
              onClick={onOpenDetail}
              className="rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-champagne-light dark:hover:border-champagne/60"
            >
              {detailLabel}
            </button>
          )}
          {data?.connected && onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isFetching}
              title="Actualiser Constant Contact"
              className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne disabled:opacity-60 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
            >
              <RefreshCw
                className={`h-3 w-3 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {!compact && 'Actualiser'}
            </button>
          )}
          {badge}
        </div>
      }
    >
      {isLoading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* OAuth / Configuration Banner */}
          {!data.connected && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 px-3.5 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/60 dark:bg-amber-950/45 dark:text-amber-100">
              <div className="space-y-1">
                {data.error ? (
                  <>
                    <p className="font-semibold">Erreur Constant Contact</p>
                    <p className="text-[11px] opacity-90">{data.error}</p>
                  </>
                ) : data.oauthAppConfigured ? (
                  <>
                    <p className="font-semibold">Application OAuth détectée — connexion requise</p>
                    <p className="text-[11px] opacity-90">
                      Autorisez l’accès à votre compte Constant Contact pour charger les stats et
                      enregistrer des brouillons HTML.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Reporting non configuré</p>
                    <p className="text-[11px] opacity-90">
                      Ajoutez <code className="font-mono font-semibold">CC_CLIENT_ID</code> et{' '}
                      <code className="font-mono font-semibold">CC_CLIENT_SECRET</code> dans Vercel
                      pour activer la synchronisation OAuth 2.0.
                    </p>
                  </>
                )}
              </div>
              {data.oauthAppConfigured && (
                <a
                  href="/api/cc-auth?action=login"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-navy-light dark:bg-champagne dark:text-midnight-canvas"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Connecter Constant Contact
                </a>
              )}
            </div>
          )}

          {/* KPI Strip */}
          {data.connected && (
            <div
              className={`grid gap-2 ${
                compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              <div className="min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <Users className="h-3 w-3" aria-hidden="true" />
                  Abonnés actifs
                </p>
                <p className="mt-1 whitespace-nowrap tabular-nums text-base font-bold text-navy dark:text-white">
                  {formatNumber(data.kpis.activeContacts)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Ouverture moy.
                </p>
                <p className="mt-1 whitespace-nowrap tabular-nums text-base font-bold text-navy dark:text-white">
                  {formatPct(data.kpis.avgOpenRate)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Clic moy.
                </p>
                <p className="mt-1 whitespace-nowrap tabular-nums text-base font-bold text-navy dark:text-white">
                  {formatPct(data.kpis.avgClickRate)}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-sand bg-ivory-surface p-2.5 sm:p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Désabo. moy.
                </p>
                <p
                  className={`mt-1 whitespace-nowrap tabular-nums text-base font-bold ${
                    data.kpis.avgUnsubscribeRate >= 1.5
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-navy dark:text-white'
                  }`}
                >
                  {formatPct(data.kpis.avgUnsubscribeRate)}
                </p>
              </div>
            </div>
          )}

          {/* Optional Composer Slot (Phase 2) */}
          {!compact && composerSlot}

          {/* Recent Sent Campaigns */}
          {data.connected && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-navy/75 dark:text-slate-300">
                  Dernières newsletters envoyées
                </h3>
                <a
                  href="https://app.constantcontact.com/pages/campaigns/email"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy/80 transition hover:text-navy dark:text-champagne-light dark:hover:text-white"
                >
                  Constant Contact
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>

              {recentSent.length === 0 ? (
                <p className="py-2 text-xs text-slate-600 dark:text-slate-400">
                  Aucune campagne envoyée trouvée.
                </p>
              ) : (
                <ul role="list" className="divide-y divide-sand-subtle dark:divide-midnight-border">
                  {recentSent.map((campaign) => {
                    const hasHealthWarning =
                      campaign.bounceRate >= 5 || campaign.unsubscribeRate >= 1.5;
                    return (
                      <li
                        key={campaign.campaignId}
                        className="flex flex-col gap-1.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={campaign.editUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate font-semibold text-navy hover:underline dark:text-slate-100"
                            >
                              {campaign.name}
                            </a>
                            {hasHealthWarning && (
                              <AlertTriangle
                                className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                                aria-label="Taux de bounce ou désabonnement élevé"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {campaign.lastSentDate
                              ? `Envoyée ${formatRelativeDate(campaign.lastSentDate)}`
                              : 'Date inconnue'}{' '}
                            · {formatNumber(campaign.sends)} envois
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5 tabular-nums text-[11px]">
                          <Badge variant="navy">{formatPct(campaign.openRate)} ouv.</Badge>
                          <Badge variant="champagne">{formatPct(campaign.clickRate)} clic</Badge>
                          {!compact && (
                            <>
                              <Badge variant={campaign.bounceRate >= 5 ? 'rose' : 'neutral'}>
                                {formatPct(campaign.bounceRate)} bounce
                              </Badge>
                              <Badge
                                variant={campaign.unsubscribeRate >= 1.5 ? 'rose' : 'neutral'}
                              >
                                {formatPct(campaign.unsubscribeRate)} désabo.
                              </Badge>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Drafts & Scheduled (Full mode) */}
          {!compact && data.connected && drafts.length > 0 && (
            <div className="space-y-2 border-t border-sand-subtle pt-3.5 dark:border-midnight-border/80">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-navy/75 dark:text-slate-300">
                <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                Brouillons &amp; envois planifiés
              </h3>
              <ul role="list" className="space-y-1.5">
                {drafts.map((draft) => (
                  <li
                    key={draft.campaignId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-sand bg-ivory-surface/70 px-3 py-2 text-xs dark:border-midnight-border dark:bg-midnight-elevated/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-navy dark:text-slate-100">
                        {draft.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {draft.updatedAt
                          ? `Mis à jour ${formatRelativeDate(draft.updatedAt)}`
                          : 'Brouillon'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={draft.status === 'scheduled' ? 'emerald' : 'amber'}>
                        {draft.status === 'scheduled' ? 'Planifiée' : 'Brouillon'}
                      </Badge>
                      <a
                        href={draft.editUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-navy hover:underline dark:text-champagne-light"
                      >
                        Ouvrir
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Lists & Disconnect footer (Full mode) */}
          {!compact && data.connected && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-subtle pt-3 text-[11px] text-slate-600 dark:border-midnight-border/80 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {data.consentCounts && (
                  <span>
                    Consentements :{' '}
                    <strong className="tabular-nums text-navy dark:text-white">
                      {formatNumber(data.consentCounts.explicit)}
                    </strong>{' '}
                    explicites ·{' '}
                    <strong className="tabular-nums text-navy dark:text-white">
                      {formatNumber(data.consentCounts.unsubscribed)}
                    </strong>{' '}
                    désabonnés
                  </span>
                )}
                {data.lists.length > 0 && (
                  <span>
                    · Listes :{' '}
                    {data.lists
                      .slice(0, 3)
                      .map((l) => `${l.name} (${formatNumber(l.membershipCount)})`)
                      .join(', ')}
                  </span>
                )}
              </div>

              {onDisconnect &&
                (confirmDisconnect ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isDisconnecting}
                      onClick={() => {
                        onDisconnect();
                        setConfirmDisconnect(false);
                      }}
                      className="rounded-lg bg-rose-600 px-2 py-1 font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      className="rounded-lg border border-sand px-2 py-1 font-semibold text-slate-700 dark:border-midnight-border-strong dark:text-slate-300"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(true)}
                    className="inline-flex items-center gap-1 font-semibold text-slate-500 transition hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-300"
                  >
                    <Unplug className="h-3 w-3" aria-hidden="true" />
                    Déconnecter
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
