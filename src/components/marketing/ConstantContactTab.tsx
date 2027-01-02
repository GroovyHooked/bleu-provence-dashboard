import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileEdit,
  Inbox,
  Link2,
  ListChecks,
  Loader2,
  Mail,
  MousePointerClick,
  RefreshCw,
  Send,
  Unplug,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { NewsletterComposer } from './NewsletterComposer';
import {
  useRunIngestEvents,
  useRunTriggerNewsletters,
} from '../../hooks/useDashboardData';
import { formatNumber, formatRelativeDate } from '../../lib/format';
import type {
  ConstantContactResponse,
  IngestEventsResponse,
  TriggerNewslettersResponse,
} from '../../lib/types';

interface ConstantContactTabProps {
  data?: ConstantContactResponse;
  isLoading: boolean;
  isFetching?: boolean;
  onRefresh?: () => void;
  onDisconnect?: () => void;
  isDisconnecting?: boolean;
}

function formatPct(value: number): string {
  return `${value.toFixed(1).replace('.', ',')} %`;
}

export function ConstantContactTab({
  data,
  isLoading,
  isFetching = false,
  onRefresh,
  onDisconnect,
  isDisconnecting = false,
}: ConstantContactTabProps) {
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [dryRunMode, setDryRunMode] = useState(false);
  const [automationToast, setAutomationToast] = useState<
    | { kind: 'ingest'; result: IngestEventsResponse }
    | { kind: 'trigger'; result: TriggerNewslettersResponse }
    | { kind: 'error'; title: string; message: string }
    | null
  >(null);

  const runIngestEvents = useRunIngestEvents();
  const runTriggerNewsletters = useRunTriggerNewsletters();

  const handleIngestEvents = async () => {
    setAutomationToast(null);
    try {
      const result = await runIngestEvents.mutateAsync({ dryRun: dryRunMode });
      setAutomationToast({ kind: 'ingest', result });
    } catch (err) {
      setAutomationToast({
        kind: 'error',
        title: 'Scan Gmail (Événements)',
        message: err instanceof Error ? err.message : 'Erreur lors du scan Gmail.',
      });
    }
  };

  const handleTriggerNewsletters = async () => {
    setAutomationToast(null);
    try {
      const result = await runTriggerNewsletters.mutateAsync({ dryRun: dryRunMode });
      setAutomationToast({ kind: 'trigger', result });
    } catch (err) {
      setAutomationToast({
        kind: 'error',
        title: 'Vérification des envois J-7',
        message:
          err instanceof Error ? err.message : 'Erreur lors de la vérification J-7.',
      });
    }
  };

  const statusBadge = !data ? null : data.connected ? (
    <Badge variant="emerald">Connecté</Badge>
  ) : data.oauthAppConfigured ? (
    <Badge variant="amber">À connecter</Badge>
  ) : (
    <Badge variant="neutral">Non configuré</Badge>
  );

  const recentSent = data?.campaigns.slice(0, 10) ?? [];
  const drafts = data?.drafts.slice(0, 8) ?? [];

  return (
    <div className="space-y-5">
      {/* Header & KPI Strip */}
      <div className="rounded-2xl border border-sand bg-white p-4 shadow-sm sm:p-5 dark:border-midnight-border dark:bg-midnight-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-champagne-light shadow-sm dark:bg-champagne/15 dark:text-champagne-light">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight text-navy dark:text-white">
                  Constant Contact · Studio Newsletters
                </h2>
                {statusBadge}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {data?.connected
                  ? `${data.kpis.sentCampaignsCount} campagne(s) suivie(s) · ${data.kpis.draftCampaignsCount} brouillon(s) · Génération & édition d’emails HTML`
                  : 'Créez des newsletters HTML Bleu Provence, prévisualisez-les et synchronisez vos brouillons'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://app.constantcontact.com/pages/campaigns/email"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-champagne-light"
            >
              Ouvrir Constant Contact
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            {data?.connected && onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isFetching}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-champagne disabled:opacity-60 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Actualiser
              </button>
            )}

            {data?.connected &&
              onDisconnect &&
              (confirmDisconnect ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isDisconnecting}
                    onClick={() => {
                      onDisconnect();
                      setConfirmDisconnect(false);
                    }}
                    className="rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    className="rounded-xl border border-sand px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-midnight-border-strong dark:text-slate-300"
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-sand bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-300 dark:hover:border-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
                >
                  <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                  Déconnecter
                </button>
              ))}
          </div>
        </div>

        {/* OAuth / Error Banner */}
        {!isLoading && data && !data.connected && (
          <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/60 dark:bg-amber-950/45 dark:text-amber-100">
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
                    Autorisez l’accès à votre compte Constant Contact pour charger les stats,
                    enregistrer vos brouillons HTML et envoyer des tests.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold">Reporting non configuré</p>
                  <p className="text-[11px] opacity-90">
                    Ajoutez <code className="font-mono font-semibold">CC_CLIENT_ID</code> et{' '}
                    <code className="font-mono font-semibold">CC_CLIENT_SECRET</code> dans Vercel
                    pour activer la synchronisation OAuth 2.0. Vous pouvez tout de même utiliser le
                    studio ci-dessous et exporter le HTML.
                  </p>
                </>
              )}
            </div>
            {data.oauthAppConfigured && (
              <a
                href="/api/cc-auth?action=login"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-navy-light dark:bg-champagne dark:text-midnight-canvas"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Connecter Constant Contact
              </a>
            )}
          </div>
        )}

        {/* KPI Cards */}
        {isLoading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : (
          data?.connected && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <Users className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
                  Abonnés actifs
                </p>
                <p className="mt-1 tabular-nums text-xl font-bold text-navy dark:text-white">
                  {formatNumber(data.kpis.activeContacts)}
                </p>
              </div>
              <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <Send className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
                  Ouverture moy.
                </p>
                <p className="mt-1 tabular-nums text-xl font-bold text-navy dark:text-white">
                  {formatPct(data.kpis.avgOpenRate)}
                </p>
              </div>
              <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <MousePointerClick className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
                  Clic moy.
                </p>
                <p className="mt-1 tabular-nums text-xl font-bold text-navy dark:text-white">
                  {formatPct(data.kpis.avgClickRate)}
                </p>
              </div>
              <div className="rounded-xl border border-sand bg-ivory-surface p-3 dark:border-midnight-border dark:bg-midnight-elevated">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <UserMinus className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
                  Désabo. moy.
                </p>
                <p
                  className={`mt-1 tabular-nums text-xl font-bold ${
                    data.kpis.avgUnsubscribeRate >= 1.5
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-navy dark:text-white'
                  }`}
                >
                  {formatPct(data.kpis.avgUnsubscribeRate)}
                </p>
              </div>
            </div>
          )
        )}

        {/* Compact Event-to-Newsletter Automation Bar */}
        <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-sand bg-ivory-surface/75 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-midnight-border dark:bg-midnight-elevated/60">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-navy/80 dark:text-champagne-light">
              Automatisation Événements · Gmail → Notion → Constant Contact
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Crons quotidiens (07h15 &amp; 07h30 UTC) · Brouillons &amp; tests uniquement, aucun envoi abonnés
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-300">
              <input
                type="checkbox"
                checked={dryRunMode}
                onChange={(e) => setDryRunMode(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-sand accent-navy dark:accent-champagne"
              />
              Simulation (dry-run)
            </label>

            <button
              type="button"
              onClick={() => void handleIngestEvents()}
              disabled={runIngestEvents.isPending || runTriggerNewsletters.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface disabled:cursor-not-allowed disabled:opacity-60 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/70"
            >
              {runIngestEvents.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Inbox className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" aria-hidden="true" />
              )}
              Scanner Gmail (Événements)
            </button>

            <button
              type="button"
              onClick={() => void handleTriggerNewsletters()}
              disabled={runIngestEvents.isPending || runTriggerNewsletters.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-60 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
            >
              {runTriggerNewsletters.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Vérifier les envois J-7
            </button>
          </div>
        </div>

        {/* Compact Automation Status Toast */}
        {automationToast && (
          <div
            role="status"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
              automationToast.kind === 'error'
                ? 'border-rose-300 bg-rose-50/90 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-100'
                : 'border-emerald-300/80 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-100'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                {automationToast.kind === 'error' ? (
                  <>
                    <p className="font-semibold">
                      {automationToast.title} — échec
                    </p>
                    <p className="text-[11px] opacity-90">{automationToast.message}</p>
                  </>
                ) : automationToast.kind === 'ingest' ? (
                  <>
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Scan Gmail terminé{automationToast.result.dryRun ? ' (simulation)' : ''} :{' '}
                        {automationToast.result.scanned} email(s) analysé(s),{' '}
                        {automationToast.result.created} événement(s){' '}
                        {automationToast.result.dryRun ? 'détecté(s)' : 'créé(s) dans Notion'},{' '}
                        {automationToast.result.ignored} ignoré(s).
                      </span>
                    </p>
                    {automationToast.result.errors.length > 0 && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        Erreurs ({automationToast.result.errors.length}) :{' '}
                        {automationToast.result.errors.join(' · ')}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Vérification J-7 ({automationToast.result.todayIso})
                        {automationToast.result.dryRun ? ' (simulation)' : ''} :{' '}
                        {automationToast.result.dueCount} événement(s) à préparer,{' '}
                        {automationToast.result.processed.length} traité(s).
                      </span>
                    </p>
                    {automationToast.result.processed.length > 0 && (
                      <ul className="space-y-0.5 text-[11px] opacity-90">
                        {automationToast.result.processed.map((item) => (
                          <li key={item.pageId} className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium">{item.title}</span>
                            <span>({item.eventDate})</span>
                            <span>· « {item.subject} »</span>
                            {item.ccEditUrl && (
                              <a
                                href={item.ccEditUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold underline"
                              >
                                Ouvrir dans CC
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            )}
                            {item.testEmailSent && (
                              <span className="opacity-80">· test envoyé</span>
                            )}
                            {item.testEmailError && (
                              <span className="text-amber-800 dark:text-amber-300">
                                · {item.testEmailError}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {automationToast.result.errors.length > 0 && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        Erreurs ({automationToast.result.errors.length}) :{' '}
                        {automationToast.result.errors.join(' · ')}
                      </p>
                    )}
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setAutomationToast(null)}
                aria-label="Fermer le message"
                className="rounded p-0.5 opacity-70 transition hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Email Generation Studio */}
      <NewsletterComposer
        ccConnected={Boolean(data?.connected)}
        defaultFromEmail={data?.fromEmail}
      />

      {/* Campaigns, Drafts & Audience */}
      {data?.connected && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Sent Campaigns */}
          <div className="lg:col-span-7">
            <Card
              title="Dernières newsletters envoyées"
              subtitle={`${recentSent.length} campagne(s) récente(s)`}
              icon={<Send className="h-4 w-4" aria-hidden="true" />}
              action={
                <a
                  href="https://app.constantcontact.com/pages/campaigns/email"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-navy/80 transition hover:text-navy dark:text-champagne-light dark:hover:text-white"
                >
                  Tout voir
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              }
            >
              {recentSent.length === 0 ? (
                <p className="py-4 text-xs text-slate-600 dark:text-slate-400">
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
                        className="flex flex-col gap-2 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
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
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {campaign.lastSentDate
                              ? `Envoyée ${formatRelativeDate(campaign.lastSentDate)}`
                              : 'Date inconnue'}{' '}
                            · {formatNumber(campaign.sends)} envois
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5 tabular-nums text-[11px]">
                          <Badge variant="navy">{formatPct(campaign.openRate)} ouv.</Badge>
                          <Badge variant="champagne">{formatPct(campaign.clickRate)} clic</Badge>
                          <Badge variant={campaign.bounceRate >= 5 ? 'rose' : 'neutral'}>
                            {formatPct(campaign.bounceRate)} bounce
                          </Badge>
                          <Badge variant={campaign.unsubscribeRate >= 1.5 ? 'rose' : 'neutral'}>
                            {formatPct(campaign.unsubscribeRate)} désabo.
                          </Badge>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          {/* Drafts & Lists */}
          <div className="flex flex-col gap-5 lg:col-span-5">
            <Card
              title="Brouillons & envois planifiés"
              subtitle={`${drafts.length} en cours`}
              icon={<FileEdit className="h-4 w-4" aria-hidden="true" />}
            >
              {drafts.length === 0 ? (
                <p className="py-3 text-xs text-slate-600 dark:text-slate-400">
                  Aucun brouillon ou envoi planifié pour le moment.
                </p>
              ) : (
                <ul role="list" className="space-y-2">
                  {drafts.map((draft) => (
                    <li
                      key={draft.campaignId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-sand bg-ivory-surface/70 px-3 py-2.5 text-xs dark:border-midnight-border dark:bg-midnight-elevated/60"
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
              )}
            </Card>

            <Card
              title="Audience & Listes"
              subtitle="Consentements et segments Constant Contact"
              icon={<ListChecks className="h-4 w-4" aria-hidden="true" />}
            >
              <div className="space-y-3 text-xs">
                {data.consentCounts && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-sand bg-ivory-surface px-3 py-2 dark:border-midnight-border dark:bg-midnight-elevated">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Consentements explicites
                      </p>
                      <p className="mt-0.5 tabular-nums text-base font-bold text-navy dark:text-white">
                        {formatNumber(data.consentCounts.explicit)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-sand bg-ivory-surface px-3 py-2 dark:border-midnight-border dark:bg-midnight-elevated">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Désabonnés
                      </p>
                      <p className="mt-0.5 tabular-nums text-base font-bold text-slate-700 dark:text-slate-200">
                        {formatNumber(data.consentCounts.unsubscribed)}
                      </p>
                    </div>
                  </div>
                )}

                {data.lists.length > 0 && (
                  <ul
                    role="list"
                    className="divide-y divide-sand-subtle dark:divide-midnight-border"
                  >
                    {data.lists.map((list) => (
                      <li
                        key={list.id}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <span className="truncate font-medium text-navy dark:text-slate-100">
                          {list.name}
                        </span>
                        <Badge variant="neutral">
                          <span className="tabular-nums">{formatNumber(list.membershipCount)}</span>
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
