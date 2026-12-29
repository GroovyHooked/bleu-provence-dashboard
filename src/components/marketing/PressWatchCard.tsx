import { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Newspaper,
  PenLine,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatRelativeDate } from '../../lib/format';
import { useGeneratePressDraft } from '../../hooks/useDashboardData';
import type { PressArticle, PressDraftResponse, PressResponse, PressSentiment } from '../../lib/types';

interface PressWatchCardProps {
  data?: PressResponse;
  isLoading: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
  onToggleBookmark: (id: string, bookmarked: boolean) => void;
  limit?: number;
}

function sentimentBadge(sentiment?: PressSentiment) {
  if (!sentiment) return null;
  if (sentiment === 'positif') return <Badge variant="emerald">Positif</Badge>;
  if (sentiment === 'négatif') return <Badge variant="rose">Négatif</Badge>;
  return <Badge variant="neutral">Neutre</Badge>;
}

function CopyButton({ text, label = 'Copier' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-champagne hover:text-navy dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-600" />
          Copié
        </>
      ) : (
        <>
          <Copy className="h-3 w-3" />
          {label}
        </>
      )}
    </button>
  );
}

export function PressWatchCard({
  data,
  isLoading,
  onRefresh,
  isRefreshing,
  onToggleBookmark,
  limit,
}: PressWatchCardProps) {
  const articles = data?.articles ? (limit ? data.articles.slice(0, limit) : data.articles) : [];
  const draftMutation = useGeneratePressDraft();

  const [activeArticle, setActiveArticle] = useState<PressArticle | null>(null);
  const [draft, setDraft] = useState<PressDraftResponse | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);

  const handleOpenDraft = async (article: PressArticle, force = false) => {
    setActiveArticle(article);
    setDraftError(null);
    if (force) setDraft(null);
    try {
      const result = await draftMutation.mutateAsync({
        id: article.id,
        title: article.title,
        source: article.source,
        url: article.url,
        summary: article.summary,
        force,
      });
      setDraft(result);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Erreur lors de la génération.');
    }
  };

  const closeDraft = () => {
    setActiveArticle(null);
    setDraft(null);
    setDraftError(null);
  };

  return (
    <Card
      title="Veille presse & mentions"
      subtitle={
        data?.updatedAt
          ? `Google News RSS · Mis à jour ${formatRelativeDate(data.updatedAt)}`
          : 'Google News RSS (Bleu Provence, Wine Spectator, Gaspard Toulouppe)'
      }
      icon={<Newspaper className="h-4 w-4" />}
      action={
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1 rounded-lg border border-sand px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-champagne hover:text-navy disabled:opacity-60 dark:border-slate-700 dark:text-slate-300"
        >
          <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
          Scanner
        </button>
      }
    >
      {isLoading || !data ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {data.aiSummary && (
            <div className="flex items-start gap-2 rounded-xl border border-champagne/30 bg-champagne-soft/70 p-3 text-xs text-slate-700 dark:border-champagne/30 dark:bg-amber-950/20 dark:text-slate-200">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-champagne" />
              <p>{data.aiSummary}</p>
            </div>
          )}

          {articles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sand py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Aucune mention récente détectée sur les flux RSS.
            </div>
          ) : (
            <ul className="divide-y divide-sand/60 dark:divide-slate-800">
              {articles.map((article) => (
                <li
                  key={article.id}
                  className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group inline-flex items-start gap-1 text-xs font-medium text-slate-800 transition hover:text-navy dark:text-slate-200 dark:hover:text-champagne-light"
                    >
                      <span className="line-clamp-2">{article.title}</span>
                      <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 opacity-40 transition group-hover:opacity-100" />
                    </a>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-navy/80 dark:text-sky-200">
                        {article.source}
                      </span>
                      <span>·</span>
                      <span>{formatRelativeDate(article.publishedAt)}</span>
                      {sentimentBadge(article.sentiment)}
                      {article.bookmarked && (
                        <>
                          <Badge variant="champagne">À relayer</Badge>
                          <button
                            type="button"
                            onClick={() => void handleOpenDraft(article)}
                            className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-0.5 text-[11px] font-medium text-white transition hover:bg-navy-light dark:bg-champagne dark:text-slate-950"
                          >
                            <PenLine className="h-3 w-3" />
                            Rédiger un post
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(article.id, !article.bookmarked)}
                    title={article.bookmarked ? 'Retirer de « À relayer »' : 'Marquer « À relayer »'}
                    className={`shrink-0 rounded-lg border p-1.5 transition ${
                      article.bookmarked
                        ? 'border-champagne bg-champagne-soft text-[#7C632E] dark:bg-amber-950/40 dark:text-champagne-light'
                        : 'border-sand text-slate-400 hover:border-champagne hover:text-navy dark:border-slate-700'
                    }`}
                  >
                    <Bookmark
                      className="h-3.5 w-3.5"
                      fill={article.bookmarked ? 'currentColor' : 'none'}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* AI Post Draft Drawer */}
          {activeArticle && (
            <div className="mt-4 rounded-2xl border border-champagne/40 bg-ivory/80 p-4 dark:border-champagne/30 dark:bg-slate-800/80">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-navy dark:text-champagne-light">
                    <Sparkles className="h-3.5 w-3.5 text-champagne" />
                    Brouillons prêts à publier (EN · ton Bleu Provence)
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {activeArticle.source} — {activeArticle.title}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleOpenDraft(activeArticle, true)}
                    disabled={draftMutation.isPending}
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2 py-1 text-[11px] text-slate-600 hover:border-champagne hover:text-navy disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${draftMutation.isPending ? 'animate-spin' : ''}`}
                    />
                    Régénérer
                  </button>
                  <button
                    type="button"
                    onClick={closeDraft}
                    aria-label="Fermer"
                    className="rounded-lg border border-sand bg-white p-1 text-slate-500 hover:text-navy dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {draftMutation.isPending && !draft ? (
                <div className="flex items-center gap-2 py-6 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-champagne" />
                  Rédaction en cours avec Gemini...
                </div>
              ) : draftError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {draftError}
                </div>
              ) : draft ? (
                <div className="space-y-3">
                  {/* Instagram */}
                  <div className="rounded-xl border border-sand bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-navy dark:text-sky-200">
                        Instagram
                      </span>
                      <CopyButton text={draft.instagram} />
                    </div>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {draft.instagram}
                    </p>
                  </div>

                  {/* Facebook */}
                  <div className="rounded-xl border border-sand bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-navy dark:text-sky-200">
                        Facebook
                      </span>
                      <CopyButton text={draft.facebook} />
                    </div>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {draft.facebook}
                    </p>
                  </div>

                  {/* Constant Contact Newsletter */}
                  <div className="rounded-xl border border-sand bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-navy dark:text-sky-200">
                        Newsletter · Constant Contact
                      </span>
                      <CopyButton
                        text={`Subject: ${draft.newsletterSubject}\n\n${draft.newsletterBody}\n\n[${draft.newsletterCta}]`}
                      />
                    </div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-white">
                      Objet : {draft.newsletterSubject}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      {draft.newsletterBody}
                    </p>
                    <p className="mt-2 text-[11px] font-medium text-champagne">
                      CTA : {draft.newsletterCta}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
