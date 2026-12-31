import { useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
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
import { AiModelSelect } from '../ui/AiModelSelect';
import { formatRelativeDate } from '../../lib/format';
import { getGeminiModelLabel, useCardAiModel } from '../../lib/aiModels';
import { useGeneratePressDraft } from '../../hooks/useDashboardData';
import type {
  GeminiModelId,
  PressArticle,
  PressDraftResponse,
  PressResponse,
  PressSentiment,
} from '../../lib/types';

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
      className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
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

const INITIAL_VISIBLE_ARTICLES = 6;
const LOAD_MORE_ARTICLES_STEP = 8;

export function PressWatchCard({
  data,
  isLoading,
  onRefresh,
  isRefreshing,
  onToggleBookmark,
  limit,
}: PressWatchCardProps) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ARTICLES);
  const allArticles = data?.articles ?? [];
  const articles = limit ? allArticles.slice(0, limit) : allArticles.slice(0, visibleCount);
  const remainingCount = limit ? 0 : Math.max(0, allArticles.length - articles.length);
  const canCollapse =
    !limit &&
    visibleCount > INITIAL_VISIBLE_ARTICLES &&
    allArticles.length > INITIAL_VISIBLE_ARTICLES;
  const draftMutation = useGeneratePressDraft();
  const { model: pressModel, setModel: setPressModel, activeOption } =
    useCardAiModel('bp_ai_model_press');

  const [activeArticle, setActiveArticle] = useState<PressArticle | null>(null);
  const [draft, setDraft] = useState<PressDraftResponse | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);

  const handleOpenDraft = async (
    article: PressArticle,
    force = false,
    modelOverride?: GeminiModelId
  ) => {
    const targetModel = modelOverride ?? pressModel;
    setActiveArticle(article);
    setDraftError(null);
    if (force || modelOverride) setDraft(null);
    try {
      const result = await draftMutation.mutateAsync({
        id: article.id,
        title: article.title,
        source: article.source,
        url: article.url,
        summary: article.summary,
        force,
        model: targetModel,
      });
      setDraft(result);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Erreur lors de la génération.');
    }
  };

  const handleModelChange = (nextModel: GeminiModelId) => {
    setPressModel(nextModel);
    if (activeArticle && !draftMutation.isPending) {
      void handleOpenDraft(activeArticle, false, nextModel);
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
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <AiModelSelect
            name="press-ai-model"
            label="Modèle IA posts"
            value={pressModel}
            onChange={handleModelChange}
            disabled={draftMutation.isPending}
            compact
          />
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface disabled:opacity-60 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
            Scanner
          </button>
        </div>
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
            <div className="flex items-start gap-2.5 rounded-xl border border-champagne/50 bg-champagne-soft p-3.5 text-xs leading-relaxed text-slate-800 dark:border-champagne/35 dark:bg-midnight-elevated dark:text-slate-100">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-champagne-dark dark:text-champagne-light" />
              <p>{data.aiSummary}</p>
            </div>
          )}

          {articles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sand-strong py-8 text-center text-xs font-medium text-slate-600 dark:border-midnight-border-strong dark:text-slate-400">
              Aucune mention récente détectée sur les flux RSS.
            </div>
          ) : (
            <ul className="divide-y divide-sand-subtle dark:divide-midnight-border">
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
                      className="group inline-flex items-start gap-1.5 text-[13px] font-semibold leading-snug text-slate-900 transition hover:text-navy dark:text-slate-100 dark:hover:text-champagne-light"
                    >
                      <span className="line-clamp-2">{article.title}</span>
                      <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-slate-500 opacity-60 transition group-hover:opacity-100 dark:text-slate-400" />
                    </a>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-navy dark:text-sky-200">
                        {article.source}
                      </span>
                      <span className="text-sand-strong dark:text-slate-500">·</span>
                      <span>{formatRelativeDate(article.publishedAt)}</span>
                      {sentimentBadge(article.sentiment)}
                      {article.bookmarked && (
                        <>
                          <Badge variant="champagne">À relayer</Badge>
                          <button
                            type="button"
                            onClick={() => void handleOpenDraft(article)}
                            className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-navy-light dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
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
                        ? 'border-champagne bg-champagne-soft text-champagne-dark dark:bg-champagne/20 dark:text-champagne-light'
                        : 'border-sand bg-white text-slate-500 hover:border-champagne hover:text-navy dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-300 dark:hover:border-champagne/60'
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

          {/* Expand / Collapse Footer (full view only) */}
          {!limit && (remainingCount > 0 || canCollapse) && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_ARTICLES_STEP)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/60"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  Afficher plus ({remainingCount} autre{remainingCount > 1 ? 's' : ''})
                </button>
              )}
              {canCollapse && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(INITIAL_VISIBLE_ARTICLES)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sand bg-ivory-surface px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-sand-strong hover:text-navy dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-300 dark:hover:text-white"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  Réduire
                </button>
              )}
            </div>
          )}

          {/* AI Post Draft Drawer */}
          {activeArticle && (
            <div className="mt-4 rounded-2xl border border-champagne/55 bg-ivory-surface p-4 shadow-sm dark:border-champagne/35 dark:bg-midnight-elevated">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-navy dark:text-champagne-light">
                      <Sparkles className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
                      Brouillons prêts à publier (EN · ton Bleu Provence)
                    </p>
                    {draft?.model && (
                      <Badge variant="neutral">{getGeminiModelLabel(draft.model)}</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {activeArticle.source} — {activeArticle.title}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <AiModelSelect
                    name="press-draft-ai-model"
                    label="Modèle IA brouillon"
                    value={pressModel}
                    onChange={handleModelChange}
                    disabled={draftMutation.isPending}
                    compact
                  />
                  <button
                    type="button"
                    onClick={() => void handleOpenDraft(activeArticle, true)}
                    disabled={draftMutation.isPending}
                    className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy hover:border-champagne disabled:opacity-50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200"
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
                    className="rounded-lg border border-sand bg-white p-1 text-slate-600 hover:border-champagne hover:text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {draftMutation.isPending && !draft ? (
                <div className="flex items-center gap-2 py-6 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-champagne-dark dark:text-champagne-light" />
                  Rédaction en cours avec {activeOption.shortLabel}...
                </div>
              ) : draftError ? (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/60 dark:text-rose-200">
                  {draftError}
                </div>
              ) : draft ? (
                <div className="space-y-3">
                  {/* Instagram */}
                  <div className="rounded-xl border border-sand bg-white p-3.5 dark:border-midnight-border dark:bg-midnight-card">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-navy dark:text-champagne-light">
                        Instagram
                      </span>
                      <CopyButton text={draft.instagram} />
                    </div>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {draft.instagram}
                    </p>
                  </div>

                  {/* Facebook */}
                  <div className="rounded-xl border border-sand bg-white p-3.5 dark:border-midnight-border dark:bg-midnight-card">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-navy dark:text-champagne-light">
                        Facebook
                      </span>
                      <CopyButton text={draft.facebook} />
                    </div>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {draft.facebook}
                    </p>
                  </div>

                  {/* Constant Contact Newsletter */}
                  <div className="rounded-xl border border-sand bg-white p-3.5 dark:border-midnight-border dark:bg-midnight-card">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-navy dark:text-champagne-light">
                        Newsletter · Constant Contact
                      </span>
                      <CopyButton
                        text={`Subject: ${draft.newsletterSubject}\n\n${draft.newsletterBody}\n\n[${draft.newsletterCta}]`}
                      />
                    </div>
                    <p className="text-xs font-semibold text-navy dark:text-white">
                      Objet : {draft.newsletterSubject}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                      {draft.newsletterBody}
                    </p>
                    <p className="mt-2 text-[11px] font-semibold text-champagne-dark dark:text-champagne-light">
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
